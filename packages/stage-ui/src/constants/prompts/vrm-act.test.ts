import { describe, expect, it } from 'vitest'

import { formatVrmActPrompt } from './vrm-act'

describe('vrm ACT prompt', () => {
  it('returns an empty prompt without motions', () => {
    expect(formatVrmActPrompt([])).toBe('')
  })

  it('describes exact motion names', () => {
    const prompt = formatVrmActPrompt(['greeting', 'peace-sign'])

    expect(prompt).toContain('<|ACT {"motion":"greeting"}|>')
    expect(prompt).toContain('<|ACT {"emotion":"happy","motion":"greeting"}|>')
    expect(prompt).toContain('- "greeting"')
    expect(prompt).toContain('- "peace-sign"')
  })
})
