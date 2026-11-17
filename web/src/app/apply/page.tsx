"use client"
/* Apply: a family or creator asks to make their YouTube channel's videos with Merry Frames Studio (the Farm For You
 * sign-up pattern, docs/channel-onboarding-plan.md §2). Open to everyone, no sign-in: the application is added to
 * applications/<id>.json, which only the portal can read; the portal reviews it on the Tenants page. */
import { CheckCircle2 } from "lucide-react"
import { useState } from "react"
import { localLink } from "@/lib/link-local"
import { supabase } from "@/lib/link-supabase"
import { LanguageSwitch } from "@/components/shell"
import { AGREEMENT_VERSION, type Application } from "@/lib/applications"
import { T, useT } from "@/lib/i18n"


const TOPICS = ["Farm", "Family", "Cooking", "Travel", "Village life", "Animals", "Other"]

export default function ApplyPage() {
  const { t, lang } = useT()
  const [f, setF] = useState({ owner: "", phone: "", email: "", channel: "", handle: "", google: "", language: "Tamil", topic: "Farm", samples: "", message: "" })
  const [agree, setAgree] = useState({ terms: false, content: false })
  const [state, setState] = useState<"" | "sending" | "sent">("")
  const [error, setError] = useState("")
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v })

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setState("sending")
    setError("")
    const id = `${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random().toString(36).slice(2, 8)}`
    const data: Application = {
      id, ...f, owner: f.owner.trim(), email: f.email.trim().toLowerCase(), google: f.google.trim().toLowerCase(),
      plan: "free", agreement: AGREEMENT_VERSION, agreed_at: new Date().toISOString(), created: new Date().toISOString(),
      status: "applied", language: f.language,
    }
    try {
      const mode = (await (await fetch("/api/mode")).json()).link
      if (mode === "local") await localLink.writeJson(`applications/${id}.json`, data)
      else {
        const { error: err } = await supabase().from("kv").insert({ name: `applications/${id}.json`, data })
        if (err) throw new Error(err.message)
      }
      setState("sent")
    } catch (err) {
      setError((err as Error).message)
      setState("")
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-4 py-6" lang={lang}>
      <header className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-192.png" alt="" className="size-11 rounded-xl border border-line" />
          <b className="text-lg">Merry Frames Studio</b>
        </span>
        <LanguageSwitch />
      </header>

      {state === "sent" ? (
        <section className="flex flex-col items-center gap-3 rounded-2xl border-2 border-green-600 bg-white p-6 text-center">
          <CheckCircle2 className="size-12 text-green-700" aria-hidden />
          <h1 className="text-2xl font-bold"><T>{"Thank you! Your application is in."}</T></h1>
          <p><T>{"We will look at your channel and samples, and call or write to you within a few days."}</T></p>
        </section>
      ) : (
        <form onSubmit={send} className="flex flex-col gap-4">
          <section className="rounded-2xl bg-brand-soft p-4">
            <h1 className="text-2xl font-bold"><T>{"Make your channel's videos with us"}</T></h1>
            <p className="mt-1"><T>{"Film on your phone; the studio trims, cleans, adds Tamil voice, music and thumbnails, and uploads to your YouTube channel. Free to start."}</T></p>
          </section>

          <Group title={t("You")}>
            <Field label={t("Your name")} value={f.owner} onChange={(v) => set("owner", v)} required />
            <Field label={t("Mobile number")} value={f.phone} onChange={(v) => set("phone", v)} type="tel" required pattern="[0-9+ ]{10,15}" />
            <Field label={t("Email")} value={f.email} onChange={(v) => set("email", v)} type="email" required />
          </Group>

          <Group title={t("Your channel")}>
            <Field label={t("Channel name")} value={f.channel} onChange={(v) => set("channel", v)} required />
            <Field label={t("Channel link or handle (e.g. @MyChannel)")} value={f.handle} onChange={(v) => set("handle", v)} required />
            <Field label={t("The Google account that owns the channel")} value={f.google} onChange={(v) => set("google", v)} type="email" required />
            <div className="grid grid-cols-2 gap-2">
              <Choice label={t("Language")} value={f.language} options={["Tamil", "English", "Tamil and English", "Other"]} onChange={(v) => set("language", v)} />
              <Choice label={t("About")} value={f.topic} options={TOPICS} onChange={(v) => set("topic", v)} />
            </div>
            <label className="block">
              <span className="text-sm font-semibold"><T>{"Links to 2 or 3 of your videos (YouTube, Google Drive …)"}</T></span>
              <textarea required rows={3} value={f.samples} onChange={(e) => set("samples", e.target.value)} className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
            </label>
            <label className="block">
              <span className="text-sm font-semibold"><T>{"Anything else (optional)"}</T></span>
              <textarea rows={2} value={f.message} onChange={(e) => set("message", e.target.value)} className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
            </label>
          </Group>

          <Group title={t("Our rules")}>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li><T>{"Only your own footage; music only from free libraries the studio offers."}</T></li>
              <li><T>{"No harm to animals or children, no unsafe acts, no misleading health or money claims."}</T></li>
              <li><T>{"Children's full names, school or home address are never shown."}</T></li>
              <li><T>{"YouTube's Community Guidelines apply; the studio may hold a video for review."}</T></li>
            </ul>
            <Check checked={agree.terms} onChange={(v) => setAgree({ ...agree, terms: v })} label={t("I agree to the creator agreement")} />
            <Check checked={agree.content} onChange={(v) => setAgree({ ...agree, content: v })} label={t("I agree to follow the content rules above")} />
          </Group>

          {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{t("Could not send")}: {error}</p>}
          <button type="submit" disabled={state === "sending" || !agree.terms || !agree.content}
            className="min-h-14 rounded-2xl bg-brand px-4 text-lg font-bold text-white disabled:opacity-40">
            {state === "sending" ? t("Sending…") : t("Send my application")}
          </button>
          <p className="text-center text-xs text-muted"><T>{"We only use these details to review your application and to contact you."}</T></p>
        </form>
      )}
    </div>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-4"><h2 className="text-lg font-bold">{title}</h2>{children}</section>
}

function Field({ label, value, onChange, type = "text", required, pattern }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean; pattern?: string
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <input type={type} value={value} required={required} pattern={pattern} onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
    </label>
  )
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  const { t } = useT()
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-xl border border-line bg-white px-2 py-2">
        {options.map((o) => <option key={o} value={o}>{t(o)}</option>)}
      </select>
    </label>
  )
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-3 font-semibold">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-6 shrink-0" />{label}
    </label>
  )
}
