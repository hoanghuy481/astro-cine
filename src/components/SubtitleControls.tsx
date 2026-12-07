import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type Artplayer from 'artplayer'
import { Settings } from 'lucide-react'
import { useAddons } from '../lib/store'
import { fetchSubtitles, type Subtitle } from '../lib/stremio'
import { normalizeSubtitleCues } from '../lib/subtitleText'

type Props = {
  art: Artplayer
  controls: HTMLElement
  videoId?: string
  type?: string
}

function isVietnamese(lang: string) {
  return /^(vi|vie|vietnamese)([-_].*)?$/i.test(lang.trim())
}

function languageName(lang: string) {
  if (isVietnamese(lang)) return 'Tiếng Việt'
  try {
    return new Intl.DisplayNames(['vi'], { type: 'language' }).of(lang) ?? lang
  } catch {
    return lang
  }
}

function subtitleFormat(text: string): 'vtt' | 'srt' | 'ass' {
  const content = text.replace(/^\uFEFF/, '').trimStart()
  if (/^WEBVTT(?:\s|$)/i.test(content)) return 'vtt'
  if (/^\[Script Info\]/i.test(content)) return 'ass'
  if (/\d{2}:\d{2}:\d{2}[,.]\d+\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d+/.test(content)) return 'srt'
  throw new Error('Định dạng phụ đề không được hỗ trợ.')
}

