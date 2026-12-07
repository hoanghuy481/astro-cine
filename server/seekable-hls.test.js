import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { createPlaylist, probeDuration, probeMedia, streamSegment } from './seekable-hls.js'

function run(program, args) {
  const result = spawnSync(program, args, { encoding: 'utf8' })
  assert.equal(result.status, 0, `${program}: ${result.stderr}`)
  return result
}

for (const fixture of [
  { ext: 'mkv', video: 'libx264', audio: 'ac3' },
  { ext: 'mp4', video: 'libx265', audio: 'eac3' },
]) {
  test(`HLS reports full duration and converts seeked ${fixture.ext} segments`, { timeout: 30000 }, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cine-hls-test-'))
    let server
    try {
      const input = join(dir, `input.${fixture.ext}`)
      const options = fixture.video === 'libx265' ? ['-x265-params', 'log-level=error:pools=1'] : []
      run('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=128x72:r=10:d=32',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=32', '-c:v', fixture.video, ...options,
        '-c:a', fixture.audio, '-shortest', input])
      const app = express()
      const ranges = []
      app.get('/input', (req, res) => {
        ranges.push(req.headers.range)
        res.sendFile(input)
      })
      let base
      app.get('/playlist.m3u8', async (_, res) => {
        try {
          const duration = await probeDuration(`${base}/input`, new AbortController().signal)
          res.type('application/vnd.apple.mpegurl').send(createPlaylist(duration, new URLSearchParams()))
        } catch (error) {
          res.status(500).send(error.message)
        }

      })
      app.get('/segment.ts', (req, res) => streamSegment(`${base}/input`, Number(req.query.segment), res))
      server = app.listen(0, '127.0.0.1')
      await new Promise((resolve) => server.once('listening', resolve))
      base = `http://127.0.0.1:${server.address().port}`

      const response = await fetch(`${base}/playlist.m3u8`)
      assert.equal(response.status, 200)
      const playlist = await response.text()
      const durations = [...playlist.matchAll(/#EXTINF:([\d.]+),/g)].map((match) => Number(match[1]))
      assert.ok(Math.abs(durations.reduce((sum, duration) => sum + duration, 0) - 32) < 0.1)
      assert.match(playlist, /segment\.ts\?segment=3/)

      for (const index of [0, 2, 3]) {
        const segment = await fetch(`${base}/segment.ts?segment=${index}`)
        assert.equal(segment.status, 200)
        const output = join(dir, `segment-${index}.ts`)
        writeFileSync(output, Buffer.from(await segment.arrayBuffer()))
        const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', output]).stdout)
        const video = probe.streams.find((stream) => stream.codec_type === 'video')
        assert.equal(video?.codec_name, 'h264')
        assert.ok(Math.abs(Number(video.start_time) - index * 10) < 1, `segment ${index} starts at ${video.start_time}`)
        assert.ok(probe.streams.some((stream) => stream.codec_type === 'audio' && stream.codec_name === 'aac'))
        const volume = run('ffmpeg', ['-v', 'info', '-i', output, '-vn', '-af', 'volumedetect', '-f', 'null', '-'])
          .stderr.match(/max_volume:\s*(-?[\d.]+) dB/)
        assert.ok(volume && Number(volume[1]) > -40, `Expected audible audio in segment ${index}`)
      }
      assert.ok(ranges.some((range) => range && !/^bytes=0-/.test(range)), `Expected an HTTP seek: ${ranges}`)
    } finally {
      if (server) await new Promise((resolve) => server.close(resolve))
      rmSync(dir, { recursive: true, force: true })
    }
  })
}

test('reports invalid media instead of returning a successful HLS segment', async () => {
  const app = express()
  app.get('/input', (_, res) => res.type('application/octet-stream').send('invalid video'))
  let base
  app.get('/segment.ts', (_, res) => streamSegment(`${base}/input`, 0, res))
  const server = app.listen(0, '127.0.0.1')
  try {
    await new Promise((resolve) => server.once('listening', resolve))
    base = `http://127.0.0.1:${server.address().port}`
    await assert.rejects(probeDuration(`${base}/input`, new AbortController().signal), /ffprobe failed/)
    const response = await fetch(`${base}/segment.ts`)
    assert.equal(response.status, 500)
    assert.match(await response.text(), /Không thể chuyển mã/)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('converts the default audio track when it is not the first track', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cine-hls-audio-test-'))
  let server
  try {
    const input = join(dir, 'tracks.mkv')
    run('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=128x72:r=10:d=3',
      '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3',
      '-map', '0:v', '-map', '1:a', '-map', '2:a', '-t', '3',
      '-c:v', 'libx264', '-c:a', 'ac3', '-disposition:a:0', '0', '-disposition:a:1', 'default', input])
    const app = express()
    app.get('/input', (_, res) => res.sendFile(input))
    let base
    app.get('/segment.ts', (req, res) => streamSegment(`${base}/input`, 0, res, 'ffmpeg', Number(req.query.audio)))
    server = app.listen(0, '127.0.0.1')
    await new Promise((resolve) => server.once('listening', resolve))
    base = `http://127.0.0.1:${server.address().port}`
    const media = await probeMedia(`${base}/input`, new AbortController().signal)
    assert.equal(media.audioCodec, 'ac3')
    assert.equal(media.audioIndex, 1)
    const segment = await fetch(`${base}/segment.ts?audio=${media.audioIndex}`)
    assert.equal(segment.status, 200)
    const output = join(dir, 'segment.ts')
    writeFileSync(output, Buffer.from(await segment.arrayBuffer()))
    const volume = run('ffmpeg', ['-v', 'info', '-i', output, '-vn', '-af', 'volumedetect', '-f', 'null', '-'])
      .stderr.match(/max_volume:\s*(-?[\d.]+) dB/)
    assert.ok(volume && Number(volume[1]) > -40, 'Expected audible default audio track')
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve))
    rmSync(dir, { recursive: true, force: true })
  }
})
