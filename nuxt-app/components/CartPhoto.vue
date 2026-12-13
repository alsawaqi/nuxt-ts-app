<script setup lang="ts">
import { PhotoIcon } from '@heroicons/vue/24/outline'
import { cartPhotoSource } from '~/utils/storefrontDelivery.js'

const props = defineProps<{ item: unknown }>()
const { t } = useStorefrontLocale()
const { public: config } = useRuntimeConfig()
const source = computed(() => cartPhotoSource(props.item, config.uploadsUrl || config.r2Url))
const failed = ref(false)
watch(source, () => { failed.value = false })
</script>

<template>
  <span class="cart-photo">
    <NuxtImg v-if="source && !failed" :key="source" :src="source" alt="" width="240" height="240"
      fit="inside" format="webp" :quality="82" decoding="async" class="size-full object-contain" @error="failed = true" />
    <span v-else class="flex flex-col items-center gap-1 text-center text-[11px] leading-tight text-slate-500">
      <PhotoIcon aria-hidden="true" class="size-6" />
      {{ t('cart.noPhoto') }}
    </span>
  </span>
</template>
