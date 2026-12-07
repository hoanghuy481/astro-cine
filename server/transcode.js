import ffmpeg from 'fluent-ffmpeg'

export function transcodeToMp4(file, res) {
  const input = file.createReadStream()
  const command = ffmpeg(input)
    .inputOptions(['-fflags +discardcorrupt', '-analyzeduration 10M', '-probesize 10M'])
    .videoCodec('copy')
    .audioCodec('aac')
    .audioBitrate('192k')
    .audioChannels(2)
    .format('mp4')
    .outputOptions([
      '-map 0:v:0',
      '-map 0:a:0?',
      '-movflags frag_keyframe+empty_moov+default_base_moof',
    ])
    .on('end', () => {
      if (!res.destroyed) res.end()
    })
    .on('error', (err) => {
      input.destroy()
      if (res.destroyed) return
      console.error('[TRANSCODE] FFmpeg error:', err.message)
      if (!res.headersSent) res.status(500).type('text').send(`Transcode failed: ${err.message}`)
      else res.destroy(err)
    })

  input.on('error', (err) => {
    console.error('[TRANSCODE] Input error:', err.message)
    command.kill('SIGKILL')
    if (!res.headersSent && !res.destroyed) res.status(500).type('text').send('Transcode input error')
    else if (!res.destroyed) res.destroy(err)
  })

  res.set({ 'Content-Type': 'video/mp4', 'Cache-Control': 'no-store' })
  res.on('close', () => {
    input.destroy()
    if (!res.writableFinished) command.kill('SIGKILL')
  })
  command.pipe().pipe(res, { end: false })
}
