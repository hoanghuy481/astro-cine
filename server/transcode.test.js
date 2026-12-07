import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createReadStream, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import express from 'express'
import { transcodeToMp4 } from './transcode.js'
import { createBoundedStream } from './bounded-stream.js'

function run(program, args) {
  const result = spawnSync(program, args, { encoding: 'utf8' })
  assert.equal(result.status, 0, `${program}: ${result.stderr}`)
  return result
}

test('streams MKV with AC3 audio as fragmented MP4 with audible AAC', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cine-transcode-test-'))
  const input = join(dir, 'input.mkv')
  const output = join(dir, 'output.mp4')
  let server
  try {
    run('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=128x72:r=10:d=2',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-c:v', 'libx264', '-c:a', 'ac3', '-shortest', input])
    const app = express()
    const file = {
      length: statSync(input).size,
      createReadStream: (range) => createReadStream(input, range),
    }
    app.get('/video', (_, res) => transcodeToMp4({ createReadStream: () => createBoundedStream(file) }, res))
    server = app.listen(0, '127.0.0.1')
    await new Promise((resolve) => server.once('listening', resolve))
    const response = await fetch(`http://127.0.0.1:${server.address().port}/video`)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /video\/mp4/)
    writeFileSync(output, Buffer.from(await response.arrayBuffer()))
    const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', output]).stdout)
    assert.ok(probe.streams.some((stream) => stream.codec_type === 'video' && stream.codec_name === 'h264'))
    assert.ok(probe.streams.some((stream) => stream.codec_type === 'audio' && stream.codec_name === 'aac'))
    const decoded = run('ffmpeg', ['-v', 'info', '-i', output, '-vn', '-af', 'volumedetect', '-f', 'null', '-'])
    const volume = decoded.stderr.match(/max_volume:\s*(-?[\d.]+) dB/)
    assert.ok(volume && Number(volume[1]) > -40, `Expected audible audio: ${decoded.stderr}`)
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve))
    rmSync(dir, { recursive: true, force: true })
  }
})

test('reports invalid input instead of returning a successful stream', async () => {
  const app = express()
  app.get('/video', (_, res) => transcodeToMp4({ createReadStream: () => Readable.from(['not a video']) }, res))
  const server = app.listen(0, '127.0.0.1')
  try {
    await new Promise((resolve) => server.once('listening', resolve))
    const response = await fetch(`http://127.0.0.1:${server.address().port}/video`)
    assert.equal(response.status, 500)
    assert.match(await response.text(), /Transcode failed/)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
