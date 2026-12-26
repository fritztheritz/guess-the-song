import { useEffect, useState } from 'react'
import { Icon } from './Icon'

/** How long the bid button ignores taps after someone else's raise has changed the amount on it. */
const RELABEL_GUARD_MS = 500

// Raise-or-pass controls for the Song Auction, shared by the phone screen (large) and the host's player cards
// (compact). The amount someone dialled in sticks while others raise; it only moves up if it's been overtaken.
export default function BidControls({ highBid, money, who, compact, onBid, onPass }: { highBid: number; money: number; who?: string; compact?: boolean; onBid: (amount: number) => void; onPass: () => void }) {
  const min = highBid + 1
  const [wanted, setWanted] = useState(min)
  const amount = Math.min(money, Math.max(min, wanted))
  // Someone else's raise just turned "BID $4" into "BID $5" under a thumb already on its way down: hold off for a
  // beat, so nobody spends more than the number they meant to tap.
  const [settledAt, setSettledAt] = useState(highBid)
  useEffect(() => {
    const timer = setTimeout(() => setSettledAt(highBid), RELABEL_GUARD_MS)
    return () => clearTimeout(timer)
  }, [highBid])
  const relabelled = wanted < min && settledAt !== highBid
  const forWhom = who ? ` for ${who}` : ''
  const step = `shrink-0 rounded-full border border-arena-500 text-white enabled:hover:border-hardwood-500 disabled:opacity-30 ${compact ? 'h-11 w-11 text-xl' : 'h-14 w-14 text-3xl'}`

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`Lower the bid${forWhom}`} onClick={() => setWanted(amount - 1)} disabled={amount <= min} className={step}>
          −
        </button>
        <button
          type="button"
          onClick={() => onBid(amount)}
          disabled={relabelled}
          aria-label={`Bid $${amount}${forWhom}`}
          className={`min-w-0 flex-1 rounded-full bg-hardwood-500 font-display tracking-wide text-arena-950 transition-transform enabled:hover:bg-hardwood-400 enabled:active:scale-95 disabled:opacity-60 ${compact ? 'h-11 text-xl' : 'h-16 text-3xl'}`}
        >
          BID ${amount}
        </button>
        <button type="button" aria-label={`Raise the bid${forWhom}`} onClick={() => setWanted(amount + 1)} disabled={amount >= money} className={step}>
          +
        </button>
      </div>
      <button
        type="button"
        onClick={onPass}
        aria-label={`Pass${forWhom}`}
        className={`w-full rounded-full border-2 border-arena-500 font-semibold text-slate-200 hover:border-scoreboard-500 hover:text-scoreboard-500 ${compact ? 'h-11 text-sm' : 'h-14 text-lg'}`}
      >
        <Icon name="x" /> Pass
      </button>
    </div>
  )
}
