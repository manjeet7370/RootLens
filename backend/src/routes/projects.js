import { Router } from 'express';
import { pool } from '../db.js';
import { redis } from '../redis.js';
import { jwtAuth, ownProject } from '../middleware/auth.js';
import { generateApiKey, sha256 } from '../utils/hash.js';

const router = Router();
router.use(jwtAuth);

router.post('/', async (req, res) => {
  const name = (req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Project name is required' });
  const apiKey = generateApiKey();
  const r = await pool.query(
    'INSERT INTO projects(user_id,name,api_key_hash) VALUES($1,$2,$3) RETURNING id,name,created_at',
    [req.user.id, name, sha256(apiKey)]
  );
  // The raw key is returned exactly once; only its hash is stored.
  res.status(201).json({ project: r.rows[0], apiKey });
});

router.get('/', async (req, res) => {
  const r = await pool.query(
    `SELECT p.id, p.name, p.created_at,
            COUNT(g.id) FILTER (WHERE g.status IN ('OPEN','REGRESSED')) AS open_errors,
            COUNT(g.id) AS total_groups
       FROM projects p LEFT JOIN error_groups g ON g.project_id = p.id
      WHERE p.user_id=$1 GROUP BY p.id ORDER BY p.created_at DESC`,
    [req.user.id]
  );
  res.json({ projects: r.rows.map((p) => ({ ...p, open_errors: +p.open_errors, total_groups: +p.total_groups })) });
});

router.post('/:id/rotate-key', ownProject, async (req, res) => {
  const old = await pool.query('SELECT api_key_hash FROM projects WHERE id=$1', [req.projectId]);
  const apiKey = generateApiKey();
  await pool.query('UPDATE projects SET api_key_hash=$1 WHERE id=$2', [sha256(apiKey), req.projectId]);
  await redis.del(`apikey:${old.rows[0].api_key_hash}`);
  res.json({ apiKey });
});

// Cache-aside dashboard stats (60s TTL, invalidated when errors are resolved)
router.get('/:id/stats', ownProject, async (req, res) => {
  const key = `stats:project:${req.projectId}`;
  const cached = await redis.get(key);
  if (cached) return res.json({ ...JSON.parse(cached), cached: true });

  const id = req.projectId;
  const [summary, hourly] = await Promise.all([
    pool.query(
      `SELECT
        (SELECT COUNT(*) FROM error_events e JOIN error_groups g ON g.id=e.group_id
           WHERE g.project_id=$1 AND e.created_at >= date_trunc('day', NOW())) AS errors_today,
        (SELECT COUNT(*) FROM error_groups WHERE project_id=$1 AND status IN ('OPEN','REGRESSED')) AS open_bugs,
        (SELECT COUNT(*) FROM error_groups WHERE project_id=$1 AND status='RESOLVED') AS resolved_bugs,
        (SELECT COALESCE(SUM(occurrence_count),0) FROM error_groups WHERE project_id=$1) AS total_events,
        (SELECT COUNT(*) FROM error_groups WHERE project_id=$1) AS total_groups`,
      [id]
    ),
    pool.query(
      `SELECT date_trunc('hour', e.created_at) AS hour, COUNT(*) AS count
         FROM error_events e JOIN error_groups g ON g.id=e.group_id
        WHERE g.project_id=$1 AND e.created_at >= NOW() - INTERVAL '24 hours'
        GROUP BY 1 ORDER BY 1`,
      [id]
    ),
  ]);
  const s = summary.rows[0];
  const totalEvents = +s.total_events, totalGroups = +s.total_groups;
  const stats = {
    errorsToday: +s.errors_today,
    openBugs: +s.open_bugs,
    resolvedBugs: +s.resolved_bugs,
    dedupSavings: totalEvents > 0 ? Math.round((1 - totalGroups / totalEvents) * 100) : 0,
    hourly: hourly.rows.map((r) => ({ hour: r.hour, count: +r.count })),
  };
  await redis.set(key, JSON.stringify(stats), 'EX', 60);
  res.json(stats);
});

export default router;
