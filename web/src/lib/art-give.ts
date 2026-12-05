"use client"
/* Giving art and YouTube access straight from the admins' app, so it works even when Merry Frames' laptops are off.
 * The same result as the project laptop's daily round (tools/artlib.py deliver, tools/ytaccess.py deliver), which
 * still runs as a safety net:
 *   art: library/<pack>/<file> (put online by the project laptop) copied to t/<id>/given-art/<pack>/<file>, with
 *        t/<id>/art-given.json listing each channel's pack, parts and files
 *   YouTube: youtube-client-shared.json (top of the link) → t/<id>/youtube-access.json + google-client.json */
import type { ArtGrant, ArtPart, LibraryPack } from "./art"
import type { Link } from "./link"
import { supabase } from "./link-supabase"
import { prefixLink } from "./tenant"

const BUCKET = "link"

interface GivenFile { pack: string; name?: string; parts: ArtPart[]; colors?: Record<string, string>; files: Record<string, string> }

async function copyFile(from: string, to: string, size: number) {
  const store = supabase().storage.from(BUCKET)
  await store.remove([to]) // copy never overwrites
  const { error } = await store.copy(from, to)
  if (error) throw new Error(`could not copy ${from}: ${error.message}`)
  const { error: e2 } = await supabase().from("kv").upsert({ name: to, data: { file: true, size }, updated_at: new Date().toISOString() })
  if (e2) throw new Error(e2.message)
}

async function removeFile(name: string) {
  await supabase().storage.from(BUCKET).remove([name])
  await supabase().from("kv").delete().eq("name", name)
}

/** Copy one studio exactly the parts its channels were given (and take away the rest). Returns how many files moved,
 *  or null when it must be left to the project laptop (not the online app, or the library's files not online yet). */
export async function giveArtNow(base: Link, tenant: string, grants: ArtGrant[], packs: LibraryPack[]): Promise<number | null> {
  if (base.kind !== "supabase") return null
  const view = prefixLink(base, tenant)
  const mine = grants.filter((g) => g.tenant === tenant)
  if (mine.some((g) => !packs.find((p) => p.id === g.pack)?.files)) return null
  const old = (await view.readJson<{ channels?: Record<string, GivenFile> }>("art-given.json")) ?? {}
  const had = new Map<string, string>()
  for (const c of Object.values(old.channels ?? {})) for (const [f, h] of Object.entries(c.files ?? {})) had.set(`given-art/${c.pack}/${f}`, h)
  const channels: Record<string, GivenFile> = {}
  const keep = new Set<string>()
  let moved = 0
  for (const g of mine) {
    const p = packs.find((x) => x.id === g.pack)!
    const files: Record<string, string> = {}
    for (const part of g.parts) {
      for (const f of p.parts[part] ?? []) {
        const info = p.files?.[f]
        if (!info) continue
        const name = `given-art/${g.pack}/${f}`
        if (had.get(name) !== info.sha && !keep.has(name)) {
          await copyFile(`library/${g.pack}/${f}`, `t/${tenant}/${name}`, info.size)
          moved++
        }
        keep.add(name)
        files[f] = info.sha
      }
    }
    channels[g.channel] = { pack: g.pack, name: p.name, parts: g.parts, colors: p.colors ?? {}, files }
  }
  for (const name of had.keys()) {
    if (!keep.has(name)) { await removeFile(`t/${tenant}/${name}`); moved++ }
  }
  await view.writeJson("art-given.json", { channels, at: new Date().toISOString() })
  return moved
}

/** Hand Merry Frames' Google Cloud client to one studio now, or take it back. False: left to the project laptop. */
export async function giveYoutubeNow(base: Link, tenant: string, on: boolean, since: string): Promise<boolean> {
  if (base.kind !== "supabase") return false
  const view = prefixLink(base, tenant)
  if (on) {
    const shared = await base.readJson<{ client: unknown; public: { client_id: string; kind: string } }>("youtube-client-shared.json")
    if (!shared?.client) return false
    await view.writeJson("youtube-access.json", { client: shared.client, since })
    await view.writeJson("google-client.json", shared.public)
  } else {
    await supabase().from("kv").delete().in("name", [`t/${tenant}/youtube-access.json`, `t/${tenant}/google-client.json`])
  }
  return true
}
