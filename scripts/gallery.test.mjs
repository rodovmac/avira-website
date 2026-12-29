import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { rooms, groups, atlasURL } from '../app/gallery-rooms.mjs'
import { placement } from '../app/gallery-render.mjs'

test('30 distinct interiors with localized titles and complete image grids', () => {
  assert.equal(rooms.length, 30)
  assert.equal(new Set(rooms.map(r => r[1])).size, 30)
  for (const [group, title] of rooms) {
    assert.ok(groups[group])
    assert.equal(title.split('|').filter(Boolean).length, 4)
  }
  for (const path of new Set(rooms.map((_, i) => atlasURL(i)))) {
    const png = readFileSync(new URL('../public' + path, import.meta.url))
    assert.equal(png.readUInt32BE(16), 1536)
    assert.equal(png.readUInt32BE(20), 1024)
  }
})

test('paintings fit without distortion, with and without presenter', () => {
  for (const i of rooms.keys()) for (const ratio of [0.4,1,2.5])
    for (const side of [null, 'left', 'right']) {
      const {x,y,w,h} = placement(ratio,1,i,1,!!side,side)
      assert.ok(x > 0 && y > 0 && x+w < 720 && y+h < 960)
      assert.ok(Math.abs(w/h-ratio) < 1e-6)
    }
})
