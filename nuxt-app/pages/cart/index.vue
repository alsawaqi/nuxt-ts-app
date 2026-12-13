<script setup lang="ts">
definePageMeta({ layout: 'layouts' })

// Imports
import { useCartStore } from '~/stores/cart'
import { useShippingQuotes } from '@/composables/useShippingQuotes'
import { buttonLabel, quantityButtonLabel } from '~/utils/accessibility.js'
import {
  cartRestorationIsSafe,
  classifyPendingPayment,
  checkoutStateOwnership,
  pendingCheckoutBelongsToTab,
  pendingCheckoutIdentityFromRaw,
  pendingCheckoutIdentityMatches,
  pendingCheckoutMarkerRelation,
  shouldPersistCheckout,
  shouldReuseCheckoutKey,
} from '~/utils/checkoutState.js'


interface Loactions {
  id: number;
  Location_Name: string;
  Location_Name_Ar: string;
}

interface PendingAmwalCheckoutIdentity {
  orderId: number
  checkoutKey: string
  ownerTabId?: string
}

type PendingRecoveryState = 'idle' | 'restoring' | 'error' | 'external'
type PendingRecoveryOutcome = 'none' | 'restored' | 'error' | 'redirected' | 'external'
type PendingRecoveryStepOutcome = PendingRecoveryOutcome | 'superseded'
type PendingMarkerClearOutcome = 'cleared' | 'missing' | 'replaced'

// Init first (so everything below can safely use them)
const { $r2Url, $axios } = useNuxtApp()
const cart = useCartStore()
const { user, isAuthenticated } = useAuth()
const { phoneCountryCodes, digitsOnly, formatPhone } = usePhoneCountryCodes()
const { t, field, productName, locale, localePath } = useStorefrontLocale()
const amwalCheckoutReconciliation = useAmwalCheckoutReconciliation()
const amwalTabLease = useAmwalCheckoutTabLease()

// Shipping quotes composable
const { options: shippingOptions, loading: quotesLoading, fetchQuotes, clear: clearShippingQuotes } = useShippingQuotes()

const isClient = import.meta.client
const CHECKOUT_IDEMPOTENCY_KEY = 'checkout_idempotency_key'
const CHECKOUT_IDEMPOTENCY_SIGNATURE = 'checkout_idempotency_signature'
const AMWAL_PENDING_ORDER_KEY = 'amwal_pending_order'
const AMWAL_FORCE_FRESH_KEY = 'amwal_force_fresh_checkout_key'
const SHIPPING_QUOTE_TTL_MS = 15 * 60 * 1000
const SHIPPING_QUOTE_DEBOUNCE_MS = 250
const cartMutationInFlight = ref(false)
const quantityMutationError = ref('')
const cartActionBlocked = computed(() => cartMutationInFlight.value || cart.quantitySyncPending)
const pendingAmwalCheckout = ref<PendingAmwalCheckoutIdentity | null>(null)
const pendingRecoveryState = ref<PendingRecoveryState>('idle')
const pendingRecoveryBlocked = computed(() => pendingRecoveryState.value !== 'idle')
const forceFreshCheckoutKey = ref(false)
let pendingRecoveryPromise: Promise<PendingRecoveryOutcome> | null = null
let pendingRecoveryRequested = false
let externalRecoveryTimer: number | null = null
let shippingQuoteTimer: number | null = null

