"use client"
/* Shared to the app: videos and photos shared from the phone's gallery (Share → Merry Frames Studio). The service
 * worker (public/sw.js) kept them on the phone; here they go to Google Drive (any size) or through the app (up to
 * 50 MB each), each into the folder of its day. Sharing from the gallery sends the original file, full quality. */
import { CheckCircle2, CloudUpload, Send } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { useLink } from "@/lib/app-context"
import { dayFromName, signIn, signedIn, uploadToDrive, ymd } from "@/lib/drive-upload"
import { useGoogleClient } from "@/lib/google-client"
import { T, useT } from "@/lib/i18n"
import { newJob } from "@/lib/link"

interface Item { file: File; day: string; progress: number; state: "waiting" | "sending" | "done" | "failed"; error?: string }
const SHARED = "mf-shared"
const size = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`)
const safe = (name: string) => name.replace(/[\\/:*?"<>|#%]+/g, "_")

async function sharedFiles(): Promise<File[]> {
  if (typeof caches === "undefined") return []
  const cache = await caches.open(SHARED)
  const out: File[] = []
  for (const req of await cache.keys()) {
    const r = await cache.match(req)
    if (!r) continue
    const blob = await r.blob()
    out.push(new File([blob], decodeURIComponent(r.headers.get("x-name") ?? "shared"), {
      type: r.headers.get("content-type") ?? blob.type, lastModified: Number(r.headers.get("x-modified")) || Date.now(),
    }))
  }
  return out
}

export default function SharePage() {
  const { id: CLIENT_ID } = useGoogleClient()
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const [items, setItems] = useState<Item[] | null>(null)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    sharedFiles().then((files) => setItems(files.map((f) => ({ file: f, day: dayFromName(f.name) ?? ymd(f.lastModified), progress: 0, state: "waiting" as const }))))
  }, [])
  const patch = (i: number, p: Partial<Item>) => setItems((all) => (all ?? []).map((x, j) => (j === i ? { ...x, ...p } : x)))
  const finish = async (done: number) => {
    setRunning(false)
    if (!done) return
    await newJob(link, "_app", "scan")
    if (typeof caches !== "undefined") await caches.delete(SHARED)
    toast(t("{n} sent; the laptop shows them under Clips in a few minutes", { n: done }))
  }

  const toDrive = async () => {
    setRunning(true)
    try { if (!signedIn()) await signIn() } catch (e) { toast((e as Error).message, "problem"); setRunning(false); return }
    let done = 0
    for (let i = 0; i < (items ?? []).length; i++) {
      const it = items![i]
      if (it.state === "done") continue
      patch(i, { state: "sending", progress: 0 })
      try { await uploadToDrive(it.file, it.day, (p) => patch(i, { progress: p })); patch(i, { state: "done", progress: 1 }); done++ }
      catch (e) { patch(i, { state: "failed", error: (e as Error).message }) }
    }
    await finish(done)
  }
  const throughApp = async () => {
    setRunning(true)
    let done = 0
    for (let i = 0; i < (items ?? []).length; i++) {
      const it = items![i]
      if (it.state === "done") continue
      if (link.maxFile && it.file.size > link.maxFile) { patch(i, { state: "failed", error: t("Over 50 MB: use Upload to Google Drive") }); continue }
      patch(i, { state: "sending" })
      try { await link.writeFile(`incoming/${it.day}/${safe(it.file.name)}`, it.file); patch(i, { state: "done", progress: 1 }); done++ }
      catch (e) { patch(i, { state: "failed", error: (e as Error).message }) }
    }
    await finish(done)
  }

  const all = items ?? []
  const allDone = all.length > 0 && all.every((x) => x.state === "done")
  return (
    <>
      <SectionHeader section="add" back={{ href: "/drive", label: "Clips" }} />
      {items === null && <p className="text-muted"><T>{"Loading…"}</T></p>}
      {items !== null && all.length === 0 && (
        <p className="rounded-2xl border-2 border-dashed border-line p-4 text-muted">
          <T>{"Nothing shared yet. In the phone's gallery choose videos or photos, tap Share, then Merry Frames Studio (the app must be installed on the phone)."}</T>
        </p>
      )}
      {all.length > 0 && (
        <section className="flex flex-col gap-3 rounded-2xl border-2 border-brand bg-white p-4">
          <h2 className="text-lg font-bold">{t("{n} shared from the gallery", { n: all.length })}</h2>
          <ul className="flex flex-col gap-2">
            {all.map((it, i) => (
              <li key={i} className="flex flex-col gap-1 rounded-xl border border-line p-2 text-sm">
                <div className="flex items-center gap-2">
                  {it.state === "done" && <CheckCircle2 className="size-5 shrink-0 text-green-700" aria-label="✓" />}
                  <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{it.file.name}</span>
                  <span className="shrink-0 text-muted">{size(it.file.size)}</span>
                </div>
                <label className="flex items-center gap-2 text-xs text-muted"><T>{"Day folder"}</T>
                  <input type="date" disabled={running || it.state === "done"} value={`${it.day.slice(0, 4)}-${it.day.slice(4, 6)}-${it.day.slice(6, 8)}`}
                    onChange={(e) => patch(i, { day: e.target.value.replace(/-/g, "") })} className="rounded border border-line px-1 py-0.5" /></label>
                {it.state === "sending" && <div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-2 bg-brand" style={{ width: `${Math.round(it.progress * 100)}%` }} /></div>}
                {it.state === "failed" && <span className="text-red-700 wrap-anywhere">{it.error}</span>}
              </li>
            ))}
          </ul>
          {!allDone && (
            <div className="flex flex-col gap-2">
              {CLIENT_ID && (
                <button type="button" disabled={running} onClick={toDrive} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand font-bold text-white disabled:opacity-50">
                  <CloudUpload className="size-5" aria-hidden /> <T>{"Upload to Google Drive"}</T></button>
              )}
              <button type="button" disabled={running} onClick={throughApp} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-line bg-white font-semibold disabled:opacity-50">
                <Send className="size-5" aria-hidden /> <T>{"Send through the app (up to 50 MB each)"}</T></button>
              <p className="text-xs text-muted"><T>{"The day folder comes from the file's date; check it before sending. Keep this page open until every file shows ✓."}</T></p>
            </div>
          )}
          {allDone && <Link href="/drive" className="rounded-xl bg-brand py-2.5 text-center font-semibold text-white"><T>{"See the clips"}</T></Link>}
        </section>
      )}
    </>
  )
}
