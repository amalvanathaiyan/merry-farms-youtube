"use client"
/* Tenants (portal admins only): the Farm For You pattern for channels (docs/channel-onboarding-plan.md).
 * Applications inbox → review checklist → approve (a tenant, its first channel and its owners are made) or reject;
 * every tenant's status, plan, laptops and people; adding one by hand; plans and limits; an audit log. */
import { ExternalLink, Plus, Trash2 } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { YoutubeAccess } from "@/components/youtube-access"
import { useToast } from "@/components/toast"
import { useApp } from "@/lib/app-context"
import { CHECKS, type Application } from "@/lib/applications"
import { T, useT } from "@/lib/i18n"
import type { Link } from "@/lib/link"
import { makeLogin, MIN_PASSWORD } from "@/lib/auth"
import { supabase } from "@/lib/link-supabase"
import { PlanFacts } from "@/components/plan-facts"
import { DEFAULT_PLANS, effectivePlan, STANDARD_PLANS, TENANT1, type Extras, type Plan, type Tenant, type TenantsFile } from "@/lib/tenant"

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "studio"
const STATUS_LABEL: Record<Application["status"], string> = {
  applied: "New", review: "Under review", more: "More details needed", approved: "Approved", rejected: "Rejected", hold: "On hold",
}
interface Person { email: string; tenant: string; role: "owner" | "editor" | "viewer" }
interface AuditEntry { at: string; by: string; what: string }
interface SignUp { id: string; name: string; owner: string; created: string; status?: Tenant["status"] }

/** What each studio itself may see (it cannot read tenants.json): its status, its plan with the extras the admins
 *  granted on top (what the app and the laptops follow), the plan's id and the extras. */
async function writeStudios(base: Link, file: TenantsFile) {
  const allPlans = [...(file.plans ?? []), ...DEFAULT_PLANS]
  for (const x of file.tenants) {
    const plan = x.portal_owned ? null : allPlans.find((p) => p.id === (x.plan ?? "free")) ?? DEFAULT_PLANS[0]
    await base.writeJson(`t/${x.id}/studio.json`, {
      tenant: x.id, name: x.name, status: x.status, plan: plan && effectivePlan(plan, x.extras), plan_id: plan?.id ?? null, extras: x.extras ?? null,
    })
  }
}

/** Once: the three standard plans (Starter, Studio, Pro; docs/tenant-plans.md) replace the old ones. */
async function upgradePlans(base: Link, file: TenantsFile): Promise<TenantsFile | null> {
  if ((file.plans ?? []).some((p) => p.v === 2)) return null
  const custom = (file.plans ?? []).filter((p) => !["free", "studio", "pro", "portal"].includes(p.id))
  const next = { ...file, plans: [...STANDARD_PLANS, ...custom] }
  await base.writeJson("tenants.json", next)
  await writeStudios(base, next)
  await audit(base, "portal", "the three standard plans (Starter, Studio, Pro) replaced the old ones")
  return next
}

async function audit(base: Link, by: string, what: string) {
  const log = (await base.readJson<AuditEntry[]>("audit.json")) ?? []
  await base.writeJson("audit.json", [{ at: new Date().toISOString(), by, what }, ...log].slice(0, 500))
}

