import { useState } from 'react'
import { REACTION_EMOJIS } from '../lib/buzzer/protocol'
import { labelWidth, type CrowdLabels } from '../lib/crowd-labels'

// A phone's row of reaction buttons. Tapping one sends it; a short cooldown on the phone matches the
// room's own limit, so a button mashed faster than the room accepts doesn't look like it worked. `labels` is the
// host's own wording; what's sent is always the built-in emoji, which names the slot.
export default function ReactionBar({ labels, onReact }: { labels?: CrowdLabels['reactions']; onReact: (emoji: string) => void }) {
  const [cooling, setCooling] = useState(false)
  const [last, setLast] = useState<string | null>(null)
  // Words need more room than a round button has, so any custom word switches the row to two rows of pills.
  const wordy = REACTION_EMOJIS.some((emoji) => labelWidth(labels?.[emoji] ?? emoji) > 2)
  return (
    <div className="w-full max-w-xs" aria-label="Send a reaction">
      <div className={wordy ? 'grid grid-cols-3 gap-2' : 'flex justify-between gap-1'}>
        {REACTION_EMOJIS.map((emoji) => {
          const text = labels?.[emoji] ?? emoji
          return (
          <button
            key={emoji}
            disabled={cooling}
            onClick={() => {
              onReact(emoji)
              navigator.vibrate?.(15)
              setLast(emoji)
              setCooling(true)
              setTimeout(() => setCooling(false), 650)
            }}
            aria-label={`React ${text}`}
            className={`flex h-12 ${wordy ? 'w-full' : 'w-12'} items-center justify-center rounded-full bg-arena-800 ${labelWidth(text) > 2 ? 'text-lg tracking-wide' : 'text-2xl'} whitespace-nowrap font-display text-slate-100 transition active:scale-90 disabled:opacity-60 ${
              last === emoji && cooling ? 'ring-2 ring-hardwood-500' : ''
            }`}
          >
            {text}
          </button>
          )
        })}
      </div>
    </div>
  )
}
