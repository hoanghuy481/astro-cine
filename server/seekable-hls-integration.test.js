import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Tracker from 'bittorrent-tracker/server'
import WebTorrent from 'webtorrent'

test('serves full-duration HLS from local MKV and Dolby MP4 torrents', { timeout: 60000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cine-hls-torrent-test-'))
  const tracker = new Tracker({ udp: false, ws: false, stats: false, interval: 1000 })
  const seeder = new WebTorrent({ dht: false, lsd: false })
  let server
  let logs = ''
  try {
    const fixtures = [
      { container: 'mkv', video: 'libx264', audio: 'ac3' },
      { container: 'mp4', video: 'libx265', audio: 'eac3' },
    ]
    for (const fixture of fixtures) {
      fixture.input = join(dir, `fixture.${fixture.container}`)
      const options = fixture.video === 'libx265' ? ['-x265-params', 'log-level=error:pools=1'] : []
      const ffmpeg = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=128x72:r=10:d=32',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=32', '-c:v', fixture.video, ...options,
        '-c:a', fixture.audio, '-shortest', fixture.input], { encoding: 'utf8' })
      assert.equal(ffmpeg.status, 0, ffmpeg.stderr)
    }
    tracker.listen(0, '127.0.0.1')
    await once(tracker, 'listening')
    const announce = `http://127.0.0.1:${tracker.http.address().port}/announce`
    if (!seeder.listening) await once(seeder, 'listening')
    for (const fixture of fixtures) {
      fixture.seeded = seeder.seed(fixture.input, { announce: [announce], private: true, pieceLength: 64 * 1024 })
      await once(fixture.seeded, 'seed')
      for (let i = 0; i < 50 && !tracker.torrents[fixture.seeded.infoHash]; i++) {
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      assert.ok(tracker.torrents[fixture.seeded.infoHash], 'Seeder did not announce to the local tracker')
    }

    const reservation = net.createServer()
    await new Promise((resolve) => reservation.listen(0, '127.0.0.1', resolve))
    const port = reservation.address().port
    await new Promise((resolve) => reservation.close(resolve))
    server = spawn(process.execPath, ['server/index.js'], {
      env: { ...process.env, PORT: String(port), TORRENT_PORT: '0', DOWNLOAD_DIR: join(dir, 'cache') },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    server.stdout.on('data', (data) => { logs += data })
    server.stderr.on('data', (data) => { logs += data })
    const root = `http://127.0.0.1:${port}`
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw new Error(`Server exited: ${logs}`)
      try {
        if ((await fetch(`${root}/api/cache/status`)).ok) break
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
    }
    for (const fixture of fixtures) {
      const query = new URLSearchParams({ infoHash: fixture.seeded.infoHash, tr: announce })
      const info = await fetch(`${root}/api/torrent/info?${query}`)
      assert.equal(info.status, 200, logs)
      assert.deepEqual(await info.json(), { container: fixture.container, audioCodec: fixture.audio })
      const playlistResponse = await fetch(`${root}/api/hls/playlist.m3u8?${query}`)
      assert.equal(playlistResponse.status, 200, logs)
      const playlist = await playlistResponse.text()
      const durations = [...playlist.matchAll(/#EXTINF:([\d.]+),/g)].map((match) => Number(match[1]))
      assert.ok(Math.abs(durations.reduce((sum, duration) => sum + duration, 0) - 32) < 0.1)
      query.set('segment', '2')
      const segment = await fetch(`${root}/api/hls/segment.ts?${query}`)
      assert.equal(segment.status, 200, logs)
      const output = join(dir, `seek-${fixture.container}.ts`)
      writeFileSync(output, Buffer.from(await segment.arrayBuffer()))
      const probe = spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', output], { encoding: 'utf8' })
      assert.equal(probe.status, 0, probe.stderr)
      const streams = JSON.parse(probe.stdout).streams
      assert.ok(streams.some((stream) => stream.codec_name === 'h264' && Math.abs(Number(stream.start_time) - 20) < 1))
      assert.ok(streams.some((stream) => stream.codec_name === 'aac'))
    }
  } finally {
    if (server && server.exitCode === null) {
      const exited = once(server, 'exit')
      server.kill('SIGINT')
      await exited
    }
    await new Promise((resolve) => seeder.destroy(resolve))
    await new Promise((resolve) => tracker.close(resolve))
    rmSync(dir, { recursive: true, force: true })
  }
})
