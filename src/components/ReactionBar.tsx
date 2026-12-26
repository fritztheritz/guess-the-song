import { useState } from 'react'
import { labelWidth, reactionChoices, type CrowdLabels } from '../lib/crowd-labels'

// A phone's row of reaction buttons. Tapping one sends it; a short cooldown on the phone matches the
// room's own limit, so a button mashed faster than the room accepts doesn't look like it worked. `labels` is the
// host's own wording and additions; what's sent is only ever the slot, never the text.
export default function ReactionBar({ labels, onReact }: { labels?: CrowdLabels; onReact: (slot: string) => void }) {
  const [cooling, setCooling] = useState(false)
  const [last, setLast] = useState<string | null>(null)
  const choices = reactionChoices(labels)
  // One row of round buttons only holds the six emoji: a word, or an added reaction, switches to rows of pills.
  const wordy = choices.length > 6 || choices.some((c) => labelWidth(c.text) > 2)
  return (
    <div className="w-full max-w-xs" aria-label="Send a reaction">
      <div className={wordy ? 'grid grid-cols-3 gap-2' : 'flex justify-between gap-1'}>
        {choices.map(({ slot, text }) => (
          <button
            key={slot}
            disabled={cooling}
            onClick={() => {
              onReact(slot)
              navigator.vibrate?.(15)
              setLast(slot)
              setCooling(true)
              setTimeout(() => setCooling(false), 650)
            }}
            aria-label={`React ${text}`}
            className={`flex h-12 ${wordy ? 'w-full' : 'w-12'} items-center justify-center rounded-full bg-arena-800 ${labelWidth(text) > 2 ? 'text-lg tracking-wide' : 'text-2xl'} whitespace-nowrap font-display text-slate-100 transition active:scale-90 disabled:opacity-60 ${
              last === slot && cooling ? 'ring-2 ring-hardwood-500' : ''
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}
