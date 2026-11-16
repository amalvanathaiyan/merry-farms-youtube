"use client"
/* The frame around every page: header (laptops, Claude this month), bottom navigation, sign-in. */
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import { useApp, useLink, useWatch } from "@/lib/app-context"
import { ageSeconds } from "@/lib/link"
import { supabase } from "@/lib/link-supabase"
import type { ClaudeMonth, Laptop } from "@/lib/types"
import { Button, fmtTokens } from "./ui"

const NAV = [
  { href: "/", label: "Home" },
  { href: "/plan", label: "Plan" },
  { href: "/clips", label: "Clips" },
  { href: "/episodes", label: "Videos" },
  { href: "/settings", label: "Settings" },
]

export function Shell({ children }: { children: React.ReactNode }) {
  const { ready, link, error } = useApp()
  if (!ready) return <Center>Loading…</Center>
  if (!link) return <SignIn error={error} />
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col">
      <Header />
      <main className="flex-1 space-y-4 px-4 pb-28 pt-4">{children}</main>
      <Nav />
    </div>
  )
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh items-center justify-center p-6 text-center text-ink">{children}</div>
}

function SignIn({ error }: { error: string | null }) {
  // Email sign-in: Supabase emails a link and a code. The link suits a browser; the code suits the app installed on
  // the home screen (a tapped link opens the browser instead). Only addresses already added as users can sign in.
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setProblem(null)
    const { error: err } = await supabase().auth.signInWithOtp({
      email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    })
    setBusy(false)
    if (err) setProblem(/signups not allowed|not found/i.test(err.message) ? "This address is not on the family's list." : err.message)
    else setSent(true)
  }
  const verify = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setProblem(null)
    const { error: err } = await supabase().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" })
    setBusy(false)
    if (err) setProblem("That code did not work. Check it, or send a new one.")
  }

  return (
    <Center>
      <div className="w-full max-w-sm space-y-4">
        <h1 className="text-3xl font-extrabold"><span className="text-brand">Merry</span> <span className="text-leaf">Farms</span> Studio</h1>
        <p className="text-muted">From Joy&apos;s clips to both YouTube channels.</p>
        {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : !sent ? (
          <form onSubmit={send} className="space-y-3 text-left">
            <label className="block">
              <span className="font-semibold">Your email</span>
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
            </label>
            <Button type="submit" disabled={busy || !email.includes("@")}>{busy ? "Sending…" : "Email me a sign-in link"}</Button>
          </form>
        ) : (
          <form onSubmit={verify} className="space-y-3 text-left">
            <p>We sent an email to <b>{email}</b>. Tap the link in it, or type the code from it here:</p>
            <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="Code" maxLength={10} className="w-full rounded-xl border border-line px-3 py-2 text-center text-2xl tracking-widest" />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy || code.length < 6}>Sign in</Button>
              <Button kind="ghost" onClick={() => { setSent(false); setCode("") }}>Use another email / send again</Button>
            </div>
          </form>
        )}
        {problem && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{problem}</p>}
        <p className="text-xs text-muted">Only the family&apos;s addresses can sign in.</p>
      </div>
    </Center>
  )
}

function Header() {
  const link = useLink()
  const [laptops, setLaptops] = useState<Laptop[]>([])
  const [month, setMonth] = useState<ClaudeMonth | null>(null)
  useWatch("laptops/", async () => {
    const names = await link.list("laptops/")
    setLaptops((await Promise.all(names.map((n) => link.readJson<Laptop>(n)))).filter(Boolean) as Laptop[])
  })
  useWatch("claude-usage.json", async () => {
    const all = await link.readJson<Record<string, ClaudeMonth>>("claude-usage.json")
    setMonth(all?.[new Date().toISOString().slice(0, 7)] ?? null)
  })
  const online = laptops.filter((l) => l.state !== "off" && ageSeconds(l.last_seen) < 90)
  const resting = month?.resting_until && ageSeconds(month.resting_until) < 0
  return (
    <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-cream/95 px-4 py-3 backdrop-blur">
      <Link href="/" className="text-lg font-extrabold leading-none">
        <span className="text-brand">Merry</span> <span className="text-leaf">Farms</span> <span className="text-ink/60">Studio</span>
      </Link>
      <div className="flex items-center gap-2 text-xs">
        <Link href="/settings#laptops" className="flex items-center gap-1 rounded-full bg-white px-2 py-1 shadow-sm">
          <span className={`h-2 w-2 rounded-full ${online.length ? "bg-green-500" : "bg-gray-400"}`} />
          {online.length ? (online.length === 1 ? online[0].name : `${online.length} laptops`) : "no laptop on"}
        </Link>
        <Link href="/settings#claude" className="rounded-full bg-white px-2 py-1 shadow-sm" title="Claude this month">
          {resting ? "Claude resting" : `Claude ${month?.requests ?? 0}× · ${fmtTokens((month?.tokens_in ?? 0) + (month?.tokens_out ?? 0))}`}
        </Link>
      </div>
    </header>
  )
}

function Nav() {
  const path = usePathname()
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl justify-around px-2 pb-[env(safe-area-inset-bottom)]">
        {NAV.map((n) => {
          const on = n.href === "/" ? path === "/" : path.startsWith(n.href)
          return (
            <Link key={n.href} href={n.href}
              className={`flex-1 py-3 text-center text-sm font-semibold ${on ? "text-brand" : "text-ink/60"}`}>
              {n.label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
