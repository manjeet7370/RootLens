// A tiny "client app" that crashes on purpose so you can watch RootLens catch it.
//   ROOTLENS_API_KEY=rl_live_... npm start
import express from 'express';
import { rootlens } from '../sdk/rootlens-sdk.js';

const app = express();

app.get('/checkout', () => {
  throw new Error('RedisConnectionRefused: connect ECONNREFUSED 127.0.0.1:6379');
});
app.get('/users/:id', (req) => {
  throw new Error(`Failed to fetch user_id=${req.params.id} at ${new Date().toISOString()}`);
});
app.get('/db', () => {
  throw new Error('password authentication failed for user "app"');
});

app.use(rootlens({ apiKey: process.env.ROOTLENS_API_KEY, url: process.env.ROOTLENS_URL || 'http://localhost:5000/api/v1/ingest' }));
app.use((err, req, res, next) => res.status(500).json({ error: 'Internal Server Error' }));

app.listen(4000, () => console.log('Demo app on http://localhost:4000  (try /checkout, /users/42, /users/977, /db)'));
