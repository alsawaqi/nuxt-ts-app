import { computed, reactive, ref } from 'vue'
import { isAxiosError, type AxiosInstance } from 'axios'
import { createLatestRequestGate } from '../utils/latestRequestGate.js'

type Option = { id: number } & Record<string, unknown>
type Parent = 'country' | 'region' | 'district'

const emptyForm = () => ({
  Country_Id: '' as number | string,
  Region_Id: '' as number | string,
  District_Id: '' as number | string,
  City_Id: '' as number | string,
  Contact_Person_Name: '',
  Telephone_Country_Code: '+968',
  Telephone: '',
  Title_Id: '' as number | string,
  Remarks: '',
  Email: '',
})

export function useShippingAddress(api: AxiosInstance) {
  const form = reactive(emptyForm())
  const countries = ref<Option[]>([])
  const titles = ref<Option[]>([])
  const regions = ref<Option[]>([])
  const districts = ref<Option[]>([])
  const cities = ref<Option[]>([])
  const loadingOptions = ref(false)
  const failedLookup = ref<Parent | 'initial' | null>(null)
  const lookupFailed = computed(() => failedLookup.value !== null)
  const submitting = ref(false)
  const addressError = ref('')
  const gate = createLatestRequestGate()

  async function options(path: string) {
    const { data } = await api.get<Option[]>(path)
    if (!Array.isArray(data)) throw new Error('Invalid address options')
    return data
  }

  async function loadAddressOptions() {
    if (loadingOptions.value) return
    failedLookup.value = null
    loadingOptions.value = true
    try {
      const [countryList, titleList] = await Promise.all([options('/api/countries'), options('/api/titles')])
      countries.value = countryList
      titles.value = titleList
    } catch {
      failedLookup.value = 'initial'
    } finally {
      loadingOptions.value = false
    }
  }

  // Changing any ancestor invalidates every outstanding child request, even on clear.
  async function loadChildren(parent: Parent) {
    const request = gate.begin()
    if (parent === 'country') {
      regions.value = []
      form.Region_Id = ''
    }
    if (parent !== 'district') {
      districts.value = []
      form.District_Id = ''
    }
    cities.value = []
    form.City_Id = ''
    const [id, path, target] = ({
      country: [form.Country_Id, '/api/regions/by-country/', regions],
      region: [form.Region_Id, '/api/districts/by-region/', districts],
      district: [form.District_Id, '/api/cities/by-district/', cities],
    } as const)[parent]
    failedLookup.value = null
    loadingOptions.value = Boolean(id)
    if (!id) return
    try {
      const values = await options(path + encodeURIComponent(id))
      if (gate.isCurrent(request)) target.value = values
    } catch {
      if (gate.isCurrent(request)) failedLookup.value = parent
    } finally {
      if (gate.isCurrent(request)) loadingOptions.value = false
    }
  }

  function retryLookup() {
    const failed = failedLookup.value
    if (failed === 'initial') return loadAddressOptions()
    if (failed) return loadChildren(failed)
  }

  async function saveAddress() {
    if (submitting.value || loadingOptions.value || lookupFailed.value) return
    submitting.value = true
    addressError.value = ''
    try {
      const { data } = await api.post('/api/contacts', {
        Country_Id: form.Country_Id || null,
        Region_Id: form.Region_Id || null,
        District_Id: form.District_Id || null,
        City_Id: form.City_Id || null,
        Contact_Person_Name: form.Contact_Person_Name || null,
        Telephone_Country_Code: form.Telephone_Country_Code || null,
        Telephone: form.Telephone.replace(/\D/g, '') || null,
        Title_Id: form.Title_Id ? Number(form.Title_Id) : null,
        Remarks: form.Remarks || null,
        Email: form.Email || null,
        Type: 'shipping',
      })
      Object.assign(form, emptyForm())
      regions.value = []
      districts.value = []
      cities.value = []
      return { id: Number(data?.data?.id) || null }
    } catch (error) {
      // Only show translated field guidance. Server messages can contain internal details.
      const errors = isAxiosError(error) && error.response?.status === 422
        ? error.response.data?.errors : null
      addressError.value = errors?.Telephone || errors?.Telephone_Country_Code
        ? 'addresses.phoneError'
        : errors?.Title_Id ? 'addresses.titleError' : 'addresses.saveError'
    } finally {
      submitting.value = false
    }
  }

  return {
    form, countries, regions, districts, cities, titles,
    loadingOptions, lookupFailed, loadAddressOptions, loadChildren, retryLookup,
    addressError, submitting, saveAddress,
  }
}
