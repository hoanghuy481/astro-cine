import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs/promises'
import net from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import WebTorrent from 'webtorrent'
import MemoryChunkStore from 'memory-chunk-store'
import { createBoundedStream } from './bounded-stream.js'
import { TorrentCache } from './cache.js'

const oldHash = 'a'.repeat(40)
const newHash = 'b'.repeat(40)

async function exists(file) {
  try {
    await fs.access(file)
    return true
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

async function setup() {
  const dir = await fs.mkdtemp(path.join(tmpdir(), 'cine-cache-test-'))
  const cache = new TorrentCache({}, dir)
  await cache.init()
  for (const hash of [oldHash, newHash]) {
    await fs.mkdir(path.join(cache.root, hash))
    await fs.writeFile(path.join(cache.root, hash, 'video'), 'test')
  }
  await fs.writeFile(path.join(dir, 'legacy.mkv'), 'legacy')
  return { dir, cache }
}

test('manual cleanup protects active viewers and legacy files until they stop', async () => {
  const { dir, cache } = await setup()
  try {
    cache.watch('viewer', 'token', oldHash, 1)
    cache.begin(newHash)
    assert.deepEqual(await cache.clear({ includeLegacy: true }), { deleted: 0, skipped: 3, errors: [] })
    assert.equal(await exists(path.join(dir, 'legacy.mkv')), true)
    cache.unwatch('viewer', 'token')
    cache.end(newHash)
    assert.deepEqual(await cache.clear({ includeLegacy: true }), { deleted: 3, skipped: 0, errors: [] })
    assert.deepEqual(await fs.readdir(dir), ['.cine-cache'])
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('automatic cleanup waits for all old requests and preserves watched sources', async () => {
  const { dir, cache } = await setup()
  try {
    cache.watch('viewer', 'new', newHash, 2)
    cache.begin(oldHash)
    cache.begin(oldHash)
    assert.deepEqual(await cache.clear({ deferActive: true }), { deleted: 0, skipped: 2, errors: [] })
    cache.end(oldHash)
    assert.equal(await exists(path.join(cache.root, oldHash)), true)
    const deleted = new Promise((resolve) => {
      const original = cache.remove.bind(cache)
      cache.remove = async (hash) => {
        const result = await original(hash)
        resolve()
        return result
      }
    })
    cache.end(oldHash)
    await deleted
    assert.equal(await exists(path.join(cache.root, oldHash)), false)
    assert.equal(await exists(path.join(cache.root, newHash)), true)
    assert.equal(await exists(path.join(dir, 'legacy.mkv')), true)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('stale watch and unwatch messages cannot replace a newer viewer', async () => {
  const { dir, cache } = await setup()
  try {
    assert.equal(cache.watch('viewer', 'old', oldHash, 1), true)
    assert.equal(cache.watch('viewer', 'new', newHash, 2), true)
    cache.unwatch('viewer', 'old')
    assert.equal(cache.watch('viewer', 'old', oldHash, 1), false)
    assert.equal(cache.watched(newHash), true)
    cache.unwatch('viewer', 'new')
    assert.equal(cache.watch('viewer', 'new', newHash, 2), false)
    assert.equal(cache.watched(newHash), false)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('closes and deletes an actual inactive torrent store', { timeout: 30000 }, async () => {
  const dir = await fs.mkdtemp(path.join(tmpdir(), 'cine-cache-torrent-test-'))
  const seeder = new WebTorrent({ dht: false, tracker: false, lsd: false })
  const leecher = new WebTorrent({ dht: false, tracker: false, lsd: false })
  const cache = new TorrentCache(leecher, dir)
  try {
    await cache.init()
    if (!seeder.listening) await once(seeder, 'listening')
    const data = Buffer.alloc(256 * 1024, 42)
    const seeded = seeder.seed(data, { name: 'fixture.mp4', store: MemoryChunkStore, pieceLength: 64 * 1024 })
    await once(seeded, 'seed')
    cache.begin(seeded.infoHash)
    const opened = cache.open(seeded.infoHash, [])
    const torrent = cache.torrents.get(seeded.infoHash).torrent
    if (!torrent.infoHash) await once(torrent, 'infoHash')
    torrent.addPeer(`127.0.0.1:${seeder.torrentPort}`)
    await opened
    const chunks = []
    for await (const chunk of createBoundedStream(torrent.files[0], { start: 0, end: 65535 })) chunks.push(chunk)
    assert.ok(Buffer.concat(chunks).equals(data.subarray(0, 65536)))
    assert.deepEqual(await cache.clear(), { deleted: 0, skipped: 1, errors: [] })
    cache.end(seeded.infoHash)
    assert.deepEqual(await cache.clear(), { deleted: 1, skipped: 0, errors: [] })
    assert.equal(await exists(path.join(cache.root, seeded.infoHash)), false)
    assert.equal(leecher.torrents.length, 0)
  } finally {
    await Promise.all([
      new Promise((resolve) => seeder.destroy(resolve)),
      new Promise((resolve) => leecher.destroy(resolve)),
    ])
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('cache API preserves files on restart and respects viewer protection', { timeout: 30000 }, async () => {
  const { dir } = await setup()
  const reservation = net.createServer()
  await new Promise((resolve) => reservation.listen(0, '127.0.0.1', resolve))
  const port = reservation.address().port
  await new Promise((resolve) => reservation.close(resolve))
  const server = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(port), TORRENT_PORT: '0', DOWNLOAD_DIR: dir },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let logs = ''
  server.stdout.on('data', (data) => { logs += data })
  server.stderr.on('data', (data) => { logs += data })
  const base = `http://127.0.0.1:${port}/api/cache`
  const post = (route, body) => fetch(`${base}/${route}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  try {
    let response
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw new Error(`Server exited: ${logs}`)
      try {
        response = await fetch(`${base}/status`)
        break
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
    }
    assert.ok(response?.ok, `Server did not start: ${logs}`)
    assert.equal(await exists(path.join(dir, 'legacy.mkv')), true)
    const id = '1'.repeat(32)
    const token = '2'.repeat(32)
    response = await post('watch', { id, token, infoHash: oldHash, version: 1, clean: true })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { deleted: 1, skipped: 1, errors: [] })
    assert.equal(await exists(path.join(dir, '.cine-cache', oldHash)), true)
    response = await post('clear', { includeLegacy: true })
    assert.deepEqual(await response.json(), { deleted: 0, skipped: 2, errors: [] })
    await post('unwatch', { id, token })
    response = await post('clear', { includeLegacy: true })
    assert.deepEqual(await response.json(), { deleted: 2, skipped: 0, errors: [] })
  } finally {
    if (server.exitCode === null) {
      const exited = once(server, 'exit')
      server.kill('SIGINT')
      await exited
    }
    await fs.rm(dir, { recursive: true, force: true })
  }
})
