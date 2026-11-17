"use client"
/* Add clips: every way to bring videos in, on one page. Google Drive first (straight from this device, any size, the
 * usual place every laptop reads); then through the app (up to 50 MB), and a laptop's Inbox folder. */
import { CheckCircle2, CloudUpload, FolderOpen, Laptop } from "lucide-react"
import { useRef, useState } from "react"
import { AddVideos } from "@/components/add-videos"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { useLink } from "@/lib/app-context"
import { dayFromName, signIn, signedIn, uploadToDrive, ymd } from "@/lib/drive-upload"
import { useGoogleClient } from "@/lib/google-client"
import { T, useT } from "@/lib/i18n"
import { newJob } from "@/lib/link"

interface Item { file: File; day: string; progress: number; state: "waiting" | "sending" | "done" | "failed"; error?: string }

const size = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`)
const dayLabel = (d: string) => `${d.slice(6, 8)}-${d.slice(4, 6)}-${d.slice(0, 4)}`

export default function AddClipsPage() {
  const { id: CLIENT_ID } = useGoogleClient()
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const input = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<Item[]>([])
  const [running, setRunning] = useState(false)
  const [account, setAccount] = useState(signedIn())

  const patch = (i: number, p: Partial<Item>) => setItems((all) => all.map((x, j) => (j === i ? { ...x, ...p } : x)))

  const sendAll = async (list: Item[]) => {
    setRunning(true)
    try {
      if (!signedIn()) await signIn()
      setAccount(true)
    } catch (e) {
      toast(`${t("Google sign-in did not finish")}: ${(e as Error).message}`, "problem")
      setRunning(false)
      return
    }
    let done = 0
    for (let i = 0; i < list.length; i++) {
      if (list[i].state === "done") continue
      patch(i, { state: "sending", progress: 0 })
      try {
        await uploadToDrive(list[i].file, list[i].day, (p) => patch(i, { progress: p }))
        patch(i, { state: "done", progress: 1 })
        done++
      } catch (e) {
        patch(i, { state: "failed", error: (e as Error).message })
      }
    }
    setRunning(false)
    if (done) {
      await newJob(link, "_app", "scan")
      toast(t("{n} video(s) in Google Drive; the laptop shows them under Clips in a few minutes", { n: done }))
    }
  }

  const choose = (files: FileList) => {
    const list = Array.from(files).map((f) => ({ file: f, day: dayFromName(f.name) ?? ymd(f.lastModified), progress: 0, state: "waiting" as const }))
    setItems(list)
    sendAll(list)
  }

  return (
    <>
      <SectionHeader section="add" back={{ href: "/drive", label: "Clips" }} />

      <section className="flex flex-col gap-3 rounded-2xl border-2 border-brand bg-white p-4">
        <h2 className="flex items-center gap-2 text-lg font-bold"><CloudUpload className="size-6 text-brand" aria-hidden /> <T>{"Upload to Google Drive"}</T></h2>
        <p className="text-sm text-muted"><T>{"Straight from this phone or laptop into Merry-Farms-Clips, in the folder of the day each video was filmed. Any size; the original quality is kept."}</T></p>
        {CLIENT_ID ? (
          <>
            <input ref={input} type="file" accept="video/*,image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { if (e.target.files?.length) choose(e.target.files); e.target.value = "" }} />
            <button type="button" disabled={running} onClick={() => input.current?.click()}
              className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-lg font-bold text-white disabled:opacity-60">
              <CloudUpload className="size-6" aria-hidden /> {running ? t("Uploading…") : t("Choose videos or photos")}
            </button>
            <p className="text-xs text-muted">
              {account ? <T>{"Signed in to Google for this visit."}</T> : <T>{"The first time, Google asks which account: choose the Merry Farms account."}</T>}
              {" "}<T>{"Keep this page open until every video shows ✓."}</T>
            </p>
          </>
        ) : (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <T>{"Not switched on yet: the owner adds a free Google sign-in for the app once (docs/setup-drive-upload.md). Until then, use the Google Drive app or the ways below."}</T>
          </p>
        )}
        {items.length > 0 && (
          <ul className="flex flex-col gap-2">
            {items.map((it, i) => (
              <li key={i} className="flex flex-col gap-1 rounded-xl border border-line p-2 text-sm">
                <div className="flex items-center gap-2">
                  {it.state === "done" && <CheckCircle2 className="size-5 shrink-0 text-green-700" aria-label="✓" />}
                  <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{it.file.name}</span>
                  <span className="shrink-0 text-muted">{size(it.file.size)}</span>
                </div>
                <label className="flex items-center gap-2 text-xs text-muted">
                  <T>{"Day folder"}</T>
                  <input type="date" disabled={it.state !== "waiting" && it.state !== "failed"}
                    value={`${it.day.slice(0, 4)}-${it.day.slice(4, 6)}-${it.day.slice(6, 8)}`}
                    onChange={(e) => patch(i, { day: e.target.value.replace(/-/g, "") })} className="rounded border border-line px-1 py-0.5" />
                  <span>({dayLabel(it.day)})</span>
                </label>
                {it.state === "sending" && (
                  <div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-2 bg-brand transition-all" style={{ width: `${Math.round(it.progress * 100)}%` }} /></div>
                )}
                {it.state === "failed" && <span className="text-red-700 wrap-anywhere">{it.error}</span>}
              </li>
            ))}
          </ul>
        )}
        {items.some((x) => x.state === "failed") && !running && (
          <button type="button" onClick={() => sendAll(items)} className="rounded-xl border-2 border-line py-2 font-semibold"><T>{"Try the failed ones again"}</T></button>
        )}
      </section>

      <p className="rounded-2xl bg-brand-soft p-3 text-sm"><T>{"Quickest on a phone with the app installed: in the gallery choose videos or photos, tap Share → Merry Frames Studio."}</T></p>

      <section className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-4">
        <h2 className="flex items-center gap-2 font-bold"><FolderOpen className="size-5 text-brand" aria-hidden /> <T>{"Through the app (small videos)"}</T></h2>
        <AddVideos />
      </section>

      <section className="flex flex-col gap-1 rounded-2xl border-2 border-line bg-white p-4 text-sm">
        <h2 className="flex items-center gap-2 font-bold"><Laptop className="size-5 text-brand" aria-hidden /> <T>{"Videos already on a laptop"}</T></h2>
        <p><T>{"Drop them in the folder Videos\\Merry Frames Inbox on a laptop that runs the worker; they move into the clips by themselves."}</T></p>
      </section>
    </>
  )
}
