"use client"
/* Usage (portal admins only): every studio shares one free Supabase project (1 GB of files, 500 MB of database), so
 * one studio's drafts can fill it for all. A portal laptop measures each studio's share once a day (tools/usage.py,
 * usage.json); this page shows it, warns well before it is full, and says what to do. */
import { RefreshCw } from "lucide-react"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { timeAgo } from "@/components/ui"
import { useApp } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import { newJob } from "@/lib/link"
import { planOf, TENANT1, type TenantsFile } from "@/lib/tenant"
import { level, mb, MB, type Usage } from "@/lib/usage"

const BAR = { ok: "bg-brand", warn: "bg-amber-500", urgent: "bg-red-600" }

export default function UsagePage() {
  const { base, portalAdmin, setTenant } = useApp()
  const toast = useToast()
  const { t } = useT()
  const router = useRouter()
  const [u, setU] = useState<Usage | null | undefined>(undefined)
  const [names, setNames] = useState<Record<string, string>>({})
  const [allowed, setAllowed] = useState<Record<string, number>>({}) // each studio's online space in its plan (MB)
  const load = useCallback(async () => {
    if (!base) return
    setU(await base.readJson<Usage>("usage.json"))
    const f = await base.readJson<TenantsFile>("tenants.json")
    setNames(Object.fromEntries((f?.tenants ?? []).map((x) => [x.id, x.name])))
    setAllowed(Object.fromEntries((f?.tenants ?? []).flatMap((x) => {
      const mbs = planOf(f, x.id)?.online_mb
      return mbs != null ? [[x.id, mbs]] : []
    })))
  }, [base])
  useEffect(() => {
    const first = setTimeout(load, 0)
    const stop = base ? base.watch("usage.json", load) : () => {}
    return () => { clearTimeout(first); stop() }
  }, [base, load])

  if (!base || !portalAdmin) return <p className="text-muted"><T>{"Only the portal's admins can see this page."}</T></p>
  const measure = async () => { await newJob(base, "_app", "usage"); toast(t("A portal laptop measures the space now"), "info") }
  const db = u ? (u.database_exact ?? u.total.database) : 0
  const studios = u ? Object.entries(u.studios).sort((a, b) => b[1].files - a[1].files) : []

  return (
    <>
      <SectionHeader section="usage" back={{ href: "/more", label: "More" }} />
      {u === undefined && <p className="text-muted"><T>{"Loading…"}</T></p>}
      {u === null && <p className="rounded-2xl border-2 border-dashed border-line p-4 text-muted"><T>{"Not measured yet: a portal laptop does it once a day, or now."}</T></p>}
      {u && (
        <section className="flex flex-col gap-4 rounded-2xl border-2 border-line bg-white p-4">
          <h2 className="text-lg font-bold"><T>{"The free Supabase space, all studios together"}</T></h2>
          <Meter label={t("Files (drafts, clip copies, pictures, voices)")} used={u.total.files} limit={u.limits.files} />
          <Meter label={t(u.database_exact ? "Database (records)" : "Database (records, about)")} used={db} limit={u.limits.database} />
          {u.total.on_laptops > 0 && <p className="text-sm text-muted">{t("Kept on laptops instead, not counted: {size}", { size: mb(u.total.on_laptops) })}</p>}
          <Advice part={u.total.files / u.limits.files} />
          <p className="text-xs text-muted">{t("Measured {when} by {laptop}.", { when: timeAgo(u.at), laptop: u.laptop })} <T>{"Downloads (5 GB a month on the free plan) are not counted here: see Supabase → Usage."}</T></p>
        </section>
      )}
      <button type="button" onClick={measure} className="flex min-h-11 items-center justify-center gap-2 rounded-2xl border-2 border-line bg-white font-semibold">
        <RefreshCw className="size-5" aria-hidden /> <T>{"Measure now"}</T></button>
      {u && studios.map(([id, s]) => (
        <section key={id} className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-4 text-sm">
          <h2 className="flex flex-wrap items-baseline justify-between gap-2">
            <b className="text-lg wrap-anywhere">{names[id] ?? (id === TENANT1 ? t("Merry Frames (the portal's own channels)") : id)}</b>
            <span className="text-muted">{t("{share} of the free files", { share: `${Math.round((s.files / u.limits.files) * 100)}%` })}
              {allowed[id] != null && (
                <b className={s.files > allowed[id] * MB ? " ml-1 text-red-700" : " ml-1"}>
                  {" · "}{t(s.files > allowed[id] * MB ? "over its plan's {n} MB" : "plan: {n} MB", { n: allowed[id] })}</b>
              )}</span>
          </h2>
          <div className="h-2.5 overflow-hidden rounded-full bg-line" role="img" aria-label={`${mb(s.files)} / ${mb(u.limits.files)}`}>
            <div className={`h-2.5 ${BAR[level(s.files / u.limits.files)]}`} style={{ width: `${Math.min(100, (s.files / u.limits.files) * 100)}%` }} />
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
            <dt className="font-semibold"><T>{"Files"}</T></dt><dd>{mb(s.files)}{s.on_laptops ? ` · ${t("on laptops")} ${mb(s.on_laptops)}` : ""}</dd>
            <dt className="font-semibold"><T>{"Records"}</T></dt><dd>{s.records} · {mb(s.database)}</dd>
            {Object.entries(s.kinds).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
              <span key={k} className="contents"><dt className="text-muted">{t(k)}</dt><dd>{mb(n)}</dd></span>
            ))}
          </dl>
          {s.biggest.length > 0 && (
            <details>
              <summary className="cursor-pointer font-semibold"><T>{"Biggest files"}</T></summary>
              <ul className="mt-1 flex flex-col gap-0.5">
                {s.biggest.map(([n, size]) => <li key={n} className="flex justify-between gap-2"><span className="min-w-0 wrap-anywhere text-muted">{n}</span><span className="shrink-0">{mb(size)}</span></li>)}
              </ul>
            </details>
          )}
          {(s.kinds["drafts"] ?? 0) + (s.kinds["clip copies"] ?? 0) > 100 * MB && (
            <p className="rounded-xl bg-amber-50 p-2 text-amber-900"><T>{"Most of this is drafts and clip copies. In this studio's Settings choose “On this studio's laptop” under Where big files are kept, then Move existing big files to the laptop."}</T></p>
          )}
          <button type="button" onClick={() => { setTenant(id); router.push("/settings") }}
            className="min-h-10 self-start rounded-xl border-2 border-line px-3 font-semibold"><T>{"Open this studio's settings"}</T></button>
        </section>
      ))}
    </>
  )
}

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const part = limit ? used / limit : 0
  const lv = level(part)
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">{label}</span>
        <span className={`text-sm font-semibold ${lv === "urgent" ? "text-red-700" : lv === "warn" ? "text-amber-700" : "text-muted"}`}>{mb(used)} / {mb(limit)} · {Math.round(part * 100)}%</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-line" role="img" aria-label={`${Math.round(part * 100)}%`}>
        <div className={`h-3 ${BAR[lv]}`} style={{ width: `${Math.min(100, part * 100)}%` }} />
      </div>
    </div>
  )
}

function Advice({ part }: { part: number }) {
  const lv = level(part)
  if (lv === "ok") return null
  return (
    <p className={`rounded-xl p-2 text-sm font-semibold ${lv === "urgent" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900"}`}>
      <T>{lv === "urgent"
        ? "Almost full: uploads through the app and new drafts will soon fail for every studio. Move the biggest studio's files to its laptop now (below)."
        : "Over 70% full. Look at the biggest studio below; moving its drafts to its laptop frees the most."}</T>
    </p>
  )
}