export default function SubtitleControls({ art, controls, videoId, type }: Props) {
  const { addons } = useAddons()
  const [subtitles, setSubtitles] = useState<Subtitle[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [listError, setListError] = useState('')
  const [trackError, setTrackError] = useState('')
  const [retry, setRetry] = useState(0)
  const [panel, setPanel] = useState<'list' | 'settings' | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [style, setStyle] = useState({ fontSize: 18, fontFamily: 'Arial', color: '#ffffff', background: '#000000', opacity: 0.8 })
  const menuRef = useRef<HTMLDivElement>(null)
  const switchQueue = useRef<Promise<void>>(Promise.resolve())
  const userSelected = useRef(false)

  const groups = useMemo(() => {
    const grouped = new Map<string, Subtitle[]>()
    for (const sub of subtitles) {
      const lang = isVietnamese(sub.lang) ? 'vi' : sub.lang.toLowerCase()
      grouped.set(lang, [...(grouped.get(lang) ?? []), sub])
    }
    return [...grouped.entries()]
  }, [subtitles])

  useEffect(() => {
    let active = true
    if (!videoId || !type) return
    setLoading(true)
    setListError('')
    fetchSubtitles(addons, type, videoId).then((subs) => {
      if (!active) return
      const sorted = [...subs].sort((a, b) =>
        Number(isVietnamese(b.lang)) - Number(isVietnamese(a.lang)) || a.lang.localeCompare(b.lang))
      setSubtitles(sorted)
      setSelected((current) => !userSelected.current ? (sorted[0]?.url ?? '') :
        current === '' || sorted.some((sub) => sub.url === current) ? current : '')
    }).catch((error: unknown) => {
      if (!active) return
      console.error('[Subtitles] Failed to load list:', error)
      setListError('Không thể tải danh sách phụ đề. Kiểm tra add-on và kết nối.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [addons, type, videoId])

  useEffect(() => {
    art.on('subtitleLoad', normalizeSubtitleCues)
    return () => { art.off('subtitleLoad', normalizeSubtitleCues) }
  }, [art])

  useEffect(() => {
    const controller = new AbortController()
    art.subtitle.show = false
    setTrackError('')
    if (!selected) return () => controller.abort()

    const load = async () => {
      const response = await fetch(selected, { signal: controller.signal })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const text = await response.text()
      const format = subtitleFormat(text)
      if (controller.signal.aborted) return
      const blobUrl = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
      try {
        await art.subtitle.switch(blobUrl, { type: format })
        if (!controller.signal.aborted && !art.isDestroy) art.subtitle.show = true
      } finally {
        URL.revokeObjectURL(blobUrl)
      }
    }

    switchQueue.current = switchQueue.current.then(async () => {
      if (!controller.signal.aborted && !art.isDestroy) await load()
    }).catch((error: unknown) => {
      if (controller.signal.aborted || art.isDestroy) return
      console.error('[Subtitles] Failed to load track:', error)
      setTrackError('Không tải được phụ đề này. Hãy thử bản khác.')
      art.notice.show = 'Không tải được phụ đề. Hãy thử bản khác.'
    })
    return () => controller.abort()
  }, [art, selected, retry])

  useEffect(() => {
    art.subtitle.style({ fontSize: `${style.fontSize}px`, fontFamily: style.fontFamily, color: style.color })
    art.template.$player.style.setProperty('--cine-subtitle-background', `${style.background}${Math.round(style.opacity * 255).toString(16).padStart(2, '0')}`)
  }, [art, style])

  useEffect(() => {
    if (!panel) return
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target) && !controls.contains(event.target)) setPanel(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setPanel(null)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [panel, controls])

  const buttonClass = 'flex h-10 min-w-9 items-center justify-center rounded px-1 text-white hover:bg-white/15 focus-visible:outline focus-visible:outline-2'
  const rowClass = 'w-full rounded px-3 py-2 text-left text-sm text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2'

  return (
    <>
      {createPortal(
        <div className="flex items-center" onClick={(event) => event.stopPropagation()}>
          <button type="button" aria-label="Phụ đề (CC)" aria-expanded={panel === 'list'} title="Phụ đề (CC)"
            onClick={() => setPanel(panel === 'list' ? null : 'list')}
            className={`${buttonClass} text-xs font-bold ${selected ? 'text-purple-300' : ''}`}>CC</button>
          <button type="button" aria-label="Cài đặt phụ đề" aria-expanded={panel === 'settings'} title="Cài đặt phụ đề"
            onClick={() => setPanel(panel === 'settings' ? null : 'settings')} className={buttonClass}>
            <Settings size={18} />
          </button>
        </div>,
        controls,
      )}
      {panel && createPortal(
        <div ref={menuRef} role="dialog" aria-label={panel === 'list' ? 'Phụ đề' : 'Cài đặt phụ đề'}
          onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}
          className="absolute bottom-16 right-2 z-[100] max-h-[60%] w-72 max-w-[calc(100%-1rem)] overflow-y-auto rounded-lg border border-white/15 bg-slate-950/95 p-3 text-white shadow-2xl">
          <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
            <h3 className="text-sm font-semibold">{panel === 'list' ? 'Phụ đề' : 'Cài đặt phụ đề'}</h3>
            <button type="button" onClick={() => setPanel(null)} className="px-2 text-lg" aria-label="Đóng">×</button>
          </div>
          {panel === 'list' ? (
            <div>
              <button type="button" className={rowClass} onClick={() => { userSelected.current = true; setSelected(''); setPanel(null) }}>
                {selected === '' ? '✓ ' : ''}Tắt phụ đề
              </button>
              {loading && <p className="px-3 py-2 text-sm text-slate-400">Đang tải phụ đề…</p>}
              {listError && <p role="alert" className="px-3 py-2 text-sm text-red-300">{listError}</p>}
              {trackError && <p role="alert" className="px-3 py-2 text-sm text-red-300">{trackError}</p>}
              {!loading && !listError && !groups.length && <p className="px-3 py-2 text-sm text-slate-400">Không có phụ đề từ add-on.</p>}
              {groups.map(([lang, options]) => (
                <div key={lang}>
                  <button type="button" className={rowClass} aria-expanded={expanded === lang}
                    onClick={() => setExpanded(expanded === lang ? null : lang)}>
                    {languageName(lang)} ({options.length}) {expanded === lang ? '▾' : '▸'}
                  </button>
                  {expanded === lang && options.map((sub, index) => (
                    <button type="button" key={`${sub.url}-${index}`} className={`${rowClass} pl-6 text-slate-300`}
                      onClick={() => {
                        userSelected.current = true
                        if (selected === sub.url) setRetry((value) => value + 1)
                        else setSelected(sub.url)
                        setPanel(null)
                      }}>
                      {selected === sub.url ? '✓ ' : ''}{sub.name} #{index + 1}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <label className="block">Kích cỡ chữ: {style.fontSize}px
                <input className="mt-1 w-full" type="range" min="12" max="40" value={style.fontSize}
                  onChange={(event) => setStyle({ ...style, fontSize: Number(event.target.value) })} />
              </label>
              <label className="block">Phông chữ
                <select className="mt-1 w-full rounded bg-slate-800 p-2" value={style.fontFamily}
                  onChange={(event) => setStyle({ ...style, fontFamily: event.target.value })}>
                  {['Arial', 'Verdana', 'Georgia', 'Courier New', 'Times New Roman'].map((font) => <option key={font}>{font}</option>)}
                </select>
              </label>
              <label className="flex items-center justify-between">Màu chữ
                <input type="color" value={style.color} onChange={(event) => setStyle({ ...style, color: event.target.value })} />
              </label>
              <label className="flex items-center justify-between">Màu nền
                <input type="color" value={style.background} onChange={(event) => setStyle({ ...style, background: event.target.value })} />
              </label>
              <label className="block">Độ mờ nền: {Math.round(style.opacity * 100)}%
                <input className="mt-1 w-full" type="range" min="0" max="1" step="0.1" value={style.opacity}
                  onChange={(event) => setStyle({ ...style, opacity: Number(event.target.value) })} />
              </label>
            </div>
          )}
        </div>,
        art.template.$player,
      )}
    </>
  )
}
