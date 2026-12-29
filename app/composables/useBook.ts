import { bookNav } from '~/utils/book'

/**
 * Every chapter's metadata, for the list of books and `useBookNav`. The paragraphs are deliberately left out: a chapter carries the whole
 * translated text, so selecting them here would put the entire book into the
 * payload of every page that needs nothing but a title.
 */
function queryChapters() {
  return queryCollection('books')
    .select(
      'stem',
      'title',
      'titleRu',
      'author',
      'chapter',
      'chapterTitle',
      'chapterTitleRu',
      'level',
    )
    .all()
}

export function useBookChapters() {
  return useAsyncData('content:book-chapters', queryChapters)
}

/** What one `/books/<slug>` page links to. The list of every chapter stays out of its payload. */
export function useBookNav(slug: string) {
  return useAsyncData(`book-nav:${slug}`, async () => bookNav(await queryChapters(), slug))
}

export function useBook(slug: string) {
  return useAsyncData(`book:${slug}`, () =>
    queryCollection('books').where('stem', '=', `books/${slug}`).first(),
  )
}
