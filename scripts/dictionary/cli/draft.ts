import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse as parseYaml } from 'yaml'
import type { Aspect } from '../../../shared/dictionary'
import type { RankedLemma } from '../lib/rank'
import { stableJson } from '../lib/build'
import { buildDraft, renderBatchReport } from '../lib/draft'
import { CONTENT, DATA, SOURCES } from '../lib/paths'
import { readAllRegistries } from '../lib/registry'
import { phraseRows } from '../lib/phrase'
import { readPolimorf, tagHead } from '../lib/polimorf'
import { posOfHead } from '../lib/pos'
import { buildTokenIndex, readTatoeba } from '../lib/tatoeba'
import { readWiktionary } from '../lib/wiktionary'

const BATCH_SIZE = 200
const args = process.argv.slice(2)
const argValue = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}

const ranked = readAllRegistries()
const batch = argValue('--batch')
const ids = argValue('--ids')

let selected: RankedLemma[]
let label: string
if (ids) {
  const wanted = new Set(ids.split(','))
  selected = ranked.filter((r) => wanted.has(r.id))
  const missing = [...wanted].filter((id) => !selected.some((r) => r.id === id))
  if (missing.length > 0) throw new Error(`ids not in data/ranked.json: ${missing.join(', ')}`)
  label = 'pilot'
} else if (batch) {
  const n = Number(batch)
  selected = ranked.filter((r) => r.rank > (n - 1) * BATCH_SIZE && r.rank <= n * BATCH_SIZE)
  label = `batch-${String(n).padStart(2, '0')}`
} else {
  throw new Error('usage: pnpm dict:draft --batch N | --ids a,b,c')
}

const lemmas = new Set(selected.map((r) => r.lemma))
console.log(`… ${label}: ${selected.length} lemmas`)
const rows = await readPolimorf(SOURCES.polimorf, (row) => lemmas.has(row.lemma))
// An adjective or noun PoliMorf files only under a verb (zepsuty, pakowanie) borrows that
// verb's participle or gerund rows (borrowedRows), so read the verb in two more passes.
const orphans = new Set(
  selected
    .filter((e) => e.pos === 'adj' || e.pos === 'noun')
    .filter((e) => !rows.some((r) => r.lemma === e.lemma && posOfHead(tagHead(r.tag)) === e.pos))
    .map((e) => e.lemma),
)
if (orphans.size > 0) {
  const heads = new Set(['ppas', 'pact', 'ger'])
  const sources = await readPolimorf(
    SOURCES.polimorf,
    (row) => orphans.has(row.form) && heads.has(tagHead(row.tag)),
  )
  const verbs = new Set(sources.map((r) => r.lemma))
  if (verbs.size > 0)
    rows.push(...(await readPolimorf(SOURCES.polimorf, (row) => verbs.has(row.lemma))))
}
// A multi-word noun (dowód osobisty) has no PoliMorf rows of its own: phraseRows declines it
// from its words' rows, read in two passes — the words as written, then their whole lemmas.
const phrases = selected.filter((e) => e.pos === 'noun' && e.lemma.includes(' '))
if (phrases.length > 0) {
  const words = new Set(phrases.flatMap((e) => e.lemma.toLowerCase().split(' ')))
  const wordRows = await readPolimorf(SOURCES.polimorf, (row) => words.has(row.form))
  const wordLemmas = new Set(wordRows.map((r) => r.lemma))
  const source = await readPolimorf(SOURCES.polimorf, (row) => wordLemmas.has(row.lemma))
  for (const entry of phrases) rows.push(...phraseRows(entry.lemma, source))
}
const wiki = await readWiktionary(SOURCES.wiktionary, lemmas)
const sentences = await readTatoeba({
  pol: SOURCES.tatoebaPol,
  links: SOURCES.tatoebaLinks,
  rus: SOURCES.tatoebaRus,
})
const tokenIndex = buildTokenIndex(sentences)

mkdirSync(DATA.drafts, { recursive: true })
mkdirSync(DATA.batches, { recursive: true })
// A card's `aspect:` stands in when Wiktionary does not tag the verb (see buildDraft).
function cardAspect(id: string) {
  const path = join(CONTENT.cards, `${id}.yml`)
  if (!existsSync(path)) return null
  return (parseYaml(readFileSync(path, 'utf8')) as { aspect?: Aspect }).aspect ?? null
}

const drafts = selected.map((entry) => {
  const draft = buildDraft(
    entry,
    rows,
    wiki.get(entry.lemma) ?? [],
    sentences,
    tokenIndex,
    cardAspect(entry.id),
  )
  writeFileSync(join(DATA.drafts, `${entry.id}.json`), stableJson(draft))
  return draft
})
writeFileSync(join(DATA.batches, `${label}.md`), renderBatchReport(label, drafts))
console.log(`✓ ${drafts.length} drafts in ${DATA.drafts}, report ${DATA.batches}/${label}.md`)
