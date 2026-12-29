import { describe, expect, it } from 'vitest'
import { wordsOnPage } from '../../app/utils/page-words'
import type { Word } from '../../shared/schemas'

const word = (id: string, pattern?: string) => ({ id, pl: id, ru: id, pattern }) as Word
const words = [word('zab'), word('rzeka', 'rz-r'), word('morze', 'rz-r'), word('kot')]
const ids = (content: unknown) => wordsOnPage(content, words).map((w) => w.id)

describe('wordsOnPage', () => {
  it('finds ids in nested component props', () => {
    const body = {
      type: 'minimark',
      value: [['p', {}, 'To ', ['pl-word', { id: 'zab' }, 'ząb'], ['pron', { id: 'kot' }]]],
    }
    expect(ids(body)).toEqual(['zab', 'kot'])
  })

  it('keeps every word of a pattern a cognate list shows', () => {
    expect(ids([['cognate-list', { pattern: 'rz-r' }]])).toEqual(['rzeka', 'morze'])
  })

  it("finds the ids in a story's word map", () => {
    expect(ids({ sentences: [{ pl: 'Kota nie ma.', words: { Kota: 'kot' } }] })).toEqual(['kot'])
  })

  it('leaves out words the page only spells in running text', () => {
    expect(ids(['p', {}, 'zab i kot'])).toEqual([])
    expect(ids(null)).toEqual([])
  })
})
