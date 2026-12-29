import { existsSync } from 'node:fs'
import { measureBuild, sizeLevel, sizeReport } from './lib/build-size'

// usage: pnpm size   — the last step of `pnpm generate`: warns from 900 MB, fails over the 1 GB limit

const BUILT = '.output/public'

if (!existsSync(BUILT)) {
  console.error(`✗ ${BUILT} does not exist: run pnpm generate first`)
  process.exit(1)
}

const size = measureBuild(BUILT)
const level = sizeLevel(size.total)
const report = sizeReport(size)
// `::warning::` / `::error::` lines show up on the summary page of a GitHub Actions run.
if (level !== 'ok' && process.env.GITHUB_ACTIONS) console.log(`::${level}::${report}`)
else console.log(`${{ ok: '✓', warning: '!', error: '✗' }[level]} ${report}`)
if (level === 'error') process.exitCode = 1