export default function TenantsPage() {
  const { base, portalAdmin, user, setTenant } = useApp()
  const toast = useToast()
  const { t } = useT()
  const [file, setFile] = useState<TenantsFile>({ tenants: [] })
  const [apps, setApps] = useState<Application[]>([])
  const [people, setPeople] = useState<Person[] | null>(null)
  const [log, setLog] = useState<AuditEntry[]>([])
  const local = base?.kind === "local"

  const load = useCallback(async () => {
    if (!base) return
    let tf = (await base.readJson<TenantsFile>("tenants.json")) ?? { tenants: [] }
    // studios made on the sign-up page (signups/<id>.json) join the list the first time the portal looks
    const ups = (await Promise.all((await base.list("signups/")).filter((n) => n.endsWith(".json")).map((n) => base.readJson<SignUp>(n))))
      .filter((u): u is SignUp => !!u && !tf.tenants.some((x) => x.id === u.id))
    if (ups.length) {
      tf = { ...tf, tenants: [...tf.tenants, ...ups.map((u): Tenant => ({ id: u.id, name: u.name, status: u.status ?? "review", plan: "free", laptops: "portal", owners: [u.owner], created: u.created, signed_up: true }))] }
      await base.writeJson("tenants.json", tf)
      await audit(base, "sign-up", `new studio${ups.length > 1 ? "s" : ""}: ${ups.map((u) => `${u.id} (${u.owner})`).join(", ")}`)
    }
    tf = (await upgradePlans(base, tf)) ?? tf
    setFile(tf)
    const names = (await base.list("applications/")).filter((n) => n.endsWith(".json"))
    const list = (await Promise.all(names.map((n) => base.readJson<Application>(n)))).filter(Boolean) as Application[]
    setApps(list.sort((a, b) => b.created.localeCompare(a.created)))
    setLog((await base.readJson<AuditEntry[]>("audit.json")) ?? [])
    if (!local) {
      const r = await supabase().from("tenant_members").select("email, tenant, role")
      setPeople(r.error ? null : (r.data as Person[]))
    }
  }, [base, local])
  useEffect(() => {
    const first = setTimeout(load, 0)
    const stops = base ? [base.watch("applications/", load), base.watch("signups/", load)] : []
    return () => { clearTimeout(first); stops.forEach((f) => f()) }
  }, [base, load])

  if (!base || !portalAdmin) return <p className="text-muted"><T>{"Only the portal's admins can see this page."}</T></p>

  const by = user ?? "portal"
  const saveFile = async (next: TenantsFile, what: string) => {
    await base.writeJson("tenants.json", next)
    await writeStudios(base, next)
    await audit(base, by, what)
    setFile(next)
    toast(t("Saved"))
  }
  const addPerson = async (tenant: string, email: string, role: Person["role"], password = "") => {
    if (local) { toast(t("People are added on the online app (Supabase)."), "info"); return false }
    if (password) { // their own login, so they sign in as themselves
      const made = await makeLogin(email, password)
      if (made.error) { toast(`${t("Could not make the login")}: ${t(made.error)}`, "problem"); return false }
      toast(made.existed ? t("{email} already had a login: they sign in with their own password (or Forgot password).", { email })
        : t("Login made: give {email} this password; they can change it in More → Password and sign-in.", { email }), "info")
    }
    const { error } = await supabase().from("tenant_members").upsert({ email: email.trim().toLowerCase(), tenant, role })
    if (error) { toast(`${t("Could not add the person")}: ${error.message}. ${t("Has tonight's tenant SQL been run?")}`, "problem"); return false }
    await audit(base, by, `added ${email} to ${tenant} as ${role}`)
    await load()
    return true
  }
  const plans = [...DEFAULT_PLANS.filter((p) => !(file.plans ?? []).some((x) => x.id === p.id)), ...(file.plans ?? [])]

  const approve = async (a: Application) => {
    const first = slug(a.channel)
    let id = first
    for (let n = 2; id === TENANT1 || file.tenants.some((x) => x.id === id); n++) id = `${first}-${n}`
    const tenant: Tenant = { id, name: a.channel, status: "trial", plan: "free", laptops: "portal",
      owners: [...new Set([a.email, a.google].filter(Boolean))], created: new Date().toISOString(), application: a.id }
    await base.writeJson(`t/${id}/channels.json`, { channels: [{ id: slug(a.channel).replace(/-/g, ""), name: a.channel, handle: a.handle.startsWith("@") ? a.handle : undefined }] })
    await saveFile({ ...file, tenants: [...file.tenants, tenant] }, `approved application ${a.id}: tenant ${id}`)
    await base.writeJson(`applications/${a.id}.json`, { ...a, status: "approved", tenant: id, reviewer: by, decided: new Date().toISOString() })
    for (const e of tenant.owners ?? []) await addPerson(id, e, "owner")
    toast(t("Approved: tenant {id} made, trial started", { id }))
    await load()
  }

  return (
    <>
      <SectionHeader section="tenants" back={{ href: "/more", label: "More" }} />

      <section className="flex flex-col gap-2">
        <h2 className="flex items-center justify-between px-1 text-lg font-bold">
          <span><T>{"Applications"}</T> ({apps.filter((a) => !["approved", "rejected"].includes(a.status)).length})</span>
          <a href="/apply" target="_blank" className="flex items-center gap-1 text-sm font-semibold text-brand"><T>{"The application page"}</T> <ExternalLink className="size-4" aria-hidden /></a>
        </h2>
        {apps.length === 0 && <p className="rounded-2xl border-2 border-dashed border-line p-4 text-muted"><T>{"No applications yet. Share the application page with families who want to join."}</T></p>}
        {apps.map((a) => <AppCard key={a.id} a={a} onSave={async (next, what) => { await base.writeJson(`applications/${a.id}.json`, next); await audit(base, by, what); await load() }} onApprove={() => approve(a)} />)}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-lg font-bold"><T>{"Tenants"}</T></h2>
        <AutoApprove base={base} />
        <div className="rounded-2xl border-2 border-line bg-white p-3 text-sm">
          <b>Merry Frames</b> · <T>{"portal-owned"}</T> · Merry Farms, NivaJoyNithin
          <p className="text-muted"><T>{"Tenant #1: no limits, never billed. Its people are the portal's members."}</T></p>
        </div>
        {file.tenants.map((x) => (
          <TenantCard key={x.id} tenant={x} plans={plans} people={people?.filter((p) => p.tenant === x.id) ?? null}
            onChange={(next) => saveFile({ ...file, tenants: file.tenants.map((y) => (y.id === x.id ? next : y)) }, `changed tenant ${x.id}`)}
            onAddPerson={(email, role, password) => addPerson(x.id, email, role, password)}
            onRemovePerson={async (email) => {
              const { error } = await supabase().from("tenant_members").delete().eq("tenant", x.id).eq("email", email)
              if (error) toast(error.message, "problem"); else { await audit(base, by, `removed ${email} from ${x.id}`); await load() }
            }}
            onOpen={async () => { await audit(base, by, `opened tenant ${x.id} (support)`); setTenant(x.id); window.location.assign("/") }} />
        ))}
        <AddTenant plans={plans} taken={[TENANT1, ...file.tenants.map((x) => x.id)]} onAdd={async (tenant, owner, password) => {
          await base.writeJson(`t/${tenant.id}/channels.json`, { channels: [] })
          await saveFile({ ...file, tenants: [...file.tenants, tenant] }, `added tenant ${tenant.id} by hand`)
          if (owner) await addPerson(tenant.id, owner, "owner", password)
        }} />
      </section>

      <PlansCard plans={plans} onSave={(next) => saveFile({ ...file, plans: next }, "changed the plans")} />

      <section className="flex flex-col gap-1 rounded-2xl border-2 border-line bg-white p-3 text-sm">
        <h2 className="text-lg font-bold"><T>{"What was done (audit log)"}</T></h2>
        {log.length ? log.slice(0, 15).map((e, i) => <div key={i} className="wrap-anywhere"><span className="text-muted">{new Date(e.at).toLocaleString()} · {e.by}:</span> {e.what}</div>)
          : <p className="text-muted"><T>{"Nothing yet."}</T></p>}
      </section>
    </>
  )
}

