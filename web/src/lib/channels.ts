"use client"
/* The YouTube channels (any number): the shared list channels.json in the link (the laptop shares the project's
 * list the first time; changes made in the app win). Every screen that names channels reads this. */
import { useJson } from "./app-context"

export interface Channel {
  id: string
  name: string
  handle?: string
  folder?: string
  colors?: { title_bg?: string; en_fg?: string; en_bg?: string }
  playlist?: string
  hashtags?: string
  tags?: string[]
  about?: string
}

export const DEFAULT_CHANNELS: Channel[] = [
  { id: "merryfarms", name: "Merry Farms", handle: "@Merry-Farms" },
  { id: "nivajoynithin", name: "NivaJoyNithin", handle: "@NivaJoyNithin" },
]

export function useChannels(): [Channel[], () => Promise<void>] {
  const [data, reload] = useJson<{ channels: Channel[] }>("channels.json")
  return [data?.channels?.length ? data.channels : DEFAULT_CHANNELS, reload]
}

export const channelLink = (c: Channel) => (c.handle ? `https://www.youtube.com/${c.handle}` : "")
