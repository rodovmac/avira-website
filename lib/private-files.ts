import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getDataDirectory } from '../db'

function paths(owner: string, id: string) {
  if (!/^[a-f0-9]{64}$/.test(owner) || !/^[a-f0-9-]{36}$/i.test(id)) {
    throw new Error('Invalid private object key')
  }
  const dir = join(getDataDirectory(), 'private-media', owner)
  return { dir, file: join(dir, id + '.jpg') }
}

export async function readPrivateFile(owner: string, id: string) {
  const { file } = paths(owner, id)
  try {
    return await readFile(file)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export async function writePrivateFile(owner: string, id: string, bytes: Uint8Array) {
  const { dir, file } = paths(owner, id)
  const pending = file + '.tmp'
  await mkdir(dir, { mode: 0o700, recursive: true })
  try {
    await writeFile(pending, bytes, { mode: 0o600, flag: 'wx' })
    await rename(pending, file)
  } finally {
    await rm(pending, { force: true })
  }
}

export async function removePrivateFile(owner: string, id: string) {
  await rm(paths(owner, id).file, { force: true })
}
