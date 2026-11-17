"use client"
/* The shared music library: tracks in the link under music/<file>, added here or dropped in a laptop's
 * Music\Merry Frames Music folder. Any laptop fetches the chosen track when it builds. */
import { useCallback, useEffect, useState } from "react"
import { useLink } from "./app-context"

const AUDIO = /\.(mp3|m4a|aac|wav|ogg|flac)$/i

export function useMusic(): [string[], () => Promise<void>] {
  const link = useLink()
  const [tracks, setTracks] = useState<string[]>([])
  const load = useCallback(async () => {
    const names = await link.list("music/")
    setTracks([...new Set(names.filter((n) => AUDIO.test(n)).map((n) => n.slice("music/".length)))].sort())
  }, [link])
  useEffect(() => {
    const first = setTimeout(load, 0) // first read, then on every change
    const stop = link.watch("music/", load)
    return () => {
      clearTimeout(first)
      stop()
    }
  }, [link, load])
  return [tracks, load]
}

/** "calm-morning_by-someone.mp3" → "calm morning by someone" */
export const trackName = (f: string) => f.replace(AUDIO, "").replace(/[-_]+/g, " ").trim()
