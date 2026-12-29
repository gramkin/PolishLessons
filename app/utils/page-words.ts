import type { ComputedRef, InjectionKey } from 'vue'
import type { Word } from '#shared/schemas'

/** The part of `useWords()` the components inside a lesson or story read. */
export interface WordList {
  words: ComputedRef<Word[]>
  byId: ComputedRef<Map<string, Word>>
}

/** Provided by a page that carries only its own words; `useWords()` prefers it to the full list. */
export const PAGE_WORDS_KEY: InjectionKey<WordList> = Symbol('page-words')

function collectStrings(value: unknown, into: Set<string>) {
  if (typeof value === 'string') into.add(value)
  else if (Array.isArray(value)) for (const item of value) collectStrings(item, into)
  else if (value && typeof value === 'object')
    for (const item of Object.values(value)) collectStrings(item, into)
}

/**
 * The words a page's content mentions: by id (`:pl-word`, `:pron`, `:false-friend`, a story's word
 * map) or through their pattern (`::cognate-list`). Any string equal to an id counts, so a new
 * component that takes a word id needs no change here; at worst a word too many is kept.
 */
export function wordsOnPage(content: unknown, words: Word[]): Word[] {
  const strings = new Set<string>()
  collectStrings(content, strings)
  return words.filter((w) => strings.has(w.id) || (w.pattern && strings.has(w.pattern)))
}
