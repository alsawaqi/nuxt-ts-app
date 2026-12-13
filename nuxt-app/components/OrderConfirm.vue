<script setup lang="ts">
import { BuildingOfficeIcon, UserIcon, TruckIcon, ReceiptPercentIcon, ArrowRightIcon, ShoppingBagIcon } from '@heroicons/vue/24/outline'
const { $axios } = useNuxtApp()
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
  image?: string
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
  onBack?: () => void
  backDisabled?: boolean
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
    <PurchaseHeading :step="2">
      <h1>{{ t('confirm.title') }}</h1>
      <template #back>
        <button v-if="onBack" type="button" class="purchase-back" :disabled="backDisabled" @click="onBack()">
          <ArrowRightIcon class="size-4 ltr:rotate-180" aria-hidden="true" />{{ t('checkout.backToCart') }}
        </button>
      </template>
    </PurchaseHeading>
    <div class="purchase-layout review-layout">
      <div class="review-content">
        <div class="review-parties">
      <!-- Supplier -->
      <div class="purchase-panel">
        <div class="border-b border-slate-200 px-4 py-3">
          <h2 class="text-base font-semibold"><BuildingOfficeIcon aria-hidden="true" />{{ t('confirm.supplier') }}</h2>
        </div>
        <div class="px-4 py-3 text-sm">
          <div class="font-semibold text-slate-900">{{ supplier.name }}</div>
          <div class="mt-1 text-slate-700 leading-relaxed">
            <div v-for="(l, i) in supplier.lines" :key="i">{{ l }}</div>
          </div>
        </div>
      </div>

      <!-- Buyer -->
      <div class="purchase-panel">
        <div class="border-b border-slate-200 px-4 py-3">
          <h2 class="text-base font-semibold"><UserIcon aria-hidden="true" />{{ t('confirm.buyer') }}</h2>
        </div>
        <div class="px-4 py-3 text-sm">
          <div class="font-semibold text-slate-900">{{ customer?.Customer_Full_Name || user?.User_Name || buyer.name }}</div>
          <div class="mt-1 text-slate-700 leading-relaxed">
            <div v-for="(l, i) in buyer.lines" :key="i">{{ l }}</div>
          </div>
        </div>
      </div>

      <!-- Delivery -->
    <div class="purchase-panel">
  <div class="border-b border-slate-200 px-4 py-3">
    <h2 class="text-base font-semibold"><TruckIcon aria-hidden="true" />{{ t('confirm.deliveryInfo') }}</h2>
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
    <div class="purchase-panel review-items">
      <h2 class="purchase-panel-title"><ShoppingBagIcon aria-hidden="true" />{{ t('checkout.itemsInOrder') }}</h2>
      <div class="min-w-0">
        <table class="block w-full table-fixed text-sm xl:table" role="table" :aria-label="t('checkout.itemsInOrder')">
          <thead class="sr-only bg-slate-50 text-slate-600 xl:not-sr-only" role="rowgroup">
            <tr role="row" class="[&>th]:px-3 [&>th]:py-3 [&>th]:font-semibold">
              <th scope="col" role="columnheader" class="w-16 text-start">{{ t('confirm.slNo') }}</th>
              <th scope="col" role="columnheader" class="text-start">{{ t('confirm.description') }}</th>
              <th scope="col" role="columnheader" class="w-20 text-end">{{ t('cart.qty') }}</th>
              <th scope="col" role="columnheader" class="w-32 text-end">{{ t('confirm.unitPrice') }}</th>

              <th scope="col" role="columnheader" class="w-40 text-end">{{ t('confirm.totalInclVat') }}</th>
            </tr>
          </thead>
          <tbody class="block divide-y divide-slate-200 xl:table-row-group" role="rowgroup">
            <tr v-for="row in items" :key="row.sl" role="row" class="grid grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-1.5 p-4 xl:table-row xl:[&>td]:px-3 xl:[&>td]:py-3">
              <td role="cell" class="text-slate-500">{{ String(row.sl).padStart(2, '0') }}</td>
              <td role="cell" class="mb-1 min-w-0 font-medium text-slate-900">
                <div class="review-product">
                  <CartPhoto :item="row" />
                  <div class="whitespace-pre-line leading-relaxed">{{ row.description }}</div>
                </div>
              </td>
              <td role="cell" class="col-span-full flex justify-between gap-3 text-end tabular-nums xl:table-cell">
                <span aria-hidden="true" class="text-start font-normal text-slate-600 xl:hidden">{{ t('cart.qty') }}</span>
                <span>{{ row.qty }}</span>
              </td>
              <td role="cell" class="col-span-full flex justify-between gap-3 text-end tabular-nums xl:table-cell">
                <span aria-hidden="true" class="text-start font-normal text-slate-600 xl:hidden">{{ t('confirm.unitPrice') }}</span>
                <span>{{ fmt(row.unitPrice) }}</span>
              </td>

              <td role="cell" class="col-span-full flex justify-between gap-3 text-end tabular-nums xl:table-cell font-semibold text-[#2f5fb6]">
                <span aria-hidden="true" class="text-start font-normal text-slate-600 xl:hidden">{{ t('confirm.totalInclVat') }}</span>
                <span>{{ fmt(row.totalIncl) }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

        </div>
      </div>
      <aside class="purchase-summary review-summary">
        <h2 class="purchase-summary-heading"><ReceiptPercentIcon aria-hidden="true" />{{ t('cart.summary') }}</h2>
        <div class="space-y-2 text-sm tabular-nums [&>div]:gap-3 [&>div>span:last-child]:text-end">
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
          <div class="review-total mt-3 flex justify-between border-t border-slate-200 pt-3 text-base">
            <span class="font-semibold text-slate-800">{{ t('checkout.inclVat') }}</span>
            <span class="font-bold text-[#2f5fb6]">{{ fmt(totals.grand) }} {{ t('common.omr') }}</span>
          </div>
        </div>
        <p class="mt-4 text-sm leading-relaxed text-slate-600">{{ t('confirm.review') }}</p>
        <button type="button" @click="onConfirm?.()" class="purchase-primary mt-4 w-full">
          {{ t('confirm.continuePayment') }}<ArrowRightIcon class="size-5 shrink-0 rtl:rotate-180" aria-hidden="true" />
        </button>
        <p class="mt-4 text-center text-xs text-slate-500">{{ t('confirm.customerConfirmation') }}</p>
      </aside>
    </div>
  </section>
</template>
