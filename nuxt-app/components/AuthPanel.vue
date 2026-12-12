<script setup lang="ts">
defineProps<{ wide?: boolean }>()
</script>

<template>
  <main class="flex min-h-[60dvh] items-center justify-center px-3 py-6 sm:px-6 sm:py-12">
    <div class="auth-panel w-full min-w-0 rounded-xl border border-slate-200 bg-white px-5 py-6 text-slate-900 shadow-sm sm:p-9"
      :class="wide ? 'max-w-3xl' : 'max-w-md'">
      <slot />
    </div>
  </main>
</template>

<style scoped>
.auth-panel {
  overflow-wrap: anywhere;
}

.auth-panel :deep(input:not([type='checkbox'])) {
  min-width: 0;
  min-height: 2.875rem;
  font-size: 1rem;
}

.auth-panel :deep(:is(button[type='submit'], a.block)) {
  min-height: 2.875rem;
}

.auth-panel :deep(h1) {
  font-size: clamp(1.375rem, 4vw, 1.75rem);
  line-height: 1.25;
}
</style>
