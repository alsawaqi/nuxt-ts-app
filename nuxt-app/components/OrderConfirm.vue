<script setup lang="ts">
const { $r2Url, $axios } = useNuxtApp()
const { user, customer, isAuthenticated } = useAuth()
const { t, field } = useStorefrontLocale()
import { ref, onMounted } from 'vue'


type Party = {
  name: string
  lines: string[]   // address lines
}

type PickupLocation = {
  id: number
  name: string
  nameAr?: string
}
type Contact = {
  label: string
  name: string
  phone?: string
  tel?: string
  email?: string
}
type Item = {
  sl: number
  description: string
  qty: number | string
  unit: string
  unitPrice: number
  totalExcl: number
  vatPct: number
  vatAmt: number
  totalIncl: number
}

type ShippingOption = {
  shipper_id: number
  destination_id: number
  basis: string
  currency: string
  total_price: number
  breakdown: any[],
  deliverymethod: string

}

const delivery = ref<any>([])


 

const props = defineProps<{
  deliveryMethod: 'ship' | 'pickup'
  pickupLocationId?: number | null
  pickupLocation?: PickupLocation | null
  shipping?: ShippingOption | null

  orderRef?: string
  invoiceDate?: string
  supplier: Party
  buyer: Party

  supplierContact?: Contact
  buyerContact?: Contact

  paymentTerms?: string
  currency?: string
  supplierTin?: string
  buyerVatin?: string
  supplierDoRef?: string
  buyerPoRef?: string
  deliveryTerms?: string

  bank?: {
    accountName: string
    accountNumber: string
    currency: string
    swift: string
    bankName: string
    bankAddress: string
  } | null

  items: Item[]
  totals: { taxable: number; vat: number; grand: number; originalSubtotal?: number; productDiscount?: number }
  onConfirm?: () => void
}>()


const fmt = (n: any) => {
  const num = Number(n)
  return isNaN(num) ? '0.000' : num.toFixed(3)
}


const pickupLoc = ref<any>(null)

const getPickupLocation = async () => {
  if (props.deliveryMethod !== 'pickup') return
  if (!props.pickupLocationId) return

  const { data } = await $axios.get('/api/locations')
  pickupLoc.value = (data || []).find((x: any) => x.id === props.pickupLocationId) || null
}


 

const getdeliveryinfo = async () => {
  if (props.deliveryMethod !== 'ship') return
  if (!props.shipping?.shipper_id) return

  try {
    const { data: res } = await $axios.get('/api/shipping/getshippers', {
      params: { shipping_id: props.shipping.shipper_id }
    })

    const d = res?.data
    delivery.value = Array.isArray(d) ? (d[0] ?? null) : (d ?? null)
  } catch (error) {
    console.error('Error fetching shippers:', error)
  }
}



onMounted(async () => {
  await getdeliveryinfo();
   await getPickupLocation()
})
</script>

<template>
  <section class="text-slate-900 [overflow-wrap:anywhere]">
    <header class="mb-5">
      <h1 class="text-2xl font-bold tracking-tight sm:text-3xl">{{ t('confirm.title') }}</h1>
      <p class="mt-1 text-sm text-slate-600">{{ t('confirm.review') }}</p>
    </header>

    <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
      <!-- Supplier -->
      <div class="min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm">
        <div class="border-b border-slate-200 px-4 py-3">
          <h2 class="text-base font-semibold">{{ t('confirm.supplier') }}</h2>
        </div>
        <div class="px-4 py-3 text-sm">
          <div class="font-semibold text-slate-900">{{ supplier.name }}</div>
          <div class="mt-1 text-slate-700 leading-relaxed">
            <div v-for="(l, i) in supplier.lines" :key="i">{{ l }}</div>
          </div>
        </div>
      </div>

      <!-- Buyer -->
      <div class="min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm">
        <div class="border-b border-slate-200 px-4 py-3">
          <h2 class="text-base font-semibold">{{ t('confirm.buyer') }}</h2>
        </div>
        <div class="px-4 py-3 text-sm">
          <div class="font-semibold text-slate-900">{{ customer?.Customer_Full_Name }}</div>
          <div class="mt-1 text-slate-700 leading-relaxed">
            <div v-for="(l, i) in buyer.lines" :key="i">{{ l }}</div>
          </div>
        </div>
      </div>

      <!-- Delivery -->
    <div class="min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm">
  <div class="border-b border-slate-200 px-4 py-3">
    <h2 class="text-base font-semibold">{{ t('confirm.deliveryInfo') }}</h2>
  </div>

  <div class="px-4 py-3 text-sm text-slate-700">
    <template v-if="props.deliveryMethod === 'ship'">
      <div>{{ t('confirm.deliveryType') }}: {{ t('confirm.shipping') }}</div>
      <div>{{ t('confirm.deliveryName') }}: {{ delivery?.Shippers_Name || props.shipping?.deliverymethod || '—' }}</div>
      <div v-if="props.shipping?.basis">{{ t('confirm.basis') }}: {{ props.shipping.basis }}</div>
    </template>

    <template v-else>
      <div>{{ t('confirm.deliveryType') }}: {{ t('cart.localPickup') }}</div>
      <div>{{ t('confirm.pickupLocation') }}: {{ field(pickupLoc, 'Location_Name') || props.pickupLocation?.name || '—' }}</div>

    </template>
  </div>