const makeCheckoutIdempotencyKey = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }

  return `checkout-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

const currentAmwalTabId = amwalTabLease.currentTabId

const checkoutSignature = () => JSON.stringify({
  deliveryMethod: cart.deliveryMethod,
  addressId: cart.selectedAddressId ?? null,
  locationId: cart.selectedLocationId ?? null,
  shippingOption: selectedOption.value ? {
    shipper_id: selectedOption.value.shipper_id,
    destination_id: selectedOption.value.destination_id,
    basis: selectedOption.value.basis,
    total_price: Number(selectedOption.value.total_price),
  } : null,
  items: cart.cartItems.map(i => ({
    id: i.id,
    quantity: i.quantity,
    price: cart.effectiveUnitPrice(i),
  })),
})

const ensureCheckoutIdempotencyKey = () => {
  if (!import.meta.client) return ''

  if (sessionStorage.getItem(AMWAL_FORCE_FRESH_KEY) === '1') {
    forceFreshCheckoutKey.value = true
  }

  const signature = checkoutSignature()
  const storedKey = localStorage.getItem(CHECKOUT_IDEMPOTENCY_KEY)
  const storedSignature = localStorage.getItem(CHECKOUT_IDEMPOTENCY_SIGNATURE)
  const pendingIdentity = pendingCheckoutIdentityFromRaw(localStorage.getItem(AMWAL_PENDING_ORDER_KEY))
  const pendingKey = pendingIdentity?.checkoutKey || ''

  if (!forceFreshCheckoutKey.value && shouldReuseCheckoutKey({
    storedKey,
    storedSignature,
    signature,
    pendingKey,
    hasPendingRecord: Boolean(pendingIdentity),
    hasItems: cart.cartItems.length > 0,
  })) {
    return storedKey
  }

  let nextKey = makeCheckoutIdempotencyKey()
  if (pendingKey && nextKey === pendingKey) nextKey = makeCheckoutIdempotencyKey()
  localStorage.setItem(CHECKOUT_IDEMPOTENCY_KEY, nextKey)
  localStorage.setItem(CHECKOUT_IDEMPOTENCY_SIGNATURE, signature)
  forceFreshCheckoutKey.value = false
  sessionStorage.removeItem(AMWAL_FORCE_FRESH_KEY)

  return nextKey
}

const readCheckoutPrefillKey = () => {
  if (!import.meta.client) return ''

  try {
    const raw = localStorage.getItem('checkout_prefill')
    const parsed = raw ? JSON.parse(raw) : null
    return typeof parsed?.idempotencyKey === 'string' ? parsed.idempotencyKey.trim() : ''
  } catch {
    return ''
  }
}

const clearRecoveredCheckoutStateIfOwned = (expected: PendingAmwalCheckoutIdentity): PendingMarkerClearOutcome => {
  if (!import.meta.client) return 'missing'

  const actual = pendingCheckoutIdentityFromRaw(localStorage.getItem(AMWAL_PENDING_ORDER_KEY))
  const initialRelation = pendingCheckoutMarkerRelation(expected, actual)
  if (initialRelation !== 'same') return initialRelation

  const ownership = checkoutStateOwnership({
    ownerKey: expected.checkoutKey,
    storedKey: localStorage.getItem(CHECKOUT_IDEMPOTENCY_KEY),
    prefillKey: readCheckoutPrefillKey(),
  })

  // Re-check the pending identity immediately before deleting it. A stale tab
  // must never detach a newer payment attempt written by another tab.
  const latest = pendingCheckoutIdentityFromRaw(localStorage.getItem(AMWAL_PENDING_ORDER_KEY))
  const latestRelation = pendingCheckoutMarkerRelation(expected, latest)
  if (latestRelation !== 'same') return latestRelation

  localStorage.removeItem(AMWAL_PENDING_ORDER_KEY)
  forceFreshCheckoutKey.value = true
  if (ownership.ownsStoredKey && localStorage.getItem(CHECKOUT_IDEMPOTENCY_KEY) === expected.checkoutKey) {
    localStorage.removeItem(CHECKOUT_IDEMPOTENCY_KEY)
    localStorage.removeItem(CHECKOUT_IDEMPOTENCY_SIGNATURE)
  }
  if (ownership.ownsPrefill && readCheckoutPrefillKey() === expected.checkoutKey) {
    localStorage.removeItem('checkout_prefill')
  }

  if (pendingCheckoutIdentityMatches(expected, pendingAmwalCheckout.value)) {
    pendingAmwalCheckout.value = null
  }

  return 'cleared'
}

const routeCapturedPaymentToOrders = async (pending: PendingAmwalCheckoutIdentity): Promise<PendingRecoveryOutcome> => {
  clearRecoveredCheckoutStateIfOwned(pending)

  try {
    await cart.loadCart()
  } catch {
    // The account page is authoritative for a captured/review payment.
  }

  await navigateTo('/account?tab=orders')
  return 'redirected'
}

const claimPendingCheckoutForCurrentTab = (
  rawPending: string,
  storedPending: PendingAmwalCheckoutIdentity,
): PendingAmwalCheckoutIdentity | 'external' | 'superseded' => {
  const tabId = currentAmwalTabId()
  if (!pendingCheckoutBelongsToTab(storedPending, tabId)
    && amwalTabLease.ownerIsActive(storedPending.ownerTabId)) return 'external'
  if (storedPending.ownerTabId === tabId) return storedPending

  // Claim a legacy marker or an expired tab's marker only if the exact raw
  // record is still current, so takeover cannot overwrite a newer attempt.
  if (localStorage.getItem(AMWAL_PENDING_ORDER_KEY) !== rawPending) return 'superseded'
  try {
    const parsed = JSON.parse(rawPending)
    const claimed = { ...parsed, ownerTabId: tabId }
    if (localStorage.getItem(AMWAL_PENDING_ORDER_KEY) !== rawPending) return 'superseded'
    localStorage.setItem(AMWAL_PENDING_ORDER_KEY, JSON.stringify(claimed))
    return { ...storedPending, ownerTabId: tabId }
  } catch {
    return 'superseded'
  }
}

const markerCleanupOutcome = (pending: PendingAmwalCheckoutIdentity): 'ready' | 'superseded' => {
  const outcome = clearRecoveredCheckoutStateIfOwned(pending)
  if (outcome !== 'replaced') return 'ready'

  pendingAmwalCheckout.value = pendingCheckoutIdentityFromRaw(
    localStorage.getItem(AMWAL_PENDING_ORDER_KEY),
  )
  pendingRecoveryState.value = 'restoring'
  return 'superseded'
}

const clearCreationCheckoutState = (
  journal: { checkoutKey: string; ownerTabId: string; createdAt: number },
  orderId: number,
) => {
  if (!amwalCheckoutReconciliation.isCurrent(journal)) return false
  const recoveredIdentity: PendingAmwalCheckoutIdentity = {
    orderId,
    checkoutKey: journal.checkoutKey,
    ownerTabId: journal.ownerTabId,
  }
  const marker = pendingCheckoutIdentityFromRaw(localStorage.getItem(AMWAL_PENDING_ORDER_KEY))
  if (pendingCheckoutIdentityMatches(recoveredIdentity, marker)) {
    clearRecoveredCheckoutStateIfOwned(recoveredIdentity)
  } else if (!marker) {
    const ownership = checkoutStateOwnership({
      ownerKey: journal.checkoutKey,
      storedKey: localStorage.getItem(CHECKOUT_IDEMPOTENCY_KEY),
      prefillKey: readCheckoutPrefillKey(),
    })
    if (ownership.ownsStoredKey) {
      localStorage.removeItem(CHECKOUT_IDEMPOTENCY_KEY)
      localStorage.removeItem(CHECKOUT_IDEMPOTENCY_SIGNATURE)
    }
    if (ownership.ownsPrefill) localStorage.removeItem('checkout_prefill')
    forceFreshCheckoutKey.value = true
  }
  return amwalCheckoutReconciliation.clear(journal)
}

const finishCreationRecovery = async (
  journal: { checkoutKey: string; ownerTabId: string; createdAt: number },
  orderId: number,
) => {
  if (!clearCreationCheckoutState(journal, orderId)) return 'superseded' as const
  try {
    await cart.loadCart()
  } catch {
    pendingRecoveryState.value = 'error'
    return 'error' as const
  }
  pendingRecoveryState.value = 'idle'
  return 'restored' as const
}

const recoverOneAmwalCreationJournal = async (): Promise<PendingRecoveryStepOutcome> => {
  let journal = amwalCheckoutReconciliation.read()
  if (!journal) return 'none'
  if (journal.ownerTabId !== currentAmwalTabId()) {
    if (amwalTabLease.ownerIsActive(journal.ownerTabId)) {
      pendingRecoveryState.value = 'external'
      return 'external'
    }
    const claimed = amwalCheckoutReconciliation.takeover(journal)
    if (!claimed) return 'superseded'
    journal = claimed
  }

  pendingRecoveryState.value = 'restoring'
  clearShippingQuotes()
  selectedOptionKey.value = null
  const reconciliation = await amwalCheckoutReconciliation.reconcile(journal)
  if (reconciliation.kind === 'absent') {
    if (!amwalCheckoutReconciliation.clear(journal)) return 'superseded'
    pendingRecoveryState.value = 'idle'
    return 'none'
  }
  if (reconciliation.kind === 'ambiguous') {
    pendingRecoveryState.value = 'error'
    return 'error'
  }

  const responseData = reconciliation.data
  const orderId = Number(responseData?.order_id)
  if (!Number.isInteger(orderId) || orderId <= 0) {
    pendingRecoveryState.value = 'error'
    return 'error'
  }

  const reconciledOutcome = classifyPendingPayment(responseData?.payment)
  if (reconciledOutcome === 'paid' || reconciledOutcome === 'review') {
    clearCreationCheckoutState(journal, orderId)
    return await routeCapturedPaymentToOrders({
      orderId,
      checkoutKey: journal.checkoutKey,
      ownerTabId: journal.ownerTabId,
    })
  }

  // Re-check immediately before the destructive request. A stale tab that
  // lost its lease must not cancel an attempt claimed by a newer tab while
  // reconciliation was in flight.
  if (!amwalCheckoutReconciliation.isCurrent(journal)) return 'superseded'

  try {
    const { data } = await $axios.post(
      `/api/payments/amwal/orders/${orderId}/cancel`,
      { restore_cart: true },
      { withCredentials: true },
    )
    const cancellationOutcome = classifyPendingPayment(data?.payment)
    if (cancellationOutcome === 'paid' || cancellationOutcome === 'review') {
      clearCreationCheckoutState(journal, orderId)
      return await routeCapturedPaymentToOrders({
        orderId,
        checkoutKey: journal.checkoutKey,
        ownerTabId: journal.ownerTabId,
      })
    }
    if (!cartRestorationIsSafe(data?.cancellation?.cart_restoration)) {
      pendingRecoveryState.value = 'error'
      return 'error'
    }
    return await finishCreationRecovery(journal, orderId)
  } catch {
    try {
      const { data } = await $axios.get(
        `/api/payments/amwal/orders/${orderId}/status`,
        { withCredentials: true },
      )
      const payment = data?.payment
      const outcome = classifyPendingPayment(payment)
      if (outcome === 'paid' || outcome === 'review') {
        clearCreationCheckoutState(journal, orderId)
        return await routeCapturedPaymentToOrders({
          orderId,
          checkoutKey: journal.checkoutKey,
          ownerTabId: journal.ownerTabId,
        })
      }
      if (outcome === 'terminal' && cartRestorationIsSafe(payment?.cart_restoration)) {
        return await finishCreationRecovery(journal, orderId)
      }
    } catch {
      // Retain the journal so a retry can resolve this ambiguous creation.
    }
    pendingRecoveryState.value = 'error'
    return 'error'
  }
}

const recoverOnePendingAmwalCheckout = async (): Promise<PendingRecoveryStepOutcome> => {
  if (!import.meta.client) return 'none'

  const rawPending = localStorage.getItem(AMWAL_PENDING_ORDER_KEY)
  let storedPending = pendingCheckoutIdentityFromRaw(rawPending)
  if (!storedPending) {
    // A malformed marker cannot identify a server order. Remove only that
    // marker; without an owner key, no checkout state can be safely detached.
    if (rawPending) {
      localStorage.removeItem(AMWAL_PENDING_ORDER_KEY)
      forceFreshCheckoutKey.value = true
    }
    pendingAmwalCheckout.value = null
    pendingRecoveryState.value = 'idle'
    return 'none'
  }

  const ownership = claimPendingCheckoutForCurrentTab(rawPending!, storedPending)
  if (ownership === 'external') {
    pendingAmwalCheckout.value = storedPending
    pendingRecoveryState.value = 'external'
    return 'external'
  }
  if (ownership === 'superseded') return 'superseded'
  storedPending = ownership

  const pending = storedPending
  pendingAmwalCheckout.value = pending
  pendingRecoveryState.value = 'restoring'
  clearShippingQuotes()
  selectedOptionKey.value = null

  let cancellation: any
  try {
    const { data } = await $axios.post(
      `/api/payments/amwal/orders/${pending.orderId}/cancel`,
      { restore_cart: true },
      { withCredentials: true },
    )
    cancellation = data
  } catch (error: any) {
    if (Number(error?.response?.status) === 404) {
      // The marker belongs to an order that is unavailable to this customer
      // (already removed, another account, or malformed stale state). It must
      // not keep the current cart locked.
      if (markerCleanupOutcome(pending) === 'superseded') return 'superseded'
      try {
        await cart.loadCart()
        pendingRecoveryState.value = 'idle'
        return 'restored'
      } catch {
        pendingRecoveryState.value = 'error'
        return 'error'
      }
    }

    // A capture notification may win the cancellation lock. Status is the
    // authoritative way to distinguish that race from a retryable failure.
    try {
      const { data } = await $axios.get(
        `/api/payments/amwal/orders/${pending.orderId}/status`,
        { withCredentials: true },
      )
      const payment = data?.payment
      const outcome = classifyPendingPayment(payment)
      if (outcome === 'paid' || outcome === 'review') {
        return await routeCapturedPaymentToOrders(pending)
      }
      if (outcome === 'terminal' && cartRestorationIsSafe(payment?.cart_restoration)) {
        if (markerCleanupOutcome(pending) === 'superseded') return 'superseded'
        await cart.loadCart()
        pendingRecoveryState.value = 'idle'
        return 'restored'
      }
    } catch {
      // Preserve the matching recovery marker so a retry cannot create a
      // second payment while the first attempt remains unresolved.
    }

    pendingRecoveryState.value = 'error'
    try {
      await cart.loadCart()
    } catch {
      // The retry action will reload the server cart again.
    }
    return 'error'
  }

  const paymentOutcome = classifyPendingPayment(cancellation?.payment)
  if (paymentOutcome === 'paid' || paymentOutcome === 'review') {
    return await routeCapturedPaymentToOrders(pending)
  }

  if (!cartRestorationIsSafe(cancellation?.cancellation?.cart_restoration)) {
    pendingRecoveryState.value = 'error'
    try {
      await cart.loadCart()
    } catch {
      // Keep the recovery marker and let the customer retry safely.
    }
    return 'error'
  }

  if (markerCleanupOutcome(pending) === 'superseded') return 'superseded'

  try {
    await cart.loadCart()
  } catch {
    pendingRecoveryState.value = 'error'
    return 'error'
  }

  pendingRecoveryState.value = 'idle'
  return 'restored'
}

const recoverPendingAmwalCheckout = async (): Promise<PendingRecoveryOutcome> => {
  pendingRecoveryRequested = true
  if (pendingRecoveryPromise) return pendingRecoveryPromise

  const run = async (): Promise<PendingRecoveryOutcome> => {
    let outcome: PendingRecoveryStepOutcome = 'none'
    do {
      pendingRecoveryRequested = false
      const creationOutcome = await recoverOneAmwalCreationJournal()
      if (['error', 'external', 'redirected'].includes(creationOutcome)) return creationOutcome as PendingRecoveryOutcome

      const pendingOutcome = await recoverOnePendingAmwalCheckout()
      outcome = pendingOutcome === 'none' && creationOutcome === 'restored'
        ? 'restored'
        : pendingOutcome
    } while (outcome === 'superseded' || pendingRecoveryRequested)
    return outcome
  }

  pendingRecoveryPromise = run().finally(() => {
    pendingRecoveryPromise = null
    if (pendingRecoveryRequested) void recoverPendingAmwalCheckout()
  })
  return pendingRecoveryPromise
}

const ensurePendingRecoveryBeforeCartAction = async () => {
  const marker = pendingCheckoutIdentityFromRaw(localStorage.getItem(AMWAL_PENDING_ORDER_KEY))
  const creationJournal = amwalCheckoutReconciliation.read()
  if (!marker && !creationJournal) {
    if (pendingRecoveryState.value === 'external') pendingRecoveryState.value = 'idle'
    return pendingRecoveryState.value === 'idle'
  }

  pendingAmwalCheckout.value = marker
  const outcome = await recoverPendingAmwalCheckout()
  return (outcome === 'restored' || outcome === 'none')
    && pendingRecoveryState.value === 'idle'
    && !pendingCheckoutIdentityFromRaw(localStorage.getItem(AMWAL_PENDING_ORDER_KEY))
    && !amwalCheckoutReconciliation.read()
}

const handlePendingAmwalStorage = (event: StorageEvent) => {
  if (![AMWAL_PENDING_ORDER_KEY, amwalCheckoutReconciliation.journalKey].includes(String(event.key))) return
  void (async () => {
    const outcome = await recoverPendingAmwalCheckout()
    if (outcome === 'none') {
      try {
        await cart.loadCart()
      } catch {
        pendingRecoveryState.value = 'error'
      }
    }
  })()
}

const retryPendingRecovery = async () => {
  if (pendingRecoveryState.value === 'restoring') return
  const outcome = await recoverPendingAmwalCheckout()
  if (outcome !== 'none') return

  pendingRecoveryState.value = 'restoring'
  try {
    await cart.loadCart()
    pendingRecoveryState.value = 'idle'
  } catch {
    pendingRecoveryState.value = 'error'
  }
}

watch(pendingRecoveryState, state => {
  if (!import.meta.client) return
  if (externalRecoveryTimer !== null) window.clearTimeout(externalRecoveryTimer)
  externalRecoveryTimer = null
  if (state !== 'external') return
  externalRecoveryTimer = window.setTimeout(() => {
    externalRecoveryTimer = null
    void recoverPendingAmwalCheckout()
  }, 5_000)
})


const locations = ref<Loactions[]>([])

const fetchLocations = async () => {
  try {
    const res = await $axios.get('/api/locations')
    locations.value = res.data
  } catch (e) {
    console.error('Failed to fetch locations', e)
  }
}

const totalsForQuotes = computed(() => {
  const weight = cart.cartItems.reduce((s, i) => s + ((i.weight || 0) * i.quantity), 0)
  const volume = cart.cartItems.reduce((s, i) => {
    const cbm = (i.length || 0) * (i.width || 0) * (i.height || 0)
    return s + (cbm * i.quantity)
  }, 0)
  return { weight_kg: +weight.toFixed(3), volume_cbm: +volume.toFixed(4) }
})







const optionKey = (o: any) => `${o.shipper_id}|${o.destination_id}|${o.basis}`
const selectedOptionKey = ref<string | null>(null)

const selectedOption = computed(() =>
  shippingOptions.value.find(o => optionKey(o) === selectedOptionKey.value) || null
)




// after fetchQuotes, auto-pick cheapest only if nothing selected or selection disappeared
const pickCheapestIfNeeded = () => {
  if (!shippingOptions.value.length) {
    selectedOptionKey.value = null
    return
  }
  const stillExists = selectedOptionKey.value &&
    shippingOptions.value.some(o => optionKey(o) === selectedOptionKey.value)

  if (!stillExists) {
    const cheapest = [...shippingOptions.value].sort(
      (a, b) => Number(a.total_price) - Number(b.total_price)
    )[0]
    selectedOptionKey.value = optionKey(cheapest)
  }
}





const itemsForQuote = computed(() =>
  cart.cartItems.map(i => ({
    product_id: Number(i.id),
    qty: Number(i.quantity),
  }))
)

const requestQuotes = async () => {
  if (
    pendingRecoveryBlocked.value
    || (import.meta.client && pendingCheckoutIdentityFromRaw(localStorage.getItem(AMWAL_PENDING_ORDER_KEY)))
    || (import.meta.client && amwalCheckoutReconciliation.read())
  ) {
    clearShippingQuotes()
    selectedOptionKey.value = null
    return
  }

  if (cart.deliveryMethod !== 'ship') {
    clearShippingQuotes()
    selectedOptionKey.value = null
    return
  }

  if (!isAuthenticated.value || !cart.selectedAddressId) {
    clearShippingQuotes()
    selectedOptionKey.value = null
    return
  }

  const items = itemsForQuote.value
  if (!items.length) {
    clearShippingQuotes()
    selectedOptionKey.value = null
    return
  }

  selectedOptionKey.value = null
  const result = await fetchQuotes({
    address_id: Number(cart.selectedAddressId),
    items,
    include_heavy: false,
  })

  if (result === null) return

  // ✅ keep user's selection if still exists, else pick cheapest
  pickCheapestIfNeeded()
}








const quoteKey = computed(() => {
  const itemsKey = cart.cartItems.map(i => `${i.id}:${i.vendorOfferId ?? 'own'}:${i.quantity}`).join('|')
  return `${cart.deliveryMethod}|${cart.selectedAddressId ?? ''}|${itemsKey}`
})

const scheduleQuoteRequest = () => {
  if (!import.meta.client) return
  if (shippingQuoteTimer !== null) window.clearTimeout(shippingQuoteTimer)

  shippingQuoteTimer = window.setTimeout(() => {
    shippingQuoteTimer = null

    // A quote must use the quantity confirmed by the cart API. Keep waiting
    // while rapid optimistic clicks are being coalesced and persisted.
    if (cart.quantitySyncPending) {
      scheduleQuoteRequest()
      return
    }

    void requestQuotes()
  }, SHIPPING_QUOTE_DEBOUNCE_MS)
}

watch(quoteKey, scheduleQuoteRequest, { immediate: true })

// Addresses
const addresses = ref<any[]>([])
const addressDialog = ref<HTMLDialogElement | null>(null)
const addressBody = ref<HTMLElement | null>(null)
const addressListLoading = ref(true)
const addressListError = ref(false)
const {
  form, countries, regions, districts, cities, titles,
  loadingOptions, lookupFailed, loadAddressOptions, loadChildren, retryLookup,
  addressError, submitting, saveAddress,
} = useShippingAddress($axios)

const isDefaultAddress = (address: any) => Boolean(address?.is_default || address?.Is_Default)

let preferredAddressId: number | null = null
const fetchAddresses = async () => {
  if (!isAuthenticated.value) return

  try {
    addressListLoading.value = true
    addressListError.value = false
    const res = await $axios.get('/api/contacts')
    if (!Array.isArray(res.data)) throw new Error('Invalid address list')
    addresses.value = res.data
    const stored = import.meta.client ? localStorage.getItem('selected_address_id') : null
    const defaultAddress = addresses.value.find(isDefaultAddress)
    const storedAddress = stored
      ? addresses.value.find(address => Number(address.id) === Number(stored))
      : null
    const preferredAddress = addresses.value.find(address => Number(address.id) === preferredAddressId)
    const candidate = preferredAddress?.id ?? defaultAddress?.id ?? storedAddress?.id ?? addresses.value[0]?.id
    cart.selectedAddressId = candidate ? Number(candidate) : null
    preferredAddressId = null
  } catch {
    // Invalidate the current quote, but remember the choice for a successful retry.
    preferredAddressId ??= cart.selectedAddressId
    addressListError.value = true
    cart.selectedAddressId = null
  } finally {
    addressListLoading.value = false
  }
}

// Totals (+5% VAT)
const originalSubtotal = computed(() => + cart.totalOriginalPrice().toFixed(3))
const productDiscount = computed(() => + cart.totalDiscount().toFixed(3))
const subtotal = computed(() => + cart.totalPrice().toFixed(3))
const shippingCost = computed(() =>
  cart.deliveryMethod === 'ship' && selectedOption.value
    ? Number(selectedOption.value.total_price)
    : 0
)
const vat = computed(() => +(((subtotal.value + shippingCost.value) * cart.vat)).toFixed(3))


const grandTotal = computed(() =>
  +(subtotal.value + shippingCost.value + vat.value).toFixed(3)
)

// Qty handlers, address helpers (unchanged)
const runCartMutation = async (action: () => Promise<void>) => {
  if (cartActionBlocked.value) return
  if (!(await ensurePendingRecoveryBeforeCartAction())) return
  cartMutationInFlight.value = true
  quantityMutationError.value = ''
  clearShippingQuotes()
  selectedOptionKey.value = null
  try {
    await action()
  } finally {
    cartMutationInFlight.value = false
  }
}

const runQuantityMutation = async (action: () => Promise<void>) => {
  if (cartMutationInFlight.value || pendingRecoveryBlocked.value) return
  if (!(await ensurePendingRecoveryBeforeCartAction())) return

  quantityMutationError.value = ''
  clearShippingQuotes()
  selectedOptionKey.value = null

  // The store updates the displayed quantity synchronously, then serializes
  // and coalesces the authenticated API writes in the background.
  void action().catch((error: any) => {
    quantityMutationError.value =
      error?.response?.data?.message || t('cart.quantityUpdateError')
  })
}

const onQtyInputChange = async (e: Event, id: number, vendorOfferId: number | null = null) => {
  const v = (e.target as HTMLInputElement).valueAsNumber
  if (v > 0) await runQuantityMutation(() => cart.updateQuantity(id, v, vendorOfferId))
}

const incrementQty = async (id: number, vendorOfferId: number | null = null) => await runQuantityMutation(() => cart.incrementQty(id, vendorOfferId))
const decrementQty = async (id: number, vendorOfferId: number | null = null) => await runQuantityMutation(() => cart.decrementQty(id, vendorOfferId))

// Localized title for an address row (fallback to legacy Designation text for old rows)
const contactTitle = (a: any) => {
  const match = a?.Title_Id ? titles.value.find(ti => Number(ti.id) === Number(a.Title_Id)) : null
  if (match) return field(match, 'Title_Name')
  return a?.title_name || a?.Designation || ''
}
 


const openAddress = () => {
  addressError.value = ''
  addressDialog.value?.showModal()
  if (addressBody.value) addressBody.value.scrollTop = 0
}

const closeModal = () => {
  if (!submitting.value) addressDialog.value?.close()
}

const cleanTelephone = () => {
  form.Telephone = digitsOnly(form.Telephone)
}

const submitAddress = async () => {
  const created = await saveAddress()
  if (!created) return
  preferredAddressId = created.id
  closeModal()
  await fetchAddresses()
}

const onClearCart = async () => {
  await runCartMutation(() => cart.clearCart())
}

const onRemoveItem = async (id: number, vendorOfferId: number | null = null) => {
  await runCartMutation(() => cart.removeFromCart(id, vendorOfferId))
}


watch(() => cart.selectedAddressId, (id) => {
  if (!isClient || addressListLoading.value || addressListError.value) return
  if (id) localStorage.setItem('selected_address_id', String(id))
  else localStorage.removeItem('selected_address_id')
}, { immediate: true })



watch(() => cart.selectedLocationId, (id) => {
  if (!isClient) return
  if (id) localStorage.setItem('selected_location_id', String(id))
  else localStorage.removeItem('selected_location_id')
}, { immediate: true })

// --- PERSIST CHECKOUT SELECTION & TOTALS ---
const persistCheckout = () => {
  if (
    !import.meta.client
    || pendingRecoveryBlocked.value
    || pendingCheckoutIdentityFromRaw(localStorage.getItem(AMWAL_PENDING_ORDER_KEY))
    || amwalCheckoutReconciliation.read()
    || !shouldPersistCheckout(cart.cartItems)
  ) return false

  const isShip = cart.deliveryMethod === 'ship'
  const isPickup = cart.deliveryMethod === 'pickup'
  const quotedAt = new Date()
  const expiresAt = new Date(quotedAt.getTime() + SHIPPING_QUOTE_TTL_MS)

  const payload = {
    idempotencyKey: ensureCheckoutIdempotencyKey(),
    deliveryMethod: cart.deliveryMethod,  // ship | pickup

    // ✅ Only one of these should be set based on deliveryMethod
    addressId: isShip ? (cart.selectedAddressId ?? null) : null,
    locationId: isPickup ? (cart.selectedLocationId ?? null) : null,

    // ✅ Only store shipping option if ship
    shippingOption: isShip && selectedOption.value ? {
      shipper_id: selectedOption.value.shipper_id,
      destination_id: selectedOption.value.destination_id,
      basis: selectedOption.value.basis,
      currency: selectedOption.value.currency ?? 'OMR',
      total_price: Number(selectedOption.value.total_price),
      breakdown: selectedOption.value.breakdown ?? null,
      shipper_name: selectedOption.value.shipper_name ?? null, // helpful for summary
      quoted_at: quotedAt.toISOString(),
      expires_at: expiresAt.toISOString(),
    } : null,

    totals: {
      currency: 'OMR',
      original_subtotal: +originalSubtotal.value.toFixed(3),
      product_discount: +productDiscount.value.toFixed(3),
      subtotal: +subtotal.value.toFixed(3),
      shipping: +shippingCost.value.toFixed(3),
      vat: +vat.value.toFixed(3),
      grand: +grandTotal.value.toFixed(3),
    },

    items: cart.cartItems.map(i => ({
      id: i.id,
      vendor_offer_id: i.vendorOfferId ?? null,
      slug: i.slug,
      qty: i.quantity,
      // Effective unit price: bulk-tier price when a tier matches the quantity (tier wins,
      // no discount stacking), otherwise the normal (possibly discounted) price.
      price: cart.effectiveUnitPrice(i),
      original_price: i.originalPrice ?? i.price,
      discount_amount: cart.hasBulkPricing(i) ? 0 : (i.discountAmount ?? 0),
      active_discount: cart.hasBulkPricing(i) ? null : (i.activeDiscount ?? null),
      has_bulk_price: cart.hasBulkPricing(i),
      bulk_tier: cart.bulkTierFor(i),
    })),

    savedAt: new Date().toISOString(),
  }

  localStorage.setItem('checkout_prefill', JSON.stringify(payload))
  return true
}




const selectedPickupLocation = computed(() =>
  locations.value.find(l => l.id === cart.selectedLocationId) || null
)






const router = useRouter()
const goCheckout = async () => {
  if (cartActionBlocked.value || quotesLoading.value) return
  if (!(await ensurePendingRecoveryBeforeCartAction())) return
  if (!persistCheckout()) return
  router.push('/cart/checkout')
}

onMounted(async () => {
  amwalTabLease.start()
  window.addEventListener('storage', handlePendingAmwalStorage)

  pendingAmwalCheckout.value = pendingCheckoutIdentityFromRaw(
    localStorage.getItem(AMWAL_PENDING_ORDER_KEY),
  )

  const recoveryOutcome = await recoverPendingAmwalCheckout()
  if (recoveryOutcome === 'redirected') return
  if (recoveryOutcome !== 'restored') await cart.loadCart()

  await cart.getVat()


  await fetchLocations();



  const storedLoc = import.meta.client ? localStorage.getItem('selected_location_id') : null
const locCandidate = storedLoc ? Number(storedLoc) : locations.value[0]?.id
if (locCandidate) cart.selectedLocationId = locCandidate


  watch(
    [
      () => cart.deliveryMethod,
      () => cart.selectedAddressId,
      selectedOption,
      subtotal,
      shippingCost,
      vat,
      grandTotal,
      () => cart.cartItems,
      () => pendingRecoveryState.value,
    ],
    persistCheckout,
    { deep: true, immediate: true }
  )

  if (isAuthenticated.value === true) {
    await Promise.all([fetchAddresses(), loadAddressOptions()])
  }
})

onBeforeUnmount(() => {
  if (externalRecoveryTimer !== null) window.clearTimeout(externalRecoveryTimer)
  externalRecoveryTimer = null
  if (shippingQuoteTimer !== null) window.clearTimeout(shippingQuoteTimer)
  shippingQuoteTimer = null
  amwalTabLease.stop()
  window.removeEventListener('storage', handlePendingAmwalStorage)
})
</script>


<template>
  <main class="store-frame store-page text-slate-900">
    <div class="basket-layout lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(340px,32%)] lg:items-start lg:gap-6">

      <div class="min-w-0">
        <header class="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 sm:mb-5">
          <div>
            <h1 class="text-2xl font-bold tracking-tight sm:text-3xl">{{ t('cart.yourCart') }}</h1>
            <p class="mt-1 text-sm text-slate-600">{{ t('cart.itemsCount', { count: cart.cartItems.length }) }}</p>
          </div>
          <NuxtLink :to="localePath('/')" class="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#2f5fb6] hover:underline">
            <span class="rtl:rotate-180" aria-hidden="true">←</span>{{ t('cart.continueShopping') }}
          </NuxtLink>
        </header>

        <!-- Items Card -->
        <div class="rounded-xl border border-slate-200 bg-white shadow-sm">
          <!-- Top bar -->
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 sm:px-5 sm:py-3">
            <h2 class="text-base font-semibold">{{ t('cart.itemsInCart') }}</h2>
            <button
              type="button"
              @click="onClearCart"
              :disabled="cartActionBlocked || pendingRecoveryBlocked"
              :aria-label="buttonLabel(t('cart.clearLabel'), t(cart.cartItems.length === 1 ? 'common.item' : 'common.items', { count: cart.cartItems.length }))"
              class="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
              <svg aria-hidden="true" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
              {{ t('cart.clear') }}
            </button>
          </div>



          <!-- Line items -->
          <div
            v-if="pendingRecoveryState === 'restoring'"
            role="status"
            aria-live="polite"
            class="m-3 rounded-lg border border-slate-200 bg-slate-50 px-5 py-6 text-slate-700 sm:m-5"
          >
            <div class="flex items-center gap-3">
              <svg aria-hidden="true" class="h-5 w-5 shrink-0 animate-spin text-[#2f5fb6]" viewBox="0 0 24 24" fill="none">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
              <p class="text-sm font-medium">{{ t('cart.paymentRecoveryRestoring') }}</p>
            </div>
          </div>
          <div
            v-else-if="['error', 'external'].includes(pendingRecoveryState)"
            role="alert"
            class="m-3 rounded-lg border border-red-200 bg-red-50 px-5 py-6 text-red-800 sm:m-5"
          >
            <p class="text-sm leading-6">{{ t(pendingRecoveryState === 'external' ? 'cart.paymentRecoveryExternal' : 'cart.paymentRecoveryError') }}</p>
            <button
              type="button"
              class="mt-3 inline-flex items-center rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
              :disabled="pendingRecoveryState === 'restoring'"
              @click="retryPendingRecovery"
            >
              {{ t('cart.paymentRecoveryRetry') }}
            </button>
          </div>
          <div v-else-if="!cart.cartItems.length" role="status" class="px-5 py-10 text-center text-gray-600">
            <svg class="mx-auto mb-3 size-10 text-[#2f5fb6]" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">
              <path d="M3 4h2l2.5 12h11L21 7H6M10 20h.01M17 20h.01" />
            </svg>
            {{ t('cart.empty') }}
          </div>
          <template v-else>
          <div
            v-if="quantityMutationError"
            role="alert"
            class="m-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:m-5"
          >
            {{ quantityMutationError }}
          </div>
          <p class="sr-only" role="status" aria-live="polite">
            {{ cart.quantitySyncPending ? t('cart.updatingCart') : '' }}
          </p>
          <div v-for="item in cart.cartItems" :key="`${item.id}:${item.vendorOfferId ?? 'own'}`"
            class="border-b border-slate-200 px-3 py-4 last:border-b-0 sm:px-5 sm:py-5">
            <div class="grid grid-cols-[64px_1fr_auto] sm:grid-cols-[84px_1fr_auto] items-start gap-x-3 gap-y-2 sm:gap-x-5">
              <!-- image -->
              <NuxtLink :to="{ path: localePath(`/product/${item.slug}`), query: item.vendorOfferId ? { vendor_offer_id: item.vendorOfferId } : {} }" class="block rounded-lg border border-slate-200 bg-slate-50 p-1 focus-visible:ring-2 focus-visible:ring-[#2f5fb6]" :aria-label="t('listing.viewProduct', { name: productName(item) })">
                <img :src="`${$r2Url}/${item.image}`" :alt="productName(item)" class="aspect-square w-full rounded object-contain" />
              </NuxtLink>

              <!-- info -->
              <div class="col-span-2 min-w-0 sm:col-span-1">
                <h3 class="text-base font-semibold leading-snug text-slate-900">{{ productName(item) }}</h3>
                <p class="mt-1 text-xs text-slate-600"><bdi>#{{ item.id }}</bdi> · <bdi>{{ item.sellerName || 'ISC' }}</bdi></p>
                <p v-if="item.isUnavailable" class="text-red-700 text-xs">{{ locale === 'ar' ? 'عرض هذا البائع غير متاح، يرجى إزالته.' : 'This seller offer is unavailable. Please remove it.' }}</p>
                <button
                  type="button"
                  @click.prevent="onRemoveItem(item.id, item.vendorOfferId)"
                  :disabled="cartActionBlocked"
                  :aria-label="t('cart.removeItem', { name: productName(item) })"
                  class="min-h-10 text-sm font-medium text-[#2f5fb6] hover:underline disabled:opacity-60">
                  {{ t('cart.remove') }}
                </button>
              </div>

              <!-- qty + price -->
              <div class="col-span-full flex flex-wrap items-center justify-between gap-2 sm:col-span-1 sm:block sm:max-w-56 sm:text-end">
                <label class="sr-only" :for="`cart-qty-${item.id}-${item.vendorOfferId ?? 'own'}`">{{ t('cart.qty') }}</label>
                <div
                  class="inline-flex items-center rounded-lg border border-slate-300 bg-white"
                  role="group"
                  :aria-busy="cart.isQuantitySyncing(item.id, item.vendorOfferId)"
                  :aria-label="t('cart.quantityFor', { name: productName(item) })"
                >
	                  <button
	                    type="button"
	                    @click="decrementQty(item.id, item.vendorOfferId)"
	                    :disabled="cartMutationInFlight || pendingRecoveryBlocked || Number(item.quantity || 1) <= 1"
	                    class="grid size-11 place-items-center rounded-lg text-lg font-medium text-[#2f5fb6] hover:bg-blue-50 disabled:text-slate-400"
	                    :aria-label="quantityButtonLabel('decrease', productName(item), Number(item.quantity || 1) - 1, locale)">−</button>
                  <input :id="`cart-qty-${item.id}-${item.vendorOfferId ?? 'own'}`" type="number" min="1" v-model.number="item.quantity"
                    @change="onQtyInputChange($event, item.id, item.vendorOfferId)" class="w-14 min-w-0 border-x border-slate-200 text-center text-base font-semibold tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                     :max="item.Product_Stock"
                    readonly :aria-describedby="`cart-qty-${item.id}-${item.vendorOfferId ?? 'own'}-hint`" />
	                  <button
	                    type="button"
	                    @click="incrementQty(item.id, item.vendorOfferId)"
	                    :disabled="cartMutationInFlight || pendingRecoveryBlocked || Number(item.quantity || 0) >= Number(item.Product_Stock || 0)"
	                    class="grid size-11 place-items-center rounded-lg text-lg font-medium text-[#2f5fb6] hover:bg-blue-50 disabled:text-slate-400"
	                    :aria-label="quantityButtonLabel('increase', productName(item), Number(item.quantity || 1) + 1, locale)">+</button>
                </div>
                <p :id="`cart-qty-${item.id}-${item.vendorOfferId ?? 'own'}-hint`" class="sr-only">{{ t('cart.quantityHint') }}</p>
                <div class="min-w-0 text-end tabular-nums sm:mt-2">
                  <p class="text-sm font-semibold text-slate-900">
                    {{ t('common.omr') }} {{ cart.effectiveUnitPrice(item).toFixed(3) }}
                    <span class="text-xs text-slate-600 font-normal">/ {{ t('product.each') }}</span>
                  </p>
                  <!-- Bulk tier wins: show badge + struck base price, no product-discount lines -->
                  <template v-if="cart.hasBulkPricing(item)">
                    <span class="mt-1 inline-flex items-center rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 ring-1 ring-cyan-200">
                      {{ t('cart.bulkPrice') }}
                    </span>
                    <p v-if="cart.effectiveUnitPrice(item) < Number(item.originalPrice || item.price || 0)" class="text-[11px] text-slate-500 line-through">
                      {{ t('common.omr') }} {{ Number(item.originalPrice || item.price || 0).toFixed(3) }}
                    </p>
                  </template>
                  <template v-else>
                    <p v-if="item.hasDiscount" class="text-[11px] text-slate-500 line-through">
                      {{ t('common.omr') }} {{ Number(item.originalPrice || item.price || 0).toFixed(3) }}
                    </p>
                    <p v-if="item.hasDiscount" class="text-[11px] text-emerald-700">
                      {{ t('listing.saveAmount', { amount: Number(item.discountAmount || 0).toFixed(3) }) }} / {{ t('product.each') }}
                    </p>
                  </template>
                </div>
              </div>
            </div>
          </div>
          </template>
        </div>
      </div>

      <aside class="contents lg:block lg:min-w-0 lg:rounded-xl lg:shadow-sm">
        <div class="basket-delivery mt-5 space-y-5 rounded-t-xl border border-b-0 border-slate-200 bg-white p-4 sm:p-5 lg:mt-0">
          <!-- Delivery -->
          <details open>
            <summary class="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 rounded-lg">
              <h3 class="text-base font-semibold text-slate-900">{{ t('cart.delivery') }}</h3>
            </summary>
            <div class="mt-2 space-y-2">
              <label class="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm font-medium"
                :class="cart.deliveryMethod === 'ship' ? 'border-[#2f5fb6] bg-blue-50 text-[#234a92]' : 'border-gray-200'">
                <input type="radio" value="ship" v-model="cart.deliveryMethod" class="size-4 shrink-0 accent-[#2f5fb6]" />
                {{ t('cart.shipToAddress') }}
              </label>
              <label class="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm font-medium"
                :class="cart.deliveryMethod === 'pickup' ? 'border-[#2f5fb6] bg-blue-50 text-[#234a92]' : 'border-gray-200'">
                <input type="radio" value="pickup" v-model="cart.deliveryMethod" class="size-4 shrink-0 accent-[#2f5fb6]" />
                {{ t('cart.localPickup') }}
              </label>
            </div>
          </details>

          <details v-if="cart.deliveryMethod === 'pickup'" open>
            <summary class="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 rounded-lg">
              <h3 class="text-base font-semibold text-slate-900">{{ t('cart.locations') }}</h3>
            </summary>
            <div class="mt-2">
              <div v-if="!isAuthenticated" class="text-sm text-gray-600">
                {{ t('cart.loginToSelectLocation') }}
              </div>

              <template v-else>
                <div v-if="locations.length" class="space-y-2">
                  <select v-model="cart.selectedLocationId"
                    :aria-label="t('cart.selectPickupLocation')"
                    class="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm">
                    <option v-for="location in locations" :key="location.id" :value="location.id">
                      {{ field(location, 'Location_Name') }}
                    </option>
                  </select>

                </div>
                <div v-else class="text-sm text-gray-600">
                  {{ t('cart.noPickupLocations') }}
                </div>
              </template>
            </div>
          </details>




          <!-- Address -->
          <details v-if="cart.deliveryMethod === 'ship'" open>
            <summary class="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 rounded-lg">
              <h3 class="text-base font-semibold text-slate-900">{{ t('cart.shippingAddress') }}</h3>
            </summary>
            <div class="mt-2">
              <div v-if="!isAuthenticated" class="text-sm text-gray-600">
                {{ t('cart.loginToSelectAddress') }}
              </div>

              <p v-else-if="addressListLoading" role="status" class="text-sm text-slate-600">
                {{ t('common.loading') }}
              </p>
              <div v-else-if="addressListError" role="alert" class="text-sm text-red-800">
                {{ t('addresses.listError') }}
                <button type="button" @click="fetchAddresses" class="font-semibold underline">{{ t('common.retry') }}</button>
              </div>
              <template v-else>
                <div v-if="addresses.length" class="space-y-2">
                  <select v-model="cart.selectedAddressId"
                    :aria-label="t('cart.selectShippingAddress')"
                    class="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm">
                    <option v-for="a in addresses" :key="a.id" :value="a.id">
                      {{ isDefaultAddress(a) ? `${t('cart.defaultAddress')} - ` : '' }}{{ [contactTitle(a), a.Contact_Person_Name].filter(Boolean).join(' ') }} — {{ formatPhone(a.Telephone_Country_Code, a.Telephone) }} — {{ field(a.country, 'Country_Name') }}, {{ field(a.city, 'City_Name') }}
                    </option>
                  </select>
                  <button type="button" @click="openAddress" class="min-h-11 text-sm font-semibold text-[#2F5FB6] hover:underline">
                    {{ t('cart.addNewAddress') }}
                  </button>
                </div>
                <div v-else class="text-sm text-gray-600">
                  {{ t('cart.noAddresses') }}
                  <button type="button" @click="openAddress" class="min-h-11 font-semibold text-[#2F5FB6] hover:underline">
                    {{ t('cart.addOne') }}
                  </button>
                </div>
              </template>
            </div>
          </details>

          <!-- Shipping options -->
          <details v-if="cart.deliveryMethod === 'ship' && cart.selectedAddressId" open>
            <summary class="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 rounded-lg">
              <h3 class="text-base font-semibold text-slate-900">{{ t('cart.deliveryOptions') }}</h3>
	              <span v-if="quotesLoading" role="status" class="text-[11px] text-gray-500">{{ t('cart.calculating') }}</span>
            </summary>
            <div class="mt-2" role="radiogroup" :aria-label="t('cart.shippingOptionsGroup')">
	              <div v-if="!quotesLoading && shippingOptions.length === 0" role="status" class="text-xs text-gray-500">
                {{ t('cart.noDeliveryOptions') }}
              </div>

          
              <div v-for="opt in shippingOptions" :key="optionKey(opt)"
                class="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                :class="selectedOptionKey === optionKey(opt) ? 'border-[#2f5fb6] bg-blue-50' : 'border-slate-200'">
                <label class="flex min-h-11 min-w-0 cursor-pointer items-center gap-2">
	                  <input type="radio" name="shipOpt" :value="optionKey(opt)" v-model="selectedOptionKey"
	                    class="size-4 shrink-0 accent-[#2f5fb6] focus-visible:ring-2 focus-visible:ring-cyan-500" />
                    <img :src="`${$r2Url}/${opt.shipper_image}`" :alt="opt.shipper_name" class="size-8 shrink-0 object-contain" />
                  <div class="font-medium">{{ opt.shipper_name }}</div>
                </label>

                <div class="ms-auto font-semibold tabular-nums text-[#2f5fb6]">
                  {{ opt.currency }} {{ opt.total_price }}
                </div>
              </div>

            </div>
          </details>

        </div>
        <div class="basket-summary rounded-none border-x border-slate-200 bg-white px-4 pb-4 sm:px-5 sm:pb-5">
          <div class="border-t border-slate-200 pt-4">
            <h3 class="mb-3 text-base font-semibold">{{ t('cart.summary') }}</h3>
            <div class="space-y-2 text-sm tabular-nums text-slate-700 [&>div]:gap-3 [&>div>span:last-child]:text-end">
              <div v-if="productDiscount > 0" class="flex justify-between text-gray-500">
                <span>{{ t('cart.itemsBeforeDiscount') }}</span><span>{{ t('common.omr') }} {{ originalSubtotal.toFixed(3) }}</span>
              </div>
              <div v-if="productDiscount > 0" class="flex justify-between text-emerald-700">
                <span>{{ t('cart.productDiscount') }}</span><span>- {{ t('common.omr') }} {{ productDiscount.toFixed(3) }}</span>
              </div>
              <div class="flex justify-between"><span>{{ t('product.subTotal') }}</span><span>{{ t('common.omr') }} {{ subtotal.toFixed(3) }}</span></div>
              <div class="flex justify-between"><span>{{ t('nav.shipping') }}</span><span>{{ t('common.omr') }} {{ shippingCost.toFixed(3) }}</span>
              </div>
              <div class="flex justify-between"><span>VAT ({{ (cart.vat * 100).toFixed(1) }}%)</span><span>{{ t('common.omr') }} {{
                vat.toFixed(3)
                  }}</span></div>
            </div>
          </div>
        </div>
        <div class="basket-actions sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-b-xl border border-slate-200 bg-white px-3 py-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgb(15_23_42_/_6%)] sm:px-5 lg:static lg:block lg:py-5 lg:shadow-none">
          <div class="text-sm font-semibold tabular-nums lg:flex lg:justify-between lg:gap-2 lg:text-lg">
            <span>{{ t('cart.total') }}</span>
            <span class="block text-base font-bold text-[#2f5fb6] lg:text-end lg:text-lg">{{ t('common.omr') }} {{ grandTotal.toFixed(3) }}</span>
          </div>
          <button type="button" @click="goCheckout"
            class="min-h-12 flex-auto rounded-lg bg-[#2f5fb6] px-4 py-3 text-sm font-semibold text-white hover:bg-[#234a92] disabled:bg-slate-200 disabled:text-slate-600 lg:mt-4 lg:w-full"
            :disabled="pendingRecoveryBlocked || cartActionBlocked || quotesLoading || cart.cartItems.length === 0 || (cart.deliveryMethod === 'ship' && !selectedOption)">
            <span class="lg:hidden">{{ cart.quantitySyncPending ? t('cart.updatingCart') : t('cart.checkout') }}</span>
            <span class="hidden lg:inline">{{ cart.quantitySyncPending ? t('cart.updatingCart') : t('cart.proceedToCheckout') }}</span>
          </button>
        </div>
      </aside>
    </div>
  </main>

  <dialog ref="addressDialog" aria-labelledby="address-heading" @cancel.prevent="closeModal" @click.self="closeModal"
    class="address-dialog m-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-2xl">
    <form @submit.prevent="submitAddress" :aria-busy="submitting" class="flex flex-col">
      <header class="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-2 sm:px-6 sm:py-3">
        <svg aria-hidden="true" class="size-6 shrink-0 text-[#2F5FB6]" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
          <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
        <h2 id="address-heading" class="flex-1 text-lg font-semibold">{{ t('cart.addNewAddress') }}</h2>
        <button type="button" @click="closeModal" :disabled="submitting" :aria-label="t('common.close')"
          class="grid size-11 place-items-center rounded-lg text-slate-600 hover:bg-slate-100">
          <svg aria-hidden="true" class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </header>

      <div ref="addressBody" class="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
        <fieldset :disabled="submitting" class="grid min-w-0 grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
          <label>
            {{ t('addresses.country') }}
            <select v-model="form.Country_Id" @change="loadChildren('country')" autocomplete="country-name">
              <option value="">{{ t('addresses.selectCountry') }}</option>
              <option v-for="c in countries" :key="c.id" :value="c.id">{{ field(c, 'Country_Name') }}</option>
            </select>
          </label>
          <label>
            {{ t('addresses.region') }}
            <select v-model="form.Region_Id" @change="loadChildren('region')" :disabled="!regions.length">
              <option value="">{{ t('addresses.selectRegion') }}</option>
              <option v-for="r in regions" :key="r.id" :value="r.id">{{ field(r, 'Region_Name') }}</option>
            </select>
          </label>
          <label>
            {{ t('addresses.district') }}
            <select v-model="form.District_Id" @change="loadChildren('district')" :disabled="!districts.length">
              <option value="">{{ t('addresses.selectDistrict') }}</option>
              <option v-for="d in districts" :key="d.id" :value="d.id">{{ field(d, 'District_Name') }}</option>
            </select>
          </label>
          <label>
            {{ t('addresses.city') }}
            <select v-model="form.City_Id" :disabled="!cities.length">
              <option value="">{{ t('addresses.selectCity') }}</option>
              <option v-for="c in cities" :key="c.id" :value="c.id">{{ field(c, 'City_Name') }}</option>
            </select>
          </label>
          <label>
            {{ t('addresses.contactTitle') }}
            <select v-model="form.Title_Id">
              <option value="">{{ t('addresses.selectTitle') }}</option>
              <option v-for="ti in titles" :key="ti.id" :value="ti.id">{{ field(ti, 'Title_Name') }}</option>
            </select>
          </label>
          <label>
            {{ t('addresses.contactPerson') }}
            <input v-model.trim="form.Contact_Person_Name" type="text" autocomplete="name" />
          </label>
          <div class="min-w-0">
            <label for="shipping-phone">{{ t('addresses.telephone') }}</label>
            <div class="grid grid-cols-[120px_1fr] gap-2" dir="ltr">
              <select v-model="form.Telephone_Country_Code" :aria-label="t('addresses.phoneCode')" autocomplete="tel-country-code">
                <option v-for="item in phoneCountryCodes" :key="item.code" :value="item.code">{{ item.code }}</option>
              </select>
              <input id="shipping-phone" v-model.trim="form.Telephone" type="tel" inputmode="numeric" autocomplete="tel-national"
                pattern="[0-9]*" placeholder="9XXXXXXX" @input="cleanTelephone" />
            </div>
          </div>
          <label>
            {{ t('addresses.email') }}
            <input v-model.trim="form.Email" type="email" autocomplete="email" dir="ltr" />
          </label>
          <label class="sm:col-span-2">
            {{ t('addresses.remarks') }}
            <textarea v-model.trim="form.Remarks" rows="2"></textarea>
          </label>
        </fieldset>
      </div>

      <footer class="shrink-0 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
        <div v-if="lookupFailed" role="alert" class="mb-2 text-sm text-red-800">
          {{ t('addresses.locationError') }}
          <button type="button" @click="retryLookup" class="font-semibold underline">{{ t('common.retry') }}</button>
        </div>
        <p v-else-if="addressError" role="alert" class="mb-2 text-sm text-red-800">{{ t(addressError) }}</p>
        <div class="flex justify-end gap-3 text-sm font-semibold">
          <button type="button" @click="closeModal" :disabled="submitting"
            class="min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-5 text-slate-700 hover:bg-slate-100 sm:flex-none">
            {{ t('common.cancel') }}
          </button>
          <button type="submit" :disabled="submitting || loadingOptions || lookupFailed"
            class="min-h-11 flex-1 rounded-lg bg-[#2F5FB6] px-6 text-white hover:bg-[#234A92] disabled:opacity-60 sm:flex-none">
            {{ submitting ? t('addresses.saving') : loadingOptions ? t('common.loading') : t('common.save') }}
          </button>
        </div>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
@media (min-width: 100rem) {
  .basket-layout { grid-template-columns: minmax(0, 1fr) 49%; gap: var(--page-gap); }
  .basket-layout > aside {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    column-gap: var(--page-gap);
    grid-template-rows: auto 1fr;
    align-items: start;
    box-shadow: none;
  }
  .basket-delivery { grid-row: 1 / span 2; border-radius: 0.75rem; border-bottom-width: 1px; }
  .basket-summary { border-radius: 0.75rem 0.75rem 0 0; border-top-width: 1px; }
  .basket-summary > div { border: none; }
  .basket-actions { grid-column: 2; }
}

summary::-webkit-details-marker { display: none; }
summary::after {
  content: '';
  width: .5rem;
  height: .5rem;
  flex-shrink: 0;
  margin-inline-end: .25rem;
  border-right: 2px solid #64748b;
  border-bottom: 2px solid #64748b;
  transform: rotate(45deg);
}
details[open] > summary::after { transform: rotate(225deg); }

.address-dialog {
  width: calc(100% - 1.5rem);
  max-height: none;
}
.address-dialog::backdrop { background: rgb(15 23 42 / 48%); }
:global(html:has(.address-dialog[open])) { overflow: hidden; }
.address-dialog form {
  max-height: calc(100vh - 1.5rem);
  max-height: calc(100dvh - 1.5rem);
}
.address-dialog label {
  display: block;
  min-width: 0;
  color: #334155;
  font-size: 0.875rem;
  font-weight: 500;
}
.address-dialog :is(input, select, textarea) {
  display: block;
  width: 100%;
  min-width: 0;
  min-height: 2.75rem;
  margin-top: 0.25rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.5rem;
  padding: 0.5rem 0.625rem;
  background: white;
  color: #0f172a;
  font-size: 1rem;
  font-weight: 400;
}
.address-dialog select:disabled { background: #f8fafc; color: #64748b; }
.address-dialog :focus-visible { outline: 2px solid #2f5fb6; outline-offset: 1px; }
</style>
