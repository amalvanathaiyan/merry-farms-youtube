"use client"
/* The frame around every page (the Farm For You pattern): a header with the app, who is signed in and whether a laptop
 * is on; the main menu as a bar along the bottom on phones and a menu down the left on computers, with counts; and the
 * sign-in screen. */
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import { InstallCatcher } from "@/components/install-app"
import { ToastProvider } from "@/components/toast"
import { useVideos } from "@/components/videos"
import { useApp, useLink, useWatch } from "@/lib/app-context"
import { ageSeconds, allJobs } from "@/lib/link"
import { supabase } from "@/lib/link-supabase"
import { usePrefsSync } from "@/lib/prefs"
import { MAIN_MENU, menuOf, SECTIONS, type SectionKey } from "@/lib/sections"
import type { Laptop } from "@/lib/types"
import { Button } from "./ui"

export function Shell({ children }: { children: React.ReactNode }) {
  const { ready, link, error } = useApp()
  if (!ready) return <Center>Loading…</Center>
  if (!link) return <SignIn error={error} />
  return (
    <ToastProvider>
      <InstallCatcher />
      <PrefsSync />
      <div className="flex min-h-dvh flex-col">
        <Header />
        <div className="mx-auto flex w-full max-w-6xl flex-1 lg:gap-8 lg:px-6">
          <Nav />
          <main className="min-w-0 flex-1 px-4 pt-4 pb-40 lg:px-0 lg:pt-6 lg:pb-12">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">{children}</div>
          </main>
        </div>
      </div>
    </ToastProvider>
  )
}

function PrefsSync() {
  usePrefsSync()
  return null
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh items-center justify-center p-6 text-center text-ink">{children}</div>
}

export function useLaptops(): Laptop[] {
  const link = useLink()
  const [laptops, setLaptops] = useState<Laptop[]>([])
  useWatch("laptops/", async () => {
    const names = await link.list("laptops/")
    setLaptops((await Promise.all(names.map((n) => link.readJson<Laptop>(n)))).filter(Boolean) as Laptop[])
  })
  return laptops
}

export const laptopOn = (l: Laptop) => l.state !== "off" && ageSeconds(l.last_seen) < 90

function Header() {
  const { user } = useApp()
  const laptops = useLaptops()
  const on = laptops.filter(laptopOn)
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-192.png" alt="" className="size-11 shrink-0 rounded-xl border border-line object-cover" />
          <span className="min-w-0">
            <span className="block text-lg leading-snug font-bold text-ink">Merry Frames<span className="max-[380px]:hidden"> Studio</span></span>
            <span className="block truncate text-sm leading-snug text-muted">{user}</span>
          </span>
        </Link>
        <Link href="/laptops" className="flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-line bg-white px-3 text-sm font-semibold text-ink hover:bg-brand-soft"
          title={on.length ? "A laptop is on: videos are made straight away" : "No laptop is on: new videos wait until one is"}>
          <span className={`size-2.5 rounded-full ${on.length ? "bg-green-500" : "bg-slate-400"}`} aria-hidden />
          {on.length ? "Laptop on" : "Laptop off"}
        </Link>
      </div>
    </header>
  )
}

/** Counts on the menu: Today = things waiting for you; Upload list = videos ready. */
function useBadges(): Partial<Record<SectionKey, number>> {
  const link = useLink()
  const [rows] = useVideos()
  const [answers, setAnswers] = useState(0)
  useWatch("episodes/", async () => setAnswers((await allJobs(link)).filter((j) => j.state === "waiting_for_answer").length))
  const toCheck = rows.filter((r) => r.status.stage === "check" || r.status.stage === "problem").length
  return { today: toCheck + answers, upload: rows.filter((r) => r.status.stage === "ready").length }
}

function Nav() {
  const path = usePathname()
  const here = menuOf(path)
  const badges = useBadges()
  return (
    <nav aria-label="Main menu"
      className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom,0px)] lg:sticky lg:top-24 lg:mt-6 lg:flex lg:h-fit lg:w-60 lg:shrink-0 lg:flex-col lg:gap-1.5 lg:self-start lg:rounded-3xl lg:border lg:p-2">
      {MAIN_MENU.map((key) => {
        const s = SECTIONS[key]
        const Icon = s.icon
        const on = here === key
        const badge = badges[key] ?? 0
        return (
          <Link key={key} href={s.href} aria-current={on ? "page" : undefined}
            className={`relative flex min-w-0 flex-col items-center gap-1 px-0.5 pt-2 pb-2.5 text-center text-xs leading-tight lg:flex-row lg:gap-3 lg:rounded-2xl lg:px-2.5 lg:py-2 lg:text-left lg:text-base ${on ? "font-bold text-brand lg:bg-brand-soft" : "font-medium text-muted lg:hover:bg-brand-soft"}`}>
            <span className={`grid h-9 w-14 shrink-0 place-items-center rounded-full transition-colors lg:size-10 ${on ? "bg-brand text-white" : "bg-brand-soft text-brand"}`}>
              <Icon className="size-6" aria-hidden />
            </span>
            <span className="max-w-full truncate">{key === "upload" ? "Upload" : s.title}</span>
            {badge > 0 && (
              <span className="absolute top-1 left-1/2 ml-3 min-w-5 rounded-full bg-amber-500 px-1 text-center text-[11px] leading-5 font-bold text-white tabular-nums lg:static lg:ml-auto">
                {badge}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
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
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" className="mx-auto size-16 rounded-2xl border border-line" />
        <h1 className="text-3xl font-extrabold text-ink">Merry Frames Studio</h1>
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
