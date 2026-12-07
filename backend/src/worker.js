import { Worker } from 'bullmq';
import { config } from './config.js';
import { pool } from './db.js';
import { redis, createBullConnection } from './redis.js';
import { AI_QUEUE, deadLetterQueue } from './queue.js';
import { embed, generateJson, toVector } from './gemini.js';

const NO_DOC = 'General Stack Trace Analysis (No matching doc found)';
const BACKOFF_MS = [5000, 25000, 120000]; // 5s, 25s, 2min

function buildPrompt(group, stack, chunks) {
  const context = chunks.length
    ? chunks.map((c, i) => `[Doc ${i + 1}: ${c.file_name}]\n${c.chunk_text}`).join('\n\n')
    : '(No relevant documentation was found for this error.)';
  return `You are a debugging assistant for a production service.

RULES:
1. Answer ONLY from the Documentation Context and Error Stack Trace below. Do not invent file paths, environment variables, or config keys.
2. If the solution comes from the documentation, set "cited_source" to the exact file name. If the documentation has nothing relevant, set "cited_source" to "${NO_DOC}" and base the answer on the stack trace alone, saying clearly that it is a best guess.
3. Respond with JSON only, with exactly three string keys: "root_cause", "suggested_fix", "cited_source". The fix should be step-by-step and include code or config snippets where useful.

ERROR MESSAGE:
${group.error_message}

STACK TRACE:
${stack.slice(0, 4000)}

DOCUMENTATION CONTEXT:
${context}`;
}

async function analyze(groupId) {
  const g = await pool.query('SELECT * FROM error_groups WHERE id=$1', [groupId]);
  if (!g.rowCount) return; // group deleted
  const group = g.rows[0];
  const ev = await pool.query('SELECT stack_trace FROM error_events WHERE group_id=$1 ORDER BY created_at DESC LIMIT 1', [groupId]);
  const stack = ev.rows[0]?.stack_trace || '';

  // Retrieval: top-K chunks from THIS project only, filtered by similarity threshold
  let chunks = [];
  const docCount = await pool.query('SELECT 1 FROM doc_chunks WHERE project_id=$1 LIMIT 1', [group.project_id]);
  if (docCount.rowCount) {
    const query = `${group.error_message}\n${stack.split('\n').slice(0, 6).join('\n')}`;
    const vec = toVector(await embed(query));
    const r = await pool.query(
      `SELECT file_name, chunk_text, 1 - (embedding <=> $1::vector) AS similarity
         FROM doc_chunks WHERE project_id=$2
        ORDER BY embedding <=> $1::vector LIMIT $3`,
      [vec, group.project_id, config.topK]
    );
    if (r.rows.length && r.rows[0].similarity >= config.similarityThreshold) {
      chunks = r.rows.filter((c) => c.similarity >= config.similarityThreshold);
    }
  }

  const out = await generateJson(buildPrompt(group, stack, chunks));
  const asText = (v) => (typeof v === 'string' ? v : JSON.stringify(v, null, 2));
  const cited = chunks.length ? String(out.cited_source || chunks[0].file_name).slice(0, 255) : NO_DOC;

  await pool.query(
    `UPDATE error_groups SET ai_status='COMPLETED', ai_root_cause=$1, ai_suggested_fix=$2, cited_source=$3 WHERE id=$4`,
    [asText(out.root_cause), asText(out.suggested_fix), cited, groupId]
  );
  await redis.del(`stats:project:${group.project_id}`);
}

const worker = new Worker(AI_QUEUE, (job) => analyze(job.data.groupId), {
  connection: createBullConnection(),
  concurrency: config.workerConcurrency,
  settings: { backoffStrategy: (attemptsMade) => BACKOFF_MS[attemptsMade - 1] ?? BACKOFF_MS.at(-1) },
});

worker.on('completed', (job) => console.log(`[ok] group ${job.data.groupId}`));
worker.on('failed', async (job, err) => {
  console.error(`[fail] group ${job?.data?.groupId} attempt ${job?.attemptsMade}: ${err.message}`);
  if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
    // Retries exhausted: mark FAILED and park in the dead-letter queue
    await pool.query(`UPDATE error_groups SET ai_status='FAILED' WHERE id=$1`, [job.data.groupId]);
    await deadLetterQueue.add('failed', { ...job.data, reason: err.message }, { removeOnComplete: false });
  }
});

const shutdown = async () => { await worker.close(); process.exit(0); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
console.log(`RootLens worker started (concurrency ${config.workerConcurrency})`);
