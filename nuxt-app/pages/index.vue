<script setup lang="ts">
  definePageMeta({
    layout: 'layouts',
    alias: ['/ar'],
  })
import { ref, watch, onMounted, computed } from 'vue'
import { assetUrl, canonicalUrl, localizedAlternateLinks, openGraphLocale, organizationJsonLd, seoTitle, webPageJsonLd, websiteJsonLd } from '~/utils/storefrontSeo.js'
import { Squares2X2Icon, ListBulletIcon, ChartPieIcon, ChevronRightIcon, EyeIcon, EyeSlashIcon } from '@heroicons/vue/24/outline'
import HomeSlider from '~/components/HomeSlider.vue'

const route = useRoute()
const { t, isArabic, locale, localePath, categoryName } = useStorefrontLocale()

const { $axios, $r2Url } = useNuxtApp();
const config = useRuntimeConfig()

interface ProductDepartment {
  id: number;
  Product_Department_Name: string;
  Image_path: string;

}

interface ProductBrand {
  id: number;
  name?: string;
  Brand_Name?: string;
  Brands_Image_Path: string;
}

const hideBanner = ref(false)
const viewMode = ref<'grid' | 'list' | 'pie'>('grid')
const views = [
  { name: 'grid', label: 'home.gridView', icon: Squares2X2Icon },
  { name: 'list', label: 'home.listView', icon: ListBulletIcon },
  { name: 'pie', label: 'home.pieView', icon: ChartPieIcon },
] as const
const showingBrands = computed(() => route.query.section === 'brand')
const { data: homeTaxonomy, error: taxonomyError, refresh: refreshTaxonomy } = await useAsyncData(
  'storefront-home-taxonomy',
  async () => {
    const [departmentsResponse, brandsResponse] = await Promise.all([
      $axios.get('/api/productdepartment'),
      $axios.get('/api/productbrand'),
    ])

    return {
      departments: departmentsResponse.data || [],
      brands: brandsResponse.data || [],
    }
  },
  {
    default: () => ({
      departments: [] as ProductDepartment[],
      brands: [] as ProductBrand[],
    }),
  },
)

const departments = computed<ProductDepartment[]>(() => homeTaxonomy.value.departments)
const productBrands = computed<ProductBrand[]>(() => homeTaxonomy.value.brands)

const siteUrl = computed(() => String(config.public.siteUrl || ''))

useHead(() => {
  const title = locale.value === 'ar'
    ? 'المستلزمات الصناعية والأدوات في عُمان'
    : 'Industrial Supplies, Tools and Equipment in Oman'
  const description = locale.value === 'ar'
    ? 'تسوّق المستلزمات الصناعية والأدوات وقطع الغيار والمعدات من مركز المستلزمات الصناعية في سلطنة عُمان.'
    : 'Shop industrial supplies, tools, parts and equipment from Industrial Supplies Center LLC in Oman.'
  const canonical = canonicalUrl(siteUrl.value, localePath('/'))
  const image = assetUrl(siteUrl.value, '/logonew1.jpg')

  return {
    title: seoTitle(title),
    meta: [
      { name: 'description', content: description },
      { property: 'og:title', content: seoTitle(title) },
      { property: 'og:description', content: description },
      { property: 'og:type', content: 'website' },
      { property: 'og:url', content: canonical },
      { property: 'og:site_name', content: 'ISC Depot' },
      { property: 'og:locale', content: openGraphLocale(locale.value) },
      { property: 'og:image', content: image },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: seoTitle(title) },
      { name: 'twitter:description', content: description },
      { name: 'twitter:image', content: image },
    ],
    link: [
      { rel: 'canonical', href: canonical },
      ...localizedAlternateLinks(siteUrl.value, '/'),
    ],
    script: [
      {
        key: 'organization-jsonld',
        type: 'application/ld+json',
        innerHTML: JSON.stringify(organizationJsonLd({
          siteUrl: siteUrl.value,
          email: 'motorsales@isc-depot.com',
          telephone: '+96824460320',
        })),
      },
      {
        key: 'website-jsonld',
        type: 'application/ld+json',
        innerHTML: JSON.stringify(websiteJsonLd({ siteUrl: siteUrl.value })),
      },
      {
        key: 'home-jsonld',
        type: 'application/ld+json',
        innerHTML: JSON.stringify(webPageJsonLd({
          siteUrl: siteUrl.value,
          path: localePath('/'),
          name: title,
          description,
          locale: locale.value,
        })),
      },
    ],
  }
})

