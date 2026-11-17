"use client"
/* Setup checklist (portal admins): the owner's evening steps (docs/evening-checklist.md), each ticked as soon as it
 * actually works, checked live from here: the database rules, the sign-in switch, the app online, your password and
 * username, the Google clients, the connected channels, the first upload. Steps nobody can check from an app (YouTube
 * Studio pictures, phone verification) get a tick box, kept for everyone in setup.json. */
import { CheckCircle2, CircleAlert, CircleDashed, RefreshCw } from "lucide-react"
import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { laptopOn, useLaptops } from "@/components/shell"
import { useVideos } from "@/components/videos"
import { useApp, useJson } from "@/lib/app-context"
import { useChannels } from "@/lib/channels"
import { useGoogleClient } from "@/lib/google-client"
import { T, useT } from "@/lib/i18n"
import { supabase } from "@/lib/link-supabase"

type State = "ok" | "todo" | "problem" | "checking"
interface Result { state: State; note?: string }
interface Ticks { ticks?: Record<string, { by: string; at: string }> }
type Status = Record<string, Record<string, { ok?: boolean; connected?: boolean; title?: string }>>

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""
const SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""
const missing = (e: { code?: string; message?: string } | null) =>
  !!e && (["PGRST202", "PGRST205", "42P01", "42883"].includes(e.code ?? "") || /could not find|does not exist/i.test(e.message ?? ""))

/** How the person signed in this time (from the sign-in token): "password", "otp", … */
function signedInWith(token?: string): string[] {
  try {
    const body = JSON.parse(atob((token ?? "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/")))
    return (body.amr ?? []).map((x: { method: string }) => x.method)
  } catch {
    return []
  }
}

