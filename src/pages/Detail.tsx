import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import ArtPlayer from '../components/ArtPlayer'
import { useAddons, useAsync, useHistory } from '../lib/store'
import { fetchMeta, fetchStreams, streamSrc } from '../lib/stremio'
import { ChevronLeft, ChevronRight, Play } from 'lucide-react'
import { cacheId, cacheRequest } from '../lib/cache'

export default function Detail() {
  const { type = '', id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { addons } = useAddons()
  const history = useHistory()
  const [season, setSeason] = useState<number>()
  const [chosen, setChosen] = useState<{ videoId: string; src: string; startAt: number }>()
  const [audioFix, setAudioFix] = useState(false)
  const [cacheError, setCacheError] = useState('')
  const [cacheSession] = useState(cacheId)
  const cacheVersion = useRef(0)

  const { data: meta, loading } = useAsync(() => fetchMeta(addons, type, id), [type, id, addons])

  const videos = (meta?.videos ?? []).filter((v) => v.season != null && v.episode != null)
  const isSeries = videos.length > 0
  const videoId = isSeries ? (params.get('v') ?? videos[0].id) : id
  const video = videos.find((v) => v.id === videoId)
  const seasons = [...new Set(videos.map((v) => v.season!))].sort((a, b) => a - b)
  const activeSeason = season ?? video?.season ?? seasons[0]

  const streams = useAsync(() => (meta ? fetchStreams(addons, type, videoId) : Promise.resolve([])), [meta, type, videoId, addons])

  const key = `${type}:${videoId}`
  const saveProgress = useCallback(
    (position: number, duration: number) =>
      meta &&
      history.upsert({
        key,
        type,
        id,
        videoId,
        name: meta.name,
        poster: meta.poster,
        season: video?.season,
        episode: video?.episode,
        position,
        duration,
        updatedAt: Date.now(),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, meta, video?.season, video?.episode, history.upsert],
  )

  useEffect(() => {
    setChosen(undefined)
    setAudioFix(false)
  }, [videoId])

  useEffect(() => {
    if (!chosen || chosen.videoId !== videoId) return
    const url = new URL(chosen.src, window.location.origin)
    const infoHash = url.origin === window.location.origin && url.pathname === '/api/stream'
      ? url.searchParams.get('infoHash') : null
    let token = cacheId()
    let version = ++cacheVersion.current
    let active = true
    const watch = (clean: boolean) => {
      cacheRequest('watch', { id: cacheSession, token, infoHash, version, clean }).catch((error) => {
        console.error('[Cache] Watch failed:', error)
        if (active) setCacheError('Không thể tự dọn cache phim cũ. Hãy kiểm tra kết nối máy chủ.')
      })
    }
    const unwatch = () => {
      cacheRequest('unwatch', { id: cacheSession, token }, true).catch((error) => {
        console.error('[Cache] Unwatch failed:', error)
      })
    }
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) {
        token = cacheId()
        version = ++cacheVersion.current
        watch(false)
      }
    }
    setCacheError('')
    watch(true)
    const timer = window.setInterval(() => watch(false), 20_000)
    window.addEventListener('pagehide', unwatch)
    window.addEventListener('pageshow', restore)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('pagehide', unwatch)
      window.removeEventListener('pageshow', restore)
      unwatch()
    }
  }, [chosen, videoId, cacheSession])

  // Navigation helpers
  const currentEpisodeIndex = videos.findIndex((v) => v.id === videoId)
  const prevEpisode = currentEpisodeIndex > 0 ? videos[currentEpisodeIndex - 1] : null
  const nextEpisode = currentEpisodeIndex < videos.length - 1 ? videos[currentEpisodeIndex + 1] : null

  if (loading)
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-purple-500 mx-auto mb-4"></div>
          <p className="text-purple-300/60">Đang tải thông tin…</p>
        </div>
      </div>
    )

  if (!meta) return null

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative -mx-4 sm:rounded-xl overflow-hidden h-48 sm:h-72 bg-gradient-to-b from-purple-500/20 to-transparent">
        {meta.poster && (
          <>
            <img
              src={meta.poster}
              alt={meta.name}
              className="w-full h-full object-cover opacity-30 blur-sm"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900 to-transparent"></div>
          </>
        )}
        <div className="absolute bottom-6 left-6 right-6 flex gap-4 items-end">
          <div className="flex-1">
            <h1 className="text-3xl sm:text-4xl font-bold text-white mb-2">{meta.name}</h1>
            <div className="flex flex-wrap gap-2 text-sm text-purple-300/80">
              {meta.releaseInfo && <span>{meta.releaseInfo}</span>}
              {meta.runtime && <span>•</span>}
              {meta.runtime && <span>{meta.runtime}</span>}
              {meta.genres && meta.genres.length > 0 && (
                <>
                  <span>•</span>
                  <span>{meta.genres.slice(0, 2).join(', ')}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Description */}
      {meta.description && (
        <div className="text-purple-200/80 leading-relaxed max-w-3xl">
          {meta.description}
        </div>
      )}

      {/* Player */}
      {cacheError && <p role="alert" className="rounded border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{cacheError}</p>}
      {chosen?.videoId === videoId && (
        <div className="rounded-lg overflow-hidden border border-purple-500/20 bg-black">
          <ArtPlayer
            key={chosen.src}
            src={chosen.src}
            startAt={chosen.startAt}
            onProgress={saveProgress}
            videoId={videoId}
            type={type}
            title={meta.name}
            audioFix={audioFix}
          />
          {chosen.src.startsWith('/api/stream') && (
            <div className="flex flex-wrap items-center gap-3 p-3 text-sm text-purple-200">
              <button type="button" onClick={() => setAudioFix(!audioFix)} className="rounded border border-purple-500/50 px-3 py-2 hover:bg-purple-500/20">
                {audioFix ? 'Dùng chế độ phát thường' : 'Khắc phục âm thanh'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Episodes Section (Series Only) */}
      {isSeries && (
        <section className="space-y-4">
          {/* Season Selector */}
          <div>
            <h2 className="text-lg font-bold text-white mb-3">Mùa</h2>
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
              {seasons.map((s) => (
                <button
                  key={s}
                  onClick={() => setSeason(s)}
                  className={`flex-shrink-0 px-4 py-2 rounded-lg font-medium transition-all ${
                    s === activeSeason
                      ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-lg shadow-purple-500/50'
                      : 'bg-slate-800/50 text-purple-200/70 hover:text-purple-200 border border-purple-500/20 hover:border-purple-500/50'
                  }`}
                >
                  Mùa {s}
                </button>
              ))}
            </div>
          </div>

          {/* Episode List */}
          <div>
            <h3 className="text-sm font-semibold text-purple-300/60 mb-3">
              {videos.filter((v) => v.season === activeSeason).length} tập
            </h3>
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
              {videos
                .filter((v) => v.season === activeSeason)
                .map((v) => (
                  <button
                    key={v.id}
                    title={v.title ?? v.name}
                    onClick={() => setParams({ v: v.id })}
                    className={`aspect-square rounded-lg border-2 font-semibold text-sm flex items-center justify-center transition-all group relative ${
                      v.id === videoId
                        ? 'border-purple-500 bg-gradient-to-br from-purple-500/40 to-pink-500/40 text-white shadow-lg shadow-purple-500/50'
                        : 'border-purple-500/20 bg-slate-800/50 text-purple-200/60 hover:border-purple-500/50 hover:text-purple-200'
                    }`}
                  >
                    {v.episode}
                    {v.id !== videoId && (
                      <Play size={16} className="absolute opacity-0 group-hover:opacity-100 transition-opacity" />
                    )}
                  </button>
                ))}
            </div>
          </div>

          {/* Episode Navigation */}
          {(prevEpisode || nextEpisode) && (
            <div className="flex gap-2 justify-between pt-4 border-t border-purple-500/20">
              {prevEpisode ? (
                <button
                  onClick={() => setParams({ v: prevEpisode.id })}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800/50 hover:bg-slate-800 text-purple-200 hover:text-purple-100 transition-all border border-purple-500/20 hover:border-purple-500/50"
                >
                  <ChevronLeft size={18} />
                  <span className="hidden sm:inline">Tập trước</span>
                </button>
              ) : (
                <div></div>
              )}
              {nextEpisode && (
                <button
                  onClick={() => setParams({ v: nextEpisode.id })}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-pink-500 hover:shadow-lg hover:shadow-purple-500/50 text-white transition-all"
                >
                  <span className="hidden sm:inline">Tập tiếp</span>
                  <ChevronRight size={18} />
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* Streams Section */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-white">Nguồn phát</h2>

        {streams.loading && (
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-purple-500 mr-3"></div>
            <span className="text-sm text-purple-300/60">Đang tìm nguồn…</span>
          </div>
        )}

        {!streams.loading && streams.error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-center text-sm text-red-400">
            Không thể tải nguồn phát. Vui lòng kiểm tra kết nối hoặc add-on.
          </div>
        )}

        {!streams.loading && !streams.error && !streams.data?.length && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-center">
            <p className="text-sm text-red-400">
              ⚠️ Không tìm thấy nguồn phát nào cho nội dung này
            </p>
          </div>
        )}

        {!streams.loading && !streams.error && streams.data && streams.data.length > 0 && (
          <div className="grid gap-3">
            {streams.data.map((s, i) => (
              <button
                key={i}
                className="text-left rounded-lg border border-purple-500/20 hover:border-purple-500/60 bg-slate-800/30 hover:bg-slate-800/60 p-4 transition-all group"
                onClick={() => {
                  setAudioFix(false)
                  setChosen({
                    videoId,
                    src: streamSrc(s),
                    startAt: history.items.find((h) => h.key === key)?.position ?? 0,
                  })
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <p className="font-medium text-white group-hover:text-purple-300 transition-colors line-clamp-2">
                      {s.title ?? s.description ?? s.name}
                    </p>
                    <p className="text-xs text-purple-300/60 mt-2">
                      🔗 {s.addon}
                      {s.infoHash && ' • 🧲 Torrent'}
                    </p>
                  </div>
                  <Play
                    size={20}
                    className="text-purple-500 group-hover:text-pink-500 opacity-0 group-hover:opacity-100 transition-all flex-shrink-0"
                  />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