const subCategories = ref<any[]>([])
const subSubCategories = ref<any[]>([])
const loadingCategories = ref(false)
const loadError = ref(false)
const hovered = ref<number | null>(null)

function categoryId(raw: unknown) {
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return null
  const id = Number(raw)
  return Number.isSafeInteger(id) ? id : null
}

const selectedDepartment = computed(() => categoryId(route.query.deptId))
const selectedSubCategory = computed(() => selectedDepartment.value ? categoryId(route.query.subId) : null)
const atTop = computed(() => !selectedDepartment.value && !showingBrands.value)

function categoryLocation(deptId?: number, subId?: number) {
  return { path: localePath('/'), query: { section: 'categories', deptId, subId } }
}

function itemLocation(item: any) {
  if (!selectedDepartment.value) return categoryLocation(item.id)
  if (!selectedSubCategory.value) return categoryLocation(selectedDepartment.value, item.id)
  return {
    path: localePath(`/departments/${item.Slug || item.slug}`),
    query: { deptId: selectedDepartment.value, subId: selectedSubCategory.value, subSubId: item.id },
  }
}

const backLocation = computed(() => categoryLocation(selectedSubCategory.value ? selectedDepartment.value ?? undefined : undefined))
const router = useRouter()

// A previous level may finish loading after Back, or after a different category was selected.
let requestVersion = 0
let loadedDepartment: number | null = null
async function loadCategories() {
  const version = ++requestVersion
  const dept = selectedDepartment.value
  const sub = selectedSubCategory.value
  hovered.value = null
  loadError.value = false
  loadingCategories.value = false
  subSubCategories.value = []
  if (loadedDepartment !== dept) {
    subCategories.value = []
    loadedDepartment = null
  }
  if (!dept) return

  loadingCategories.value = true
  try {
    if (loadedDepartment !== dept) {
      const { data } = await $axios.get(`/api/categories/${dept}/subcategories`)
      if (version !== requestVersion) return
      subCategories.value = data || []
      loadedDepartment = dept
    }
    if (sub) {
      const { data } = await $axios.get(`/api/subcategories/${sub}/subsubcategories`)
      if (version === requestVersion) subSubCategories.value = data || []
    }
  } catch {
    if (version === requestVersion) loadError.value = true
  } finally {
    if (version === requestVersion) loadingCategories.value = false
  }
}

watch([selectedDepartment, selectedSubCategory], loadCategories)
onMounted(() => {
  void loadCategories()
  try { hideBanner.value = localStorage.getItem('hideBanner') === 'true' } catch { /* Storage is optional. */ }
})
watch(hideBanner, (hidden) => {
  try { localStorage.setItem('hideBanner', String(hidden)) } catch { /* Keep the in-memory setting. */ }
})

type CategoryLevel = 'department' | 'subDepartment' | 'subSubDepartment'
const activePieLevel = computed<CategoryLevel>(() => {
  if (!selectedDepartment.value) return 'department'
  if (!selectedSubCategory.value) return 'subDepartment'
  return 'subSubDepartment'
})

const activePieLevelLabel = computed(() => {
  if (activePieLevel.value === 'department') return t('home.departments')
  if (activePieLevel.value === 'subDepartment') return t('home.subDepartments')
  return t('home.finalCategories')
})

const activePieTitle = computed(() => {
  if (activePieLevel.value === 'department') return t('home.browseDepartments')
  if (activePieLevel.value === 'subDepartment') return selectedDepartmentName.value || t('home.browseSubDepartments')
  return selectedSubCategoryName.value || t('home.browseFinalCategories')
})

const activePieSubtitle = computed(() => {
  if (activePieLevel.value === 'department') return t('home.departmentSubtitle')
  if (activePieLevel.value === 'subDepartment') return t('home.subDepartmentSubtitle')
  return t('home.finalCategorySubtitle')
})

