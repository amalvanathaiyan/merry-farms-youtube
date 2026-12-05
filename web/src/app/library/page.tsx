"use client"
/* Art library (Merry Frames' admins only): the logos, opening and ending animations and top and bottom frames that
 * Merry Frames makes (packs, tools/artlib.py). Nothing reaches a studio until an admin gives it here, part by part,
 * to one of the studio's channels; taking a part away removes it from the studio too. Studios ask from Channels
 * (art-request.json in their space); their requests are listed first. A portal laptop copies the given parts. */
import { Check, Gift, Play, Trash2 } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { useApp } from "@/lib/app-context"
import { giveArtNow } from "@/lib/art-give"
import { ART_PARTS, PART_LABEL, type ArtGrant, type ArtPart, type ArtRequests, type LibraryPack } from "@/lib/art"
import type { Channel } from "@/lib/channels"
import { T, useT } from "@/lib/i18n"
import type { Link } from "@/lib/link"
import { newJob } from "@/lib/link"
import { prefixLink, TENANT1, type TenantsFile } from "@/lib/tenant"

interface Studio { id: string; name: string; channels: Channel[]; requests: ArtRequests }

const when = (iso?: string) => (iso ? new Date(iso).toLocaleDateString() : "")

export default function ArtLibraryPage() {
  const { base, portalAdmin, user } = useApp()
  const toast = useToast()
  const { t } = useT()
  const [packs, setPacks] = useState<LibraryPack[] | null>(null)
  const [grants, setGrants] = useState<ArtGrant[]>([])
  const [studios, setStudios] = useState<Studio[]>([])
  const [previews, setPreviews] = useState<Record<string, string>>({})
  const [form, setForm] = useState<{ pack: string; tenant: string; channel: string; parts: ArtPart[] } | null>(null)

  const load = useCallback(async () => {
    if (!base) return
    const lib = (await base.readJson<{ packs: LibraryPack[] }>("art-library.json"))?.packs ?? []
    setPacks(lib)
    setGrants((await base.readJson<{ grants: ArtGrant[] }>("art-grants.json"))?.grants ?? [])
    const tf = (await base.readJson<TenantsFile>("tenants.json")) ?? { tenants: [] }
    const list = await Promise.all(tf.tenants.filter((x) => x.id !== TENANT1).map(async (x): Promise<Studio> => {
      const view = prefixLink(base, x.id)
      return {
        id: x.id, name: x.name,
        channels: (await view.readJson<{ channels: Channel[] }>("channels.json"))?.channels ?? [],
        requests: (await view.readJson<ArtRequests>("art-request.json")) ?? { requests: [] },
      }
    }))
    setStudios(list)
    const urls: Record<string, string> = {}
    await Promise.all(lib.filter((p) => p.preview).map(async (p) => { urls[p.id] = await base.fileUrl(p.preview!).catch(() => "") }))
    setPreviews(urls)
  }, [base])
  useEffect(() => {
    const first = setTimeout(load, 0)
    return () => clearTimeout(first)
  }, [load])

  if (!base || !portalAdmin) return <p className="text-muted"><T>{"Only the portal's admins can see this page."}</T></p>

  const saveGrants = async (next: ArtGrant[], tenant: string, given: boolean) => {
    await base.writeJson("art-grants.json", { grants: next })
    setGrants(next)
    // copied to the studio right now from the app (no laptop needed); the project laptop's job is the safety net
    let now: number | null = null
    try { now = await giveArtNow(base, tenant, next, packs ?? []) } catch (e) { toast((e as Error).message, "problem") }
    await newJob(base, "_app", "art_deliver")
    toast(t(now !== null ? (given ? "Given: the studio has it now" : "Taken away")
      : (given ? "Given: a Merry Frames laptop copies it to the studio in a few minutes" : "Taken away")))
  }
  const give = async (g: ArtGrant) => {
    const rest = grants.filter((x) => !(x.tenant === g.tenant && x.channel === g.channel))
    await saveGrants(g.parts.length ? [...rest, { ...g, by: user ?? "portal", at: new Date().toISOString() }] : rest,
      g.tenant, g.parts.length > 0)
    // the studio's open requests for that channel are answered
    const s = studios.find((x) => x.id === g.tenant)
    if (s?.requests.requests.some((r) => r.channel === g.channel && !r.done)) {
      await markDone(base, s, g.channel)
      await load()
    }
  }

  const studioName = (id: string) => studios.find((s) => s.id === id)?.name ?? id
  const channelName = (tenant: string, ch: string) => studios.find((s) => s.id === tenant)?.channels.find((c) => c.id === ch)?.name ?? ch
  const givable = (packs ?? []).filter((x) => !x.own)
  const open = studios.flatMap((s) => s.requests.requests.filter((r) => !r.done).map((r) => ({ s, r })))

  return (
    <>
      <SectionHeader section="library" back={{ href: "/more", label: "More" }} />
      <p className="rounded-2xl bg-brand-soft p-3 text-sm">
        <T>{"A studio gets a logo, animations or frames only when you give them here, to one of its channels. Take a part away and it goes from the studio's videos too."}</T>
      </p>

      {open.length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4">
          <h2 className="font-bold"><T>{"Asked for"}</T></h2>
          {open.map(({ s, r }, i) => (
            <div key={i} className="flex flex-col gap-1 rounded-xl bg-white p-3 text-sm">
              <div><b>{s.name}</b> · {channelName(s.id, r.channel)} · {when(r.at)}</div>
              <div>{r.parts.map((p) => t(PART_LABEL[p])).join(", ")}</div>
              {r.note && <div className="text-muted wrap-anywhere">“{r.note}”</div>}
              <div className="flex flex-wrap gap-2 pt-1">
                {givable.length ? (
                  <button type="button" onClick={() => setForm({ pack: givable[0].id, tenant: s.id, channel: r.channel, parts: r.parts })}
                    className="flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 font-semibold text-white"><Gift className="size-4" aria-hidden /> <T>{"Give"}</T></button>
                ) : null}
                <button type="button" onClick={async () => { await markDone(base, s, r.channel); await load() }}
                  className="flex items-center gap-1 rounded-lg border-2 border-line px-3 py-1.5 font-semibold"><Check className="size-4" aria-hidden /> <T>{"Mark as answered"}</T></button>
              </div>
            </div>
          ))}
        </section>
      )}

      {packs === null && <p className="text-muted"><T>{"Loading…"}</T></p>}
      {packs?.length === 0 && (
        <p className="rounded-2xl bg-white p-4 text-sm text-muted"><T>{"No packs yet. A Merry Frames laptop lists the packs it has (folders with pack.json) once a day and whenever art is given."}</T></p>
      )}

      {[...givable, ...(packs ?? []).filter((x) => x.own)].map((p) => {
        const mine = grants.filter((g) => g.pack === p.id)
        return (
          <section key={p.id} className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-4">
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold wrap-anywhere">{p.name}
              {p.own && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand"><T>{"Merry Frames' own: not given to studios"}</T></span>}</h2>
            {previews[p.id] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previews[p.id]} alt="" className="w-full rounded-xl border border-line bg-cream object-contain" />
            )}
            {p.media && <PackMedia base={base} media={p.media} />}
            <p className="text-sm text-muted">{ART_PARTS.filter((x) => p.parts[x]?.length).map((x) => t(PART_LABEL[x])).join(" · ")}</p>

            {p.own ? (
              <p className="text-sm text-muted"><T>{"This is one of Merry Frames' own channels: its art is made and changed in the Art studio and is never given to a studio."}</T></p>
            ) : <>
            <h3 className="font-semibold"><T>{"Given to"}</T></h3>
            {mine.length === 0 && <p className="text-sm text-muted"><T>{"Nobody yet."}</T></p>}
            {mine.map((g) => (
              <div key={`${g.tenant}/${g.channel}`} className="flex flex-col gap-2 rounded-xl border border-line p-3 text-sm">
                <div><b>{studioName(g.tenant)}</b> · {channelName(g.tenant, g.channel)}{g.at ? ` · ${when(g.at)}` : ""}</div>
                <PartBoxes parts={g.parts} available={p} onChange={(parts) => give({ ...g, parts })} />
                <button type="button" onClick={() => give({ ...g, parts: [] })}
                  className="flex items-center gap-1 self-start rounded-lg border-2 border-red-200 px-3 py-1.5 font-semibold text-red-700"><Trash2 className="size-4" aria-hidden /> <T>{"Take all away"}</T></button>
              </div>
            ))}

            {form?.pack === p.id ? (
              <GiveForm pack={p} studios={studios} value={form} onChange={setForm} onCancel={() => setForm(null)}
                onGive={async () => { await give({ tenant: form.tenant, channel: form.channel, pack: p.id, parts: form.parts }); setForm(null) }} />
            ) : (
              <button type="button" onClick={() => setForm({ pack: p.id, tenant: studios[0]?.id ?? "", channel: studios[0]?.channels[0]?.id ?? "", parts: [...ART_PARTS].filter((x) => p.parts[x]?.length) })}
                disabled={!studios.length}
                className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-4 font-semibold text-white disabled:opacity-40">
                <Gift className="size-5" aria-hidden /> <T>{"Give to a channel"}</T></button>
            )}
            </>}
          </section>
        )
      })}
    </>
  )
}

