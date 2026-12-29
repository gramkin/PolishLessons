import { z } from 'zod'

export const CARD_POS = [
  'noun',
  'verb',
  'adj',
  'adv',
  'pron',
  'num',
  'prep',
  'conj',
  'part',
  'interj',
] as const
export const ASPECTS = ['imperf', 'perf', 'biaspectual'] as const
export const SOURCE_KINDS = ['tatoeba', 'translated', 'authored'] as const
export const NOTE_KINDS = [
  'government',
  'false-friend',
  'stress',
  'register',
  'pronunciation',
  'usage',
] as const
export const FAMILY_RELATIONS = ['derived', 'aspect', 'root', 'antonym'] as const
export const CARD_DEPTHS = ['standard', 'deep'] as const
export const GRAM_NUMBERS = ['sg', 'pl'] as const

export type CardPos = (typeof CARD_POS)[number]
export type Aspect = (typeof ASPECTS)[number]
export type SourceKind = (typeof SOURCE_KINDS)[number]
export type NoteKind = (typeof NOTE_KINDS)[number]
export type CardDepth = (typeof CARD_DEPTHS)[number]
export type GramNumber = (typeof GRAM_NUMBERS)[number]

const text = z.string().min(1)
const cardId = z.string().regex(/^[a-z0-9-]+$/)
// Integers are declared as numbers with a refinement (Nuxt Content maps JSON-schema "integer" to TEXT).
const positiveInt = z
  .number()
  .positive()
  .refine(Number.isInteger, { message: 'Expected an integer' })

export const sourceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('tatoeba'), id: positiveInt }),
  z.object({ kind: z.literal('translated'), id: positiveInt }),
  z.object({ kind: z.literal('authored') }),
])

export const exampleSchema = z.object({
  pl: text,
  ru: text,
  source: sourceSchema,
})

export const formExampleSchema = exampleSchema.extend({
  form: text,
  /**
   * The table row this sentence illustrates, for a form that fills several rows
   * («tchórzu» is both «Предложный» and «Звательный»). Untagged examples show in
   * every cell the form fills.
   */
  cell: text.optional(),
  /**
   * The number this sentence illustrates, for a form that stands in both a singular
   * and a plural column («przeciętne» is neuter singular and non-personal plural).
   * Unneeded when `cell` already settles it («przeciętnym» in «Дательный» is plural).
   */
  number: z.enum(GRAM_NUMBERS).optional(),
})

export const senseSchema = z.object({
  id: cardId,
  ru: text,
  note: z.string().optional(),
  examples: z.array(exampleSchema).min(1),
})

/**
 * Card content format. Bump when the required shape of a card changes, so
 * existing cards are reported as needing an upgrade.
 *
 * 1 — senses with examples, notes, collocations, family.
 * 2 — adds three examples per affirmative form, etymology, memory hook, idioms.
 */
export const CARD_FORMAT = 2

/**
 * What to say in Polish for the Russian word a false friend looks like: skoro is not
 * «скоро», which is wkrótce. A word with a card links to it; any other shows an example.
 */
export const insteadSchema = z.object({
  ru: text,
  pl: text,
  id: cardId.optional(),
  example: z.object({ pl: text, ru: text }).optional(),
})

export type Instead = z.infer<typeof insteadSchema>

export const noteSchema = z.object({
  kind: z.enum(NOTE_KINDS),
  text,
  instead: z.array(insteadSchema).min(1).optional(),
})

export const cardSchema = z.object({
  id: cardId,
  format: positiveInt,
  /**
   * How much explanation the word owes. Difficulty here is semantic, not
   * structural: a big paradigm (ten) can be easy, a single form (się) hard.
   * See the depth test in CLAUDE.md.
   */
  depth: z.enum(CARD_DEPTHS).default('standard'),
  lemma: text,
  rank: positiveInt,
  pos: z.enum(CARD_POS),
  aspect: z.enum(ASPECTS).optional(),
  aspectPair: cardId.nullable().optional(),
  pron: z.object({ cyr: text }),
  senses: z.array(senseSchema).min(1),
  notes: z.array(noteSchema).default([]),
  collocations: z.array(z.object({ pl: text, ru: text })).default([]),
  formExamples: z.array(formExampleSchema).default([]),
  /** Forms that cannot carry an example, e.g. clitics that never stand alone. */
  /** Without `cell` the whole form is skipped; with `cell`, only that table row. */
  formExamplesSkip: z
    .array(
      z.object({
        form: text,
        reason: text,
        cell: text.optional(),
        number: z.enum(GRAM_NUMBERS).optional(),
      }),
    )
    .default([]),
  etymology: z.string().optional(),
  memory: z.string().optional(),
  idioms: z.array(z.object({ pl: text, ru: text })).default([]),
  synonyms: z.array(text).default([]),
  antonyms: z.array(text).default([]),
  family: z
    .array(
      z.object({
        pl: text,
        ru: text,
        relation: z.enum(FAMILY_RELATIONS),
        id: cardId.nullable().optional(),
      }),
    )
    .default([]),
})

