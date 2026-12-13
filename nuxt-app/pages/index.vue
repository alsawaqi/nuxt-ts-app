<script setup lang="ts">
  definePageMeta({
    layout: 'layouts',
    alias: ['/ar'],
  })
import { ref, watch, onMounted, computed } from 'vue'
import { socialImageMeta, canonicalUrl, localizedAlternateLinks, openGraphLocale, organizationJsonLd, seoTitle, webPageJsonLd, websiteJsonLd } from '~/utils/storefrontSeo.js'
import { ArrowRightIcon, Squares2X2Icon, ListBulletIcon, ChartPieIcon, ChevronRightIcon, EyeIcon, EyeSlashIcon, MagnifyingGlassIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { directoryCache, isFreshDirectory, subcategories, subSubcategories } from '~/utils/directoryCache.js'
import { canWarmBranches, observeMobileBranches } from '~/utils/mobileBranches.js'
import HomeSlider from '~/components/HomeSlider.vue'

const route = useRoute()
const { t, locale, localePath, categoryName, field } = useStorefrontLocale()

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
  Products_Brands_Name?: string;
  Products_Brands_Name_Ar?: string | null;
  Brands_Image_Path?: string | null;
}

const hideBanner = ref(false)
const viewMode = ref<'grid' | 'list' | 'pie'>('grid')
const views = [
  { name: 'grid', label: 'home.gridView', icon: Squares2X2Icon },
  { name: 'list', label: 'home.listView', icon: ListBulletIcon },
  { name: 'pie', label: 'home.pieView', icon: ChartPieIcon },
] as const
const showingBrands = computed(() => route.query.section === 'brand')
const [departmentData, brandData] = await Promise.all([
  useAsyncData('storefront-home-departments', async () => {
    const { data } = await $axios.get('/api/productdepartment')
    return { items: (data || []) as ProductDepartment[], loadedAt: Date.now() }
  }, { getCachedData: directoryCache }),
  useAsyncData('storefront-home-brands', async () => {
    const { data } = await $axios.get('/api/productbrand')
    return { items: (data || []) as ProductBrand[], loadedAt: Date.now() }
  }, { immediate: showingBrands.value, getCachedData: directoryCache }),
])

// Brands shares the home route. Only load that directory when someone opens it.
watch(showingBrands, (visible) => {
  if (visible && brandData.status.value !== 'pending' && !isFreshDirectory(brandData.data.value)) {
    void brandData.execute()
  }
})
const taxonomyError = computed(() => (showingBrands.value ? brandData : departmentData).error.value)
const refreshTaxonomy = () => (showingBrands.value ? brandData : departmentData).refresh()
const departments = computed<ProductDepartment[]>(() => departmentData.data.value?.items ?? [])
const brandFilter = ref('')
const productBrands = computed(() => {
  const brands: ProductBrand[] = brandData.data.value?.items ?? []
  const order = new Intl.Collator(locale.value, { sensitivity: 'base', numeric: true })
  return brands.map(brand => {
    const name = field(brand, ['Products_Brands_Name', 'Brand_Name', 'name'])
    const label = /^[.\s]+$/.test(name) ? brand.Products_Brands_Name?.trim() : name
    return { ...brand, label: label || brand.Brand_Name || brand.name || '' }
  }).sort((a, b) => order.compare(a.label, b.label))
})
const matchingBrands = computed(() => {
  const query = brandFilter.value.trim().toLowerCase()
  if (!query) return productBrands.value
  return productBrands.value.filter(brand =>
    [brand.label, brand.Products_Brands_Name, brand.Brand_Name, brand.name]
      .some(name => typeof name === 'string' && name.toLowerCase().includes(query)),
  )
})

const siteUrl = computed(() => String(config.public.siteUrl || ''))

