/* Episodes: creating one, listing them, and the no-AI first edit made from the chosen clips. */
import { newJob, now, type Link } from "./link"
import type { Analysis, ClipInfo, Edit, EpisodeInfo, Segment } from "./types"

/** The studio's videos, newest first; those in the bin only with binned (then only those). */
export async function listEpisodes(link: Link, binned = false): Promise<EpisodeInfo[]> {
  const eps = (await link.readAll<EpisodeInfo>("episodes/", "/episode.json"))
    .filter(([n, e]) => /^episodes\/[^/]+\/episode\.json$/.test(n) && e && !!e.deleted === binned).map(([, e]) => e)
  return eps.sort((a, b) => (b.created ?? "").localeCompare(a.created ?? ""))
}

/** Days a video stays in the bin before the laptop deletes it for good (tools/worker.py BIN_DAYS). */
export const BIN_DAYS = 30

/** Into the bin: hidden from every list, nothing deleted yet; Restore brings it back as it was. */
export async function moveToBin(link: Link, ids: string[], by?: string | null) {
  for (const id of ids) {
    const info = await link.readJson<EpisodeInfo>(`episodes/${id}/episode.json`)
    if (info && !info.deleted) await link.writeJson(`episodes/${id}/episode.json`, { ...info, deleted: { at: now(), ...(by ? { by } : {}) } })
  }
}

export async function restoreFromBin(link: Link, id: string) {
  const info = await link.readJson<EpisodeInfo>(`episodes/${id}/episode.json`)
  if (!info) return
  const { deleted: _gone, ...rest } = info
  void _gone
  await link.writeJson(`episodes/${id}/episode.json`, rest)
}

/** Delete for good now (the laptop does it: the edit, previews and recordings; Drive clips and YouTube untouched). */
export async function deleteForGood(link: Link, ids: string[]) {
  if (ids.length) await newJob(link, "_app", "purge", { episodes: ids.join(",") })
}

/** When a video in the bin is deleted for good. */
export function goneOn(info: EpisodeInfo): Date | null {
  return info.deleted ? new Date(new Date(info.deleted.at).getTime() + BIN_DAYS * 86400e3) : null
}

/** Clips of this video the clip list no longer has (moved, renamed or deleted in Drive). */
export function clipsGone(info: EpisodeInfo, known: Set<string>): string[] {
  return info.clips.filter((c) => c.startsWith("drive:") && !known.has(c))
}

export function episodeId(name: string, day: string): string {
  const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30)
  return `${day}-${slug || "video"}-${Math.random().toString(36).slice(2, 5)}`
}

export async function createEpisode(link: Link, name: string, day: string, clips: string[], context: string,
  target?: EpisodeInfo["target"], channels?: string[], lines?: Pick<EpisodeInfo, "lines" | "plan_day" | "auto_name">) {
  const id = episodeId(name, day)
  const info: EpisodeInfo = { id, name, clips, context, created: now(), ...(target ? { target } : {}), ...(channels ? { channels } : {}), ...(lines ?? {}) }
  await link.writeJson(`episodes/${id}/episode.json`, info)
  await newJob(link, id, "analyse") // pictures and the best stretch of each clip, no AI
  return id
}

/** A first edit without AI: each clip once, portrait clips in the Short and landscape clips in the long video,
 * trimmed to its best stretch (from the analysis) or the whole clip if short; lines left for the family. */
export function plainEdit(clips: ClipInfo[], analyses: Record<string, Analysis>, title: string): Edit {
  const long: Segment[] = [], short: Segment[] = []
  for (const c of clips) {
    const a = analyses[c.src]
    const secs = a?.seconds ?? c.seconds ?? 10
    const [i, o] = secs <= 15 ? [0, secs] : a ? [a.best[0], a.best[1]] : [0, Math.min(secs, 10)]
    const seg = { src: c.src, in: round(i), out: round(o), line: "" }
    ;((a?.orientation ?? c.orientation) === "portrait" ? short : long).push(seg)
  }
  const edit: Edit = { title: { ta: title, en: "" }, voice: { name: "pallavi", rate: "+0%" } }
  if (long.length) edit.long = { segments: long }
  if (short.length) edit.short = { segments: short }
  return edit
}

const round = (n: number) => Math.round(n * 100) / 100
