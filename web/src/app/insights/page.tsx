"use client"
/* What works: learned from each channel's own views (lib/insights.ts) — Shorts or long videos, the best day and time
 * to upload, length, words and hashtags in titles, the best and weakest videos, and how recent videos take off
 * (daily history kept by the laptop). The best slot can become the channel's suggested upload time. */
import { Lightbulb, RefreshCw } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { FilmNext } from "@/components/film-next"
import { SectionHeader } from "@/components/section-header"
import { useLaptops } from "@/components/shell"
import { useToast } from "@/components/toast"
import { useJson, useLink } from "@/lib/app-context"
import { useChannels } from "@/lib/channels"
import { T, useT } from "@/lib/i18n"
import { growth, learn, recentVideos, type Group, type History, type Library } from "@/lib/insights"
import { newJob } from "@/lib/link"
import type { Settings } from "@/lib/types"

const num = (n: number) => (n >= 1e4 ? `${Math.round(n / 1e3)}K` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(Math.round(n)))

export default function InsightsPage() {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const [channels] = useChannels()
  const laptops = useLaptops()
  const connected = new Set(laptops.flatMap((l) => l.youtube ?? []))
  const [picked, setPicked] = useState("")
  const ch = picked || channels.find((c) => connected.has(c.id))?.id || channels[0]?.id || ""
  const [lib] = useJson<Library>(ch ? `youtube/${ch}.json` : null)
  const [history] = useJson<History>(ch ? `youtube/${ch}-history.json` : null)
  const [settings] = useJson<Settings>("settings.json")
  const i = learn(lib)
  const recent = recentVideos(lib)

  return (
    <>
      <SectionHeader section="insights" back={{ href: "/youtube", label: "On YouTube" }} hint={null} />
      <div className="flex flex-wrap gap-2">
        {channels.map((c) => (
          <button key={c.id} type="button" onClick={() => setPicked(c.id)} aria-pressed={ch === c.id}
            className={`min-h-11 rounded-full border-2 px-4 font-semibold ${ch === c.id ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>{c.name}</button>
        ))}
      </div>

      {!lib ? (
        <p className="rounded-2xl border border-dashed border-line p-4 text-center text-muted">
          <T>{"Nothing read from YouTube yet for this channel."}</T>{" "}
          <button type="button" onClick={async () => { await newJob(link, "_app", "yt_library", { channel: ch }); toast(t("A laptop is reading the channel from YouTube"), "info") }} className="font-semibold text-brand underline"><T>{"Read it now"}</T></button>
        </p>
      ) : !i ? (
        <p className="rounded-2xl bg-white p-4 text-muted"><T>{"Learning starts once 3 public videos are at least a week old: views need a week to settle."}</T></p>
      ) : (
        <>
          <section className="flex flex-col gap-2 rounded-2xl border-2 border-brand bg-white p-4">
            <h2 className="flex items-center gap-2 text-lg font-bold"><Lightbulb className="size-5 text-amber-500" aria-hidden /> <T>{"What to do"}</T></h2>
            <ul className="flex list-disc flex-col gap-1 pl-5">{i.advice.map((a) => <li key={a}>{a}</li>)}</ul>
            {i.slot && (
              <div className="mt-1 flex flex-wrap items-center gap-2 rounded-xl bg-brand-soft p-2 text-sm">
                <span>{t("Best upload slot")}: <b>{i.slot.label}</b></span>
                <button type="button" onClick={async () => {
                  const cur = (await link.readJson<Settings>("settings.json")) ?? {}
                  await link.writeJson("settings.json", { ...cur, uploads: { ...cur.uploads, best: { ...cur.uploads?.best, [ch]: { day: i.slot!.day, hour: i.slot!.hour } } } })
                  toast(t("The Upload list now suggests this slot for this channel"))
                }} className="ml-auto rounded-lg bg-brand px-3 py-1.5 font-semibold text-white">
                  {settings?.uploads?.best?.[ch] ? t("Suggest it again in the Upload list") : t("Suggest it in the Upload list")}</button>
              </div>
            )}
            <p className="text-xs text-muted">{t("From {n} videos at least a week old; the usual video gets {v} views. 2.0× = twice the usual.", { n: i.compared, v: num(i.typical) })} {t("Likes")}: {i.likeRate.toFixed(1)} {t("per 100 views")}.</p>
          </section>

          <Bars title="Shorts or long videos" groups={i.kinds} />
          <Bars title="Day uploaded" groups={i.days} />
          <Bars title="Time uploaded" groups={i.hours} />
          <Bars title="Length" groups={i.lengths} />
          <Bars title="Words and hashtags in titles" groups={i.words} note="Used in 3 or more titles." />

          <section className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-4 text-sm">
            <h2 className="text-lg font-bold"><T>{"Best videos"}</T></h2>
            {i.best.map((v) => <Row key={v.id} v={v} typical={i.typical} />)}
            <h2 className="mt-2 text-lg font-bold"><T>{"Weakest"}</T></h2>
            {i.worst.map((v) => <Row key={v.id} v={v} typical={i.typical} />)}
          </section>
        </>
      )}

      {lib && <FilmNext channel={ch} name={channels.find((c) => c.id === ch)?.name ?? ""} lib={lib} ins={i} />}

      {recent.length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-4 text-sm">
          <h2 className="text-lg font-bold"><T>{"New videos taking off"}</T></h2>
          {recent.map((v) => {
            const g = growth(history, v.id)
            return (
              <div key={v.id} className="flex flex-col gap-1">
                <a href={v.url} target="_blank" rel="noreferrer" className="font-semibold wrap-anywhere text-brand">{v.title}</a>
                <span className="text-muted">{g.length > 1 ? g.map((x) => `${x.day.slice(5)}: ${num(x.views)}`).join(" → ") : `${num(v.views)} ${t("views so far (the laptop keeps a daily count from now on)")}`}</span>
              </div>
            )
          })}
        </section>
      )}
      <p className="px-1 text-xs text-muted">{lib?.fetched ? `${t("Read from YouTube")} ${new Date(lib.fetched).toLocaleString()} · ${t("a laptop reads it again every day")}` : ""}
        {" "}<Link href="/youtube" className="font-semibold text-brand"><RefreshCw className="inline size-3" aria-hidden /> <T>{"All videos"}</T></Link></p>
    </>
  )
}

function Bars({ title, groups, note }: { title: string; groups: Group[]; note?: string }) {
  const { t } = useT()
  if (!groups.length) return null
  const top = Math.max(...groups.map((g) => g.times), 1)
  return (
    <section className="flex flex-col gap-1.5 rounded-2xl border-2 border-line bg-white p-4 text-sm">
      <h2 className="text-base font-bold">{t(title)}</h2>
      {groups.map((g) => (
        <div key={g.label} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-2">
          <span className="truncate" title={g.label}>{t(g.label)}</span>
          <span className="h-3 rounded-full bg-slate-100">
            <span className={`block h-3 rounded-full ${g.times >= 1 ? "bg-brand" : "bg-slate-400"}`} style={{ width: `${Math.max(3, (g.times / top) * 100)}%` }} />
          </span>
          <span className="w-20 text-right tabular-nums">{g.times < 0.1 ? "<0.1" : g.times.toFixed(1)}× <span className="text-xs text-muted">({g.n})</span></span>
        </div>
      ))}
      {note && <p className="text-xs text-muted">{t(note)}</p>}
    </section>
  )
}

function Row({ v, typical }: { v: { id: string; url: string; title: string; views: number; short: boolean }; typical: number }) {
  return (
    <a href={v.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-2">
      <span className="min-w-0 truncate">{v.short ? "▶ " : ""}{v.title}</span>
      <span className="shrink-0 tabular-nums text-muted">{num(v.views)} · {(v.views / typical).toFixed(1)}×</span>
    </a>
  )
}
