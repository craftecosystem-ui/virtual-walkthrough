/**
 * The rounds of way-in.mjs in one table, however many machines they were measured on.
 *   node scripts/look/table.mjs <dir with figures.jsonl files, at any depth>
 * On different machines only the pairs of one round stand beside each other fairly: so the last column compares within each round.
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export function table(all) {
  const kinds = new Map()
  for (const l of all) {
    const key = `${l.tier} | ${l.line} | ${l.what}`
    kinds.set(key, [...(kinds.get(key) ?? []), l])
  }
  const mid = (n) => n.sort((a, b) => a - b)[n.length >> 1]
  const cell = (list, of) => `${mid(list.map((l) => l[of])).toFixed(1)} (${list.map((l) => l[of].toFixed(1)).join(', ')})`
  const rows = [...kinds].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, list]) => {
    const beside = list.map((l) => [l, all.find((m) => m.what === 'main' && m.tier === l.tier && m.line === l.line && m.round === l.round)]).filter(([l, m]) => m && l.what !== 'main').map(([l, m]) => (l.sum / m.sum - 1) * 100)
    return `| ${key} | ${cell(list, 'ready')} | ${cell(list, 'sum')} | ${cell(list, 'last')} | ${cell(list, 'before')} | ${cell(list, 'after')} | ${beside.length ? `${Math.round(mid(beside))} % (${beside.map((n) => Math.round(n)).join(', ')})` : ''} |`
  })
  return ['| quality | line | what | "Enter" | with the halts of the next 30 s | last file | longest halt before | in the rooms | that sum beside main in the same round |', '|---|---|---|---|---|---|---|---|---|', ...rows].join('\n')
}

export const figures = (file) => fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = fs.existsSync(process.argv[2]) ? fs.readdirSync(process.argv[2], { recursive: true }).filter((f) => path.basename(f) === 'figures.jsonl') : []
  const all = files.sort().flatMap((f) => figures(path.join(process.argv[2], f)))
  const text = `Seconds; the middle, each round in brackets.\n\n${table(all)}`
  console.log(text)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`)
  if (!all.length) process.exit(1)
}
