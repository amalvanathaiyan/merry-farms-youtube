"use client"
/* Sign up: anyone makes a login and gets their own studio straight away, as a trial on the Free plan
 * (web/supabase/2026-11-19-sign-up.sql). Open without sign-in (components/shell.tsx). Someone already signed in but
 * without a studio only names their studio here. Their studio is kept apart from every other one; the portal sees the
 * new studio on the Tenants page and can change its plan, pause or end it. */
import { CheckCircle2 } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { LanguageSwitch } from "@/components/shell"
import { useApp } from "@/lib/app-context"
import { createMyStudio, MIN_PASSWORD, signUpWithStudio } from "@/lib/auth"
import { T, useT } from "@/lib/i18n"
import { DEFAULT_PLANS } from "@/lib/tenant"

export default function SignUpPage() {
  const { t } = useT()
  const { user, ready } = useApp()
  const [f, setF] = useState({ name: "", email: "", password: "", studio: "" })
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const [confirm, setConfirm] = useState(false)
  const signedIn = ready && !!user
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v })
  const free = DEFAULT_PLANS[0]
  const input = "mt-1 w-full rounded-xl border border-line px-3 py-2.5"

  const go = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setProblem("")
    const r = signedIn ? await createMyStudio(f.studio) : await signUpWithStudio(f.email, f.password, f.name.trim(), f.studio)
    setBusy(false)
    if (r.error) { setProblem(r.error); return }
    if ("confirm" in r && r.confirm) { setConfirm(true); return }
    window.location.assign("/")
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-6 text-ink">
      <div className="w-full max-w-sm space-y-4">
        <div className="flex justify-end"><LanguageSwitch /></div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" className="mx-auto size-16 rounded-2xl border border-line" />
        <h1 className="text-center text-3xl font-extrabold"><T>{"Make your studio"}</T></h1>
        <p className="text-center text-muted"><T>{"From your clips to your YouTube channel: videos, Shorts, captions and uploads, made on our laptops."}</T></p>

        {confirm ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-green-50 p-4 text-center text-green-900">
            <CheckCircle2 className="size-8" aria-hidden />
            <p><T vars={{ email: f.email }}>{"We sent an email to {email}. Tap the link in it, then sign in: your studio is made the first time you do."}</T></p>
          </div>
        ) : (
          <form className="space-y-3" onSubmit={go}>
            {!signedIn && (
              <>
                <label className="block"><span className="font-semibold"><T>{"Your name"}</T></span>
                  <input required autoComplete="name" value={f.name} onChange={(e) => set("name", e.target.value)} className={input} /></label>
                <label className="block"><span className="font-semibold"><T>Your email</T></span>
                  <input required type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} className={input} /></label>
                <label className="block"><span className="font-semibold"><T>{"Password"}</T></span>
                  <input required type="password" minLength={MIN_PASSWORD} autoComplete="new-password" value={f.password} onChange={(e) => set("password", e.target.value)} className={input} />
                  <span className="text-xs text-muted"><T vars={{ n: String(MIN_PASSWORD) }}>{"At least {n} characters."}</T></span></label>
              </>
            )}
            {signedIn && <p className="rounded-xl bg-white p-3 text-sm"><T vars={{ email: user ?? "" }}>{"Signed in as {email}. Name your studio to start."}</T></p>}
            <label className="block"><span className="font-semibold"><T>{"Studio or channel name"}</T></span>
              <input required minLength={2} maxLength={60} value={f.studio} onChange={(e) => set("studio", e.target.value)} placeholder={t("e.g. Ravi's Kitchen")} className={input} /></label>

            <div className="rounded-xl bg-white p-3 text-sm">
              <p className="mb-2"><T>{"Your studio is ready to sign in at once. We review each new studio (usually within a day); once approved, the laptops make, edit and upload your videos."}</T></p>
              <b><T>{"Free plan to start"}</T></b>
              <ul className="mt-1 list-disc pl-5 text-muted">
                <li><T vars={{ n: String(free.videos_month) }}>{"{n} videos a month"}</T></li>
                <li><T vars={{ n: String(free.channels) }}>{"{n} YouTube channel"}</T></li>
                <li><T vars={{ n: String(free.storage_gb) }}>{"{n} GB for clips"}</T></li>
              </ul>
            </div>

            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" required checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-5 shrink-0" />
              <span><T>{"I own the channel and the clips I upload, and I agree to the"}</T> <Link href="/privacy" target="_blank" className="font-semibold text-brand underline"><T>{"privacy policy"}</T></Link>.</span>
            </label>
            <button type="submit" disabled={busy || !agree} className="min-h-12 w-full rounded-xl bg-brand font-bold text-white disabled:opacity-50">
              {busy ? t("Making your studio…") : t("Sign up")}</button>
          </form>
        )}

        {problem && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{t(problem)}</p>}
        {!signedIn && <p className="text-center text-sm"><T>{"Already have a login?"}</T> <Link href="/" className="font-semibold text-brand"><T>{"Sign in"}</T></Link></p>}
      </div>
    </div>
  )
}
