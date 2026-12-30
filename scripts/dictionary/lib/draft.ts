import type { Aspect, CardPos, FormsTable } from '../../../shared/dictionary'
import { buildParadigm } from './paradigm'
import { tagHead, type MorphRow } from './polimorf'
import { posOfHead } from './pos'
import type { RankedLemma } from './rank'
import { candidatesForForm, pickCandidates, type TatoebaSentence } from './tatoeba'
import {
  aspectOf,
  chooseAudio,
  mergeEntries,
  selectEntries,
  type WikiEntry,
  type WikiSense,
} from './wiktionary'

export interface Draft {
  id: string
  lemma: string
  rank: number
  pos: CardPos
  override: boolean
  aspect: Aspect | null
  grammarLabel: string | null
  ipa: string | null
  audioFile: string | null
  allForms: string[]
  tables: FormsTable[]
  mismatches: string[]
  wiktionary: {
    found: boolean
    senses: WikiSense[]
    translationsRu: { word: string; senseIndex: string | null }[]
    related: string[]
  }
  candidates: TatoebaSentence[]
  formCandidates: Record<string, TatoebaSentence[]>
  etymology: string[]
  idioms: string[]
  synonyms: string[]
  antonyms: string[]
}

// Negated forms are mechanical (nie + affirmative), so they get a rule line instead of examples.
export function affirmativeForms(allForms: string[]): string[] {
  const set = new Set(allForms.map((f) => f.toLowerCase()))
  return allForms.filter(
    (form) => !(form.toLowerCase().startsWith('nie') && set.has(form.toLowerCase().slice(3))),
  )
}

// Heads whose rows can stand in for an adjective or noun lemma PoliMorf lacks.
const BORROWED_HEADS: Partial<Record<CardPos, string[]>> = { adj: ['ppas', 'pact'], noun: ['ger'] }

/**
 * PoliMorf files some adjectives (zepsuty, wiodący) and nouns (pakowanie) only as a verb's
 * participle or verbal noun, so the lemma has no rows of its own. Re-tag that verb's affirmative
 * participle or gerund rows as the card's adj or subst rows; empty when the lemma has its own.
 */
export function borrowedRows(rows: MorphRow[], lemma: string, pos: CardPos): MorphRow[] {
  const heads = BORROWED_HEADS[pos]
  if (!heads) return []
  if (rows.some((r) => r.lemma === lemma && posOfHead(tagHead(r.tag)) === pos)) return []
  const source = rows.find((r) => {
    const [head, num, cases] = r.tag.split(':')
    return (
      r.form === lemma && heads.includes(head!) && num === 'sg' && cases!.split('.').includes('nom')
    )
  })
  if (!source) return []
  const head = tagHead(source.tag)
  return rows
    .filter((r) => r.lemma === source.lemma && tagHead(r.tag) === head && r.tag.endsWith(':aff'))
    .map((r) => {
      const [, num, cases, gender] = r.tag.split(':')
      const tag =
        pos === 'adj' ? `adj:${num}:${cases}:${gender}:pos` : `subst:${num}:${cases}:${gender}`
      return { form: r.form, lemma, tag }
    })
}

/** A verb's aspect from PoliMorf's infinitive tag: inf:imperf, inf:perf or inf:imperf.perf. */
export function aspectFromTags(rows: MorphRow[], lemma: string): Aspect | null {
  const tags = rows.filter((r) => r.lemma === lemma && r.tag.startsWith('inf:')).map((r) => r.tag)
  const imperf = tags.some((t) => t.split(':')[1]!.split('.').includes('imperf'))
  const perf = tags.some((t) => t.split(':')[1]!.split('.').includes('perf'))
  if (imperf && perf) return 'biaspectual'
  if (imperf) return 'imperf'
  if (perf) return 'perf'
  return null
}

