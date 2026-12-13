<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, shallowRef, useId, useTemplateRef } from 'vue'

const { $axios } = useNuxtApp()
const { t, productName, categoryName, field } = useStorefrontLocale()

const props = withDefaults(defineProps<{
  placeholder?: string
  minChars?: number
  limit?: number
}>(), {
  placeholder: 'Search by keyword, item, model or part #',
  minChars: 2,
  limit: 10,
})

type SearchItem = Record<string, unknown>
const emit = defineEmits<{ select: [item: SearchItem] }>()
const box = useTemplateRef<HTMLElement>('box')
const listId = useId()
const q = shallowRef('')
const state = shallowRef<'closed' | 'loading' | 'ready' | 'failed'>('closed')
const open = computed(() => state.value !== 'closed')
const results = shallowRef<SearchItem[]>([])
const highlightedIndex = shallowRef(-1)
const activeOption = computed(() => highlightedIndex.value < 0
  ? undefined
  : `${listId}-${highlightedIndex.value}`)
let debounceId: number | undefined
let request: AbortController | undefined

function dismiss() {
  if (debounceId !== undefined) window.clearTimeout(debounceId)
  debounceId = undefined
  request?.abort()
  request = undefined
  results.value = []
  highlightedIndex.value = -1
  state.value = 'closed'
}

function onDocClick(e: MouseEvent) {
  if (box.value && !box.value.contains(e.target as Node)) dismiss()
}

onMounted(() => document.addEventListener('click', onDocClick))
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  dismiss()
})

async function runSearch(term: string) {
  debounceId = undefined
  const controller = new AbortController()
  request = controller
  try {
    const { data } = await $axios.get('/api/search/products', {
      params: { q: term, limit: props.limit },
      signal: controller.signal,
    })
    if (controller.signal.aborted) return
    if (!Array.isArray(data)) {
      state.value = 'failed'
      return
    }
    results.value = data
    highlightedIndex.value = data.length ? 0 : -1
    state.value = 'ready'
  } catch {
    if (!controller.signal.aborted) state.value = 'failed'
  } finally {
    if (request === controller) request = undefined
  }
}

// Invalidate the previous results immediately, even while waiting for more input.
function search(debounce = false) {
  dismiss()
  const term = q.value.trim()
  if (term.length < props.minChars) return
  state.value = 'loading'
  if (debounce) debounceId = window.setTimeout(() => runSearch(term), 180)
  else void runSearch(term)
}

function onInput(event: Event) {
  q.value = (event.target as HTMLInputElement).value
  if ((event as InputEvent).isComposing) dismiss()
  else search(true)
}

function select(item: SearchItem) {
  if (!results.value.includes(item)) return
  dismiss()
  q.value = item.Result_Type === 'category' ? categoryName(item) : productName(item)
  emit('select', item)
}

function onKeydown(e: KeyboardEvent) {
  if (e.isComposing) return
  if (e.key === 'Escape' || e.key === 'Tab') {
    dismiss()
    return
  }
  if (e.key === 'Enter') {
    e.preventDefault()
    const item = results.value[highlightedIndex.value]
    if (item) select(item)
    else if (state.value !== 'loading' || debounceId !== undefined) search()
    return
  }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  const count = results.value.length
  if (!count) return
  e.preventDefault()
  const index = highlightedIndex.value
  highlightedIndex.value = e.key === 'ArrowDown'
    ? (index + 1) % count
    : index <= 0 ? count - 1 : index - 1
  nextTick(() => {
    if (activeOption.value) document.getElementById(activeOption.value)?.scrollIntoView({ block: 'nearest' })
  })
}

function label(item: SearchItem) {
  const name = item.Result_Type === 'category' ? categoryName(item) : productName(item)
  const code = field(item, ['Search_Subtitle', 'Product_Code', 'Product_Sku'])
  const type = item.Result_Type === 'category' ? t('common.category') : t('common.products')
  return { name, code, type }
}
</script>

<template>
  <div ref="box" class="relative">
    <div class="isc-search flex min-h-11 items-stretch rounded-lg bg-slate-50 ring-1 ring-slate-300 overflow-hidden focus-within:ring-2 focus-within:ring-[#2F5FB6] transition">
      <input
        :value="q"
        @input="onInput"
        @compositionend="onInput"
        :placeholder="placeholder"
        @keydown="onKeydown"
        @focus="!open && search(true)"
        :aria-label="t('common.search')"
        type="text"
        class="min-w-0 flex-1 px-4 sm:px-5 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-500 outline-none"
        aria-autocomplete="list"
        :aria-expanded="open"
        :aria-controls="listId"
        :aria-activedescendant="activeOption"
        role="combobox"
      />
      <button
        class="px-4 sm:px-5 bg-[#2F5FB6] text-white hover:brightness-95"
        :aria-label="t('common.search')"
        type="button"
        @click="search()"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m21 21-4.35-4.35M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z"/>
        </svg>
        <span class="hidden xl:inline">{{ t('common.search') }}</span>
      </button>
    </div>

    <!-- Dropdown -->
    <transition name="fade-scale">
      <div
        v-show="open"
        class="absolute left-0 right-0 mt-2 rounded-xl bg-white ring-1 ring-slate-200 shadow-2xl overflow-hidden z-50"
      >
        <div v-if="state === 'loading'" role="status" class="px-4 py-3 text-sm text-slate-500 flex items-center gap-2">
          <svg class="animate-spin h-4 w-4" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v2A6 6 0 004 12z"/></svg>
          {{ t('common.loading') }}
        </div>

        <div v-else-if="state === 'failed'" role="alert" class="px-4 py-3 text-sm text-red-700">
          {{ t('search.failed') }}
        </div>
        <div v-else-if="state === 'ready' && !results.length" role="status" class="px-4 py-3 text-sm text-slate-600">
          {{ t('search.empty') }}
        </div>

        <ul v-show="results.length" :id="listId" role="listbox" :aria-label="t('common.search')"
          class="max-h-[min(56dvh,27rem)] overflow-auto py-1">
          <li
            v-for="(item,i) in results"
            :key="`${item.Result_Type || 'product'}-${item.Listing_Key || item.id}`"
            :id="`${listId}-${i}`"
            :aria-selected="i===highlightedIndex"
            role="option"
            @mouseenter="highlightedIndex = i"
            @mouseleave="highlightedIndex = -1"
            @click="select(item)"
            class="px-4 py-2.5 cursor-pointer text-sm flex items-center gap-3 transition"
            :class="i===highlightedIndex ? 'bg-slate-100' : 'hover:bg-slate-50'"
          >
            <span
              class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold"
              :class="item.Result_Type === 'category'
                ? 'bg-cyan-50 text-cyan-700 ring-1 ring-cyan-100'
                : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'"
            >
              {{ label(item).type }}
            </span>
            <div class="min-w-0 flex-1">
              <div class="font-medium text-slate-800 truncate">{{ label(item).name }}</div>
              <div class="text-[12px] text-slate-500 truncate" v-if="label(item).code || item.Seller_Name">
                {{ label(item).code }}
                <span v-if="item.Seller_Name" class="block font-semibold text-slate-700">{{ item.Seller_Name }} · {{ t('common.omr') }} {{ Number(item.Product_Price).toFixed(3) }}</span>
              </div>
            </div>
          </li>

        </ul>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.fade-scale-enter-active,
.fade-scale-leave-active {
  transition: opacity .12s ease, transform .12s ease;
}
.fade-scale-enter-from,
.fade-scale-leave-to { opacity: 0; transform: translateY(6px) scale(.98); }
</style>
