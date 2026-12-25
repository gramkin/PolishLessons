import { parse as parseYaml } from 'yaml'
import { type CardDepth, AGLT_SUFFIXES, type CardPos } from '../../../shared/dictionary'
import { assignId } from './ids'
import { tagHead, type MorphRow } from './polimorf'
import { posForHeads } from './pos'

export { AGLT_SUFFIXES }

export interface FormIndex {
  forms: Map<string, Set<string>>
  lemmaHeads: Map<string, Map<string, number>>
  /** How many distinct forms each lemma has. */
  formCounts: Map<string, number>
  /** Each lemma's forms, lowercased. */
  lemmaForms: Map<string, Set<string>>
}

export interface FrequencyEntry {
  form: string
  count: number
}

/**
 * Why a lemma is excluded. A closed vocabulary so the registry can be checked:
 * form-of and variant-of point at the card that owns the paradigm, the rest stand alone.
 */
export const EXCLUSION_REASONS = [
  'form-of',
  'variant-of',
  'foreign',
  'proper-noun',
  'no-corpus',
  'not-a-lemma',
] as const
export type ExclusionReason = (typeof EXCLUSION_REASONS)[number]

/** Reasons that name the card carrying the word instead. */
export const REASONS_NEEDING_SEE: readonly ExclusionReason[] = ['form-of', 'variant-of']

export interface ExclusionNote {
  why: ExclusionReason
  /** The card that owns this form; required for form-of and variant-of, absent otherwise. */
  see?: string
}

export interface Overrides {
  forms: Record<string, string>
  add: { lemma: string; pos: CardPos; forms: string[] }[]
  exclude: string[]
  /** Short machine-readable reason per excluded id; the prose stays in YAML comments. */
  excludeNotes: Record<string, ExclusionNote>
  pos: Record<string, CardPos>
}

export interface RankedLemma {
  /** Format of the card for this lemma; null when no card exists yet. */
  format?: number | null
  /** Depth of the card for this lemma; null when no card exists yet. */
  depth?: CardDepth | null
  /** Why this lemma is excluded, or null when it is not; stamped from data/overrides.yml. */
  excluded?: ExclusionNote | null
  rank: number
  id: string
  lemma: string
  pos: CardPos
  estimatedCount: number
  override: boolean
}

export function buildFormIndex(rows: Iterable<MorphRow>): FormIndex {
  const forms = new Map<string, Set<string>>()
  const lemmaHeads = new Map<string, Map<string, number>>()
  const lemmaForms = new Map<string, Set<string>>()
  for (const row of rows) {
    const key = row.form.toLowerCase()
    if (!forms.has(key)) forms.set(key, new Set())
    forms.get(key)!.add(row.lemma)
    if (!lemmaForms.has(row.lemma)) lemmaForms.set(row.lemma, new Set())
    lemmaForms.get(row.lemma)!.add(key)
    if (!lemmaHeads.has(row.lemma)) lemmaHeads.set(row.lemma, new Map())
    const heads = lemmaHeads.get(row.lemma)!
    const head = tagHead(row.tag)
    heads.set(head, (heads.get(head) ?? 0) + 1)
  }
  const formCounts = new Map([...lemmaForms].map(([lemma, set]) => [lemma, set.size]))
  return { forms, lemmaHeads, formCounts, lemmaForms }
}

export function lemmaCandidates(index: FormIndex, form: string): Set<string> {
  const direct = index.forms.get(form)
  if (direct) return direct
  for (const suffix of AGLT_SUFFIXES) {
    if (form.length > suffix.length && form.endsWith(suffix)) {
      const stem = index.forms.get(form.slice(0, -suffix.length))
      if (stem) return stem
    }
  }
  return new Set()
}

export function parseFrequencyList(text: string, limit: number): FrequencyEntry[] {
  const entries: FrequencyEntry[] = []
  for (const line of text.split('\n')) {
    const [form, count] = line.trim().split(/\s+/)
    if (!form || !count) continue
    entries.push({ form: form.toLowerCase(), count: Number(count) })
    if (entries.length === limit) break
  }
  return entries
}

export function parseOverrides(yamlText: string): Overrides {
  const raw = (parseYaml(yamlText) ?? {}) as Partial<Overrides>
  return {
    forms: raw.forms ?? {},
    add: raw.add ?? [],
    exclude: raw.exclude ?? [],
    excludeNotes: raw.excludeNotes ?? {},
    pos: raw.pos ?? {},
  }
}

/**
 * PoliMorf files many adjective forms a second time as nouns of their own — «stara»,
 * «młoda», «dobre», «moje». Where such a noun competes for a form with the adjective it
 * is a form of, the form is the adjective's: with few forms of its own the noun would
 * otherwise claim most of it. A noun with a card of its own («jasne», «wszyscy», «druga»)
 * was judged a word in its own right and keeps its share.
 */
