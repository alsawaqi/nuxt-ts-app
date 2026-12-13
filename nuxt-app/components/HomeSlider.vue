<script setup lang="ts">
import { computed } from 'vue'
import { directoryCache } from '~/utils/directoryCache.js'
import { useAsyncData, useNuxtApp, useRuntimeConfig } from '#imports'

type Slide = {
  id: number
  Title?: string | null
  Title_Ar?: string | null
  Description?: string | null
  Description_Ar?: string | null
  Button_Text?: string | null
  Button_Text_Ar?: string | null
  Link_Url?: string | null
  Image_Path: string
  image_url?: string | null
  image_available?: boolean
}

const { $axios } = useNuxtApp() as any
const config = useRuntimeConfig()
const { field, t } = useStorefrontLocale()

const { data: sliderData } = await useAsyncData('storefront-home-sliders', async () => {
  const { data } = await $axios.get('/api/ui-sliders')
  return { items: (data || []) as Slide[], loadedAt: Date.now() }
}, { lazy: true, getCachedData: directoryCache })
const slides = computed(() => sliderData.value?.items ?? [])
const reducedMotion = ref(false)
onMounted(() => { reducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches })

const publicUploadsBase = () => String(config.public.uploadsUrl || '').replace(/\/+$/, '')

function normalizeSliderImagePath(value?: string | null) {
  const raw = String(value || '').trim().replace(/\\/g, '/')
  if (!raw) return ''

  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw)

      const path = decodeURIComponent(url.pathname).replace(/^\/+/, '')
      const sliderIndex = path.indexOf('Sliders/')
      if (sliderIndex >= 0) return path.slice(sliderIndex)

      const segments = path.split('/').filter(Boolean)
      if (url.hostname.includes('r2.cloudflarestorage.com') && segments.length > 1) {
        segments.shift()
        return segments.join('/')
      }

      return raw
    } catch {
      return raw
    }
  }

  const path = raw.replace(/^\/+/, '')
  const sliderIndex = path.indexOf('Sliders/')
  return sliderIndex >= 0 ? path.slice(sliderIndex) : path
}

const img = (slide: Slide) => {
  if (slide.image_available === false) return '/images/industrial-motor.webp'
  const base = publicUploadsBase()
  const path = normalizeSliderImagePath(slide.Image_Path || slide.image_url)
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  return encodeURI(`${base}/${path}`)
}

const panels = computed(() => slides.value.length
  ? slides.value.map(slide => ({
      id: slide.id,
      image: img(slide) || '/images/industrial-motor.webp',
      title: field(slide, 'Title') || '',
      description: field(slide, 'Description') || '',
      action: field(slide, 'Button_Text') || '',
      url: slide.Link_Url || '',
    }))
  : [{ id: 0, image: '/images/industrial-motor.webp', title: t('home.intro'), description: '', action: '', url: '' }])

import { Swiper, SwiperSlide } from 'swiper/vue'
import { A11y, Autoplay, Pagination } from 'swiper/modules'
import 'swiper/css'
import 'swiper/css/pagination'
</script>

<template>
  <section class="relative isolate overflow-hidden bg-[#081e33]">
    <ClientOnly v-if="panels.length > 1">
      <Swiper :modules="[A11y, Autoplay, Pagination]" loop
        :autoplay="!reducedMotion ? { delay: 6500, disableOnInteraction: true, pauseOnMouseEnter: true } : false"
        :pagination="{ clickable: true }">
        <SwiperSlide v-for="(panel, index) in panels" :key="panel.id">
          <HomeBanner :panel="panel" :eager="index === 0" />
        </SwiperSlide>
      </Swiper>
      <template #fallback>
        <HomeBanner :panel="panels[0]!" eager />
      </template>
    </ClientOnly>
    <HomeBanner v-else :panel="panels[0]!" eager />
  </section>
</template>

<style scoped>
:deep(.swiper-pagination-bullet) { background: white; opacity: 0.65; }
:deep(.swiper-pagination-bullet-active) { background: #48e1e6; opacity: 1; }
</style>
