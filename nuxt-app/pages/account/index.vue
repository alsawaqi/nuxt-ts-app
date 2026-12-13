<script setup lang="ts">
definePageMeta({
  layout: 'layouts',
  middleware: 'auth',
})

import {
  BellIcon, ClipboardDocumentListIcon, HeartIcon, LifebuoyIcon,
  MapPinIcon, StarIcon, UserCircleIcon,
} from '@heroicons/vue/24/outline'
import AccountOrders from '~/components/account/AccountOrders.vue'
import AccountProfile from '~/components/account/AccountProfile.vue'
import AccountAddresses from '~/components/account/AccountAddresses.vue'
import AccountTickets from '~/components/account/AccountTickets.vue'
import AccountFavorites from '~/components/account/AccountFavorites.vue'
import AccountNotifications from '~/components/account/AccountNotifications.vue'

import AccountLoyalty from '~/components/account/AccountLoyalty.vue'


type OrdersFilter = { from?: string; to?: string; status?: string; q?: string }

interface LoyaltyTx {
  id: number
  Loyalty_Transaction_Code: string
  Customer_Id: number
  Orders_Placed_Id?: number | null
  Points_Earned: number
  Points_Redeemed: number
  Redeemed_Amount?: number | string | null
  created_at: string
  updated_at?: string
}




const { user, customer, isAuthenticated } = useAuth()
const { $axios, $r2Url } = useNuxtApp()
const { t, locale, localePath } = useStorefrontLocale()
const route = useRoute()
const router = useRouter()

const loyaltyPage = ref(1)
const loyaltyPerPage = ref(10)
const loyaltyPagination = ref<any>(null)
const totalLoyaltyPoints = ref(0)
const totalLoyaltyEarned = ref(0)
const totalLoyaltyRedeemed = ref(0)
const totalLoyaltyRedeemedAmount = ref(0)


interface Order {
  id: number;
  Transaction_Number: number;
  Total_Price: string;
  Status: string;
  created_at: string;
}


interface OrderDetailsPayload {
  order?: {
    id: number
    order_code?: string | null
    transaction_number?: string | null
    status?: string | null
    created_at?: string | null
  }
  items?: Array<Record<string, unknown>>
  fulfillment?: Record<string, unknown>
  payment?: Record<string, unknown>
  transaction?: Record<string, unknown>
  totals?: Record<string, unknown>
}




const orders = ref<Order[]>([]);
const ordersLoading = ref<boolean>(true)
const loading = ref<boolean>(true);
const selectedOrderDetails = ref<OrderDetailsPayload | null>(null)
const showOrderDetails = ref(false)
const loadingDetails = ref(false)
const points = ref<any>('')

  const ordersFilter = ref<OrdersFilter>({})
const ordersPage = ref(1)
const ordersPerPage = ref(10)

const ordersPagination = ref({
  current_page: 1,
  last_page: 1,
  per_page: 10,
  total: 0,
  from: 0 as number | null,
  to: 0 as number | null,
})


const activeOrderId = ref<number | null>(null)

const profileInitials = computed(() => {
  const source = customer.value?.Customer_Full_Name || user.value?.User_Name || user.value?.email || 'U'
  return String(source)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join('') || 'U'
})

const profileImageUrl = computed(() => {
  const path = customer.value?.Customer_Profile_Image_Path
  if (!path) return ''
  return `${String($r2Url || '').replace(/\/$/, '')}/${String(path).replace(/^\/+/, '')}`
})




type TabKey = 'orders' | 'profile' | 'addresses' | 'tickets' | 'favorites' | 'loyalty' | 'notifications'
const sections = [
  { key: 'orders', title: 'account.orders', icon: ClipboardDocumentListIcon },
  { key: 'notifications', title: 'account.notifications', icon: BellIcon },
  { key: 'profile', title: 'account.profile', icon: UserCircleIcon },
  { key: 'loyalty', title: 'account.loyalty', icon: StarIcon },
  { key: 'favorites', title: 'account.favorites', icon: HeartIcon },
  { key: 'addresses', title: 'account.addresses', icon: MapPinIcon },
  { key: 'tickets', title: 'account.requests', icon: LifebuoyIcon },
] as const
const validTabs: TabKey[] = sections.map(section => section.key)
const memberSince = computed(() => {
  const createdAt = user.value?.created_at
  if (!createdAt) return ''
  const date = new Date(createdAt)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(locale.value === 'ar' ? 'ar-OM' : 'en-US', {
    day: 'numeric', month: 'long', year: 'numeric',
  })
})
const queryTab = (value: unknown): TabKey => validTabs.includes(String(value) as TabKey) ? String(value) as TabKey : 'orders'
const activeTab = ref<TabKey>(queryTab(route.query.tab))
const notificationUnreadCount = ref(0)

