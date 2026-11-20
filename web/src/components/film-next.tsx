"use client"
/* What to film next (on What works): Claude suggests a few videos to film from the channel's own numbers (its best
 * and weakest videos, what does well: Shorts or long, day, length, title words), the next days of the shooting plan
 * and the season. Two ways, like Translate: the family's subscription on a laptop with Claude Code (tools/worker.py
 * ideas), or copy-paste into claude.ai (free). The ideas are kept in ideas/<channel>.json; each can become a day of
 * the shooting plan. */
import { CalendarPlus, Clapperboard, Sparkles } from "lucide-react"
import { useState } from "react"
import { laptopOn, useLaptops } from "@/components/shell"
import { useToast } from "@/components/toast"
import { Button } from "@/components/ui"
import { useJson, useLink, useStudio } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import type { Insights, Library } from "@/lib/insights"
import { newJob, now, type Job } from "@/lib/link"

export interface Idea { title_ta: string; title_en: string; kind: "short" | "long"; shots: string[]; why: string }
interface IdeasFile { at: string; by: "claude"; mode: "automatic" | "copy"; ideas: Idea[]; added?: number[] }
interface PlanShot { n: number; ta: string; en?: string; short?: boolean }
interface PlanDay { day: number; date: string; title_ta: string; title_en?: string; shots: PlanShot[]; from?: string }
interface Plan { days: PlanDay[] }

const MONTH_SEASON = ["cool, dry", "cool, dry", "getting hot", "hot", "very hot", "south-west monsoon", "monsoon", "monsoon",
  "monsoon ending", "north-east monsoon (Tamil Nadu's main rains)", "north-east monsoon, heavy rain", "rain easing, cool"]

/** The request: the channel's numbers in a few lines, and the answer format (a JSON list). */
export function ideasRequest(name: string, lib: Library, ins: Insights | null, plan: Plan | null): string {
  const pick = (v: { title: string; views: number; short: boolean; seconds: number }) =>
    `- ${v.title} (${v.short ? "Short" : "video"}, ${Math.round(v.seconds)} s, ${v.views} views)`
  const vids = [...(lib.videos ?? [])].filter((v) => v.privacy !== "private")
  const best = ins?.best ?? [...vids].sort((a, b) => b.views - a.views).slice(0, 6)
  const worst = ins?.worst ?? []
  const top = (g: { label: string; times: number }[] | undefined) => (g ?? []).slice(0, 3).map((x) => `${x.label} ${x.times.toFixed(1)}×`).join(", ")
  const today = new Date().toISOString().slice(0, 10)
  const coming = (plan?.days ?? []).filter((d) => d.date >= today).slice(0, 5).map((d) => `- ${d.date}: ${d.title_ta}${d.title_en ? ` (${d.title_en})` : ""}`)
  const month = new Date().getMonth()
  return [
    `The channel "${name}" is a Tamil family's farm channel (chickens, chicks, animals, garden, daily farm life), filmed on a phone.`,
    `It has ${lib.subscribers ?? "?"} subscribers and ${vids.length} videos. It is ${new Date().toLocaleDateString("en-GB", { month: "long" })} in Tamil Nadu: ${MONTH_SEASON[month]}.`,
    best.length ? `Best videos (most views for the channel):\n${best.slice(0, 6).map(pick).join("\n")}` : "",
    worst.length ? `Weakest videos:\n${worst.slice(0, 4).map(pick).join("\n")}` : "",
    ins ? `What does better than usual (1.0× = the usual video): ${[top(ins.kinds), top(ins.lengths), top(ins.words)].filter(Boolean).join("; ")}.` : "",
    ins?.advice?.length ? `Learned so far: ${ins.advice.join(" ")}` : "",
    coming.length ? `Already in the shooting plan:\n${coming.join("\n")}` : "",
    "",
    "Suggest 5 videos to film in the next week or two that build on what works for this channel (not repeats of the plan).",
    "For each: a short catchy Tamil title, the same in English, whether it is a Short (upright, under a minute) or a long video,",
    "4 to 6 simple shots to film on a phone (in Tamil, one short sentence each), and why, in one English sentence that points to the numbers above.",
    "Answer with only a JSON list, nothing else:",
    '[{"title_ta": "…", "title_en": "…", "kind": "short", "shots": ["…", "…"], "why": "…"}]',
  ].filter((x) => x !== "").join("\n")
}

