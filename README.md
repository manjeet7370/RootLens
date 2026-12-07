# RootLens

Error tracking with AI root-cause analysis grounded in **your own docs** (RAG). Errors are captured by a tiny SDK,
de-duplicated through Redis, and analysed asynchronously by a worker that retrieves relevant doc chunks from
`pgvector` and asks Gemini for a cited fix.

```
Client app ──(SDK, x-api-key)──▶ API /api/v1/ingest ──▶ Redis (rate limit + fingerprint dedup)
                                        │                         │ new error only
                                        ▼                         ▼
                                   PostgreSQL ◀── Worker ◀── BullMQ queue
                                (groups, events, pgvector)   (embeddings + Gemini, retries, DLQ)
React dashboard ──(JWT)──▶ API ──▶ PostgreSQL / Redis cache
```

## Quick start

```bash
cp .env.example .env        # set GEMINI_API_KEY (get one at https://aistudio.google.com/apikey)
docker compose up --build
```

- Dashboard: http://localhost:3000  · API: http://localhost:5000  · Health: http://localhost:5000/health

1. Register, create a project, and **copy the API key** (shown once).
2. Open *Knowledge base* and upload `sample-docs/troubleshooting.md`.
3. Run the demo app and trigger crashes:
   ```bash
   cd demo-app && npm install
   ROOTLENS_API_KEY=rl_live_xxx npm start
   curl localhost:4000/checkout; curl localhost:4000/users/42; curl localhost:4000/users/977
   ```
   `/users/42` and `/users/977` collapse into one group (numbers are normalised before hashing).
4. Click an error to see the root cause, fix, and cited doc.

## Using the SDK in your own Express app

```js
import { rootlens } from './sdk/rootlens-sdk.js';
// ...routes...
app.use(rootlens({ apiKey: process.env.ROOTLENS_API_KEY, url: 'http://<rootlens-host>:5000/api/v1/ingest' }));
```
Fire-and-forget, never throws, 2s abort timeout.

## How the key pieces work

| Concern | Implementation |
|---|---|
| Fingerprinting | Strip numbers/UUIDs/emails/IPs/timestamps, add top non-`node_modules` frame, SHA-256 (`utils/fingerprint.js`) |
| Dedup | `SET fp:{project}:{hash} NX EX 86400`; duplicates only bump `occurrence_count` |
| Rate limit | `INCR ratelimit:{project}:{minute}` → `429` over `RATE_LIMIT_PER_MIN` |
| Queue | BullMQ, 3 attempts, backoff 5s → 25s → 2min, then DLQ (`failed-jobs`) + `ai_status='FAILED'` |
| RAG | 600-char chunks / 100 overlap → 768-d embeddings → HNSW cosine search, `project_id` filter, top 3, similarity ≥ 0.65 |
| Grounding | Strict prompt, JSON with `root_cause`, `suggested_fix`, `cited_source`; fallback citation when no doc matches |
| Auth | Dashboard: bcrypt + JWT (15m) + refresh cookie (7d) + Redis blacklist. SDK: `rl_live_…` key, only SHA-256 stored |
| Stats | Cache-aside in Redis, 60s TTL, invalidated on status change |
| Regression | A `RESOLVED` group that reappears flips to `REGRESSED` |

## API

Auth: `POST /api/auth/register|login|refresh|logout` · Projects: `POST|GET /api/projects`, `POST /api/projects/:id/rotate-key`, `GET /api/projects/:id/stats`
Docs: `POST|GET /api/projects/:id/docs`, `DELETE /api/projects/:id/docs/:fileName`
Errors: `POST /api/v1/ingest`, `GET /api/projects/:id/errors`, `GET /api/errors/:groupId`, `PATCH /api/errors/:groupId/status`, `POST /api/errors/:groupId/reanalyze`

## Load test (for resume numbers)

```bash
# .env → RATE_LIMIT_PER_MIN=5000, then docker compose up -d
k6 run -e API_KEY=rl_live_xxx loadtest/ingest.k6.js
```
Record P95 latency and compare `total events` vs `unique groups` in the dashboard (Duplicates absorbed %).

## Notes

- Embedding model defaults to `text-embedding-004` (768-d). If your key no longer serves it, set `EMBEDDING_MODEL=gemini-embedding-001`; the code requests 768 dimensions automatically.
- Scaling beyond this design: swap BullMQ for Kafka and move `error_events` to ClickHouse.
- `error_events` grows with every occurrence; add a retention job (e.g. delete events older than 30 days) for production.
