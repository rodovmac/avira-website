import { test } from 'node:test'
import assert from 'node:assert/strict'
import { choices } from '../app/artwork-options.mjs'
import { fields, langs, translatable } from '../deploy/admin/desk-fields.mjs'

test('Artwork presets cover four languages and fit existing saved fields', () => {
  const available = new Set(['art', 'project', 'resale'].flatMap(fields))
  for (const [field, rows] of Object.entries(choices)) {
    assert(available.has(field) && translatable(field), field)
    for (const row of rows) {
      assert.equal(row.length, langs.length)
      assert(row.every((label) => label.trim() && label.length <= 260))
    }
    for (const i of langs.keys()) {
      assert.equal(new Set(rows.map((row) => row[i])).size, rows.length, field)
    }
  }
  assert(choices.style.some((row) => row[0] === 'Импрессионизм'))
  assert(choices.base.some((row) => row[0] === 'Льняной холст'))
})
