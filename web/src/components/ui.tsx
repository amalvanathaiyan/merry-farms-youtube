"use client"
/* Small shared pieces in the Merry Farms style. */
import Link from "next/link"
import { useT } from "@/lib/i18n"

export function Card({ title, children, right }: { title?: React.ReactNode; children: React.ReactNode; right?: React.ReactNode }) {
  const { t } = useT() // a plain-text title is shown in the person's language
  return (
    <section className="rounded-2xl border border-line bg-card p-4 shadow-sm">
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-lg font-bold text-ink">{typeof title === "string" ? t(title) : title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  )
}

export function Button({ children, onClick, kind = "primary", disabled, type = "button", small }: {
  children: React.ReactNode; onClick?: () => void; kind?: "primary" | "secondary" | "danger" | "ghost"
  disabled?: boolean; type?: "button" | "submit"; small?: boolean
}) {
  const k = {
    primary: "bg-brand text-white hover:bg-brand-dark",
    secondary: "bg-leaf text-white hover:bg-leaf-dark",
    danger: "bg-white text-brand border border-brand hover:bg-brand/5",
    ghost: "bg-transparent text-ink border border-line hover:bg-black/5",
  }[kind]
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`${k} ${small ? "px-3 py-1.5 text-sm" : "px-4 py-2.5"} rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-40`}>
      {children}
    </button>
  )
}

export function LinkButton({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-block rounded-xl bg-brand px-4 py-2.5 font-semibold text-white hover:bg-brand-dark">
      {children}
    </Link>
  )
}

const STATE_STYLE: Record<string, string> = {
  queued: "bg-amber-100 text-amber-900", running: "bg-sky-100 text-sky-900", done: "bg-green-100 text-green-900",
  failed: "bg-red-100 text-red-900", waiting_for_answer: "bg-violet-100 text-violet-900", resting: "bg-orange-100 text-orange-900",
  idle: "bg-green-100 text-green-900", busy: "bg-sky-100 text-sky-900", off: "bg-gray-200 text-gray-700",
}
const STATE_WORD: Record<string, string> = {
  queued: "waiting for a laptop", running: "working", done: "done", failed: "failed",
  waiting_for_answer: "waiting for your answer", resting: "Claude is resting", idle: "online", busy: "busy", off: "off",
}

export function StateChip({ state }: { state: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATE_STYLE[state] ?? "bg-gray-100"}`}>{STATE_WORD[state] ?? state}</span>
}

export function Warn({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{children}</p>
}

export function timeAgo(stamp?: string | null): string {
  if (!stamp) return "never"
  const s = (Date.now() - new Date(stamp).getTime()) / 1000
  if (s < 60) return "just now"
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86400) return `${Math.round(s / 3600)} h ago`
  return new Date(stamp).toLocaleDateString()
}

export const fmtTime = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`

export const fmtTokens = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))

/** "20261116" → "Mon, 16 Nov" */
export function dayLabel(day: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(day)
  if (!m) return day
  return new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })
}
