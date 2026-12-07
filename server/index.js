import express from 'express'
import WebTorrent from 'webtorrent'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import ffmpeg from 'fluent-ffmpeg'
import { transcodeToMp4 } from './transcode.js'
import { createBoundedStream } from './bounded-stream.js'
import { TorrentCache } from './cache.js'
import { createPlaylist, mediaDuration, probeMedia, streamSegment } from './seekable-hls.js'

const PORT = process.env.PORT ?? 3001
const DOWNLOAD_DIR = process.env.DOWNLOAD_DIR ?? path.join(os.tmpdir(), 'cine')
const IDLE_MS = Number(process.env.IDLE_MINUTES ?? 30) * 60_000
const DIST = path.resolve('dist')
const MIME = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', mov: 'video/quicktime' }
const VIDEO = /\.(mp4|m4v|mkv|webm|mov|avi)$/i

// Set ffmpeg path - try to auto-detect
function findFFmpeg() {
  const paths = [
    '/usr/local/bin/ffmpeg',
    '/usr/bin/ffmpeg',
    '/opt/homebrew/bin/ffmpeg',
    process.env.FFMPEG_PATH,
  ].filter(Boolean)

  for (const p of paths) {
    try {
      if (fs.existsSync(p)) {
        console.log(`Found ffmpeg at: ${p}`)
        return p
      }
    } catch {}
  }

  console.warn('⚠️ ffmpeg not found in common paths, trying system PATH...')
  return 'ffmpeg' // Fallback to system PATH
}

const ffmpegPath = findFFmpeg()
const ffprobePath = process.env.FFPROBE_PATH ?? (
  path.isAbsolute(ffmpegPath) && fs.existsSync(path.join(path.dirname(ffmpegPath), 'ffprobe'))
    ? path.join(path.dirname(ffmpegPath), 'ffprobe') : 'ffprobe'
)
try {
  ffmpeg.setFfmpegPath(ffmpegPath)
  console.log(`✓ FFmpeg initialized: ${ffmpegPath}`)
} catch (e) {
  console.error('✗ FFmpeg initialization error:', e.message)
}

const client = new WebTorrent({ torrentPort: Number(process.env.TORRENT_PORT ?? 6881) })
client.on('error', (error) => console.error('[Torrent] Client error:', error))
const cache = new TorrentCache(client, DOWNLOAD_DIR)
await cache.init()

function pickFile(torrent, fileIdx) {
  const byIdx = torrent.files[Number(fileIdx)]
  if (byIdx) return byIdx
  const largest = (files) => files.reduce((a, b) => (b.length > a.length ? b : a))
  const videos = torrent.files.filter((f) => VIDEO.test(f.name))
  return largest(videos.length ? videos : torrent.files)
}

function withTimeout(promise, ms) {
  let timer
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), ms) })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

const app = express()
app.use(express.json({ limit: '2kb' }))

app.get('/api/cache/status', (_, res) => res.json({ directory: DOWNLOAD_DIR }))

app.post('/api/cache/watch', async (req, res) => {
  const { id, token, infoHash, version, clean } = req.body ?? {}
  const validId = (value) => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
  if (!validId(id) || !validId(token) || !Number.isSafeInteger(version) || version < 1 ||
    (infoHash !== null && (typeof infoHash !== 'string' || !/^[a-f0-9]{40}$/i.test(infoHash)))) return res.sendStatus(400)
  if (!cache.watch(id, token, infoHash?.toLowerCase() ?? null, version)) return res.sendStatus(204)
  if (!clean) return res.sendStatus(204)
  try {
    const result = await cache.clear({ deferActive: true })
    res.status(result.errors.length ? 500 : 200).json(result)
  } catch (error) {
    console.error('[Cache] Automatic cleanup failed:', error)
    res.status(500).json({ error: 'Không thể dọn cache phim cũ.' })
  }
})

app.post('/api/cache/unwatch', (req, res) => {
  const { id, token } = req.body ?? {}
  if (typeof id !== 'string' || typeof token !== 'string') return res.sendStatus(400)
  cache.unwatch(id, token)
  res.sendStatus(204)
})

app.post('/api/cache/clear', async (req, res) => {
  if (req.body?.includeLegacy !== true) return res.sendStatus(400)
  try {
    const result = await cache.clear({ includeLegacy: true })
    res.status(result.errors.length ? 500 : 200).json(result)
  } catch (error) {
    console.error('[Cache] Manual cleanup failed:', error)
    res.status(500).json({ error: 'Không thể xóa cache phim.' })
  }
})

