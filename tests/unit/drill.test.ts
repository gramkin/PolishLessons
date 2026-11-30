import { describe, expect, it } from 'vitest'
import {
  BLANK,
  drillItems,
  formCells,
  isCoarse,
  personHint,
  sampleItems,
} from '../../app/utils/drill'
import { drillSchema } from '../../shared/schemas'
import type { Card } from '../../shared/dictionary'

const nounTables = [
  {
    title: 'Склонение',
    columns: ['Ед. ч.', 'Мн. ч.'],
    extra: false,
    rows: [
      { label: 'Именительный', cells: [['książka'], ['książki']] },
      { label: 'Родительный', cells: [['książki'], ['książek']] },
      { label: 'Винительный', cells: [['książkę'], ['książki']] },
    ],
  },
]

const example = (form: string, pl: string, kind: 'authored' | 'tatoeba' = 'authored') => ({
  form,
  pl,
  ru: `ru: ${pl}`,
  source: kind === 'authored' ? { kind } : { kind, id: 1 },
})

function card(overrides: Partial<Card> = {}): Card {
  return {
    id: 'ksiazka',
    lemma: 'książka',
    rank: 100,
    pos: 'noun',
    notes: [],
    formExamples: [
      example('książkę', 'Czytam książkę.'),
      example('książkę', 'Książkę kupiłem wczoraj.'),
      example('książki', 'Nie mam książki.'),
      example('książek', 'Mam pięć książek.'),
      example('książkę', 'Książkę za książkę.'),
    ],
    ...overrides,
  } as Card
}

const accusative = drillSchema.parse({
  id: 'noun-acc-sg',
  title: 'Винительный',
  instruction: 'В винительный.',
  pos: 'noun',
  cells: [{ table: 'Склонение', row: 'Винительный', column: 'Ед. ч.' }],
})

describe('formCells', () => {
  it('lists every cell a spelling fills', () => {
    const cells = formCells({ tables: nounTables })
    expect(cells.get('książkę')).toHaveLength(1)
    expect(cells.get('książki')).toHaveLength(3)
  })
})

describe('drillItems', () => {
  it('blanks a form that fills exactly one requested cell, keeping its capital', () => {
    const items = drillItems(accusative, [{ card: card(), forms: { tables: nounTables } }])
    expect(items).toEqual([
      {
        pl: `Czytam ${BLANK}.`,
        answer: 'książkę',
        hint: 'książka',
        ru: 'ru: Czytam książkę.',
        card: 'ksiazka',
      },
      {
        pl: `${BLANK} kupiłem wczoraj.`,
        answer: 'Książkę',
        hint: 'książka',
        ru: 'ru: Książkę kupiłem wczoraj.',
        card: 'ksiazka',
      },
    ])
  })

  it('skips ambiguous spellings, repeated forms and other cells', () => {
    const genitive = drillSchema.parse({
      ...accusative,
      cells: [{ table: 'Склонение', row: 'Родительный' }],
    })
    const items = drillItems(genitive, [{ card: card(), forms: { tables: nounTables } }])
    // książki fills three cells, so «Nie mam książki» says nothing certain; książek fills one.
    expect(items.map((i) => i.answer)).toEqual(['książek'])
  })

  it('tests require on the text before the gap', () => {
    const negated = drillSchema.parse({ ...accusative, require: '(?<!\\p{L})czytam(?!\\p{L})' })
    const items = drillItems(negated, [
      {
        card: card({
          formExamples: [
            example('książkę', 'Czytam książkę.'),
            example('książkę', 'Książkę czytam.'),
          ],
        }),
        forms: { tables: nounTables },
      },
    ])
    expect(items.map((i) => i.pl)).toEqual([`Czytam ${BLANK}.`])
  })

  it('leaves out coarse cards, rare words, long sentences and authored rows when asked', () => {
    const forms = { tables: nounTables }
    const coarse = card({ notes: [{ kind: 'register', text: 'В этом значении — грубое слово.' }] })
    expect(isCoarse(coarse)).toBe(true)
    expect(drillItems(accusative, [{ card: coarse, forms }])).toEqual([])
    expect(drillItems(accusative, [{ card: card({ rank: 4000 }), forms }])).toEqual([])
    const long = card({
      formExamples: [
        example(
          'książkę',
          'Raz dwa trzy cztery pięć sześć siedem osiem dziewięć dziesięć książkę.',
        ),
      ],
    })
    expect(drillItems(accusative, [{ card: long, forms }])).toEqual([])
    const bare = card({ formExamples: [example('książkę', 'Książkę!')] })
    expect(drillItems(accusative, [{ card: bare, forms }])).toEqual([])
    const sourced = drillSchema.parse({ ...accusative, sourcedOnly: true })
    const mixed = card({
      formExamples: [
        example('książkę', 'Czytam książkę.'),
        example('książkę', 'Mam książkę.', 'tatoeba'),
      ],
    })
    expect(drillItems(sourced, [{ card: mixed, forms }]).map((i) => i.pl)).toEqual([
      `Mam ${BLANK}.`,
    ])
  })

  it('takes at most three items a word, from different cells first', () => {
    const tables = [
      {
        title: 'Прошедшее время (ед. ч.)',
        columns: ['м. р.', 'ж. р.', 'ср. р.'],
        extra: false,
        rows: [{ label: '1-е лицо', cells: [['czytałem'], ['czytałam'], []] }],
      },
    ]
    const past = drillSchema.parse({
      ...accusative,
      pos: 'verb',
      cells: [{ table: 'Прошедшее время' }],
      hint: 'person',
    })
    const verb = card({
      id: 'czytac',
      lemma: 'czytać',
      pos: 'verb',
      rank: 2,
      formExamples: [
        example('czytałam', 'Czytałam rano.'),
        example('czytałam', 'Długo czytałam.'),
        example('czytałam', 'Czytałam wiersz.'),
        example('czytałem', 'Czytałem gazetę.'),
      ],
    })
    const items = drillItems(past, [{ card: verb, forms: { tables } }])
    expect(items).toHaveLength(3)
    expect(new Set(items.map((i) => i.hint))).toEqual(new Set(['czytać — я, ж.', 'czytać — я, м.']))
  })
})

