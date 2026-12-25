import { mkdirSync, readFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const dir = process.env.AVIRA_DATA_DIR
if (!dir || !isAbsolute(dir)) throw new Error('AVIRA_DATA_DIR must be an absolute path')
mkdirSync(dir, { mode: 0o700, recursive: true })
const db = new DatabaseSync(join(dir, 'avira.sqlite'), { enableForeignKeyConstraints: true })
db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;')
db.exec('CREATE TABLE IF NOT EXISTS avira_migrations (name TEXT PRIMARY KEY)')
for (const path of ['../../drizzle/0000_old_sue_storm.sql', '../../drizzle/0001_chat.sql', './oidc.sql', '../../drizzle/0002_interiors.sql']) {
  const file = new URL(path, import.meta.url)
  db.exec('BEGIN IMMEDIATE')
  try {
    if (!db.prepare('SELECT name FROM avira_migrations WHERE name=?').get(path)) {
      db.exec(readFileSync(file, 'utf8'))
      db.prepare('INSERT INTO avira_migrations VALUES (?)').run(path)
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
db.close()
