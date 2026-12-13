<script setup lang="ts">
import { CheckIcon } from '@heroicons/vue/24/outline'
defineProps<{ step: 1 | 2 | 3 }>()
const { t } = useStorefrontLocale()
const steps = ['nav.cart', 'checkout.reviewStep', 'checkout.paymentStep']
</script>

<template>
  <header class="purchase-heading">
    <slot />
    <ol class="purchase-steps" :aria-label="t('nav.checkout')">
      <li v-for="(label, index) in steps" :key="label" :aria-current="index + 1 === step ? 'step' : undefined"
        :class="{ reached: index < step }">
        <span aria-hidden="true">
          <CheckIcon v-if="index + 1 < step" class="size-4" stroke-width="2.5" />
          <template v-else>{{ index + 1 }}</template>
        </span>
        {{ t(label) }}
      </li>
    </ol>
    <slot name="back" />
  </header>
</template>
