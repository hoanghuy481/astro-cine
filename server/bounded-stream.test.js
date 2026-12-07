import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { Readable } from 'node:stream'
import WebTorrent from 'webtorrent'
import MemoryChunkStore from 'memory-chunk-store'
import { createBoundedStream } from './bounded-stream.js'

test('reads exact ranges across bounded torrent windows', async () => {
  const data = Buffer.alloc(9 * 1024 * 1024)
  for (let i = 0; i < data.length; i++) data[i] = i % 251
  const ranges = []
  const file = {
    length: data.length,
    createReadStream({ start, end }) {
      ranges.push({ start, end })
      return Readable.from([data.subarray(start, end + 1)])
    },
  }
  const chunks = []
  for await (const chunk of createBoundedStream(file, { start: 17, end: data.length - 19 })) chunks.push(chunk)
  assert.deepEqual(Buffer.concat(chunks), data.subarray(17, data.length - 18))
  assert.equal(ranges.length, 3)
  assert.ok(ranges.every(({ start, end }) => end - start + 1 <= 4 * 1024 * 1024))
})

test('closes the active torrent stream when the consumer disconnects', async () => {
  let source
  const file = {
    length: 10 * 1024 * 1024,
    createReadStream() {
      source = new Readable({ read() {} })
      return source
    },
  }
  const output = createBoundedStream(file)
  output.resume()
  await new Promise((resolve) => setImmediate(resolve))
  assert.ok(source)
  const closed = once(source, 'close')
  output.destroy()
  await closed
  assert.equal(source.destroyed, true)
})

test('reports an unexpectedly truncated torrent range', async () => {
  const file = {
    length: 10,
    createReadStream: () => Readable.from([Buffer.alloc(5)]),
  }
  await assert.rejects(async () => {
    for await (const _chunk of createBoundedStream(file)) {}
  }, /ended before the requested range/)
})

test('downloads only the active window from a local torrent and supports seeking', { timeout: 30000 }, async () => {
  const seeder = new WebTorrent({ dht: false, tracker: false, lsd: false })
  const leecher = new WebTorrent({ dht: false, tracker: false, lsd: false })
  try {
    if (!seeder.listening) await once(seeder, 'listening')
    const data = Buffer.alloc(10 * 1024 * 1024)
    for (let i = 0; i < data.length; i++) data[i] = i % 251
    const seeded = seeder.seed(data, { name: 'fixture.mp4', store: MemoryChunkStore, pieceLength: 64 * 1024 })
    await once(seeded, 'seed')
    const torrent = leecher.add(seeded.torrentFile, { store: MemoryChunkStore, deselect: true })
    await once(torrent, 'ready')
    torrent.addPeer(`127.0.0.1:${seeder.torrentPort}`)
    await new Promise((resolve) => setTimeout(resolve, 300))
    assert.equal(torrent.downloaded, 0)
    const file = torrent.files[0]
    const first = createBoundedStream(file)
    first.once('data', () => first.destroy())
    await once(first, 'close')
    await new Promise((resolve) => setTimeout(resolve, 300))
    assert.ok(torrent.downloaded <= 4 * 1024 * 1024, `Downloaded ${torrent.downloaded} bytes after disconnect`)

    const start = 6 * 1024 * 1024 + 17
    const end = start + 65535
    const chunks = []
    for await (const chunk of createBoundedStream(file, { start, end })) chunks.push(chunk)
    assert.deepEqual(Buffer.concat(chunks), data.subarray(start, end + 1))
    const full = []
    for await (const chunk of createBoundedStream(file)) full.push(chunk)
    assert.ok(Buffer.concat(full).equals(data))
  } finally {
    await Promise.all([
      new Promise((resolve) => seeder.destroy(resolve)),
      new Promise((resolve) => leecher.destroy(resolve)),
    ])
  }
})
