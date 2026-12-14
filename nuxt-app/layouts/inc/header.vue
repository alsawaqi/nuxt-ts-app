<script setup lang="ts">
import { computed, ref, nextTick, watch } from 'vue'
import { useUserStore } from '~/stores/user'

import { useCartStore } from '~/stores/cart'
import { useLoyaltyStore } from '~/stores/loyalty'
import SearchAutocomplete from '~/components/SearchAutocomplete.vue'
import { Bars3Icon, ShoppingCartIcon, UserIcon, Squares2X2Icon, XMarkIcon, HomeIcon, TagIcon, EnvelopeIcon, PhoneIcon, UserPlusIcon } from '@heroicons/vue/24/outline'
import { stripLocalePrefix } from '~/utils/storefrontSeo.js'

const cart = useCartStore()
const loyalty = useLoyaltyStore()
const router = useRouter()
const { user, isAuthenticated } = useAuth()
const userStore = useUserStore()
const points = computed(() => loyalty.points)
const { t, localePath } = useStorefrontLocale()
const route = useRoute()
const publicPath = computed(() => stripLocalePrefix(route.path))

// These links share a route record. Vue Router does not distinguish their query strings.
const homeTab = computed(() => {
  if (publicPath.value !== '/') return null
  if (route.query.section === 'brand') return 'brand'
  if (route.query.section === 'categories' || route.query.deptId) return 'categories'
  return 'home'
})

const logout = async () => {
  await userStore.logout()
}

function gotoProduct(item: any) {
  if (item.Result_Type === 'category' && item.Slug) {
    router.push({
      path: localePath(`/departments/${item.Slug}`),
      query: item.Route_Query ?? {
        deptId: item.Product_Department_Id ?? undefined,
        subId: item.Product_Sub_Department_Id ?? undefined,
        subSubId: item.id ?? undefined,
      },
    })
    return
  }

  if (item.Slug) {
    router.push({ path: localePath(`/product/${item.Slug}`), query: item.Vendor_Offer_Id ? { vendor_offer_id: item.Vendor_Offer_Id } : {} })
    return
  }


}

const mobileMenuOpen = ref(false)
const menuButton = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()

function homeSection(section: 'categories' | 'brand') {
  const { deptId, subId } = publicPath.value === '/' ? route.query : {}
  return { path: localePath('/'), query: { section, deptId, subId }, hash: section === 'categories' ? '#categories' : '' }
}

async function toggleMenu() {
  mobileMenuOpen.value = !mobileMenuOpen.value
  await nextTick()
  if (mobileMenuOpen.value) menu.value?.querySelector('a')?.focus()
  else menuButton.value?.focus()
}

function closeOnExit(event: FocusEvent) {
  if (event.relatedTarget instanceof Node &&
      !menu.value?.contains(event.relatedTarget) && event.relatedTarget !== menuButton.value) {
    mobileMenuOpen.value = false
  }
}

watch(() => route.fullPath, () => { mobileMenuOpen.value = false })
</script>