app.get('/api/torrent/info', async (req, res) => {
  const infoHash = String(req.query.infoHash ?? '')
  if (!/^[a-f0-9]{40}$/i.test(infoHash)) return res.sendStatus(400)
  const hash = infoHash.toLowerCase()
  cache.begin(hash)
  const abort = new AbortController()
  res.on('close', () => {
    cache.end(hash)
    abort.abort()
  })
  try {
    const torrent = await withTimeout(cache.open(hash, [].concat(req.query.tr ?? [])), 45_000)
    if (res.destroyed) return
    const file = pickFile(torrent, req.query.fileIdx)
    const input = hlsInput(req)
    const media = await probeMedia(input.url, abort.signal, ffprobePath)
    if (!res.destroyed) res.json({
      container: path.extname(file.name).slice(1).toLowerCase(),
      audioCodec: media.audioCodec,
    })
  } catch (error) {
    if (!res.destroyed) res.status(error.message === 'timeout' ? 504 : 500).send(error.message)
  }
})

function hlsInput(req) {
  const infoHash = String(req.query.infoHash ?? '')
  if (!/^[a-f0-9]{40}$/i.test(infoHash)) return null
  const params = new URLSearchParams({ infoHash, transcode: '0' })
  if (typeof req.query.fileIdx === 'string' && /^\d+$/.test(req.query.fileIdx)) params.set('fileIdx', req.query.fileIdx)
  for (const tracker of [].concat(req.query.tr ?? [])) {
    if (typeof tracker === 'string') params.append('tr', tracker)
  }
  return { params, url: `http://127.0.0.1:${PORT}/api/stream?${params}` }
}

app.get('/api/hls/playlist.m3u8', async (req, res) => {
  const input = hlsInput(req)
  if (!input) return res.sendStatus(400)
  const abort = new AbortController()
  res.on('close', () => abort.abort())
  try {
    const media = await probeMedia(input.url, abort.signal, ffprobePath)
    const duration = mediaDuration(media)
    if (media.audioIndex !== null) input.params.set('audio', String(media.audioIndex))
    if (!res.destroyed) res.type('application/vnd.apple.mpegurl').set('Cache-Control', 'no-store')
      .send(createPlaylist(duration, input.params))
  } catch (error) {
    if (res.destroyed) return
    console.error('[HLS] Probe error:', error.message)
    res.status(502).type('text').send('Không thể đọc thời lượng phim.')
  }
})

app.get('/api/hls/segment.ts', (req, res) => {
  const input = hlsInput(req)
  const segment = String(req.query.segment ?? '')
  const audio = String(req.query.audio ?? '0')
  if (!input || !/^\d{1,4}$/.test(segment) || Number(segment) >= 8640 || !/^\d{1,3}$/.test(audio)) return res.sendStatus(400)
  streamSegment(input.url, Number(segment), res, ffmpegPath, Number(audio))
})

app.get('/api/stream', async (req, res) => {
  const { infoHash, fileIdx, transcode } = req.query
  if (!/^[a-f0-9]{40}$/i.test(String(infoHash))) return res.sendStatus(400)

  const hash = String(infoHash).toLowerCase()
  cache.begin(hash)
  res.on('close', () => cache.end(hash))

  try {
    const torrent = await withTimeout(cache.open(hash, [].concat(req.query.tr ?? [])), 45_000)
    if (res.destroyed) return
    const file = pickFile(torrent, fileIdx)

    const ext = path.extname(file.name).slice(1).toLowerCase()
    const isMKV = ext === 'mkv'
    if (transcode === 'audio' || (transcode !== '0' && isMKV && (transcode === '1' || !req.headers['range']))) {
      console.log(`[TRANSCODE] Starting MP4/AAC for: ${file.name}`)
      transcodeToMp4({ createReadStream: () => createBoundedStream(file) }, res)
      return
    }

    const total = file.length
    let start = 0
    let end = total - 1
    const range = req.headers.range
    if (range) {
      const [s, e] = range.replace('bytes=', '').split('-')
      start = s ? Number(s) : total - Number(e)
      end = s && e ? Number(e) : total - 1
      if (!(start >= 0 && start <= end && end < total)) return res.status(416).set('Content-Range', `bytes */${total}`).end()
      res.status(206).set('Content-Range', `bytes ${start}-${end}/${total}`)
    }

    res.set({
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
    })

    const stream = createBoundedStream(file, { start, end })
    stream.on('error', () => res.destroy())
    res.on('close', () => stream.destroy())
    stream.pipe(res)
  } catch (err) {
    res.status(err.message === 'timeout' ? 504 : 500).send(err.message)
  }
})

setInterval(() => {
  cache.clearIdle(IDLE_MS).catch((error) => console.error('[Cache] Idle cleanup failed:', error))
}, 60_000).unref()

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST))
  app.use((_, res) => res.sendFile(path.join(DIST, 'index.html')))
}

app.listen(PORT, () => console.log(`Cine server: http://localhost:${PORT}`))
process.on('SIGINT', () => client.destroy(() => process.exit()))
