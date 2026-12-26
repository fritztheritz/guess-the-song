import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import BackLink from '../components/BackLink'
import { getTierList } from '../lib/storage/tierlist-repository'
import { BuzzerSocket, type SocketStatus } from '../lib/buzzer/buzzer-socket'
import { generateRoomCode, isBuzzerConfigured } from '../lib/buzzer/config'
import type { BuzzerPlayer, PhoneRoundState } from '../lib/buzzer/protocol'
import {
  DEFAULT_BUDGET,
  DEFAULT_SPOTS,
  MAX_BUDGET,
  MAX_PLAYERS,
  MAX_SPOTS,
  MIN_BUDGET,
  MIN_PLAYERS,
  MIN_SPOTS,
  applyPhoneMessage,
  auctionSummary,
  canBid,
  nextSong,
  passBid,
  placeBid,
  priceLabel,
  songsNeeded,
  spotsLeft,
  startAuction,
  upNext,
  type AuctionPlayer,
  type AuctionSeat,
  type AuctionState,
} from '../lib/auction'
import { TEAM_AVATARS, teamColorForIndex } from '../types'
import type { TierListSong } from '../types/tierlist'
import { useSongClip } from '../lib/audio/use-song-clip'
import { useFeatureFlag } from '../state/feature-flags-context'
import { useConfirm } from '../state/confirm-context'
import { useToast } from '../state/toast-context'
import ConnectionBanner from '../components/ConnectionBanner'
import JoinLink from '../components/JoinLink'
import JoinQrCode from '../components/JoinQrCode'
import Confetti from '../components/Confetti'
import SoundControl from '../components/SoundControl'
import ArtPlaceholder from '../components/ArtPlaceholder'
import BidControls from '../components/BidControls'
import Button from '../components/ui/Button'
import EmptyState from '../components/ui/EmptyState'
import Panel from '../components/ui/Panel'
import TextInput from '../components/ui/TextInput'
import { Icon } from '../components/Icon'
import { playFanfare, playHorn, playTick } from '../lib/sound-effects'
import { useWakeLock } from '../lib/use-wake-lock'

type BidInput = 'phones' | 'screen'

const SAVE_PREFIX = 'gts.auction.v1.'
const MAX_UNDO = 100

interface Saved {
  code: string
  input: BidInput
  seats: AuctionSeat[]
  budget: number
  spots: number
  /** null = still in the lobby. */
  game: AuctionState | null
}

function loadSaved(listId: string, songs: TierListSong[]): Saved | null {
  try {
    const raw = localStorage.getItem(SAVE_PREFIX + listId)
    if (!raw) return null
    const s = JSON.parse(raw) as Saved
    if (!s.code || !Array.isArray(s.seats) || s.seats.length < MIN_PLAYERS) return null
    // A song that's since been removed from the list can't be auctioned — keep the players, drop the game.
    const ids = new Set(songs.map((x) => x.id))
    return s.game && !s.game.order.every((id) => ids.has(id)) ? { ...s, game: null } : s
  } catch {
    return null
  }
}

/** A new seat, in the first colour and mascot nobody at the table is using. */
function newSeat(taken: AuctionSeat[]): AuctionSeat {
  let i = 0
  while (i < MAX_PLAYERS && taken.some((s) => s.color === teamColorForIndex(i))) i++
  return { id: crypto.randomUUID(), name: '', color: teamColorForIndex(i), avatar: TEAM_AVATARS[i % TEAM_AVATARS.length] }
}

const makeSeats = (count: number): AuctionSeat[] => Array.from({ length: count }).reduce<AuctionSeat[]>((seats) => [...seats, newSeat(seats)], [])

const seatName = (seat: AuctionSeat, i: number): string => seat.name.trim() || `Player ${i + 1}`

function Setting({ label, hint, value, unit = '', min, max, step = 1, onChange }: { label: string; hint: string; value: number; unit?: string; min: number; max: number; step?: number; onChange: (n: number) => void }) {
  const button = 'h-11 w-11 rounded-full border border-arena-500 text-xl text-white enabled:hover:border-hardwood-500 disabled:opacity-40'
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-arena-600 px-4 py-3">
      <div>
        <div className="text-sm font-semibold text-slate-100">{label}</div>
        <div className="text-xs text-slate-500">{hint}</div>
      </div>
      <div className="flex items-center gap-2" role="group" aria-label={label}>
        <button type="button" aria-label={`Lower ${label}`} onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} className={button}>
          −
        </button>
        <span className="w-16 text-center font-display text-4xl text-white" aria-live="polite">
          {unit}
          {value}
        </span>
        <button type="button" aria-label={`Raise ${label}`} onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} className={button}>
          +
        </button>
      </div>
    </div>
  )
}

