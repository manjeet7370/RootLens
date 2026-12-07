import { Router } from 'express';
import multer from 'multer';
import { pool } from '../db.js';
import { jwtAuth, ownProject } from '../middleware/auth.js';
import { chunkText } from '../utils/chunker.js';
import { embed, toVector } from '../gemini.js';

const router = Router();
router.use(jwtAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    /\.(md|txt)$/i.test(file.originalname)
      ? cb(null, true)
      : cb(Object.assign(new Error('Only .md and .txt files are supported'), { status: 400 })),
});

router.post('/:id/docs', ownProject, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Attach a .md or .txt file in the "file" field' });
  const fileName = req.file.originalname;
  const chunks = chunkText(req.file.buffer.toString('utf8'));
  if (!chunks.length) return res.status(400).json({ error: 'The file has no readable text' });

  // Embed in small parallel batches to stay within API rate limits
  const vectors = [];
  for (let i = 0; i < chunks.length; i += 5) {
    vectors.push(...(await Promise.all(chunks.slice(i, i + 5).map(embed))));
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM doc_chunks WHERE project_id=$1 AND file_name=$2', [req.projectId, fileName]);
    for (let i = 0; i < chunks.length; i++) {
      await client.query(
        'INSERT INTO doc_chunks(project_id,file_name,chunk_index,chunk_text,embedding) VALUES($1,$2,$3,$4,$5::vector)',
        [req.projectId, fileName, i, chunks[i], toVector(vectors[i])]
      );
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  res.status(201).json({ fileName, chunks: chunks.length });
});

router.get('/:id/docs', ownProject, async (req, res) => {
  const r = await pool.query(
    'SELECT file_name, COUNT(*) AS chunks FROM doc_chunks WHERE project_id=$1 GROUP BY file_name ORDER BY file_name',
    [req.projectId]
  );
  res.json({ docs: r.rows.map((d) => ({ fileName: d.file_name, chunks: +d.chunks })) });
});

router.delete('/:id/docs/:fileName', ownProject, async (req, res) => {
  const r = await pool.query('DELETE FROM doc_chunks WHERE project_id=$1 AND file_name=$2', [req.projectId, req.params.fileName]);
  res.json({ deleted: r.rowCount });
});

export default router;
