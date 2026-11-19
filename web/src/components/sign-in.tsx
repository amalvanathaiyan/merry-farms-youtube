"use client"
/* The sign-in screen, the Farm For You way: email or username + password for owners and the portal; Family ID +
 * password for family members (their owner makes and resets it); "Forgot password" by email; the emailed code stays
 * as a fallback for anyone without a password yet. */
import Link from "next/link"
import { useState } from "react"
import { signInFamily, signInWithLogin, sendPasswordReset } from "@/lib/auth"
import { supabase } from "@/lib/link-supabase"
import { T, useT } from "@/lib/i18n"
import { NO_STUDIO, TENANT1 } from "@/lib/tenant"
import { LanguageSwitch } from "./shell"

type Mode = "password" | "family" | "code" | "forgot"
const STUDIO_KEY = "mf-family-studio"
const SHORT_TA: Record<Mode, string> = { password: "கடவுச்சொல்", family: "குடும்பம்", code: "குறியீடு", forgot: "" } // tabs fit one line

export function SignIn({ error }: { error: string | null }) {
  const { t, lang } = useT()
  const [mode, setMode] = useState<Mode>("password")
  const [login, setLogin] = useState("")
  const [password, setPassword] = useState("")
  const [studio, setStudio] = useState(() => { try { return localStorage.getItem(STUDIO_KEY) || TENANT1 } catch { return TENANT1 } })
  const [otherStudio, setOtherStudio] = useState(studio !== TENANT1)
  const [code, setCode] = useState("")
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true); setProblem(null); setNote(null)
    const err = await fn()
    setBusy(false)
    if (err) setProblem(err)
  }
  const tab = (m: Mode, label: string) => (
    <button type="button" onClick={() => { setMode(m); setProblem(null); setNote(null); setSent(false) }} aria-pressed={mode === m}
      className={`flex-1 rounded-xl py-2 text-sm font-semibold ${mode === m ? "bg-brand text-white" : "text-muted"}`}>{lang === "ta" ? SHORT_TA[m] : label}</button>
  )
  const input = "mt-1 w-full rounded-xl border border-line px-3 py-2.5"

  return (
    <div className="flex min-h-dvh items-center justify-center p-6 text-ink">
      <div className="w-full max-w-sm space-y-4">
        <div className="flex justify-end"><LanguageSwitch /></div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" className="mx-auto size-16 rounded-2xl border border-line" />
        <h1 className="text-center text-3xl font-extrabold">Merry Frames Studio</h1>
        {error === NO_STUDIO ? (
          <div className="space-y-2 rounded-2xl bg-white p-4 text-center">
            <p><T>{"You are signed in, but this login has no studio yet."}</T></p>
            <Link href="/signup" className="flex min-h-12 items-center justify-center rounded-xl bg-brand font-bold text-white"><T>{"Make my studio"}</T></Link>
            <button type="button" onClick={() => supabase().auth.signOut()} className="w-full text-sm font-semibold text-brand"><T>{"Sign out"}</T></button>
          </div>
        ) : error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{t(error)}</p>}

        {mode !== "forgot" && (
          <div className="flex gap-1 rounded-2xl bg-white p-1">
            {tab("password", "Email or username")}
            {tab("family", "Family ID")}
            {tab("code", "Email code")}
          </div>
        )}

        {mode === "password" && (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => signInWithLogin(login, password)) }}>
            <label className="block"><span className="font-semibold"><T>{"Email or username"}</T></span>
              <input required autoComplete="username" autoCapitalize="none" value={login} onChange={(e) => setLogin(e.target.value)} className={input} /></label>
            <label className="block"><span className="font-semibold"><T>{"Password"}</T></span>
              <input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} /></label>
            <button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl bg-brand font-bold text-white disabled:opacity-50">{busy ? t("Signing in…") : t("Sign in")}</button>
            <button type="button" onClick={() => { setMode("forgot"); setProblem(null) }} className="w-full text-sm font-semibold text-brand"><T>{"Forgot password?"}</T></button>
          </form>
        )}

        {mode === "family" && (
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault()
            try { localStorage.setItem(STUDIO_KEY, studio) } catch {}
            run(() => signInFamily(studio, code, password))
          }}>
            {otherStudio ? (
              <label className="block"><span className="font-semibold"><T>{"Studio code"}</T></span>
                <input required autoCapitalize="none" value={studio} onChange={(e) => setStudio(e.target.value.trim().toLowerCase())} className={input} /></label>
            ) : (
              <p className="text-sm text-muted">{t("Studio")}: <b>Merry Frames</b> · <button type="button" onClick={() => setOtherStudio(true)} className="font-semibold text-brand"><T>{"another studio?"}</T></button></p>
            )}
            <label className="block"><span className="font-semibold"><T>{"Family ID"}</T></span>
              <input required autoCapitalize="none" autoComplete="username" value={code} onChange={(e) => setCode(e.target.value)} className={input} /></label>
            <label className="block"><span className="font-semibold"><T>{"Password"}</T></span>
              <input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} /></label>
            <button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl bg-brand font-bold text-white disabled:opacity-50">{busy ? t("Signing in…") : t("Sign in")}</button>
            <p className="text-center text-xs text-muted"><T>{"Forgot it? The studio's owner gives you a new password."}</T></p>
          </form>
        )}

        {mode === "code" && (!sent ? (
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault()
            run(async () => {
              const { error: err } = await supabase().auth.signInWithOtp({ email: login.trim(), options: { shouldCreateUser: false, emailRedirectTo: window.location.origin } })
              if (err) return /signups not allowed|not found/i.test(err.message) ? "This address is not on the family's list." : err.message
              setSent(true)
              return null
            })
          }}>
            <label className="block"><span className="font-semibold"><T>Your email</T></span>
              <input type="email" required autoComplete="email" value={login} onChange={(e) => setLogin(e.target.value)} className={input} /></label>
            <button type="submit" disabled={busy || !login.includes("@")} className="min-h-12 w-full rounded-xl bg-brand font-bold text-white disabled:opacity-50">{t(busy ? "Sending…" : "Email me a sign-in link")}</button>
            <p className="text-center text-xs text-muted"><T>{"For anyone without a password yet. After signing in, set one in More → Password and sign-in."}</T></p>
          </form>
        ) : (
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault()
            run(async () => {
              const { error: err } = await supabase().auth.verifyOtp({ email: login.trim(), token: code.trim(), type: "email" })
              return err ? "That code did not work. Check it, or send a new one." : null
            })
          }}>
            <p><T vars={{ email: login }}>{"We sent an email to {email}. Tap the link in it, or type the code from it here:"}</T></p>
            <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder={t("Code")} maxLength={10} className="w-full rounded-xl border border-line px-3 py-2 text-center text-2xl tracking-widest" />
            <button type="submit" disabled={busy || code.length < 6} className="min-h-12 w-full rounded-xl bg-brand font-bold text-white disabled:opacity-50"><T>Sign in</T></button>
            <button type="button" onClick={() => { setSent(false); setCode("") }} className="w-full text-sm font-semibold text-brand"><T>Use another email / send again</T></button>
          </form>
        ))}

        {mode === "forgot" && (
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault()
            run(async () => {
              const err = await sendPasswordReset(login)
              if (!err) setNote("If this address has a login, an email with a link to set a new password is on its way.")
              return err
            })
          }}>
            <h2 className="text-xl font-bold"><T>{"Forgot password"}</T></h2>
            <label className="block"><span className="font-semibold"><T>Your email</T></span>
              <input type="email" required autoComplete="email" value={login.includes("@") ? login : ""} onChange={(e) => setLogin(e.target.value)} className={input} /></label>
            <button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl bg-brand font-bold text-white disabled:opacity-50">{t(busy ? "Sending…" : "Email me a link")}</button>
            <button type="button" onClick={() => setMode("password")} className="w-full text-sm font-semibold text-brand"><T>{"Back to sign in"}</T></button>
            <p className="text-center text-xs text-muted"><T>{"Family members: the studio's owner gives you a new password."}</T></p>
          </form>
        )}

        {problem && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{t(problem)}</p>}
        {note && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{t(note)}</p>}
        {mode !== "forgot" && error !== NO_STUDIO && (
          <div className="space-y-2 border-t border-line pt-4 text-center">
            <p className="text-sm text-muted"><T>{"New here? Make videos for your own YouTube channel."}</T></p>
            <Link href="/signup" className="flex min-h-12 items-center justify-center rounded-xl border-2 border-brand font-bold text-brand"><T>{"Sign up free"}</T></Link>
          </div>
        )}
      </div>
    </div>
  )
}
