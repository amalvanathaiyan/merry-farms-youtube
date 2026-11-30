"use client"
/* Add clips: every way to bring videos in, on one page. First, for every studio: straight from this phone or laptop
 * through the app (any size, no Google account needed). Then, for studios that use it: the studio's own Google Drive
 * (its clips folder, lib/clips-folder.ts), filled from the Google Drive app and synced by its laptop's Google Drive for
 * desktop, so the app needs no Google sign-in (tenant #1 also uploads into its Drive from here). Last: a laptop's
 * Inbox folder. */
import { CheckCircle2, CloudUpload, FolderOpen, Laptop, Smartphone } from "lucide-react"
import Link from "next/link"
import { useRef, useState } from "react"
import { AddVideos } from "@/components/add-videos"
import { SectionHeader } from "@/components/section-header"
import { laptopOn, useLaptops } from "@/components/shell"
import { useToast } from "@/components/toast"
import { useLink } from "@/lib/app-context"
import { useClipsFolder } from "@/lib/clips-folder"
import { dayFromName, signIn, signedIn, uploadToDrive, ymd } from "@/lib/drive-upload"
import { useGoogleClient } from "@/lib/google-client"
import { T, useT } from "@/lib/i18n"
import { newJob } from "@/lib/link"

interface Item { file: File; day: string; progress: number; state: "waiting" | "sending" | "done" | "failed"; error?: string }

const size = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`)
const dayLabel = (d: string) => `${d.slice(6, 8)}-${d.slice(4, 6)}-${d.slice(0, 4)}`

export default function AddClipsPage() {
  const { id: CLIENT_ID } = useGoogleClient()
  const { folder, full } = useClipsFolder()
  const laptops = useLaptops()
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const input = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<Item[]>([])
  const [running, setRunning] = useState(false)
  const [account, setAccount] = useState(signedIn(full))

  const patch = (i: number, p: Partial<Item>) => setItems((all) => all.map((x, j) => (j === i ? { ...x, ...p } : x)))

  const sendAll = async (list: Item[]) => {
    setRunning(true)
    try {
      if (!signedIn(full)) await signIn(full)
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
        await uploadToDrive(list[i].file, list[i].day, (p) => patch(i, { progress: p }), folder, full)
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

  const anyOn = laptops.some(laptopOn)

  return (
    <>
      <SectionHeader section="add" back={{ href: "/drive", label: "Clips" }} />

      {!anyOn && (
        <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
          {laptops.length
            ? <T>{"Your laptop is off: videos you add wait safely and are added to the clips once it is on."}</T>
            : <><T>{"No laptop is set up for your studio yet. Videos you add wait safely; set up your laptop to make videos from them."}</T>{" "}
              <Link href="/laptops" className="font-semibold underline"><T>{"Set up a laptop"}</T></Link></>}
        </p>
      )}

      <section className="flex flex-col gap-3 rounded-2xl border-2 border-brand bg-white p-4">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Smartphone className="size-6 text-brand" aria-hidden /> <T>{"From this phone or laptop"}</T></h2>
        <p className="text-sm text-muted"><T>{"Choose videos or photos on this device. No Google account needed; the original quality is kept, and each goes into the day it was filmed."}</T></p>
        <AddVideos primary />
      </section>

      <p className="rounded-2xl bg-brand-soft p-3 text-sm"><T>{"Quickest on a phone with the app installed: in the gallery choose videos or photos, tap Share → Merry Frames Studio."}</T></p>

      <section className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-4">
        <h2 className="flex items-center gap-2 font-bold"><CloudUpload className="size-5 text-brand" aria-hidden /> <T>{"Google Drive (if you use it)"}</T></h2>
        {!full && (
          <>
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              <li><T>{"Open the Google Drive app on your phone."}</T></li>
              <li>{t("Open the folder {folder} (in My Drive).", { folder })}</li>
              <li><T>{"Tap + → Upload and choose the videos from your camera or gallery."}</T></li>
            </ol>
            <p className="text-xs text-muted"><T>{"Your laptop's Google Drive brings them in and the laptop adds them to the clips by itself. Use the same Google account as on the laptop (set up in More → Laptops)."}</T></p>
          </>
        )}
        {full && <p className="text-sm text-muted">
          {t("Into the folder {folder} in your own Google Drive, in the folder of the day each video was filmed. Your laptop's Google Drive must be signed in to the same Google account.", { folder })}
        </p>}
        {!full ? null : CLIENT_ID ? (
          <>
            <input ref={input} type="file" accept="video/*,image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { if (e.target.files?.length) choose(e.target.files); e.target.value = "" }} />
            <button type="button" disabled={running} onClick={() => input.current?.click()}
              className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-line bg-white px-4 font-semibold disabled:opacity-60">
              <CloudUpload className="size-5" aria-hidden /> {running ? t("Uploading…") : t("Upload to my Google Drive")}
            </button>
            <p className="text-xs text-muted">
              {account ? <T>{"Signed in to Google for this visit."}</T> : <T>{"The first time, Google asks which account: choose the one your laptop's Google Drive uses. The app sees only the files it puts there."}</T>}
              {" "}<T>{"Keep this page open until every video shows ✓."}</T>
            </p>
          </>
        ) : (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <T>{"Not available yet. Use From this phone or laptop above."}</T>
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

      <section className="flex flex-col gap-1 rounded-2xl border-2 border-line bg-white p-4 text-sm">
        <h2 className="flex items-center gap-2 font-bold"><Laptop className="size-5 text-brand" aria-hidden /> <T>{"Videos already on your laptop"}</T></h2>
        <p><T>{"Drop them in the folder Videos\\Merry Frames Inbox on your laptop; they move into the clips by themselves."}</T></p>
        <p className="flex items-center gap-1 text-muted"><FolderOpen className="size-4" aria-hidden />
          <Link href="/laptops" className="underline"><T>{"Where to put videos, and setting up a laptop"}</T></Link></p>
      </section>
    </>
  )
}
