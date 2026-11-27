const CACHE = 'linux-cards-v1'
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    await cache.addAll(['./', './manifest.webmanifest', './.vite/manifest.json'])
    const manifest = await (await cache.match('./.vite/manifest.json')).json()
    const files = new Set(['./'])
    for (const entry of Object.values(manifest)) {
      if (entry.file) files.add(`./${entry.file}`)
      for (const file of entry.css ?? []) files.add(`./${file}`)
      for (const file of entry.assets ?? []) files.add(`./${file}`)
    }
    await cache.addAll([...files])
  })())
  self.skipWaiting()
})
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))))
  self.clients.claim()
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  event.respondWith(caches.match(request).then((cached) => {
    if (cached) return cached
    return fetch(request).then((response) => {
      if (response.ok) void caches.open(CACHE).then((cache) => cache.put(request, response.clone()))
      return response
    }).catch(() => caches.match('./'))
  }))
})
