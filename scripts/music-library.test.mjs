import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'

test('CC0 entries are unique, documented and match the actual audio files', () => {
  const root = new URL('../public/music/cc0/', import.meta.url)
  const { license, albums, tracks } = JSON.parse(
    readFileSync(new URL('tracks.json', root)),
  )
  assert.equal(license, 'https://creativecommons.org/publicdomain/zero/1.0/')
  assert.equal(new Set(tracks.map((x) => x.sha256)).size, tracks.length)
  assert.deepEqual(
    readdirSync(root)
      .filter((x) => x.endsWith('.mp3'))
      .sort(),
    tracks.map((x) => x.id + '.mp3').sort(),
  )
  assert.equal(new Set(tracks.map((x) => x.genre)).size, 8)
  for (const x of tracks) {
    assert.match(
      x.source,
      /^https:\/\/(archive.org|commons.wikimedia.org|freemusicarchive.org)\//,
    )
    assert.ok((x.artist && x.title && x.mirror) || albums[x.id[0]]?.rights)
    assert.ok(x.seconds >= 50 && x.seconds <= 60 && x.mood)
    const bytes = readFileSync(new URL(x.id + '.mp3', root))
    assert.equal(createHash('sha256').update(bytes).digest('hex'), x.sha256)
  }
})
