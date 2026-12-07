/**
 * Caption-QA: Validate subtitles against Netflix, BBC, DCMP standards
 * Lightweight implementation for real-time validation in browser
 */

export type CaptionStandard = 'netflix-adult' | 'netflix-kids' | 'bbc' | 'dcmp'

interface ValidationRule {
  maxCharsPerSecond: number
  maxCharsPerLine: number
  maxLinesPerCue: number
  minTimeOnScreen: number
  maxTimeOnScreen: number
  minGapBetweenCues: number
}

const STANDARDS: Record<CaptionStandard, ValidationRule> = {
  'netflix-adult': {
    maxCharsPerSecond: 20,
    maxCharsPerLine: 42,
    maxLinesPerCue: 2,
    minTimeOnScreen: 5 / 6,
    maxTimeOnScreen: 7,
    minGapBetweenCues: 2 / 24, // 2 frames at 24fps
  },
  'netflix-kids': {
    maxCharsPerSecond: 17,
    maxCharsPerLine: 42,
    maxLinesPerCue: 2,
    minTimeOnScreen: 5 / 6,
    maxTimeOnScreen: 7,
    minGapBetweenCues: 2 / 24,
  },
  bbc: {
    maxCharsPerSecond: 180 / 60, // ~3 chars/sec = 180 words/min / 60 chars per word
    maxCharsPerLine: 37,
    maxLinesPerCue: 2,
    minTimeOnScreen: 0,
    maxTimeOnScreen: 999,
    minGapBetweenCues: 1,
  },
  dcmp: {
    maxCharsPerSecond: 160 / 60,
    maxCharsPerLine: 999,
    maxLinesPerCue: 2,
    minTimeOnScreen: 1.167, // 40 frames at 24fps
    maxTimeOnScreen: 6,
    minGapBetweenCues: 0,
  },
}

interface SubtitleCue {
  startTime: number
  endTime: number
  text: string
  line?: string
}

interface ValidationIssue {
  cueIndex: number
  rule: string
  severity: 'error' | 'warning'
  value: number
  limit: number
  message: string
}

export function parseSRT(content: string): SubtitleCue[] {
  const cues: SubtitleCue[] = []
  const blocks = content.split('\n\n').filter((b) => b.trim())

  for (const block of blocks) {
    const lines = block.split('\n')
    if (lines.length < 3) continue

    const timeLine = lines[1]
    const timeMatch = timeLine.match(/(\d{2}):(\d{2}):(\d{2}),(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2}),(\d{3})/)
    if (!timeMatch) continue

    const [, h1, m1, s1, ms1, h2, m2, s2, ms2] = timeMatch
    const startTime = Number(h1) * 3600 + Number(m1) * 60 + Number(s1) + Number(ms1) / 1000
    const endTime = Number(h2) * 3600 + Number(m2) * 60 + Number(s2) + Number(ms2) / 1000
    const text = lines.slice(2).join('\n').trim()

    cues.push({ startTime, endTime, text })
  }

  return cues
}

export function parseVTT(content: string): SubtitleCue[] {
  const cues: SubtitleCue[] = []
  const lines = content.split('\n')
  let i = 0

  // Skip header
  while (i < lines.length && !lines[i].includes('-->')) i++

  while (i < lines.length) {
    const timeLine = lines[i]
    if (!timeLine.includes('-->')) {
      i++
      continue
    }

    const timeMatch = timeLine.match(/(\d{1,2}):(\d{2}):(\d{2})\.(\d{3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})\.(\d{3})/)
    if (!timeMatch) {
      i++
      continue
    }

    const [, h1, m1, s1, ms1, h2, m2, s2, ms2] = timeMatch
    const startTime = Number(h1) * 3600 + Number(m1) * 60 + Number(s1) + Number(ms1) / 1000
    const endTime = Number(h2) * 3600 + Number(m2) * 60 + Number(s2) + Number(ms2) / 1000

    i++
    const textLines: string[] = []
    while (i < lines.length && lines[i].trim() && !lines[i].includes('-->')) {
      textLines.push(lines[i].trim())
      i++
    }

    const text = textLines.join('\n')
    if (text) cues.push({ startTime, endTime, text })
  }

  return cues
}