export const formsTableSchema = z.object({
  title: text,
  columns: z.array(z.string()),
  rows: z.array(z.object({ label: text, cells: z.array(z.array(text)) })),
  extra: z.boolean(),
})

export const audioSchema = z.object({ file: text, url: text, license: text, author: text })

export const formsFileSchema = z.object({
  generated: z.literal(true),
  sources: z.object({ polimorf: text, wiktionary: text, tatoeba: text }),
  id: cardId,
  lemma: text,
  pos: z.enum(CARD_POS),
  grammarLabel: z.string().nullable(),
  ipa: z.string().nullable(),
  audio: audioSchema.nullable(),
  allForms: z.array(text).min(1),
  tables: z.array(formsTableSchema),
  tatoeba: z.record(z.string(), z.object({ pl: text, ru: z.string().nullable() })),
})

export const indexEntrySchema = z.object({
  id: cardId,
  lemma: text,
  rank: positiveInt,
  pos: z.enum(CARD_POS),
  gloss: text,
})

// A neighbouring or related word, small enough to bake into a card of its own.
export const cardRefSchema = z.object({ id: cardId, lemma: text, rank: positiveInt })

export const publishedCardSchema = z.object({
  card: cardSchema,
  forms: formsFileSchema,
  // Precomputed at publish time. The card page used to load the whole index to
  // find these few values, which serialised 332 KB of other words into every
  // prerendered payload -- some 780 MB across the 2362 cards, and 332 KB down
  // the wire on each visit.
  prev: cardRefSchema.nullable(),
  next: cardRefSchema.nullable(),
  aspectPair: cardRefSchema.nullable(),
  familyIds: z.array(cardId),
})

export type Example = z.infer<typeof exampleSchema>
export type FormExample = z.infer<typeof formExampleSchema>
export type ExampleSource = z.infer<typeof sourceSchema>
export type Sense = z.infer<typeof senseSchema>
export type Card = z.infer<typeof cardSchema>
export type FormsTable = z.infer<typeof formsTableSchema>

/**
 * Rows that only repeat another row of the same table, mapped to that row: they
 * borrow its examples instead of needing their own. An adjective's vocative is its
 * nominative — every vocative form stands in the nominative cell (the short
 * «pełen» is nominative-only, so the vocative may hold fewer).
 */
export function rowAliases(table: FormsTable, pos: CardPos | undefined): Map<string, string> {
  const aliases = new Map<string, string>()
  if (pos !== 'adj') return aliases
  const nom = table.rows.find((r) => r.label === 'Именительный')
  const voc = table.rows.find((r) => r.label === 'Звательный')
  if (
    nom &&
    voc &&
    voc.cells.length === nom.cells.length &&
    voc.cells.every((cell, i) => cell.every((form) => nom.cells[i]!.includes(form)))
  ) {
    aliases.set(voc.label, nom.label)
  }
  return aliases
}
/**
 * The number of each column, for a table that has both singular and plural columns
 * (a noun's «Ед. ч. / Мн. ч.», an adjective's genders then «мн. ч. …»); all
 * undefined in a table without a plural column or without a singular one.
 */
export function columnNumbers(table: FormsTable): (GramNumber | undefined)[] {
  const numbers = table.columns.map((c): GramNumber => (/^мн\./i.test(c) ? 'pl' : 'sg'))
  return numbers.includes('pl') && numbers.includes('sg') ? numbers : numbers.map(() => undefined)
}

/** A place a form fills in a table: its row and, where the table has both, its number. */
export interface FormSlot {
  row: string
  number?: GramNumber
}

/**
 * The distinct slots a form fills in one table. An alias row (an adjective's
 * vocative) stands for the row it repeats, so it adds no slot of its own.
 */
export function formSlots(
  table: FormsTable,
  form: string,
  aliases: Map<string, string>,
): FormSlot[] {
  const numbers = columnNumbers(table)
  const slots: FormSlot[] = []
  for (const row of table.rows) {
    if (aliases.has(row.label)) continue
    row.cells.forEach((cell, i) => {
      if (!cell.includes(form)) return
      const number = numbers[i]
      if (!slots.some((s) => s.row === row.label && s.number === number))
        slots.push(number ? { row: row.label, number } : { row: row.label })
    })
  }
  return slots
}

/** The slots an example may stand for: those its `cell` and `number` tags leave open. */
export function slotsOfExample(
  slots: FormSlot[],
  tags: { cell?: string; number?: GramNumber },
): FormSlot[] {
  return slots.filter(
    (s) => (!tags.cell || s.row === tags.cell) && (!tags.number || s.number === tags.number),
  )
}

export type Audio = z.infer<typeof audioSchema>
export type FormsFile = z.infer<typeof formsFileSchema>
export type CardRef = z.infer<typeof cardRefSchema>
export type IndexEntry = z.infer<typeof indexEntrySchema>
export type PublishedCard = z.infer<typeof publishedCardSchema>
// Agglutinated person/conditional endings attached to past-tense forms (byłem = był + em).
export const AGLT_SUFFIXES = [
  'byśmy',
  'byście',
  'śmy',
  'ście',
  'bym',
  'byś',
  'em',
  'eś',
  'm',
  'ś',
] as const
