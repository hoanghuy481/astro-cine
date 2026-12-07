export function normalizeSubtitleCues(cues: { text: string }[]) {
  for (const cue of cues) {
    cue.text = cue.text.replace(/\\[nN]/g, '\n')
  }
}
