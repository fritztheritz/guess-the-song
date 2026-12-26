import type { CSSProperties } from 'react'
import type { StickerSlot } from '../lib/buzzer/protocol'
import { isExtraSlot } from '../lib/crowd-labels'
import { STICKER_ICON, stickerLabel } from '../lib/sticker-icons'
import type { FloatingSticker } from '../lib/use-stickers'
import { Icon } from './Icon'

/** One sticker slab: heavy caps on the sending team's colour, a hard shadow, a dashed die-cut edge. */
export function StickerSlab({ sticker, label, color, className = '' }: { sticker: StickerSlot; label?: string; color: string; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-2 whitespace-nowrap border-2 border-dashed border-[#050a1c]/55 px-4 py-1.5 font-display text-4xl leading-none tracking-wider text-[#050a1c] shadow-[5px_5px_0_0_rgb(0_0_0/0.5)] ${className}`}
      style={{ background: color }}
    >
      {/* The built-in icons illustrate the built-in words, so custom text goes without. */}
      {label || isExtraSlot(sticker) ? (
        label
      ) : (
        <>
          <Icon name={STICKER_ICON[sticker]} /> {stickerLabel(sticker)}
        </>
      )}
    </span>
  )
}

// Trash-talk stickers stuck over whatever's on screen: purely decorative, never intercepts clicks. Each is shifted
// left by the same share of its own width as its spot across the screen, so a long one can't run off the edge.
export default function StickerLayer({ stickers }: { stickers: FloatingSticker[] }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden>
      {stickers.map((s) => (
        <div key={s.id} className="animate-sticker-slam absolute" style={{ left: `${s.x}%`, translate: `-${s.x}% 0`, top: `${s.y}%`, '--tilt': `${s.rotate}deg` } as CSSProperties}>
          <StickerSlab sticker={s.sticker} label={s.label} color={s.color} className="sm:text-6xl" />
          <div className="mt-2 flex justify-center">
            <span className="rounded-full bg-black/70 px-3 py-1 text-sm font-semibold text-slate-100">
              {s.name}
              <span className="text-slate-400"> · {s.teamName}</span>
              {s.targetName && <span className="text-hardwood-400"> ▸ {s.targetName}</span>}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}