const categoryItems = computed(() => {
  if (activePieLevel.value === 'department') return departments.value ?? []
  if (activePieLevel.value === 'subDepartment') return subCategories.value ?? []
  return subSubCategories.value ?? []
})

const getItemName = (it: any) => {
  if (!it) return ''
  return categoryName(it) || 'Untitled'
}

const getItemImage = (it: any) => {
  if (!it) return ''
  return activePieLevel.value === 'subSubDepartment'
    ? (it.Image_Path || it.Image_path || '')
    : (it.Image_path || it.Image_Path || '')
}

const imageSrc = (path?: string | null) => {
  if (!path) return ''
  const base = String($r2Url || '').replace(/\/$/, '')
  const cleanPath = String(path).replace(/^\/+/, '')
  return `${base}/${cleanPath}`
}

const selectedPieItem = computed(() => {
  if (hovered.value === null) return null
  return categoryItems.value[hovered.value] || null
})

const selectedPieImage = computed(() => imageSrc(getItemImage(selectedPieItem.value)))

const centerLabel = computed(() => {
  if (selectedPieItem.value) return getItemName(selectedPieItem.value)
  return activePieLevelLabel.value
})

const selectedPieActionLabel = computed(() => (
  activePieLevel.value === 'subSubDepartment' ? t('common.openProducts') : t('common.explore')
))

const pieEmptyMessage = computed(() => {
  if (activePieLevel.value === 'department') return t('home.noDepartments')
  if (activePieLevel.value === 'subDepartment') return t('home.noSubDepartments')
  return t('home.noFinalCategories')
})

function onSliceClick(item: any) {
  if (activePieLevel.value === 'subSubDepartment' && !item.Slug && !item.slug) return
  return router.push(itemLocation(item))
}

/** Donut math */

// Updated to include your brand colors (Blue and Emerald/Cyan) at the front
const palette = [
  '#07B6C6', '#2F5FB6', '#10b981', '#8b5cf6', '#f59e0b',
  '#ef4444', '#14b8a6', '#06b6d4', '#6366f1', '#f97316'
]

const polarToCartesian = (cx: number, cy: number, r: number, angle: number) => {
  const rad = (angle - 90) * Math.PI / 180
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
}

const arcPath = (cx: number, cy: number, rOuter: number, rInner: number, start: number, end: number) => {
  // Fix the SVG 360-degree rendering bug if there's only 1 item
  if (end - start === 360) end -= 0.01;

  const largeArc = end - start <= 180 ? 0 : 1
  const sO = polarToCartesian(cx, cy, rOuter, start)
  const eO = polarToCartesian(cx, cy, rOuter, end)
  const sI = polarToCartesian(cx, cy, rInner, end)
  const eI = polarToCartesian(cx, cy, rInner, start)

  return [
    `M ${sO.x} ${sO.y}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${eO.x} ${eO.y}`,
    `L ${sI.x} ${sI.y}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${eI.x} ${eI.y}`,
    'Z'
  ].join(' ')
}

const slices = computed(() => {
  const items = categoryItems.value
  const n = items.length
  if (!n) return []

  const step = 360 / n
  const gap = n > 1 && step > 4 ? 1.2 : 0

  // Expanded coordinates to give room for the hover pop-out effect
  // cx, cy moved from 100 to 120. Radiuses adjusted for a thicker, modern donut.
  const cx = 120, cy = 120, rOuter = 102, rInner = 58

  return items.map((it: any, i: number) => {
    const start = i * step + gap / 2
    const end = (i + 1) * step - gap / 2
    return {
      item: it,
      id: it?.id ?? `${activePieLevel.value}-${i}`,
      label: getItemName(it),
      d: arcPath(cx, cy, rOuter, rInner, start, end),
      color: palette[i % palette.length],
    }
  })
})

/** Center label text */
const selectedDepartmentName = computed(() => {
  return categoryName(departments.value.find(d => d.id === selectedDepartment.value)) || ''
})

const selectedSubCategoryName = computed(() => {
  return categoryName(subCategories.value.find(s => s.id === selectedSubCategory.value)) || ''
})

