export type CacheResult = { deleted: number; skipped: number; errors: string[] }

export async function cacheRequest(path: string, body?: object, keepalive = false): Promise<Response> {
  const response = await fetch(`/api/cache/${path}`, body ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive,
  } : undefined)
  if (!response.ok) throw new Error(`Lỗi cache (${response.status})`)
  return response
}

export function cacheId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