async function markDone(base: Link, s: Studio, channel: string) {
  const view = prefixLink(base, s.id)
  const cur = (await view.readJson<ArtRequests>("art-request.json")) ?? { requests: [] }
  const at = new Date().toISOString()
  await view.writeJson("art-request.json", { requests: cur.requests.map((r) => (r.channel === channel && !r.done ? { ...r, done: at } : r)) })
}

function PartBoxes({ parts, available, onChange }: { parts: ArtPart[]; available: LibraryPack; onChange: (p: ArtPart[]) => void }) {
  const { t } = useT()
  return (
    <div className="flex flex-col gap-1">
      {ART_PARTS.filter((x) => available.parts[x]?.length).map((x) => (
        <label key={x} className="flex min-h-9 items-center gap-2">
          <input type="checkbox" className="size-5" checked={parts.includes(x)}
            onChange={(e) => onChange(e.target.checked ? [...parts, x] : parts.filter((y) => y !== x))} />
          {t(PART_LABEL[x])}
        </label>
      ))}
    </div>
  )
}

function GiveForm({ pack, studios, value, onChange, onGive, onCancel }: {
  pack: LibraryPack; studios: Studio[]; value: { pack: string; tenant: string; channel: string; parts: ArtPart[] }
  onChange: (v: { pack: string; tenant: string; channel: string; parts: ArtPart[] }) => void; onGive: () => Promise<void>; onCancel: () => void
}) {
  const { t } = useT()
  const [busy, setBusy] = useState(false)
  const studio = studios.find((s) => s.id === value.tenant)
  return (
    <div className="flex flex-col gap-2 rounded-xl border-2 border-brand p-3 text-sm">
      <label className="flex flex-col gap-1"><span className="font-semibold"><T>{"Studio"}</T></span>
        <select value={value.tenant} onChange={(e) => onChange({ ...value, tenant: e.target.value, channel: studios.find((s) => s.id === e.target.value)?.channels[0]?.id ?? "" })}
          className="rounded-xl border border-line px-3 py-2">
          {studios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select></label>
      <label className="flex flex-col gap-1"><span className="font-semibold"><T>{"Channel"}</T></span>
        <select value={value.channel} onChange={(e) => onChange({ ...value, channel: e.target.value })} className="rounded-xl border border-line px-3 py-2">
          {(studio?.channels ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
      {studio && !studio.channels.length && <p className="text-amber-800"><T>{"This studio has no channel yet: it adds one in More → Channels."}</T></p>}
      <PartBoxes parts={value.parts} available={pack} onChange={(parts) => onChange({ ...value, parts })} />
      <div className="flex gap-2">
        <button type="button" disabled={busy || !value.channel || !value.parts.length} onClick={async () => { setBusy(true); try { await onGive() } finally { setBusy(false) } }}
          className="flex-1 rounded-xl bg-brand py-2.5 font-semibold text-white disabled:opacity-40">{t("Give")}</button>
        <button type="button" onClick={onCancel} className="rounded-xl border-2 border-line px-4 py-2.5 font-semibold"><T>Cancel</T></button>
      </div>
    </div>
  )
}

const MEDIA: [string, string, boolean][] = [["sample-long", "Sample video", false], ["sample-short", "Sample Short", true],
  ["opening", "Opening", false], ["ending", "Ending", false], ["short-badge", "Shorts badge", true]]

/** Play a pack's previews with their sound: sample videos made from a real clip, and each animation. */
function PackMedia({ base, media }: { base: Link; media: Record<string, { file: string; sha?: string }> }) {
  const { t } = useT()
  const [on, setOn] = useState("")
  const [url, setUrl] = useState("")
  const play = async (key: string) => {
    setOn(key)
    setUrl("")
    setUrl(await base.fileUrl(media[key].file).catch(() => ""))
  }
  const upright = MEDIA.find(([k]) => k === on)?.[2]
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {MEDIA.filter(([k]) => media[k]).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={on === k} onClick={() => play(k)}
            className={`flex min-h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold ${on === k ? "bg-brand text-white" : "border-2 border-line bg-white"}`}>
            <Play className="size-4" aria-hidden /> {t(label)}</button>
        ))}
      </div>
      {on && (url
        ? <video key={url} src={url} controls autoPlay playsInline className={`mx-auto rounded-xl bg-black ${upright ? "max-h-[60vh]" : "w-full"}`} />
        : <div className="flex aspect-video items-center justify-center rounded-xl bg-ink text-sm text-white/80"><T>{"Loading the video…"}</T></div>)}
    </div>
  )
}
