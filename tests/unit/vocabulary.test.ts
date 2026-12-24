import { describe, expect, it } from 'vitest'
import type { IndexEntry } from '../../shared/dictionary'
import type { Word } from '../../shared/schemas'
import {
  bandStarts,
  filterVocabulary,
  listChapters,
  listTopics,
  mergeVocabulary,
} from '../../app/utils/vocabulary'

const words: Word[] = [
  { id: 'rzeka', pl: 'rzeka', ru: 'река', pos: 'noun', pron: 'жэ́ка', topic: 'природа', chapter: 2 },
  { id: 'dom', pl: 'dom', ru: 'дом', pos: 'noun', pron: 'дом', topic: 'дом', chapter: 1 },
  {
    id: 'dzien-dobry',
    pl: 'dzień dobry',
    ru: 'добрый день',
    pos: 'phrase',
    pron: 'дзьень до́бры',
    topic: 'приветствия',
    chapter: 3,
  },
  {
    id: 'choc',
    pl: 'choć',
    ru: 'хотя',
    pos: 'conj',
    pron: 'хоць',
    topic: 'связки',
    chapter: 33,
    card: 'chociaz',
  },
]

const index: IndexEntry[] = [
  { id: 'dom', lemma: 'dom', rank: 120, pos: 'noun', gloss: 'дом, здание' },
  { id: 'miec', lemma: 'mieć', rank: 13, pos: 'verb', gloss: 'иметь' },
  { id: 'kolega', lemma: 'kolega', rank: 250, pos: 'noun', gloss: 'коллега, приятель' },
  { id: 'chociaz', lemma: 'chociaż', rank: 620, pos: 'conj', gloss: 'хотя' },
]

const all = { query: '', pos: null, band: null, inLessonsOnly: false }

describe('mergeVocabulary', () => {
  const merged = mergeVocabulary(index, words)

  it('lists cards by rank, then lesson words without cards', () => {
    expect(merged.map((e) => e.id)).toEqual([
      'miec',
      'dom',
      'kolega',
      'chociaz',
      'choc',
      'dzien-dobry',
      'rzeka',
    ])
    expect(merged.find((e) => e.id === 'dom')).toEqual({
      id: 'dom',
      lemma: 'dom',
      gloss: 'дом, здание',
      pos: 'noun',
      rank: 120,
      inLessons: true,
      card: 'dom',
    })
    expect(merged.find((e) => e.id === 'dzien-dobry')).toMatchObject({
      pos: null,
      rank: null,
      inLessons: true,
      card: null,
    })
  })

  it('links a lesson word to the card that describes it', () => {
    expect(merged.find((e) => e.id === 'choc')).toMatchObject({
      lemma: 'choć',
      rank: null,
      card: 'chociaz',
    })
    expect(merged.find((e) => e.id === 'chociaz')?.inLessons).toBe(true)
  })

  it('filters by query, part of speech, band and lessons', () => {
    expect(filterVocabulary(merged, { ...all, query: 'miec' }).map((e) => e.id)).toEqual(['miec'])
    expect(filterVocabulary(merged, { ...all, query: 'ПРИЯТ' }).map((e) => e.id)).toEqual([
      'kolega',
    ])
    expect(filterVocabulary(merged, { ...all, pos: 'noun' }).map((e) => e.id)).toEqual([
      'dom',
      'kolega',
      'rzeka',
    ])
    expect(filterVocabulary(merged, { ...all, band: 1 }).map((e) => e.id)).toEqual(['miec', 'dom'])
    expect(filterVocabulary(merged, { ...all, inLessonsOnly: true }).map((e) => e.id)).toEqual([
      'dom',
      'chociaz',
      'choc',
      'dzien-dobry',
      'rzeka',
    ])
  })

  it('lists band starts present in the data', () => {
    expect(bandStarts(merged)).toEqual([1, 201, 601])
  })
})

describe('lesson word helpers', () => {
  it('still lists topics and chapters', () => {
    expect(listTopics(words)).toEqual(['дом', 'приветствия', 'природа', 'связки'])
    expect(listChapters(words)).toEqual([1, 2, 3, 33])
  })
})
