import { spawn } from 'node:child_process'

const SEGMENT_SECONDS = 10
const MAX_DURATION = 24 * 60 * 60

export function probeMedia(input, signal, ffprobe = 'ffprobe') {
  return new Promise((resolve, reject) => {
    const child = spawn(ffprobe, [
      '-v', 'error', '-rw_timeout', '90000000',
      '-show_entries', 'format=duration:stream=index,codec_type,codec_name:stream_disposition=default', '-of', 'json', input,
    ])
    let output = ''
    let errors = ''
    let finished = false
    const timeout = setTimeout(() => child.kill('SIGKILL'), 120_000)
    const abort = () => child.kill('SIGKILL')
    if (signal.aborted) abort()
    else signal.addEventListener('abort', abort, { once: true })
    child.stdout.on('data', (data) => { output += data })
    child.stderr.on('data', (data) => { errors = (errors + data).slice(-4096) })
    child.once('error', finish)
    child.once('close', (code) => {
      if (code !== 0) return finish(new Error(`ffprobe failed: ${errors.trim() || `exit ${code}`}`))
      try {
        const media = JSON.parse(output)
        if (!Array.isArray(media.streams)) throw new Error('Không xác định được các luồng trong phim.')
        const audio = media.streams.filter((stream) => stream.codec_type === 'audio')
        const defaultIndex = audio.findIndex((stream) => stream.disposition?.default === 1)
        const audioIndex = audio.length ? Math.max(defaultIndex, 0) : null
        if (audioIndex !== null && typeof audio[audioIndex].codec_name !== 'string') {
          throw new Error('Không xác định được codec âm thanh.')
        }
        finish(null, {
          duration: Number(media.format?.duration),
          audioCodec: audioIndex === null ? null : audio[audioIndex].codec_name,
          audioIndex,
        })
      } catch (error) {
        finish(error)
      }
    })
    function finish(error, media) {
      if (finished) return
      finished = true
      clearTimeout(timeout)
      signal.removeEventListener('abort', abort)
      if (error) reject(error)
      else resolve(media)
    }
  })
}

export function mediaDuration({ duration }) {
  if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_DURATION) {
    throw new Error('Không xác định được thời lượng phim.')
  }
  return duration
}

export async function probeDuration(input, signal, ffprobe = 'ffprobe') {
  return mediaDuration(await probeMedia(input, signal, ffprobe))
}

export function createPlaylist(duration, params) {
  const lines = [
    '#EXTM3U', '#EXT-X-VERSION:3', `#EXT-X-TARGETDURATION:${SEGMENT_SECONDS}`,
    '#EXT-X-MEDIA-SEQUENCE:0', '#EXT-X-PLAYLIST-TYPE:VOD', '#EXT-X-INDEPENDENT-SEGMENTS',
  ]
  for (let index = 0; index < Math.ceil(duration / SEGMENT_SECONDS); index++) {
    const query = new URLSearchParams(params)
    query.set('segment', String(index))
    lines.push(`#EXTINF:${Math.min(SEGMENT_SECONDS, duration - index * SEGMENT_SECONDS).toFixed(3)},`, `segment.ts?${query}`)
  }
  lines.push('#EXT-X-ENDLIST', '')
  return lines.join('\n')
}

export function streamSegment(input, index, res, ffmpeg = 'ffmpeg', audioIndex = 0) {
  const start = index * SEGMENT_SECONDS
  const child = spawn(ffmpeg, [
    '-hide_banner', '-loglevel', 'error', '-rw_timeout', '90000000',
    '-ss', String(start), '-i', input, '-t', String(SEGMENT_SECONDS),
    '-map', '0:v:0', '-map', `0:a:${audioIndex}?`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency', '-threads', '4',
    '-vf', 'scale=w=min(1920\\,iw):h=min(1080\\,ih):force_original_aspect_ratio=decrease:force_divisible_by=2',
    '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-ac', '2',
    '-output_ts_offset', String(start), '-muxdelay', '0', '-muxpreload', '0',
    '-f', 'mpegts', 'pipe:1',
  ])
  let errors = ''
  let finished = false
  const timeout = setTimeout(() => child.kill('SIGKILL'), 180_000)
  res.type('video/mp2t').set('Cache-Control', 'no-store')
  child.stderr.on('data', (data) => { errors = (errors + data).slice(-4096) })
  child.stdout.pipe(res, { end: false })
  child.once('error', fail)
  child.once('close', (code) => {
    if (finished) return
    if (code !== 0) return fail(new Error(`ffmpeg failed: ${errors.trim() || `exit ${code}`}`))
    finished = true
    clearTimeout(timeout)
    if (!res.destroyed) res.end()
  })
  res.on('close', () => {
    if (!finished) child.kill('SIGKILL')
  })
  function fail(error) {
    if (finished) return
    finished = true
    clearTimeout(timeout)
    if (res.destroyed) return
    console.error('[HLS]', error.message)
    if (!res.headersSent) res.status(500).type('text').send('Không thể chuyển mã nguồn phim.')
    else res.destroy(error)
  }
}
