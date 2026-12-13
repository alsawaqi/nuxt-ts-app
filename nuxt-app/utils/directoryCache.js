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
