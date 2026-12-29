import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { computed, defineComponent, h } from 'vue'
import type { Word } from '#shared/schemas'
import { PAGE_WORDS_KEY } from '~/utils/page-words'

describe('useWords inside a page with its own words', () => {
  it('reads the provided words instead of loading the full list', async () => {
    const word = { id: 'zab', pl: 'ząb' } as Word
    const Child = defineComponent({
      setup() {
        const { byId } = useWords()
        return () => h('p', byId.value.get('zab')?.pl ?? 'нет')
      },
    })
    const wrapper = await mountSuspended(Child, {
      global: {
        provide: {
          [PAGE_WORDS_KEY as symbol]: {
            words: computed(() => [word]),
            byId: computed(() => new Map([['zab', word]])),
          },
        },
      },
    })
    expect(wrapper.text()).toBe('ząb')
    expect(useNuxtData('content:words').data.value ?? null).toBeNull()
  })
})
