<script setup lang="ts">
import { NuxtLink } from '#components'
import { computed } from 'vue'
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

const { data: sliderData, pending } = await useAsyncData<Slide[]>(
  'storefront-home-sliders',
  async () => {
    try {
      return await $axios.get('/api/ui-sliders').then((response: any) => response.data || [])
    } catch {
      return []
    }
  },
  { default: () => [] },
)
const slides = computed(() => sliderData.value || [])
const loading = computed(() => pending.value)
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

const slideTitle = (slide: Slide) => field(slide, 'Title')
const slideDescription = (slide: Slide) => field(slide, 'Description')
const slideButton = (slide: Slide) => field(slide, 'Button_Text')

// Swiper (client-only)
import { Swiper, SwiperSlide } from 'swiper/vue'
import { A11y, Autoplay, Pagination } from 'swiper/modules'
import 'swiper/css'
import 'swiper/css/pagination'
</script>

<template>
  <section class="relative isolate overflow-hidden bg-[#081e33]">
    <ClientOnly v-if="slides.length">
      <Swiper :modules="[A11y, Autoplay, Pagination]" :loop="slides.length > 1"
        :autoplay="slides.length > 1 && !reducedMotion ? { delay: 6500, disableOnInteraction: true, pauseOnMouseEnter: true } : false"
        :pagination="slides.length > 1 ? { clickable: true } : false">
        <SwiperSlide v-for="(s, index) in slides" :key="s.id">
          <component :is="s.Link_Url ? NuxtLink : 'div'" :to="s.Link_Url || undefined"
            class="home-slide" :aria-label="s.Link_Url ? slideTitle(s) || slideButton(s) || t('common.explore') : undefined">
            <StorefrontImage :src="img(s)" :width="1600" :height="600" sizes="100vw xl:1000px"
              fallback="/images/industrial-motor.webp" :loading="index === 0 ? 'eager' : 'lazy'"
              :fetchpriority="index === 0 ? 'high' : 'auto'" class="absolute inset-0 h-full w-full object-cover" alt="" />
            <div v-if="slideTitle(s) || slideDescription(s) || (s.Link_Url && slideButton(s))" class="slide-copy">
              <h2 v-if="slideTitle(s)" class="slide-title">{{ slideTitle(s) }}</h2>
              <p v-if="slideDescription(s)" class="mt-2 max-w-md text-sm leading-relaxed text-white/95 sm:text-base">
                {{ slideDescription(s) }}
              </p>
              <span v-if="s.Link_Url && slideButton(s)" class="slide-action">{{ slideButton(s) }}</span>
            </div>
          </component>
        </SwiperSlide>
      </Swiper>
      <template #fallback>
        <div class="home-slide">
          <StorefrontImage :src="img(slides[0]!)" :width="1600" :height="600" sizes="100vw xl:1000px"
            fallback="/images/industrial-motor.webp" loading="eager" fetchpriority="high" class="absolute inset-0 h-full w-full object-cover" alt="" />
          <div v-if="slideTitle(slides[0]!) || slideDescription(slides[0]!)" class="slide-copy">
            <h2 class="slide-title">{{ slideTitle(slides[0]!) }}</h2>
            <p class="mt-2 max-w-md text-sm leading-relaxed sm:text-base">{{ slideDescription(slides[0]!) }}</p>
          </div>
        </div>
      </template>
    </ClientOnly>
    <div v-else class="home-slide">
      <img v-if="!loading" src="/images/industrial-motor.webp" alt="" width="2172" height="724"
        class="absolute inset-0 h-full w-full object-cover object-[65%_center] rtl:-scale-x-100" fetchpriority="high" />
      <div class="slide-copy">
        <h2 class="slide-title">{{ t('home.intro') }}</h2>
        <a href="#categories" class="slide-action">{{ t('home.browseDepartments') }}</a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.home-slide {
  position: relative;
  display: flex;
  min-height: clamp(14rem, 26vw, 21rem);
  color: white;
}
.slide-copy {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  width: 100%;
  padding: 2rem clamp(1rem, 4vw, 3.5rem);
  background: linear-gradient(90deg, rgb(3 20 39 / 90%), rgb(3 20 39 / 64%) 42%, transparent 85%);
}
.slide-copy:dir(rtl) {
  background: linear-gradient(-90deg, rgb(3 20 39 / 90%), rgb(3 20 39 / 64%) 42%, transparent 85%);
}
.slide-title {
  max-width: min(65%, 15ch);
  font-size: clamp(1.45rem, 3.8vw, 3rem);
  font-weight: 750;
  line-height: 1.16;
  text-wrap: balance;
}
.slide-action {
  margin-top: 1.25rem;
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  color: #062138;
  background: #48e1e6;
  font-size: 0.875rem;
  font-weight: 700;
}
:deep(.swiper-pagination-bullet) { background: white; opacity: 0.6; }
:deep(.swiper-pagination-bullet-active) { background: #48e1e6; opacity: 1; }
</style>