<template>
  <header class="store-header sticky top-0 z-50 border-b border-slate-200 bg-white text-slate-900"
    @keydown.esc="mobileMenuOpen && toggleMenu()">
    <div class="store-frame store-top flex flex-wrap items-center gap-1 py-2 sm:gap-4 lg:py-3">
      <button ref="menuButton" type="button" class="store-action lg:hidden" aria-controls="store-menu"
        :aria-expanded="mobileMenuOpen" :aria-label="mobileMenuOpen ? t('common.close') : t('nav.menu')"
        @click="toggleMenu">
        <component :is="mobileMenuOpen ? XMarkIcon : Bars3Icon" class="size-6" aria-hidden="true" />
      </button>
      <NuxtLink :to="localePath('/')" class="store-brand me-auto flex min-w-0 items-center gap-3" @click="mobileMenuOpen = false">
        <img src="/logonew1.jpg" alt="Industrial Supplies Center LLC" width="200" height="98"
          class="h-9 w-auto object-contain sm:h-11 lg:h-12" />
        <span aria-hidden="true" dir="ltr" class="hidden border-s border-slate-200 ps-3 text-start text-[15px] font-bold leading-tight sm:block">
          Industrial Supplies<br>Center LLC
        </span>
      </NuxtLink>
      <div class="store-search relative order-last mt-1 w-full min-w-0 lg:order-none lg:mt-0 lg:flex-1" @focusin="mobileMenuOpen = false">
        <SearchAutocomplete :min-chars="2" :limit="10" :placeholder="t('nav.searchPlaceholder')" @select="gotoProduct" />
      </div>
      <div class="hidden lg:block"><LanguageSwitcher /></div>
      <div class="store-utilities flex items-center gap-1 sm:gap-3">
        <NuxtLink class="store-action" :to="isAuthenticated ? '/account' : '/login'"
          :aria-label="isAuthenticated ? t('nav.account') : t('nav.login')">
          <UserIcon class="size-[22px]" aria-hidden="true" />
          <span class="hidden sm:inline">{{ isAuthenticated ? t('nav.account') : t('nav.login') }}</span>
        </NuxtLink>
        <NuxtLink v-if="!isAuthenticated" to="/register" class="store-register store-action">
          <UserPlusIcon class="size-[22px]" aria-hidden="true" />
          {{ t('nav.register') }}
        </NuxtLink>
        <NuxtLink to="/cart" class="store-action store-cart relative" :aria-label="t('nav.cart') + ' (' + cart.totalItems + ')'">
          <ShoppingCartIcon class="size-6" aria-hidden="true" />
          <span class="hidden sm:inline">{{ t('nav.cart') }}</span>
          <span v-if="cart.totalItems" class="absolute -top-0.5 end-0 min-w-5 rounded-full bg-[#2f5fb6] px-1 text-center text-xs leading-5 text-white sm:static">
            {{ cart.totalItems }}
          </span>
        </NuxtLink>
      </div>
    </div>

    <div v-if="mobileMenuOpen" class="absolute inset-x-0 top-full h-dvh bg-slate-950/30 lg:hidden"
      aria-hidden="true" @click="toggleMenu" />
    <div :class="mobileMenuOpen ? 'block' : 'hidden'"
      class="store-band absolute inset-x-0 top-full border-t border-slate-200 bg-white shadow-lg lg:static lg:block lg:shadow-none">
      <nav id="store-menu" ref="menu" :aria-label="t('nav.menu')" @focusout="closeOnExit"
        @click="mobileMenuOpen = false"
        class="store-menu store-frame flex max-h-[calc(100dvh-7.5rem)] flex-col gap-1 overflow-auto py-3 text-sm font-semibold lg:max-h-none lg:flex-row lg:items-center lg:gap-3 lg:overflow-visible lg:py-0">
        <NuxtLink :to="homeSection('categories')" class="store-categories"
          :aria-current-value="homeTab === 'categories' ? 'page' : 'false'">
          <Squares2X2Icon class="size-5" aria-hidden="true" />{{ t('home.departments') }}
        </NuxtLink>
        <NuxtLink :to="localePath('/')" :aria-current-value="homeTab === 'home' ? 'page' : 'false'"><HomeIcon class="size-5" aria-hidden="true" />{{ t('nav.home') }}</NuxtLink>
        <NuxtLink :to="homeSection('brand')" :aria-current-value="homeTab === 'brand' ? 'page' : 'false'">
          <TagIcon class="size-5" aria-hidden="true" />{{ t('nav.brands') }}
        </NuxtLink>
        <NuxtLink :to="localePath('/contact')"><EnvelopeIcon class="size-5" aria-hidden="true" />{{ t('nav.contact') }}</NuxtLink>
        <div class="flex-1"></div>
        <span v-if="isAuthenticated" class="truncate px-3 text-xs font-medium text-slate-600 lg:max-w-60 lg:text-slate-200">
          {{ t('nav.welcome', { name: user?.User_Name || '' }) }} · {{ t('nav.points', { count: points }) }}
        </span>
        <NuxtLink v-if="isAuthenticated" to="/cart">{{ t('nav.checkout') }}</NuxtLink>
        <button v-if="isAuthenticated" type="button" @click="logout">{{ t('nav.logout') }}</button>
        <NuxtLink v-else class="mobile-register" to="/register">{{ t('nav.register') }}</NuxtLink>
        <a v-if="!isAuthenticated" class="store-phone" href="tel:+96824460320">
          <PhoneIcon class="size-5" aria-hidden="true" /><bdi dir="ltr">+968 2446 0320</bdi>
        </a>
        <div class="border-t border-slate-200 px-3 pt-2 lg:hidden"><LanguageSwitcher /></div>
      </nav>
    </div>
  </header>
