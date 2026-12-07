import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { redis } from '../redis.js';
import { pool } from '../db.js';
import { sha256 } from '../utils/hash.js';

/** Dashboard (human) auth: JWT access token + Redis blacklist. */
export async function jwtAuth(req, res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing access token' });
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    if (await redis.exists(`bl:${sha256(token)}`)) return res.status(401).json({ error: 'Token has been revoked' });
    req.user = { id: payload.sub };
    req.token = token;
    req.tokenExp = payload.exp;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/** Tenant isolation: the project in :id must belong to the logged-in user. */
export async function ownProject(req, res, next) {
  const r = await pool.query('SELECT id FROM projects WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
  if (!r.rowCount) return res.status(404).json({ error: 'Project not found' });
  req.projectId = r.rows[0].id;
  next();
}

/** Machine auth for the SDK: x-api-key -> SHA-256 -> Redis cache -> Postgres. */
export async function apiKeyAuth(req, res, next) {
  const key = req.get('x-api-key');
  if (!key || !key.startsWith('rl_live_')) return res.status(401).json({ error: 'Missing or malformed API key' });
  const hash = sha256(key);
  const cacheKey = `apikey:${hash}`;
  let projectId = await redis.get(cacheKey);
  if (!projectId) {
    const r = await pool.query('SELECT id FROM projects WHERE api_key_hash=$1', [hash]);
    if (!r.rowCount) return res.status(401).json({ error: 'Invalid API key' });
    projectId = r.rows[0].id;
    await redis.set(cacheKey, projectId, 'EX', 3600);
  }
  req.project = { id: Number(projectId) };
  next();
}
