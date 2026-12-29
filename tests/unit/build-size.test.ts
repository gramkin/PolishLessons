import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  measureBuild,
  SIZE_LIMIT,
  SIZE_WARNING,
  sizeLevel,
  sizeReport,
} from '../../scripts/lib/build-size'

const dir = mkdtempSync(join(tmpdir(), 'build-size-'))
afterAll(() => rmSync(dir, { recursive: true }))

describe('measureBuild', () => {
  it('adds up nested files under their top folder, largest first', () => {
    mkdirSync(join(dir, 'slovo', 'dom'), { recursive: true })
    mkdirSync(join(dir, 'books'))
    writeFileSync(join(dir, 'slovo', 'dom', 'index.html'), 'x'.repeat(30))
    writeFileSync(join(dir, 'slovo', 'a.json'), 'x'.repeat(5))
    writeFileSync(join(dir, 'books', 'index.html'), 'x'.repeat(10))
    // Bytes, not characters.
    writeFileSync(join(dir, 'index.html'), 'ż')
    expect(measureBuild(dir)).toEqual({
      total: 47,
      folders: [
        ['slovo', 35],
        ['books', 10],
        ['.', 2],
      ],
    })
  })
})

describe('sizeLevel', () => {
  it('warns before the limit and fails past it', () => {
    expect(sizeLevel(SIZE_WARNING)).toBe('ok')
    expect(sizeLevel(SIZE_WARNING + 1)).toBe('warning')
    expect(sizeLevel(SIZE_LIMIT)).toBe('warning')
    expect(sizeLevel(SIZE_LIMIT + 1)).toBe('error')
  })
})

describe('sizeReport', () => {
  it('names the total, the limit and the largest folders', () => {
    expect(
      sizeReport({
        total: 912_400_000,
        folders: [
          ['slovo', 622_000_000],
          ['books', 50_000_000],
        ],
      }),
    ).toBe('site size 912 MB of 1000 MB (GitHub Pages limit): slovo 622 MB, books 50 MB')
  })
})