function Cover({ song, className }: { song: TierListSong; className: string }) {
  return (
    <div className={`shrink-0 overflow-hidden bg-arena-800 ${className}`}>
      {song.artworkUrl ? <img src={song.artworkUrl} alt="" className="h-full w-full object-cover" /> : <ArtPlaceholder seed={`${song.title} ${song.artist}`} />}
    </div>
  )
}

// Song Auction — a draft with money. Everyone gets the same budget; random songs from the tier list come up one at a
// time and go to the highest bidder, until every roster is full. Bids come from phones or are entered on this screen.
// There's no winner: it ends on the rosters, and the room argues it out.
export default function SongAuction() {
  const { tierListId = '' } = useParams()
  useWakeLock(true)
  const confirm = useConfirm()
  const showToast = useToast()
  const list = useMemo(() => getTierList(tierListId), [tierListId])
  const songById = useMemo(() => new Map((list?.songs ?? []).map((s) => [s.id, s])), [list])
  const phonesAvailable = useFeatureFlag('phone-buzzer') && isBuzzerConfigured()

  const [saved] = useState(() => loadSaved(tierListId, list?.songs ?? []))
  const [code] = useState(() => saved?.code ?? generateRoomCode())
  const [chosenInput, setInput] = useState<BidInput>(saved?.input ?? 'phones')
  const [seats, setSeats] = useState<AuctionSeat[]>(() => saved?.seats ?? makeSeats(4))
  const [budget, setBudget] = useState(saved?.budget ?? DEFAULT_BUDGET)
  const [spots, setSpots] = useState(saved?.spots ?? DEFAULT_SPOTS)
  const [game, setGame] = useState<AuctionState | null>(saved?.game ?? null)
  const [history, setHistory] = useState<AuctionState[]>([])
  const [showAllControls, setShowAllControls] = useState(false)
  const [players, setPlayers] = useState<BuzzerPlayer[]>([])
  const [status, setStatus] = useState<SocketStatus>('connecting')
  const socketRef = useRef<BuzzerSocket | null>(null)
  const playersRef = useRef<BuzzerPlayer[]>([])
  // The latest game, for bids landing back to back before a render.
  const gameRef = useRef(game)

  const input: BidInput = phonesAvailable ? chosenInput : 'screen'
  const usingPhones = input === 'phones'
  const song = game && game.phase !== 'done' ? songById.get(game.order[game.index]) : undefined
  const clip = useSongClip(song)
  const joined = useMemo(() => new Set(usingPhones ? players.map((p) => p.teamId) : []), [players, usingPhones])

  useEffect(() => {
    try {
      localStorage.setItem(SAVE_PREFIX + tierListId, JSON.stringify({ code, input: chosenInput, seats, budget, spots, game } satisfies Saved))
    } catch {
      // Storage unavailable — the auction still works, it just won't survive a reload.
    }
  }, [tierListId, code, chosenInput, seats, budget, spots, game])

  // Every change to a running auction goes through here, so each one can be undone and makes its sound.
  const update = useCallback((change: (g: AuctionState) => AuctionState) => {
    const prev = gameRef.current
    if (!prev) return
    const next = change(prev)
    if (next === prev) return
    gameRef.current = next
    setGame(next)
    setHistory((h) => [...h.slice(1 - MAX_UNDO), prev])
    if (next.phase === 'done') playFanfare()
    else if (next.phase === 'sold') playHorn()
    else if (next.bid.amount > prev.bid.amount) playTick()
  }, [])

  function undo() {
    const prev = history[history.length - 1]
    if (!prev) return
    gameRef.current = prev
    setGame(prev)
    setHistory((h) => h.slice(0, -1))
  }

  function setNewGame(next: AuctionState | null) {
    gameRef.current = next
    setGame(next)
    setHistory([])
  }

  // ---- Phones.
  useEffect(() => {
    if (!usingPhones || !list) return
    const s = new BuzzerSocket(code, 'host')
    const offStatus = s.onStatus(setStatus)
    const off = s.onMessage((msg) => {
      if (msg.type === 'roster') {
        playersRef.current = msg.players
        setPlayers(msg.players)
      } else if (msg.type === 'guess') {
        const bidder = playersRef.current.find((p) => p.connId === msg.connId)?.teamId
        if (bidder) update((g) => applyPhoneMessage(g, bidder, msg.text))
      } else if (msg.type === 'state' && msg.buzzState === 'closed' && gameRef.current?.phase === 'bidding') {
        // The room lost its state (host just connected / room recycled) — let bids through again.
        s.send({ type: 'open' })
      }
    })
    s.connect()
    socketRef.current = s
    return () => {
      s.send({ type: 'close' })
      off()
      offStatus()
      s.close()
      socketRef.current = null
      setPlayers([])
      setStatus('connecting')
    }
  }, [usingPhones, list, code, update])

  const phase = game?.phase
  useEffect(() => {
    socketRef.current?.send({ type: phase === 'bidding' ? 'open' : 'close' })
  }, [usingPhones, status, phase])

  // What phones see.
  useEffect(() => {
    const socket = socketRef.current
    if (!usingPhones || !socket || !list) return
    const people: AuctionSeat[] = game ? game.players : seats.map((s, i) => ({ ...s, name: seatName(s, i) }))
    const current = game ? songById.get(game.order[game.index]) : undefined
    const state: PhoneRoundState = {
      gameName: list.name,
      possessionIndex: game?.index ?? 0,
      totalPossessions: game?.order.length ?? 0,
      phase: !game ? 'intro' : game.phase === 'done' ? 'final' : 'clue',
      mode: 'auction',
      clueText: null,
      revealed: null,
      teams: people.map((p) => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar, score: game?.players.find((x) => x.id === p.id)?.money ?? budget })),
      auction:
        game && current
          ? {
              stage: game.phase === 'done' ? 'final' : game.phase,
              index: game.index,
              total: game.order.length,
              spots: game.spots,
              song: { title: current.title, artist: current.artist, artworkUrl: current.artworkUrl },
              bid: { teamId: game.bid.playerId, amount: game.bid.amount },
              passed: game.passed,
              canBid: game.players.filter((p) => canBid(game, p.id)).map((p) => p.id),
              wallets: Object.fromEntries(game.players.map((p) => [p.id, { money: p.money, songs: p.wins.map((w) => ({ title: songById.get(w.songId)?.title ?? '…', price: w.price })) }])),
            }
          : undefined,
    }
    socket.sendAndRemember({ type: 'sync-teams', teams: people.map((p) => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar })) })
    socket.sendAndRemember({ type: 'sync-round', state })
  }, [usingPhones, status, list, songById, seats, budget, game])

  // ---- Lobby.
  function shuffleSeats() {
    setSeats((prev) => {
      const next = [...prev]
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[next[i], next[j]] = [next[j], next[i]]
      }
      return next
    })
  }

  function start() {
    if (!list) return
    setShowAllControls(false)
    setNewGame(
      startAuction(
        seats.map((s, i) => ({ ...s, name: seatName(s, i) })),
        list.songs.map((s) => s.id),
        { budget, spots },
      ),
    )
  }

  async function startOver() {
    if (await confirm('Start over? This auction will be lost.')) setNewGame(null)
  }

  async function copyRosters() {
    if (!game || !list) return
    const titleOf = (id: string) => {
      const s = songById.get(id)
      return s ? `${s.title} by ${s.artist}` : 'Unknown song'
    }
    try {
      await navigator.clipboard.writeText(auctionSummary(list.name, game, titleOf))
      showToast('Rosters copied to clipboard!')
    } catch {
      showToast('Could not copy the rosters.')
    }
  }

  if (!list) {
    return (
      <div className="min-h-svh court-lines px-6 py-16">
        <div className="mx-auto max-w-md">
          <EmptyState icon="🔎" action={<BackLink to="/">Back home</BackLink>}>
            That tier list couldn't be found.
          </EmptyState>
        </div>
      </div>
    )
  }

  const needed = songsNeeded(seats.length, spots)
  const notEnough = needed > list.songs.length
  const leader = game?.players.find((p) => p.id === game.bid.playerId)
  const upcoming = game?.phase === 'sold' ? upNext(game) : null

  return (
    <div className="min-h-svh court-lines">
      {phase === 'done' && <Confetti />}
      <div className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
        <div className="flex items-center justify-between gap-3 py-5">
          <BackLink to={`/tierlists/${list.id}/present`}>Tier list</BackLink>
          <h1 className="title-page text-center">
            <Icon name="coin" /> SONG AUCTION
          </h1>
          <SoundControl />
        </div>

        {!game && (
          <div className="mx-auto max-w-2xl space-y-4">
            <Panel className="space-y-4">
              <p className="text-sm text-slate-300">
                Everyone gets ${budget} to build a roster of {spots} {spots === 1 ? 'song' : 'songs'} from “{list.name}”. Random songs come up one at a time. Players take turns opening at $1, then anyone can
                raise or pass. If everybody passes, the opener is stuck with it.
              </p>

              {phonesAvailable && (
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="How bids are placed">
                  {(
                    [
                      ['phones', 'Phones', 'Everyone bids on their own'],
                      ['screen', 'One screen', 'You enter the bids here'],
                    ] as const
                  ).map(([value, label, hint]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setInput(value)}
                      aria-pressed={input === value}
                      className={`rounded-xl border-2 px-4 py-3 text-left ${input === value ? 'border-hardwood-500 bg-hardwood-500/15' : 'border-arena-600 hover:border-arena-500'}`}
                    >
                      <span className="block font-semibold text-slate-100">
                        <Icon name={value === 'phones' ? 'phone' : 'monitor'} /> {label}
                      </span>
                      <span className="block text-xs text-slate-400">{hint}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="rounded-xl border border-arena-600 p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-100">Players</div>
                    <div className="text-xs text-slate-500">They open the bidding in this order.</div>
                  </div>
                  <Button variant="outline" size="sm" onClick={shuffleSeats}>
                    <Icon name="shuffle" /> Shuffle order
                  </Button>
                </div>
                <ul className="space-y-2">
                  {seats.map((seat, i) => (
                    <li key={seat.id} className="flex items-center gap-2">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: `${seat.color}33`, color: seat.color }} aria-hidden>
                        {seat.avatar}
                      </span>
                      <TextInput
                        value={seat.name}
                        onChange={(e) => setSeats((prev) => prev.map((s) => (s.id === seat.id ? { ...s, name: e.target.value } : s)))}
                        placeholder={`Player ${i + 1}`}
                        aria-label={`Player ${i + 1} name`}
                        maxLength={24}
                        autoComplete="off"
                        className="min-w-0 flex-1"
                      />
                      {usingPhones && <span className={`w-16 shrink-0 text-xs ${joined.has(seat.id) ? 'text-scoreboard-green' : 'text-slate-500'}`}>{joined.has(seat.id) ? 'Joined' : 'No phone'}</span>}
                      <button
                        type="button"
                        onClick={() => setSeats((prev) => prev.filter((s) => s.id !== seat.id))}
                        disabled={seats.length <= MIN_PLAYERS}
                        aria-label={`Remove ${seatName(seat, i)}`}
                        className="h-11 w-9 shrink-0 text-slate-500 enabled:hover:text-scoreboard-500 disabled:opacity-20"
                      >
                        <Icon name="x" />
                      </button>
                    </li>
                  ))}
                </ul>
                {seats.length < MAX_PLAYERS && (
                  <button
                    type="button"
                    onClick={() => setSeats((prev) => [...prev, newSeat(prev)])}
                    className="mt-3 h-11 w-full rounded-full border border-dashed border-arena-500 text-sm text-slate-400 hover:border-hardwood-500 hover:text-hardwood-400"
                  >
                    + Add player
                  </button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Setting label="Money each" hint="To spend on songs" unit="$" value={budget} min={MIN_BUDGET} max={MAX_BUDGET} step={5} onChange={setBudget} />
                <Setting label="Songs each" hint="Everyone fills them all" value={spots} min={MIN_SPOTS} max={MAX_SPOTS} onChange={setSpots} />
              </div>

              {usingPhones && (
                <div className="space-y-3 rounded-xl border border-arena-600 p-4">
                  <div className="flex flex-wrap items-center gap-5">
                    <JoinQrCode code={code} size={110} />
                    <div>
                      <div className="text-xs uppercase tracking-[0.3em] text-slate-500">Scan or enter the code</div>
                      <div className="font-display text-4xl tracking-[0.3em] text-white">{code}</div>
                      <div className="mt-1 text-xs text-slate-400">Then tap your name. You can bid here for anyone without a phone.</div>
                    </div>
                  </div>
                  <JoinLink code={code} />
                  <ConnectionBanner status={status} />
                </div>
              )}
            </Panel>
            <div className="flex flex-col items-center gap-1">
              <Button size="lg" className="px-8" onClick={start} disabled={notEnough}>
                START THE AUCTION →
              </Button>
              <span className={`text-xs ${notEnough ? 'text-scoreboard-500' : 'text-slate-500'}`}>
                {notEnough ? `This needs ${needed} songs and the list has ${list.songs.length}. Use fewer players or fewer songs each.` : `${needed} of ${list.songs.length} songs will come up.`}
              </span>
            </div>
          </div>
        )}

        {game && song && leader && (
          <div className="space-y-5">
            <Panel className="ticket flex flex-wrap items-center gap-5 !bg-arena-800 px-6">
              <Cover key={song.id} song={song} className="h-24 w-24 rounded-2xl animate-pop-in sm:h-32 sm:w-32" />
              <div className="min-w-0 flex-1">
                <div className="text-xs uppercase tracking-widest text-slate-500">
                  Song {game.index + 1} of {game.order.length}
                </div>
                <div className="line-clamp-2 font-display text-3xl leading-tight text-white sm:text-5xl">{song.title}</div>
                <div className="truncate text-lg text-slate-400">{song.artist}</div>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                  <button type="button" onClick={clip.toggle} className="rounded-full border border-hardwood-500 px-4 py-2 font-semibold text-hardwood-400 hover:bg-hardwood-500/10">
                    {clip.playing ? '■ Stop' : `▶ Play ${Math.floor(clip.at / 60)}:${String(clip.at % 60).padStart(2, '0')}`}
                  </button>
                  {song.soundcloudUrl && (
                    <a href={song.soundcloudUrl} target="_blank" rel="noopener noreferrer" className="text-hardwood-400 hover:underline">
                      Open on SoundCloud ↗
                    </a>
                  )}
                </div>
                {clip.failed && <div className="mt-1 text-xs text-scoreboard-500">Couldn't play that one here. Try opening it on SoundCloud.</div>}
              </div>
              <div className="w-full text-center sm:w-56 sm:border-l-2 sm:border-dashed sm:border-arena-500 sm:pl-5" aria-live="polite">
                <div className="text-xs uppercase tracking-[0.3em] text-slate-500">{game.phase === 'sold' ? 'Sold to' : 'High bid'}</div>
                <div key={`${game.index}:${game.bid.amount}`} className="animate-pop-in font-display text-7xl leading-none text-white">
                  ${game.bid.amount}
                </div>
                <div className="truncate font-display text-2xl" style={{ color: leader.color }}>
                  {leader.avatar} {leader.name}
                </div>
              </div>
            </Panel>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {game.phase === 'sold' ? (
                <Button size="lg" className="px-8" onClick={() => update((g) => nextSong(g))}>
                  {upcoming === 'song' ? 'NEXT SONG →' : upcoming === 'leftovers' ? 'DEAL THE LEFTOVERS →' : 'SEE THE ROSTERS →'}
                </Button>
              ) : (
                <p className="text-sm text-slate-400">Raise or pass. It sells when everyone else is out.</p>
              )}
              {upcoming === 'leftovers' && <p className="w-full text-center text-sm text-slate-400">Everyone who still needs songs is out of money, so the rest are dealt out free.</p>}
            </div>

            <PlayerGrid count={game.players.length}>
              {game.players.map((p) => (
                <PlayerPanel key={p.id} game={game} player={p} songById={songById} phone={usingPhones ? (joined.has(p.id) ? 'joined' : 'missing') : null}>
                  {canBid(game, p.id) && (!usingPhones || showAllControls || !joined.has(p.id)) && (
                    <BidControls
                      key={game.index}
                      compact
                      who={p.name}
                      highBid={game.bid.amount}
                      money={p.money}
                      onBid={(amount) => update((g) => placeBid(g, p.id, amount))}
                      onPass={() => update((g) => passBid(g, p.id))}
                    />
                  )}
                </PlayerPanel>
              ))}
            </PlayerGrid>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button variant="outline" size="sm" onClick={undo} disabled={history.length === 0}>
                Undo last move
              </Button>
              {usingPhones && (
                <Button variant="outline" size="sm" onClick={() => setShowAllControls((v) => !v)} aria-pressed={showAllControls}>
                  {showAllControls ? 'Hide bid buttons' : 'Bid for anyone'}
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={startOver}>
                Start over
              </Button>
              {usingPhones && <span className="text-xs text-slate-500">Room {code}</span>}
            </div>
            {usingPhones && <ConnectionBanner status={status} />}
          </div>
        )}

        {game?.phase === 'done' && (
          <div className="space-y-6">
            <div className="text-center">
              <div className="font-display text-5xl tracking-widest text-hardwood-400">FINAL ROSTERS</div>
              <p className="text-slate-400">Who drafted best? Argue it out.</p>
            </div>
            <PlayerGrid count={game.players.length}>
              {game.players.map((p) => (
                <PlayerPanel key={p.id} game={game} player={p} songById={songById} phone={null} />
              ))}
            </PlayerGrid>
            <div className="flex flex-wrap justify-center gap-3">
              <Button onClick={() => setNewGame(null)}>NEW AUCTION</Button>
              <Button variant="outline" onClick={copyRosters}>
                <Icon name="clipboard" /> Copy rosters
              </Button>
              {history.length > 0 && (
                <Button variant="outline" onClick={undo}>
                  Undo
                </Button>
              )}
              <Link to="/" className="self-center px-2 text-sm text-slate-400 underline hover:text-white">
                Home
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function PlayerGrid({ count, children }: { count: number; children: React.ReactNode }) {
  const wide = count === 2 ? 'lg:grid-cols-2' : count === 3 || count === 5 || count === 6 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
  return <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${wide}`}>{children}</div>
}

/** One player's money, roster and where they stand on the current song. */
function PlayerPanel({ game, player: p, songById, phone, children }: { game: AuctionState; player: AuctionPlayer; songById: Map<string, TierListSong>; phone: 'joined' | 'missing' | null; children?: React.ReactNode }) {
  const live = game.phase !== 'done'
  const leading = live && game.bid.playerId === p.id
  const out = game.phase === 'bidding' && !leading && !canBid(game, p.id)
  const standing = leading
    ? game.phase === 'sold'
      ? 'Got it'
      : 'High bid'
    : !live
      ? null
      : spotsLeft(game, p) === 0
        ? 'Roster full'
        : game.passed.includes(p.id)
          ? 'Passed'
          : p.money === 0
            ? 'Out of money'
            : out
              ? "Can't afford it"
              : null

  return (
    <Panel role="group" aria-label={p.name} highlight={leading} padding="sm" className={`flex flex-col gap-3 ${out ? 'opacity-60' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-display text-2xl leading-tight" style={{ color: p.color }}>
            {p.avatar} {p.name}
          </div>
          <div className="min-h-4 text-xs text-slate-400">
            {[standing, live && game.openerId === p.id && 'Opener', phone === 'missing' && 'No phone'].filter(Boolean).join(' · ')}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-display text-4xl leading-none text-scoreboard-green">${p.money}</div>
          {!live && <div className="text-xs text-slate-500">left</div>}
        </div>
      </div>
      <ul className="space-y-1" aria-label={`${p.name}'s songs`}>
        {Array.from({ length: game.spots }, (_, i) => {
          const win = p.wins[i]
          const s = win && songById.get(win.songId)
          if (!win || !s)
            return (
              <li key={i} className="flex h-10 items-center rounded-lg border border-dashed border-arena-600 px-3 text-xs text-slate-500">
                Open spot
              </li>
            )
          return (
            <li key={i} className="flex h-10 items-center gap-2 rounded-lg bg-arena-700/60 pr-3">
              <Cover song={s} className="h-10 w-10 rounded-l-lg" />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-sm text-slate-100">{s.title}</span>
                <span className="block truncate text-xs text-slate-400">{s.artist}</span>
              </span>
              <span className="shrink-0 font-display text-lg text-hardwood-400">{priceLabel(win.price)}</span>
            </li>
          )
        })}
      </ul>
      {children && <div className="mt-auto">{children}</div>}
    </Panel>
  )
}