</div>

     
    </div>


    <!-- Items table -->
    <div class="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div class="min-w-0">
        <table class="block w-full table-fixed text-sm md:table" role="table" :aria-label="t('checkout.itemsInOrder')">
          <thead class="sr-only bg-slate-50 text-slate-600 md:not-sr-only" role="rowgroup">
            <tr role="row" class="[&>th]:px-3 [&>th]:py-3 [&>th]:font-semibold">
              <th scope="col" role="columnheader" class="w-16 text-start">{{ t('confirm.slNo') }}</th>
              <th scope="col" role="columnheader" class="text-start">{{ t('confirm.description') }}</th>
              <th scope="col" role="columnheader" class="w-20 text-end">{{ t('cart.qty') }}</th>
              <th scope="col" role="columnheader" class="w-32 text-end">{{ t('confirm.unitPrice') }}</th>

              <th scope="col" role="columnheader" class="w-40 text-end">{{ t('confirm.totalInclVat') }}</th>
            </tr>
          </thead>
          <tbody class="block divide-y divide-slate-200 md:table-row-group" role="rowgroup">
            <tr v-for="row in items" :key="row.sl" role="row" class="grid grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-1.5 p-4 md:table-row md:[&>td]:px-3 md:[&>td]:py-3">
              <td role="cell" class="text-slate-500">{{ String(row.sl).padStart(2, '0') }}</td>
              <td role="cell" class="mb-1 min-w-0 font-medium text-slate-900">
                <div class="whitespace-pre-line leading-relaxed">{{ row.description }}</div>
              </td>
              <td role="cell" class="col-span-full flex justify-between gap-3 text-end tabular-nums md:table-cell">
                <span aria-hidden="true" class="text-start font-normal text-slate-600 md:hidden">{{ t('cart.qty') }}</span>
                <span>{{ row.qty }}</span>
              </td>
              <td role="cell" class="col-span-full flex justify-between gap-3 text-end tabular-nums md:table-cell">
                <span aria-hidden="true" class="text-start font-normal text-slate-600 md:hidden">{{ t('confirm.unitPrice') }}</span>
                <span>{{ fmt(row.unitPrice) }}</span>
              </td>

              <td role="cell" class="col-span-full flex justify-between gap-3 text-end tabular-nums md:table-cell font-semibold text-[#2f5fb6]">
                <span aria-hidden="true" class="text-start font-normal text-slate-600 md:hidden">{{ t('confirm.totalInclVat') }}</span>
                <span>{{ fmt(row.totalIncl) }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Totals footer -->
      <div class="border-t border-slate-200 bg-slate-50 px-4 py-5 text-sm">
        <div class="ms-auto max-w-sm space-y-2 tabular-nums [&>div]:gap-3 [&>div>span:last-child]:text-end">
          <div v-if="Number(totals.productDiscount || 0) > 0" class="flex justify-between">
            <span class="text-slate-600">{{ t('cart.itemsBeforeDiscount') }}:</span>
            <span class="font-medium text-slate-900">{{ fmt(totals.originalSubtotal) }} {{ t('common.omr') }}</span>
          </div>
          <div v-if="Number(totals.productDiscount || 0) > 0" class="flex justify-between text-emerald-700">
            <span>{{ t('cart.productDiscount') }}:</span>
            <span class="font-medium">-{{ fmt(totals.productDiscount) }} {{ t('common.omr') }}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-600">{{ t('confirm.amount') }}:</span>
            <span class="font-medium text-slate-900">{{ fmt(totals.taxable) }} {{ t('common.omr') }}</span>
          </div>

         <div class="flex justify-between">
  <span class="text-slate-600">
    {{ props.deliveryMethod === 'ship' ? t('cart.delivery') : t('confirm.pickup') }}:
  </span>
  <span class="font-medium text-slate-900">
    {{ props.deliveryMethod === 'ship' ? fmt(props.shipping?.total_price) : '0.000' }} {{ t('common.omr') }}
  </span>
</div>
          <div class="flex justify-between">
            <span class="text-slate-600">{{ t('confirm.vatAmount') }}:</span>
            <span class="font-medium text-slate-900">{{ fmt(totals.vat) }} {{ t('common.omr') }}</span>
          </div>
          <div class="mt-3 flex justify-between border-t border-slate-200 pt-3 text-base">
            <span class="font-semibold text-slate-800">{{ t('confirm.totalNet') }}:</span>
            <span class="font-bold text-[#2f5fb6]">{{ fmt(totals.grand) }} {{ t('common.omr') }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Action row -->
    <div class="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div class="text-sm text-slate-600">
        {{ t('confirm.customerConfirmation') }}
      </div>
      <button type="button" @click="onConfirm?.()" class="min-h-12 rounded-lg bg-[#2f5fb6] px-6 py-3 text-sm font-semibold text-white hover:bg-[#234a92] sm:max-w-[50%] sm:shrink-0">
        {{ t('confirm.continuePayment') }}
      </button>
    </div>
  </section>
</template>
