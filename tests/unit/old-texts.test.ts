import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SCENE_OBJECTS } from '../../src/museum/config/objects'
import { applyContent, bundledContent } from '../../src/museum/content/content'
import { giveWay } from '../../src/museum/content/giveWay'
import { OLD_TEXTS } from '../../src/museum/content/oldTexts'

const code = bundledContent()
const OLD_FILM = 'Placeholder film generated for layout and audio calibration. Replace `src` with the final footage.'
const OLD_BLANK = 'Interpretive text to be supplied by the workshop.'
const OLD_CAPTURE = 'Artisan Capture — coming soon'
const object = (id: string) => code.objects.find((o) => o.id === id)!
const one = (o: object) => giveWay({ objects: [o] }, code).objects[0] as Record<string, unknown>

test('the list holds thirty-three sentences, and none of them stands in the code', () => {
  assert.equal(OLD_TEXTS.size, 33)
  const said = JSON.stringify(code)
  for (const t of OLD_TEXTS) assert.ok(!said.includes(JSON.stringify(t)), t)
})

test('an old sentence gives way to the text of the code for that very field', () => {
  const saved = { videos: code.videos.map((v) => ({ ...v, description: OLD_FILM })) }
  assert.deepEqual(giveWay(saved, code).videos.map((v) => v.description), code.videos.map((v) => v.description))
  const capture = one({ ...object('artisan-capture-1'), title: OLD_CAPTURE, description: OLD_CAPTURE })
  assert.equal(capture.title, object('artisan-capture-1').title)
  assert.equal(capture.description, object('artisan-capture-1').description)
  assert.notEqual(capture.title, capture.description)
})

test('the two small screens are named after what they show, also where the old names are saved', () => {
  const small = code.videos.filter((v) => v.kind === 'portrait')
  assert.deepEqual(small.map((v) => v.title), ['Printing with the Block', 'Dyeing the Cloth'])
  const saved = { videos: small.map((v, i) => ({ ...v, title: `Meet the Maker — Portrait ${'I'.repeat(i + 1)}`, description: 'A short portrait film of the craft.', i18n: { hi: { title: 'पुराना' } } })) }
  assert.deepEqual(giveWay(saved, code).videos.map((v) => [v.title, v.description, v.i18n]), small.map((v) => [v.title, v.description, { hi: {} }]))
  assert.equal(giveWay({ videos: [{ ...small[0], title: 'Meet the Maker — Asha' }] }, code).videos[0].title, 'Meet the Maker — Asha')
})

test('where the code says nothing, nothing is said', () => {
  assert.equal(object('dye-vat-iv').description, undefined)
  assert.ok(!('description' in one({ ...object('dye-vat-iv'), description: OLD_BLANK })))
  const panel = code.infographics.find((i) => i.id === 'info-dyes')!
  const old = 'Curatorial text to be supplied by the workshop. This panel will present verified content only.'
  assert.equal(giveWay({ infographics: [{ ...panel, body: old }] }, code).infographics[0].body, panel.body)
})

test('a text of a curator stays, and so does one that only contains an old sentence', () => {
  for (const mine of ['Dipped and rinsed four times.', `${OLD_BLANK} Ask at the desk.`, ` ${OLD_BLANK}`, OLD_BLANK.toLowerCase(), '']) assert.equal(one({ ...object('wash-tank'), description: mine }).description, mine)
})

test('the curator’s other changes to the same item stay', () => {
  const saved = { ...object('india-map-wall'), title: 'Our Map', height: 4, description: OLD_BLANK }
  const seen = one(saved)
  assert.equal(seen.title, 'Our Map')
  assert.equal(seen.height, 4)
  assert.equal(seen.description, object('india-map-wall').description)
  assert.equal(saved.description, OLD_BLANK)
})

test('a line under a link follows its link, also when the curator changed their order', () => {
  const board = object('library-resources')
  const [guide, capture, books] = board.links!
  const late = 'How the artisans and blocks are recorded in 3D — to be supplied'
  const links = [{ ...capture, note: late }, guide, { label: 'Our own', note: 'Link to be supplied by the workshop' }] as object[]
  assert.deepEqual(one({ ...board, links }).links, [capture, guide, { label: 'Our own', note: '' }])
  assert.deepEqual(one({ ...board, links: [guide, capture, { label: 'Future publications', note: 'Catalogues and research papers — to be supplied by the workshop' }] }).links, [guide, capture, books])
})

test('a saved translation of an old sentence goes with it, other translations stay', () => {
  const seen = one({ ...object('india-map-wall'), description: OLD_BLANK, i18n: { hi: { title: 'मेरा नक़्शा', description: 'पुराना' }, bn: { description: 'পুরোনো' } } })
  assert.deepEqual(seen.i18n, { hi: { title: 'मेरा नक़्शा' }, bn: {} })
})

test('a piece the code does not know loses the old sentence, and keeps its name', () => {
  assert.deepEqual(one({ id: 'mine', title: OLD_CAPTURE, description: OLD_BLANK }), { id: 'mine', title: OLD_CAPTURE, description: '' })
})

test('visitors read the code’s text, a page opened to see what is saved shows the saved one', () => {
  const saved = { objects: code.objects.map((o) => (o.id === 'india-map-wall' ? { ...o, description: OLD_BLANK } : o)) }
  const seen = () => SCENE_OBJECTS.find((o) => o.id === 'india-map-wall')!.description
  applyContent(saved)
  assert.equal(seen(), object('india-map-wall').description)
  applyContent(saved, true)
  assert.equal(seen(), OLD_BLANK)
  applyContent(saved)
  assert.equal(seen(), object('india-map-wall').description)
})
