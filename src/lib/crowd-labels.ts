import { REACTION_EMOJIS, STICKERS, type ExtraSlot, type StickerId, type StickerSlot } from './buzzer/protocol'

// The host's own wording for the crowd-reaction buttons and trash-talk stickers. Only the *text* is custom: a phone
// still sends the built-in emoji / sticker id, which names the slot, and the host looks up what that slot says. So
// the Worker's whitelists stand, and a phone still can't push arbitrary text to the big screen.
export interface CrowdLabels {
  /** Built-in emoji → what to show instead. */
  reactions?: Partial<Record<string, string>>
  /** Built-in sticker id → what to show instead. */
  stickers?: Partial<Record<StickerId, string>>
  /** Ones the host added, shown after the built-in ones. A phone sends "extra-1" for the first, and so on. */
  extraReactions?: string[]
  extraStickers?: string[]
}

/** Every reaction button to show: what to send, and what it says. */
export function reactionChoices(labels?: CrowdLabels): Array<{ slot: string; text: string }> {
  return [
    ...REACTION_EMOJIS.map((emoji) => ({ slot: emoji as string, text: labels?.reactions?.[emoji] ?? emoji })),
    ...(labels?.extraReactions ?? []).map((text, i) => ({ slot: extraSlot(i), text })),
  ]
}

/** Every sticker to show. `custom` is the host's own text; without it, the built-in sticker's icon and label apply. */
export function stickerChoices(labels?: CrowdLabels): Array<{ slot: StickerId; custom?: string } | { slot: ExtraSlot; custom: string }> {
  return [
    ...STICKERS.map(({ id }) => ({ slot: id, custom: labels?.stickers?.[id] })),
    ...(labels?.extraStickers ?? []).map((custom, i) => ({ slot: extraSlot(i), custom })),
  ]
}

const extraSlot = (index: number): ExtraSlot => `extra-${index + 1}`

export const isExtraSlot = (slot: StickerSlot): slot is ExtraSlot => slot.startsWith('extra-')

/** Longest text that fits a phone's round reaction button, and a sticker slab. Measured by `labelWidth`. */
export const REACTION_MAX = 6
export const STICKER_MAX = 12

const WIDE = /\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u20e3\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uff00-\uff60]/u
const segmenter = new Intl.Segmenter()
const graphemes = (text: string) => [...segmenter.segment(text)].map((s) => s.segment)
const graphemeWidth = (g: string) => (WIDE.test(g) ? 2 : 1)

/** How much room a label takes: one per character, two for an emoji (or any other double-width character). */
export function labelWidth(text: string): number {
  return graphemes(text).reduce((sum, g) => sum + graphemeWidth(g), 0)
}

/** Caps, single spaces, and cut to `max` without ever splitting an emoji. Safe to run on every keystroke. */
export function fitLabel(text: string, max: number): string {
  let out = ''
  let width = 0
  for (const g of graphemes(text.toUpperCase().replace(/\s+/g, ' ').trimStart())) {
    width += graphemeWidth(g)
    if (width > max) break
    out += g
  }
  return out
}

/** Keeps only real slots whose text is non-blank and differs from the built-in, and the non-blank extras. */
export function cleanCrowdLabels(raw: unknown): CrowdLabels {
  const { reactions, stickers, extraReactions, extraStickers } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, Record<string, unknown> | undefined>
  const pick = (slots: Array<{ key: string; label: string }>, from: Record<string, unknown> | undefined, max: number) => {
    const entries = slots.flatMap(({ key, label }) => {
      const value = from?.[key]
      const text = typeof value === 'string' ? fitLabel(value, max).trim() : ''
      return text && text !== label ? [[key, text] as const] : []
    })
    return entries.length > 0 ? Object.fromEntries(entries) : undefined
  }
  const extras = (from: unknown, max: number) => {
    if (!Array.isArray(from)) return undefined
    const texts = from.map((t) => (typeof t === 'string' ? fitLabel(t, max).trim() : '')).filter(Boolean)
    return texts.length > 0 ? texts : undefined
  }
  const out: CrowdLabels = {}
  const r = pick(REACTION_EMOJIS.map((e) => ({ key: e, label: e })), reactions, REACTION_MAX)
  const s = pick(STICKERS.map((x) => ({ key: x.id, label: x.label })), stickers, STICKER_MAX)
  if (r) out.reactions = r
  if (s) out.stickers = s
  const er = extras(extraReactions, REACTION_MAX)
  const es = extras(extraStickers, STICKER_MAX)
  if (er) out.extraReactions = er
  if (es) out.extraStickers = es
  return out
}

const KEY = 'gts.crowdLabels.v1'

export function getCrowdLabels(): CrowdLabels {
  try {
    return cleanCrowdLabels(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    return {}
  }
}

/** Saves the cleaned-up labels and returns them. */
export function setCrowdLabels(labels: CrowdLabels): CrowdLabels {
  const clean = cleanCrowdLabels(labels)
  try {
    if (Object.keys(clean).length > 0) localStorage.setItem(KEY, JSON.stringify(clean))
    else localStorage.removeItem(KEY)
  } catch {
    // Best-effort only.
  }
  return clean
}
