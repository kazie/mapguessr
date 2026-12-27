-- `data` is the whole question as JSON; the other columns are views into it, so they can't disagree.
CREATE TABLE questions (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL CHECK (json_valid(data)),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disputed', 'retired')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ')),
  region TEXT NOT NULL GENERATED ALWAYS AS (data ->> 'region'),
  tone TEXT NOT NULL GENERATED ALWAYS AS (data ->> 'tone'),
  difficulty TEXT NOT NULL GENERATED ALWAYS AS (data ->> 'difficulty'),
  frame_id TEXT NOT NULL GENERATED ALWAYS AS (data ->> 'frameId')
);

-- Which browsers have been shown which questions. `key_hash` is a SHA-256 of the browser's key, never the key.
CREATE TABLE seen (
  key_hash TEXT NOT NULL,
  question_id TEXT NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
  times INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (key_hash, question_id)
) WITHOUT ROWID;
CREATE INDEX seen_by_question ON seen (question_id);

CREATE TABLE disputes (
  id INTEGER PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
  key_hash TEXT NOT NULL,
  message TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ')),
  resolved_at TEXT,
  resolution TEXT
);
CREATE UNIQUE INDEX one_open_dispute_per_key ON disputes (question_id, key_hash) WHERE resolved_at IS NULL;

-- `recap` is a finished game as the API returns it. It copies its questions, so later edits don't change it.
CREATE TABLE games (
  id TEXT PRIMARY KEY,
  finished_at TEXT NOT NULL GENERATED ALWAYS AS (recap ->> 'finishedAt'),
  recap TEXT NOT NULL CHECK (json_valid(recap))
);
