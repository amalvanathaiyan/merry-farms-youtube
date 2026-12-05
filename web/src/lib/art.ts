"use client"
/* The art library (tools/artlib.py): logos, opening and ending animations, and top and bottom frames that Merry Frames
 * makes for a studio's channel. Only Merry Frames' admins give them (More → Art library), part by part, channel by
 * channel; a studio sees what its channels were given (art-given.json in its space, written by a portal laptop) and
 * asks for more (art-request.json in its space). */
import { useApp, useJson } from "./app-context"
import { TENANT1 } from "./tenant"

export type ArtPart = "logo" | "animations" | "frames"
export const ART_PARTS: ArtPart[] = ["logo", "animations", "frames"]
export const PART_LABEL: Record<ArtPart, string> = {
  logo: "Logo",
  animations: "Opening and ending animations",
  frames: "Top and bottom frames",
}

export interface GivenChannel { pack: string; name?: string; parts: ArtPart[]; files?: Record<string, string> }
export interface GivenArt { channels?: Record<string, GivenChannel>; at?: string }
export interface ArtRequest { channel: string; parts: ArtPart[]; note?: string; at: string; by?: string; done?: string }
export interface ArtRequests { requests: ArtRequest[] }
export interface LibraryPack {
  id: string; name: string; parts: Partial<Record<ArtPart, string[]>>; preview?: string
  colors?: Record<string, string>
  /** Merry Frames' own channel: shown for reference, never given */
  own?: boolean
  /** playable previews (opening, ending, short-badge, sample-long, sample-short), 720p with sound */
  media?: Record<string, { file: string; sha?: string }>
  /** every part file, online in library/<pack>/ (so the app can give them without a laptop) */
  files?: Record<string, { sha: string; size: number }>
}
export interface ArtGrant { tenant: string; channel: string; pack: string; parts: ArtPart[]; by?: string; at?: string }

/** What this studio's channels were given. Tenant #1 (Merry Frames) has its own art in its folders: everything. */
export function useGivenArt() {
  const { tenant } = useApp()
  const [data, reload] = useJson<GivenArt>("art-given.json")
  const studio = tenant !== TENANT1
  const has = (channel: string | undefined, part: ArtPart) =>
    !studio || (!!channel && !!data?.channels?.[channel]?.parts?.includes(part))
  return { studio, given: data?.channels ?? {}, has, reload }
}

/** The given logo's address in the studio's space (for the editor's preview). */
export const givenLogo = (g: GivenChannel | undefined) =>
  g?.parts.includes("logo") ? `given-art/${g.pack}/brand/watermark-150.png` : ""
