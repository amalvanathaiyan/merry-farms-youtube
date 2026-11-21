"use client"
/* Free music from the internet, browsed live (nothing is stored until "Add"): Openverse (openverse.org, free, no key),
 * which gathers openly licensed music from Jamendo, Freesound, ccMixter and others. Only CC0 (no conditions) and
 * CC BY (free with a credit line, which the app adds to the descriptions) are shown, so every track may be used on
 * YouTube, monetised or not. "Add" asks a laptop to copy the track into the shared library. */
import { Pause, Play, Plus, Search } from "lucide-react"
import { useRef, useState } from "react"
import { useToast } from "@/components/toast"
import { useLink } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import { newJob } from "@/lib/link"

interface Found {
  id: string
  title: string
  creator?: string
  license: string
  license_version?: string
  url: string
  duration?: number
  attribution?: string
  foreign_landing_url?: string
  source?: string
}

const MOODS: { q: string; label: string }[] = [
  { q: "calm", label: "Calm" }, { q: "happy", label: "Happy" }, { q: "acoustic", label: "Acoustic" },
  { q: "piano", label: "Piano" }, { q: "guitar", label: "Guitar" }, { q: "nature", label: "Nature" },
  { q: "morning", label: "Morning" }, { q: "children", label: "Children" }, { q: "flute", label: "Flute" },
  { q: "india", label: "Indian" }, { q: "upbeat", label: "Upbeat" }, { q: "ambient", label: "Ambient" },
]

const minutes = (ms?: number) => (ms ? `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, "0")}` : "")
const fileName = (f: Found) => `${f.title}${f.creator ? ` - ${f.creator}` : ""}`.replace(/[\\/:*?"<>|#%]+/g, "_").slice(0, 80) + ".mp3"

/** suggested: Claude's search words for this video, shown first; onAdded: a track added from here is chosen for the
 * video at once (the laptop downloads it in a moment). */
export function FreeMusic({ have, suggested, onAdded }: { have: string[]; suggested?: { label: string; q: string }; onAdded?: (file: string) => void }) {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const [q, setQ] = useState("")
  const [shown, setShown] = useState("")
  const [page, setPage] = useState(1)
  const [found, setFound] = useState<Found[]>([])
  const [busy, setBusy] = useState(false)
  const [playing, setPlaying] = useState("")
  const [added, setAdded] = useState<string[]>([])
  const audio = useRef<HTMLAudioElement>(null)

  const search = async (words: string, p = 1) => {
    if (!words.trim()) return
    setBusy(true)
    try {
      const url = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(words.trim())}&license=cc0,by&category=music&page_size=20&page=${p}`
      const r = await fetch(url)
      const d = await r.json()
      const list = ((d.results ?? []) as Found[]).filter((x) => x.url && (!x.duration || x.duration >= 30000))
      setFound(p === 1 ? list : [...found, ...list])
      setShown(words.trim())
      setPage(p)
      if (p === 1 && !list.length) toast(t("Nothing found; try one simple word, like calm or piano."), "info")
    } catch {
      toast(t("Could not reach the free music library; check the internet."), "problem")
    }
    setBusy(false)
  }

  const play = (f: Found) => {
    const a = audio.current
    if (!a) return
    if (playing === f.id) { a.pause(); setPlaying(""); return }
    a.src = f.url
    a.play().then(() => setPlaying(f.id)).catch(() => toast(t("This track could not be played here."), "problem"))
  }

  const add = async (f: Found) => {
    const credit = f.license === "cc0" ? "" : (f.attribution || `"${f.title}" by ${f.creator} (CC BY ${f.license_version ?? ""})`)
    await newJob(link, "_app", "music", {
      fetch: f.url, name: fileName(f), credit, license: `${f.license} ${f.license_version ?? ""}`.trim(), page: f.foreign_landing_url ?? "",
    })
    setAdded([...added, f.id])
    onAdded?.(fileName(f))
    toast(t(onAdded ? "Chosen for this video; a laptop adds it to your music in a moment" : "A laptop adds it to your music in a moment"))
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-3">
      <h2 className="text-lg font-bold"><T>{"Find free music"}</T></h2>
      <audio ref={audio} onEnded={() => setPlaying("")} hidden />
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); search(q) }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("e.g. calm, piano, happy")} enterKeyHint="search"
          className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2" />
        <button type="submit" disabled={busy} aria-label={t("Search")} className="flex min-h-11 items-center rounded-xl bg-brand px-3 text-white disabled:opacity-50">
          <Search className="size-5" aria-hidden /></button>
      </form>
      <div className="flex flex-wrap gap-1.5">
        {suggested && (
          <button type="button" onClick={() => { setQ(suggested.q); search(suggested.q) }}
            className={`min-h-9 rounded-full border-2 px-3 text-sm font-semibold ${shown === suggested.q ? "border-violet-600 bg-violet-600 text-white" : "border-violet-300 bg-violet-50 text-violet-900"}`}>✨ {suggested.label}</button>
        )}
        {MOODS.map((m) => (
          <button key={m.q} type="button" onClick={() => { setQ(m.q); search(m.q) }}
            className={`min-h-9 rounded-full border-2 px-3 text-sm font-semibold ${shown === m.q ? "border-brand bg-brand text-white" : "border-line"}`}>{t(m.label)}</button>
        ))}
      </div>
      {found.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {found.map((f) => {
            const isIn = added.includes(f.id) || have.includes(fileName(f))
            return (
              <li key={f.id} className="flex items-center gap-2 rounded-xl border border-line p-2">
                <button type="button" onClick={() => play(f)} aria-label={playing === f.id ? t("Stop") : t("Listen")}
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                  {playing === f.id ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold wrap-anywhere">{f.title}</div>
                  <div className="text-xs text-muted wrap-anywhere">
                    {f.creator} · {minutes(f.duration)} · {f.license === "cc0" ? t("free, no credit needed") : t("free with a credit (added to descriptions)")}
                  </div>
                </div>
                <button type="button" disabled={isIn} onClick={() => add(f)}
                  className="flex min-h-10 shrink-0 items-center gap-1 rounded-lg border-2 border-brand px-2.5 text-sm font-semibold text-brand disabled:border-line disabled:text-muted">
                  {isIn ? t("Added") : <><Plus className="size-4" aria-hidden /><T>{"Add"}</T></>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {found.length > 0 && found.length % 20 === 0 && (
        <button type="button" disabled={busy} onClick={() => search(shown, page + 1)} className="rounded-xl border-2 border-line py-2 font-semibold"><T>{"Show more"}</T></button>
      )}
      <p className="text-xs text-muted">
        <T>{"From Openverse (Jamendo, Freesound, ccMixter and more): only tracks free for YouTube. The whole catalogue is browsed here; only tracks you add are stored."}</T>
      </p>
    </section>
  )
}
