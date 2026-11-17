/* Episodes: creating one, listing them, and the no-AI first edit made from the chosen clips. */
import { newJob, now, type Link } from "./link"
import type { Analysis, ClipInfo, Edit, EpisodeInfo, Segment } from "./types"

export async function listEpisodes(link: Link): Promise<EpisodeInfo[]> {
  const names = (await link.list("episodes/")).filter((n) => /^episodes\/[^/]+\/episode\.json$/.test(n))
  const eps = (await Promise.all(names.map((n) => link.readJson<EpisodeInfo>(n)))).filter(Boolean) as EpisodeInfo[]
  return eps.sort((a, b) => b.created.localeCompare(a.created))
}

export function episodeId(name: string, day: string): string {
  const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30)
  return `${day}-${slug || "video"}-${Math.random().toString(36).slice(2, 5)}`
}

export async function createEpisode(link: Link, name: string, day: string, clips: string[], context: string,
  target?: EpisodeInfo["target"], channels?: string[]) {
  const id = episodeId(name, day)
  const info: EpisodeInfo = { id, name, clips, context, created: now(), ...(target ? { target } : {}), ...(channels ? { channels } : {}) }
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
