import { PAGE_WORDS_KEY, wordsOnPage } from '~/utils/page-words'

/**
 * The words one lesson or story uses, for the components inside it (they get them from
 * `useWords()`). The whole list is ~250 KB: in every page's payload it cost the site ~65 MB.
 * The key holds the path, because a payload with another page's words must not be reused.
 */
export function usePageWords(path: string, content: unknown) {
  const result = useAsyncData(`page-words:${path}`, async () => {
    const files = await queryCollection('words').all()
    return wordsOnPage(
      content,
      files.flatMap((file) => file.words),
    )
  })
  const words = computed(() => result.data.value ?? [])
  const byId = computed(() => new Map(words.value.map((w) => [w.id, w])))
  provide(PAGE_WORDS_KEY, { words, byId })
  return { ready: result }
}
