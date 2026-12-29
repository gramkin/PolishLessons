<script setup lang="ts">
import { chapterEndingAt, normalizePath } from '~/utils/nav'
import { LESSON_CHAPTER_KEY } from '~/utils/pron'
import { LESSON_TITLE_KEY } from '~/utils/mistakes'

const route = useRoute()
const path = normalizePath(route.path)

const { nav, current, ready } = useLessonNav()
const { ready: patternsReady } = usePatterns()
const { data: page } = await useAsyncData(`lesson:${path}`, () =>
  queryCollection('lessons').path(path).first(),
)
await Promise.all([ready, patternsReady])

if (!page.value) {
  throw createError({ statusCode: 404, statusMessage: 'Урок не найден', fatal: true })
}

// Lesson markdown renders PlWord, Pron, FalseFriend, CognateList and Quiz, which read words and
// patterns synchronously, so both must resolve before the body renders.
await usePageWords(path, page.value.body).ready

provide(LESSON_CHAPTER_KEY, page.value.chapter)
const title = computed(() =>
  page.value ? `${current.value?.label ?? ''} ${page.value.title}`.trim() : '',
)
// Quizzes and drills label the mistakes they record with it.
provide(LESSON_TITLE_KEY, title)

const endsChapter = computed(() => chapterEndingAt(nav.value, path))

useSeoMeta({
  title: () => title.value,
  description: () => page.value?.description,
})
</script>

<template>
  <article v-if="page" class="content">
    <h1>
      <span v-if="current" class="lesson-label">{{ current.label }}</span>
      {{ page.title }}
    </h1>
    <ContentRenderer :value="page" />
    <ChapterReading v-if="endsChapter !== null" :chapter="endsChapter" />
    <LessonDone :path="path" />
  </article>
</template>
