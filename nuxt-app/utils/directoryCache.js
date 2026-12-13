// Reuse public navigation data only within this Nuxt app. Explicit retries always fetch.
export function isFreshDirectory(entry) {
  const age = Date.now() - entry?.loadedAt
  return age >= 0 && age < 60_000
}

export function directoryCache(key, app, context) {
  if (context.cause !== 'initial') return
  const entry = app.payload.data[key]
  if (app.isHydrating || isFreshDirectory(entry)) return entry
}

// Each Nuxt app creates its own Axios instance, including on the server.
// Share only public child lists between the directory and the listing breadcrumbs.
const branchesByClient = new WeakMap()
const branchLimit = 32

function readBranch(client, path) {
  let branches = branchesByClient.get(client)
  if (!branches) {
    branches = new Map()
    branchesByClient.set(client, branches)
  }
  const existing = branches.get(path)
  if (existing && (existing.loadedAt === null || isFreshDirectory(existing))) {
    return existing.request
  }

  // A click can join an in-flight hover request. Failed requests must remain retryable.
  const entry = { loadedAt: null }
  entry.request = client.get(path, { timeout: 12000 }).then(({ data }) => {
    if (!Array.isArray(data)) throw new Error('Invalid category list')
    entry.loadedAt = Date.now()
    return data
  }).catch(error => {
    if (branches.get(path) === entry) branches.delete(path)
    throw error
  })
  branches.delete(path)
  branches.set(path, entry)
  if (branches.size > branchLimit) branches.delete(branches.keys().next().value)
  return entry.request
}

export function subcategories(client, departmentId) {
  return readBranch(client, `/api/categories/${departmentId}/subcategories`)
}

export function subSubcategories(client, subcategoryId) {
  return readBranch(client, `/api/subcategories/${subcategoryId}/subsubcategories`)
}
