<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/vue/24/outline'
import { dialSegment, dialSelection, dialWindow } from '~/utils/categoryDial.js'

type Category = {
  id: string | number
  number: string
  label: string
  image: string
  to: RouteLocationRaw | null
}

const props = defineProps<{ items: Category[], level: string, action: string, initialId?: Category['id'] }>()
const emit = defineEmits<{ prepare: [index: number], cancel: [], select: [id: Category['id']] }>()
const { t, isArabic } = useStorefrontLocale()
const initial = dialSelection(props.items, props.initialId)
const page = ref(initial.page)
const selected = ref(initial.selected)
const ring = ref<SVGSVGElement>()
const group = computed(() => dialWindow(props.items.length, page.value))
const entries = computed(() => props.items.slice(group.value.start, group.value.end))
const segments = computed(() => entries.value.map((entry, i) => ({
  ...dialSegment(i, entries.value.length, isArabic.value), entry,
})))
const current = computed(() => entries.value[selected.value])
const range = computed(() => t('home.groupRange', {
  start: group.value.start + 1, end: group.value.end, total: props.items.length,
}))

function changePage(value: number) {
  emit('cancel')
  selected.value = 0
  page.value = value
  if (current.value) emit('select', current.value.id)
}
watch(() => props.items, () => changePage(0))
onBeforeUnmount(() => emit('cancel'))

function choose(index: number) {
  const entry = entries.value[index]
  if (!entry) return
  selected.value = index
  emit('select', entry.id)
  emit('prepare', group.value.start + index)
}

function move(event: KeyboardEvent, index: number) {
  const forward = isArabic.value ? -1 : 1
  const count = entries.value.length
  let target = index
  switch (event.key) {
    case 'ArrowLeft': target -= forward; break
    case 'ArrowRight': target += forward; break
    case 'ArrowUp': target--; break
    case 'ArrowDown': target++; break
    case 'Home': target = 0; break
    case 'End': target = count - 1; break
    case ' ':
    case 'Enter': break
    default: return
  }
  event.preventDefault()
  choose((target + count) % count)
  nextTick(() => ring.value?.querySelector<SVGGElement>('[aria-checked=true]')?.focus({ preventScroll: true }))
}
</script>

