<script setup lang="ts">
import { privatePageMeta } from '~/utils/storefrontSeo.js'

const route = useRoute()
const { locale } = useStorefrontLocale()

useHead(() => {
  const page = privatePageMeta(route.path, locale.value)
  return {
    title: page?.title || 'ISC Depot',
    meta: [
      { name: 'theme-color', content: '#2f5fb6' },
      { name: 'application-name', content: 'ISC Depot' },
      { name: 'apple-mobile-web-app-title', content: 'ISC Depot' },
      ...(page ? [{ name: 'description', content: page.description }] : []),
    ],
    link: [
      { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico?v=isc' },
      { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' },
      { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
      { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/barlow-condensed-700.woff2', crossorigin: 'anonymous' },
      { rel: 'manifest', href: '/site.webmanifest' },
    ],
  }
})
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <NuxtLoadingIndicator color="#36b7ed" :height="3" :throttle="100" />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>