/** Sign-ups start at once (a trial) instead of waiting for a review: signup-policy.json, read by the sign-up function
 *  (web/supabase/2026-12-05-independent-studios.sql). The portal can still pause or end any studio. */
function AutoApprove({ base }: { base: Link }) {
  const { t } = useT()
  const [on, setOn] = useState<boolean | null>(null)
  useEffect(() => {
    let gone = false
    base.readJson<{ auto_approve?: boolean }>("signup-policy.json").then((p) => { if (!gone) setOn(!!p?.auto_approve) })
    return () => { gone = true }
  }, [base])
  if (on === null) return null
  return (
    <label className="flex items-start gap-2 rounded-2xl border-2 border-line bg-white p-3 text-sm">
      <input type="checkbox" className="mt-0.5 size-5" checked={on} onChange={async (e) => {
        const next = e.target.checked
        await base.writeJson("signup-policy.json", { auto_approve: next, at: new Date().toISOString() })
        setOn(next)
      }} />
      <span><b>{t("Approve new sign-ups automatically")}</b><br />
        <span className="text-muted">{t("New studios can make and upload videos at once, on the Free plan, without waiting for you. You can still pause or end any studio here. (Needs the 5 Dec SQL, web/supabase/2026-12-05-independent-studios.sql, run once.)")}</span></span>
    </label>
  )
}