function countCharacters(text: string): number {
  return text.replace(/<[^>]*>/g, '').replace(/\{[^}]*\}/g, '').length
}

function countWords(text: string): number {
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/\{[^}]*\}/g, '')
    .split(/\s+/)
    .filter((w) => /[a-zA-Z0-9]/.test(w)).length
}

export function validateSubtitles(cues: SubtitleCue[], standard: CaptionStandard = 'netflix-adult'): ValidationIssue[] {
  const rules = STANDARDS[standard]
  const issues: ValidationIssue[] = []

  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i]
    const duration = cue.endTime - cue.startTime
    const lines = cue.text.split('\n')
    const chars = countCharacters(cue.text)

    // Check reading speed
    const charsPerSecond = chars / duration
    if (charsPerSecond > rules.maxCharsPerSecond) {
      issues.push({
        cueIndex: i,
        rule: 'reading-speed',
        severity: 'error',
        value: Math.round(charsPerSecond * 100) / 100,
        limit: rules.maxCharsPerSecond,
        message: `Reading speed too fast: ${charsPerSecond.toFixed(1)} chars/sec (limit: ${rules.maxCharsPerSecond})`,
      })
    }

    // Check line length
    for (const line of lines) {
      const lineChars = countCharacters(line)
      if (lineChars > rules.maxCharsPerLine) {
        issues.push({
          cueIndex: i,
          rule: 'line-length',
          severity: 'error',
          value: lineChars,
          limit: rules.maxCharsPerLine,
          message: `Line too long: ${lineChars} chars (limit: ${rules.maxCharsPerLine})`,
        })
      }
    }

    // Check lines per cue
    if (lines.length > rules.maxLinesPerCue) {
      issues.push({
        cueIndex: i,
        rule: 'lines-per-cue',
        severity: 'error',
        value: lines.length,
        limit: rules.maxLinesPerCue,
        message: `Too many lines: ${lines.length} (limit: ${rules.maxLinesPerCue})`,
      })
    }

    // Check time on screen
    if (duration < rules.minTimeOnScreen) {
      issues.push({
        cueIndex: i,
        rule: 'min-time-on-screen',
        severity: 'warning',
        value: Math.round(duration * 1000) / 1000,
        limit: rules.minTimeOnScreen,
        message: `Cue too short: ${duration.toFixed(2)}s (minimum: ${rules.minTimeOnScreen.toFixed(2)}s)`,
      })
    }

    if (duration > rules.maxTimeOnScreen) {
      issues.push({
        cueIndex: i,
        rule: 'max-time-on-screen',
        severity: 'warning',
        value: Math.round(duration * 1000) / 1000,
        limit: rules.maxTimeOnScreen,
        message: `Cue too long: ${duration.toFixed(2)}s (maximum: ${rules.maxTimeOnScreen.toFixed(2)}s)`,
      })
    }

    // Check gap to next cue
    if (i < cues.length - 1) {
      const gap = cues[i + 1].startTime - cue.endTime
      if (gap < rules.minGapBetweenCues && gap > -0.001) {
        issues.push({
          cueIndex: i,
          rule: 'gap-between-cues',
          severity: 'warning',
          value: Math.round(gap * 1000) / 1000,
          limit: rules.minGapBetweenCues,
          message: `Gap to next cue too small: ${gap.toFixed(3)}s (minimum: ${rules.minGapBetweenCues.toFixed(3)}s)`,
        })
      }
    }

    // Check overlaps
    if (i < cues.length - 1 && cue.endTime > cues[i + 1].startTime) {
      issues.push({
        cueIndex: i,
        rule: 'overlap',
        severity: 'error',
        value: cue.endTime - cues[i + 1].startTime,
        limit: 0,
        message: `Cue overlaps with next cue by ${(cue.endTime - cues[i + 1].startTime).toFixed(3)}s`,
      })
    }
  }

  return issues
}

export function summarizeValidation(issues: ValidationIssue[], totalCues: number): string {
  const errors = issues.filter((i) => i.severity === 'error').length
  const warnings = issues.filter((i) => i.severity === 'warning').length
  const passed = totalCues - new Set(issues.map((i) => i.cueIndex)).size

  return `${passed}/${totalCues} cues pass validation | ${errors} errors | ${warnings} warnings`
}
