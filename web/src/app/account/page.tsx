"use client"
/* Password and sign-in: set or change your password, choose a username (owners), and, for a studio's owner, the
 * family logins (Family ID + password: add, give a new password, remove), the Farm For You way. After "Forgot
 * password", the emailed link opens this page (?reset=1) to set the new password. */
import { KeyRound, Plus, Trash2, UserRound } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Suspense } from "react"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { useApp, useStudio } from "@/lib/app-context"
import { addFamilyMember, familyIdOk, isFamilyEmail, MIN_PASSWORD, setMyPassword, type FamilyMember } from "@/lib/auth"
import { T, useT } from "@/lib/i18n"
import { supabase } from "@/lib/link-supabase"
import { TENANT1 } from "@/lib/tenant"

export default function AccountPage() {
  return <Suspense><Account /></Suspense>
}

function Account() {
  const { user, tenant, tenants, role, portalAdmin, base } = useApp()
  const { t } = useT()
  const toast = useToast()
  const reset = useSearchParams().get("reset") === "1"
  const local = base?.kind === "local"
  const family = isFamilyEmail(user)
  const owner = tenant === TENANT1 ? portalAdmin : role === "owner"
  const studioName = tenants.find((x) => x.id === tenant)?.name ?? tenant

  return (
    <>
      <SectionHeader section="account" back={{ href: "/more", label: "More" }} />
      {local && <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900"><T>{"Sign-in settings are on the online app (Supabase); this laptop's own app has no sign-in."}</T></p>}
      {tenant !== TENANT1 && <PlanCard />}
      <PasswordCard highlight={reset} disabled={local} onDone={() => toast(t("Password saved: use it next time you sign in"))} />
      {!family && !local && <UsernameCard email={user ?? ""} />}
      {family && <p className="rounded-2xl bg-white p-3 text-sm text-muted"><T>{"You sign in with your Family ID. If you forget the password, the studio's owner gives you a new one."}</T></p>}
      {owner && !local && <FamilyCard studio={tenant} studioName={studioName} />}
    </>
  )
}

function PasswordCard({ highlight, disabled, onDone }: { highlight: boolean; disabled: boolean; onDone: () => void }) {
  const { t } = useT()
  const [pw, setPw] = useState("")
  const [again, setAgain] = useState("")
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <form className={`flex flex-col gap-3 rounded-2xl border-2 bg-white p-4 ${highlight ? "border-brand" : "border-line"}`} onSubmit={async (e) => {
      e.preventDefault()
      if (pw !== again) { setProblem(t("The two passwords are not the same.")); return }
      setBusy(true)
      const err = await setMyPassword(pw)
      setBusy(false)
      setProblem(err ? t(err) : null)
      if (!err) { setPw(""); setAgain(""); onDone() }
    }}>
      <h2 className="flex items-center gap-2 text-lg font-bold"><KeyRound className="size-5 text-brand" aria-hidden />{highlight ? t("Set your new password") : t("Your password")}</h2>
      <label className="block"><span className="text-sm font-semibold"><T>{"New password"}</T></span>
        <input type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required value={pw} onChange={(e) => setPw(e.target.value)} className="mt-1 w-full rounded-xl border border-line px-3 py-2" /></label>
      <label className="block"><span className="text-sm font-semibold"><T>{"Again"}</T></span>
        <input type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} className="mt-1 w-full rounded-xl border border-line px-3 py-2" /></label>
      <button type="submit" disabled={busy || disabled} className="min-h-11 rounded-xl bg-brand font-semibold text-white disabled:opacity-40"><T>{"Save password"}</T></button>
      {problem && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{problem}</p>}
      <p className="text-xs text-muted">{t("At least {n} characters. Then sign in with your email (or username) and this password.", { n: MIN_PASSWORD })}</p>
    </form>
  )
}

