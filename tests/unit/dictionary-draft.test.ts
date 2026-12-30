import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  aspectFromTags,
  borrowedRows,
  buildDraft,
  draftFlags,
  renderBatchReport,
} from '../../scripts/dictionary/lib/draft'
import { parsePolimorfText } from '../../scripts/dictionary/lib/polimorf'
import { buildTokenIndex, readTatoeba } from '../../scripts/dictionary/lib/tatoeba'
import { readWiktionary } from '../../scripts/dictionary/lib/wiktionary'

const F = 'tests/fixtures/dictionary'
const rows = parsePolimorfText(readFileSync(`${F}/polimorf-sample.tab`, 'utf8'))
const wiki = await readWiktionary(`${F}/wiktionary-sample.jsonl`, new Set(['dom', 'mieć']))
const sentences = await readTatoeba({
  pol: `${F}/pol_sentences.tsv`,
  links: `${F}/pol-rus_links.tsv`,
  rus: `${F}/rus_sentences.tsv`,
})
const tokenIndex = buildTokenIndex(sentences)

const domEntry = {
  rank: 120,
  id: 'dom',
  lemma: 'dom',
  pos: 'noun' as const,
  estimatedCount: 1000,
  override: false,
}
const miecEntry = {
  rank: 13,
  id: 'miec',
  lemma: 'mieć',
  pos: 'verb' as const,
  estimatedCount: 90000,
  override: true,
}

describe('buildDraft', () => {
  const dom = buildDraft(domEntry, rows, wiki.get('dom') ?? [], sentences, tokenIndex)

  it('combines paradigm, Wiktionary and Tatoeba data', () => {
    expect(dom).toMatchObject({
      id: 'dom',
      lemma: 'dom',
      rank: 120,
      pos: 'noun',
      aspect: null,
      audioFile: 'Pl-dom.ogg',
    })
    expect(dom.grammarLabel).toBe('мужской род, неодушевлённый')
    expect(dom.tables[0]?.title).toBe('Склонение')
    expect(dom.wiktionary.found).toBe(true)
    expect(dom.wiktionary.senses).toHaveLength(4)
    expect(dom.candidates.map((c) => c.id).slice(0, 2)).toEqual([353931, 352381])
  })

  it('detects verb aspect from Wiktionary', () => {
    const miec = buildDraft(miecEntry, rows, wiki.get('mieć') ?? [], sentences, tokenIndex)
    expect(miec.aspect).toBe('imperf')
    expect(miec.allForms).toContain('miałem')
  })

  it('falls back to the card, then to PoliMorf, when Wiktionary has no aspect', () => {
    const fromPolimorf = buildDraft(miecEntry, rows, [], sentences, tokenIndex)
    expect(fromPolimorf.aspect).toBe('imperf')
    const future = fromPolimorf.tables.find((t) => t.title === 'Будущее время')
    expect(future?.rows[0]?.cells[0]).toContain('będę mieć')

    const fromCard = buildDraft(miecEntry, rows, [], sentences, tokenIndex, 'perf')
    expect(fromCard.aspect).toBe('perf')
    expect(fromCard.allForms).toEqual(fromPolimorf.allForms)
  })

  it('lets the card decide when Wiktionary gives both aspects', () => {
    const both = (wiki.get('mieć') ?? []).map((entry) => ({
      ...entry,
      tags: ['imperfective', 'perfective'],
    }))
    expect(buildDraft(miecEntry, rows, both, sentences, tokenIndex).aspect).toBe('biaspectual')
    expect(buildDraft(miecEntry, rows, both, sentences, tokenIndex, 'imperf').aspect).toBe('imperf')
  })
})

describe('aspectFromTags', () => {
  it("reads the aspect off a verb's infinitive tag", () => {
    const row = (lemma: string, tag: string) => ({ form: lemma, lemma, tag })
    expect(aspectFromTags([row('cenić', 'inf:imperf')], 'cenić')).toBe('imperf')
    expect(aspectFromTags([row('ominąć', 'inf:perf')], 'ominąć')).toBe('perf')
    expect(aspectFromTags([row('aresztować', 'inf:imperf.perf')], 'aresztować')).toBe('biaspectual')
    expect(aspectFromTags([row('cenić', 'inf:imperf')], 'mieć')).toBeNull()
  })
})

describe('borrowedRows', () => {
  const row = (form: string, lemma: string, tag: string) => ({ form, lemma, tag })
  const zepsuc = [
    row('zepsuty', 'zepsuć', 'ppas:sg:nom.voc:m1.m2.m3:perf:aff'),
    row('zepsutą', 'zepsuć', 'ppas:sg:acc.inst:f:perf:aff'),
    row('niezepsuty', 'zepsuć', 'ppas:sg:nom.voc:m1.m2.m3:perf:neg'),
    row('zepsuł', 'zepsuć', 'praet:sg:m1.m2.m3:perf'),
  ]

  it("re-tags a verb's participle as the adjective PoliMorf files under the verb", () => {
    expect(borrowedRows(zepsuc, 'zepsuty', 'adj')).toEqual([
      row('zepsuty', 'zepsuty', 'adj:sg:nom.voc:m1.m2.m3:pos'),
      row('zepsutą', 'zepsuty', 'adj:sg:acc.inst:f:pos'),
    ])
  })

  it("re-tags a verb's gerund as the noun", () => {
    const pakowac = [
      row('pakowanie', 'pakować', 'ger:sg:nom.acc:n2:imperf:aff'),
      row('pakowania', 'pakować', 'ger:sg:gen:n2:imperf:aff'),
    ]
    expect(borrowedRows(pakowac, 'pakowanie', 'noun')).toEqual([
      row('pakowanie', 'pakowanie', 'subst:sg:nom.acc:n2'),
      row('pakowania', 'pakowanie', 'subst:sg:gen:n2'),
    ])
  })

  it('borrows nothing when PoliMorf has the lemma itself', () => {
    const own = [...zepsuc, row('zepsuty', 'zepsuty', 'adj:sg:nom.voc:m1.m2.m3:pos')]
    expect(borrowedRows(own, 'zepsuty', 'adj')).toEqual([])
    expect(borrowedRows(zepsuc, 'zepsuty', 'verb')).toEqual([])
  })

  it('gives the draft a full table', () => {
    const draft = buildDraft(
      { ...domEntry, id: 'zepsuty', lemma: 'zepsuty', pos: 'adj' },
      zepsuc,
      [],
      [],
      new Map(),
    )
    expect(draft.allForms).toEqual(['zepsutą', 'zepsuty'])
  })
})

describe('flags and report', () => {
  const bare = buildDraft(
    { ...domEntry, id: 'xyz', lemma: 'xyz', override: true },
    rows,
    [],
    [],
    new Map(),
  )

  it('flags missing data', () => {
    expect(draftFlags(bare)).toEqual([
      'нет Wiktionary',
      'нет русского перевода',
      'мало примеров (0)',
      'ручная правка',
      'формы без примеров (1)',
    ])
  })

  it('renders a markdown report with a row per word and an owner checklist', () => {
    const dom = buildDraft(domEntry, rows, wiki.get('dom') ?? [], sentences, tokenIndex)
    const report = renderBatchReport('pilot', [dom, bare])
    expect(report).toContain('# Батч pilot')
    expect(report).toMatch(/\| 120 \| dom \| noun \| 8 \(5\) \|/)
    expect(report).toContain(
      '| 120 | xyz | noun | 0 (0) | нет Wiktionary; нет русского перевода; мало примеров (0); ручная правка; формы без примеров (1) |',
    )
    expect(report).toContain('- [ ] Список слов проверен')
  })
})
