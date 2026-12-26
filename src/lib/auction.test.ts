import { describe, expect, it } from 'vitest'
import { applyPhoneMessage, auctionSummary, bidMessage, canBid, nextSong, passBid, passMessage, placeBid, startAuction, upNext, type AuctionState } from './auction'

const seats = (n: number) => ['a', 'b', 'c', 'd', 'e'].slice(0, n).map((id) => ({ id, name: id.toUpperCase(), color: '#fff' }))
const songs = (n: number) => Array.from({ length: n }, (_, i) => `s${i}`)
const start = (n = 4, opts = { budget: 20, spots: 4 }) => startAuction(seats(n), songs(40), opts, () => 0.5)
const player = (s: AuctionState, id: string) => s.players.find((p) => p.id === id)!
const passAll = (s: AuctionState): AuctionState => s.players.reduce((acc, p) => passBid(acc, p.id), s)

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

describe('opening', () => {
  it('brings up exactly players × spots different songs', () => {
    const s = start()
    expect(s.order).toHaveLength(16)
    expect(new Set(s.order).size).toBe(16)
  })

  it('the first player opens at $1 and gets the song if everyone passes', () => {
    let s = start()
    expect(s.bid).toEqual({ playerId: 'a', amount: 1 })
    s = passAll(s)
    expect(s.phase).toBe('sold')
    expect(player(s, 'a')).toMatchObject({ money: 19, wins: [{ songId: s.order[0], price: 1 }] })
  })

  it('rotates the opener by seat, whoever won the last song', () => {
    let s = placeBid(start(), 'c', 5)
    s = nextSong(passAll(s))
    expect(s.openerId).toBe('b')
    s = nextSong(passAll(s))
    expect(s.openerId).toBe('c')
  })

  it('skips an opener who is broke', () => {
    let s = placeBid(start(3), 'b', 20)
    expect(s.phase).toBe('sold') // nobody can top $20
    s = nextSong(s)
    expect(s.openerId).toBe('c')
  })

  it('skips an opener whose roster is full', () => {
    let s = placeBid(start(3, { budget: 20, spots: 1 }), 'b', 2)
    s = nextSong(passAll(s))
    expect(s.openerId).toBe('c')
  })
})

describe('bidding', () => {
  it('refuses bids that are too low, too high, fractional, or from the leader', () => {
    const s = start()
    expect(placeBid(s, 'b', 1)).toBe(s)
    expect(placeBid(s, 'b', 21)).toBe(s)
    expect(placeBid(s, 'b', 2.5)).toBe(s)
    expect(placeBid(s, 'a', 2)).toBe(s)
    expect(passBid(s, 'a')).toBe(s)
  })

  it('lets the opener come back over the top, and keeps a passed player out', () => {
    let s = passBid(start(), 'b')
    s = placeBid(s, 'c', 3)
    s = placeBid(s, 'a', 4)
    expect(s.bid).toEqual({ playerId: 'a', amount: 4 })
    expect(placeBid(s, 'b', 9)).toBe(s)
  })

  it("doesn't wait on players who can't afford a raise", () => {
    let s = nextSong(passAll(placeBid(start(3), 'b', 15))) // b has $5 left and opens
    expect(s.openerId).toBe('b')
    s = placeBid(s, 'a', 5)
    expect(canBid(s, 'b')).toBe(false)
    s = passBid(s, 'c')
    expect(s.phase).toBe('sold')
    expect(player(s, 'a').money).toBe(15)
  })

  it('ignores a phone tap meant for an earlier song', () => {
    const s = nextSong(passAll(start()))
    expect(applyPhoneMessage(s, 'c', bidMessage(0, 5))).toBe(s)
    expect(applyPhoneMessage(s, 'c', passMessage(0))).toBe(s)
    expect(applyPhoneMessage(s, 'c', 'nonsense')).toBe(s)
    expect(applyPhoneMessage(s, 'c', bidMessage(1, 5)).bid).toEqual({ playerId: 'c', amount: 5 })
    expect(applyPhoneMessage(s, 'c', passMessage(1)).passed).toEqual(['c'])
  })
})

describe('finishing', () => {
  it('deals the leftovers free once everyone who needs songs is broke', () => {
    let s = placeBid(start(2, { budget: 5, spots: 2 }), 'b', 5)
    s = nextSong(s) // only A has money: opens at $1, and nobody can raise
    expect(s).toMatchObject({ phase: 'sold', openerId: 'a' })
    s = nextSong(s)
    expect(player(s, 'a').wins).toHaveLength(2)
    expect(upNext(s)).toBe('leftovers')
    s = nextSong(s)
    expect(s.phase).toBe('done')
    expect(player(s, 'b').wins[1]).toEqual({ songId: s.order[3], price: 0 })
  })

  it('always ends with every roster full, no song sold twice, and nobody overspent', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rng = seeded(seed)
      const n = 2 + Math.floor(rng() * 4)
      let s = startAuction(seats(n), songs(40), { budget: 5 + Math.floor(rng() * 20), spots: 1 + Math.floor(rng() * 6) }, rng)
      for (let step = 0; s.phase !== 'done'; step++) {
        expect(step).toBeLessThan(5000)
        if (s.phase === 'sold') {
          s = nextSong(s, rng)
          continue
        }
        const able = s.players.filter((p) => canBid(s, p.id))
        const p = able[Math.floor(rng() * able.length)]
        const next = rng() < 0.5 ? passBid(s, p.id) : placeBid(s, p.id, s.bid.amount + 1 + Math.floor(rng() * (p.money - s.bid.amount)))
        expect(next).not.toBe(s)
        s = next
      }
      const sold = s.players.flatMap((p) => p.wins.map((w) => w.songId))
      expect([...sold].sort()).toEqual([...s.order].sort())
      for (const p of s.players) {
        expect(p.wins).toHaveLength(s.spots)
        expect(p.money).toBeGreaterThanOrEqual(0)
        expect(p.money + p.wins.reduce((sum, w) => sum + w.price, 0)).toBe(s.budget)
      }
    }
  })

  it('writes the rosters out as text', () => {
    const s = nextSong(nextSong(passAll(start(2, { budget: 5, spots: 1 }))))
    expect(s.phase).toBe('done')
    expect(auctionSummary('My List', s, (id) => id.toUpperCase())).toBe(
      `Song Auction: My List\n\nA ($4 left)\n  $1 · ${s.order[0].toUpperCase()}\n\nB ($4 left)\n  $1 · ${s.order[1].toUpperCase()}`,
    )
  })
})