function UsernameCard({ email }: { email: string }) {
  const { t } = useT()
  const toast = useToast()
  const [name, setName] = useState("")
  const [current, setCurrent] = useState<string | null>(null)
  const [ready, setReady] = useState(true)
  useEffect(() => {
    supabase().from("usernames").select("username").maybeSingle().then(({ data, error }) => {
      if (error) setReady(false)
      else setCurrent((data?.username as string) ?? null)
    })
  }, [])
  const ok = /^[a-z][a-z0-9._-]{2,29}$/.test(name.trim().toLowerCase())
  return (
    <form className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-4" onSubmit={async (e) => {
      e.preventDefault()
      const u = name.trim().toLowerCase()
      const { error } = await supabase().from("usernames").upsert({ username: u, email: email.toLowerCase() }, { onConflict: "email" })
      if (error) toast(/duplicate|unique/i.test(error.message) ? t("That username is taken.") : error.message, "problem")
      else { setCurrent(u); setName(""); toast(t("Username saved")) }
    }}>
      <h2 className="flex items-center gap-2 text-lg font-bold"><UserRound className="size-5 text-brand" aria-hidden /><T>{"Username"}</T></h2>
      <p className="text-sm">{current ? <>{t("You can sign in with")} <b>{current}</b> {t("or your email.")}</> : t("A short name to sign in with, instead of your email.")}</p>
      {ready ? (
        <div className="flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="none" placeholder={t("e.g. amal")} className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2" />
          <button type="submit" disabled={!ok} className="rounded-xl bg-brand px-4 font-semibold text-white disabled:opacity-40"><T>{"Save"}</T></button>
        </div>
      ) : <p className="text-sm text-muted"><T>{"Usernames work after tonight's sign-in SQL."}</T></p>}
      <p className="text-xs text-muted"><T>{"3–30 letters, digits, dot, dash or underscore, starting with a letter."}</T></p>
    </form>
  )
}

