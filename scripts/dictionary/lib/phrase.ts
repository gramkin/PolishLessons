import type { MorphRow } from './polimorf'

// Readings a phrase's head noun and its agreeing words may have.
const NOUN_HEADS = ['subst', 'ger']
const AGREEING_HEADS = ['adj', 'ppas', 'pact']
// A term (dowód osobisty, park narodowy) is not addressed, so the vocative is left out.
const PHRASE_CASES = ['nom', 'gen', 'dat', 'acc', 'inst', 'loc']

interface Reading {
  row: MorphRow
  head: string
  num: string
  cases: string[]
  genders: string[]
}

function read(row: MorphRow): Reading {
  const [head, num, cases, genders] = row.tag.split(':')
  return {
    row,
    head: head!,
    num: num ?? '',
    cases: (cases ?? '').split('.'),
    genders: (genders ?? '').split('.'),
  }
}

// Gerunds and participles are also filed in their negated forms (nieurwanie).
const affirmative = (r: Reading) =>
  !['ger', 'ppas', 'pact'].includes(r.head) || r.row.tag.endsWith(':aff')
const isAgreeing = (r: Reading) =>
  AGREEING_HEADS.includes(r.head) &&
  affirmative(r) &&
  (r.head !== 'adj' || r.row.tag.endsWith(':pos'))

function matchCase(source: string, form: string): string {
  return source[0] && source[0] !== source[0].toLowerCase()
    ? form[0]!.toUpperCase() + form.slice(1)
    : form
}

/**
 * Declines a multi-word noun (dowód osobisty, umowa najmu, Boże Narodzenie) from PoliMorf rows:
 * the first word with a nominative noun reading is the head, the words next to it that agree with
 * it in the nominative (osobisty, Boże) follow its case and number, and every other word stays as
 * written (najmu, dla pieszych). Returns rows tagged like a noun's, with the phrase as lemma, or
 * an empty list when the phrase has no head or a cell cannot be built.
 */
export function phraseRows(lemma: string, rows: MorphRow[]): MorphRow[] {
  const tokens = lemma.split(' ')
  if (tokens.length < 2) return []
  const byForm = new Map<string, Reading[]>()
  for (const row of rows) {
    const list = byForm.get(row.form) ?? []
    list.push(read(row))
    byForm.set(row.form, list)
  }
  const readingsOf = (token: string) => byForm.get(token.toLowerCase()) ?? []

  let headIndex = -1
  let head: Reading | undefined
  for (const [i, token] of tokens.entries()) {
    const nouns = readingsOf(token).filter(
      (r) => NOUN_HEADS.includes(r.head) && affirmative(r) && r.cases.includes('nom'),
    )
    const pick =
      nouns.find((r) => r.head === 'subst' && r.row.lemma === token.toLowerCase()) ??
      nouns.find((r) => r.head === 'subst') ??
      nouns[0]
    if (pick) {
      headIndex = i
      head = pick
      break
    }
  }
  if (!head) return []
  const gender = head.genders[0]!

  // Agreement spreads outwards from the head and stops at the first word that does not agree.
  // An adjective reading wins over a participle one (mielony, not a form of mielić), and the
  // word then declines within that reading only, so mielony never turns into mielący.
  const agreeing = new Map<number, Reading>()
  const agrees = (i: number) => {
    const candidates = readingsOf(tokens[i]!).filter(
      (r) =>
        isAgreeing(r) &&
        r.num === head.num &&
        r.cases.includes('nom') &&
        r.genders.includes(gender),
    )
    const reading = candidates.find((r) => r.head === 'adj') ?? candidates[0]
    if (reading) agreeing.set(i, reading)
    return reading !== undefined
  }
  for (let i = headIndex - 1; i >= 0 && agrees(i); i -= 1);
  for (let i = headIndex + 1; i < tokens.length && agrees(i); i += 1);

  const lemmaRows = (lemmaOf: string, heads: (r: Reading) => boolean) =>
    rows.map(read).filter((r) => r.row.lemma === lemmaOf && heads(r))
  const headRows = lemmaRows(
    head.row.lemma,
    (r) => r.head === head.head && affirmative(r) && r.genders.includes(gender),
  )
  const agreeingRows = new Map(
    [...agreeing].map(
      ([i, reading]) =>
        [i, lemmaRows(reading.row.lemma, (r) => r.head === reading.head && isAgreeing(r))] as const,
    ),
  )

  const out: MorphRow[] = []
  const seen = new Set<string>()
  for (const headRow of headRows) {
    for (const c of headRow.cases.filter((x) => PHRASE_CASES.includes(x))) {
      const words: string[] = []
      for (const [i, token] of tokens.entries()) {
        if (i === headIndex) words.push(matchCase(token, headRow.row.form))
        else if (agreeingRows.has(i)) {
          const match = agreeingRows
            .get(i)!
            .find((r) => r.num === headRow.num && r.cases.includes(c) && r.genders.includes(gender))
          if (!match) return []
          words.push(matchCase(token, match.row.form))
        } else words.push(token)
      }
      const row = { form: words.join(' '), lemma, tag: `subst:${headRow.num}:${c}:${gender}` }
      const key = `${row.form}\t${row.tag}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push(row)
    }
  }
  return out
}
