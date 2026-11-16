"use client"
/* New video: 1. choose clips (from Drive, with their pictures) → 2. name it → Build. The laptop makes it at once,
 * without AI; changes come after, on the video's page. */
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useEffect, useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { Button } from "@/components/ui"
import { dayLabel } from "@/components/ui"
import { useJson, useLink } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import { createEpisode } from "@/lib/episodes"
import { newJob } from "@/lib/link"
import type { ClipInfo, ClipsFile } from "@/lib/types"

export default function NewVideoPage() {
  return <Suspense><NewVideo /></Suspense>
}

function NewVideo() {
  const { t } = useT()
  const q = useSearchParams()
  const toast = useToast()
  const link = useLink()
  const router = useRouter()
  const [clips] = useJson<ClipsFile>("clips.json")
  const [picked, setPicked] = useState<string[]>(() => q.get("clips")?.split("|").filter(Boolean) ?? [])
  const [step, setStep] = useState<1 | 2>(1)
  const [name, setName] = useState("")
  const [context, setContext] = useState("")
  const [shortLen, setShortLen] = useState(40)
  const [longLen, setLongLen] = useState(240)
  const chosen = Object.values(clips?.days ?? {}).flat().filter((c) => picked.includes(c.src))
  const hasShort = chosen.some((c) => c.orientation === "portrait")
  const hasLong = chosen.some((c) => c.orientation !== "portrait")
  const [busy, setBusy] = useState(false)
  const days = Object.entries(clips?.days ?? {})
  const toggle = (src: string) => setPicked((p) => (p.includes(src) ? p.filter((x) => x !== src) : [...p, src]))

  const build = async () => {
    setBusy(true)
    const day = picked[0].split(":")[1].split("/")[0]
    const id = await createEpisode(link, name.trim() || `Video ${dayLabel(day)}`, day, picked, context.trim(),
      { short: shortLen, long: longLen })
    await newJob(link, id, "build") // no edit yet: the laptop makes a plain one (each clip once, its best part)
    toast(t("Sent to the laptop: building your video"), "info")
    router.push(`/episodes/${id}`)
  }

  return (
    <>
      <SectionHeader section="new" back={{ href: "/videos", label: "Videos" }} />
      <Steps step={step} />
      {step === 1 ? (
        <>
          <p className="px-1 text-muted"><T>Tap the clips for this video. Upright clips become a Short, sideways clips a long video.</T></p>
          {days.map(([day, items]) => (
            <section key={day} className="space-y-2">
              <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">{dayLabel(day)}</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {items.map((c) => <ClipTile key={c.src} clip={c} on={picked.includes(c.src)} toggle={() => toggle(c.src)} />)}
              </div>
            </section>
          ))}
          {!days.length && (
            <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">
              No clips yet. Joy uploads them to Merry-Farms-Clips in Google Drive; the laptop shows them here.
            </p>
          )}
          <BottomBar>
            <span className="font-semibold">{picked.length ? t("{n} chosen", { n: picked.length }) : t("Choose clips")}</span>
            <Button disabled={!picked.length} onClick={() => setStep(2)}><T>Next</T></Button>
          </BottomBar>
        </>
      ) : (
        <>
          <div className="space-y-4 rounded-2xl border border-line bg-white p-4">
            <label className="block">
              <span className="font-semibold"><T>Name of the video</T></span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Feeders are ready" autoFocus
                className="mt-1 w-full rounded-xl border border-line px-3 py-3 text-lg" />
            </label>
            {hasShort && (
              <Choice label={t("Length of the Short")} value={shortLen} onChange={setShortLen}
                options={[[30, "30 s"], [40, "40 s"], [60, "1 min"]]} />
            )}
            {hasLong && (
              <Choice label={t("Length of the long video")} value={longLen} onChange={setLongLen}
                options={[[120, "2 min"], [240, "4 min"], [360, "6 min"], [600, "10 min"]]} />
            )}
            <p className="text-xs text-muted"><T>The laptop keeps the moving and talking parts and drops dark, shaky and still stretches to fit. Short clips are used whole.</T></p>
            <label className="block">
              <span className="font-semibold"><T>What happened</T> <span className="font-normal text-muted"><T>(optional)</T></span></span>
              <textarea value={context} onChange={(e) => setContext(e.target.value)} rows={3}
                placeholder="Day 10. 250 Sonali chicks. Feeders and drinkers set up under the lamps."
                className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
              <span className="text-xs text-muted"><T>Used only if you later ask Claude to write the voice-over.</T></span>
            </label>
          </div>
          <BottomBar>
            <Button kind="ghost" onClick={() => setStep(1)}><T>Back</T></Button>
            <Button disabled={busy} onClick={build}><T>{busy ? "Starting…" : "Build video"}</T></Button>
          </BottomBar>
        </>
      )}
    </>
  )
}

function Steps({ step }: { step: 1 | 2 }) {
  return (
    <ol className="flex gap-2 text-sm font-semibold">
      {["Choose clips", "Name and build"].map((s, i) => (
        <li key={s} className={`flex-1 rounded-full px-3 py-2 text-center ${step === i + 1 ? "bg-brand text-white" : "bg-white text-muted"}`}>
          {i + 1}. <T>{s}</T>
        </li>
      ))}
    </ol>
  )
}

function ClipTile({ clip, on, toggle }: { clip: ClipInfo; on: boolean; toggle: () => void }) {
  const link = useLink()
  const [url, setUrl] = useState("")
  useEffect(() => {
    if (clip.thumb) link.fileUrl(clip.thumb).then(setUrl)
  }, [clip.thumb, link])
  return (
    <button onClick={toggle} className={`relative overflow-hidden rounded-2xl border-2 bg-white text-left ${on ? "border-brand" : "border-transparent"}`}>
      <div className="aspect-square bg-slate-200">
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-cover" />
        )}
      </div>
      <span className={`absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${on ? "bg-brand text-white" : "bg-white/90 text-muted"}`}>
        {on ? "✓" : ""}
      </span>
      <div className="p-2 text-xs">
        <div className="font-semibold text-ink"><T>{clip.orientation === "portrait" ? "Short" : "Long video"}</T> · {Math.round(clip.seconds ?? 0)} s</div>
        {clip.warnings.length > 0 && <div className="text-amber-700">⚠ {clip.warnings.length > 1 ? `${clip.warnings.length} problems` : "low quality"}</div>}
      </div>
    </button>
  )
}

function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-[76px] z-10 border-t border-line bg-cream/95 backdrop-blur lg:bottom-0">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">{children}</div>
    </div>
  )
}

function Choice({ label, value, onChange, options }: {
  label: string; value: number; onChange: (v: number) => void; options: [number, string][]
}) {
  return (
    <fieldset>
      <legend className="font-semibold">{label}</legend>
      <div className="mt-1 grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map(([v, text]) => (
          <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v}
            className={`min-h-11 rounded-xl border-2 font-semibold ${value === v ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>{text}</button>
        ))}
      </div>
    </fieldset>
  )
}
