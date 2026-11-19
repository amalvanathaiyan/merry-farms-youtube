/* Learning from views: what works on a channel, from its own videos (youtube/<channel>.json, read by a laptop).
 * Fair comparison: a video's views grow with its age, so only videos at least a week old are compared, each against
 * the channel's typical (median) video: 2.0 = twice the usual. A group needs at least 3 videos to say anything. */

export interface YTVideo {
  id: string; url: string; title: string; description: string; published?: string; privacy?: string
  publish_at?: string | null; seconds: number; short: boolean; views: number; likes: number; comments: number; thumb: string
  studio?: { episode: string; kind: string }
}
export interface Library { fetched?: string; title?: string; subscribers?: number; views?: number; count?: number; videos: YTVideo[] }
export type History = Record<string, Record<string, number>> // day → video id → views

export interface Group { label: string; n: number; times: number } // times = median of (views / channel median)
export interface Insights {
  compared: number                      // videos old enough to compare
  typical: number                       // the channel's median views
  best: YTVideo[]; worst: YTVideo[]
  kinds: Group[]                        // Shorts vs videos
  days: Group[]; hours: Group[]         // weekday and time of day published (this device's time zone)
  lengths: Group[]
  words: Group[]                        // words and hashtags in titles
  likeRate: number                      // likes per 100 views (median)
  slot?: { day: number; hour: number; label: string } // the best day and time together
  advice: string[]
}

const DAY = 86400000
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const median = (xs: number[]) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const hourBand = (h: number) => (h < 6 ? "Night (0–6)" : h < 10 ? "Morning (6–10)" : h < 14 ? "Midday (10–14)" : h < 17 ? "Afternoon (14–17)" : h < 21 ? "Evening (17–21)" : "Late (21–24)")
const lengthBand = (v: YTVideo) => (v.short ? (v.seconds <= 30 ? "Short, up to 30 s" : "Short, 30–60 s+") : v.seconds < 180 ? "Video under 3 min" : v.seconds < 600 ? "Video 3–10 min" : "Video over 10 min")
const STOP = new Set(["the", "a", "an", "and", "of", "to", "in", "for", "on", "with", "is", "at", "our", "my", "day", "shorts", "short", "video", "|", "-", "·"])

function groups(rows: { v: YTVideo; r: number }[], key: (v: YTVideo) => string | string[], least = 3): Group[] {
  const by = new Map<string, number[]>()
  for (const { v, r } of rows) for (const k of ([] as string[]).concat(key(v))) by.set(k, [...(by.get(k) ?? []), r])
  return [...by].filter(([, rs]) => rs.length >= least).map(([label, rs]) => ({ label, n: rs.length, times: median(rs) }))
    .sort((a, b) => b.times - a.times)
}

