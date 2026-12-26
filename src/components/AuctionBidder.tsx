import type { PhoneRoundState } from '../lib/buzzer/protocol'
import { priceLabel } from '../lib/auction'
import BidControls from './BidControls'
import { Icon } from './Icon'
import { PhoneBanner, PhoneSongCard } from './PhoneParts'

type Auction = NonNullable<PhoneRoundState['auction']>

// Phone side of the Song Auction: the song up for sale, the high bid, and this player's money and roster. The host
// settles every bid, so what's shown here is always the host's word.
export default function AuctionBidder({
  state,
  teams,
  myId,
  onBid,
  onPass,
}: {
  state: Auction
  teams: PhoneRoundState['teams']
  /** null = just watching. */
  myId: string | null
  onBid: (amount: number) => void
  onPass: () => void
}) {
  const me = myId ? state.wallets[myId] : undefined
  const nameOf = (id: string) => (id === myId ? 'You' : (teams.find((t) => t.id === id)?.name ?? '…'))
  const leading = state.bid.teamId === myId
  const roster = me && (
    <div className="rounded-xl border border-arena-600 bg-arena-800/60 p-3 text-left">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-xs uppercase tracking-widest text-slate-500">
          Your songs {me.songs.length}/{state.spots}
        </span>
        <span className="font-display text-2xl text-scoreboard-green">${me.money} left</span>
      </div>
      <ul className="space-y-1" aria-label="Your songs">
        {Array.from({ length: state.spots }, (_, i) => {
          const s = me.songs[i]
          return (
            <li key={i} className={`flex justify-between gap-3 rounded-lg px-2.5 py-1.5 text-sm ${s ? 'bg-arena-700/60 text-slate-100' : 'border border-dashed border-arena-600 text-slate-500'}`}>
              <span className="truncate">{s ? s.title : 'Open spot'}</span>
              {s && <span className="shrink-0 font-semibold text-hardwood-400">{priceLabel(s.price)}</span>}
            </li>
          )
        })}
      </ul>
    </div>
  )

  if (state.stage === 'final') {
    return (
      <div className="w-full max-w-xs space-y-3">
        <PhoneBanner tone="accent" title="AUCTION OVER">
          Everyone's roster is on the screen. Now argue about it.
        </PhoneBanner>
        {roster}
      </div>
    )
  }

  return (
    <div className="w-full max-w-xs space-y-3">
      <PhoneSongCard title={state.song.title} artist={state.song.artist} artworkUrl={state.song.artworkUrl} />

      {state.stage === 'sold' ? (
        <PhoneBanner tone={leading ? 'good' : 'neutral'} title={leading ? <><Icon name="check" /> IT'S YOURS</> : 'SOLD'}>
          {nameOf(state.bid.teamId)} got it for ${state.bid.amount}.
        </PhoneBanner>
      ) : (
        <>
          <div aria-live="polite" className="text-center">
            <div className="text-xs uppercase tracking-widest text-slate-500">High bid</div>
            <div className="font-display text-5xl leading-none text-white">${state.bid.amount}</div>
            <div className={`text-sm font-semibold ${leading ? 'text-scoreboard-green' : 'text-slate-300'}`}>{nameOf(state.bid.teamId)}</div>
          </div>
          {me && myId ? (
            leading ? (
              <PhoneBanner title="YOU'RE WINNING">If everyone else passes, it's yours for ${state.bid.amount}.</PhoneBanner>
            ) : state.canBid.includes(myId) ? (
              <BidControls key={state.index} highBid={state.bid.amount} money={me.money} onBid={onBid} onPass={onPass} />
            ) : me.songs.length >= state.spots ? (
              <PhoneBanner tone="neutral" title="ROSTER FULL">You've got all your songs. Sit back and watch.</PhoneBanner>
            ) : state.passed.includes(myId) ? (
              <PhoneBanner tone="neutral" title="YOU PASSED">You're back in on the next song.</PhoneBanner>
            ) : me.money === 0 ? (
              <PhoneBanner tone="neutral" title="OUT OF MONEY">Your open spots get leftover songs, free, at the end.</PhoneBanner>
            ) : (
              <PhoneBanner tone="neutral" title="TOO RICH FOR YOU">You only have ${me.money}. You're back in on the next song.</PhoneBanner>
            )
          ) : (
            <p className="text-center text-sm text-slate-400">Just watching the bidding.</p>
          )}
        </>
      )}
      {roster}
    </div>
  )
}
