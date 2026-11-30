"use client"
/* Add videos from this phone or laptop (the original files, so no quality is lost), any size, through the app
 * (lib/send-clip.ts): works for every studio, with or without Google Drive. The studio's laptop takes them and files
 * them into the clips under the day they were made. */
import { CheckCircle2, Upload } from "lucide-react"
import { useRef, useState } from "react"
import { useToast } from "@/components/toast"
import { useLink } from "@/lib/app-context"
import { dayFromName, ymd } from "@/lib/drive-upload"
import { T, useT } from "@/lib/i18n"
import { newJob } from "@/lib/link"
import { sendThroughApp } from "@/lib/send-clip"

interface Item { name: string; size: number; progress: number; state: "waiting" | "sending" | "done" | "failed"; error?: string }
const size = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`)

export function AddVideos({ primary = false }: { primary?: boolean }) {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const input = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<Item[]>([])
  const [running, setRunning] = useState(false)
  const patch = (i: number, p: Partial<Item>) => setItems((all) => all.map((x, j) => (j === i ? { ...x, ...p } : x)))

  const add = async (files: FileList) => {
    const list = Array.from(files)
    setItems(list.map((f) => ({ name: f.name, size: f.size, progress: 0, state: "waiting" })))
    setRunning(true)
    let done = 0
    for (const [i, f] of list.entries()) {
      patch(i, { state: "sending" })
      try {
        await sendThroughApp(link, f, dayFromName(f.name) ?? ymd(f.lastModified), (p) => patch(i, { progress: p }))
        patch(i, { state: "done", progress: 1 })
        done++
      } catch (e) {
        patch(i, { state: "failed", error: `${(e as Error).message}. ${t("Keep this page open and try again.")}` })
      }
    }
    setRunning(false)
    if (done) {
      await newJob(link, "_app", "scan")
      toast(t("{n} video(s) sent; a laptop adds them to the clips", { n: done }))
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <input ref={input} type="file" accept="video/*,image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { if (e.target.files?.length) add(e.target.files); e.target.value = "" }} />
      <button type="button" disabled={running} onClick={() => input.current?.click()}
        className={primary
          ? "flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-lg font-bold text-white disabled:opacity-60"
          : "flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-line bg-white px-4 font-semibold disabled:opacity-60"}>
        <Upload className={primary ? "size-6" : "size-5"} aria-hidden /> {running ? t("Sending…") : t("Add videos or photos from this device")}
      </button>
      <p className="px-1 text-xs text-muted"><T>{"Any size, full quality. Big videos go in pieces: keep this page open until every video shows ✓."}</T></p>
      {items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((it, i) => (
            <li key={i} className="flex flex-col gap-1 rounded-xl border border-line p-2 text-sm">
              <div className="flex items-center gap-2">
                {it.state === "done" && <CheckCircle2 className="size-5 shrink-0 text-green-700" aria-label="✓" />}
                <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{it.name}</span>
                <span className="shrink-0 text-muted">{size(it.size)}</span>
              </div>
              {it.state === "sending" && (
                <div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-2 bg-brand transition-all" style={{ width: `${Math.round(it.progress * 100)}%` }} /></div>
              )}
              {it.state === "failed" && <span className="text-red-700 wrap-anywhere">{it.error}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