export function buildDraft(
  entry: RankedLemma,
  rows: MorphRow[],
  wikiEntries: WikiEntry[],
  sentences: TatoebaSentence[],
  tokenIndex: Map<string, number[]>,
  /** The card's own `aspect:`, used when Wiktionary has no aspect tag for the verb or has both. */
  cardAspect: Aspect | null = null,
): Draft {
  const selected = wikiEntries.length > 0 ? selectEntries(wikiEntries, entry.pos) : []
  const merged = mergeEntries(selected)
  // Without an aspect the paradigm has no compound future and titles a perfective's future
  // «Настоящее время», so a verb Wiktionary leaves untagged takes the aspect from its card,
  // and failing that from PoliMorf. The card also decides when Wiktionary gives both aspects:
  // «unosić» is imperfective, and its rare perfective homonym would retitle the present table.
  const wikiAspect = aspectOf(selected)
  const aspect =
    entry.pos === 'verb'
      ? ((wikiAspect === 'biaspectual' ? cardAspect : null) ??
        wikiAspect ??
        cardAspect ??
        aspectFromTags(rows, entry.lemma))
      : null
  const own = [...rows, ...borrowedRows(rows, entry.lemma, entry.pos)]
  const paradigm = buildParadigm(entry.pos, entry.lemma, own, merged.forms, aspect)
  return {
    id: entry.id,
    lemma: entry.lemma,
    rank: entry.rank,
    pos: entry.pos,
    override: entry.override,
    aspect,
    grammarLabel: paradigm.grammarLabel,
    ipa: merged.ipa,
    audioFile: chooseAudio(selected, entry.lemma),
    allForms: paradigm.allForms,
    tables: paradigm.tables,
    mismatches: paradigm.mismatches,
    wiktionary: {
      found: selected.length > 0,
      senses: merged.senses,
      translationsRu: merged.translationsRu,
      related: merged.related,
    },
    candidates: pickCandidates(sentences, tokenIndex, paradigm.allForms, 30),
    formCandidates: Object.fromEntries(
      affirmativeForms(paradigm.allForms).map((form) => [
        form,
        candidatesForForm(sentences, tokenIndex, form, 8),
      ]),
    ),
    etymology: merged.etymology,
    idioms: merged.idioms,
    synonyms: merged.synonyms,
    antonyms: merged.antonyms,
  }
}

export function draftFlags(draft: Draft): string[] {
  const flags: string[] = []
  if (!draft.wiktionary.found) flags.push('нет Wiktionary')
  if (draft.wiktionary.translationsRu.length === 0) flags.push('нет русского перевода')
  if (draft.candidates.length < 5) flags.push(`мало примеров (${draft.candidates.length})`)
  if (draft.override) flags.push('ручная правка')
  if (draft.mismatches.length > 0) flags.push(`расхождения форм (${draft.mismatches.length})`)
  const withoutExample = Object.values(draft.formCandidates).filter(
    (list) => list.length === 0,
  ).length
  if (withoutExample > 0) flags.push(`формы без примеров (${withoutExample})`)
  return flags
}

export function renderBatchReport(label: string, drafts: Draft[]): string {
  const lines = [
    `# Батч ${label}`,
    '',
    `Слов: ${drafts.length}.`,
    '',
    '| № | Слово | Часть речи | Примеров (с переводом) | Отметки |',
    '|---|---|---|---|---|',
    ...drafts.map((d) => {
      const withRu = d.candidates.filter((c) => c.ru !== null).length
      const flags = draftFlags(d)
      return `| ${d.rank} | ${d.lemma} | ${d.pos} | ${d.candidates.length} (${withRu}) | ${flags.length > 0 ? flags.join('; ') : '—'} |`
    }),
    '',
  ]
  const mismatched = drafts.filter((d) => d.mismatches.length > 0)
  if (mismatched.length > 0) {
    lines.push(
      '## Расхождения форм',
      '',
      ...mismatched.flatMap((d) => d.mismatches.map((m) => `- ${d.lemma}: ${m}`)),
      '',
    )
  }
  lines.push(
    '## Проверка владельцем',
    '',
    '- [ ] Список слов проверен (мусор, дубликаты и неверные части речи вынесены в `data/overrides.yml`)',
    '- [ ] Примеры «на проверке» и заметки просмотрены, метки `# review` сняты',
    '',
  )
  return lines.join('\n')
}
