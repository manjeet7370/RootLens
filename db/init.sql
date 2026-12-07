CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE projects (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  api_key_hash VARCHAR(64) UNIQUE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_projects_user ON projects(user_id);

CREATE TABLE error_groups (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  fingerprint VARCHAR(64) NOT NULL,
  error_message TEXT NOT NULL,
  occurrence_count INTEGER NOT NULL DEFAULT 1,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN',      -- OPEN | RESOLVED | IGNORED | REGRESSED
  ai_status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- PENDING | COMPLETED | FAILED
  ai_root_cause TEXT,
  ai_suggested_fix TEXT,
  cited_source VARCHAR(255),
  first_seen TIMESTAMP NOT NULL DEFAULT NOW(),
  last_seen TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, fingerprint)
);
CREATE INDEX idx_groups_dashboard ON error_groups(project_id, status, last_seen DESC);

CREATE TABLE error_events (
  id SERIAL PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES error_groups(id) ON DELETE CASCADE,
  stack_trace TEXT NOT NULL,
  endpoint VARCHAR(255),
  environment VARCHAR(50),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_events_group ON error_events(group_id, created_at DESC);
CREATE INDEX idx_events_created ON error_events(created_at);

CREATE TABLE doc_chunks (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  file_name VARCHAR(255) NOT NULL,
  chunk_index INTEGER NOT NULL,
  chunk_text TEXT NOT NULL,
  embedding vector(768) NOT NULL
);
CREATE INDEX idx_chunks_project ON doc_chunks(project_id, file_name);
CREATE INDEX idx_chunks_embedding ON doc_chunks USING hnsw (embedding vector_cosine_ops);
