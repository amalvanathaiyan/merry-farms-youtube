"use client"
/* The frame around every page: header (is a laptop on?), bottom navigation (Videos, New, Upload list, More), sign-in. */
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import { useApp, useLink, useWatch } from "@/lib/app-context"
import { ageSeconds } from "@/lib/link"
import { supabase } from "@/lib/link-supabase"
import type { Laptop } from "@/lib/types"
import { Button } from "./ui"

export function Shell({ children }: { children: React.ReactNode }) {
  const { ready, link, error } = useApp()
  if (!ready) return <Center>Loading…</Center>
  if (!link) return <SignIn error={error} />
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col">
      <Header />
      <main className="flex-1 space-y-4 px-4 pb-36 pt-4">{children}</main>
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
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-xl font-extrabold text-white">MF</div>
        <h1 className="text-3xl font-extrabold text-ink">Merry Farms Studio</h1>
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
  useWatch("laptops/", async () => {
    const names = await link.list("laptops/")
    setLaptops((await Promise.all(names.map((n) => link.readJson<Laptop>(n)))).filter(Boolean) as Laptop[])
  })
  const online = laptops.filter((l) => l.state !== "off" && ageSeconds(l.last_seen) < 90)
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-lg font-extrabold text-ink">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-sm text-white">MF</span>
          Merry Farms Studio
        </Link>
        <Link href="/more#laptops" className="flex items-center gap-1.5 rounded-full bg-cream px-3 py-1 text-xs font-semibold text-ink"
          title={online.length ? "A laptop is on and can build videos" : "No laptop is on: videos wait until one is"}>
          <span className={`h-2 w-2 rounded-full ${online.length ? "bg-green-500" : "bg-slate-400"}`} />
          {online.length ? "Laptop on" : "Laptop off"}
        </Link>
      </div>
    </header>
  )
}

const NAV = [
  { href: "/", label: "Videos", icon: "▤", match: (p: string) => p === "/" || p.startsWith("/episodes") },
  { href: "/new", label: "New", icon: "+", match: (p: string) => p.startsWith("/new") },
  { href: "/uploads", label: "Upload list", icon: "⇪", match: (p: string) => p.startsWith("/uploads") },
  { href: "/more", label: "More", icon: "⋯", match: (p: string) => ["/more", "/plan", "/clips", "/settings"].some((x) => p.startsWith(x)) },
]

function Nav() {
  const path = usePathname()
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl justify-around px-2 pb-[env(safe-area-inset-bottom)]">
        {NAV.map((n) => {
          const on = n.match(path)
          return (
            <Link key={n.href} href={n.href}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-semibold ${on ? "text-brand" : "text-muted"}`}>
              <span className={`flex h-7 w-12 items-center justify-center rounded-full text-lg leading-none ${on ? "bg-brand-soft" : ""}`}>{n.icon}</span>
              {n.label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
