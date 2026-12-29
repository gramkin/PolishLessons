<script setup lang="ts">
import type { Card } from '#shared/dictionary'
import { groupInstead, NOTE_KIND_NAMES } from '~/utils/dictionary'

defineProps<{ notes: Card['notes'] }>()
</script>

<template>
  <section v-if="notes.length > 0" id="zametki" aria-labelledby="zametki-title">
    <h2 id="zametki-title">Заметки для русскоговорящих</h2>
    <aside
      v-for="(note, i) in notes"
      :key="i"
      class="note callout"
      :class="`is-${note.kind}`"
      role="note"
    >
      <strong>{{ NOTE_KIND_NAMES[note.kind] }}.</strong> {{ note.text }}
      <p v-for="group in groupInstead(note.instead)" :key="group.ru" class="instead">
        <span class="instead-ru">«{{ group.ru }}» по-польски:</span>
        <span v-for="word in group.words" :key="word.pl" class="instead-word">
          <NuxtLink v-if="word.id" :to="`/slovo/${word.id}`" lang="pl">{{ word.pl }}</NuxtLink>
          <span v-else lang="pl" class="instead-pl">{{ word.pl }}</span>
          <SpeakButton :text="word.pl" />
          <span v-if="word.example">
            — <span lang="pl" class="instead-pl">{{ word.example.pl }}</span>
            <SpeakButton :text="word.example.pl" /> {{ word.example.ru }}
          </span>
        </span>
      </p>
    </aside>
  </section>
</template>

<style scoped>
.is-false-friend {
  border-left-color: var(--false-friend);
}
.is-false-friend strong {
  color: var(--false-friend);
}
.instead {
  margin: 0.5rem 0 0;
}
.instead-ru {
  font-weight: 600;
}
.instead-word {
  margin-left: 0.5rem;
}
.instead-pl {
  color: var(--accent-pl);
}
</style>