function FamilyCard({ studio, studioName }: { studio: string; studioName: string }) {
  const { t } = useT()
  const toast = useToast()
  const [list, setList] = useState<FamilyMember[] | null>(null)
  const [missing, setMissing] = useState(false)
  const [form, setForm] = useState({ code: "", name: "", role: "editor", password: "" })
  const [renew, setRenew] = useState<{ code: string; password: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc("family_members", { studio })
    if (error) { setMissing(true); setList([]) } else setList((data ?? []) as FamilyMember[])
  }, [studio])
  useEffect(() => { const first = setTimeout(load, 0); return () => clearTimeout(first) }, [load])

  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-4">
      <h2 className="text-lg font-bold"><T>{"Family logins"}</T> · {studioName}</h2>
      <p className="text-sm text-muted">{t("Family members sign in with the Family ID tab: studio code")} <code>{studio}</code>, {t("their Family ID and the password you give them. No email needed.")}</p>
      {missing && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900"><T>{"Family logins work after tonight's sign-in SQL."}</T></p>}
      {list && list.length > 0 && (
        <ul className="flex flex-col gap-2">
          {list.map((m) => (
            <li key={m.family_id} className="flex flex-col gap-1 rounded-xl border border-line p-2 text-sm">
              <div className="flex items-center gap-2">
                <b className="flex-1 wrap-anywhere">{m.name || m.family_id} <span className="font-normal text-muted">({m.family_id} · {t(m.role ?? "editor")})</span></b>
                <button type="button" onClick={() => setRenew({ code: m.family_id, password: "" })} className="rounded-lg border-2 border-line px-2 py-1 font-semibold"><T>{"New password"}</T></button>
                <button type="button" aria-label={t("Remove")} onClick={async () => {
                  if (!window.confirm(t("Remove {name}? They will not be able to sign in.", { name: m.name || m.family_id }))) return
                  const { error } = await supabase().rpc("remove_family_member", { code: m.family_id, studio })
                  if (error) toast(error.message, "problem"); else { toast(t("Removed")); load() }
                }} className="rounded-lg border-2 border-red-200 p-1.5 text-red-700"><Trash2 className="size-4" aria-hidden /></button>
              </div>
              <span className="text-xs text-muted">{m.last_sign_in ? `${t("Last signed in")}: ${new Date(m.last_sign_in).toLocaleString()}` : t("Not signed in yet")}</span>
              {renew?.code === m.family_id && (
                <form className="flex gap-2" onSubmit={async (e) => {
                  e.preventDefault()
                  const { error } = await supabase().rpc("set_family_password", { code: m.family_id, studio, new_password: renew.password })
                  if (error) toast(error.message, "problem"); else { toast(t("New password saved: tell it to {name}", { name: m.name || m.family_id })); setRenew(null) }
                }}>
                  <input type="text" minLength={MIN_PASSWORD} required value={renew.password} onChange={(e) => setRenew({ ...renew, password: e.target.value })}
                    placeholder={t("New password")} className="min-w-0 flex-1 rounded-lg border border-line px-2 py-1" />
                  <button type="submit" className="rounded-lg bg-brand px-3 font-semibold text-white"><T>{"Save"}</T></button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className="flex flex-col gap-2 rounded-xl bg-cream p-3" onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        const err = await addFamilyMember(studio, form.code, form.name, form.role, form.password)
        setBusy(false)
        if (err) toast(t(err), "problem")
        else { toast(t("{name} can sign in now with Family ID {code}", { name: form.name || form.code, code: form.code.toLowerCase() })); setForm({ code: "", name: "", role: "editor", password: "" }); load() }
      }}>
        <b className="flex items-center gap-1"><Plus className="size-4" aria-hidden /><T>{"Add a family member"}</T></b>
        <div className="grid grid-cols-2 gap-2">
          <label><span className="text-xs font-semibold"><T>{"Name"}</T></span>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-0.5 w-full rounded-lg border border-line px-2 py-1.5" /></label>
          <label><span className="text-xs font-semibold"><T>{"Family ID"}</T></span>
            <input required autoCapitalize="none" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toLowerCase() })} placeholder={t("e.g. joy")} className="mt-0.5 w-full rounded-lg border border-line px-2 py-1.5" /></label>
          <label><span className="text-xs font-semibold"><T>{"First password"}</T></span>
            <input required type="text" minLength={MIN_PASSWORD} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="mt-0.5 w-full rounded-lg border border-line px-2 py-1.5" /></label>
          <label><span className="text-xs font-semibold"><T>{"Role"}</T></span>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="mt-0.5 w-full rounded-lg border border-line bg-white px-1 py-1.5">
              {["editor", "viewer", "owner"].map((r) => <option key={r} value={r}>{t(r)}</option>)}
            </select></label>
        </div>
        <button type="submit" disabled={busy || missing || !familyIdOk(form.code)} className="min-h-10 rounded-lg bg-brand font-semibold text-white disabled:opacity-40"><T>{"Add"}</T></button>
        <p className="text-xs text-muted"><T>{"Editor: clips, videos and uploads. Viewer: watch only. Owner: also people and settings. They can change the password themselves after signing in."}</T></p>
      </form>
    </section>
  )
}

/** What this studio's plan gives (set by the portal; every plan is free for now). */
function PlanCard() {
  const studio = useStudio()
  const { t } = useT()
  if (!studio) return null
  const p = studio.plan
  const lim = (n: number | undefined, unit: string) => (n == null ? t("no limit") : `${n} ${t(unit)}`)
  const STATUS: Record<string, string> = { review: "Being reviewed", trial: "Trial", active: "Active", paused: "Paused", ended: "Ended" }
  return (
    <section className="flex flex-col gap-1 rounded-2xl border-2 border-line bg-white p-4 text-sm">
      <h2 className="text-lg font-bold">{t("Your plan")}: {p?.name ?? t("No limits")}</h2>
      <p className="text-muted">{studio.name} · {t(STATUS[studio.status] ?? studio.status)}</p>
      {p && (
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          <dt className="text-muted"><T>{"Videos a month"}</T></dt><dd>{lim(p.videos_month, "videos")}</dd>
          <dt className="text-muted"><T>{"Channels"}</T></dt><dd>{lim(p.channels, "channels")}</dd>
          <dt className="text-muted"><T>{"Clip storage"}</T></dt><dd>{lim(p.storage_gb, "GB")}</dd>
          <dt className="text-muted">Claude</dt><dd>{t(p.claude ? "Included: Claude writes and checks on the laptop" : "Copy mode: you paste Claude's answer yourself")}</dd>
        </dl>
      )}
      <p className="mt-1 text-xs text-muted"><T>{"To change your plan, contact the portal."}</T></p>
    </section>
  )
}
