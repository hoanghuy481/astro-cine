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
    <div className="mx-auto max-w-4xl">
      <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-purple-300">Astro Cine</p>
      <h1 className="text-3xl font-bold text-white">Add-on</h1>
      <p className="mt-2 text-sm text-slate-400">Quản lý danh mục, nguồn phát và phụ đề của bạn.</p>
      <form
        className="mt-6 flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault()
          if (url.trim()) add(url)
        }}
      >
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Dán link manifest.json hoặc stremio://…"
          aria-label="Đường dẫn add-on"
          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0d0e15] px-4 py-3 text-white outline-none placeholder:text-slate-500 focus:border-purple-400/70"
        />
        <button disabled={busy} className="rounded-lg bg-gradient-to-r from-purple-600 to-pink-600 px-5 py-3 font-semibold text-white hover:from-purple-700 hover:to-pink-700 disabled:opacity-50">
          {busy ? 'Đang cài…' : 'Cài đặt'}
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      {!addons.some((a) => a.manifest.id === 'com.linvo.cinemeta') && (
        <button className="mt-3 text-sm text-purple-300 hover:text-purple-200" onClick={() => add(CINEMETA)}>
          Cài Cinemeta (danh mục và thông tin phim)
        </button>
      )}
      <ul className="mt-8 space-y-3">
        {addons.map(({ manifest }) => (
          <li key={manifest.id} className="flex items-start gap-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
            {manifest.logo && <img src={manifest.logo} alt="" className="h-12 w-12 rounded object-contain" />}
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-white">
                {manifest.name} <span className="text-sm font-normal text-slate-400">{manifest.version}</span>
              </p>
              {manifest.description && <p className="mt-1 text-sm text-slate-300 [overflow-wrap:anywhere]">{manifest.description}</p>}
              <p className="mt-2 text-xs text-slate-400">
                Cung cấp: {manifest.resources.map((r) => (typeof r === 'string' ? r : r.name)).join(', ')}
              </p>
            </div>
            <button className="text-sm text-slate-400 transition-colors hover:text-red-400" onClick={() => remove(manifest.id)}>
              Gỡ
            </button>
          </li>
        ))}
      </ul>
      {!addons.length && <p className="mt-8 text-slate-400">Chưa cài add-on nào.</p>}
    </div>
  )
}