/** Words and hashtags in a title (Tamil and English), lower-case, without the day number. */
export function titleWords(title: string): string[] {
  const tags = (title.match(/#[\p{L}\p{M}\p{N}_]+/gu) ?? []).map((t) => t.toLowerCase())
  const words = title.replace(/#[\p{L}\p{M}\p{N}_]+/gu, " ").toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w))
  return [...new Set([...tags.filter((t) => t !== "#shorts"), ...words])]
}

export function learn(lib: Library | null): Insights | null {
  const now = Date.now()
  const old = (lib?.videos ?? []).filter((v) => v.privacy === "public" && v.published && now - new Date(v.published).getTime() >= 7 * DAY)
  if (old.length < 3) return null
  const typical = Math.max(1, median(old.map((v) => v.views)))
  const rows = old.map((v) => ({ v, r: v.views / typical }))
  const at = (v: YTVideo) => new Date(v.published!)
  const kinds = groups(rows, (v) => (v.short ? "Shorts" : "Long videos"), 2)
  const days = groups(rows, (v) => WEEKDAYS[at(v).getDay()])
  const hours = groups(rows, (v) => hourBand(at(v).getHours()))
  const lengths = groups(rows, lengthBand)
  const words = groups(rows, (v) => titleWords(v.title)).filter((g) => g.n < old.length * 0.8) // a word in nearly every title tells nothing
  const likeRate = median(old.filter((v) => v.views >= 20).map((v) => (v.likes / v.views) * 100))
  const sorted = [...old].sort((a, b) => b.views - a.views)

  // the best slot: the best day among those with enough videos, at the median hour of that day's good videos
  let slot: Insights["slot"]
  const bestDay = days[0]
  if (bestDay && bestDay.times > 1.05) {
    const d = WEEKDAYS.indexOf(bestDay.label)
    const good = rows.filter(({ v, r }) => at(v).getDay() === d && r >= 1).map(({ v }) => at(v).getHours())
    const hour = Math.round(median(good.length ? good : rows.filter(({ v }) => at(v).getDay() === d).map(({ v }) => at(v).getHours())))
    slot = { day: d, hour, label: `${bestDay.label} ${String(hour).padStart(2, "0")}:00` }
  }

  const advice: string[] = []
  const x = (g: Group) => (g.times < 0.1 ? "almost no" : `${g.times.toFixed(1)}×`)
  const shorts = kinds.find((k) => k.label === "Shorts"), longs = kinds.find((k) => k.label === "Long videos")
  if (shorts && longs) advice.push(shorts.times > longs.times * 1.3 ? `Shorts do better here (${x(shorts)} the usual views, long videos ${x(longs)} views): make Shorts from every long video.`
    : longs.times > shorts.times * 1.3 ? `Long videos do better here (${x(longs)} the usual, Shorts ${x(shorts)}).` : "Shorts and long videos do about the same here.")
  if (days.length >= 2 && days[0].times >= days[days.length - 1].times * 1.3) advice.push(`${days[0].label} uploads do best (${x(days[0])}); ${days[days.length - 1].label} the least (${x(days[days.length - 1])}).`)
  if (hours.length >= 2 && hours[0].times >= hours[hours.length - 1].times * 1.3) advice.push(`Uploading in the ${hours[0].label.toLowerCase()} does best (${x(hours[0])}).`)
  if (lengths.length >= 2) advice.push(`Best length: ${lengths[0].label.toLowerCase()} (${x(lengths[0])}).`)
  const strong = words.filter((w) => w.times >= 1.5).slice(0, 4)
  if (strong.length) advice.push(`Titles with ${strong.map((w) => `“${w.label}”`).join(", ")} get more views: use them when they fit.`)
  if (old.length < 10) advice.push(`Only ${old.length} videos are a week old so far: these are first signs, they get surer with every video.`)
  return { compared: old.length, typical, best: sorted.slice(0, 5), worst: sorted.slice(-3).reverse(), kinds, days, hours, lengths, words: words.slice(0, 12), likeRate, slot, advice }
}

/** How a recent video is taking off: its views on each day since it went up (from the daily history). */
export function growth(history: History | null, id: string): { day: string; views: number }[] {
  return Object.keys(history ?? {}).sort().map((d) => ({ day: d, views: history![d][id] })).filter((x) => x.views != null)
}

/** The next date-time (ISO) at the best weekday and hour, at least an hour from now. */
export function nextSlot(slot: { day: number; hour: number }): string {
  const d = new Date()
  d.setMinutes(0, 0, 0)
  d.setHours(slot.hour)
  let add = (slot.day - d.getDay() + 7) % 7
  if (add === 0 && d.getTime() < Date.now() + 3600000) add = 7
  d.setDate(d.getDate() + add)
  return d.toISOString()
}

/** Videos put up in the last two weeks (newest first), to watch them take off. */
export const recentVideos = (lib: Library | null, days = 14) =>
  (lib?.videos ?? []).filter((v) => v.published && Date.now() - new Date(v.published).getTime() < days * 86400000).slice(0, 5)