const fetchNotificationCount = async () => {
  try {
    const { data } = await $axios.get('/api/notifications/unread-count', { withCredentials: true })
    notificationUnreadCount.value = Number(data?.unread_count ?? 0)
  } catch (error) {
    notificationUnreadCount.value = 0
  }
}

watch(() => route.query.tab, (tab) => {
  activeTab.value = queryTab(tab)
})

watch(activeTab, (tab) => {
  if (route.query.tab === tab) return
  router.replace({ query: { ...route.query, tab } })
})




// Loyalty state
const loyaltyLoading = ref(false)
const loyaltyLoaded = ref(false)
const loyaltyTx = ref<LoyaltyTx[]>([])

const fetchLoyalty = async () => {
  loyaltyLoading.value = true
  try {
    const { data } = await $axios.get('/api/loyalty/points', {
      withCredentials: true,
      params: { page: loyaltyPage.value, per_page: loyaltyPerPage.value },
    })

    loyaltyTx.value = data?.data ?? []
    loyaltyPagination.value = data?.pagination ?? null
    totalLoyaltyPoints.value = data?.total_points ?? 0
    totalLoyaltyEarned.value = data?.total_earned ?? 0
    totalLoyaltyRedeemed.value = data?.total_redeemed ?? 0
    totalLoyaltyRedeemedAmount.value = data?.total_redeemed_amount ?? 0
    loyaltyLoaded.value = true
  } finally {
    loyaltyLoading.value = false
  }
}

const onLoyaltyPageChange = async (p: number) => { loyaltyPage.value = p; await fetchLoyalty() }
const onLoyaltyPerPageChange = async (pp: number) => { loyaltyPerPage.value = pp; loyaltyPage.value = 1; await fetchLoyalty() }
// Lazy-load when tab is opened
watch(activeTab, (t) => { if (t === 'loyalty') fetchLoyalty() })


// Tickets state you can wire to your API later
const tickets = ref([])                 // Ticket[]
const ticketsLoading = ref(false)
const creatingTicket = ref(false)
const activeTicket = ref(null)          // Ticket | null
const ticketMessages = ref(null)        // TicketMessage[] | null
const ticketMsgsLoading = ref(false)

// Handlers

const closeTicket = async (id: number) => { /* PATCH status=closed, refresh list */ }
const replyTicket = async ({ id, body }: { id: number; body: string }) => { /* POST message, push into ticketMessages */ }
const refreshTickets = async () => { /* GET list */ }





const closeOrderDetails = () => {
  selectedOrderDetails.value = null
  activeOrderId.value = null
  showOrderDetails.value = false
}

const fetchOrderDetails = async (orderId: number) => {
  activeOrderId.value = orderId
  loadingDetails.value = true
  selectedOrderDetails.value = null
  showOrderDetails.value = true

  try {
    const { data } = await $axios.get(`/api/orders/${orderId}/details`, { withCredentials: true })
    selectedOrderDetails.value = data
  } catch (e) {
    console.error('Failed to fetch order details', e)
  } finally {
    loadingDetails.value = false
  }
}


const getloyalitypoints = async () => {

  try {
    const response = await $axios.get('/api/loyalty', { withCredentials: true })

    points.value = response.data
  } catch (e) {

  } finally {

  }
}

const getOrders = async () => {
  ordersLoading.value = true
  try {
    const { data } = await $axios.get('/api/orders', {
      withCredentials: true,
      params: {
        ...ordersFilter.value,
        page: ordersPage.value,
        per_page: ordersPerPage.value,
      },
    })

    orders.value = data?.data ?? []
    if (data?.pagination) ordersPagination.value = data.pagination
  } finally {
    ordersLoading.value = false
  }
}


const onOrdersFilterChange = async (filters: OrdersFilter) => {
  closeOrderDetails()
  ordersFilter.value = filters
  ordersPage.value = 1
  await getOrders()
}