useHead(() => {
  const title = locale.value === 'ar'
    ? 'المستلزمات الصناعية والأدوات في عُمان'
    : 'Industrial Supplies & Equipment in Oman'
  const description = locale.value === 'ar'
    ? 'تسوّق المستلزمات الصناعية والأدوات وقطع الغيار والمعدات من مركز المستلزمات الصناعية في سلطنة عُمان.'
    : 'Shop industrial supplies, tools, parts and equipment from Industrial Supplies Center LLC in Oman.'
  const canonical = canonicalUrl(siteUrl.value, localePath('/'))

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
      ...socialImageMeta(siteUrl.value, locale.value),
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: seoTitle(title) },
      { name: 'twitter:description', content: description },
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

let intentTimer: ReturnType<typeof setTimeout> | undefined
function cancelIntent() {
  clearTimeout(intentTimer)
  intentTimer = undefined
}

function prepareBranch(item: any, delay = 120) {
  cancelIntent()
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean, effectiveType?: string } }).connection
  if (!canWarmBranches(connection)) return
  const id = categoryId(String(item.id))
  if (!id) return
  const level = activePieLevel.value
  // Ignore a pointer crossing several cards. Only warm the branch being considered.
  intentTimer = setTimeout(() => {
    const task = level === 'department' ? subcategories($axios, id)
      : level === 'subDepartment' ? subSubcategories($axios, id)
      : preloadRouteComponents(itemLocation(item).path, router)
    void task.catch(() => { /* Normal navigation will retry. */ })
  }, delay)
}

let requestVersion = 0
onBeforeUnmount(() => {
  cancelIntent()
  requestVersion++
})

async function loadCategories() {
  cancelIntent()
  const version = ++requestVersion
  const dept = selectedDepartment.value
  const sub = selectedSubCategory.value
  hovered.value = null
  loadError.value = false
  loadingCategories.value = Boolean(dept)
  subCategories.value = []
  subSubCategories.value = []
  if (!dept) return

  try {
    // Both IDs are already in deep links and history entries.
    const [children, leaves] = await Promise.all([
      subcategories($axios, dept),
      sub ? subSubcategories($axios, sub) : [],
    ])
    if (version !== requestVersion) return
    subCategories.value = children
    subSubCategories.value = leaves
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


const levelItems = computed(() => {
  if (activePieLevel.value === 'department') return departments.value ?? []
  if (activePieLevel.value === 'subDepartment') return subCategories.value ?? []
  return subSubCategories.value ?? []
})

// Retain a parent's filter when returning, without applying it to the next level.
const filtersByPath = ref<Record<string, string>>({})
const levelPath = computed(() => [selectedDepartment.value, selectedSubCategory.value].join('/'))
const filterInput = ref<HTMLInputElement>()
const nameFilter = computed({
  get: () => filtersByPath.value[levelPath.value] || '',
  set: (value: string) => { filtersByPath.value[levelPath.value] = value },
})
// Keep the printed catalogue position stable while the buyer filters a level.
const cataloguePosition = computed(() => new Map(
  levelItems.value.map((item, index) => [item.id, String(index + 1).padStart(2, '0')] as const),
))

const categoryItems = computed(() => {
  const query = nameFilter.value.trim().toLowerCase()
  if (!query) return levelItems.value
  return levelItems.value.filter(item => getItemName(item).toLowerCase().includes(query))
})
watch(nameFilter, () => { hovered.value = null })

const branchGrid = ref<HTMLElement>()
const warmed = new Set<number>()
watch(levelPath, () => warmed.clear())
watch([branchGrid, categoryItems, activePieLevel], ([grid, , level], _, onCleanup) => {
  if (!grid || level === 'subSubDepartment') return
  const load = level === 'department' ? subcategories : subSubcategories
  const stop = observeMobileBranches(grid, warmed, (id: number) => load($axios, id))
  if (stop) onCleanup(stop)
}, { flush: 'post' })

function clearFilter() {
  nameFilter.value = ''
  filterInput.value?.focus()
}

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
    // A full SVG arc with coinciding endpoints disappears when filtering to one result.
    const end = n === 1 ? 359.999 : (i + 1) * step - gap / 2
    return {
      item: it,
      id: it?.id ?? `${activePieLevel.value}-${i}`,
      label: getItemName(it),
      d: arcPath(cx, cy, rOuter, rInner, start, end),
      color: palette[i % palette.length],
    }
  })
})

