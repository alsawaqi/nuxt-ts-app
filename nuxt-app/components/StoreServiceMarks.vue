<script setup lang="ts">
defineProps<{ compact?: boolean }>()
const { t } = useStorefrontLocale()
const groups = [
  { label: 'nav.payments', marks: [['Visa', 26], ['Mastercard', 26], ['Cash', 26]] },
  { label: 'nav.shipping', marks: [['DHL', 40], ['FedEx', 48]] },
] as const
</script>

<template>
  <div class="flex items-center text-xs" :class="compact ? 'justify-between gap-2 sm:justify-start sm:gap-6' : 'flex-wrap gap-x-6 gap-y-3'">
    <div v-for="group in groups" :key="group.label" class="flex items-center gap-1 sm:gap-2"
      :class="{ 'sm:border-s sm:border-slate-300 sm:ps-6': compact && group.label === 'nav.shipping' }">
      <span :class="compact ? 'font-semibold max-[360px]:sr-only' : ''">{{ t(group.label) }}</span>
      <img v-for="[name, width] in group.marks" :key="name" :src="'/images/' + name.toLowerCase() + '.png'"
        :alt="name" :width="width" height="24" :loading="compact ? 'eager' : 'lazy'" decoding="async"
        class="rounded bg-white object-contain" :class="compact ? 'h-6' : 'h-5 w-auto p-0.5'" />
    </div>
  </div>
</template>
