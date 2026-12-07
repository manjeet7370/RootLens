import { Router } from 'express';
import { pool } from '../db.js';
import { redis } from '../redis.js';
import { apiKeyAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { fingerprint, normalizeMessage } from '../utils/fingerprint.js';
import { enqueueAnalysis } from '../queue.js';

const router = Router();

const REOPEN = `status = CASE WHEN error_groups.status = 'RESOLVED' THEN 'REGRESSED' ELSE error_groups.status END`;

router.post('/', apiKeyAuth, rateLimit, async (req, res) => {
  const { message, stack, endpoint, environment } = req.body || {};
  if (!message || !stack) return res.status(400).json({ error: '"message" and "stack" are required' });

  const projectId = req.project.id;
  const fp = fingerprint(message, stack);

  // Atomic dedup gate: SET NX returns null when the fingerprint was already seen in the last 24h
  const seenBefore = (await redis.set(`fp:${projectId}:${fp}`, '1', 'EX', 86400, 'NX')) === null;

  let groupId = null;
  let isNew = false;

  if (seenBefore) {
    // Duplicate: bump the counter only. No AI call, no queue job.
    const r = await pool.query(
      `UPDATE error_groups SET occurrence_count = occurrence_count + 1, last_seen = NOW(), ${REOPEN}
        WHERE project_id=$1 AND fingerprint=$2 RETURNING id`,
      [projectId, fp]
    );
    groupId = r.rows[0]?.id ?? null;
  }
  if (!groupId) {
    // First sighting (or Redis key expired / group missing): upsert and detect real inserts via xmax
    const r = await pool.query(
      `INSERT INTO error_groups(project_id, fingerprint, error_message)
       VALUES($1,$2,$3)
       ON CONFLICT (project_id, fingerprint) DO UPDATE
         SET occurrence_count = error_groups.occurrence_count + 1, last_seen = NOW(), ${REOPEN}
       RETURNING id, (xmax = 0) AS inserted`,
      [projectId, fp, normalizeMessage(message).slice(0, 500)]
    );
    groupId = r.rows[0].id;
    isNew = r.rows[0].inserted;
  }

  await pool.query(
    'INSERT INTO error_events(group_id, stack_trace, endpoint, environment) VALUES($1,$2,$3,$4)',
    [groupId, String(stack).slice(0, 20000), (endpoint || '').slice(0, 255), (environment || 'production').slice(0, 50)]
  );

  if (isNew) await enqueueAnalysis(groupId, projectId);

  res.status(202).json({ accepted: true, groupId, deduplicated: !isNew });
});

export default router;
