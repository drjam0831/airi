import { describe, expect, it } from 'vitest'

import { activeEmotionOf, normalizeActPayload } from './payloads'

describe('normalizeActPayload', () => {
  it('normalizes object emotion and motion from ACT payloads', () => {
    expect(normalizeActPayload({
      emotion: { name: 'happy', intensity: 0.8 },
      motion: 'nod',
    })).toEqual({
      emotion: { name: 'happy', intensity: 0.8 },
      motion: 'nod',
    })
  })

  it('normalizes string emotion and trims motion cues', () => {
    expect(normalizeActPayload({
      emotion: 'surprised',
      motion: ' lean forward ',
    })).toEqual({
      emotion: { name: 'surprised', intensity: 1 },
      motion: 'lean forward',
    })
  })

  it('clamps emotion intensity into the supported range', () => {
    expect(normalizeActPayload({
      emotion: { name: 'happy', intensity: 2 },
    })).toEqual({
      emotion: { name: 'happy', intensity: 1 },
    })
  })

  it('normalizes timed and persistent Live2D expressions', () => {
    expect(normalizeActPayload({
      expression: ' 05_Angry ',
    })).toEqual({
      expression: { name: '05_Angry' },
    })

    expect(normalizeActPayload({
      expression: { name: ' 08_EyeCheerful ', duration: 3 },
    })).toEqual({
      expression: { name: '08_EyeCheerful', duration: 3 },
    })
  })

  it('normalizes a null expression as an explicit reset', () => {
    expect(normalizeActPayload({ expression: null })).toEqual({ expression: null })
  })
})

describe('activeEmotionOf', () => {
  it('reads the emotion of the last ACT token that sets one', () => {
    expect(activeEmotionOf([
      '<|ACT {"emotion":"happy"}|>',
      '<|DELAY 1|>',
      '<|ACT {"emotion":{"name":"sad","intensity":0.4}}|>',
    ])).toEqual({ name: 'sad', intensity: 0.4 })
  })

  it('keeps the emotion across tokens that do not set a supported one', () => {
    expect(activeEmotionOf([
      '<|ACT {"emotion":"curious"}|>',
      '<|ACT {"motion":"nod"}|>',
      '<|ACT {"emotion":"sleepy"}|>',
      '<|ACT {broken|>',
      '<|DELAY 2|>',
    ])).toEqual({ name: 'curious', intensity: 1 })
  })

  it('reads no emotion before the first ACT token sets one', () => {
    expect(activeEmotionOf([])).toBeUndefined()
    expect(activeEmotionOf(['<|DELAY 1|>', '<|ACT {"motion":"nod"}|>'])).toBeUndefined()
  })
})
