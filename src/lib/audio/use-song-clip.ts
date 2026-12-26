import { useCallback, useEffect, useRef, useState } from 'react'
import { createAudioSource, type AudioSource } from '.'
import { createEmptyRound } from '../../types'
import type { TierListSong } from '../../types/tierlist'

const CLIP_SECONDS = 20

/** Plays one tier-list song in 20-second clips: each press carries on where the last clip ended, and a press while
 *  it's playing stops it. Changing the song (or unmounting) stops the sound. */
export function useSongClip(song: TierListSong | undefined) {
  const sourceRef = useRef<AudioSource | null>(null)
  // Which press is current: a stopped clip's promise can still reject later, and that mustn't read as a failure.
  const runRef = useRef(0)
  const cancelRun = useCallback(() => {
    runRef.current++
  }, [])
  const [playing, setPlaying] = useState(false)
  const [clip, setClip] = useState<{ id: string; at: number }>({ id: '', at: 0 })
  const [failedId, setFailedId] = useState<string | null>(null)
  const at = song && clip.id === song.id ? clip.at : 0

  useEffect(() => {
    if (!song) return
    const source = createAudioSource(
      createEmptyRound({
        source: 'soundcloud',
        title: song.title,
        artist: song.artist,
        artworkUrl: song.artworkUrl,
        soundcloudTrackId: song.soundcloudTrackId,
        soundcloudUrn: song.soundcloudUrn,
        soundcloudUrl: song.soundcloudUrl,
        soundcloudSecretToken: song.soundcloudSecretToken,
      }),
    )
    sourceRef.current = source
    return () => {
      cancelRun()
      source.stop()
      sourceRef.current = null
      setPlaying(false)
    }
  }, [song, cancelRun])

  const stop = useCallback(() => {
    cancelRun()
    sourceRef.current?.stop()
    setPlaying(false)
  }, [cancelRun])

  async function toggle() {
    const source = sourceRef.current
    if (!source || !song) return
    if (playing) {
      stop()
      return
    }
    const run = ++runRef.current
    setFailedId(null)
    setPlaying(true)
    try {
      await source.play(at, CLIP_SECONDS)
      if (runRef.current === run) setClip({ id: song.id, at: at + CLIP_SECONDS })
    } catch {
      if (runRef.current === run) setFailedId(song.id)
    } finally {
      if (runRef.current === run) setPlaying(false)
    }
  }

  return { playing, at, failed: !!song && failedId === song.id, toggle, stop }
}
