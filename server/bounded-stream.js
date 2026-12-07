import { Readable } from 'node:stream'

const READ_WINDOW = 4 * 1024 * 1024

export function createBoundedStream(file, { start = 0, end = file.length - 1 } = {}) {
  let nextStart = start
  let source
  let iterator
  let reading = false
  let readRequested = false
  let ended = false
  let expected = 0
  let received = 0

  const output = new Readable({
    read() {
      requestRead()
    },
    destroy(error, callback) {
      if (source) source.destroy()
      callback(error)
    },
  })

  function requestRead() {
    if (reading) {
      readRequested = true
      return
    }
    if (ended || output.destroyed) return
    readRequested = false
    reading = true
    pump().catch((error) => {
      if (!output.destroyed) output.destroy(error)
    }).finally(() => {
      reading = false
      if (readRequested) requestRead()
    })
  }

  async function pump() {
    while (!output.destroyed) {
      if (!iterator) {
        if (nextStart > end) {
          ended = true
          output.push(null)
          return
        }
        const windowEnd = Math.min(end, nextStart + READ_WINDOW - 1)
        source = file.createReadStream({ start: nextStart, end: windowEnd })
        iterator = source[Symbol.asyncIterator]()
        expected = windowEnd - nextStart + 1
        received = 0
        nextStart = windowEnd + 1
      }
      const result = await iterator.next()
      if (output.destroyed) return
      if (result.done) {
        if (received !== expected) throw new Error('Torrent stream ended before the requested range was read')
        source = undefined
        iterator = undefined
      } else {
        received += result.value.length
        if (!output.push(result.value)) return
      }
    }
  }

  return output
}
