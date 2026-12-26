import { describe, expect, it } from 'vitest'
import { STICKERS } from './buzzer/protocol'
import { REACTION_MAX, STICKER_MAX, cleanCrowdLabels, fitLabel, labelWidth, reactionChoices, stickerChoices } from './crowd-labels'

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

  it('keeps the filled-in extras, however many', () => {
    expect(cleanCrowdLabels({ extraReactions: ['bruh', ' ', 5, 'nah'], extraStickers: [''] })).toEqual({ extraReactions: ['BRUH', 'NAH'] })
    expect(cleanCrowdLabels({ extraStickers: Array(50).fill('x') }).extraStickers).toHaveLength(50)
  })

  it('offers extras after the built-in ones, by slot', () => {
    expect(reactionChoices({ reactions: { '🔥': 'GOAT' }, extraReactions: ['BRUH'] })).toEqual(expect.arrayContaining([{ slot: '🔥', text: 'GOAT' }, { slot: 'extra-1', text: 'BRUH' }]))
    expect(stickerChoices({ extraStickers: ['A', 'B'] }).at(-1)).toEqual({ slot: 'extra-2', custom: 'B' })
    expect(stickerChoices()).toHaveLength(STICKERS.length)
  })

  it('survives junk', () => {
    for (const junk of [null, 'x', 3, [], { reactions: 'x', stickers: { brick: 5 } }]) expect(cleanCrowdLabels(junk)).toEqual({})
  })
})
