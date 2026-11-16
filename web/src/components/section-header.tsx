"use client"
/* Top of every page (the Farm For You pattern): an optional "back" link, a soft band with the section's picture, its
 * name and one line of help, and big tabs (picture + word) when the page has more than one view. */
import { ChevronLeft, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { useT } from "@/lib/i18n"
import { SECTIONS, type SectionKey } from "@/lib/sections"

export interface HeaderTab {
  key: string
  label: string
  icon: LucideIcon
  count?: number
}

export function SectionHeader({ section, title, hint, back, tabs, active, onTab, children }: {
  section: SectionKey
  title?: string
  hint?: string | null
  back?: { href: string; label: string }
  tabs?: HeaderTab[]
  active?: string
  onTab?: (key: string) => void
  /** Extra lines under the title (a status chip, steps). */
  children?: React.ReactNode
}) {
  const { t } = useT()
  const tr = t
  const s = SECTIONS[section]
  const Icon = s.icon
  const help = hint === undefined ? t(s.hint) : hint
  return (
    <div className="flex flex-col gap-2.5">
      {back && (
        <Link href={back.href} className="flex h-9 items-center gap-1 self-start rounded-lg pr-2 font-semibold text-brand hover:underline">
          <ChevronLeft className="size-5" aria-hidden /> {t(back.label)}
        </Link>
      )}
      <div className="rounded-2xl bg-brand-soft px-3 py-2.5">
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand text-white">
            <Icon className="size-6" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl leading-tight font-bold wrap-anywhere text-ink">{title ?? t(s.title)}</h1>
            {help && <p className="text-sm text-muted">{help}</p>}
          </div>
        </div>
        {children && <div className="mt-2.5">{children}</div>}
      </div>
      {tabs && tabs.length > 1 && (
        <nav aria-label={title ?? s.title} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${tabs.length <= 4 ? tabs.length : 3}, minmax(0, 1fr))` }}>
          {tabs.map((tab) => {
            const on = tab.key === active
            const TabIcon = tab.icon
            return (
              <button key={tab.key} type="button" onClick={() => onTab?.(tab.key)} aria-current={on ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border-2 px-1 py-2 text-center text-sm leading-tight font-semibold transition-colors ${on ? "border-brand bg-brand text-white" : "border-line bg-white text-ink hover:bg-brand-soft"}`}>
                <TabIcon className={`size-6 ${on ? "" : "text-brand"}`} aria-hidden />
                <span className="wrap-anywhere">{tr(tab.label)}{tab.count != null && <span className="tabular-nums"> · {tab.count}</span>}</span>
              </button>
            )
          })}
        </nav>
      )}
    </div>
  )
}
