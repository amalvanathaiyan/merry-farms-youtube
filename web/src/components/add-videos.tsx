"use client"
/* Add videos from this phone or laptop (the original files, so no quality is lost): they go into the link as
 * incoming/<day>/<file> and a laptop files them into the clip library under the day they were made. Google Drive stays
 * the default way; on a laptop, videos can also be dropped in the Inbox folder (Videos\Merry Frames Inbox). */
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

export function AddVideos() {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const input = useRef<HTMLInputElement>(null)
  const [state, setState] = useState("")

  const add = async (files: FileList) => {
    let done = 0
    const tooBig: string[] = []
    for (const f of Array.from(files)) {
      if (link.maxFile && f.size > link.maxFile) {
        tooBig.push(f.name)
        continue
      }
      setState(t("Adding {name} ({n} of {total})…", { name: f.name, n: done + 1, total: files.length }))
      try {
        await link.writeFile(`incoming/${ymd(f.lastModified)}/${safe(f.name)}`, f)
        done++
      } catch (e) {
        toast(`${f.name}: ${(e as Error).message}`, "problem")
      }
    }
    setState("")
    if (done) {
      await newJob(link, "_app", "scan")
      toast(t("{n} video(s) sent; a laptop adds them to the clips", { n: done }))
    }
    if (tooBig.length) toast(t("Too big to add here (over 50 MB): {names}. Use the Google Drive app for these.", { names: tooBig.join(", ") }), "problem")
  }

  return (
    <div className="flex flex-col gap-1">
      <input ref={input} type="file" accept="video/*,image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { if (e.target.files?.length) add(e.target.files); e.target.value = "" }} />
      <button type="button" disabled={!!state} onClick={() => input.current?.click()}
        className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-line bg-white px-4 font-semibold disabled:opacity-60">
        <Upload className="size-5" aria-hidden /> {state || t("Add videos or photos from this device")}
      </button>
      <p className="px-1 text-xs text-muted">
        {link.maxFile ? <T>Up to 50 MB each here; bigger videos go through the Google Drive app.</T> : <T>On this laptop you can also drop videos in the folder Videos\Merry Frames Inbox.</T>}
      </p>
    </div>
  )
}
