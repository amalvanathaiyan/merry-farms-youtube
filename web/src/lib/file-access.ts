"use client"
/* Where the app opens a file from, cheapest first:
 *   1. the laptop's own copy, when the app runs on that laptop and the studio keeps big files there
 *      (tools/localfiles.py: http://127.0.0.1:7801, with the laptop's key from its heartbeat)
 *   2. a copy this device already has (Cache Storage): played once, not downloaded from Supabase again
 *   3. Supabase (a signed address), kept on this device for next time when it is not too big
 * This cuts Supabase's monthly downloads; Supabase still holds everything a phone needs. */

const CACHE = "mf-files-v1"
const KEEP_UP_TO = 40 * 1024 * 1024 // bigger files are streamed, not kept
const made = new Map<string, string>() // name + size → object URL made in this visit
const laptops = new Map<string, Promise<string | null>>() // laptop name → its file server address, or null

export interface FileNote { file?: boolean; size?: number; local?: boolean; phone?: boolean; phone_size?: number; laptop?: string }
type ReadJson = <T>(name: string) => Promise<T | null>

/** The laptop's file server, if this device is that laptop and the laptop is on (checked once a visit). */
function laptopServer(name: string, laptop: string, readJson: ReadJson): Promise<string | null> {
  const prefix = name.startsWith("t/") ? name.split("/").slice(0, 2).join("/") + "/" : ""
  const key = prefix + laptop
  if (!laptops.has(key)) {
    laptops.set(key, (async () => {
      const beat = await readJson<{ files_port?: number; files_key?: string }>(`${prefix}laptops/${laptop}.json`)
      if (!beat?.files_port || !beat.files_key) return null
      const base = `http://127.0.0.1:${beat.files_port}`
      try {
        const ctrl = new AbortController()
        const timer = setTimeout(() => ctrl.abort(), 1200)
        const r = await fetch(`${base}/health?k=${encodeURIComponent(beat.files_key)}`, { signal: ctrl.signal })
        clearTimeout(timer)
        return r.ok ? `${base}|${beat.files_key}` : null
      } catch {
        return null
      }
    })())
  }
  return laptops.get(key)!
}

export async function localUrl(name: string, note: FileNote, readJson: ReadJson): Promise<string | null> {
  if (!note.local || !note.laptop) return null
  const found = await laptopServer(name, note.laptop, readJson)
  if (!found) return null
  const [base, key] = found.split("|")
  return `${base}/f/${name.split("/").map(encodeURIComponent).join("/")}?k=${encodeURIComponent(key)}`
}

/** A file from Supabase, kept on this device after the first time (by name and size, so a new version is fetched). */
export async function keptUrl(name: string, size: number | undefined, signed: () => Promise<string>): Promise<string> {
  const id = `${name}?s=${size ?? 0}`
  if (made.has(id)) return made.get(id)!
  if (typeof caches === "undefined" || !size || size > KEEP_UP_TO) return signed()
  try {
    const cache = await caches.open(CACHE)
    const key = `/kept/${encodeURIComponent(id)}`
    const hit = await cache.match(key)
    if (!hit) {
      // the first time: play straight from Supabase at once, and keep a copy for next time in the background
      // (waiting for the whole file before showing anything made the player look stuck on slower connections)
      const url = await signed()
      if (url) {
        void fetch(url).then((r) => (r.ok ? cache.put(key, r) : undefined)).catch(() => {})
      }
      return url
    }
    const blob = await hit.blob()
    const obj = URL.createObjectURL(blob)
    made.set(id, obj)
    return obj
  } catch {
    return signed()
  }
}

/** Space this device uses for kept files, and a way to free it (Settings). */
export async function keptBytes(): Promise<number> {
  if (typeof caches === "undefined") return 0
  const cache = await caches.open(CACHE)
  let total = 0
  for (const req of await cache.keys()) {
    const r = await cache.match(req)
    total += Number(r?.headers.get("content-length") ?? 0) || (await r?.clone().blob())?.size || 0
  }
  return total
}
export async function clearKept() {
  made.forEach((u) => URL.revokeObjectURL(u))
  made.clear()
  if (typeof caches !== "undefined") await caches.delete(CACHE)
}
