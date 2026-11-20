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
import { useChannels } from "@/lib/channels"
import type { Studio } from "@/lib/tenant"
import { createEpisode } from "@/lib/episodes"
import { newJob } from "@/lib/link"
import type { ClipInfo, ClipsFile } from "@/lib/types"
import { useClipBin } from "@/lib/clipbin"

export default function NewVideoPage() {
  return <Suspense><NewVideo /></Suspense>
}

function NewVideo() {
  const [studio] = useJson<Studio>("studio.json")
  const [made, setMade] = useState(0)
  const linkForCount = useLink()
  useEffect(() => { // videos made this month, for a studio with a monthly limit
    if (!studio?.plan?.videos_month) return
    const month = new Date().toISOString().slice(0, 7)
    linkForCount.list("episodes/").then(async (names) => {
      const infos = await Promise.all(names.filter((n) => n.endsWith("/episode.json")).map((n) => linkForCount.readJson<{ created?: string }>(n)))
      setMade(infos.filter((i) => i?.created?.startsWith(month)).length)
    })
  }, [studio, linkForCount])
  const overLimit = studio?.plan?.videos_month && made >= studio.plan.videos_month ? studio.plan.videos_month : 0
  const inReview = studio?.status === "review"
  const { t } = useT()
  const q = useSearchParams()
  const toast = useToast()
  const link = useLink()
  const router = useRouter()
  const [clips] = useJson<ClipsFile>("clips.json")
  const [clipBin] = useClipBin() // deleted clips are not offered
  const [picked, setPicked] = useState<string[]>(() => q.get("clips")?.split("|").filter(Boolean) ?? [])
  const [step, setStep] = useState<1 | 2>(1)
  const [name, setName] = useState("")
  const [context, setContext] = useState("")
  const [allChannels] = useChannels()
  const [skip, setSkip] = useState<string[]>([]) // channels left out of this video
  const [shortLen, setShortLen] = useState(40)
  const [longLen, setLongLen] = useState(240)
  const chosen = Object.values(clips?.days ?? {}).flat().filter((c) => picked.includes(c.src))
  const hasShort = chosen.some((c) => c.orientation === "portrait")
  const hasLong = chosen.some((c) => c.orientation !== "portrait")
  const [busy, setBusy] = useState(false)
  const days = Object.entries(clips?.days ?? {}).map(([d, items]) => [d, items.filter((c) => !clipBin[c.src])] as [string, ClipInfo[]]).filter(([, items]) => items.length)
  const toggle = (src: string) => setPicked((p) => (p.includes(src) ? p.filter((x) => x !== src) : [...p, src]))

  const build = async () => {
    setBusy(true)
    const day = picked[0].split(":")[1].split("/")[0]
    const id = await createEpisode(link, name.trim() || `Video ${dayLabel(day)}`, day, picked, context.trim(),
      { short: shortLen, long: longLen }, skip.length ? allChannels.map((c) => c.id).filter((c) => !skip.includes(c)) : undefined)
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
                {items.map((c) => <ClipTile key={c.src} clip={c} order={picked.indexOf(c.src) + 1} toggle={() => toggle(c.src)} />)}
              </div>
            </section>
          ))}
          {!days.length && (
            <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">
              No clips yet. Add them on the Clips page, or upload them to Merry-Farms-Clips in Google Drive.
            </p>
          )}
          <BottomBar>
            <span className="font-semibold">{picked.length ? t("{n} chosen", { n: picked.length }) : t("Choose clips")}</span>
            {inReview ? <span className="text-sm font-semibold text-amber-800">{t("Videos are made once your studio is approved")}</span> : null}
            {overLimit ? <span className="text-sm font-semibold text-amber-800">{t("This month's {n} videos are made (your plan)", { n: overLimit })}</span> : null}
            <Button disabled={!picked.length || !!overLimit || inReview} onClick={() => setStep(2)}><T>Next</T></Button>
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
            {allChannels.length > 1 && (
              <fieldset>
                <legend className="font-semibold"><T>For which channels</T></legend>
                <div className="mt-1 flex flex-wrap gap-2">
                  {allChannels.map((c) => {
                    const on = !skip.includes(c.id)
                    return (
                      <button key={c.id} type="button" aria-pressed={on} onClick={() => setSkip(on ? [...skip, c.id] : skip.filter((x) => x !== c.id))}
                        disabled={on && allChannels.length - skip.length <= 1}
                        className={`min-h-11 rounded-xl border-2 px-3 font-semibold ${on ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
                        {on ? "✓ " : ""}{c.name}</button>
                    )
                  })}
                </div>
              </fieldset>
            )}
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

function ClipTile({ clip, order, toggle }: { clip: ClipInfo; order: number; toggle: () => void }) {
  const on = order > 0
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
        {on ? order : ""}
      </span>
      <div className="p-2 text-xs">
        <div className="font-semibold text-ink">{clip.kind === "photo" ? <>📷 <T>{"Photo"}</T></> : <><T>{clip.orientation === "portrait" ? "Short" : "Long video"}</T> · {Math.round(clip.seconds ?? 0)} s</>}</div>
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
