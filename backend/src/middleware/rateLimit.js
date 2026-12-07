import { redis } from '../redis.js';
import { config } from '../config.js';

/** Per-project, per-minute counter. Rejects with 429 before touching Postgres. */
export async function rateLimit(req, res, next) {
  const bucket = Math.floor(Date.now() / 60000);
  const key = `ratelimit:${req.project.id}:${bucket}`;
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, 60);
  if (count > config.rateLimitPerMin) {
    res.set('Retry-After', String(60 - (Math.floor(Date.now() / 1000) % 60)));
    return res.status(429).json({ error: 'Rate limit exceeded' });
  }
  next();
}
