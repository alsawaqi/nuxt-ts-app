// Only the exact configured public-upload origin/path may map to the read-only media mount.
export function localImageSource(source, uploadsBase) {
  if (typeof source !== 'string' || !source.trim()) return ''
  const value = source.trim()
  if (value.startsWith('/') && !value.startsWith('//')) return value
  try {
    const url = new URL(value)
    const base = new URL(uploadsBase)
    const prefix = base.pathname.replace(/\/+$/, '') + '/'
    if (url.origin !== base.origin || !url.pathname.startsWith(prefix)) return ''
    const path = decodeURIComponent(url.pathname.slice(prefix.length))
    if (!path || path.split('/').some(p => p === '..' || p === '.') || path.includes('\\')) return ''
    return '/catalog/' + path.split('/').map(encodeURIComponent).join('/')
  } catch { return '' }
}

export function hasSessionCookie(cookie = '') {
  return cookie.split(';').some(part => /^\s*(token|refresh_token)=[^;\s]+/.test(part))
}

// Product details, cart rows and saved orders use different image shapes.
export function cartImagePath(item) {
  const photos = Array.isArray(item?.images) ? item.images : []
  const values = [item?.image_path, item?.image, item?.Image_Path, ...photos]
  for (const value of values) {
    const path = typeof value === 'string' ? value : value?.Image_Path ?? value?.image_path
    if (typeof path === 'string' && path.trim()) return path.trim()
  }
  return ''
}

export function cartPhotoSource(item, uploadsBase) {
  const path = cartImagePath(item)
  if (!path || !uploadsBase || path.startsWith('//') || /%2f/i.test(path) || /[?#\\]/.test(path)) return ''
  try {
    const base = new URL(uploadsBase)
    const relative = path.replace(/^\/(?:storage\/|catalog\/)?/, '')
    const url = new URL(relative, base.href.replace(/\/+$/, '') + '/')
    const source = localImageSource(url.href, base.href)
    return source.startsWith('/catalog/') ? source : ''
  } catch {
    return ''
  }
}