describe('drillItems with impersonal się + dative', () => {
  const verbTables = [
    {
      title: 'Настоящее время',
      columns: ['Ед. ч.', 'Мн. ч.'],
      extra: false,
      rows: [{ label: '3-е лицо', cells: [['śpieszy'], ['śpieszą']] }],
    },
  ]
  const present = drillSchema.parse({
    id: 'verb-present',
    title: 'Настоящее',
    instruction: 'В настоящее.',
    pos: 'verb',
    cells: [{ table: 'Настоящее время' }],
    hint: 'person',
  })

  it('leaves out a third-person form with się and a dative but no subject', () => {
    const items = drillItems(
      present,
      [
        {
          card: card({
            id: 'spieszyc',
            lemma: 'śpieszyć',
            pos: 'verb',
            formExamples: [
              example('śpieszy', 'Tom powiedział, że nikomu się nie śpieszy.'),
              example('śpieszy', 'Nie śpieszy mi się.'),
              example('śpieszy', 'On się jej śpieszy.'),
              example('śpieszy', 'Tom się śpieszy.'),
              example('śpieszą', 'Nam się śpieszą zegarki.'),
            ],
          }),
          forms: { tables: verbTables },
        },
      ],
      { perCard: 10 },
    )
    expect(items.map((i) => i.pl).sort()).toEqual(
      [`Nam się ${BLANK} zegarki.`, `On się jej ${BLANK}.`, `Tom się ${BLANK}.`].sort(),
    )
  })
})

describe('personHint', () => {
  it('names the person the way a learner thinks of it', () => {
    expect(
      personHint({ table: 'Прошедшее время (ед. ч.)', row: '1-е лицо', column: 'ж. р.' }),
    ).toBe('я, ж.')
    expect(
      personHint({ table: 'Прошедшее время (ед. ч.)', row: '3-е лицо', column: 'ср. р.' }),
    ).toBe('оно')
    expect(
      personHint({ table: 'Прошедшее время (мн. ч.)', row: '3-е лицо', column: 'прочие' }),
    ).toBe('они, без мужчин')
    expect(personHint({ table: 'Настоящее время', row: '3-е лицо', column: 'Ед. ч.' })).toBe(
      'он/она',
    )
    expect(personHint({ table: 'Простое будущее время', row: '2-е лицо', column: 'Мн. ч.' })).toBe(
      'вы',
    )
    expect(
      personHint({ table: 'Повелительное наклонение', row: '1-е л. мн. ч.', column: 'Форма' }),
    ).toBe('мы')
  })
})

describe('sampleItems', () => {
  it('returns n distinct items', () => {
    const picked = sampleItems([1, 2, 3, 4, 5], 3, () => 0.5)
    expect(picked).toHaveLength(3)
    expect(new Set(picked).size).toBe(3)
  })
})

