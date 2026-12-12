<script setup lang="ts">
const { t, localePath } = useStorefrontLocale()
const currentYear = new Date().getFullYear()
</script>

<template>
  <footer class="bg-[#101f39] text-sm text-slate-200">
    <div class="mx-auto max-w-screen-xl px-4 py-8 sm:px-6">
      <div class="grid gap-7 sm:grid-cols-2 lg:grid-cols-4">
        <div class="sm:col-span-2">
          <NuxtLink :to="localePath('/')" class="inline-flex items-center gap-3 font-semibold text-white">
            <img src="/logonew1.jpg" width="84" height="42" alt="ISC" class="rounded bg-white p-1" loading="lazy" />
            Industrial Supplies Center LLC
          </NuxtLink>
          <div class="mt-5 flex flex-wrap gap-x-6 gap-y-3 text-xs">
            <div class="flex items-center gap-2">
              {{ t('nav.payments') }}
              <img v-for="name in ['Visa', 'Mastercard', 'Cash']" :key="name" :src="'/images/' + name.toLowerCase() + '.png'"
                :alt="name" class="h-5 rounded bg-white p-0.5" loading="lazy" />
            </div>
            <div class="flex items-center gap-2">
              {{ t('nav.shipping') }}
              <img v-for="name in ['DHL', 'FedEx']" :key="name" :src="'/images/' + name.toLowerCase() + '.png'"
                :alt="name" class="h-5 rounded bg-white p-0.5" loading="lazy" />
            </div>
          </div>
        </div>
        <div>
          <h3 class="mb-2 font-semibold text-white">{{ t('footer.orderSupport') }}</h3>
          <ul>
          <li><NuxtLink to="/account?tab=orders">{{ t('footer.existingOrders') }}</NuxtLink></li>
          <li><NuxtLink :to="localePath('/policies/returns')">{{ t('footer.returns') }}</NuxtLink></li>
          <li><NuxtLink :to="localePath('/policies/warranty')">{{ t('footer.warranty') }}</NuxtLink></li>
          </ul>
        </div>
        <div>
          <h3 class="mb-2 font-semibold text-white">{{ t('footer.connect') }}</h3>
          <ul>
          <li><a href="tel:+96824460320">{{ t('footer.call') }}</a></li>
          <li><NuxtLink :to="localePath('/contact')">{{ t('footer.locations') }}</NuxtLink></li>
          <li><a href="mailto:motorsales@isc-depot.com">{{ t('footer.help') }}</a></li>
          </ul>
        </div>
      </div>
      <div class="mt-6 flex flex-wrap items-center justify-between gap-x-6 border-t border-white/15 pt-4 text-xs">
        <nav class="flex flex-wrap gap-x-5">
        <NuxtLink :to="localePath('/policies/terms')">{{ t('footer.terms') }}</NuxtLink>
        <NuxtLink :to="localePath('/policies/privacy')">{{ t('footer.privacy') }}</NuxtLink>
        <NuxtLink :to="localePath('/policies/shipping')">{{ t('nav.shipping') }}</NuxtLink>
        <NuxtLink :to="localePath('/policies/faq')">{{ t('footer.faq') }}</NuxtLink>
        <a href="/sitemap.xml">{{ t('footer.sitemap') }}</a>
        </nav>
        <p class="text-slate-400">{{ t('footer.rights', { year: currentYear }) }}</p>
      </div>
    </div>
  </footer>
</template>

<style scoped>
li a, nav a { display: inline-block; padding-block: 0.5rem; }
a:hover { text-decoration: underline; text-underline-offset: 4px; color: white; }
</style>
