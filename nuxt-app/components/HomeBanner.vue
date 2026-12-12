<script setup lang="ts">
import { NuxtLink } from '#components'
import { ArrowRightIcon } from '@heroicons/vue/24/outline'

const props = defineProps<{
  panel: { image: string, title: string, description: string, action: string, url: string }
  eager: boolean
}>()
const { t } = useStorefrontLocale()
const defaultImage = computed(() => props.panel.image === '/images/industrial-motor.webp')
const hasCopy = computed(() => Boolean(props.panel.title || props.panel.description || (props.panel.url && props.panel.action)))
</script>

<template>
  <component :is="panel.url ? NuxtLink : 'div'" :to="panel.url || undefined"
    class="home-slide" :class="{ 'motor-banner': defaultImage }"
    :aria-label="panel.url ? panel.title || panel.action || t('common.explore') : undefined">
    <img v-if="defaultImage" src="/images/industrial-motor.webp" alt="" width="2172" height="724"
      class="banner-art" :fetchpriority="eager ? 'high' : 'auto'" :loading="eager ? 'eager' : 'lazy'" />
    <StorefrontImage v-else :src="panel.image" :width="1920" :height="640" sizes="100vw xl:1600px"
      fallback="/images/industrial-motor.webp" :loading="eager ? 'eager' : 'lazy'"
      :fetchpriority="eager ? 'high' : 'auto'" class="absolute inset-0 size-full object-cover" alt="" />
    <div v-if="hasCopy" class="slide-copy">
      <h2 v-if="panel.title">{{ panel.title }}</h2>
      <p v-if="panel.description">{{ panel.description }}</p>
      <span v-if="panel.url && panel.action" class="slide-action">
        {{ panel.action }} <ArrowRightIcon class="size-5 rtl:rotate-180" aria-hidden="true" />
      </span>
      <a v-else-if="!panel.url" href="#categories" class="slide-action">
        {{ t('home.browseDepartments') }} <ArrowRightIcon class="size-5 rtl:rotate-180" aria-hidden="true" />
      </a>
    </div>
  </component>
</template>

<style scoped>
.home-slide {
  --banner-height: clamp(15rem, min(23vw, 32vh), 30rem);
  position: relative;
  isolation: isolate;
  display: flex;
  min-height: var(--banner-height);
  overflow: hidden;
  color: white;
}
.motor-banner::before {
  content: "";
  position: absolute;
  inset: -2rem;
  background: url('/images/industrial-motor.webp') center / cover;
  filter: blur(15px);
  opacity: .56;
}
.banner-art {
  position: absolute;
  inset-block: 0;
  inset-inline-end: clamp(0px, (100% - var(--banner-height) * 3) / 6, 13%);
  height: 100%;
  width: min(100%, var(--banner-height) * 3);
  object-fit: cover;
  mask-image: linear-gradient(90deg, transparent, black 35%, black 95%, transparent);
}
.banner-art:dir(rtl), .motor-banner:dir(rtl)::before { transform: scaleX(-1); }
.slide-copy {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  width: 100%;
  padding: 2rem 5%;
  background: linear-gradient(90deg, #051a39f2, #051a39a6 33%, transparent 70%);
}
.slide-copy:dir(rtl) { background: linear-gradient(-90deg, #051a39f2, #051a39a6 33%, transparent 70%); }
.slide-copy h2 {
  max-width: 58%;
  font-size: clamp(2rem, 3.65vw, 5rem);
  font-weight: 750;
  line-height: 1.11;
  text-wrap: balance;
}
.slide-copy h2:dir(ltr) { letter-spacing: -0.03em; }
.slide-copy h2::first-letter { text-transform: uppercase; }
.slide-copy p { margin-top: 0.75rem; max-width: min(52%, 38em); font-size: clamp(1rem, 1.1vw, 1.6rem); }
.slide-action {
  margin-top: clamp(1.2rem, 1.45vw, 2.25rem);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.8em;
  padding: 0.78em 1.25em;
  border-radius: 0.52em;
  color: #052543;
  background: #51e4ec;
  font-size: clamp(0.95rem, 1vw, 1.35rem);
  font-weight: 700;
}
.slide-action:hover { background: #95f6fc; }
@media (max-width: 48rem) {
  .home-slide { --banner-height: clamp(12rem, 38vw, 15rem); }
  .banner-art { object-position: 63% center; mask-image: none; }
  .slide-copy { padding: 1.75rem 5%; }
  .slide-copy h2 { font-size: clamp(1.55rem, 5vw, 2.25rem); max-width: 70%; }
  .slide-copy p { font-size: 0.875rem; max-width: 76%; }
  .slide-action { font-size: 0.82rem; padding: 0.75rem; gap: 0.5em; }
}
</style>