const adjectiveTables = [
  {
    title: 'Склонение',
    columns: ['м. р.', 'ж. р.', 'ср. р.'],
    extra: false,
    rows: [
      { label: 'Именительный', cells: [['nowy'], ['nowa'], ['nowe']] },
      { label: 'Винительный', cells: [['nowy'], ['nową'], ['nowe']] },
      { label: 'Творительный', cells: [['nowym'], ['nową'], ['nowym']] },
    ],
  },
  { title: 'Степени сравнения', columns: ['Форма'], extra: false, rows: [] },
]

describe('drillItems with syncretic forms', () => {
  const agreement = drillSchema.parse({
    id: 'adj-agreement',
    title: 'Согласование',
    instruction: 'Согласуйте прилагательное.',
    pos: 'adj',
    cells: [{ table: 'Склонение' }],
    syncretic: true,
  })
  const adjective = card({
    id: 'nowy',
    lemma: 'nowy',
    pos: 'adj',
    formExamples: [
      example('nowa', 'To jest nowa szkoła.'),
      example('nową', 'Mam nową pracę.'),
      example('nowy', 'To jest nowy dom.'),
    ],
  })

  it('takes a form shared by several asked-for cells, but never the lemma', () => {
    const items = drillItems(agreement, [{ card: adjective, forms: { tables: adjectiveTables } }])
    expect(items.map((i) => i.answer).sort()).toEqual(['nowa', 'nową'])
  })

  it('still drops a shared form without the option', () => {
    const strict = { ...agreement, syncretic: false }
    const items = drillItems(strict, [{ card: adjective, forms: { tables: adjectiveTables } }])
    // nową is accusative and instrumental at once; nowa fills one cell.
    expect(items.map((i) => i.answer)).toEqual(['nowa'])
  })
})

describe('drillItems with an aspect hint', () => {
  const pastTables = [
    {
      title: 'Прошедшее время',
      columns: ['м. р.', 'ж. р.', 'ср. р.'],
      extra: false,
      rows: [{ label: '1-е лицо', cells: [['zrobiłem'], ['zrobiłam'], []] }],
    },
  ]
  const spec = drillSchema.parse({
    id: 'verb-aspect',
    title: 'Вид',
    instruction: 'Выберите вид.',
    pos: 'verb',
    cells: [{ table: 'Прошедшее время' }],
    hint: 'aspect',
  })
  const perfective = card({
    id: 'zrobic',
    lemma: 'zrobić',
    pos: 'verb',
    aspect: 'perf',
    formExamples: [example('zrobiłam', 'Już zrobiłam obiad.')],
  })

  it('names both verbs of the pair, imperfective first, with the person and the Russian', () => {
    const pair = { id: 'robic', lemma: 'robić', rank: 50 }
    const items = drillItems(spec, [
      { card: perfective, forms: { tables: pastTables }, aspectPair: pair },
    ])
    expect(items).toEqual([
      expect.objectContaining({
        answer: 'zrobiłam',
        hint: 'robić / zrobić — я, ж.; «ru: Już zrobiłam obiad.»',
      }),
    ])
  })

  it('skips a verb without a partner', () => {
    expect(drillItems(spec, [{ card: perfective, forms: { tables: pastTables } }])).toEqual([])
  })
})

describe('the gender drill', () => {
  const spec = drillSchema.parse({
    id: 'noun-gender',
    title: 'Род',
    instruction: 'ten, ta или to?',
    pos: 'noun',
    cells: [{ table: 'Склонение' }],
    kind: 'gender',
  })
  const noun = (id: string, lemma: string, rank: number) =>
    card({ id, lemma, rank, senses: [{ id: 'a', ru: id, examples: [] }] } as Partial<Card>)

  it('asks for the demonstrative of each singular noun, commonest first', () => {
    const items = drillItems(spec, [
      { card: noun('okno', 'okno', 30), forms: { tables: [], grammarLabel: 'средний род' } },
      {
        card: noun('dom', 'dom', 10),
        forms: { tables: [], grammarLabel: 'мужской род, неодушевлённый' },
      },
      {
        card: noun('drzwi', 'drzwi', 20),
        forms: { tables: [], grammarLabel: 'только множественное число' },
      },
      { card: noun('ksiazka', 'książka', 40), forms: { tables: [], grammarLabel: 'женский род' } },
    ])
    expect(items.map((i) => [i.pl, i.answer])).toEqual([
      [`${BLANK} dom`, 'ten'],
      [`${BLANK} okno`, 'to'],
      [`${BLANK} książka`, 'ta'],
    ])
    expect(items[0]!.ru).toBe('dom — мужской род: dom')
  })
})
