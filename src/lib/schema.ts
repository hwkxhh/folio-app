// The advisory lock stops two cold starts from creating the tables at the same moment.
export const SCHEMA = `
BEGIN;
SELECT pg_advisory_xact_lock(727274);

CREATE TABLE IF NOT EXISTS users (
  id    text PRIMARY KEY,
  name  text NOT NULL,
  email text NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS documents (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id   text NOT NULL REFERENCES users(id),
  title      text NOT NULL,
  content    jsonb NOT NULL,
  version    integer NOT NULL DEFAULT 1,
  updated_by text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Added after the first release, so existing databases get it here.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS link_role text NOT NULL DEFAULT 'none'
  CHECK (link_role IN ('none', 'viewer', 'editor'));
CREATE INDEX IF NOT EXISTS documents_owner ON documents(owner_id);

CREATE TABLE IF NOT EXISTS shares (
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id     text NOT NULL REFERENCES users(id),
  role        text NOT NULL CHECK (role IN ('viewer', 'editor')),
  PRIMARY KEY (document_id, user_id)
);
CREATE INDEX IF NOT EXISTS shares_user ON shares(user_id);

-- One row per person per document: when they last had it open.
CREATE TABLE IF NOT EXISTS presence (
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id     text NOT NULL REFERENCES users(id),
  seen_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, user_id)
);

CREATE TABLE IF NOT EXISTS ai_requests (
  user_id    text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_requests_time ON ai_requests(created_at);
COMMIT;
`;
