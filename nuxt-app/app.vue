<script setup lang="ts">
useHead({
  title: 'ISC Depot',
  meta: [
    { name: 'theme-color', content: '#2f5fb6' },
  ],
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
