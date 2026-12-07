import { useEffect, useRef, useState } from 'react'
import { useAddons } from '../lib/store'
import { fetchSubtitles } from '../lib/stremio'

type Props = {
  src: string
  startAt: number
  onProgress: (position: number, duration: number) => void
  videoId?: string
  type?: string
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2]
const SAVE_EVERY_MS = 5000

type SubtitleStyle = {
  fontSize: number
  fontFamily: string
  fontColor: string
  backgroundColor: string
  bgOpacity: number
  textStroke: boolean
}

export default function Player({ src, startAt, onProgress, videoId, type }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const container = useRef<HTMLDivElement>(null)
  const latest = useRef({ t: 0, d: 0, savedAt: 0 })
  const report = useRef(onProgress)
  report.current = onProgress
  const [buffering, setBuffering] = useState(true)
  const [error, setError] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [showControls, setShowControls] = useState(true)
  const controlsTimeout = useRef<ReturnType<typeof setTimeout>>(null as any)
  const { addons } = useAddons()
  const [subtitles, setSubtitles] = useState<Array<{ lang: string; url: string; name: string }>>([])
  const [selectedSubtitle, setSelectedSubtitle] = useState<string>('')
  const [progress, setProgress] = useState(0)
  const [duration, setDuration] = useState(0)
  const [showSubtitleMenu, setShowSubtitleMenu] = useState(false)
  const [showSubtitleSettings, setShowSubtitleSettings] = useState(false)
  const [muted, setMuted] = useState(false)
  const [volume, setVolume] = useState(1)
  const [streamSrc, setStreamSrc] = useState(src)
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>({
    fontSize: 18,
    fontFamily: 'Arial',
    fontColor: '#ffffff',
    backgroundColor: '#000000',
    bgOpacity: 0.8,
    textStroke: false,
  })

  useEffect(() => {
    if (videoId && type) {
      fetchSubtitles(addons, type, videoId).then((subs) => {
        // Sort subtitles: Vietnamese first, then others
        const sorted = subs.sort((a, b) => {
          const aIsVi = a.lang.toLowerCase().includes('vi') || a.lang.toLowerCase() === 'vi'
          const bIsVi = b.lang.toLowerCase().includes('vi') || b.lang.toLowerCase() === 'vi'
          if (aIsVi && !bIsVi) return -1
          if (!aIsVi && bIsVi) return 1
          return 0
        })
        setSubtitles(sorted)
        
        // Auto-select first subtitle (Vietnamese if available)
        if (sorted.length > 0) {
          setSelectedSubtitle(sorted[0].url)
        }
      }).catch(() => {})
    }
  }, [videoId, type, addons])

  // Auto-transcode MKV files for browser audio compatibility
  useEffect(() => {
    if (src.includes('/api/stream')) {
      const url = new URL(src, window.location.origin)
      // Always add transcode param for MKV files to ensure audio works
      url.searchParams.set('transcode', '1')
      setStreamSrc(url.toString())
      console.log('[Player] Transcode URL set:', url.toString())
    }
  }, [src])

  // Load subtitle track when selected subtitle changes
  useEffect(() => {
    if (selectedSubtitle) {
      const selectedSub = subtitles.find(s => s.url === selectedSubtitle)
      if (selectedSub) {
        loadSubtitleTrack(selectedSub.url, selectedSub.lang, selectedSub.name)
        console.log('[Player] Loaded subtitle:', selectedSub.name, selectedSub.lang)
      }
    } else if (video.current) {
      // Remove all subtitle tracks when no subtitle selected
      video.current.querySelectorAll('track').forEach((t) => t.remove())
      console.log('[Player] Removed subtitle tracks')
    }
  }, [selectedSubtitle, subtitles])

  const save = () => {
    const { t, d } = latest.current
    if (d > 0) report.current(t, d)
    latest.current.savedAt = Date.now()
  }

  const hideControlsAfterDelay = () => {
    clearTimeout(controlsTimeout.current)
    controlsTimeout.current = setTimeout(() => {
      if (playing && video.current && !video.current.paused) {
        setShowControls(false)
      }
    }, 3000)
  }

  const handleMouseMove = () => {
    setShowControls(true)
    hideControlsAfterDelay()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const v = video.current
      if (!v || (e.target as HTMLElement).closest('input, select, textarea')) return
      const actions: Record<string, () => void> = {
        ' ': () => (v.paused ? v.play() : v.pause()),
        ArrowLeft: () => (v.currentTime -= 10),
        ArrowRight: () => (v.currentTime += 10),
        m: () => (v.muted = !v.muted),
        f: () => (document.fullscreenElement ? document.exitFullscreen() : v.requestFullscreen()),
      }
      if (actions[e.key]) {
        e.preventDefault()
        actions[e.key]()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      clearTimeout(controlsTimeout.current)
      save()
    }
  }, [])

  const formatTime = (seconds: number) => {
    if (!seconds || !isFinite(seconds)) return '0:00'
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = Math.floor(seconds % 60)
    return h > 0 ? `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}` : `${m}:${s.toString().padStart(2, '0')}`
  }

  const loadSubtitleTrack = (url: string, lang: string, name: string) => {
    if (video.current) {
      const existing = video.current.querySelectorAll('track')
      existing.forEach((t) => t.remove())
      const track = document.createElement('track')
      track.kind = 'captions'
      track.label = name
      track.srclang = lang
      track.src = url
      track.default = true
      ;(track as any).crossOrigin = 'anonymous'
      
      // Add error handler for debugging
      track.addEventListener('error', () => {
        console.error(`[Player] Failed to load subtitle: ${url}`)
      })
      
      video.current.appendChild(track)
      
      // Wait for track to load before applying styles
      track.addEventListener('load', () => {
        console.log(`[Player] Subtitle track loaded: ${name}`)
        applySubtitleStyles()
      })
      
      // Also apply styles after a short delay as fallback
      setTimeout(() => applySubtitleStyles(), 500)
    }
  }

  const applySubtitleStyles = () => {
    if (!video.current) return
    
    const cues = video.current.textTracks[0]?.cues
    if (!cues) return
    
    for (let i = 0; i < cues.length; i++) {
      const cue = cues[i] as any
      if (!cue.style) continue
      
      const { fontSize, fontColor, backgroundColor, bgOpacity, textStroke } = subtitleStyle
      
      cue.style.fontSize = `${fontSize}px`
      cue.style.color = fontColor
      cue.style.backgroundColor = backgroundColor
      cue.style.opacity = bgOpacity
      
      if (textStroke) {
        cue.style.textShadow = `-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000`
      }
    }
  }

  const toggleMute = () => {
    if (video.current) {
      video.current.muted = !video.current.muted
      setMuted(!muted)
    }
  }

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value)
    setVolume(val)
    if (video.current) {
      video.current.volume = val
      if (val > 0 && muted) {
        setMuted(false)
        video.current.muted = false
      }
    }
  }

  return (
    <div ref={container} className="overflow-hidden rounded-lg border border-line bg-black" onMouseMove={handleMouseMove}>
      <div className="group relative">
        <video
          ref={video}
          src={streamSrc}
          autoPlay
          playsInline
          crossOrigin="anonymous"
          className="aspect-video w-full"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget
            if (startAt > 5 && startAt < v.duration - 10) v.currentTime = startAt
            latest.current.t = v.currentTime
            latest.current.d = v.duration
            setDuration(v.duration)
            console.log('[Player] Video loaded:', { duration: v.duration, volume: v.volume, muted: v.muted })
            save()
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget
            latest.current.t = v.currentTime
            latest.current.d = v.duration
            setProgress((v.currentTime / v.duration) * 100)
            if (Date.now() - latest.current.savedAt > SAVE_EVERY_MS) save()
          }}
          onPause={() => {
            setPlaying(false)
            save()
            setShowControls(true)
          }}
          onPlay={() => {
            setPlaying(true)
            console.log('[Player] Video playing, volume:', video.current?.volume, 'muted:', video.current?.muted)
            hideControlsAfterDelay()
          }}
          onWaiting={() => setBuffering(true)}
          onPlaying={() => {
            console.log('[Player] Can play audio')
            setBuffering(false)
          }}
          onCanPlay={() => setBuffering(false)}
          onError={(e) => {
            console.error('[Player] Video error:', e.currentTarget.error)
            setError(true)
          }}
          onLoadStart={() => console.log('[Player] Loading started')}
          onCanPlayThrough={() => console.log('[Player] Can play through')}
        />

        {(buffering || error) && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/50 p-6 text-center text-sm">
            {error
              ? 'Trình duyệt không phát được nguồn này. Hãy thử nguồn khác (ưu tiên MP4/H.264).'
              : 'Đang kết nối…'}
          </div>
        )}

        {!buffering && !error && (
          <button
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-6xl opacity-0 transition-opacity group-hover:opacity-100 drop-shadow-lg text-white hover:text-purple-300"
            onClick={() => {
              if (video.current) {
                if (video.current.paused) {
                  video.current.play()
                } else {
                  video.current.pause()
                }
              }
            }}
          >
            {playing ? '⏸' : '▶'}
          </button>
        )}

        {/* Progress bar - YouTube style red */}
        <div
          className="absolute bottom-16 left-0 right-0 h-1 bg-purple-900/40 opacity-0 transition-opacity group-hover:opacity-100 cursor-pointer hover:h-1.5"
          onClick={(e) => {
            if (video.current && duration > 0) {
              const rect = e.currentTarget.getBoundingClientRect()
              const percent = (e.clientX - rect.left) / rect.width
              video.current.currentTime = percent * duration
            }
          }}
        >
          <div className="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all shadow-lg shadow-purple-500/50" style={{ width: `${progress}%` }} />
        </div>

        {/* Controls Bar - YouTube Style with Astro theme */}
        <div
          className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-transparent px-4 py-3 transition-opacity ${
            showControls ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {/* Bottom Row: Controls */}
          <div className="flex items-center justify-between gap-3">
            {/* Left: Play, Volume, Time */}
            <div className="flex items-center gap-3">
              <button
                className="p-1 hover:bg-purple-500/30 rounded transition-colors text-white text-lg hover:text-purple-300"
                onClick={() => {
                  if (video.current) {
                    if (video.current.paused) {
                      video.current.play()
                    } else {
                      video.current.pause()
                    }
                  }
                }}
                title={playing ? 'Tạm dừng (Space)' : 'Phát (Space)'}
              >
                {playing ? '⏸' : '▶'}
              </button>

              {/* Volume Control - Always Visible */}
              <div className="flex items-center gap-2 bg-purple-900/30 rounded-full px-2 py-1">
                <button
                  className="p-0.5 hover:bg-purple-500/30 rounded transition-colors text-white text-sm hover:text-purple-300"
                  onClick={toggleMute}
                  title="Tắt tiếng (M)"
                >
                  {muted || volume === 0 ? '🔇' : volume < 0.3 ? '🔈' : volume < 0.7 ? '🔉' : '🔊'}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={muted ? 0 : volume}
                  onChange={handleVolumeChange}
                  className="w-20 h-1 bg-purple-700/40 rounded appearance-none cursor-pointer accent-purple-500 hover:bg-purple-700/60 transition-colors"
                />
                <span className="text-xs text-purple-200/80 w-6 text-right font-mono">{Math.round(volume * 100)}</span>
              </div>

              <span className="text-xs text-purple-200/80 font-mono min-w-fit">
                {formatTime(latest.current.t)} / {formatTime(duration)}
              </span>
            </div>

            {/* Right: CC, Settings, Speed, Fullscreen */}
            <div className="flex items-center gap-2">
              {/* CC Button */}
              {subtitles.length > 0 && (
                <div className="relative">
                  <button
                    onClick={() => {
                      setShowSubtitleMenu(!showSubtitleMenu)
                      setShowSubtitleSettings(false)
                    }}
                    className={`px-2 py-1 rounded text-xs font-semibold transition-all ${
                      selectedSubtitle 
                        ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-lg shadow-purple-500/50' 
                        : 'bg-black/60 text-white hover:bg-purple-500/40'
                    }`}
                    title="Phụ đề (CC)"
                  >
                    CC
                  </button>
                  
                  {/* CC Dropdown Menu */}
                  {showSubtitleMenu && (
                    <div className="absolute bottom-full right-0 mb-2 bg-slate-950 border border-purple-500/50 rounded-lg shadow-2xl z-[9999] py-2 min-w-56 max-h-80 overflow-y-auto">
                      {/* Header */}
                      <div className="px-4 py-2 border-b border-purple-500/30 flex items-center justify-between">
                        <span className="text-xs font-semibold text-purple-300">Phụ đề (CC)</span>
                        <button 
                          onClick={() => setShowSubtitleMenu(false)}
                          className="text-purple-400 hover:text-purple-200 text-lg leading-none"
                        >
                          ×
                        </button>
                      </div>
                      
                      {/* Off Option */}
                      <button
                        onClick={() => {
                          setSelectedSubtitle('')
                          if (video.current) {
                            video.current.querySelectorAll('track').forEach((t) => t.remove())
                          }
                          setShowSubtitleMenu(false)
                        }}
                        className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                          selectedSubtitle === '' 
                            ? 'bg-purple-600 text-white' 
                            : 'text-purple-200/80 hover:bg-purple-500/30'
                        }`}
                      >
                        ✓ Tắt phụ đề
                      </button>
                      
                      {/* Subtitles List */}
                      <div className="border-t border-purple-500/30 my-1" />
                      {subtitles.map((s) => (
                        <button
                          key={s.url}
                          onClick={() => {
                            setSelectedSubtitle(s.url)
                            loadSubtitleTrack(s.url, s.lang, s.name)
                            setShowSubtitleMenu(false)
                          }}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                            selectedSubtitle === s.url 
                              ? 'bg-purple-600 text-white' 
                              : 'text-purple-200/80 hover:bg-purple-500/30'
                          }`}
                        >
                          {selectedSubtitle === s.url && <span className="mr-2">✓</span>}
                          <span className="text-xs text-purple-400 opacity-75">{s.lang.toUpperCase()}</span> {s.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              
              {/* Settings Button */}
              {subtitles.length > 0 && (
                <div className="relative">
                  <button
                    onClick={() => {
                      setShowSubtitleSettings(!showSubtitleSettings)
                      setShowSubtitleMenu(false)
                    }}
                    className="p-1 hover:bg-purple-500/40 rounded transition-colors text-white text-sm hover:text-purple-200"
                    title="Cài đặt phụ đề"
                  >
                    ⚙️
                  </button>
                  
                  {/* Settings Popper */}
                  {showSubtitleSettings && (
                    <div className="absolute bottom-full right-0 mb-2 bg-slate-950 border border-purple-500/50 rounded-lg shadow-2xl z-[9999] p-3 min-w-56 max-w-72">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-purple-300">Cài đặt phụ đề</span>
                        <button 
                          onClick={() => setShowSubtitleSettings(false)}
                          className="text-purple-400 hover:text-purple-200 text-lg leading-none"
                        >
                          ×
                        </button>
                      </div>
                      
                      <div className="space-y-2.5 max-h-64 overflow-y-auto text-xs">
                        {/* Font Size */}
                        <div>
                          <label className="text-purple-200/70 block mb-1">Kích thước: {subtitleStyle.fontSize}px</label>
                          <input
                            type="range"
                            min="10"
                            max="40"
                            value={subtitleStyle.fontSize}
                            onChange={(e) => setSubtitleStyle({ ...subtitleStyle, fontSize: Number(e.target.value) })}
                            className="w-full h-1 bg-purple-700/40 rounded appearance-none cursor-pointer accent-purple-500"
                          />
                        </div>

                        {/* Font Family */}
                        <div>
                          <label className="text-purple-200/70 block mb-1">Font</label>
                          <select
                            value={subtitleStyle.fontFamily}
                            onChange={(e) => setSubtitleStyle({ ...subtitleStyle, fontFamily: e.target.value })}
                            className="w-full px-1.5 py-0.5 bg-slate-800 border border-purple-500/30 rounded text-xs text-purple-200 cursor-pointer"
                          >
                            <option>Arial</option>
                            <option>Verdana</option>
                            <option>Courier New</option>
                            <option>Times New Roman</option>
                            <option>Georgia</option>
                          </select>
                        </div>

                        {/* Font Color */}
                        <div>
                          <label className="text-purple-200/70 block mb-1">Màu chữ</label>
                          <div className="flex gap-1.5">
                            <input
                              type="color"
                              value={subtitleStyle.fontColor}
                              onChange={(e) => setSubtitleStyle({ ...subtitleStyle, fontColor: e.target.value })}
                              className="w-10 h-6 rounded cursor-pointer border border-purple-500/30"
                            />
                            <input
                              type="text"
                              value={subtitleStyle.fontColor}
                              onChange={(e) => setSubtitleStyle({ ...subtitleStyle, fontColor: e.target.value })}
                              className="flex-1 px-1.5 py-0.5 bg-slate-800 border border-purple-500/30 rounded text-xs text-purple-200"
                            />
                          </div>
                        </div>

                        {/* Background Color */}
                        <div>
                          <label className="text-purple-200/70 block mb-1">Màu nền</label>
                          <div className="flex gap-1.5">
                            <input
                              type="color"
                              value={subtitleStyle.backgroundColor}
                              onChange={(e) => setSubtitleStyle({ ...subtitleStyle, backgroundColor: e.target.value })}
                              className="w-10 h-6 rounded cursor-pointer border border-purple-500/30"
                            />
                            <input
                              type="text"
                              value={subtitleStyle.backgroundColor}
                              onChange={(e) => setSubtitleStyle({ ...subtitleStyle, backgroundColor: e.target.value })}
                              className="flex-1 px-1.5 py-0.5 bg-slate-800 border border-purple-500/30 rounded text-xs text-purple-200"
                            />
                          </div>
                        </div>

                        {/* Background Opacity */}
                        <div>
                          <label className="text-purple-200/70 block mb-1">Độ trong: {Math.round(subtitleStyle.bgOpacity * 100)}%</label>
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.1"
                            value={subtitleStyle.bgOpacity}
                            onChange={(e) => setSubtitleStyle({ ...subtitleStyle, bgOpacity: Number(e.target.value) })}
                            className="w-full h-1 bg-purple-700/40 rounded appearance-none cursor-pointer accent-purple-500"
                          />
                        </div>

                        {/* Text Stroke */}
                        <label className="flex items-center gap-2 cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            checked={subtitleStyle.textStroke}
                            onChange={(e) => setSubtitleStyle({ ...subtitleStyle, textStroke: e.target.checked })}
                            className="w-3.5 h-3.5 cursor-pointer accent-purple-500"
                          />
                          <span className="text-purple-200/70">Đổ bóng chữ</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="relative group/speed">
                <button className="p-1 hover:bg-purple-500/30 rounded transition-colors text-white text-xs font-semibold w-8 h-8 flex items-center justify-center hover:text-purple-300">
                  {video.current?.playbackRate || 1}x
                </button>
                <div className="absolute bottom-full right-0 mb-2 bg-slate-900/95 rounded py-1 opacity-0 group-hover/speed:opacity-100 transition-opacity pointer-events-none group-hover/speed:pointer-events-auto z-10 shadow-lg">
                  {SPEEDS.map((s) => (
                    <button
                      key={s}
                      onClick={() => {
                        if (video.current) {
                          video.current.playbackRate = s
                        }
                      }}
                      className={`block w-full px-3 py-1 text-sm text-right transition-colors ${
                        video.current?.playbackRate === s ? 'bg-purple-500/40 text-purple-200' : 'text-purple-200/70 hover:bg-purple-500/20'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>

              <button
                className="p-1 hover:bg-purple-500/30 rounded transition-colors text-white text-lg hover:text-purple-300"
                onClick={() => {
                  if (video.current) {
                    if (document.fullscreenElement) {
                      document.exitFullscreen()
                    } else {
                      video.current.requestFullscreen()
                    }
                  }
                }}
                title="Toàn màn hình (F)"
              >
                ⛶
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
