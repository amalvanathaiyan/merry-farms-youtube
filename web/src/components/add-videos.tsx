"use client"
/* Add videos from this phone or laptop (the original files, so no quality is lost), any size: a small one goes into
 * the link as incoming/<day>/<file>; a bigger one in 20 MB pieces (incoming/<day>/<file>.parts/0001 …, then done.json),
 * which the laptop takes as they arrive and joins back into the original (tools/worker.py take_uploads). A laptop files
 * them into the clip library under the day they were made. On a laptop, videos can also be dropped in the Inbox
 * folder (Videos\Merry Frames Inbox). */
import { Upload } from "lucide-react"
import { useRef, useState } from "react"
import { useToast } from "@/components/toast"
import { useLink } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import { newJob } from "@/lib/link"

const ymd = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`
}
const safe = (name: string) => name.replace(/[\\/:*?"<>|#%]+/g, "_")
const PIECE = 20 * 1024 * 1024 // well under the online storage's 50 MB a file; small enough to resend on a weak signal
const mb = (n: number) => `${Math.round(n / 1024 / 1024)} MB`

async function tries<T>(fn: () => Promise<T>, times = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await fn() } catch (e) {
      if (i >= times) throw e
      await new Promise((ok) => setTimeout(ok, 2000 * i)) // a weak signal: wait and send the piece again
    }
  }
}

export function AddVideos() {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const input = useRef<HTMLInputElement>(null)
  const [state, setState] = useState("")

  const add = async (files: FileList) => {
    let done = 0
    const list = Array.from(files)
    for (const [i, f] of list.entries()) {
      const name = `incoming/${ymd(f.lastModified)}/${safe(f.name)}`
      const said = (extra = "") => setState(t("Adding {name} ({n} of {total})…", { name: f.name, n: i + 1, total: list.length }) + extra)
      said()
      try {
        if (!link.maxFile || f.size <= link.maxFile) {
          await tries(() => link.writeFile(name, f))
        } else {
          const count = Math.ceil(f.size / PIECE)
          for (let k = 0; k < count; k++) {
            said(` ${mb(Math.min((k + 1) * PIECE, f.size))} / ${mb(f.size)}`)
            await tries(() => link.writeFile(`${name}.parts/${String(k + 1).padStart(4, "0")}`, f.slice(k * PIECE, (k + 1) * PIECE)))
            if ((k + 1) % 10 === 0) await newJob(link, "_app", "scan") // the laptop takes the pieces so far, keeping storage small
          }
          await link.writeJson(`${name}.parts/done.json`, { name: safe(f.name), size: f.size, pieces: count, piece: PIECE })
        }
        done++
      } catch (e) {
        toast(`${f.name}: ${(e as Error).message}. ${t("Keep this page open and try again.")}`, "problem")
      }
    }
    setState("")
    if (done) {
      await newJob(link, "_app", "scan")
      toast(t("{n} video(s) sent; a laptop adds them to the clips", { n: done }))
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <input ref={input} type="file" accept="video/*,image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { if (e.target.files?.length) add(e.target.files); e.target.value = "" }} />
      <button type="button" disabled={!!state} onClick={() => input.current?.click()}
        className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-line bg-white px-4 font-semibold disabled:opacity-60">
        <Upload className="size-5" aria-hidden /> {state || t("Add videos or photos from this device")}
      </button>
      <p className="px-1 text-xs text-muted">
        {link.maxFile ? <T>{"Any size, full quality. Big videos go in pieces: keep this page open until it says sent."}</T> : <T>On this laptop you can also drop videos in the folder Videos\Merry Frames Inbox.</T>}
      </p>
    </div>
  )
}
