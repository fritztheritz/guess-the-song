import { describe, expect, it } from 'vitest'
import { STICKERS } from './buzzer/protocol'
import { REACTION_MAX, STICKER_MAX, cleanCrowdLabels, fitLabel, labelWidth } from './crowd-labels'

describe('fitLabel', () => {
  it('caps the text, collapses spaces and cuts to the limit', () => {
    expect(fitLabel('  bruh   moment for real', 12)).toBe('BRUH MOMENT ')
    expect(fitLabel('sheesh!!', REACTION_MAX)).toBe('SHEESH')
  })

  it('counts an emoji as two and never splits one', () => {
    expect(labelWidth('👨‍👩‍👧')).toBe(2)
    expect(labelWidth('🇺🇸')).toBe(2)
    expect(labelWidth('❤️')).toBe(2)
    expect(fitLabel('GO👨‍👩‍👧👍🏽🔥', 6)).toBe('GO👨‍👩‍👧👍🏽')
    expect(fitLabel('BRUHS🔥', 6)).toBe('BRUHS')
  })

  it('leaves room for every built-in sticker', () => {
    for (const s of STICKERS) expect(fitLabel(s.label, STICKER_MAX)).toBe(s.label)
  })
})

describe('cleanCrowdLabels', () => {
  it('keeps real changes and drops blanks, built-ins and unknown slots', () => {
    expect(cleanCrowdLabels({ reactions: { '🔥': 'goat', '👏': '  ', '😂': '😂', '🍕': 'x' }, stickers: { brick: 'cooked ', swish: 'swish', nope: 'x' } })).toEqual({
      reactions: { '🔥': 'GOAT' },
      stickers: { brick: 'COOKED' },
    })
  })

  it('survives junk', () => {
    for (const junk of [null, 'x', 3, [], { reactions: 'x', stickers: { brick: 5 } }]) expect(cleanCrowdLabels(junk)).toEqual({})
  })
})
