"use client"
import { useState } from "react"
import { T } from "@/lib/i18n"
import { SectionHeader } from "@/components/section-header"
import { Card } from "@/components/ui"
import { useJson, useLink } from "@/lib/app-context"

/** plan.json: the shooting plan, day by day (written from the 30-day plan; shots are ticked as they are filmed). */
interface PlanShot { n: number; ta: string; en?: string; short?: boolean }
interface PlanDay { day: number; date: string; title_ta: string; title_en?: string; shots?: PlanShot[]; tips?: string[]; lines?: string[]; folder?: string }
interface Plan { batch?: string; days: PlanDay[]; every_day?: string[] }

export default function PlanPage() {
  const link = useLink()
  const [plan] = useJson<Plan>("plan.json")
  const [ticks, reloadTicks] = useJson<Record<string, boolean>>("plan-ticks.json")
  const today = new Date().toISOString().slice(0, 10)
  const [open, setOpen] = useState<string | null>(null)
  if (!plan) {
    return (
      <>
        <SectionHeader section="plan" back={{ href: "/more", label: "More" }} />
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted"><T>{"The plan has not been added to the app yet."}</T></p>
      </>
    )
  }
  const days = [...plan.days].sort((a, b) => a.date.localeCompare(b.date))
  const shown = open ?? (days.find((d) => d.date >= today)?.date ?? days[days.length - 1]?.date)

  return (
    <>
      <SectionHeader section="plan" back={{ href: "/more", label: "More" }} hint={plan.batch ?? undefined} />
      {plan.every_day?.length ? (
        <details className="rounded-2xl border-2 border-line bg-white p-3">
          <summary className="cursor-pointer font-bold" lang="ta">தினமும் · Every day</summary>
          <ul className="mt-2 space-y-1 text-sm" lang="ta">{plan.every_day.map((x) => <li key={x}>• {x}</li>)}</ul>
        </details>
      ) : null}
      {days.map((d) => {
        const isOpen = d.date === shown
        const done = (d.shots ?? []).filter((s) => ticks?.[`${d.day}-${s.n}`]).length
        return (
          <Card key={d.date} title={
            <button onClick={() => setOpen(d.date)} className="text-left">
              <span className="text-brand">நாள் {d.day}</span> · {new Date(d.date + "T12:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}
              {d.date === today && <span className="ml-2 rounded-full bg-leaf px-2 py-0.5 text-xs text-white">today</span>}
              <div className="text-base font-semibold" lang="ta">{d.title_ta}</div>
            </button>
          } right={<span className="text-sm text-muted">{done}/{(d.shots ?? []).length}</span>}>
            {isOpen && (
              <ul className="space-y-2">
                {(d.shots ?? []).map((s) => {
                  const key = `${d.day}-${s.n}`
                  return (
                    <li key={key}>
                      <label className="flex items-start gap-3">
                        <input type="checkbox" checked={!!ticks?.[key]} className="mt-1 h-5 w-5"
                          onChange={async (e) => { await link.writeJson("plan-ticks.json", { ...ticks, [key]: e.target.checked }); reloadTicks() }} />
                        <span lang="ta">{s.n}. {s.ta}{s.short && <span className="ml-1 text-xs font-semibold text-brand"><T>{"Short"}</T></span>}</span>
                      </label>
                    </li>
                  )
                })}
                {d.tips?.map((t) => <li key={t} className="text-sm text-muted" lang="ta">• {t}</li>)}
                {d.lines?.length ? (
                  <li>
                    <details className="rounded-xl bg-cream p-2.5 text-sm">
                      <summary className="cursor-pointer font-semibold" lang="ta">குரல் பதிவு ({d.lines.length} வரிகள்) · voice-over</summary>
                      <ul className="mt-1 space-y-1" lang="ta">{d.lines.map((l) => <li key={l}>– {l}</li>)}</ul>
                      <p className="mt-1 text-xs text-muted">Videos made from this day&apos;s clips start with these lines; [brackets] are for the owner to fill.</p>
                    </details>
                  </li>
                ) : null}
                {d.folder && <li className="text-xs text-muted">Drive folder: {d.folder} (or the date, {d.date.replaceAll("-", "")})</li>}
              </ul>
            )}
          </Card>
        )
      })}
    </>
  )
}
