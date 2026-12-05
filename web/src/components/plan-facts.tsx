"use client"
/* Everything a plan includes, in plain words (docs/tenant-plans.md): on the Tenants page, a studio's Account page
 * and the sign-up page. */
import { T, useT } from "@/lib/i18n"
import type { Plan } from "@/lib/tenant"

const ART: Record<string, string> = { logo: "logo", animations: "opening and ending", frames: "frames" }

export function PlanFacts({ plan, compact }: { plan: Plan; compact?: boolean }) {
  const { t } = useT()
  const lim = (n: number | undefined, unit: string) => (n == null ? t("no limit") : `${n} ${t(unit)}`)
  const rows: [string, string][] = [
    ["Price", plan.price || t("not set yet")],
    ["Channels", lim(plan.channels, "channels")],
    ["Videos a month", lim(plan.videos_month, "videos")],
    ["Online space", plan.online_mb != null ? `${plan.online_mb} MB` : plan.storage_gb != null ? `${plan.storage_gb} GB` : t("no limit")],
    ["Made on", t("your studio's own laptop (any Windows laptop you sign in to)")],
    ["Claude", t(plan.claude ? "writes and checks by itself" : "copy mode (you paste Claude's answer)")],
    ["Art from Merry Frames", plan.art?.length ? plan.art.map((a) => t(ART[a] ?? a)).join(", ") : t("not included (can be asked for)")],
    ["YouTube uploads", t(plan.youtube_uploads ? "by the laptop, with Merry Frames' Google Cloud" : "by hand, or with your own Google Cloud")],
    ["Support", plan.support ? t(plan.support) : t("Help pages in the app")],
  ]
  return (
    <dl className={`grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 ${compact ? "text-xs" : "text-sm"}`}>
      {plan.summary && <dd className="col-span-2 mb-1 font-semibold">{t(plan.summary)}</dd>}
      {rows.map(([k, v]) => (
        <div key={k} className="contents"><dt className="text-muted"><T>{k}</T></dt><dd className="wrap-anywhere">{v}</dd></div>
      ))}
    </dl>
  )
}
