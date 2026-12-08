import { Link } from 'react-router-dom'
import { useState } from 'react'
import { useHistory } from '../lib/store'
import { cacheRequest, type CacheResult } from '../lib/cache'

const ago = (ts: number) => {
  const m = Math.round((Date.now() - ts) / 60000)
  if (m < 1) return 'Vừa xong'
  if (m < 60) return `${m} phút trước`
  if (m < 1440) return `${Math.round(m / 60)} giờ trước`
  return `${Math.round(m / 1440)} ngày trước`
}

export default function History() {
  const { items, remove, clear } = useHistory()
  const [cacheMessage, setCacheMessage] = useState('')
  const [clearing, setClearing] = useState(false)

  const clearCache = async () => {
    setClearing(true)
    setCacheMessage('')
    try {
      const { directory } = await (await cacheRequest('status')).json() as { directory: string }
      if (!window.confirm(`Xóa cache phim trong ${directory}? Các mục cũ trong thư mục này cũng sẽ bị xóa. Phim đang xem sẽ được bỏ qua; lịch sử và add-on không bị xóa.`)) return
      const result = await (await cacheRequest('clear', { includeLegacy: true })).json() as CacheResult
      setCacheMessage(`Đã xóa ${result.deleted} mục cache; bỏ qua ${result.skipped} mục đang được bảo vệ.`)
    } catch (error) {
      console.error('[Cache] Clear failed:', error)
      setCacheMessage('Không thể xóa cache. Hãy kiểm tra máy chủ và thử lại.')
    } finally {
      setClearing(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-8">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-purple-300">Astro Cine</p>
        <h1 className="text-3xl font-bold text-white">Lịch sử xem</h1>
        <p className="mt-2 text-sm text-slate-400">Tiếp tục những bộ phim bạn đang theo dõi.</p>
      </div>
      <section className="mb-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="font-semibold text-white">Bộ nhớ phim</h2>
        <p className="mt-1 text-sm text-slate-400">Xóa dữ liệu phim đã tải, không ảnh hưởng lịch sử xem.</p>
        <button type="button" disabled={clearing} onClick={clearCache} className="mt-4 rounded-lg border border-white/20 px-4 py-2 text-sm text-slate-200 hover:bg-white/10 disabled:opacity-50">
          {clearing ? 'Đang xóa…' : 'Xóa cache phim'}
        </button>
        {cacheMessage && <p role="status" className="mt-2 text-sm text-slate-300">{cacheMessage}</p>}
      </section>
      <div className="flex items-center justify-between">
        <h2 className="border-l-4 border-purple-400 pl-3 text-xl font-bold text-white">Đã xem gần đây</h2>
        <button className="text-sm text-mute hover:text-red-400" onClick={clear}>
          Xóa tất cả
        </button>
      </div>
      {!items.length && <p className="mt-4 text-mute">Bạn chưa xem phim nào.</p>}
      <ul className="mt-4 space-y-3">
        {items.map((h) => (
          <li key={h.key} className="flex gap-4 rounded-lg border border-line bg-panel p-3">
            <Link to={`/title/${h.type}/${encodeURIComponent(h.id)}?v=${encodeURIComponent(h.videoId)}`} className="flex min-w-0 flex-1 gap-4">
              <div className="h-24 w-16 shrink-0 overflow-hidden rounded bg-ink">
                {h.poster && <img src={h.poster} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1 self-center">
                <p className="truncate font-medium">{h.name}</p>
                {h.season != null && (
                  <p className="text-sm text-mute">
                    Mùa {h.season}, tập {h.episode}
                  </p>
                )}
                <div className="mt-2 h-1 rounded bg-line">
                  <div className="h-1 rounded bg-lamp" style={{ width: `${Math.min(100, (h.position / h.duration) * 100)}%` }} />
                </div>
                <p className="mt-1 text-xs text-mute">{ago(h.updatedAt)}</p>
              </div>
            </Link>
            <button className="self-start text-sm text-mute hover:text-red-400" onClick={() => remove(h.key)}>
              Xóa
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
