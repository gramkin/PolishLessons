import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parse as parseYaml } from 'yaml'
import { CONTENT, DATA, SOURCES } from '../lib/paths'
import { readPolimorf } from '../lib/polimorf'
import { applyExclusions, applyStatuses, cardStatuses } from '../lib/status'
import {
  AGLT_SUFFIXES,
  buildFormIndex,
  parseFrequencyList,
  parseOverrides,
  rankLemmas,
} from '../lib/rank'

const FORM_LIMIT = 50000
const LEMMA_LIMIT = 5400

const freq = parseFrequencyList(readFileSync(SOURCES.frequency, 'utf8'), FORM_LIMIT)
const overrides = parseOverrides(readFileSync(DATA.overrides, 'utf8'))

const wanted = new Set<string>()
for (const { form } of freq) {
  wanted.add(form)
  for (const suffix of AGLT_SUFFIXES)
    if (form.endsWith(suffix)) wanted.add(form.slice(0, -suffix.length))
}

console.log('… reading PoliMorf (form pass)')
const formRows = await readPolimorf(SOURCES.polimorf, (row) => wanted.has(row.form.toLowerCase()))
const candidateLemmas = new Set(formRows.map((r) => r.lemma))
console.log('… reading PoliMorf (lemma pass)')
const lemmaRows = await readPolimorf(SOURCES.polimorf, (row) => candidateLemmas.has(row.lemma))

// Ids are stable: a lemma already registered keeps its id, so a re-rank that lets a new
// homograph in above it cannot hand that word the bare id and rename an existing card.
const reserved = new Map<string, string>()
if (existsSync(DATA.ranked)) {
  for (const entry of JSON.parse(readFileSync(DATA.ranked, 'utf8')) as {
    id: string
    lemma: string
  }[])
    if (!reserved.has(entry.lemma)) reserved.set(entry.lemma, entry.id)
}
for (const file of readdirSync(CONTENT.words)
  .filter((f) => f.endsWith('.yml'))
  .sort()) {
  const data = parseYaml(readFileSync(join(CONTENT.words, file), 'utf8')) as {
    words: { id: string; pl: string }[]
  }
  for (const word of data.words) if (!reserved.has(word.pl)) reserved.set(word.pl, word.id)
}

const index = buildFormIndex([...formRows, ...lemmaRows])
// A card's lemma keeps the card's id, whichever registry it came from.
const carded = new Set<string>()
for (const file of readdirSync(CONTENT.cards)
  .filter((f) => f.endsWith('.yml'))
  .sort()) {
  const card = parseYaml(readFileSync(join(CONTENT.cards, file), 'utf8')) as {
    id: string
    lemma: string
  }
  carded.add(card.lemma)
  if (!reserved.has(card.lemma)) reserved.set(card.lemma, card.id)
}
const ranked = rankLemmas(freq, index, overrides, {
  iterations: 5,
  limit: LEMMA_LIMIT,
  reserved,
  carded,
})
// `--out <path>` writes elsewhere, to compare a re-rank before it replaces the registry.
const outArg = process.argv.indexOf('--out')
const out = outArg >= 0 ? process.argv[outArg + 1]! : DATA.ranked

mkdirSync(dirname(out), { recursive: true })
writeFileSync(
  out,
  `${JSON.stringify(
    applyExclusions(applyStatuses(ranked, cardStatuses(CONTENT.cards)), overrides.excludeNotes),
    null,
    2,
  )}\n`,
)
console.log(
  `✓ ${out}: ${ranked.length} lemmas; top 10: ${ranked
    .slice(0, 10)
    .map((r) => r.lemma)
    .join(', ')}`,
)
