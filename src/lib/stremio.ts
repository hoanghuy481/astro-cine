export type Resource = string | { name: string; types?: string[]; idPrefixes?: string[] }

export type Catalog = {
  type: string
  id: string
  name?: string
  extra?: { name: string; isRequired?: boolean }[]
}

export type Manifest = {
  id: string
  name: string
  version?: string
  description?: string
  logo?: string
  types?: string[]
  idPrefixes?: string[]
  resources: Resource[]
  catalogs?: Catalog[]
}

export type Addon = { base: string; manifest: Manifest }

export type Preview = { id: string; type: string; name: string; poster?: string; releaseInfo?: string }

export type Video = { id: string; title?: string; name?: string; season?: number; episode?: number }

export type Meta = Preview & {
  description?: string
  background?: string
  runtime?: string
  genres?: string[]
  videos?: Video[]
}

export type Stream = {
  name?: string
  title?: string
  description?: string
  url?: string
  infoHash?: string
  fileIdx?: number
  sources?: string[]
}

export type Subtitle = {
  lang: string
  url: string
  name: string
}

export type AddonStream = Stream & { addon: string }

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

export async function fetchManifest(input: string): Promise<Addon> {
  const url = input.trim().replace(/^stremio:\/\//, 'https://')
  const manifestUrl = url.endsWith('/manifest.json') ? url : `${url.replace(/\/$/, '')}/manifest.json`
  const manifest = await getJson<Manifest>(manifestUrl)
  if (!manifest.id || !manifest.name || !Array.isArray(manifest.resources)) throw new Error('Không phải add-on hợp lệ')
  return { base: manifestUrl.slice(0, -'/manifest.json'.length), manifest }
}

export function supports(addon: Addon, resource: string, type: string, id: string) {
  const r = addon.manifest.resources.find((x) => (typeof x === 'string' ? x : x.name) === resource)
  if (!r) return false
  const types = (typeof r === 'object' && r.types) || addon.manifest.types
  const prefixes = (typeof r === 'object' && r.idPrefixes) || addon.manifest.idPrefixes
  return (!types || types.includes(type)) && (!prefixes || prefixes.some((p) => id.startsWith(p)))
}

export const isBrowsable = (c: Catalog) => !c.extra?.some((e) => e.isRequired)
export const isSearchable = (c: Catalog) => !!c.extra?.some((e) => e.name === 'search')

export async function fetchCatalog(addon: Addon, catalog: Catalog, search?: string) {
  const extra = search ? `/search=${encodeURIComponent(search)}` : ''
  const { metas } = await getJson<{ metas: Preview[] }>(`${addon.base}/catalog/${catalog.type}/${catalog.id}${extra}.json`)
  return metas
}

export async function fetchMeta(addons: Addon[], type: string, id: string): Promise<Meta> {
  for (const addon of addons.filter((a) => supports(a, 'meta', type, id))) {
    try {
      const { meta } = await getJson<{ meta: Meta }>(`${addon.base}/meta/${type}/${encodeURIComponent(id)}.json`)
      if (meta) return meta
    } catch {
      /* thử add-on kế tiếp */
    }
  }
  return { id, type, name: id }
}

export async function fetchStreams(addons: Addon[], type: string, id: string): Promise<AddonStream[]> {
  const providers = addons.filter((a) => supports(a, 'stream', type, id))
  const results = await Promise.allSettled(
    providers
      .map(async (a) => {
        const { streams } = await getJson<{ streams: Stream[] }>(`${a.base}/stream/${type}/${encodeURIComponent(id)}.json`)
        return streams.map((s) => ({ ...s, addon: a.manifest.name }))
      }),
  )
  results.forEach((result, index) => {
    if (result.status === 'rejected') console.error(`[Streams] ${providers[index].manifest.name}:`, result.reason)
  })
  if (results.length && results.every((result) => result.status === 'rejected')) {
    throw new Error('Không thể tải nguồn phát từ các add-on.')
  }
  return results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])).filter((s) => s.url || s.infoHash)
}

export function streamSrc(s: Stream) {
  if (s.url) return s.url
  const params = new URLSearchParams({ infoHash: s.infoHash! })
  if (s.fileIdx != null) params.set('fileIdx', String(s.fileIdx))
  s.sources?.filter((x) => x.startsWith('tracker:')).forEach((x) => params.append('tr', x.slice(8)))
  return `/api/stream?${params}`
}

export async function fetchSubtitles(addons: Addon[], type: string, id: string): Promise<Subtitle[]> {
  const providers = addons.filter((a) => supports(a, 'subtitles', type, id))
  const results = await Promise.allSettled(
    providers
      .map(async (a) => {
        const { subtitles } = await getJson<{ subtitles: Array<{ id: string; lang: string; url: string }> }>(
          `${a.base}/subtitles/${type}/${encodeURIComponent(id)}.json`,
        )
        return subtitles.map((s) => ({
          lang: s.lang,
          url: s.url,
          name: `${s.lang} (${a.manifest.name})`,
        }))
      }),
  )
  results.forEach((result, index) => {
    if (result.status === 'rejected') console.error(`[Subtitles] ${providers[index].manifest.name}:`, result.reason)
  })
  if (results.length && results.every((result) => result.status === 'rejected')) {
    throw new Error('Không thể tải danh sách phụ đề từ các add-on.')
  }
  return results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
}

