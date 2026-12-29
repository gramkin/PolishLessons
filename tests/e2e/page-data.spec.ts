import { expect, test, type Page } from '@playwright/test'

// Lessons, stories and book pages carry only their own words and links in the payload. A page
// reached by client navigation must show the same as one opened directly, not the previous page's.
const PATHS = [
  '/lessons/01-alphabet/01-letters',
  '/lessons/02-sounds/01-rz',
  '/lessons/03-phrases/04-review',
  '/stories/kot-i-mysz',
  '/books/alicja-pl-02-jezioro-lez',
  '/books/alicja-pl',
  '/books/alicja-pl-12-zeznanie-alicji',
]

const DATA_DRIVEN =
  '.pl-word-card, .cognate-list td, .false-friend, .pron, .chapter-nav a, .toc a, .chapter-reading a'

const shown = (page: Page) =>
  page.evaluate(
    (selector) =>
      [...document.querySelectorAll(selector)]
        .map((el) => el.textContent!.replace(/\s+/g, ' ').trim())
        .join('|'),
    DATA_DRIVEN,
  )

test('client navigation gives each page its own words and links', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(String(e)))

  const direct = new Map<string, string>()
  for (const path of PATHS) {
    await page.goto(path, { waitUntil: 'networkidle' })
    direct.set(path, await shown(page))
    expect(direct.get(path), path).not.toBe('')
  }

  await page.goto('/', { waitUntil: 'networkidle' })
  for (const path of [...PATHS, ...[...PATHS].reverse()]) {
    await page.evaluate((to) => {
      const root = document.querySelector('#__nuxt') as unknown as {
        __vue_app__: { config: { globalProperties: { $router: { push(to: string): unknown } } } }
      }
      return void root.__vue_app__.config.globalProperties.$router.push(to)
    }, path)
    await expect.poll(() => shown(page), { message: path }).toBe(direct.get(path))
  }
  expect(errors).toEqual([])
})
