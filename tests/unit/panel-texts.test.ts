import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { groupByRoom } from '../../app/guide/guideData'
import { INFOGRAPHICS } from '../../src/museum/config/infographics'
import { hasPanel, opensPanel, SCENE_OBJECTS } from '../../src/museum/config/objects'
import { PANEL_TEXTS } from '../../src/museum/config/panelTexts'
import { TOUR_STOPS } from '../../src/museum/config/tour'
import { applyContent, bundledContent } from '../../src/museum/content/content'
import { useMuseum } from '../../src/museum/state/store'

const code = bundledContent()
const TEXTS = PANEL_TEXTS as Record<string, string>
const OLD = 'Interpretive text to be supplied by the workshop.'
const QUIET = ['dye-vat-ochre', 'dye-vat-iv']
const selected = (id: string) => {
  useMuseum.getState().select({ kind: 'object', id })
  return useMuseum.getState().selection?.id ?? null
}
const guide = () => groupByRoom(bundledContent()).flatMap((r) => r.objects.map((o) => o.id))

test('each of the twenty-four texts stands on its own piece', () => {
  assert.equal(Object.keys(TEXTS).length, 24)
  for (const [id, text] of Object.entries(TEXTS)) assert.equal(code.infographics.find((g) => g.id === id)?.body ?? code.objects.find((o) => o.id === id)?.description, text, id)
  assert.deepEqual(INFOGRAPHICS.filter((g) => !g.body.trim()).map((g) => g.id), [])
})

test('every text has its sources, and every source an address', () => {
  const rows = fs.readFileSync('docs/PANEL_SOURCES.md', 'utf8').split('\n').filter((l) => l.startsWith('| `')).map((l) => l.split(' | ').map((c) => c.replace(/^\| | \|$/g, '')))
  assert.deepEqual([...new Set(rows.map((r) => r[0].replaceAll('`', '')))].sort(), Object.keys(TEXTS).sort())
  for (const r of rows) {
    assert.equal(r.length, 4, r.join(' '))
    assert.ok(r[1] && r[2], r.join(' '))
    const files = [...r[3].matchAll(/\]\(\.\.\/([^)]+)\)/g)].map((m) => m[1])
    assert.ok(/^https:\/\/\S+$/.test(r[3]) || files.length, r[3])
    for (const f of files) assert.ok(fs.existsSync(f), f)
  }
})

test('only the two vats nobody has named are without words, and they open nothing', () => {
  assert.deepEqual(SCENE_OBJECTS.filter((o) => o.interactive && !hasPanel(o)).map((o) => o.id), QUIET)
  for (const id of QUIET) {
    assert.equal(selected(id), null)
    assert.ok(!guide().includes(id), id)
    assert.ok(!TOUR_STOPS.some((s) => s.item?.id === id), id)
  }
  assert.equal(selected('dye-vat-indigo'), 'dye-vat-indigo')
  assert.equal(selected('no-such-piece'), 'no-such-piece')
  assert.ok(opensPanel({ kind: 'artwork', id: 'dye-vat-iv' }))
})

test('every stop of the tour with a piece opens its panel', () => {
  for (const s of TOUR_STOPS) if (s.item) assert.ok(opensPanel(s.item), s.id)
})

test('saved content with the old sentence brings the new texts and leaves the two vats closed, until a curator writes about them', () => {
  const saved = (iv: string) => ({ objects: code.objects.map((o) => (o.id in TEXTS || QUIET.includes(o.id) ? { ...o, interactive: true, placeholder: true, description: o.id === 'dye-vat-iv' ? iv : OLD } : o)) })
  applyContent(saved(OLD))
  for (const id of QUIET) assert.equal(selected(id), null, id)
  for (const o of SCENE_OBJECTS) if (o.id in TEXTS) assert.equal(o.description, TEXTS[o.id], o.id)
  applyContent(saved('A bath of iron.'))
  assert.equal(selected('dye-vat-iv'), 'dye-vat-iv')
  assert.equal(selected('dye-vat-ochre'), null)
  applyContent({ objects: code.objects })
})