export default function SetupPage() {
  const { base, portalAdmin, user } = useApp()
  const { t } = useT()
  const laptops = useLaptops()
  const google = useGoogleClient()
  const [channels] = useChannels()
  const [rows] = useVideos()
  const [yt] = useJson<Status>("youtube-status.json")
  const [server, setServer] = useState<Record<string, Result>>({})
  const [ticks, setTicks] = useState<Ticks>({})
  const [busy, setBusy] = useState(false)
  const online = base?.kind === "supabase"

  const check = useCallback(async () => {
    if (!base) return
    setBusy(true)
    setTicks((await base.readJson<Ticks>("setup.json")) ?? {})
    const r: Record<string, Result> = {}
    const apps = await base.list("applications/").catch(() => [] as string[])
    r.apply = apps.length ? { state: "ok", note: t("{n} application(s) so far", { n: apps.length }) } : { state: "todo" }
    if (online) {
      const sb = supabase()
      const admin = await sb.rpc("is_portal_admin")
      r.sql1 = missing(admin.error) ? { state: "todo", note: t("Not run yet.") }
        : admin.error ? { state: "problem", note: admin.error.message }
          : admin.data ? { state: "ok" } : { state: "problem", note: t("The rules are in, but your email is not a portal admin: add it to the portal_admins table.") }
      const size = await sb.rpc("database_size")
      if (r.sql1.state === "ok" && missing(size.error)) r.sql1 = { state: "problem", note: t("An older copy was run: run the file again (it now ends with database_size).") }
      const names = await sb.from("usernames").select("username").eq("email", user ?? "").maybeSingle()
      r.sql2 = missing(names.error) ? { state: "todo", note: t("Not run yet.") } : names.error ? { state: "problem", note: names.error.message } : { state: "ok" }
      r.username = r.sql2.state !== "ok" ? { state: "todo", note: t("After the sign-in SQL.") }
        : names.data?.username ? { state: "ok", note: names.data.username } : { state: "todo", note: t("More → Password and sign-in.") }
      try {
        const s = await (await fetch(`${SB_URL}/auth/v1/settings`, { headers: { apikey: SB_KEY } })).json()
        r.confirm = s.mailer_autoconfirm ? { state: "ok" } : { state: "todo", note: t("“Confirm email” is still on.") }
        if (s.disable_signup) r.confirm = { state: "problem", note: t("“Allow new users to sign up” is off: switch it back on.") }
      } catch (e) {
        r.confirm = { state: "problem", note: (e as Error).message }
      }
      const session = (await sb.auth.getSession()).data.session
      const how = signedInWith(session?.access_token)
      r.password = how.includes("password") ? { state: "ok" } : { state: "todo", note: t("Set a password, sign out, and sign in with it once.") }
    }
    setServer(r)
    setBusy(false)
  }, [base, online, user, t])
  useEffect(() => {
    const first = setTimeout(check, 0)
    return () => clearTimeout(first)
  }, [check])

  if (!base || !portalAdmin) return <p className="text-muted"><T>{"Only the portal's admins can see this page."}</T></p>

  const tick = async (key: string, on: boolean) => {
    const now = (await base.readJson<Ticks>("setup.json")) ?? {}
    const all = { ...(now.ticks ?? {}) }
    if (on) all[key] = { by: user ?? "", at: new Date().toISOString() }
    else delete all[key]
    await base.writeJson("setup.json", { ticks: all })
    setTicks({ ticks: all })
  }
  const needOnline: Result = { state: "todo", note: t("Checked on the online app (the Vercel address), not on the laptop's own app.") }
  const local = (r?: Result) => (online ? r ?? { state: "checking" as const } : needOnline)
  const host = typeof window === "undefined" ? "" : window.location.hostname
  const onVercel = host !== "" && host !== "localhost" && host !== "127.0.0.1" && !/^192\.168\./.test(host)
  const clientLaptops = laptops.filter((l) => l.youtube_client).map((l) => l.name)
  const connected = (id: string) => Object.values(yt?.[id] ?? {}).some((x) => x.ok && x.connected)
  const uploaded = rows.some((r) => Object.values(r.info.uploads ?? {}).some((k) => Object.values(k).some((u) => u.id)))
  const manual = (key: string): Result => (ticks.ticks?.[key] ? { state: "ok", note: t("ticked by {who}", { who: ticks.ticks[key].by || "?" }) } : { state: "todo" })

  const steps: { title: string; doc?: string; items: { key: string; label: string; r: Result; tick?: boolean; how?: React.ReactNode }[] }[] = [
    { title: t("1. Supabase: database rules"), items: [
      { key: "sql1", label: t("Tenants SQL run (web/supabase/2026-11-17-tenants.sql)"), r: local(server.sql1) },
      { key: "sql2", label: t("Sign-in SQL run (web/supabase/2026-11-17-sign-in.sql)"), r: local(server.sql2) },
    ] },
    { title: t("2. Supabase: sign-in settings"), items: [
      { key: "confirm", label: t("“Confirm email” switched off, sign-up on"), r: local(server.confirm) },
      { key: "redirect", label: t("The Vercel address added to Redirect URLs"), r: manual("redirect"), tick: true,
        how: <T>{"Supabase does not let an app read this list: tick it when added. Forgot password emails lead back to the app when it is right."}</T> },
    ] },
    { title: t("3. Vercel: the app online"), items: [
      { key: "vercel", label: t("This page is open on the online address"), r: onVercel ? { state: "ok", note: host } : { state: "todo", note: t("Open the Vercel address on your phone and come back here.") } },
    ] },
    { title: t("4. Your password"), items: [
      { key: "password", label: t("Signed in with a password"), r: local(server.password) },
      { key: "username", label: t("A username"), r: local(server.username) },
    ] },
    { title: t("5. Google Cloud: YouTube and Drive"), items: [
      { key: "desktop", label: t("Google client file on the laptop (taken from Downloads by itself)"),
        r: clientLaptops.length ? { state: "ok", note: clientLaptops.join(", ") } : laptops.some(laptopOn) ? { state: "todo", note: t("In Google Cloud press Download JSON on the Web application client; the laptop picks it up within a minute.") } : { state: "todo", note: t("No laptop is on: switch Amal-PC on to check.") } },
      { key: "web", label: t("A Web application client (for connecting from the app and Drive uploads)"),
        r: google.web ? { state: "ok" } : clientLaptops.length ? { state: "problem", note: t("The laptop has an older Desktop app client: make a Web application client and download its JSON.") } : { state: "todo" } },
    ] },
    { title: t("6. Connect the channels"), items: channels.map((c) => ({
      key: `ch-${c.id}`, label: c.name, r: connected(c.id) ? { state: "ok" as const, note: t("connected and tested") } : { state: "todo" as const, note: t("More → Channels → Connect, at the laptop") },
    })) },
    { title: t("7. YouTube Studio"), items: [
      { key: "njn-art", label: t("NivaJoyNithin picture and banner uploaded"), r: manual("njn-art"), tick: true },
      { key: "verify", label: t("Both channels phone-verified (for custom thumbnails)"), r: manual("verify"), tick: true },
    ] },
    { title: t("8. Try it together"), items: [
      { key: "upload", label: t("A first real upload"), r: uploaded ? { state: "ok" } : { state: "todo" } },
      { key: "drive", label: t("Clips → Add clips → Upload to Google Drive from the phone"), r: manual("drive"), tick: true },
      { key: "apply", label: t("A test application on /apply"), r: server.apply ?? { state: "checking" } },
    ] },
  ]
  const all = steps.flatMap((s) => s.items)
  const done = all.filter((i) => i.r.state === "ok").length

  return (
    <>
      <SectionHeader section="setup" back={{ href: "/more", label: "More" }} />
      <section className="flex flex-col gap-2 rounded-2xl border-2 border-brand bg-white p-4">
        <h2 className="text-lg font-bold">{t("{done} of {all} working", { done, all: all.length })}</h2>
        <div className="h-3 overflow-hidden rounded-full bg-line" role="img" aria-label={`${done} / ${all.length}`}>
          <div className="h-3 bg-brand" style={{ width: `${(done / Math.max(1, all.length)) * 100}%` }} />
        </div>
        <p className="text-sm text-muted"><T>{"Each step is checked for real, from here. The steps in detail: docs/evening-checklist.md."}</T></p>
        <button type="button" disabled={busy} onClick={check}
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-line bg-white font-semibold disabled:opacity-50">
          <RefreshCw className={`size-5 ${busy ? "animate-spin" : ""}`} aria-hidden /> <T>{busy ? "Checking…" : "Check again"}</T></button>
      </section>
      {steps.map((s) => (
        <section key={s.title} className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-4">
          <h2 className="font-bold">{s.title}</h2>
          <ul className="flex flex-col gap-2">
            {s.items.map((i) => (
              <li key={i.key} className="flex items-start gap-2 text-sm">
                <Mark state={i.r.state} />
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{i.label}</span>
                  {i.r.note && <span className={`block wrap-anywhere ${i.r.state === "problem" ? "text-red-700" : "text-muted"}`}>{i.r.note}</span>}
                  {i.how && <span className="block text-xs text-muted">{i.how}</span>}
                </span>
                {i.tick && (
                  <label className="flex shrink-0 items-center gap-1 text-xs font-semibold">
                    <input type="checkbox" className="size-5" checked={!!ticks.ticks?.[i.key]} onChange={(e) => tick(i.key, e.target.checked)} /><T>{"Done"}</T>
                  </label>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-sm text-muted"><Link href="/help" className="font-semibold text-brand underline"><T>{"Help"}</T></Link></p>
    </>
  )
}

function Mark({ state }: { state: State }) {
  const { t } = useT()
  if (state === "ok") return <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-green-700" aria-label={t("working")} />
  if (state === "problem") return <CircleAlert className="mt-0.5 size-5 shrink-0 text-red-700" aria-label={t("problem")} />
  return <CircleDashed className={`mt-0.5 size-5 shrink-0 text-muted ${state === "checking" ? "animate-spin" : ""}`} aria-label={t(state === "checking" ? "checking" : "to do")} />
}