const onOrdersPageChange = async (page: number) => {
  closeOrderDetails()
  ordersPage.value = page
  await getOrders()
}


const onOrdersPerPageChange = async (pp: number) => {
  closeOrderDetails()
  ordersPerPage.value = pp
  ordersPage.value = 1
  await getOrders()
}


onMounted(async (): Promise<void> => {
  if (activeTab.value === 'loyalty') void fetchLoyalty()
  await getOrders();
  await getloyalitypoints();
  await fetchNotificationCount();
})







</script>

<template>
  <div class="account-page store-frame store-page">
    <div class="member-banner mb-5 flex flex-wrap items-center justify-between gap-4">
      <div class="flex min-w-0 items-center gap-3 sm:gap-4">
        <div class="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-blue-100 font-bold text-[#2f5fb6] sm:size-16 sm:text-xl">
          <img v-if="profileImageUrl" :src="profileImageUrl" alt="" class="size-full object-cover" />
          <span v-else>{{ profileInitials }}</span>
        </div>
        <div class="min-w-0">
          <h1 class="text-xl font-bold text-slate-900 sm:text-2xl">
            {{ t('nav.welcome', { name: user?.User_Name || '' }) }}
          </h1>
          <p class="mt-1 text-sm text-slate-600">{{ t('account.manage') }}</p>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2 text-sm text-slate-600 sm:gap-4">
        <span v-if="memberSince" class="text-xs">{{ locale === 'ar' ? 'عضو منذ' : 'Member since' }} {{ memberSince }}</span>
        <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 font-semibold text-[#2f5fb6] hover:bg-blue-50" @click="activeTab = 'loyalty'">
          <StarIcon class="size-4" aria-hidden="true" />
          {{ t('nav.points', { count: points }) }}
        </button>
      </div>
    </div>

    <div class="account-layout grid grid-cols-1 items-start gap-5 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-7">
      <nav :aria-label="t('nav.account')" class="lg:sticky lg:top-32 lg:max-h-[calc(100dvh-9rem)] lg:overflow-y-auto lg:rounded-xl lg:border lg:border-slate-200 lg:bg-white">
        <select v-model="activeTab" :aria-label="t('nav.account')"
          class="min-h-12 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-[#2f5fb6] lg:hidden">
          <option v-for="item in sections" :key="item.key" :value="item.key">
            {{ t(item.title) }}{{ item.key === 'notifications' && notificationUnreadCount > 0 ? ' (' + notificationUnreadCount + ')' : '' }}
          </option>
        </select>
        <div class="account-menu hidden lg:block">
          <div class="account-label">{{ t('nav.account') }}</div>
          <button v-for="item in sections" :key="item.key" type="button"
            :aria-current="activeTab === item.key ? 'page' : undefined"
            class="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-start text-sm font-semibold transition-colors"
            :class="activeTab === item.key ? 'bg-[#2f5fb6] text-white' : 'text-slate-700 hover:bg-slate-100'"
            @click="activeTab = item.key">
            <component :is="item.icon" class="size-5 shrink-0" aria-hidden="true" />
            {{ t(item.title) }}
            <span v-if="item.key === 'notifications' && notificationUnreadCount > 0" class="ms-auto rounded-full bg-blue-50 px-2 py-0.5 text-xs text-[#2f5fb6]">
              {{ notificationUnreadCount }}
            </span>
          </button>
        </div>
      </nav>
      <main class="account-work min-w-0 space-y-4" :data-section="activeTab">
      <AccountOrders
  v-if="activeTab === 'orders'"
  :orders="orders"
  :loading="ordersLoading"
  :details-loading="loadingDetails"
  :show-details="showOrderDetails"
  :selected-details="selectedOrderDetails"
  :active-order-id="activeOrderId"
  :pagination="ordersPagination"
  @show-details="fetchOrderDetails"
  @close-details="closeOrderDetails"
  @filter-change="onOrdersFilterChange"
  @page-change="onOrdersPageChange"
  @per-page-change="onOrdersPerPageChange"
/>

        <AccountNotifications
          v-show="activeTab === 'notifications'"
          @changed="fetchNotificationCount"
        />


        <AccountProfile v-show="activeTab === 'profile'" :loading="loading" />


        <AccountAddresses v-show="activeTab === 'addresses'" :loading="loading" />


        <AccountLoyalty
  v-show="activeTab === 'loyalty'"
  :loading="loyaltyLoading"
  :transactions="loyaltyTx"
  :pagination="loyaltyPagination"
  :total-points="totalLoyaltyPoints"
  :total-earned="totalLoyaltyEarned"
  :total-redeemed="totalLoyaltyRedeemed"
  :total-redeemed-amount="totalLoyaltyRedeemedAmount"
  @page-change="onLoyaltyPageChange"
  @per-page-change="onLoyaltyPerPageChange"
/>
        <AccountFavorites v-show="activeTab === 'favorites'" />


        <AccountTickets v-show="activeTab === 'tickets'" :tickets="tickets" :loading="ticketsLoading"
          :creating="creatingTicket" :active-ticket="activeTicket" :messages="ticketMessages"
          :messages-loading="ticketMsgsLoading" @close-ticket="closeTicket" @reply="replyTicket"
          @refresh="refreshTickets" />



      </main>
    </div>
    <nav :aria-label="t('footer.orderSupport')" class="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200 pt-4 text-sm">
      <span class="font-semibold text-slate-900">{{ t('footer.orderSupport') }}</span>
            <NuxtLink :to="localePath('/policies/shipping')" class="text-slate-600 hover:text-[#2f5fb6] py-2">{{ t('nav.shipping') }}</NuxtLink>
            <NuxtLink :to="localePath('/policies/returns')" class="text-slate-600 hover:text-[#2f5fb6] py-2">{{ t('footer.returns') }}</NuxtLink>
            <NuxtLink :to="localePath('/policies/warranty')" class="text-slate-600 hover:text-[#2f5fb6] py-2">{{ t('footer.warranty') }}</NuxtLink>
            <NuxtLink :to="localePath('/policies/privacy')" class="text-slate-600 hover:text-[#2f5fb6] py-2">{{ t('footer.privacy') }}</NuxtLink>
    </nav>
  </div>
</template>

<style scoped>
@media (min-width: 80rem) {
  .account-layout {
    grid-template-columns: clamp(15rem, 18vw, 26rem) minmax(0, 1fr);
    gap: var(--page-gap);
  }
  .account-layout > nav {
    --nav-top: clamp(8.5rem, 9.5vw, 10.5rem);
    top: var(--nav-top);
    max-height: calc(100dvh - var(--nav-top) - 1rem);
  }
  .account-layout > nav button {
    min-height: clamp(3rem, 2.5vw, 4rem);
    padding-inline: clamp(0.875rem, 1vw, 1.75rem);
  }
}

.account-page :deep(:is(input, textarea, select)) {
  min-width: 0;
  max-width: 100%;
}

.account-page :deep(:is(input:not([type='checkbox'], [type='radio']), textarea, select)) {
  min-height: 2.625rem;
}

.account-page :deep(h2) {
  font-size: 1.25rem;
  font-weight: 700;
}

@media (max-width: 47.99rem) {
  .account-page :deep(:is(input, textarea, select)) {
    font-size: 1rem;
  }
}

/* Use the column labels next to their values when the table cannot fit. */
@media (max-width: 55rem), (min-width: 64rem) and (max-width: 72rem) {
  .account-page :deep(.account-records),
  .account-page :deep(.account-records tbody),
  .account-page :deep(.account-records tr),
  .account-page :deep(.account-records td) {
    display: block;
    width: 100%;
  }

  .account-page :deep(.account-records thead) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .account-page :deep(.account-records tr) {
    padding-block: 0.625rem;
  }

  .account-page :deep(.account-records td[data-label]) {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    align-items: center;
    column-gap: 0.75rem;
    padding: 0.35rem 1rem;
    text-align: end;
    white-space: normal;
  }

  .account-page :deep(.account-records td[data-label]::before) {
    content: attr(data-label);
    grid-row: 1 / span 2;
    align-self: start;
    text-align: start;
    color: #475569;
    font-size: 0.8125rem;
    font-weight: 500;
  }

  .account-page :deep(.account-records td[data-label] > *) {
    justify-self: end;
    max-width: 100%;
  }

  .account-page :deep(.account-records button) {
    min-height: 2.5rem;
    margin: 0;
  }
}
</style>
