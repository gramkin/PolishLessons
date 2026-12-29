import type { Word } from '#shared/schemas'
import { PAGE_WORDS_KEY } from '~/utils/page-words'

/** Every lesson word; inside a lesson or story, only the words that page uses (`usePageWords`). */
export function useWords() {
  const page = inject(PAGE_WORDS_KEY, null)
  if (page) return { ...page, ready: Promise.resolve() }

  const result = useAsyncData('content:words', async () => {
    const files = await queryCollection('words').all()
    return files.flatMap((file) => file.words)
  })
  const words = computed<Word[]>(() => result.data.value ?? [])
  const byId = computed(() => new Map(words.value.map((w) => [w.id, w])))
  return { words, byId, ready: result }
}
