import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const HASH = /^[a-f0-9]{40}$/
const WATCH_TTL = 5 * 60_000

export class TorrentCache {
  constructor(client, directory) {
    this.client = client
    this.directory = directory
    this.root = path.join(directory, '.cine-cache')
    this.torrents = new Map()
    this.requests = new Map()
    this.lastUsed = new Map()
    this.watchers = new Map()
    this.deleting = new Map()
    this.pending = new Set()
  }

  async init() {
    await fs.mkdir(this.root, { recursive: true })
  }

  watch(id, token, hash, version) {
    const previous = this.watchers.get(id)
    if (previous && (previous.version > version || (previous.version === version && (previous.closed || previous.token !== token)))) return false
    this.watchers.set(id, { token, hash, version, closed: false, until: Date.now() + WATCH_TTL })
    return true
  }

  unwatch(id, token) {
    const watch = this.watchers.get(id)
    if (watch?.token === token) {
      watch.closed = true
      watch.until = Date.now() + WATCH_TTL
    }
  }

  watched(hash) {
    const now = Date.now()
    for (const [id, watch] of this.watchers) {
      if (watch.until <= now) this.watchers.delete(id)
      else if (!watch.closed && watch.hash === hash) return true
    }
    return false
  }

  begin(hash) {
    this.requests.set(hash, (this.requests.get(hash) ?? 0) + 1)
  }

  end(hash) {
    const count = (this.requests.get(hash) ?? 1) - 1
    if (count > 0) this.requests.set(hash, count)
    else {
      this.requests.delete(hash)
      this.lastUsed.set(hash, Date.now())
    }
    if (count === 0 && this.pending.delete(hash) && !this.watched(hash)) {
      this.remove(hash).catch((error) => console.error('[Cache] Deferred cleanup failed:', error))
    }
  }

  async open(hash, trackers) {
    const deleting = this.deleting.get(hash)
    if (deleting) await deleting
    if (!this.torrents.has(hash)) {
      const magnet = `magnet:?xt=urn:btih:${hash}${trackers.map((t) => `&tr=${encodeURIComponent(t)}`).join('')}`
      const torrent = this.client.add(magnet, {
        path: path.join(this.root, hash),
        deselect: true,
      })
      const pending = new Promise((resolve, reject) => {
        torrent.once('ready', () => resolve(torrent))
        torrent.once('error', reject)
        torrent.once('close', () => {
          reject(new Error('Torrent closed before it was ready'))
          if (this.torrents.get(hash)?.torrent === torrent) this.torrents.delete(hash)
        })
      })
      pending.catch(() => {
        if (this.torrents.get(hash)?.pending === pending) this.torrents.delete(hash)
      })
      this.torrents.set(hash, { torrent, pending })
    }
    return this.torrents.get(hash).pending
  }

  async remove(hash) {
    if (!HASH.test(hash)) throw new Error('Invalid torrent hash')
    if (this.deleting.has(hash)) return this.deleting.get(hash)
    if (this.requests.has(hash) || this.watched(hash)) return false
    const task = (async () => {
      if (this.torrents.has(hash)) {
        const { torrent } = this.torrents.get(hash)
        await new Promise((resolve, reject) => {
          this.client.remove(torrent, { destroyStore: true }, (error) => error ? reject(error) : resolve())
            .catch(reject)
        })
        this.torrents.delete(hash)
      }
      await fs.rm(path.join(this.root, hash), { recursive: true, force: true })
      this.lastUsed.delete(hash)
      return true
    })()
    this.deleting.set(hash, task)
    try {
      return await task
    } finally {
      this.deleting.delete(hash)
    }
  }

  async clearIdle(maxIdle) {
    for (const [hash, lastUsed] of this.lastUsed) {
      if (Date.now() - lastUsed < maxIdle) continue
      try {
        await this.remove(hash)
      } catch (error) {
        console.error('[Cache] Idle cleanup failed:', error)
      }
    }
  }

  async clear({ includeLegacy = false, deferActive = false } = {}) {
    const result = { deleted: 0, skipped: 0, errors: [] }
    const entries = await fs.readdir(this.root, { withFileTypes: true })
    const hashes = new Set([...this.torrents.keys(), ...entries.filter((entry) => entry.isDirectory() && HASH.test(entry.name)).map((entry) => entry.name)])
    for (const hash of hashes) {
      try {
        if (await this.remove(hash)) result.deleted++
        else {
          result.skipped++
          if (deferActive && this.requests.has(hash) && !this.watched(hash)) this.pending.add(hash)
        }
      } catch (error) {
        result.errors.push(`${hash}: ${error.message}`)
      }
    }
    if (includeLegacy) {
      const legacy = (await fs.readdir(this.directory)).filter((entry) => entry !== '.cine-cache')
      if (this.requests.size || [...this.watchers.values()].some((watch) => !watch.closed && watch.hash && watch.until > Date.now())) {
        result.skipped += legacy.length
      } else {
        const directory = await fs.realpath(this.directory)
        const protectedPaths = [path.parse(directory).root, await fs.realpath(os.homedir()), await fs.realpath(process.cwd())]
        if (protectedPaths.some((protectedPath) => {
          const relative = path.relative(directory, protectedPath)
          return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
        })) {
          result.errors.push('Thư mục cache quá rộng để xóa các mục cũ an toàn.')
        } else {
          for (const entry of legacy) {
            try {
              await fs.rm(path.join(this.directory, entry), { recursive: true, force: true })
              result.deleted++
            } catch (error) {
              result.errors.push(`${entry}: ${error.message}`)
            }
          }
        }
      }
    }
    return result
  }
}
