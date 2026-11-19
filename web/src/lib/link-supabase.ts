/* "supabase" link: table `kv` (JSON by name; for files a row {"file": true}) + Storage bucket "link" for the bytes.
 * Schema: web/supabase/schema.sql. Live updates through Supabase Realtime. */
import { keptUrl, localUrl, type FileNote } from "./file-access"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type { Link } from "./link"

let client: SupabaseClient | null = null

export function supabase(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!url || !key) throw new Error("Supabase is not set up: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY")
    client = createClient(url, key)
  }
  return client
}

const BUCKET = "link"
const isJson = (name: string) => name.endsWith(".json")

export const supabaseLink: Link = {
  kind: "supabase",
  async readJson(name) {
    const { data } = await supabase().from("kv").select("data").eq("name", name).maybeSingle()
    return (data?.data as never) ?? null
  },
  async writeJson(name, value) {
    const { error } = await supabase().from("kv").upsert({ name, data: value, updated_at: new Date().toISOString() })
    if (error) throw new Error(`could not save ${name}: ${error.message}`)
  },
  async readText(name) {
    const { data } = await supabase().storage.from(BUCKET).download(name)
    return data ? data.text() : null
  },
  async writeText(name, text) {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" })
    const { error } = await supabase().storage.from(BUCKET).upload(name, blob, { upsert: true })
    if (error) throw new Error(`could not save ${name}: ${error.message}`)
    await supabaseLink.writeJson(name, { file: true, size: blob.size })
  },
  async writeFile(name, file) {
    const { error } = await supabase().storage.from(BUCKET).upload(name, file, { upsert: true, contentType: file.type || undefined })
    if (error) throw new Error(`could not save ${name}: ${error.message}`)
    await supabaseLink.writeJson(name, { file: true, size: file.size })
  },
  maxFile: 50 * 1024 * 1024,
  async readAll(prefix, contains) {
    const esc = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`)
    let q = supabase().from("kv").select("name, data").like("name", `${esc(prefix)}%`)
    if (contains) q = q.like("name", `%${esc(contains)}%`)
    const { data } = await q.limit(10000)
    return (data ?? []).map((r) => [r.name as string, r.data as never])
  },
  async list(prefix) {
    // LIKE treats _ and % as wildcards; clip names have underscores
    const literal = prefix.replace(/[\\%_]/g, (c) => `\\${c}`)
    const { data } = await supabase().from("kv").select("name").like("name", `${literal}%`).limit(10000)
    return (data ?? []).map((r) => r.name as string)
  },
  async fileUrl(name) {
    if (isJson(name)) return ""
    // the laptop's own copy first (big files kept on the laptop), then this device's kept copy, then Supabase
    const note = (await supabaseLink.readJson<FileNote>(name)) ?? {}
    const local = await localUrl(name, note, supabaseLink.readJson)
    if (local) return local
    if (note.local && !note.phone) return "" // only on the laptop: open the app there to watch
    const signed = async () => (await supabase().storage.from(BUCKET).createSignedUrl(name, 60 * 60)).data?.signedUrl ?? ""
    return keptUrl(name, note.local ? note.phone_size : note.size, signed)
  },
  watch(prefix, onChange) {
    const ch = supabase()
      .channel(`kv-${prefix}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "kv" }, (p) => {
        const name = ((p.new as { name?: string })?.name ?? (p.old as { name?: string })?.name) || ""
        if (name.startsWith(prefix)) onChange()
      })
      .subscribe()
    return () => {
      supabase().removeChannel(ch)
    }
  },
}
