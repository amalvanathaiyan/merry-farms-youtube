"use client"
/* On Today, for the portal's admins only: a warning when the shared free Supabase space is 70% full or more. */
import { ChevronRight, Gauge } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"
import { useApp } from "@/lib/app-context"
import { useT } from "@/lib/i18n"
import { level, type Usage } from "@/lib/usage"

export function UsageAlert() {
  const { base, portalAdmin } = useApp()
  const { t } = useT()
  const [u, setU] = useState<Usage | null>(null)
  useEffect(() => {
    if (!base || !portalAdmin) return
    const load = () => base.readJson<Usage>("usage.json").then(setU).catch(() => {})
    const first = setTimeout(load, 0)
    const stop = base.watch("usage.json", load)
    return () => { clearTimeout(first); stop() }
  }, [base, portalAdmin])
  if (!u || !portalAdmin) return null
  const part = Math.max(u.total.files / u.limits.files, (u.database_exact ?? u.total.database) / u.limits.database)
  const lv = level(part)
  if (lv === "ok") return null
  return (
    <Link href="/usage" className={`flex items-center gap-3 rounded-2xl p-3 font-semibold ${lv === "urgent" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900"}`}>
      <Gauge className="size-6 shrink-0" aria-hidden />
      <span className="flex-1">{t("The free Supabase space is {pct} full", { pct: `${Math.round(part * 100)}%` })}</span>
      <ChevronRight className="size-5" aria-hidden />
    </Link>
  )
}
