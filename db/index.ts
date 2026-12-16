import { mkdirSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'

let database: DatabaseSync | undefined

export function getDataDirectory() {
  const dir = process.env.AVIRA_DATA_DIR
  if (!dir || !isAbsolute(dir)) throw new Error('AVIRA_DATA_DIR must be an absolute path')
  return dir
}

export function getDb() {
  if (!database) {
    const dir = getDataDirectory()
    mkdirSync(dir, { mode: 0o700, recursive: true })
    database = new DatabaseSync(join(dir, 'avira.sqlite'), { enableForeignKeyConstraints: true })
    database.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;')
  }
  return database
}

export const sql = {
  prepare(query: string) {
    const stmt = getDb().prepare(query)
    return {
      bind(...parameters: SQLInputValue[]) {
        return {
          first<T>() { return (stmt.get(...parameters) as T | undefined) ?? null },
          all<T = Record<string, unknown>>() { return { results: stmt.all(...parameters) as T[] } },
          run() { return stmt.run(...parameters) },
        }
      },
    }
  },
}
