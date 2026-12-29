import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/** GitHub Pages: «Published GitHub Pages sites may be no larger than 1 GB». Read as decimal, the strict way. */
export const SIZE_LIMIT = 1_000_000_000
/** From here on the build warns: about 800 dictionary cards before the limit. */
export const SIZE_WARNING = 900_000_000

export interface BuildSize {
  total: number
  /** Bytes per top-level folder, largest first; files in the root count as `.`. */
  folders: [string, number][]
}

export function measureBuild(dir: string): BuildSize {
  const folders = new Map<string, number>()
  let total = 0
  const walk = (path: string, top: string | null) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const child = join(path, entry.name)
      if (entry.isDirectory()) walk(child, top ?? entry.name)
      else {
        const { size } = statSync(child)
        total += size
        folders.set(top ?? '.', (folders.get(top ?? '.') ?? 0) + size)
      }
    }
  }
  walk(dir, null)
  return { total, folders: [...folders].sort((a, b) => b[1] - a[1]) }
}

export type SizeLevel = 'ok' | 'warning' | 'error'

export function sizeLevel(total: number): SizeLevel {
  if (total > SIZE_LIMIT) return 'error'
  return total > SIZE_WARNING ? 'warning' : 'ok'
}

const mb = (bytes: number) => `${Math.round(bytes / 1e6)} MB`

export function sizeReport({ total, folders }: BuildSize): string {
  const top = folders
    .slice(0, 4)
    .map(([name, bytes]) => `${name} ${mb(bytes)}`)
    .join(', ')
  return `site size ${mb(total)} of ${mb(SIZE_LIMIT)} (GitHub Pages limit): ${top}`
}
