"use client"
/* Music: the background music library every video can choose from. Free tracks only (for example the YouTube Audio
 * Library, "No attribution required"); each plays here; added from this device or a laptop's
 * Music\Merry Frames Music folder; removing a track leaves videos already made as they are. */
import { Play, Square, Trash2, Upload } from "lucide-react"
import { useRef, useState } from "react"
import { FreeMusic } from "@/components/free-music"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { useLink } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import { newJob } from "@/lib/link"
import { trackName, useMusic } from "@/lib/music"

const safe = (name: string) => name.replace(/[\\/:*?"<>|#%]+/g, "_")

export default function MusicPage() {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const [tracks, reload] = useMusic()
  const input = useRef<HTMLInputElement>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState("")
  const [adding, setAdding] = useState("")
  const [removing, setRemoving] = useState("")

  const play = async (f: string) => {
    if (playing === f) {
      audio.current?.pause()
      setPlaying("")
      return
    }
    const url = await link.fileUrl(`music/${f}`)
    if (audio.current && url) {
      audio.current.src = url
      await audio.current.play().catch(() => toast(t("This track could not be played here."), "problem"))
      setPlaying(f)
    }
  }

  const add = async (files: FileList) => {
    let n = 0
    for (const f of Array.from(files)) {
      if (link.maxFile && f.size > link.maxFile) {
        toast(t("Too big to add here (over 50 MB): {names}. Use the Google Drive app for these.", { names: f.name }), "problem")
        continue
      }
      setAdding(f.name)
      try {
        await link.writeFile(`music/${safe(f.name)}`, f)
        n++
      } catch (e) {
        toast(`${f.name}: ${(e as Error).message}`, "problem")
      }
    }
    setAdding("")
    await reload()
    if (n) toast(t("{n} track(s) added", { n }))
  }

  return (
    <>
      <SectionHeader section="music" back={{ href: "/more", label: "More" }} />
      <audio ref={audio} onEnded={() => setPlaying("")} hidden />
      <input ref={input} type="file" accept="audio/*" multiple hidden onChange={(e) => { if (e.target.files?.length) add(e.target.files); e.target.value = "" }} />
      <button type="button" disabled={!!adding} onClick={() => input.current?.click()}
        className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand px-4 font-bold text-white disabled:opacity-60">
        <Upload className="size-5" aria-hidden /> {adding ? `${t("Adding")} ${adding}…` : t("Add music from this device")}
      </button>

      {tracks.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-line p-4 text-muted"><T>No music yet. Videos are made with their own sound only.</T></p>
      ) : (
        <ul className="flex flex-col gap-2">
          {tracks.map((f) => (
            <li key={f} className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-3">
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => play(f)} aria-label={playing === f ? t("Stop") : t("Listen")}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                  {playing === f ? <Square className="size-4" aria-hidden /> : <Play className="size-5" aria-hidden />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold wrap-anywhere">{trackName(f)}</div>
                  <div className="text-xs text-muted wrap-anywhere">{f}</div>
                </div>
                {removing !== f && (
                  <button type="button" onClick={() => setRemoving(f)} aria-label={t("Remove")}
                    className="flex size-11 shrink-0 items-center justify-center rounded-xl border-2 border-red-200 text-red-700">
                    <Trash2 className="size-4" aria-hidden /></button>
                )}
              </div>
              {removing === f && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-2 text-sm">
                  <T>Remove this track? Videos already made keep their sound.</T>
                  <button type="button" className="rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white" onClick={async () => {
                    await newJob(link, "_app", "music", { remove: f })
                    setRemoving("")
                    toast(t("A laptop removes it in a moment"))
                  }}><T>Yes, remove</T></button>
                  <button type="button" onClick={() => setRemoving("")} className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold"><T>Cancel</T></button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <FreeMusic have={tracks} />

      <section className="flex flex-col gap-2 rounded-2xl bg-white p-4 text-sm">
        <h2 className="font-bold"><T>Where to get free music</T></h2>
        <p><T>YouTube Studio → Audio Library: choose tracks marked “No attribution required” and download them. They are free to use on YouTube and never cause copyright claims.</T></p>
        <p className="text-muted"><T>On a laptop you can also drop tracks in the folder Music\Merry Frames Music; they appear here by themselves.</T></p>
        <p className="text-muted"><T>Choose a track for a video in its Details. The music is quiet and dips further while the voice speaks.</T></p>
      </section>
    </>
  )
}
