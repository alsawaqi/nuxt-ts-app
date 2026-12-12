<script setup lang="ts">
definePageMeta({
  layout: 'layouts',
  middleware: 'guest',
})
</script>

<template>
  <AuthPanel>
    <div class="text-center" role="status">
      <div class="flex justify-center mb-4">
        <div class="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-xl font-bold shadow-inner">
          !
        </div>
      </div>

      <h1 class="text-2xl font-bold text-slate-900">
        Verification link is invalid or expired
      </h1>

      <p class="text-sm text-slate-600 mt-2 leading-relaxed">
        The verification link you used is no longer valid.
        Please log in and request a new verification email.
      </p>

      <div class="mt-8 space-y-3">
        <NuxtLink
          to="/login"
          class="block w-full text-center rounded-lg bg-[#2f5fb6] text-white text-sm font-medium py-2.5 shadow-sm hover:bg-[#244b91] transition"
        >
          Go to Login
        </NuxtLink>

        <NuxtLink
          to="/register"
          class="block w-full text-center rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium py-2.5 shadow-sm hover:bg-slate-50 transition"
        >
          Create an account
        </NuxtLink>
      </div>

      <p class="text-xs text-slate-600 mt-6">
        If you think this is a mistake, please contact support.
      </p>
    </div>
  </AuthPanel>
</template>