const pieCrumbs = computed(() => {
  const crumbs = [
    {
      label: t('home.departments'),
      active: activePieLevel.value === 'department',
      action: () => { void router.push(categoryLocation()) },
    },
  ]

  if (selectedDepartmentName.value) {
    crumbs.push({
      label: selectedDepartmentName.value,
      active: activePieLevel.value === 'subDepartment',
      action: () => { void router.push(backLocation.value) },
    })
  }

  if (selectedSubCategoryName.value) {
    crumbs.push({
      label: selectedSubCategoryName.value,
      active: activePieLevel.value === 'subSubDepartment',
      action: () => {
        hovered.value = null
      },
    })
  }

  return crumbs
})
</script>

<template>
  <main class="mx-auto max-w-screen-xl px-3 pb-14 pt-4 sm:px-6 sm:pt-6">
    <div v-if="atTop && !hideBanner" class="mb-5 flex min-w-0 gap-4 lg:mb-7">
      <aside v-if="departments.length" class="relative hidden w-[260px] flex-none flex-col rounded-xl border border-slate-200 bg-white p-2 lg:flex">
        <div class="flex items-center justify-between px-3 py-2 text-sm font-bold text-slate-900">
          {{ t('home.departments') }}
          <a href="#categories" class="text-xs font-semibold text-[#2f5fb6] hover:underline">{{ t('common.viewAll') }}</a>
        </div>
        <div class="absolute inset-x-2 bottom-2 top-12 overflow-y-auto">
          <NuxtLink v-for="department in departments" :key="department.id" :to="categoryLocation(department.id)"
            class="flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-[#2f5fb6]">
            {{ categoryName(department) }}
            <ChevronRightIcon class="size-4 shrink-0 text-slate-400 rtl:rotate-180" aria-hidden="true" />
          </NuxtLink>
        </div>
      </aside>
      <HomeSlider class="min-w-0 flex-1 rounded-xl" />
    </div>

    <section v-if="taxonomyError" role="alert" class="my-6 rounded-xl border bg-white p-6 text-center">
      <p>{{ t('home.loadError') }}</p>
      <button type="button" class="mt-3 rounded-lg bg-[#2f5fb6] px-5 py-3 text-white" @click="refreshTaxonomy()">{{ t('common.retry') }}</button>
    </section>

    <section v-else-if="showingBrands" id="brand">
      <h1 class="mb-5 text-2xl font-bold text-slate-950">{{ t('home.ourBrands') }}</h1>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
        <div v-for="brand in productBrands" :key="brand.id" class="flex min-h-32 flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-4 text-center text-sm font-semibold">
          <StorefrontImage :src="imageSrc(brand.Brands_Image_Path)" alt="" class="h-16 w-full object-contain" />
          {{ brand.Brand_Name || brand.name }}
        </div>
      </div>
    </section>

    <section v-else id="categories" :aria-busy="loadingCategories">
      <NuxtLink v-if="selectedDepartment" :to="backLocation" class="mb-1 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#2f5fb6] hover:underline">
        <ChevronRightIcon aria-hidden="true" class="size-4 rotate-180 rtl:rotate-0" />
        {{ t('common.back') }}
        <span v-if="selectedSubCategory && selectedDepartmentName"> · {{ selectedDepartmentName }}</span>
      </NuxtLink>

      <div class="mb-4 flex flex-wrap items-center gap-3">
        <h1 class="text-xl font-bold text-slate-950 sm:text-2xl">{{ atTop ? t('home.departments') : activePieTitle }}</h1>
        <div class="hidden h-px flex-1 bg-slate-200 sm:block"></div>
        <div class="ms-auto flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
          <button v-for="view in views" :key="view.name" type="button" :aria-label="t(view.label)" :title="t(view.label)"
            :aria-pressed="viewMode === view.name" @click="viewMode = view.name"
            class="grid size-10 place-items-center rounded-md"
            :class="viewMode === view.name ? 'bg-[#2f5fb6] text-white' : 'text-slate-600 hover:bg-slate-100'">
            <component :is="view.icon" class="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div v-if="loadError" role="alert" class="my-6 rounded-xl border bg-white p-6 text-center">
        <p>{{ t('home.loadError') }}</p>
        <button type="button" class="mt-3 rounded-lg bg-[#2f5fb6] px-5 py-3 text-white" @click="loadCategories">{{ t('common.retry') }}</button>
      </div>
      <p v-else-if="loadingCategories" role="status" class="py-12 text-center text-slate-600">{{ t('common.loading') }}</p>
      <p v-else-if="!categoryItems.length" class="py-12 text-center text-slate-600">{{ pieEmptyMessage }}</p>
      <div v-else-if="viewMode === 'pie'" class="w-full py-5">
        <div class="relative overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200">
          <span class="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#2F5FB6] via-[#07B6C6] to-emerald-500"></span>

          <div class="p-4 sm:p-5 lg:p-6">
            <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                  <template v-for="(crumb, index) in pieCrumbs" :key="crumb.label">
                    <button type="button" @click="crumb.action()" :disabled="crumb.active"
                      class="rounded-full px-3 py-1 transition-colors"
                      :class="crumb.active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'">
                      {{ crumb.label }}
                    </button>
                    <span v-if="index < pieCrumbs.length - 1" class="text-slate-300">/</span>
                  </template>
                </div>

                <h3 class="mt-3 text-xl sm:text-2xl font-bold text-slate-900">
                  {{ activePieTitle }}
                </h3>
                <p class="mt-1 text-sm text-slate-500">
                  {{ activePieSubtitle }}
                </p>
              </div>

              <div class="flex flex-wrap gap-2">
                <button v-if="selectedDepartment" type="button" @click="goBack"
                  class="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50">
                  {{ t('common.back') }}
                </button>
                <button v-if="selectedDepartment" type="button" @click="resetToMainCategory"
                  class="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800">
                  {{ t('home.departments') }}
                </button>
              </div>
            </div>

            <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(280px,420px)_1fr] lg:items-center">
              <div class="relative mx-auto w-full max-w-[420px]">
                <div v-if="loadingCategories"
                  class="absolute inset-6 z-10 grid place-items-center rounded-full bg-white/80 backdrop-blur-sm">
                  <svg class="h-8 w-8 animate-spin text-[#07B6C6]" xmlns="http://www.w3.org/2000/svg" fill="none"
                    viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2.93 6.07A8.003 8.003 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3.93-1.868zM12 20a8.003 8.003 0 01-6.07-2.93l-3.93 1.868A11.95 11.95 0 0012 24v-4z">
                    </path>
                  </svg>
                </div>

                <svg viewBox="0 0 240 240" class="donut-entrance w-full h-auto overflow-visible drop-shadow-sm">
                  <g v-for="(s, i) in slices" :key="`${activePieLevel}-${s.id}`"
                    class="cursor-pointer outline-none transition-all duration-300 ease-out"
                    :class="[
                      hovered === i ? 'scale-[1.055] drop-shadow-lg' : '',
                      hovered !== null && hovered !== i ? 'opacity-35' : 'opacity-100'
                    ]" tabindex="0" @mouseenter="hovered = i" @mouseleave="hovered = null"
                    @focus="hovered = i" @blur="hovered = null" @click="onSliceClick(s.item)"
                    @keyup.enter="onSliceClick(s.item)" style="transform-origin: 120px 120px;">
                    <path :d="s.d" :fill="s.color" stroke="#ffffff" stroke-width="3" stroke-linejoin="round" />
                  </g>

                  <circle cx="120" cy="120" r="55" fill="white" stroke="#e2e8f0" stroke-width="1" />

                  <foreignObject x="48" y="55" width="144" height="130">
                    <div class="flex h-full w-full flex-col items-center justify-center px-2 text-center pointer-events-none">
                      <div class="mb-2 grid h-11 w-11 place-items-center overflow-hidden rounded-2xl bg-slate-50 ring-1 ring-slate-200">
                        <StorefrontImage v-if="selectedPieImage" :src="selectedPieImage" alt="" class="h-full w-full object-contain p-1"  />
                        <ChartPieIcon v-else class="h-5 w-5 text-[#07B6C6]" />
                      </div>
                      <span class="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
                        {{ hovered !== null ? activePieLevelLabel : t('common.currentLevel') }}
                      </span>
                      <span class="mt-1 line-clamp-3 text-[13px] font-bold leading-snug text-slate-900">
                        {{ centerLabel }}
                      </span>
                      <span class="mt-1 text-[11px] font-semibold text-slate-400">
                        {{ t(categoryItems.length === 1 ? 'common.item' : 'common.items', { count: categoryItems.length }) }}
                      </span>
                    </div>
                  </foreignObject>
                </svg>
              </div>

              <div class="min-w-0">
                <div v-if="!categoryItems.length && !loadingCategories"
                  class="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm font-semibold text-slate-500">
                  {{ pieEmptyMessage }}
                </div>

                <TransitionGroup v-else name="pie-list" tag="div" class="grid min-w-0 gap-2 sm:grid-cols-2">
                  <button v-for="(s, i) in slices" :key="`list-${activePieLevel}-${s.id}`" type="button"
                    @mouseenter="hovered = i" @mouseleave="hovered = null" @focus="hovered = i" @blur="hovered = null"
                    @click="onSliceClick(s.item)" class="group flex min-h-[66px] items-center gap-3 rounded-2xl border bg-white p-3 text-start transition-all duration-200
                      hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#07B6C6]/50"
                    :class="hovered === i ? 'border-slate-300 shadow-md' : 'border-slate-200'">
                    <span class="h-9 w-1.5 rounded-full shrink-0" :style="{ backgroundColor: s.color }"></span>
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-sm font-bold text-slate-900">
                        {{ s.label }}
                      </span>
                      <span class="mt-0.5 block text-xs font-semibold text-slate-400">
                        {{ activePieLevelLabel }}
                      </span>
                    </span>
                    <span class="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-500 transition
                      group-hover:bg-slate-900 group-hover:text-white">
                      {{ selectedPieActionLabel }}
                    </span>
                  </button>
                </TransitionGroup>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-else :class="viewMode === 'grid'
        ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-6'
        : 'divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white'">
        <NuxtLink v-for="(item, index) in categoryItems" :key="item.id" :to="itemLocation(item)"
          class="group flex min-w-0 items-center gap-3 rounded-xl p-3 text-sm font-semibold text-slate-900 transition hover:border-blue-300 hover:text-[#244c94] motion-reduce:transition-none"
          :class="viewMode === 'grid'
            ? 'flex-col border border-slate-200 bg-white pb-4 text-center hover:shadow-md'
            : 'hover:bg-slate-50'">
          <StorefrontImage :src="imageSrc(getItemImage(item))" alt="" :loading="index < 2 ? 'eager' : 'lazy'"
            :class="viewMode === 'grid' ? 'aspect-[4/3] h-auto w-full' : 'size-14 shrink-0'"
            class="rounded-lg object-contain" />
          <span>{{ getItemName(item) }}</span>
          <ChevronRightIcon v-if="viewMode === 'list'" aria-hidden="true" class="ms-auto size-5 shrink-0 text-slate-400 rtl:rotate-180" />
        </NuxtLink>
      </div>
      <button v-if="atTop" type="button" @click="hideBanner = !hideBanner"
        class="mt-4 flex min-h-11 items-center gap-2 text-xs font-semibold text-slate-600 hover:text-[#2f5fb6]">
        <component :is="hideBanner ? EyeIcon : EyeSlashIcon" class="size-4" aria-hidden="true" />
        {{ t(hideBanner ? 'home.showBanner' : 'home.hideBanner') }}
      </button>
    </section>
  </main>
</template>

<style scoped>
.pie-list-enter-active,
.pie-list-leave-active {
  transition: opacity .18s ease, transform .18s ease;
}

.pie-list-enter-from,
.pie-list-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

/* Premium Donut Chart Entrance Animation */
.donut-entrance {
  animation: donutPop 0.8s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards;
  will-change: transform, opacity;
}

@keyframes donutPop {
  0% {
    opacity: 0;
    transform: scale(0.85) rotate(-15deg);
  }
  100% {
    opacity: 1;
    transform: scale(1) rotate(0deg);
  }
}
/* Respect reduced motion */
@media (prefers-reduced-motion: reduce) {

  .cat-enter-active,
  .cat-leave-active,
  .pie-list-enter-active,
  .pie-list-leave-active {
    transition: none !important;
  }

  .donut-entrance {
    animation: none !important;
  }
}
</style>