<template>
  <section v-if="current" class="category-dial" :class="{ compact: entries.length <= 3 }" :aria-label="level">
    <div class="dial-tools">
      <h2>{{ level }}</h2>
      <div v-if="group.pages > 1" class="dial-pager">
        <span role="status" aria-atomic="true">{{ range }}</span>
        <button type="button" :aria-label="t('home.previousGroup')" :disabled="page === 0" @click="changePage(page - 1)">
          <ChevronLeftIcon aria-hidden="true" />
        </button>
        <button type="button" :aria-label="t('home.nextGroup')" :disabled="page === group.pages - 1" @click="changePage(page + 1)">
          <ChevronRightIcon aria-hidden="true" />
        </button>
      </div>
    </div>

    <div class="dial-stage">
      <div class="dial-face">
        <svg ref="ring" viewBox="-210 -210 420 420" role="radiogroup" :aria-label="level" class="dial-ring">
          <defs>
            <linearGradient id="dial-steel" x2="0" y2="1">
              <stop stop-color="#ffffff"/><stop offset="1" stop-color="#d7e4f1"/>
            </linearGradient>
            <linearGradient id="dial-blue" x2="0.4" y2="1">
              <stop stop-color="#3386ff"/><stop offset="1" stop-color="#1750c2"/>
            </linearGradient>
          </defs>
          <g aria-hidden="true" fill="none">
            <circle r="205" stroke="#7899bc" stroke-opacity=".38"/>
            <circle r="189" stroke="#7a9abd" stroke-opacity=".65"/>
            <path v-for="tick in 96" :key="tick" :d="tick % 4 ? 'M0 -192v-4' : 'M0 -192v-10'"
              :transform="'rotate(' + (tick * 3.75) + ')'" :stroke="tick % 4 ? '#5e80a1' : '#c0d7eb'"
              :stroke-width="tick % 4 ? 1 : 2" />
          </g>
          <g v-for="(part, i) in segments" :key="part.entry.id" role="radio" class="dial-slice"
            :aria-checked="selected === i" :tabindex="selected === i ? 0 : -1"
            :aria-label="part.entry.number + ' · ' + t('home.previewCategory', { name: part.entry.label })"
            @click="choose(i)" @keydown="move($event, i)">
            <path :d="part.arc" class="dial-sector" fill-rule="evenodd" />
            <text :x="part.x" :y="part.y" dy=".34em" text-anchor="middle" direction="ltr">{{ part.entry.number }}</text>
            <path v-if="i === selected" d="M-9 -191h18L0 -181Z" :transform="'rotate(' + part.centre + ')'"
              fill="#68e5ff" pointer-events="none" />
          </g>
          <circle r="104" fill="white" stroke="#95abc4" stroke-width="4"/>
          <circle r="99" fill="none" stroke="#e6ecf2" stroke-width="2"/>
        </svg>
        <NuxtLink :to="current.to || undefined" :prefetch="false" class="dial-hub" @click="emit('select', current.id)"
          :aria-label="action + ' · ' + current.label" :aria-disabled="!current.to || undefined"
          @mouseenter="emit('prepare', group.start + selected)" @mouseleave="emit('cancel')">
          <StorefrontImage :key="current.id" :src="current.image" :width="320" :height="320"
            loading="eager" sizes="144px lg:192px" alt="" />
        </NuxtLink>
      </div>
      <NuxtLink :to="current.to || undefined" :prefetch="false" class="dial-open" @click="emit('select', current.id)"
        :aria-disabled="!current.to || undefined" @focus="emit('prepare', group.start + selected)" @blur="emit('cancel')">
        <span class="dial-number" dir="ltr">{{ current.number }}</span>
        <strong aria-live="polite">{{ current.label }}</strong>
        <span v-if="current.to" class="dial-action">{{ action }} <ArrowRightIcon aria-hidden="true" /></span>
      </NuxtLink>
    </div>

    <ol class="dial-index">
      <li v-for="(entry, i) in entries" :key="entry.id">
        <NuxtLink :to="entry.to || undefined" :aria-disabled="!entry.to || undefined" :prefetch="false"
          class="dial-row" @click="emit('select', entry.id)" :class="{ selected: selected === i }"
          @mouseenter="emit('prepare', group.start + i)" @mouseleave="emit('cancel')"
          @focus="emit('prepare', group.start + i)" @blur="emit('cancel')"
          @pointerdown="$event.pointerType === 'touch' && emit('prepare', group.start + i)" @pointercancel="emit('cancel')">
          <span class="dial-number" dir="ltr">{{ entry.number }}</span>
          <StorefrontImage :src="entry.image" :width="144" :height="144" sizes="64px" alt="" />
          <span class="dial-name">{{ entry.label }}</span>
          <ChevronRightIcon v-if="entry.to" aria-hidden="true" />
        </NuxtLink>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.category-dial {
  --gutter: clamp(16px, 1.65vw, 32px);
  display: grid;
  grid-template-columns: minmax(0, 39%) minmax(0, 1fr);
  grid-template-rows: auto 1fr;
  grid-template-areas: "stage tools" "stage index";
  background: white;
  border: 1px solid var(--isc-edge);
  color: var(--isc-ink);
  box-shadow: var(--isc-shadow);
}
.dial-stage {
  grid-area: stage;
  min-width: 0;
  display: grid;
  grid-template-rows: 1fr auto;
  align-items: center;
  background-color: #0b2746;
  background-image: linear-gradient(#a3cfff0d 1px,transparent 1px), linear-gradient(90deg,#a3cfff0d 1px,transparent 1px),
    radial-gradient(ellipse at 50% 40%,#204e78,#092340 78%);
  background-size: 24px 24px,24px 24px,100% 100%;
}
.dial-face {
  width: min(89%, 27rem);
  margin: 1.25rem auto;
  position: relative;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
}
.dial-ring { width: 100%; height: auto; }
.dial-slice { cursor: pointer; outline: none; }
.dial-sector { fill: url(#dial-steel); stroke: #0e3155; stroke-width: 4; stroke-linejoin: round; }
.dial-slice text {
  fill: #173e68;
  font: 700 28px var(--isc-face);
  pointer-events: none;
  user-select: none;
}
.dial-slice:hover .dial-sector { fill: #b5d9fd; }
.dial-slice[aria-checked=true] .dial-sector { fill: url(#dial-blue); }
.dial-slice[aria-checked=true] text { fill: white; }
.dial-slice:focus-visible .dial-sector { stroke: #59e1ff; stroke-width: 5; }
.dial-hub {
  position: absolute;
  width: 45%;
  height: 45%;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: white;
}
.dial-hub img { width: 71%; height: 71%; object-fit: contain; border-radius: 6%; }
.dial-hub:focus-visible, .dial-open:focus-visible { outline: 3px solid #59e1ff; outline-offset: -3px; }
.dial-open {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 4.75rem;
  color: white;
  padding: 14px var(--gutter);
  background: #061c33;
  border-top: 1px solid #557694;
}
.dial-open strong { flex: 1; min-width: 0; font-weight: 650; font-size: clamp(1rem,1.25vw,1.35rem); line-height: 1.3; overflow-wrap: anywhere; }
.dial-action { display: flex; align-items: center; gap: 7px; color: #8adfff; font-size: .9rem; font-weight: 600; }
.dial-action svg, .dial-row svg, .dial-pager svg { width: 1.2rem; height: 1.2rem; flex: none; stroke-width: 2; }
.category-dial:dir(rtl) :is(.dial-action,.dial-row,.dial-pager) svg { transform: rotate(180deg); }
.dial-tools {
  grid-area: tools;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .6rem;
  flex-wrap: wrap;
  margin: 0 var(--gutter);
  padding-block: 1rem;
  border-bottom: 1px solid var(--isc-edge);
}
.dial-tools h2:dir(ltr) { font: 700 1.5rem/1.2 var(--isc-face); text-transform: uppercase; }
.dial-tools h2 { font-size: 1.1rem; font-weight: 700; }
.dial-pager { display: flex; align-items: center; gap: .4rem; font-size: .9rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.dial-pager span { margin-inline-end: .5rem; }
.dial-pager button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 1px solid #a7bad0;
  border-radius: 4px;
  color: var(--isc-blue);
}
.dial-pager button:hover:enabled { background: var(--isc-blue); color: white; }
.dial-pager button:disabled { color: #92a6ba; border-color: #dbe3ee; cursor: default; }
.dial-index {
  grid-area: index;
  display: grid;
  grid-template-columns: repeat(2,minmax(0,1fr));
  grid-auto-rows: 1fr;
  gap: clamp(10px, .95vw, 18px);
  margin: var(--gutter);
}
.dial-row {
  display: flex;
  align-items: center;
  gap: clamp(10px, .85vw, 18px);
  padding: 12px;
  border: 1px solid #d6e0eb;
  height: 100%;
  min-height: 5.25rem;
  background: white;
  font-weight: 600;
  font-size: clamp(.95rem, 1.03vw, 1.12rem);
  line-height: 1.35;
}
.dial-row img { width: clamp(44px,4.35vw,78px); aspect-ratio: 1; object-fit: contain; flex: none; }
.dial-row svg { color: #597699; width: 1rem; }
.dial-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.dial-number { font: 700 1.25rem/1 var(--isc-face); color: #536b88; font-variant-numeric: tabular-nums; }
.dial-open .dial-number { color: #88dfff; font-size: 1.5rem; }
.dial-row.selected { background: #eff6ff; border-color: #75a4e6; border-inline-start: 4px solid var(--isc-blue); padding-inline-start: 9px; }
.dial-row.selected :is(.dial-number, svg) { color: var(--isc-blue); }
.dial-row:hover, .dial-row:focus-visible { border-color: var(--isc-blue); color: var(--isc-blue); box-shadow: var(--isc-shadow); }
.dial-row:focus-visible, .dial-pager button:focus-visible { outline: 2px solid #2059bf; outline-offset: 2px; }
.compact .dial-index { grid-template-columns: 1fr; grid-auto-rows: minmax(5.25rem,auto); align-content: start; }
.compact .dial-face { max-width: 19rem; }
@media (max-width: 72rem) {
  .category-dial { grid-template-columns: minmax(0,45%) minmax(0,1fr); }
  .dial-index { grid-template-columns: 1fr; gap: 6px; grid-auto-rows: auto; }
  .dial-row { min-height: 3.7rem; padding-block: 7px; }
  .dial-row img { width: 42px; }
}
@media (max-width: 49rem) {
  .category-dial { --gutter: 12px; grid-template-columns: minmax(0,1fr); grid-template-areas: "tools" "stage" "index"; grid-template-rows: auto auto auto; }
  .dial-tools { padding-block: 8px; border-bottom: 0; }
  .dial-tools h2:dir(ltr) { font-size: 1.2rem; }
  .dial-tools h2 { font-size: 1rem; }
  .dial-pager { font-size: .8125rem; gap: 4px; }
  .dial-pager span { margin-inline-end: 4px; }
  .dial-face { width: min(94%, 21rem); margin: 10px auto; }
  .dial-open { gap: 9px; min-height: 4rem; }
  .dial-action { font-size: .8rem; }
  .dial-open strong { font-size: .95rem; }
  .dial-index { margin: 0; gap: 0; }
  .dial-row { border-width: 0 0 1px; padding-block: 10px; }
  .dial-row.selected { padding-inline-start: 8px; }
  .compact .dial-index { grid-auto-rows: auto; }
}
@media (prefers-reduced-motion: no-preference) {
  .dial-row, .dial-pager button { transition: color .15s, background-color .15s, border-color .15s; }
  .dial-hub img { animation: reveal-image .2s ease-out; }
  @keyframes reveal-image { from { opacity: .4; transform: scale(.95); } }
}
</style>