// Department records can have numeric IDs while deeper levels use strings.
const selectedDepartmentName = computed(() => {
  return categoryName(departments.value.find(d => Number(d.id) === selectedDepartment.value)) || ''
})

const selectedSubCategoryName = computed(() => {
  return categoryName(subCategories.value.find(s => Number(s.id) === selectedSubCategory.value)) || ''
})

const crumbs = computed(() => {
  const links = [{ label: t('home.departments'), to: categoryLocation() }]
  if (selectedSubCategory.value && selectedDepartment.value && selectedDepartmentName.value) {
    links.push({ label: selectedDepartmentName.value, to: categoryLocation(selectedDepartment.value) })
  }
  return links
})
</script>

<template>
  <main class="store-frame directory pb-14">
    <HomeSlider v-if="atTop && !hideBanner" class="directory-banner" />

    <section v-if="taxonomyError" role="alert" class="my-6 rounded-xl border bg-white p-6 text-center">
      <p>{{ t('home.loadError') }}</p>
      <button type="button" class="mt-3 rounded-lg bg-[#2f5fb6] px-5 py-3 text-white" @click="refreshTaxonomy()">{{ t('common.retry') }}</button>
    </section>

    <section v-else-if="showingBrands" id="brand">
      <div class="directory-toolbar">
        <div class="directory-title">
          <h1>{{ t('home.ourBrands') }}</h1>
          <span class="directory-count" role="status">
            {{ brandFilter.trim() ? matchingBrands.length + ' / ' : '' }}{{ productBrands.length }}
          </span>
        </div>
        <label class="directory-filter">
          <MagnifyingGlassIcon class="size-5 shrink-0 text-slate-500" aria-hidden="true" />
          <input v-model="brandFilter" type="search" :placeholder="t('home.filterBrands')"
            :aria-label="t('home.filterBrands')" autocomplete="off" @keydown.esc="brandFilter = ''" />
        </label>
      </div>
      <p v-if="brandData.status.value === 'pending'" role="status" class="py-12 text-center text-slate-600">{{ t('common.loading') }}</p>
      <ul v-else-if="matchingBrands.length" class="directory-grid">
        <li v-for="brand in matchingBrands" :key="brand.id" class="brand-item">
          <StorefrontImage v-if="brand.Brands_Image_Path?.trim()" :src="imageSrc(brand.Brands_Image_Path)"
            alt="" :width="128" :height="128" sizes="64px" class="size-16 shrink-0 object-contain" />
          <bdi>{{ brand.label }}</bdi>
        </li>
      </ul>
      <p v-else role="status" class="py-12 text-center text-slate-600">{{ t('home.noBrands') }}</p>
    </section>

    <section v-else id="categories" :aria-busy="loadingCategories">
      <nav v-if="selectedDepartment" class="directory-trail" :aria-label="t('home.categoryPath')">
        <NuxtLink :to="backLocation" class="directory-back">
          <ChevronRightIcon class="size-4 rotate-180 rtl:rotate-0" aria-hidden="true" />
          {{ t('common.back') }}
        </NuxtLink>
        <template v-for="(crumb, index) in crumbs" :key="index">
          <NuxtLink :to="crumb.to">{{ crumb.label }}</NuxtLink>
          <ChevronRightIcon v-if="index < crumbs.length - 1" class="size-4 shrink-0 text-slate-400 rtl:rotate-180" aria-hidden="true" />
        </template>
        <span aria-current="page" class="sr-only">{{ activePieTitle }}</span>
      </nav>

      <div class="directory-toolbar" :class="{ nested: !atTop }">
        <div class="directory-title">
          <h1>{{ atTop ? t('home.shopByCategory') : activePieTitle }}</h1>
          <span v-if="!loadingCategories && !loadError" class="directory-count" role="status">
            {{ nameFilter.trim() ? categoryItems.length + ' / ' : '' }}{{ levelItems.length }}
          </span>
        </div>
        <div v-if="levelItems.length && !loadingCategories && !loadError" class="directory-filter">
          <MagnifyingGlassIcon class="size-5 shrink-0 text-slate-500" aria-hidden="true" />
          <input ref="filterInput" v-model="nameFilter" type="text" :placeholder="t('home.filterLevel')"
            :aria-label="t('home.filterLevel')" autocomplete="off" @keydown.esc="clearFilter" />
          <button v-if="nameFilter" type="button" @click="clearFilter" :aria-label="t('common.clearAll')">
            <XMarkIcon class="size-5" aria-hidden="true" />
          </button>
        </div>
        <div class="directory-views">
          <button v-for="view in views" :key="view.name" type="button" :aria-label="t(view.label)" :title="t(view.label)"
            :aria-pressed="viewMode === view.name" @click="viewMode = view.name">
            <component :is="view.icon" class="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div v-if="loadError" role="alert" class="my-6 rounded-xl border bg-white p-6 text-center">
        <p>{{ t('home.loadError') }}</p>
        <button type="button" class="mt-3 rounded-lg bg-[#2f5fb6] px-5 py-3 text-white" @click="loadCategories">{{ t('common.retry') }}</button>
      </div>
      <p v-else-if="loadingCategories" role="status" class="py-12 text-center text-slate-600">{{ t('common.loading') }}</p>
      <div v-else-if="!categoryItems.length && nameFilter.trim()" class="py-12 text-center text-slate-600">
        <p role="status">{{ t('home.noMatches') }}</p>
        <button type="button" class="mt-2 min-h-11 font-semibold text-blue-700 underline" @click="clearFilter">
          {{ t('common.clearAll') }}
        </button>
      </div>
      <p v-else-if="!categoryItems.length" class="py-12 text-center text-slate-600">{{ pieEmptyMessage }}</p>
      <div v-else-if="viewMode === 'pie'" class="w-full py-5">
        <div class="relative overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200">
          <span class="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#2F5FB6] via-[#07B6C6] to-emerald-500"></span>

          <div class="p-4 sm:p-5 lg:p-6">
            <div class="grid gap-6 lg:grid-cols-[minmax(280px,420px)_1fr] lg:items-center">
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
                    ]" role="button" :aria-label="s.label" tabindex="0" @keydown.space.prevent="onSliceClick(s.item)" @mouseenter="hovered = i; prepareBranch(s.item)" @mouseleave="hovered = null; cancelIntent()"
                    @focus="hovered = i; prepareBranch(s.item)" @blur="hovered = null; cancelIntent()" @click="onSliceClick(s.item)"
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

                <TransitionGroup v-else name="pie-list" tag="div" class="grid min-w-0 gap-2 sm:grid-cols-2 2xl:grid-cols-3">
                  <button v-for="(s, i) in slices" :key="`list-${activePieLevel}-${s.id}`" type="button"
                    @mouseenter="hovered = i; prepareBranch(s.item)" @mouseleave="hovered = null; cancelIntent()" @focus="hovered = i; prepareBranch(s.item)" @blur="hovered = null; cancelIntent()"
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


      <div v-else ref="branchGrid" :class="viewMode === 'grid' ? 'directory-grid' : 'directory-list'">
        <NuxtLink v-for="(item, index) in categoryItems" :key="item.id" :to="itemLocation(item)"
          class="directory-item" :prefetch="false" :data-branch-id="item.id"
          @pointerdown="$event.pointerType === 'touch' && prepareBranch(item, 55)" @pointercancel="cancelIntent"
          @mouseenter="prepareBranch(item)" @mouseleave="cancelIntent"
          @focus="prepareBranch(item)" @blur="cancelIntent">
          <div class="directory-image">
            <span v-if="viewMode === 'grid'" aria-hidden="true" class="isc-index" :data-position="cataloguePosition.get(item.id)" />
            <StorefrontImage :src="imageSrc(getItemImage(item))" alt="" :loading="index < 2 ? 'eager' : 'lazy'"
              :fetchpriority="!atTop && index < 2 ? 'high' : 'auto'"
              :sizes="viewMode === 'grid' ? '50vw sm:33vw md:25vw lg:240px xl:300px' : '72px'"
              :width="400" :height="400" class="size-full" />
          </div>
          <div class="directory-caption">
            <span>{{ getItemName(item) }}</span>
            <ArrowRightIcon aria-hidden="true" class="size-[1.1em] shrink-0 text-[#225cc1] rtl:rotate-180" />
          </div>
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
.directory {
  --gap: clamp(0.875rem, 1.08vw, 1.65rem);
  --outline: #dbe2ed;
  --control: clamp(2.875rem, 2.65vw, 3.625rem);
  padding-top: clamp(1rem, 1.45vw, 2.25rem);
  --edge: clamp(0.75rem, 2.5vw, 5rem);
  color: #10223e;
}
.directory-banner {
  margin-bottom: clamp(1.25rem, 1.9vw, 2.125rem);
  border-radius: 0;
}
#categories { scroll-margin-top: 2rem; }
.directory-toolbar, .directory-trail, .directory-title, .directory-caption, .directory-back,
.directory-filter, .directory-views { display: flex; align-items: center; }
.directory-trail {
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1rem;
  font-weight: 550;
  font-size: var(--store-type, 0.95rem);
  color: #2155a8;
}
.directory-trail a { padding-block: 0.55rem; }
.directory-trail a:hover { text-decoration: underline; }
.directory-back { gap: 0.25rem; padding-inline-end: 1rem; margin-inline-end: 0.5rem; border-inline-end: 1px solid #cad3e0; }
.directory-toolbar { flex-wrap: wrap; gap: 0.875rem; margin-bottom: clamp(1rem, 1.3vw, 2rem); }
.directory-title { gap: 0.8rem; margin-inline-end: auto; min-width: 0; }
.directory-title h1 { font-size: clamp(1.625rem, 1.95vw, 2.875rem); font-weight: 750; line-height: 1.2; text-wrap: balance; }
.directory-title h1:dir(ltr) { letter-spacing: -0.025em; }
.directory-count { flex: none; padding: 0.2em 0.58em; background: #e5edf9; color: #214e93; font-size: clamp(0.88rem, 0.8vw, 1.125rem); font-weight: 650; border-radius: 0.45em; }
.directory-filter, .directory-views { height: var(--control); border-radius: 0.6rem; background: white; border: 1px solid #cdd7e6; }
.directory-filter { width: clamp(15rem, 21vw, 29rem); padding-inline-start: 0.875rem; gap: 0.625rem; }
.directory-filter:focus-within { border-color: #205cc5; box-shadow: 0 0 0 2px #2265be24; }
.directory-filter input { min-width: 0; flex: 1; height: 100%; outline: none; font-size: clamp(1rem, 0.75vw, 1.25rem); }
.directory-filter input::placeholder { color: #61718a; }
.directory-views { padding: 3px; gap: 2px; }
.directory-views button, .directory-filter button { height: 100%; width: calc(var(--control) - 4px); display: grid; place-items: center; border-radius: 0.4rem; color: #455873; }
.directory-views button:hover, .directory-filter button:hover { background: #eef4fc; }
.directory-views button[aria-pressed="true"] { background: #205cc5; color: white; }
.directory-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(clamp(14rem, 16.7vw, 19.5rem), 1fr));
  gap: var(--gap);
}
.brand-item {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  padding: 1rem;
  min-height: 6.25rem;
  border: 1px solid var(--outline);
  border-radius: 0.75rem;
  background: white;
  text-align: center;
  font-size: clamp(1rem, 0.95vw, 1.25rem);
  font-weight: 650;
  overflow-wrap: anywhere;
}
.directory-item {
  display: flex;
  min-width: 0;
  overflow: hidden;
  border-radius: 0.75rem;
  background: white;
  border: 1px solid var(--outline);
  box-shadow: 0 2px 3px #132a4b05;
  font-size: clamp(0.95rem, 0.85vw, 1.125rem);
  font-weight: 650;
  line-height: 1.34;
  transition: border-color .18s, box-shadow .18s;
}
.directory-grid .directory-item { flex-direction: column; }
.directory-grid .directory-image { flex: none; min-width: 0; margin: 0; aspect-ratio: 1.43; }
.directory-grid .directory-caption { align-items: flex-start; justify-content: space-between; text-align: start; }
.directory-image { overflow: hidden; }
.directory-image :deep(img) { display: block; width: 100%; height: 100%; object-fit: cover; }
.directory-grid .directory-image :deep(img),
.directory-image :deep(img[src*="placeholder"]) { object-fit: contain; }
.directory-image :deep(img[src*="placeholder"]) { padding: 8%; }
.directory-caption { flex: 1; justify-content: space-between; gap: 0.3em; padding: 0.8em; min-height: 4.2em; }
.directory-caption span { overflow-wrap: anywhere; }
.directory-caption svg { stroke-width: 2.25; }
.directory-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(26rem, 100%), 1fr)); gap: 0.75rem; }
.directory-list .directory-item { align-items: center; padding-inline-start: 0.5rem; padding-block: 0.45rem; }
.directory-list .directory-image { background: #edf1f7; flex: none; width: 4rem; height: 4rem; border-radius: 0.4rem; }
.directory-item:hover, .directory-item:focus-visible { color: #194fae; border-color: #7da8e3; box-shadow: 0 5px 16px #103e7712; }
@media (prefers-reduced-motion: no-preference) {
  .directory-list .directory-image :deep(img) { transition: transform 0.24s ease-out; }
  .directory-list .directory-item:hover .directory-image :deep(img) { transform: scale(1.035); }
}
@media (max-width: 49.99rem) {
  .directory-title { width: 100%; }
  .directory-title h1 { min-width: 0; }
  .directory-toolbar { gap: 0.75rem; }
  .directory-filter { width: auto; flex: 1; min-width: 0; }
  .directory-views { margin-inline-start: auto; }
}
@media (max-width: 39.99rem) {
  .directory-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.7rem; }
  .directory-grid .directory-image { aspect-ratio: 1.12; }
  .brand-item { flex-direction: column; padding: 0.75rem; font-size: 0.9rem; }
  .directory-title h1 { font-size: 1.35rem; }
  .directory-item { font-size: 0.875rem; border-radius: 0.625rem; }
  .directory-caption { padding: 0.7rem; gap: 0.2rem; }
  .directory-filter { padding-inline-start: 0.625rem; gap: 0.375rem; }
  .directory-trail { gap: 0.375rem; font-size: 0.875rem; }
}
@media (max-width: 26rem) {
  .directory-filter { flex-basis: 100%; }
  .directory-title { grid-column: 1 / -1; }
  .directory-toolbar { display: grid; grid-template-columns: minmax(0, 1fr) auto; }
  .directory-views { grid-column: 2; grid-row: 2; }
  .directory-filter { grid-column: 1; width: 100%; }
  .directory-title h1 { font-size: 1.3rem; }
  .directory-title { flex-wrap: nowrap; }
  #brand .directory-filter { grid-column: 1 / -1; }
  .directory-toolbar.nested .directory-filter { grid-column: 1; padding-inline-start: 0.5rem; }


}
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
