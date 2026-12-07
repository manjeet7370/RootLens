import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { pool } from './db.js';
import { redis } from './redis.js';
import authRoutes from './routes/auth.js';
import projectRoutes from './routes/projects.js';
import docRoutes from './routes/docs.js';
import ingestRoutes from './routes/ingest.js';
import errorRoutes from './routes/errors.js';

const app = express();
app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(express.json({ limit: '256kb' }));
app.use(cookieParser());

app.get('/health', async (req, res) => {
  await Promise.all([pool.query('SELECT 1'), redis.ping()]);
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/projects', docRoutes);
app.use('/api/v1/ingest', ingestRoutes);
app.use('/api', errorRoutes);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 400 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
});

app.listen(config.port, () => console.log(`RootLens API listening on :${config.port}`));
