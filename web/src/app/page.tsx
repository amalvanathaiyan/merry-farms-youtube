"use client"
/* Today: a hello for the time of day, what needs you (videos to check, Claude answers to paste, problems), clips not
 * used yet, whether a laptop is on, and today's shots. One big button to start a new video. */
import { CalendarDays, ChevronRight, CircleAlert, Clapperboard, FolderOpen, Laptop, PlusCircle, Send } from "lucide-react"
import { LaptopOff } from "@/components/laptop-off"
import { dayLabel } from "@/components/ui"
import { useClipBin } from "@/lib/clipbin"
import { useChannels } from "@/lib/channels"
import Link from "next/link"
import { useState } from "react"
import { laptopOn, useLaptops } from "@/components/shell"
import { UsageAlert } from "@/components/usage-alert"
import { useVideos, VideoCard } from "@/components/videos"
import { useJson, useLink, useWatch } from "@/lib/app-context"
import { clipUses } from "@/lib/library"
import { useT } from "@/lib/i18n"
import { allJobs } from "@/lib/link"
import type { ClipsFile } from "@/lib/types"

interface PlanDay { day: number; date: string; title_ta: string; shots?: { n: number }[] }

export default function TodayPage() {
  const { t, lang } = useT()
  const link = useLink()
  const [rows, loading] = useVideos()
  const [clips] = useJson<ClipsFile>("clips.json")
  const [plan] = useJson<{ days: PlanDay[] }>("plan.json")
  const laptops = useLaptops()
  const [answers, setAnswers] = useState<string[]>([])
  useWatch("episodes/", async () => setAnswers((await allJobs(link)).filter((j) => j.state === "waiting_for_answer").map((j) => j.episode)))

  const now = new Date()
  const hour = now.getHours()
  const hello = t(hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening")
  const needs = rows.filter((r) => r.status.stage === "check" || r.status.stage === "problem")
  const busy = rows.filter((r) => r.status.stage === "building" || r.status.stage === "waiting")
  const [clipBin] = useClipBin()
  const [channels] = useChannels()
  const unused = clipUses(clips?.days ?? {}, rows).filter((u) => u.state === "waiting" && !clipBin[u.clip.src])
  const waitingClips = unused.length
  // the newest day with clips not used yet: one tap makes a video of them (New video, clips already chosen)
  const newDay = unused.map((u) => u.day).sort().at(-1)
  const newClips = unused.filter((u) => u.day === newDay).map((u) => u.clip.src)
  // ready videos with a channel still to approve or without a time (nothing would go out by itself)
  const toTime = rows.filter((r) => r.status.stage === "ready" && channels.some((c) => (!r.info.channels?.length || r.info.channels.includes(c.id))
    && !Object.values(r.info.uploads?.[c.id] ?? {}).some((u) => u?.id) && !(r.info.approved?.[c.id] && r.info.schedule?.[c.id])))
  const on = laptops.some(laptopOn)
  const todayPlan = plan?.days.find((d) => d.date === now.toISOString().slice(0, 10))

  return (
    <>
      <section className="rounded-3xl border border-line bg-white p-4">
        <h1 className="text-2xl leading-tight font-bold">{hello}</h1>
        <p className="text-sm text-muted">{now.toLocaleDateString(lang === "ta" ? "ta-IN" : undefined, { weekday: "long", day: "numeric", month: "long" })}</p>
        <Link href="/new" className="mt-3 flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-lg font-bold text-white hover:bg-brand-dark">
          <PlusCircle className="size-6" aria-hidden /> {t("New video from Drive")}
        </Link>
        {newClips.length > 0 && newDay && (
          <Link href={`/new?clips=${encodeURIComponent(newClips.join("|"))}&step=2`}
            className="mt-2 flex min-h-12 items-center gap-2 rounded-2xl border-2 border-brand bg-white px-4 font-semibold text-brand">
            <Clapperboard className="size-5 shrink-0" aria-hidden />
            <span className="flex-1">{t("Make a video from the {n} new clip(s) of {day}", { n: newClips.length, day: dayLabel(newDay) })}</span>
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        )}
      </section>

      <UsageAlert />
      {busy.length > 0 && <LaptopOff what={busy.map((r) => r.info.name).join(", ")} />}

      {(needs.length > 0 || answers.length > 0 || toTime.length > 0) && (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-bold tracking-wide text-muted uppercase">{t("Needs you")}</h2>
          {answers.map((ep) => (
            <Link key={ep} href={`/episodes/${ep}`} className="flex items-center gap-3 rounded-2xl bg-violet-50 p-3 font-semibold text-violet-900">
              <CircleAlert className="size-6 shrink-0" aria-hidden />
              <span className="flex-1">{t("Paste Claude's answer for {name}", { name: rows.find((r) => r.info.id === ep)?.info.name ?? ep })}</span>
              <ChevronRight className="size-5" aria-hidden />
            </Link>
          ))}
          {needs.map((r) => <VideoCard key={r.info.id} row={r} />)}
          {toTime.map((r) => (
            <Link key={r.info.id} href="/uploads" className="flex items-center gap-3 rounded-2xl bg-green-50 p-3 font-semibold text-green-900">
              <Send className="size-6 shrink-0" aria-hidden />
              <span className="flex-1">{t("{name} is ready: approve it and choose when it goes out", { name: r.info.name })}</span>
              <ChevronRight className="size-5" aria-hidden />
            </Link>
          ))}
        </section>
      )}

      {busy.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-bold tracking-wide text-muted uppercase">{t("Being made")}</h2>
          {busy.map((r) => <VideoCard key={r.info.id} row={r} />)}
        </section>
      )}

      {!loading && !needs.length && !answers.length && !busy.length && !toTime.length && (
        <p className="rounded-2xl border border-dashed border-line p-4 text-center text-muted">{t("Nothing needs you right now.")}</p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Tile href="/drive" icon={<FolderOpen className="size-6" aria-hidden />} title={t("{n} clips not used yet", { n: waitingClips })}
          note={t("In Google Drive, waiting for a video")} />
        <Tile href="/laptops" icon={<Laptop className="size-6" aria-hidden />} title={t(on ? "Laptop on" : "Laptop off")}
          note={t(on ? "Videos are made straight away" : "New videos wait until a laptop is on")} warn={!on && busy.length > 0} />
        <Tile href="/plan" icon={<CalendarDays className="size-6" aria-hidden />}
          title={todayPlan ? (todayPlan.shots?.length ? t("Day {d}: {n} shots", { d: todayPlan.day, n: todayPlan.shots.length }) : t("Day {d}", { d: todayPlan.day })) : t("Shooting plan")}
          note={todayPlan ? todayPlan.title_ta : t("What to film each day")} />
      </div>
    </>
  )
}

function Tile({ href, icon, title, note, warn }: { href: string; icon: React.ReactNode; title: string; note: string; warn?: boolean }) {
  return (
    <Link href={href} className={`flex min-w-0 items-center gap-3 rounded-2xl border-2 bg-white p-3 hover:bg-brand-soft ${warn ? "border-amber-400" : "border-line"}`}>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold wrap-anywhere">{title}</span>
        <span className="block text-sm text-muted wrap-anywhere">{note}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
    </Link>
  )
}
