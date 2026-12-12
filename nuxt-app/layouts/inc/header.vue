<script setup lang="ts">
import { computed, ref, nextTick, watch } from 'vue'
import { useUserStore } from '~/stores/user'

import { useCartStore } from '~/stores/cart'
import { useLoyaltyStore } from '~/stores/loyalty'
import SearchAutocomplete from '~/components/SearchAutocomplete.vue'
import { Bars3Icon, ShoppingCartIcon, UserIcon, Squares2X2Icon, XMarkIcon } from '@heroicons/vue/24/outline'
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
  return { path: localePath('/'), query: { section, deptId, subId } }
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
    <div class="mx-auto flex max-w-screen-xl flex-wrap items-center gap-1 px-3 py-2 sm:gap-4 sm:px-6 lg:gap-6 lg:py-3">
      <button ref="menuButton" type="button" class="store-action lg:hidden" aria-controls="store-menu"
        :aria-expanded="mobileMenuOpen" :aria-label="mobileMenuOpen ? t('common.close') : t('nav.menu')"
        @click="toggleMenu">
        <component :is="mobileMenuOpen ? XMarkIcon : Bars3Icon" class="size-6" aria-hidden="true" />
      </button>
      <NuxtLink :to="localePath('/')" class="me-auto flex min-w-0 items-center gap-3" @click="mobileMenuOpen = false">
        <img src="/logonew1.jpg" alt="Industrial Supplies Center LLC" width="200" height="98"
          class="h-9 w-auto object-contain sm:h-11 lg:h-12" />
        <span aria-hidden="true" dir="ltr" class="hidden border-s border-slate-200 ps-3 text-start text-[15px] font-bold leading-tight sm:block">
          Industrial Supplies<br />Center LLC
        </span>
      </NuxtLink>
      <div class="relative order-last mt-1 w-full min-w-0 lg:order-none lg:mt-0 lg:flex-1" @focusin="mobileMenuOpen = false">
        <SearchAutocomplete :min-chars="2" :limit="10" :placeholder="t('nav.searchPlaceholder')" @select="gotoProduct" />
      </div>
      <div class="hidden lg:block"><LanguageSwitcher /></div>
      <div class="flex items-center gap-1 sm:gap-3">
        <NuxtLink class="store-action" :to="isAuthenticated ? '/account' : '/login'"
          :aria-label="isAuthenticated ? t('nav.account') : t('nav.login')">
          <UserIcon class="size-[22px]" aria-hidden="true" />
          <span class="hidden sm:inline">{{ isAuthenticated ? t('nav.account') : t('nav.login') }}</span>
        </NuxtLink>
        <NuxtLink to="/cart" class="store-action relative" :aria-label="t('nav.cart') + ' (' + cart.totalItems + ')'">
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
      class="absolute inset-x-0 top-full border-t border-slate-200 bg-white shadow-lg lg:static lg:block lg:shadow-none">
      <nav id="store-menu" ref="menu" :aria-label="t('nav.menu')" @focusout="closeOnExit"
        @click="mobileMenuOpen = false"
        class="store-menu mx-auto flex max-h-[calc(100dvh-7.5rem)] max-w-screen-xl flex-col gap-1 overflow-auto px-3 py-3 text-sm font-semibold sm:px-6 lg:max-h-none lg:flex-row lg:items-center lg:gap-3 lg:overflow-visible lg:py-0">
        <NuxtLink :to="homeSection('categories')" class="store-categories">
          <Squares2X2Icon class="size-5" aria-hidden="true" />{{ t('home.departments') }}
        </NuxtLink>
        <NuxtLink :to="localePath('/')">{{ t('nav.home') }}</NuxtLink>
        <NuxtLink :to="homeSection('brand')" :class="{ selected: publicPath === '/' && route.query.section === 'brand' }">
          {{ t('nav.brands') }}
        </NuxtLink>
        <NuxtLink :to="localePath('/contact')">{{ t('nav.contact') }}</NuxtLink>
        <div class="flex-1"></div>
        <span v-if="isAuthenticated" class="truncate px-3 text-xs font-medium text-slate-600 lg:max-w-60">
          {{ t('nav.welcome', { name: user?.User_Name || '' }) }} · {{ t('nav.points', { count: points }) }}
        </span>
        <NuxtLink v-if="isAuthenticated" to="/cart">{{ t('nav.checkout') }}</NuxtLink>
        <button v-if="isAuthenticated" type="button" @click="logout">{{ t('nav.logout') }}</button>
        <NuxtLink v-else to="/register">{{ t('nav.register') }}</NuxtLink>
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
.store-action:hover, .store-menu > :is(a,button):hover, .store-menu > .selected { color: #2453a3; background: #eff5ff; }
.store-menu > .store-categories { color: white; background: #2f5fb6; }
.store-menu > .store-categories:hover { color: white; background: #244c94; }
@media (min-width: 64rem) {
  button.store-action { display: none; }
  .store-menu > a, .store-menu > button { border-radius: 0; }
}
</style>
