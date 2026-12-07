import { useEffect, useRef, useState } from 'react'
import Artplayer from 'artplayer'
import Hls from 'hls.js'
import SubtitleControls from './SubtitleControls'

type Props = {
  src: string
  startAt: number
  onProgress: (position: number, duration: number) => void
  videoId?: string
  type?: string
  title?: string
  audioFix?: boolean
}

export default function ArtPlayerComponent({ src, startAt, onProgress, videoId, type, audioFix = false }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const [player, setPlayer] = useState<{ art: Artplayer; controls: HTMLElement } | null>(null)
  const [loading, setLoading] = useState(false)
  const [initError, setInitError] = useState('')
  const [converting, setConverting] = useState(false)
  const [audioMissing, setAudioMissing] = useState(false)
  const progressRef = useRef(onProgress)
  progressRef.current = onProgress
  const latest = useRef({ t: 0, d: 0, savedAt: 0 })

  useEffect(() => {
    if (!container.current) return
    const controller = new AbortController()
    let art: Artplayer | null = null
    let hls: Hls | null = null
    const resumeAt = latest.current.t || startAt
    setLoading(true)
    setInitError('')
    setConverting(false)
    setAudioMissing(false)

    async function initialize() {
      let streamUrl = src
      const url = new URL(src, window.location.origin)
      if (url.origin === window.location.origin && url.pathname === '/api/stream') {
        const infoUrl = new URL(url)
        infoUrl.pathname = '/api/torrent/info'
        const response = await fetch(infoUrl, { signal: controller.signal })
        if (!response.ok) throw new Error(`Không thể đọc thông tin torrent (${response.status}).`)
        const info: { container: string; audioCodec: string | null } = await response.json()
        if (controller.signal.aborted) return
        if (typeof info.container !== 'string' || (info.audioCodec !== null && typeof info.audioCodec !== 'string')) {
          throw new Error('Thông tin codec của torrent không hợp lệ.')
        }
        setAudioMissing(info.audioCodec === null)
        const incompatibleAudio = info.audioCodec !== null && ['ac3', 'eac3', 'dts', 'truehd', 'mlp'].includes(info.audioCodec)
        if (audioFix || info.container === 'mkv' || incompatibleAudio) {
          setConverting(true)
          url.pathname = '/api/hls/playlist.m3u8'
          url.searchParams.delete('transcode')
        } else {
          url.searchParams.set('transcode', '1')
        }
        streamUrl = url.toString()
      }
      if (controller.signal.aborted || !container.current) return
      art = new Artplayer({
        container: container.current,
        url: streamUrl,
        ...(new URL(streamUrl, window.location.origin).pathname.toLowerCase().endsWith('.m3u8') ? { type: 'm3u8' } : {}),
        customType: {
          m3u8: (video, url) => {
            if (Hls.isSupported()) {
              hls = new Hls({ manifestLoadingTimeOut: 120000, fragLoadingTimeOut: 180000 })
              hls.on(Hls.Events.ERROR, (_, data) => {
                if (data.fatal) {
                  console.error('[HLS] Error:', data)
                  if (art) art.notice.show = 'Không thể phát nguồn này. Hãy thử nguồn khác.'
                }
              })
              hls.loadSource(url)
              hls.attachMedia(video)
            } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
              video.src = url
            } else if (art) {
              art.notice.show = 'Trình duyệt không hỗ trợ phát HLS.'
            }
          }
        },
        volume: 0.8,
        autoplay: false,
        pip: true,
        fullscreen: true,
        fullscreenWeb: true,
        subtitleOffset: true,
        playbackRate: true,
        miniProgressBar: true,
        theme: '#c084fc',
        muted: false,
        playsInline: true,
        autoSize: true,
        moreVideoAttr: { preload: 'auto' },
        loop: false,
        setting: true,
        hotkey: true,
      })

      if (resumeAt > 0) {
        art.once('video:loadedmetadata', () => {
          if (art) art.currentTime = resumeAt
        })
      }

      art.template.$player.classList.add('cine-art-player')
      art.controls.add({ name: 'captions', position: 'right', index: 25 })
      const controls = art.controls.captions
      if (!controls) {
        art.destroy()
        art = null
        throw new Error('Không thể khởi tạo nút phụ đề')
      }
      const instance = art
      setPlayer({ art: instance, controls })
      instance.on('video:timeupdate', () => {
        latest.current.t = instance.currentTime
        latest.current.d = instance.duration
        if (Number.isFinite(latest.current.d) && latest.current.d > 0 && Date.now() - latest.current.savedAt > 5000) {
          latest.current.savedAt = Date.now()
          progressRef.current(latest.current.t, latest.current.d)
        }
      })
      instance.on('error', (error) => {
        console.error('[ArtPlayer] Error:', error)
        instance.notice.show = 'Không thể phát nguồn này. Hãy thử nguồn khác.'
      })
    }

    initialize().catch((error) => {
      if (!controller.signal.aborted) {
        console.error('[ArtPlayer] Initialization error:', error)
        setInitError('Không thể tải nguồn phim. Hãy thử lại hoặc chọn nguồn khác.')
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })

    return () => {
      controller.abort()
      if (Number.isFinite(latest.current.d) && latest.current.d > 0) {
        progressRef.current(latest.current.t, latest.current.d)
      }
      setPlayer(null)
      if (art) art.destroy()
      if (hls) hls.destroy()
    }
  }, [src, startAt, audioFix])

  return (
    <div className="relative w-full bg-black rounded-lg overflow-hidden group">
      <div ref={container} className="w-full aspect-video bg-black"></div>
      {loading && <p role="status" className="absolute inset-0 flex items-center justify-center text-sm text-purple-200">Đang chuẩn bị nguồn phim…</p>}
      {initError && <p role="alert" className="absolute inset-0 flex items-center justify-center p-4 text-sm text-red-300">{initError}</p>}
      {player && <SubtitleControls art={player.art} controls={player.controls} videoId={videoId} type={type} />}
      {converting && !initError && <p className="px-3 py-2 text-xs text-purple-200/70">Nguồn được chuyển sang H.264/AAC (tối đa 1080p) để hỗ trợ tua; tốc độ phụ thuộc CPU và torrent.</p>}
      {audioMissing && !initError && <p role="alert" className="px-3 py-2 text-xs text-red-300">Nguồn này không có âm thanh. Hãy chọn nguồn khác.</p>}
    </div>
  )
}
