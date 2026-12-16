// Run while the Avira service is stopped so SQL and media represent one point in time.
import { cpSync, existsSync, mkdirSync } from 'node:fs'
import { isAbsolute, join, resolve, sep } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'

const dir = process.env.AVIRA_DATA_DIR
const destination = process.argv[2]
if (!dir || !isAbsolute(dir) || !destination) throw new Error('Set AVIRA_DATA_DIR and supply a new backup directory')
const target = resolve(destination)
if (target === resolve(dir) || target.startsWith(resolve(dir) + sep)) throw new Error('Backup must be outside AVIRA_DATA_DIR')
mkdirSync(target, { mode: 0o700 })
const db = new DatabaseSync(join(dir, 'avira.sqlite'), { readOnly: true, enableForeignKeyConstraints: true })
try {
  await backup(db, join(target, 'avira.sqlite'))
} finally { db.close() }
const media = join(dir, 'private-media')
if (existsSync(media)) cpSync(media, join(target, 'private-media'), { recursive: true, errorOnExist: true, force: false })