function AppCard({ a, onSave, onApprove }: { a: Application; onSave: (next: Application, what: string) => Promise<void>; onApprove: () => Promise<void> }) {
  const { t } = useT()
  const [notes, setNotes] = useState(a.notes ?? "")
  const [reply, setReply] = useState(a.reply ?? "")
  const done = a.status === "approved" || a.status === "rejected"
  const checks = a.checklist ?? {}
  const allChecked = CHECKS.every((c) => c.key === "call" || checks[c.key])
  return (
    <details open={!done} className={`rounded-2xl border-2 bg-white ${done ? "border-line opacity-75" : "border-amber-400"}`}>
      <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-2 px-3 py-2">
        <b className="wrap-anywhere">{a.channel}</b>
        <span className="text-sm text-muted">{a.owner} · {new Date(a.created).toLocaleDateString()}</span>
        <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold ${a.status === "approved" ? "bg-green-100 text-green-800" : a.status === "rejected" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>{t(STATUS_LABEL[a.status])}</span>
      </summary>
      <div className="flex flex-col gap-2 px-3 pb-3 text-sm">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          <dt className="text-muted"><T>{"Mobile"}</T></dt><dd><a href={`tel:${a.phone}`} className="text-brand underline">{a.phone}</a></dd>
          <dt className="text-muted"><T>{"Email"}</T></dt><dd className="wrap-anywhere">{a.email}</dd>
          <dt className="text-muted"><T>{"Channel"}</T></dt><dd className="wrap-anywhere">{a.handle}</dd>
          <dt className="text-muted"><T>{"Google account"}</T></dt><dd className="wrap-anywhere">{a.google}</dd>
          <dt className="text-muted"><T>{"About"}</T></dt><dd>{a.topic} · {a.language}</dd>
          <dt className="text-muted"><T>{"Samples"}</T></dt>
          <dd className="flex flex-col">{a.samples.split(/\s+/).filter((x) => /^https?:\/\//.test(x)).map((u) => <a key={u} href={u} target="_blank" rel="noreferrer" className="text-brand underline wrap-anywhere">{u}</a>)}</dd>
          {a.message && <><dt className="text-muted"><T>{"Message"}</T></dt><dd className="wrap-break-word">{a.message}</dd></>}
        </dl>
        {a.tenant && <p className="font-semibold text-green-800"><T>{"Tenant"}</T>: {a.tenant}</p>}
        {!done && (
          <>
            <fieldset className="flex flex-col gap-1">
              <legend className="font-semibold"><T>{"Review checklist"}</T></legend>
              {CHECKS.map((c) => (
                <label key={c.key} className="flex min-h-9 items-center gap-2">
                  <input type="checkbox" checked={!!checks[c.key]} className="size-5"
                    onChange={(e) => onSave({ ...a, status: a.status === "applied" ? "review" : a.status, checklist: { ...checks, [c.key]: e.target.checked } }, `checklist ${c.key} on ${a.id}`)} />
                  {t(c.label)}
                </label>
              ))}
            </fieldset>
            <label className="block"><span className="font-semibold"><T>{"Notes (only the portal sees these)"}</T></span>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (a.notes ?? "") && onSave({ ...a, notes }, `notes on ${a.id}`)} className="mt-1 w-full rounded-xl border border-line px-2 py-1" /></label>
            <label className="block"><span className="font-semibold"><T>{"Reply to the applicant (needed to reject or ask for more)"}</T></span>
              <textarea rows={2} value={reply} onChange={(e) => setReply(e.target.value)} className="mt-1 w-full rounded-xl border border-line px-2 py-1" /></label>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!allChecked} onClick={onApprove} className="rounded-xl bg-green-700 px-3 py-2 font-semibold text-white disabled:opacity-40"><T>{"Approve"}</T></button>
              <button type="button" disabled={!reply.trim()} onClick={() => onSave({ ...a, status: "more", reply }, `asked ${a.id} for more details`)} className="rounded-xl border-2 border-line px-3 py-2 font-semibold disabled:opacity-40"><T>{"Ask for more details"}</T></button>
              <button type="button" onClick={() => onSave({ ...a, status: "hold", reply }, `put ${a.id} on hold`)} className="rounded-xl border-2 border-line px-3 py-2 font-semibold"><T>{"On hold"}</T></button>
              <button type="button" disabled={!reply.trim()} onClick={() => onSave({ ...a, status: "rejected", reply, decided: new Date().toISOString() }, `rejected ${a.id}`)} className="rounded-xl border-2 border-red-300 px-3 py-2 font-semibold text-red-700 disabled:opacity-40"><T>{"Reject"}</T></button>
            </div>
            {!allChecked && <p className="text-xs text-muted"><T>{"Approve unlocks when the contact, channel and samples checks are ticked."}</T></p>}
          </>
        )}
        {a.reply && done && <p className="text-muted">{a.reply}</p>}
      </div>
    </details>
  )
}

function TenantCard({ tenant, plans, people, onChange, onAddPerson, onRemovePerson, onOpen }: {
  tenant: Tenant; plans: Plan[]; people: Person[] | null
  onChange: (t: Tenant) => Promise<void>; onAddPerson: (email: string, role: Person["role"], password: string) => Promise<boolean>
  onRemovePerson: (email: string) => Promise<void>; onOpen: () => Promise<void>
}) {
  const { t } = useT()
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<Person["role"]>("editor")
  const [password, setPassword] = useState("")
  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <b className="mr-auto text-base wrap-anywhere">{tenant.name} <span className="font-normal text-muted">({tenant.id})</span>{tenant.signed_up && <span className="ml-1 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800">{t("signed up")}</span>}</b>
        {tenant.status === "review" && (
          <button type="button" onClick={() => onChange({ ...tenant, status: "trial" })} className="rounded-lg bg-green-700 px-2.5 py-1 font-semibold text-white"><T>{"Approve"}</T></button>
        )}
        <button type="button" onClick={onOpen} className="rounded-lg border-2 border-brand px-2.5 py-1 font-semibold text-brand"><T>{"Open"}</T></button>
      </div>
      {tenant.status === "review" && (
        <p className="rounded-lg bg-amber-50 p-2 text-amber-900"><T>{"Waiting for your review: they can sign in, add clips and connect their channel. Approve to let the laptops make and upload their videos (Open shows what they have set up)."}</T></p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Sel label={t("Status")} value={tenant.status} options={["review", "trial", "active", "paused", "ended"]} onChange={(v) => onChange({ ...tenant, status: v as Tenant["status"] })} />
        <label className="block"><span className="font-semibold">{t("Plan")}</span>
          <select value={tenant.plan ?? "free"} onChange={(e) => onChange({ ...tenant, plan: e.target.value })} className="mt-1 w-full rounded-lg border border-line bg-white px-1 py-1.5">
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
      </div>
      <ExtrasCard tenant={tenant} plan={plans.find((p) => p.id === (tenant.plan ?? "free")) ?? plans[0]} onChange={onChange} />
      <YoutubeAccess tenantId={tenant.id} />
      <p className="text-xs text-muted"><T>{"Art for its channels (logo, opening and ending, frames): More → Art library, whatever its plan."}</T></p>
      <div>
        <b><T>{"People"}</T></b>
        {people === null ? <p className="text-muted"><T>{"Shown after tonight's tenant SQL (and on the online app)."}</T></p> : (
          <ul>{people.map((p) => (
            <li key={p.email} className="flex items-center gap-2"><span className="flex-1 wrap-anywhere">{p.email} · {t(p.role)}</span>
              <button type="button" aria-label={t("Remove")} onClick={() => onRemovePerson(p.email)} className="p-1 text-red-700"><Trash2 className="size-4" aria-hidden /></button></li>
          ))}</ul>
        )}
        <form className="mt-1 flex flex-wrap gap-1" onSubmit={async (e) => { e.preventDefault(); if (await onAddPerson(email, role, password)) { setEmail(""); setPassword("") } }}>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("Email")} className="min-w-0 flex-1 rounded-lg border border-line px-2 py-1" />
          <select value={role} onChange={(e) => setRole(e.target.value as Person["role"])} className="rounded-lg border border-line bg-white px-1">
            {(["owner", "editor", "viewer"] as const).map((r) => <option key={r} value={r}>{t(r)}</option>)}
          </select>
          <button type="submit" className="rounded-lg bg-brand px-2.5 font-semibold text-white"><Plus className="size-4" aria-label={t("Add")} /></button>
          <input type="text" minLength={MIN_PASSWORD} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off"
            placeholder={t("First password (makes their login)")} className="w-full rounded-lg border border-line px-2 py-1" />
        </form>
      </div>
    </section>
  )
}

/** What this studio gets: its plan, and anything granted beyond it (empty = as the plan says). */
function ExtrasCard({ tenant, plan, onChange }: { tenant: Tenant; plan: Plan; onChange: (t: Tenant) => Promise<void> }) {
  const { t } = useT()
  const [draft, setDraft] = useState<Extras | null>(null)
  const x = draft ?? tenant.extras ?? {}
  const set = (patch: Partial<Extras>) => setDraft({ ...x, ...patch })
  const num = (v: string) => (v === "" ? undefined : Number(v))
  const tri = (v?: boolean) => (v === undefined ? "plan" : v ? "yes" : "no")
  const fromTri = (v: string) => (v === "plan" ? undefined : v === "yes")
  const granted = Object.entries(tenant.extras ?? {}).filter(([k, v]) => k !== "note" && v !== undefined).length
  return (
    <details className="rounded-lg bg-cream p-2">
      <summary className="cursor-pointer font-semibold">{t("What it gets")}{granted ? ` · ${t("{n} extra(s) granted", { n: granted })}` : ""}</summary>
      <div className="mt-2 flex flex-col gap-2">
        <PlanFacts plan={effectivePlan(plan, tenant.extras)} compact />
        <p className="font-semibold"><T>{"Grant beyond the plan (empty = as the plan says)"}</T></p>
        <div className="grid grid-cols-3 gap-2">
          <Num label="Videos a month" value={x.videos_month} onChange={(v) => set({ videos_month: num(v) })} />
          <Num label="Channels" value={x.channels} onChange={(v) => set({ channels: num(v) })} />
          <Num label="Online space (MB)" value={x.online_mb} onChange={(v) => set({ online_mb: num(v) })} />
        </div>
        <Sel label={t("Claude by itself")} value={tri(x.claude)} options={["plan", "yes", "no"]} onChange={(v) => set({ claude: fromTri(v) })} />
        <label className="block"><span className="font-semibold">{t("Why (only you see this)")}</span>
          <input value={x.note ?? ""} onChange={(e) => set({ note: e.target.value || undefined })} className="mt-1 w-full rounded-lg border border-line px-2 py-1" /></label>
        <button type="button" disabled={!draft} onClick={async () => { await onChange({ ...tenant, extras: draft ?? undefined }); setDraft(null) }}
          className="self-start rounded-lg bg-brand px-3 py-1.5 font-semibold text-white disabled:opacity-40"><T>{"Save what it gets"}</T></button>
      </div>
    </details>
  )
}

function AddTenant({ plans, taken, onAdd }: { plans: Plan[]; taken: string[]; onAdd: (t: Tenant, owner: string, password: string) => Promise<void> }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [owner, setOwner] = useState("")
  const [password, setPassword] = useState("")
  const [plan, setPlan] = useState("free")
  const id = slug(name)
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line font-semibold text-brand"><Plus className="size-5" aria-hidden /> <T>{"Add a tenant by hand"}</T></button>
  return (
    <form className="flex flex-col gap-2 rounded-2xl border-2 border-brand bg-white p-3 text-sm" onSubmit={async (e) => {
      e.preventDefault()
      await onAdd({ id, name: name.trim(), status: "trial", plan, laptops: "portal", owners: owner ? [owner.trim().toLowerCase()] : [], created: new Date().toISOString() }, owner, password)
      setOpen(false); setName(""); setOwner(""); setPassword("")
    }}>
      <label><span className="font-semibold"><T>{"Name (family or channel)"}</T></span><input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-2 py-1.5" /></label>
      <label><span className="font-semibold"><T>{"Owner's email"}</T></span><input type="email" value={owner} onChange={(e) => setOwner(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-2 py-1.5" /></label>
      {owner && (
        <label><span className="font-semibold"><T>{"Owner's first password"}</T></span>
          <input type="text" minLength={MIN_PASSWORD} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" className="mt-1 w-full rounded-lg border border-line px-2 py-1.5" />
          <span className="text-xs text-muted"><T>{"Makes their login, so they sign in as themselves and see only their studio. Leave empty if they already have one."}</T></span></label>
      )}
      <Sel label={t("Plan")} value={plan} options={plans.map((p) => p.id)} onChange={setPlan} />
      {name && <p className="text-xs text-muted">{t("Its id")}: <code>{id}</code>{taken.includes(id) && <b className="text-red-700"> · {t("already used")}</b>}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={!name.trim() || taken.includes(id)} className="flex-1 rounded-lg bg-brand py-2 font-semibold text-white disabled:opacity-40"><T>{"Add"}</T></button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border-2 border-line px-3 font-semibold"><T>{"Cancel"}</T></button>
      </div>
    </form>
  )
}

function PlansCard({ plans, onSave }: { plans: Plan[]; onSave: (p: Plan[]) => Promise<void> }) {
  const { t } = useT()
  const [draft, setDraft] = useState<Plan[] | null>(null)
  const list = draft ?? plans
  const set = (i: number, patch: Partial<Plan>) => setDraft(list.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  const num = (v: string) => (v === "" ? undefined : Number(v))
  const ART = [["logo", "Logo"], ["animations", "Opening and ending"], ["frames", "Frames"]] as const
  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-3 text-sm">
      <h2 className="text-lg font-bold"><T>{"Plans: what each includes"}</T></h2>
      <p className="text-muted"><T>{"Each studio gets its plan; on its card you can grant it more. The procedure is in docs/tenant-plans.md."}</T></p>
      {list.filter((p) => p.id !== "portal").map((p) => {
        const i = list.indexOf(p)
        return (
          <details key={p.id} className="rounded-xl bg-cream p-2">
            <summary className="cursor-pointer font-bold">{p.name} <span className="font-normal text-muted">· {p.price || t("price not set")}</span></summary>
            <div className="mt-2 flex flex-col gap-2">
              <PlanFacts plan={p} compact />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Text label="Name" value={p.name} onChange={(v) => set(i, { name: v })} />
                <Text label="Price" value={p.price ?? ""} onChange={(v) => set(i, { price: v })} />
                <Text label="Who it is for" value={p.summary ?? ""} onChange={(v) => set(i, { summary: v })} />
                <Num label="Videos a month" value={p.videos_month} onChange={(v) => set(i, { videos_month: num(v) })} />
                <Num label="Channels" value={p.channels} onChange={(v) => set(i, { channels: num(v) })} />
                <Num label="Online space (MB)" value={p.online_mb} onChange={(v) => set(i, { online_mb: num(v) })} />
                <Text label="Support" value={p.support ?? ""} onChange={(v) => set(i, { support: v })} />
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <Tick label="Claude by itself" on={!!p.claude} onChange={(v) => set(i, { claude: v })} />
                <Tick label="YouTube uploads with Merry Frames' Google Cloud" on={!!p.youtube_uploads} onChange={(v) => set(i, { youtube_uploads: v })} />
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1"><span className="font-semibold"><T>{"Art included"}</T>:</span>
                {ART.map(([k, label]) => (
                  <Tick key={k} label={label} on={!!p.art?.includes(k)} onChange={(v) => set(i, { art: v ? [...(p.art ?? []), k] : (p.art ?? []).filter((a) => a !== k) })} />
                ))}
              </div>
            </div>
          </details>
        )
      })}
      <div className="flex gap-2">
        <button type="button" onClick={() => setDraft([...list, { id: `plan${list.length + 1}`, v: 2, name: "New plan", videos_month: 20, channels: 2, online_mb: 200 }])} className="rounded-lg border-2 border-line px-3 py-1.5 font-semibold"><T>{"Add a plan"}</T></button>
        <button type="button" disabled={!draft} onClick={async () => { await onSave(list); setDraft(null) }} className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white disabled:opacity-40"><T>{"Save plans"}</T></button>
      </div>
      <p className="text-xs text-muted"><T>{"Empty means no limit. Changing a plan changes it for every studio on it."}</T></p>
    </section>
  )
}

function Text({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const { t } = useT()
  return (
    <label className="block"><span className="font-semibold">{t(label)}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-2 py-1" /></label>
  )
}

function Tick({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  const { t } = useT()
  return <label className="flex items-center gap-2"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="size-5" />{t(label)}</label>
}

function Sel({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  const { t } = useT()
  return (
    <label className="block"><span className="font-semibold">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-white px-1 py-1.5">
        {options.map((o) => <option key={o} value={o}>{t(o)}</option>)}
      </select></label>
  )
}

function Num({ label, value, onChange }: { label: string; value?: number; onChange: (v: string) => void }) {
  const { t } = useT()
  return (
    <label className="block"><span className="font-semibold">{t(label)}</span>
      <input type="number" min={0} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-2 py-1" /></label>
  )
}
