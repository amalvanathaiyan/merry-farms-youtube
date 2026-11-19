"use client"
/* The YouTube channels (any number): the shared list channels.json in the link (the laptop shares the project's
 * list the first time; changes made in the app win). Every screen that names channels reads this. */
import { useApp, useJson } from "./app-context"
import { TENANT1 } from "./tenant"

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
  const { tenant } = useApp()
  const [data, reload] = useJson<{ channels: Channel[] }>("channels.json")
  // Merry Farms and NivaJoyNithin are tenant #1's own; any other studio starts with none
  return [data?.channels?.length || tenant !== TENANT1 ? data?.channels ?? [] : DEFAULT_CHANNELS, reload]
}

export const channelLink = (c: Channel) => (c.handle ? `https://www.youtube.com/${c.handle}` : "")
