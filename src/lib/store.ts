import { useCallback, useEffect, useState } from 'react'
import type { Addon } from './stremio'
import { fetchManifest } from './stremio'

function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '') as T
    } catch {
      return initial
    }
  })
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value])
  return [value, setValue] as const
}

export function useAddons() {
  const [addons, setAddons] = useStored<Addon[]>('cine:addons', [])
  
  useEffect(() => {
    const initializeDefaultAddons = async () => {
      const defaultAddons = [
        // Metadata provider
        'https://v3-cinemeta.strem.io/manifest.json',
        // Torrent provider
        'https://torrentio.strem.fun/manifest.json',
        // Subtitle providers
        'https://opensubtitlesv3-pro.dexter21767.com/eyJsYW5ncyI6WyJ2aWV0bmFtZXNlIl0sInNvdXJjZSI6ImFsbCIsImFpVHJhbnNsYXRlZCI6dHJ1ZSwiYXV0b0FkanVzdG1lbnQiOmZhbHNlfQ==/manifest.json',
        'https://subsense.nepiraw.com/0gy3b5bl-%7B%22languages%22%3A%5B%22en%22%2C%22vi%22%5D%2C%22maxSubtitles%22%3A10%7D/manifest.json',
      ]
      
      for (const url of defaultAddons) {
        try {
          const addon = await fetchManifest(url)
          setAddons((all) => {
            if (!all.some((a) => a.manifest.id === addon.manifest.id)) {
              return [...all, addon]
            }
            return all
          })
        } catch (e) {
          console.error(`Failed to load default addon from ${url}:`, e)
        }
      }
    }
    
    if (addons.length === 0) {
      initializeDefaultAddons()
    }
  }, [])
  
  const install = (addon: Addon) => setAddons((all) => [...all.filter((a) => a.manifest.id !== addon.manifest.id), addon])
  const remove = (id: string) => setAddons((all) => all.filter((a) => a.manifest.id !== id))
  return { addons, install, remove }
}

export type HistoryItem = {
  key: string
  type: string
  id: string
  videoId: string
  name: string
  poster?: string
  season?: number
  episode?: number
  position: number
  duration: number
  updatedAt: number
}

export function useHistory() {
  const [items, setItems] = useStored<HistoryItem[]>('cine:history', [])
  const upsert = useCallback(
    (item: HistoryItem) => setItems((all) => [item, ...all.filter((h) => h.key !== item.key)].slice(0, 200)),
    [setItems],
  )
  const remove = (key: string) => setItems((all) => all.filter((h) => h.key !== key))
  const clear = () => setItems([])
  return { items, upsert, remove, clear }
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: Error; loading: boolean }>({ loading: true })
  useEffect(() => {
    let live = true
    setState((s) => ({ ...s, loading: true }))
    fn().then(
      (data) => live && setState({ data, loading: false }),
      (error) => live && setState({ error, loading: false }),
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}