function withoutSubstantivized(
  candidates: string[],
  index: FormIndex,
  carded: Set<string>,
): string[] {
  const adjectives = candidates.filter((l) => index.lemmaHeads.get(l)?.has('adj'))
  const pureNoun = (l: string) => {
    const heads = [...(index.lemmaHeads.get(l)?.keys() ?? [])]
    return heads.length > 0 && heads.every((h) => h === 'subst')
  }
  const kept = candidates.filter(
    (l) =>
      !(
        pureNoun(l) &&
        !carded.has(l) &&
        adjectives.some((a) => a !== l && index.lemmaForms.get(a)?.has(l.toLowerCase()))
      ),
  )
  return kept.length > 0 ? kept : candidates
}

function isLowercase(lemma: string): boolean {
  return lemma === lemma.toLowerCase()
}

export function rankLemmas(
  freq: FrequencyEntry[],
  index: FormIndex,
  overrides: Overrides,
  options: {
    iterations: number
    limit: number
    reserved: Map<string, string>
    /** Lemmas with a card: a noun among them is a word of its own, never folded. */
    carded?: Set<string>
  },
): RankedLemma[] {
  const excluded = new Set(overrides.exclude)
  const formCount = new Map(freq.map((e) => [e.form, e.count]))
  const overridden = new Set<string>([
    ...Object.values(overrides.forms),
    ...overrides.add.map((a) => a.lemma),
    ...Object.keys(overrides.pos),
  ])
  const addedForms = new Set(overrides.add.flatMap((a) => a.forms))

  const resolved = freq
    .filter((entry) => !addedForms.has(entry.form))
    .map((entry) => {
      const forced = overrides.forms[entry.form]
      if (forced) return { form: entry.form, count: entry.count, candidates: [forced] }
      const all = [...lemmaCandidates(index, entry.form)].filter((l) => !excluded.has(l))
      const lower = all.filter(isLowercase)
      const kept = lower.length > 0 ? lower : all
      return {
        form: entry.form,
        count: entry.count,
        candidates: withoutSubstantivized(kept, index, options.carded ?? new Set()),
      }
    })
    .filter((r) => r.candidates.length > 0)

  let totals = new Map<string, number>()
  for (const r of resolved) {
    for (const lemma of r.candidates)
      totals.set(lemma, (formCount.get(lemma.toLowerCase()) ?? 0) + 1)
  }
  // Shares follow each lemma's total, except for a form that is itself one candidate's
  // dictionary form («prawie» is the particle and the locative of «prawo»). There each
  // lemma claims what it produces of that one form — its total spread over its forms —
  // or the big word swallows the small one whole and the particle vanishes. Applying the
  // spread everywhere instead lets rare lemmas that share a frequent word's oblique forms
  // (adjective «świni», «południ») feed on them.
  const perForm = (lemma: string) => (totals.get(lemma) ?? 0) / (index.formCounts.get(lemma) ?? 1)
  const byTotal = (lemma: string) => totals.get(lemma) ?? 0
  const claims = resolved.map((r) =>
    r.candidates.some((l) => l.toLowerCase() === r.form) ? perForm : byTotal,
  )
  for (let i = 0; i < options.iterations; i++) {
    const next = new Map<string, number>()
    for (const [k, r] of resolved.entries()) {
      const claim = claims[k]!
      const weight = r.candidates.reduce((sum, l) => sum + claim(l), 0)
      for (const lemma of r.candidates) {
        const share = weight > 0 ? (r.count * claim(lemma)) / weight : r.count / r.candidates.length
        next.set(lemma, (next.get(lemma) ?? 0) + share)
      }
    }
    totals = next
  }

  for (const added of overrides.add) {
    const count = added.forms.reduce((sum, form) => sum + (formCount.get(form) ?? 0), 0)
    totals.set(added.lemma, (totals.get(added.lemma) ?? 0) + count)
  }

  const addedPos = new Map(overrides.add.map((a) => [a.lemma, a.pos]))
  const sorted = [...totals.entries()]
    .filter(([lemma]) => !excluded.has(lemma))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pl'))
    .slice(0, options.limit)

  const taken = new Set<string>()
  return sorted.map(([lemma, count], i) => ({
    rank: i + 1,
    id: assignId(lemma, options.reserved, taken),
    lemma,
    pos:
      overrides.pos[lemma] ??
      addedPos.get(lemma) ??
      posForHeads(index.lemmaHeads.get(lemma) ?? new Map()),
    estimatedCount: Math.round(count),
    override: overridden.has(lemma),
  }))
}