/** Claude's answer pasted from claude.ai: the JSON list in it (as tools/worker.py parse_ideas). */
export function parseIdeas(answer: string): Idea[] {
  const a = answer.indexOf("["), b = answer.lastIndexOf("]")
  if (a < 0 || b <= a) return []
  try {
    const raw = JSON.parse(answer.slice(a, b + 1))
    return (Array.isArray(raw) ? raw : []).filter((x) => x && (x.title_ta || x.title_en)).slice(0, 8).map((x) => ({
      title_ta: String(x.title_ta ?? "").trim(), title_en: String(x.title_en ?? "").trim(),
      kind: String(x.kind ?? "").toLowerCase().startsWith("short") ? "short" : "long",
      shots: (Array.isArray(x.shots) ? x.shots : []).map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 8),
      why: String(x.why ?? "").trim(),
    }))
  } catch {
    return []
  }
}

export function FilmNext({ channel, name, lib, ins }: { channel: string; name: string; lib: Library; ins: Insights | null }) {
  const { t, lang } = useT()
  const link = useLink()
  const toast = useToast()
  const laptops = useLaptops()
  const studio = useStudio()
  const [file, reload] = useJson<IdeasFile>(`ideas/${channel}.json`)
  const [plan] = useJson<Plan>("plan.json")
  const [asking, setAsking] = useState(false)
  const [copying, setCopying] = useState(false)
  const [copied, setCopied] = useState(false)
  const [answer, setAnswer] = useState("")
  const canAuto = (!studio || !!studio.plan?.claude) && laptops.some((l) => l.claude && laptopOn(l))
  const req = ideasRequest(name, lib, ins, plan)

  const ask = async () => {
    setAsking(true)
    const id = await newJob(link, "_app", "ideas", { channel, request: req })
    for (let n = 0; n < 120; n++) {
      await new Promise((r) => setTimeout(r, 3000))
      const j = await link.readJson<Job>(`episodes/_app/jobs/${id}.json`)
      if (j?.state === "done") { await reload(); setAsking(false); toast(j.message ?? t("Done")); return }
      if (j?.state === "failed" || j?.state === "resting") { setAsking(false); toast(j.message ?? t("It did not work"), "problem"); return }
    }
    setAsking(false)
    toast(t("The laptop did not answer: is it on?"), "problem")
  }
  const usePasted = async () => {
    const ideas = parseIdeas(answer)
    if (!ideas.length) { toast(t("No ideas found in that answer: paste all of Claude's reply"), "problem"); return }
    await link.writeJson(`ideas/${channel}.json`, { at: now(), by: "claude", mode: "copy", ideas } satisfies IdeasFile)
    await reload()
    setAnswer(""); setCopying(false); setCopied(false)
  }
  const addToPlan = async (idea: Idea, n: number) => {
    const cur = (await link.readJson<Plan & Record<string, unknown>>("plan.json")) ?? { days: [] }
    const days = cur.days ?? []
    const today = new Date().toISOString().slice(0, 10)
    const last = days.map((d) => d.date).filter((d) => d >= today).sort().pop() ?? today
    const next = new Date(new Date(`${last}T12:00:00Z`).getTime() + 86400e3).toISOString().slice(0, 10)
    const day: PlanDay = { day: Math.max(0, ...days.map((d) => d.day)) + 1, date: next, title_ta: idea.title_ta || idea.title_en,
      title_en: idea.title_en, shots: idea.shots.map((s, i) => ({ n: i + 1, ta: s, short: idea.kind === "short" })), from: "claude" }
    await link.writeJson("plan.json", { ...cur, days: [...days, day] })
    const f = (await link.readJson<IdeasFile>(`ideas/${channel}.json`)) ?? file
    if (f) await link.writeJson(`ideas/${channel}.json`, { ...f, added: [...(f.added ?? []), n] })
    await reload()
    toast(t("Added to the shooting plan for {d}", { d: new Date(`${next}T12:00:00Z`).toLocaleDateString(lang === "ta" ? "ta-IN" : "en-GB", { day: "numeric", month: "short" }) }))
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-violet-300 bg-white p-4">
      <h2 className="flex items-center gap-2 text-lg font-bold"><Sparkles className="size-5 text-violet-600" aria-hidden /> <T>{"What to film next"}</T></h2>
      <p className="text-sm text-muted"><T>{"Claude looks at this channel's own numbers (best and weakest videos, what does well), the shooting plan and the season, and suggests videos to film, with the shots."}</T></p>
      {file?.ideas?.length ? (
        <>
          <span className="self-start rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">
            {t("Ideas by Claude · {d}", { d: new Date(file.at).toLocaleDateString(lang === "ta" ? "ta-IN" : "en-GB", { day: "numeric", month: "short" }) })}</span>
          {file.ideas.map((idea, n) => (
            <article key={n} className="flex flex-col gap-1.5 rounded-xl border border-line p-3">
              <b className="text-base" lang="ta">{idea.title_ta}</b>
              {idea.title_en && <span className="text-sm text-muted">{idea.title_en}</span>}
              <span className="flex items-center gap-1 text-xs font-semibold text-sky-800"><Clapperboard className="size-3.5" aria-hidden /> {t(idea.kind === "short" ? "Short (upright)" : "Long video")}</span>
              {idea.shots.length > 0 && <ol className="list-decimal pl-5 text-sm" lang="ta">{idea.shots.map((s, i) => <li key={i}>{s}</li>)}</ol>}
              {idea.why && <p className="text-xs text-muted">{idea.why}</p>}
              {file.added?.includes(n) ? (
                <span className="text-sm font-semibold text-green-800"><T>{"In the shooting plan ✓"}</T></span>
              ) : (
                <button type="button" onClick={() => addToPlan(idea, n)} className="flex items-center gap-1 self-start rounded-lg border-2 border-line px-2.5 py-1.5 text-sm font-semibold">
                  <CalendarPlus className="size-4" aria-hidden /> <T>{"Add to the shooting plan"}</T></button>
              )}
            </article>
          ))}
        </>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button kind="secondary" disabled={!canAuto || asking} onClick={ask}>{asking ? t("Claude is thinking…") : t(file?.ideas?.length ? "New ideas from Claude (your subscription)" : "Ask Claude now (your subscription)")}</Button>
        <Button kind="ghost" onClick={async () => { setCopying(true); await navigator.clipboard.writeText(req).catch(() => {}); setCopied(true) }}>{copied ? t("Copied ✓: paste it in claude.ai") : t("Copy for claude.ai (free)")}</Button>
      </div>
      {!canAuto && <p className="text-xs text-muted">{t("No laptop with Claude Code is on, so: copy, open claude.ai, paste, send, then paste Claude's answer below.")} <a href="https://claude.ai/new" target="_blank" rel="noreferrer" className="font-semibold text-brand">claude.ai</a></p>}
      {copying && (
        <div className="flex flex-col gap-2">
          <details className="text-xs"><summary className="cursor-pointer font-semibold text-brand"><T>{"See what is sent"}</T></summary><pre className="mt-1 whitespace-pre-wrap rounded-lg bg-cream p-2">{req}</pre></details>
          <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={5} placeholder={t("Paste Claude's answer here")}
            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm" />
          <Button disabled={!answer.trim()} onClick={usePasted}><T>{"Use these ideas"}</T></Button>
        </div>
      )}
    </section>
  )
}
