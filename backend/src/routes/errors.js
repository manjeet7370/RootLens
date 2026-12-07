import { Router } from 'express';
import { pool } from '../db.js';
import { redis } from '../redis.js';
import { jwtAuth, ownProject } from '../middleware/auth.js';
import { enqueueAnalysis } from '../queue.js';

const router = Router();
router.use(jwtAuth);

// Loads a group only if it belongs to the current user (tenant isolation)
async function ownGroup(req, res, next) {
  const r = await pool.query(
    `SELECT g.* FROM error_groups g JOIN projects p ON p.id = g.project_id
      WHERE g.id=$1 AND p.user_id=$2`,
    [req.params.groupId, req.user.id]
  );
  if (!r.rowCount) return res.status(404).json({ error: 'Error not found' });
  req.group = r.rows[0];
  next();
}

router.get('/projects/:id/errors', ownProject, async (req, res) => {
  const page = Math.max(1, +req.query.page || 1);
  const limit = Math.min(100, +req.query.limit || 25);
  const params = [req.projectId];
  let where = 'g.project_id = $1';
  const status = (req.query.status || '').toUpperCase();
  if (status === 'OPEN') where += ` AND g.status IN ('OPEN','REGRESSED')`;
  else if (['RESOLVED', 'IGNORED'].includes(status)) { params.push(status); where += ` AND g.status = $${params.length}`; }
  if (req.query.q) { params.push(`%${req.query.q}%`); where += ` AND g.error_message ILIKE $${params.length}`; }

  const total = await pool.query(`SELECT COUNT(*) FROM error_groups g WHERE ${where}`, params);
  params.push(limit, (page - 1) * limit);
  const r = await pool.query(
    `SELECT g.id, g.error_message, g.occurrence_count, g.status, g.ai_status, g.first_seen, g.last_seen,
            (SELECT endpoint FROM error_events WHERE group_id = g.id ORDER BY created_at DESC LIMIT 1) AS endpoint
       FROM error_groups g WHERE ${where}
      ORDER BY g.last_seen DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  res.json({ errors: r.rows, total: +total.rows[0].count, page, limit });
});

router.get('/errors/:groupId', ownGroup, async (req, res) => {
  const events = await pool.query(
    'SELECT id, stack_trace, endpoint, environment, created_at FROM error_events WHERE group_id=$1 ORDER BY created_at DESC LIMIT 10',
    [req.group.id]
  );
  res.json({ error: req.group, events: events.rows });
});

router.patch('/errors/:groupId/status', ownGroup, async (req, res) => {
  const status = (req.body?.status || '').toUpperCase();
  if (!['RESOLVED', 'IGNORED', 'OPEN'].includes(status)) return res.status(400).json({ error: 'status must be RESOLVED, IGNORED or OPEN' });
  await pool.query('UPDATE error_groups SET status=$1 WHERE id=$2', [status, req.group.id]);
  await redis.del(`stats:project:${req.group.project_id}`);
  res.json({ id: req.group.id, status });
});

router.post('/errors/:groupId/reanalyze', ownGroup, async (req, res) => {
  await pool.query(`UPDATE error_groups SET ai_status='PENDING' WHERE id=$1`, [req.group.id]);
  await enqueueAnalysis(req.group.id, req.group.project_id, { fresh: true });
  res.status(202).json({ id: req.group.id, ai_status: 'PENDING' });
});

export default router;
