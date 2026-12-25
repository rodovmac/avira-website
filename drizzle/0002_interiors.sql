CREATE TABLE interior_session (
  token_hash TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE TABLE interiors (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  created INTEGER NOT NULL,
  photo BLOB NOT NULL
);
CREATE INDEX interiors_owner ON interiors(owner, created DESC);
