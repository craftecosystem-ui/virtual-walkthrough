import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VIDEOS } from '../../src/museum/config/videos'
import { LANGS, loadWords } from '../../src/museum/i18n/core'
import { filmFile, filmWords, shownAt } from '../../src/museum/media/filmWords'

const walls = VIDEOS.filter((v) => v.kind !== 'portrait')

test('the titles over our own films are in the language of the visit', async () => {
  assert.equal(walls.length, 4)
  for (const v of walls) {
    const english = filmWords(v, 'en')
    assert.ok(english, v.id)
    for (const { id: lang } of LANGS) {
      if (lang === 'en') continue
      await loadWords(lang)
      const own = filmWords(v, lang)
      assert.ok(own, `${lang} ${v.id}`)
      own.cards.forEach((c, i) => {
        assert.ok(c.title && c.line, `${lang} ${v.id}: an empty line`)
        assert.notEqual(c.title, english.cards[i].title, `${lang} ${v.id}`)
        assert.notEqual(c.line, english.cards[i].line, `${lang} ${v.id}`)
        assert.ok(c.note, `${lang} ${v.id}: no word that the film is a placeholder`)
        assert.notEqual(c.note, english.cards[i].note, `${lang} ${v.id}`)
      })
    }
  }
})

test('the welcome film opens with the name of the exhibition', () => {
  const v = walls.find((x) => x.id === 'welcome-film')!
  assert.deepEqual(filmWords(v, 'en')!.cards[0], { title: 'Hand Block Printing', line: 'Welcome Film', note: 'Placeholder film — footage to be supplied by the workshop', ground: 'light', printed: 1 })
})

test('the words are dark on pale cloth and pale on dark cloth, each title for the ground it stands on', () => {
  const grounds = (id: string) => filmWords(walls.find((x) => x.id === id)!, 'en')!.cards.map((c) => c.ground)
  assert.deepEqual(grounds('welcome-film'), ['light', 'light'])
  assert.deepEqual(grounds('theatre-film'), ['dark', 'dark'])
  assert.deepEqual(grounds('process-film-1'), ['light', 'light'])
  assert.deepEqual(grounds('process-film-2'), ['light', 'dark'])
})

test('the cloth is calmed only as far down as it is printed, and not at all where it is bare', () => {
  const printed = (id: string) => filmWords(walls.find((x) => x.id === id)!, 'en')!.cards.map((c) => c.printed)
  assert.deepEqual(printed('welcome-film'), [1, 1])
  assert.deepEqual(printed('theatre-film'), [1, 1])
  assert.deepEqual(printed('process-film-1'), [0, 0.53])
  assert.deepEqual(printed('process-film-2'), [0, 1])
})

test('a film put in by the museum and the makers\' portraits get no titles', () => {
  const v = walls[0]
  assert.equal(filmWords({ ...v, src: '/uploads/videos/own.mp4' }, 'ur'), null)
  for (const p of VIDEOS.filter((x) => x.kind === 'portrait')) assert.equal(filmWords(p, 'ur'), null)
  assert.equal(filmFile('/uploads/videos/own.mp4'), '/uploads/videos/own.mp4')
  assert.notEqual(filmFile(v.src), v.src)
  assert.notEqual(filmFile(v.poster), v.poster)
})

test('a title stands in its time only, and on the still picture where the film has it', () => {
  assert.equal(shownAt([1, 8, 1.4], 0.5), 0)
  assert.equal(shownAt([1, 8, 1.4], 4), 1)
  assert.equal(shownAt([1, 8, 1.4], 8.5), 0)
  const at = (id: string) => {
    const w = filmWords(walls.find((x) => x.id === id)!, 'en')!
    return shownAt(w.spans[0], w.still)
  }
  assert.ok(at('welcome-film') > 0.99)
  assert.ok(at('theatre-film') > 0.99)
  assert.equal(at('process-film-1'), 0)
})
