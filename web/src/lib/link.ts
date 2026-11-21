/* The link between this app and the laptop workers (docs/app-plan.md, "How the parts talk").
 * The same operations as tools/link.py, over the same names:
 *   laptops/<name>.json, clips.json, settings.json, claude-usage.json, plan.json,
 *   episodes/<id>/{episode,edit,suggestion,analysis,build,claude,feedback}.json, episodes/<id>/jobs/<job>.json,
 *   episodes/<id>/out/<file>, episodes/<id>/claude/<request>/{prompt.txt,sheet.jpg,answer.txt}, analysis/<day>/<file>
 * Two implementations: "local" (this app running on a laptop, reading the worker's link folder) and "supabase". */

export interface Link {
  kind: "local" | "supabase"
  readJson<T = unknown>(name: string): Promise<T | null>
  writeJson(name: string, data: unknown): Promise<void>
  readText(name: string): Promise<string | null>
  writeText(name: string, text: string): Promise<void>
  /** A file (a video, a music track) into the link; the laptops take it from there. */
  writeFile(name: string, file: Blob): Promise<void>
  /** The largest file this link takes (Supabase's free plan: 50 MB), or null for no limit. */
  maxFile: number | null
  list(prefix: string): Promise<string[]>
  /** Every JSON record under the prefix whose name contains `contains`, in one go: [name, data] pairs. */
  readAll<T = unknown>(prefix: string, contains?: string): Promise<[string, T][]>
  /** A URL the browser can play or show (video, picture). */
  fileUrl(name: string): Promise<string>
  /** Call back when anything under the prefix changes; returns a stop function. */
  watch(prefix: string, onChange: () => void): () => void
}

export type JobState = "queued" | "running" | "done" | "failed" | "waiting_for_answer" | "resting"

export interface Job {
  id: string
  episode: string
  type: string
  params: Record<string, string>
  state: JobState
  created: string
  seq?: number
  laptop?: string
  message?: string
  heartbeat?: string
  finished?: string
  request?: string
  retry_at?: string
  claimed?: string // when a laptop started it
  percent?: number // how far a build is (0–100)
}

export const now = () => new Date().toISOString().replace(/\.\d+Z$/, "+00:00")

export function ageSeconds(stamp?: string | null): number {
  if (!stamp) return Infinity
  return (Date.now() - new Date(stamp).getTime()) / 1000
}

export async function newJob(link: Link, episode: string, type: string, params: Record<string, string> = {}) {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, "0")
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
  const id = `${stamp}-${type}-${Math.random().toString(16).slice(2, 6)}`
  await link.writeJson(`episodes/${episode}/jobs/${id}.json`, {
    id, episode, type, params, state: "queued", created: now(), seq: Date.now() * 1e6,
  } satisfies Job)
  return id
}

export async function episodeJobs(link: Link, episode: string): Promise<Job[]> {
  const jobs = (await link.readAll<Job>(`episodes/${episode}/jobs/`)).filter(([n, j]) => n.endsWith(".json") && j).map(([, j]) => j)
  return jobs.sort((a, b) => (a.created + (a.seq ?? 0)).localeCompare(b.created + (b.seq ?? 0)))
}

export async function allJobs(link: Link): Promise<Job[]> {
  const jobs = (await link.readAll<Job>("episodes/", "/jobs/"))
    .filter(([n, j]) => n.endsWith(".json") && j && typeof j === "object" && "state" in j).map(([, j]) => j)
  return jobs.sort((a, b) => (b.created ?? "").localeCompare(a.created ?? ""))
}
