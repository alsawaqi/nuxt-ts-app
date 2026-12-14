<script setup lang="ts">
import { ArrowRightIcon, TagIcon, EnvelopeIcon } from '@heroicons/vue/24/outline'

defineProps<{ wide?: boolean }>()
const { t, localePath } = useStorefrontLocale()
</script>

<template>
  <main class="store-frame store-page access-page" :class="{ 'access-wide': wide }">
    <div class="auth-panel min-w-0 rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm">
      <slot />
    </div>
    <aside class="access-catalogue" :aria-label="t('home.shopByCategory')">
      <NuxtLink :to="{ path: localePath('/'), query: { section: 'categories' }, hash: '#categories' }"
        class="inline-flex min-h-12 items-center gap-4 bg-white px-5 py-3 font-bold text-[#0b2545] hover:bg-blue-100">
        {{ t('home.shopByCategory') }}
        <ArrowRightIcon class="size-5 rtl:rotate-180" aria-hidden="true" />
      </NuxtLink>
      <div class="mt-5 flex flex-wrap gap-x-7">
        <NuxtLink :to="{ path: localePath('/'), query: { section: 'brand' } }" class="inline-flex min-h-11 items-center gap-2 hover:underline">
          <TagIcon class="size-5" aria-hidden="true" />{{ t('nav.brands') }}
        </NuxtLink>
        <NuxtLink :to="localePath('/contact')" class="inline-flex min-h-11 items-center gap-2 hover:underline">
          <EnvelopeIcon class="size-5" aria-hidden="true" />{{ t('nav.contact') }}
        </NuxtLink>
      </div>
    </aside>
  </main>
</template>

<style scoped>
.access-page {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--page-gap);
}
.auth-panel { padding: clamp(1.25rem, 3vw, 4.5rem); }
.access-catalogue { display: none; }
@media (min-width: 48rem) {
  .access-page { grid-template-columns: minmax(23rem, min(41%, 49rem)) minmax(0, 1fr); }
  .auth-panel { display: flex; flex-direction: column; justify-content: center; }
  .access-catalogue {
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: flex-start;
    border-radius: 1rem;
    min-height: clamp(25rem, 48dvh, 43rem);
    padding: clamp(1.5rem, 3vw, 5.5rem);
    background: linear-gradient(0deg, #051b37 0%, #051b37db 15%, transparent 60%),
                #061e34 url('/images/industrial-motor.webp') 87% center / cover no-repeat;
    color: white;
    font-weight: 600;
  }
}
@media (min-width: 48rem) and (max-width: 63.99rem) {
  .access-wide { grid-template-columns: minmax(0, 1fr); }
  .access-wide .access-catalogue { display: none; }
}
@media (min-width: 64rem) {
  .access-wide { grid-template-columns: min(61%, 66rem) minmax(0, 1fr); }
}

.auth-panel :deep(input:not([type='checkbox'])) {
  min-width: 0;
  min-height: 2.875rem;
  font-size: 1rem;
}

.auth-panel :deep(:is(button[type='submit'], a.block)) {
  min-height: 2.875rem;
}

.auth-panel :deep(div:has(> h1):has(+ form)) {
  text-align: start;
  border-block-end: 1px solid var(--isc-edge);
  padding-block-end: 1.2rem;
}
.auth-panel :deep(a.block) {
  display: flex;
  justify-content: center;
  align-items: center;
  border-radius: 3px;
}
.auth-panel :deep(h1) {
  font-size: clamp(1.375rem, 4vw, 1.75rem);
  line-height: 1.25;
}
</style>
