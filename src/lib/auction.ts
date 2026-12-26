// Song Auction — everyone gets the same budget and the same number of roster spots. Random songs from a tier list
// come up one at a time; players take turns being the opener, who is on the hook for $1, and anyone can raise until
// everybody else has passed. Every song goes to someone: exactly players × spots songs come up.
// Pure rules live here; the host page and phone screens just drive them.

export const DEFAULT_BUDGET = 20
export const DEFAULT_SPOTS = 4
export const MIN_BUDGET = 5
export const MAX_BUDGET = 100
export const MIN_SPOTS = 1
export const MAX_SPOTS = 10
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 8
export const OPENING_BID = 1
/** Fewest songs worth offering an auction for (two players, two songs each). */
export const MIN_AUCTION_SONGS = 4

export interface AuctionSeat {
  id: string
  name: string
  color: string
  avatar?: string
}

export interface AuctionWin {
  songId: string
  /** 0 = a leftover dealt out free at the end. */
  price: number
}

export interface AuctionPlayer extends AuctionSeat {
  money: number
  wins: AuctionWin[]
}

export interface AuctionState {
  budget: number
  spots: number
  /** In seat order — the opener rotates through this. */
  players: AuctionPlayer[]
  /** The songs that will come up, already shuffled: players × spots of them. */
  order: string[]
  index: number
  openerId: string
  /** The standing high bid. There always is one, because the opener has to start at $1. */
  bid: { playerId: string; amount: number }
  /** Who has passed on the current song. A pass is final for that song. */
  passed: string[]
  phase: 'bidding' | 'sold' | 'done'
}

type Rng = () => number

function shuffled<T>(items: T[], rng: Rng): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export const songsNeeded = (playerCount: number, spots: number): number => playerCount * spots

export const spotsLeft = (state: AuctionState, player: AuctionPlayer): number => state.spots - player.wins.length

/** Whether a player can still raise the current song: not leading, not passed, has a spot, and can afford a higher bid. */
export function canBid(state: AuctionState, playerId: string): boolean {
  const p = state.players.find((x) => x.id === playerId)
  return !!p && state.phase === 'bidding' && state.bid.playerId !== p.id && !state.passed.includes(p.id) && spotsLeft(state, p) > 0 && p.money > state.bid.amount
}

/** Sells the song to the high bidder once nobody is left who could raise. */
function settle(state: AuctionState): AuctionState {
  if (state.players.some((p) => canBid(state, p.id))) return state
  const { playerId, amount } = state.bid
  return {
    ...state,
    phase: 'sold',
    players: state.players.map((p) => (p.id === playerId ? { ...p, money: p.money - amount, wins: [...p.wins, { songId: state.order[state.index], price: amount }] } : p)),
  }
}

/** Nobody who still needs songs has any money: the remaining songs fill their open spots at random, for free. */
function dealLeftovers(state: AuctionState, fromIndex: number, rng: Rng): AuctionState {
  const openSpots = shuffled(
    state.players.flatMap((p) => Array.from({ length: spotsLeft(state, p) }, () => p.id)),
    rng,
  )
  const songs = state.order.slice(fromIndex)
  return {
    ...state,
    phase: 'done',
    players: state.players.map((p) => ({ ...p, wins: [...p.wins, ...songs.filter((_, i) => openSpots[i] === p.id).map((songId) => ({ songId, price: 0 }))] })),
  }
}

/** The next player after `seat` who needs a song and can cover the opening bid; anyone broke or full is skipped. */
function nextOpener(state: AuctionState, seat: number): AuctionPlayer | undefined {
  const n = state.players.length
  for (let k = 1; k <= n; k++) {
    const p = state.players[(seat + k) % n]
    if (spotsLeft(state, p) > 0 && p.money >= OPENING_BID) return p
  }
  return undefined
}

const openerSeat = (state: AuctionState): number => state.players.findIndex((p) => p.id === state.openerId)

function openSong(state: AuctionState, index: number, lastSeat: number, rng: Rng): AuctionState {
  const opener = nextOpener(state, lastSeat)
  if (!opener) return dealLeftovers(state, index, rng)
  return settle({ ...state, index, openerId: opener.id, bid: { playerId: opener.id, amount: OPENING_BID }, passed: [], phase: 'bidding' })
}

export function startAuction(seats: AuctionSeat[], songIds: string[], { budget, spots }: { budget: number; spots: number }, rng: Rng = Math.random): AuctionState {
  const state: AuctionState = {
    budget,
    spots,
    players: seats.map((s) => ({ ...s, money: budget, wins: [] })),
    order: shuffled(songIds, rng).slice(0, songsNeeded(seats.length, spots)),
    index: 0,
    openerId: '',
    bid: { playerId: '', amount: 0 },
    passed: [],
    phase: 'bidding',
  }
  return openSong(state, 0, -1, rng)
}

/** Raises the bid. An illegal bid (too low, too much, out of the running) returns the same state. */
export function placeBid(state: AuctionState, playerId: string, amount: number): AuctionState {
  const p = state.players.find((x) => x.id === playerId)
  if (!p || !canBid(state, playerId) || !Number.isInteger(amount) || amount <= state.bid.amount || amount > p.money) return state
  return settle({ ...state, bid: { playerId, amount } })
}

/** Drops out of the current song. The high bidder can't pass. */
export function passBid(state: AuctionState, playerId: string): AuctionState {
  if (!canBid(state, playerId)) return state
  return settle({ ...state, passed: [...state.passed, playerId] })
}

/** After a sale: 'song' = another one comes up, 'leftovers' = the rest get dealt free, 'done' = every spot is filled. */
export function upNext(state: AuctionState): 'song' | 'leftovers' | 'done' {
  if (state.index + 1 >= state.order.length) return 'done'
  return nextOpener(state, openerSeat(state)) ? 'song' : 'leftovers'
}

export function nextSong(state: AuctionState, rng: Rng = Math.random): AuctionState {
  if (state.phase !== 'sold') return state
  if (state.index + 1 >= state.order.length) return { ...state, phase: 'done' }
  return openSong(state, state.index + 1, openerSeat(state), rng)
}

/** What a phone sends, tagged with the song it was looking at so a late tap can't land on the next one. */
export const bidMessage = (index: number, amount: number): string => `b:${index}:${amount}`
export const passMessage = (index: number): string => `x:${index}`

export function applyPhoneMessage(state: AuctionState, playerId: string, text: string): AuctionState {
  const bid = /^b:(\d+):(\d+)$/.exec(text)
  if (bid) return Number(bid[1]) === state.index ? placeBid(state, playerId, Number(bid[2])) : state
  const pass = /^x:(\d+)$/.exec(text)
  if (pass) return Number(pass[1]) === state.index ? passBid(state, playerId) : state
  return state
}

export const priceLabel = (price: number): string => (price === 0 ? 'FREE' : `$${price}`)

/** Plain-text rosters for the clipboard. */
export function auctionSummary(name: string, state: AuctionState, titleOf: (songId: string) => string): string {
  const rosters = state.players.map((p) => [`${p.name} ($${p.money} left)`, ...p.wins.map((w) => `  ${priceLabel(w.price)} · ${titleOf(w.songId)}`)].join('\n'))
  return [`Song Auction: ${name}`, ...rosters].join('\n\n')
}
