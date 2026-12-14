<script setup lang="ts">
const { t, localePath } = useStorefrontLocale()
const currentYear = new Date().getFullYear()
</script>

<template>
  <footer class="store-footer bg-[#101f39] text-sm text-slate-200">
    <div class="store-frame py-8">
      <div class="footer-columns grid gap-7 sm:grid-cols-3">
        <div class="footer-brand sm:col-span-3">
          <NuxtLink :to="localePath('/')" class="inline-flex items-center gap-3 font-semibold text-white">
            <img src="/logonew1.jpg" width="84" height="42" alt="ISC" class="rounded bg-white p-1" loading="lazy" />
            Industrial Supplies Center LLC
          </NuxtLink>
          <StoreServiceMarks class="mt-5" />
        </div>
        <div>
          <h3 class="mb-2 font-semibold text-white">{{ t('footer.productsServices') }}</h3>
          <ul>
            <li><NuxtLink aria-current-value="false" :to="{ path: localePath('/'), query: { section: 'categories' }, hash: '#categories' }">{{ t('home.departments') }}</NuxtLink></li>
            <li><NuxtLink aria-current-value="false" :to="{ path: localePath('/'), query: { section: 'brand' } }">{{ t('nav.brands') }}</NuxtLink></li>
            <li><NuxtLink to="/cart">{{ t('nav.cart') }}</NuxtLink></li>
          </ul>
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
@media (max-width: 39.99rem) {
  .footer-columns { gap: 1.25rem; }
  ul { display: flex; flex-wrap: wrap; column-gap: 1.25rem; }
  h3 { margin-bottom: 0; }
}
@media (min-width: 64rem) {
  .footer-columns { grid-template-columns: minmax(0,1.7fr) repeat(3, minmax(0,1fr)); }
  .footer-brand { grid-column: auto; }
}
.store-footer { border-block-start: 4px solid #2059bf; }
h3 { display: flex; align-items: center; gap: .625rem; }
h3::before { content: ""; width: 1rem; height: 3px; background: #76acff; }
h3:dir(ltr) { font: 700 1.15rem/1.25 var(--isc-face, sans-serif); letter-spacing: .035em; text-transform: uppercase; }
li a, nav a { display: inline-flex; align-items: center; min-height: 2.75rem; }
a:focus-visible { outline: 2px solid white; outline-offset: 3px; }
a:hover { text-decoration: underline; text-underline-offset: 4px; color: white; }
</style>
