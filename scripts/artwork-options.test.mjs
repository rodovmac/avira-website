import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  choices,
  numericChoices,
  normalizeMeasurement,
} from '../app/artwork-options.mjs'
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

test('Artwork dimensions and years use plain numeric strings', () => {
  assert.equal(numericChoices.year[0], String(new Date().getFullYear()))
  assert(numericChoices.width.includes('35'))
  assert(numericChoices.height.includes('25'))
  assert(numericChoices.depth.includes('1.5'))
  for (const [field, values] of Object.entries(numericChoices)) {
    assert.equal(values.length, new Set(values).size)
    for (const value of values)
      assert.equal(normalizeMeasurement(field, value), value)
  }
  assert.equal(normalizeMeasurement('width', '34,75'), '34.75')
  assert.equal(normalizeMeasurement('year', '1889'), '1889')
  assert.equal(normalizeMeasurement('year', '25'), null)
  assert.equal(normalizeMeasurement('depth', ''), '')
})
