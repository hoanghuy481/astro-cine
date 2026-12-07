import { useState } from 'react'
import { useAddons } from '../lib/store'
import { fetchManifest } from '../lib/stremio'

const CINEMETA = 'https://v3-cinemeta.strem.io/manifest.json'

export default function Addons() {
  const { addons, install, remove } = useAddons()
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const add = async (input: string) => {
    setBusy(true)
    setError('')
    try {
      install(await fetchManifest(input))
      setUrl('')
    } catch (e) {
      setError(`Không cài được add-on: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-semibold text-white">Add-on</h1>
      <form
        className="mt-4 flex flex-col sm:flex-row gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (url.trim()) add(url)
        }}
      >
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Dán link manifest.json hoặc stremio://…"
          className="flex-1 rounded border border-purple-500/30 bg-slate-700/50 px-3 py-2 text-white placeholder-purple-200/40 focus:border-purple-500 focus:bg-slate-700 outline-none transition-colors"
        />
        <button disabled={busy} className="rounded bg-gradient-to-r from-purple-500 to-pink-500 px-4 py-2 font-medium text-white hover:shadow-lg hover:shadow-purple-500/50 disabled:opacity-50 transition-all">
          {busy ? 'Đang cài…' : 'Cài đặt'}
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      {!addons.some((a) => a.manifest.id === 'com.linvo.cinemeta') && (
        <button className="mt-3 text-sm text-purple-400 hover:text-purple-300 transition-colors" onClick={() => add(CINEMETA)}>
          Cài Cinemeta (danh mục và thông tin phim)
        </button>
      )}
      <ul className="mt-8 space-y-3">
        {addons.map(({ manifest }) => (
          <li key={manifest.id} className="flex items-start gap-4 rounded-lg border border-purple-500/30 bg-slate-800/50 p-4 hover:border-purple-500/60 transition-colors">
            {manifest.logo && <img src={manifest.logo} alt="" className="h-12 w-12 rounded object-contain" />}
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-white">
                {manifest.name} <span className="text-sm font-normal text-purple-200/60">{manifest.version}</span>
              </p>
              {manifest.description && <p className="mt-1 text-sm text-purple-200/70">{manifest.description}</p>}
              <p className="mt-2 text-xs text-purple-200/60">
                Cung cấp: {manifest.resources.map((r) => (typeof r === 'string' ? r : r.name)).join(', ')}
              </p>
            </div>
            <button className="text-sm text-purple-200/60 hover:text-red-400 transition-colors" onClick={() => remove(manifest.id)}>
              Gỡ
            </button>
          </li>
        ))}
      </ul>
      {!addons.length && <p className="mt-8 text-purple-200/60">Chưa cài add-on nào.</p>}
    </div>
  )
}
