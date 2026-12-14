<script setup lang="ts">
import { findPolicyPage, policyPages } from '~/utils/policyPages'
import { socialImageMeta, breadcrumbJsonLd, canonicalUrl, localizedAlternateLinks, openGraphLocale, seoDescription, seoTitle, webPageJsonLd } from '~/utils/storefrontSeo.js'

definePageMeta({
  layout: 'layouts',
  alias: ['/ar/policies/:slug'],
})

const route = useRoute()
const config = useRuntimeConfig()
const { t, field, locale, localePath } = useStorefrontLocale()
const slug = computed(() => String(route.params.slug || ''))
const page = computed(() => findPolicyPage(slug.value))
const siteUrl = computed(() => String(config.public.siteUrl || ''))

if (!page.value) {
  throw createError({ statusCode: 404, statusMessage: 'Policy page not found' })
}

watch(page, (nextPage) => {
  if (!nextPage) {
    showError(createError({ statusCode: 404, statusMessage: 'Policy page not found' }))
  }
})

useHead(() => {
  const title = field(page.value, 'title') || 'Policy'
  const description = seoDescription(field(page.value, 'summary'))
  const basePath = `/policies/${slug.value}`
  const currentPath = localePath(basePath)
  const canonical = canonicalUrl(siteUrl.value, currentPath)

  return {
    title: seoTitle(title),
    meta: [
      { name: 'description', content: description },
      { property: 'og:title', content: seoTitle(title) },
      { property: 'og:description', content: description },
      { property: 'og:type', content: 'article' },
      { property: 'og:url', content: canonical },
      { property: 'og:site_name', content: 'ISC' },
      { property: 'og:locale', content: openGraphLocale(locale.value) },
      ...socialImageMeta(siteUrl.value, locale.value),
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: seoTitle(title) },
      { name: 'twitter:description', content: description },
    ],
    link: [
      { rel: 'canonical', href: canonical },
      ...localizedAlternateLinks(siteUrl.value, basePath),
    ],
    script: [
      {
        key: 'policy-page-jsonld',
        type: 'application/ld+json',
        innerHTML: JSON.stringify(webPageJsonLd({
          siteUrl: siteUrl.value,
          path: currentPath,
          name: title,
          description,
          locale: locale.value,
        })),
      },
      {
        key: 'policy-breadcrumb-jsonld',
        type: 'application/ld+json',
        innerHTML: JSON.stringify(breadcrumbJsonLd([
          { name: t('common.home'), path: localePath('/') },
          { name: title, path: currentPath },
        ], siteUrl.value)),
      },
    ],
  }
})
</script>

<template>
  <section class="bg-slate-50">
    <div class="store-frame store-page">
      <nav class="mb-6 text-sm text-slate-600">
        <NuxtLink :to="localePath('/')" class="hover:text-cyan-700">{{ t('common.home') }}</NuxtLink>
        <span class="mx-2">/</span>
        <span>{{ field(page, 'title') }}</span>
      </nav>

      <div class="support-layout">
        <div class="support-intro">
          <p class="text-sm font-semibold uppercase tracking-wide text-cyan-700">{{ t('footer.orderSupport') }}</p>
          <h1 class="mt-2 text-2xl sm:text-3xl font-bold text-slate-950">{{ field(page, 'title') }}</h1>
          <p class="mt-3 max-w-3xl text-slate-600">{{ field(page, 'summary') }}</p>
        </div>

        <div class="support-sections">
          <section
            v-for="section in page?.sections"
            :key="section.heading"
            class="rounded-xl border border-slate-200 bg-white p-4 sm:p-6"
          >
            <h2 class="text-lg font-semibold text-slate-900">{{ field(section, 'heading') }}</h2>
            <p class="mt-2 text-base leading-7 text-slate-700">{{ field(section, 'body') }}</p>
          </section>
        </div>

        <div class="support-links">
          <h2 class="text-sm font-semibold uppercase tracking-wide text-slate-600">{{ t('footer.orderSupport') }}</h2>
          <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
            <NuxtLink
              v-for="item in policyPages"
              :key="item.slug"
              :to="localePath(`/policies/${item.slug}`)"
              class="rounded-lg border px-4 py-3 text-sm font-semibold"
              :aria-current="item.slug === slug ? 'page' : undefined"
            >
              {{ field(item, 'title') }}
            </NuxtLink>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.support-layout, .support-sections {
  display: grid;
  gap: var(--page-gap);
  align-items: start;
  grid-template-columns: minmax(0, 1fr);
}
.support-links a {
  border-color: var(--isc-edge);
  color: var(--isc-ink);
  background: white;
}
.support-links a:hover { border-color: var(--isc-blue); }
.support-links a[aria-current="page"] {
  border-inline-start: 4px solid var(--isc-blue);
  background: #e7f0ff;
  color: #163f81;
}
.support-intro > p:first-child { color: var(--isc-blue); }
.support-sections { align-items: stretch; }
.support-sections section { padding: var(--panel-pad); }
.support-sections p { max-width: 74ch; line-height: 1.7; }
@media (min-width: 64rem) {
  .support-layout { grid-template-columns: minmax(0, 1fr) clamp(16rem, 22vw, 32rem); }
  .support-links { grid-column: 2; grid-row: 1 / span 2; }
}
@media (min-width: 85rem) {
  .support-sections { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (min-width: 112rem) {
  .support-sections { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
