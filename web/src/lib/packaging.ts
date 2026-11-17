/* YouTube details filled in without AI, from templates (docs/editing-and-packaging.md, "YouTube packaging"):
 * a description per channel (titles, the day, chapters, the other channels, hashtags, the copyright footer) and tags
 * (the channel's own words + topic words found in the title, the facts and the voice-over lines), kept under
 * YouTube's 500 characters. Works for any number of channels (src/lib/channels.ts). */
import { channelLink, type Channel } from "./channels"
import type { Edit, EpisodeInfo } from "./types"

export interface Chapter { t: number; label: string }

/** Words that, found in the video's text, add their tags. */
const TOPICS: { find: RegExp; tags: string[] }[] = [
  { find: /தீவன|feed/i, tags: ["chick feeding", "poultry feed"] },
  { find: /தண்ணீர்|drinker|water/i, tags: ["chick drinker"] },
  { find: /விளக்கு|brooder|lamp|heat/i, tags: ["brooder", "chick brooding"] },
  { find: /குஞ்சு|chick/i, tags: ["baby chicks", "chick care"] },
  { find: /தடுப்பூசி|vaccin/i, tags: ["chick vaccination", "poultry vaccine"] },
  { find: /எடை|weigh/i, tags: ["chick weight", "chicken growth"] },
  { find: /sonali|சோனாலி/i, tags: ["Sonali chicken"] },
  { find: /முட்டை|egg/i, tags: ["eggs", "egg farm"] },
  { find: /நாட்டுக்கோழி|naatu|country chicken/i, tags: ["naatu kozhi"] },
]

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`

export function footer(year = new Date().getFullYear()) {
  return `© ${year} Merry Frames. All rights reserved. Please do not re-upload.`
}

export function describe(channel: Channel, all: Channel[], edit: Edit, info: EpisodeInfo, chapters: Chapter[], short: boolean): string {
  const ta = edit.title?.ta?.trim()
  const en = edit.title?.en?.trim() || info.name
  const day = edit.day ? `நாள் ${edit.day} · Day ${edit.day}` : ""
  const others = all.filter((c) => c.id !== channel.id && c.handle)
    .map((c) => `${c.about ?? c.name}: ${channelLink(c)}`).join("\n")
  const tags = channel.hashtags || `#${channel.name.replace(/\s+/g, "")}`
  const parts = [
    [ta, en].filter(Boolean).join("\n"),
    [day, info.context?.trim()].filter(Boolean).join("\n"),
    !short && chapters.length >= 3 ? chapters.map((c) => `${fmt(c.t)} ${c.label}`).join("\n") : "",
    others,
    short ? `${tags} #Shorts` : tags,
    footer(),
  ]
  return parts.filter(Boolean).join("\n\n")
}

export function tagsFor(channel: Channel, edit: Edit, info: EpisodeInfo): string[] {
  const text = [edit.title?.ta, edit.title?.en, info.name, info.context,
    ...(edit.long?.segments ?? []).map((s) => s.line), ...(edit.short?.segments ?? []).map((s) => s.line)].join(" ")
  const out = [...(channel.tags ?? [channel.name])]
  for (const t of TOPICS) if (t.find.test(text)) out.push(...t.tags)
  if (edit.day) out.push(`day ${edit.day}`)
  const unique = [...new Set(out)]
  const kept: string[] = []
  for (const t of unique) {
    if ([...kept, t].join(",").length > 480) break // YouTube's limit is 500 characters for all tags
    kept.push(t)
  }
  return kept
}