</template>

<style scoped>
.store-header { box-shadow: 0 2px 8px rgb(15 23 42 / 4%); }
.store-action, .store-menu > a, .store-menu > button {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
  padding-inline: 0.875rem;
  border-radius: 0.5rem;
}
.store-action { justify-content: center; min-width: 44px; padding-inline: 0.25rem; font-size: 0.875rem; font-weight: 600; }
.store-action:hover, .store-menu > :is(a,button):hover, .store-menu > [aria-current="page"]:not(.store-categories) { color: #2453a3; background: #eff5ff; }
.store-menu > .store-categories { color: white; background: #2f5fb6; }
.store-menu > .store-categories:hover { color: white; background: #244c94; }
.store-utilities .store-register { display: none; }
@media (min-width: 64rem) {
  .store-top {
    justify-content: space-between;
    flex-wrap: nowrap;
    gap: clamp(1rem, 2.1vw, 4rem);
    padding-block: clamp(0.75rem, 0.9vw, 1rem);
  }
  .store-brand { margin: 0; flex: none; }
  .store-brand img { height: clamp(2.75rem, 3.3vw, 4rem); }
  .store-search { max-width: 94rem; }
  .store-search :deep(input) { font-size: var(--store-type, 0.95rem); }
  .store-search :deep(button) { min-width: clamp(3.5rem, 4vw, 5rem); }
  .store-search :deep(button svg) { margin-inline: auto; }
  .store-search :deep([role=combobox]) { height: clamp(2.875rem, 3vw, 3.75rem); }
  .store-top :deep([dir="ltr"].inline-flex) { font-size: clamp(0.75rem, 0.65vw, 1rem); }
  .store-top :deep([dir="ltr"].inline-flex > *) { padding: 0.45em 0.85em; }
  .store-utilities { gap: clamp(0.75rem, 1.3vw, 2.5rem); }
  .store-utilities .store-action, .store-menu { font-size: var(--store-type, 0.9375rem); }
  .store-utilities .store-register { display: inline-flex; }
  .store-band { background: #0e274a; color: white; border: 0; }
  .store-menu { gap: 0; }
  .store-menu > .mobile-register { display: none; }
  .store-menu > a, .store-menu > button {
    padding-inline: clamp(1.1rem, 1.7vw, 2.6rem);
    min-height: clamp(3rem, 3.25vw, 3.625rem);
    gap: 0.625rem;
  }
  .store-menu > .store-phone { padding-inline-end: 0; }

  .store-menu > :is(a,button):hover, .store-menu > [aria-current="page"]:not(.store-categories) { background: #1c3d68; color: white; }
  .store-menu > .store-categories { background: #205cc5; }
  .store-menu > .store-categories:hover { background: #174ba6; }
  .store-menu > .store-phone:hover { background: none; text-decoration: underline; }
  button.store-action { display: none; }
  .store-menu > a, .store-menu > button { border-radius: 0; }
}
</style>
