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
    <div className="max-w-3xl">
      <section className="mb-6 rounded-lg border border-purple-500/20 bg-slate-800/50 p-4">
        <h2 className="font-semibold text-purple-100">Bộ nhớ phim</h2>
        <p className="mt-1 text-sm text-purple-200/70">Xóa dữ liệu phim đã tải, không ảnh hưởng lịch sử xem.</p>
        <button type="button" disabled={clearing} onClick={clearCache} className="mt-3 rounded border border-purple-500/50 px-3 py-2 text-sm text-purple-100 hover:bg-purple-500/20 disabled:opacity-50">
          {clearing ? 'Đang xóa…' : 'Xóa cache phim'}
        </button>
        {cacheMessage && <p role="status" className="mt-2 text-sm text-purple-200">{cacheMessage}</p>}
      </section>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Lịch sử xem</h1>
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
