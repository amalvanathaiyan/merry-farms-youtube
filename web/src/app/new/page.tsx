"use client"
/* New video: 1. choose clips (from Drive, with their pictures) → 2. name it, choose who writes the voice-over →
 * Build. With "Claude writes it" (the default when Claude is on) the laptop builds the clips first, Claude looks at
 * them and writes the lines, titles and a review, and the video is built again with them by itself. */
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useEffect, useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { Button } from "@/components/ui"
import { dayLabel } from "@/components/ui"
import { useJson, useLink } from "@/lib/app-context"
import { laptopOn, useLaptops } from "@/components/shell"
import { T, useT } from "@/lib/i18n"
import { useChannels } from "@/lib/channels"
import type { Studio } from "@/lib/tenant"
import { createEpisode } from "@/lib/episodes"
import { newJob } from "@/lib/link"
import type { ClipInfo, ClipsFile, EpisodeInfo, Settings } from "@/lib/types"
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
  const [step, setStep] = useState<1 | 2>(q.get("step") === "2" && q.get("clips") ? 2 : 1) // from Home: clips already chosen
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
  const [settings] = useJson<Settings>("settings.json")
  const [plan] = useJson<{ days: { day: number; date: string; title_ta?: string; lines?: string[] }[] }>("plan.json")
  const laptops = useLaptops()
  const claudeOff = !!settings?.claude?.ai_off
  const auto = !!settings?.claude?.automatic && (!studio || !!studio.plan?.claude) && laptops.some((l) => l.claude && laptopOn(l))
  const planDays = (plan?.days ?? []).filter((d) => d.lines?.some((l) => l.trim()))
  const [lines, setLines] = useState<NonNullable<EpisodeInfo["lines"]> | "">("")
  const [planDay, setPlanDay] = useState(0)
  const writer = lines || (claudeOff ? "you" : "claude")
  const days = Object.entries(clips?.days ?? {}).map(([d, items]) => [d, items.filter((c) => !clipBin[c.src])] as [string, ClipInfo[]]).filter(([, items]) => items.length)
  const toggle = (src: string) => setPicked((p) => (p.includes(src) ? p.filter((x) => x !== src) : [...p, src]))

  const build = async () => {
    setBusy(true)
    const day = picked[0].split(":")[1].split("/")[0]
    const pd = planDay || planDays[0]?.day || 0
    const id = await createEpisode(link, name.trim() || `Video ${dayLabel(day)}`, day, picked, context.trim(),
      { short: shortLen, long: longLen }, skip.length ? allChannels.map((c) => c.id).filter((c) => !skip.includes(c)) : undefined,
      { ...(writer === "plan" && pd ? { lines: "plan", plan_day: pd } : { lines: writer === "plan" ? "you" : writer }), ...(name.trim() ? {} : { auto_name: true }) })
    await newJob(link, id, "build") // no edit yet: the laptop makes a plain one (each clip once, its best part)
    if (writer === "claude") await newJob(link, id, "suggest", { mode: auto ? "automatic" : "manual" }) // then Claude looks at it
    toast(t(writer === "claude" ? "Sent to the laptop: it builds the clips, then Claude writes the voice-over" : "Sent to the laptop: building your video"), "info")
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
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t(writer === "claude" ? "Optional: Claude names it" : "e.g. Feeders are ready")} autoFocus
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
            <fieldset>
              <legend className="font-semibold"><T>{"Voice-over lines"}</T></legend>
              <div className="mt-1 grid gap-2">
                {!claudeOff && (
                  <Writer on={writer === "claude"} pick={() => setLines("claude")} title={t("Claude writes them (recommended)")}
                    note={auto ? t("Claude looks at the clips and writes the Tamil lines with English, the titles, the description and a short review. Used by itself; the video is built again. You check it.")
                      : t("Claude looks at the clips and writes the lines, titles and a review. No laptop asks Claude by itself now: you copy one request into claude.ai (free) and paste the answer back on the video's page.")} />
                )}
                <Writer on={writer === "you"} pick={() => setLines("you")} title={t("I'll write them")}
                  note={t("The video is made with the clips' own sound; add lines in the editor.")} />
                {planDays.length > 0 && (
                  <Writer on={writer === "plan"} pick={() => setLines("plan")} title={t("From the shooting plan")}
                    note={t("Only if these clips were filmed for that plan day: its lines, title and day number are used.")}>
                    {writer === "plan" && (
                      <select value={planDay || planDays[0]?.day} onChange={(e) => setPlanDay(Number(e.target.value))}
                        className="mt-2 w-full rounded-xl border border-line bg-white px-3 py-2">
                        {planDays.map((d) => <option key={d.day} value={d.day}>{t("Day {d}", { d: d.day })} · {d.title_ta ?? d.date}</option>)}
                      </select>
                    )}
                  </Writer>
                )}
              </div>
            </fieldset>
            <label className="block">
              <span className="font-semibold">{writer === "claude" ? t("Tell Claude about this video") : t("What happened")}{" "}
                <span className="font-normal text-muted">{writer === "claude" ? t("(recommended)") : t("(optional)")}</span></span>
              <textarea value={context} onChange={(e) => setContext(e.target.value)} rows={3}
                placeholder={writer === "claude" ? t("e.g. Our mahogany trees, planted 4 years ago, about 200 of them, with coconut saplings between the rows.")
                  : t("e.g. Day 10. 250 Sonali chicks. Feeders and drinkers set up under the lamps.")}
                className={`mt-1 w-full rounded-xl border px-3 py-2 ${writer === "claude" && !context.trim() ? "border-amber-400" : "border-line"}`} />
              <span className={`text-xs ${writer === "claude" && !context.trim() ? "text-amber-800" : "text-muted"}`}>
                {writer === "claude" ? t("Claude only sees pictures: what it is (mahogany, Sonali chicks), numbers, names and what you did come from you. You can also tell it later in the chat.")
                  : t("Helps Claude get the facts right (numbers, names, what was done).")}</span>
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

function Writer({ on, pick, title, note, children }: { on: boolean; pick: () => void; title: string; note: string; children?: React.ReactNode }) {
  return (
    <div role="radio" aria-checked={on} tabIndex={0} onClick={pick} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") pick() }}
      className={`cursor-pointer rounded-xl border-2 p-3 ${on ? "border-brand bg-brand-soft/40" : "border-line bg-white"}`}>
      <span className="flex items-center gap-2 font-semibold">
        <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-brand" : "border-line"}`}>
          {on && <span className="size-2.5 rounded-full bg-brand" />}
        </span>{title}
      </span>
      <span className="mt-1 block text-sm text-muted">{note}</span>
      {children && <div onClick={(e) => e.stopPropagation()}>{children}</div>}
    </div>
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
