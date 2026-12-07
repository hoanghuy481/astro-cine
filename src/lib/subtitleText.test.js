import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { normalizeSubtitleCues } from './subtitleText.ts'

test('turns escaped subtitle line breaks into actual lines', () => {
  const cues = [
    { text: 'Xin chào\\nThế giới\\NChào bạn' },
    { text: '<i>First</i>\\n\\nSecond\nThird' },
    { text: 'Ordinary text \\t unchanged' },
  ]

  normalizeSubtitleCues(cues)

  assert.deepEqual(cues.map((cue) => cue.text), [
    'Xin chào\nThế giới\nChào bạn',
    '<i>First</i>\n\nSecond\nThird',
    'Ordinary text \\t unchanged',
  ])
})
