import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import { redis } from '../redis.js';
import { config } from '../config.js';
import { jwtAuth } from '../middleware/auth.js';
import { sha256 } from '../utils/hash.js';

const router = Router();
const REFRESH_COOKIE = 'refreshToken';
const cookieOpts = { httpOnly: true, sameSite: 'lax', path: '/api/auth', maxAge: 7 * 24 * 3600 * 1000 };

const signAccess = (id) => jwt.sign({ sub: id }, config.jwtSecret, { expiresIn: '15m' });
const signRefresh = (id) => jwt.sign({ sub: id }, config.jwtRefreshSecret, { expiresIn: '7d' });
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email });

router.post('/register', async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'name, email and password are required' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  const hash = await bcrypt.hash(password, 11);
  try {
    const r = await pool.query(
      'INSERT INTO users(name,email,password_hash) VALUES($1,LOWER($2),$3) RETURNING id,name,email',
      [name, email, hash]
    );
    res.status(201).json({ user: publicUser(r.rows[0]) });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'An account with this email already exists' });
    throw e;
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  const r = await pool.query('SELECT * FROM users WHERE email=LOWER($1)', [email || '']);
  const user = r.rows[0];
  if (!user || !(await bcrypt.compare(password || '', user.password_hash)))
    return res.status(401).json({ error: 'Incorrect email or password' });
  res.cookie(REFRESH_COOKIE, signRefresh(user.id), cookieOpts);
  res.json({ accessToken: signAccess(user.id), user: publicUser(user) });
});

router.post('/refresh', async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) return res.status(401).json({ error: 'No refresh token' });
  try {
    const { sub } = jwt.verify(token, config.jwtRefreshSecret);
    const r = await pool.query('SELECT id,name,email FROM users WHERE id=$1', [sub]);
    if (!r.rowCount) return res.status(401).json({ error: 'User not found' });
    res.json({ accessToken: signAccess(sub), user: publicUser(r.rows[0]) });
  } catch {
    res.status(401).json({ error: 'Invalid refresh token' });
  }
});

router.post('/logout', jwtAuth, async (req, res) => {
  const ttl = Math.max(1, req.tokenExp - Math.floor(Date.now() / 1000));
  await redis.set(`bl:${sha256(req.token)}`, '1', 'EX', ttl);
  res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
  res.json({ ok: true });
});

export default router;
