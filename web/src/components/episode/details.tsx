"use client"
/* What YouTube will show, and how the long video opens: titles, the batch day, a thumbnail chosen from three, the
 * hook and the name strap, a description and tags per channel ("Fill in automatically" from templates, no AI).
 * Saved into the edit (edit.json); a rebuild draws titles and day on the thumbnails. */
import { CutoutCard } from "@/components/episode/cutout"
import { Wand2 } from "lucide-react"
import { T } from "@/lib/i18n"
import { useEffect, useState } from "react"
import { useToast } from "@/components/toast"
import { Button, Card } from "@/components/ui"
import { useJson, useLink } from "@/lib/app-context"
import { useT } from "@/lib/i18n"
import { useChannels } from "@/lib/channels"
import { trackName, useMusic } from "@/lib/music"
import { FreeMusic } from "@/components/free-music"
import { describe, footer, tagsFor, type Chapter } from "@/lib/packaging"
import { newJob } from "@/lib/link"
import { TamilText } from "@/components/tamil-text"
import type { Build, Edit, EpisodeInfo } from "@/lib/types"

type Fields = Pick<Edit, "title" | "description" | "tags" | "day" | "hook" | "strap" | "thumbnail" | "music" | "channel" | "bumpers" | "music_idea">
const KEYS: (keyof Fields)[] = ["title", "description", "tags", "day", "hook", "strap", "thumbnail", "music", "channel", "bumpers", "music_idea"]
interface Art { channels: Record<string, Record<string, { file: string }>> }

export function DetailsCard({ id }: { id: string }) {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const name = `episodes/${id}/edit.json`
  const [saved, reload, loading] = useJson<Edit>(name)
  const [info] = useJson<EpisodeInfo>(`episodes/${id}/episode.json`)
  const [chapters] = useJson<Chapter[]>(`episodes/${id}/chapters.json`)
  const [build] = useJson<Build>(`episodes/${id}/build.json`)
  const [draft, setDraft] = useState<Fields | null>(null)
  const [allChannels] = useChannels()
  const [tracks] = useMusic()
  const [credits] = useJson<Record<string, { credit?: string }>>("music-credits.json")
  const [art] = useJson<Art>("art.json")
  const [busy, setBusy] = useState(false)
  const d: Fields = draft ?? Object.fromEntries(KEYS.map((k) => [k, saved?.[k]])) as Fields
  const set = (patch: Partial<Fields>) => setDraft({ ...d, ...patch })
  const isShortOnly = !!saved?.short && !saved?.long

  const mine = allChannels.filter((c) => !info?.channels?.length || info.channels.includes(c.id))
  const fill = () => {
    if (!saved || !info) return
    const edit = { ...saved, ...d }
    set({
      description: Object.fromEntries(mine.map((c) => {
        const text = describe(c, allChannels, edit, info, chapters ?? [], isShortOnly)
        const credit = edit.music?.track ? credits?.[edit.music.track]?.credit : ""
        return [c.id, credit ? text.replace(/\n\n(© .*)$/, `\n\n🎵 Music: ${credit}\n\n$1`) : text]
      })),
      tags: [...new Set(mine.flatMap((c) => tagsFor(c, edit, info)))].slice(0, 30),
    })
    toast("Filled in: check and save", "info")
  }

  if (loading) return <p className="text-muted"><T>{"Loading…"}</T></p>
  return (
    <>
      <Card title="Titles and day">
        <div className="space-y-3">
          <label className="mt-2 block"><span className="text-sm font-semibold">{t("Title in Tamil (on the thumbnail)")}</span>
            <TamilText value={d.title?.ta ?? ""} onChange={(v) => set({ title: { ...d.title, ta: v } })} className="mt-1" /></label>
          <Field label="Title in English" value={d.title?.en ?? ""} onChange={(v) => set({ title: { ...d.title, en: v } })} />
          <label className="block">
            <span className="text-sm font-semibold"><T>{"Batch day (badge on the thumbnail, \"நாள் 10\")"}</T></span>
            <input type="number" min={1} value={d.day ?? ""} onChange={(e) => set({ day: e.target.value ? Number(e.target.value) : undefined })}
              className="mt-1 w-28 rounded-xl border border-line px-3 py-2" />
          </label>
        </div>
      </Card>

      {mine.map((c) => {
        const own = d.channel?.[c.id] ?? {}
        const setOwn = (patch: NonNullable<Edit["channel"]>[string]) => set({ channel: { ...d.channel, [c.id]: { ...own, ...patch } } })
        return (
          <Card key={c.id} title={`${t("On")} ${c.name}`}>
            <p className="text-sm text-muted"><T>{"Its own title and thumbnail on this channel. Empty: the titles above."}</T></p>
            <label className="mt-2 block"><span className="text-sm font-semibold">{t("Title in Tamil")}</span>
              <TamilText value={own.title?.ta ?? ""} placeholder={d.title?.ta} onChange={(v) => setOwn({ title: { ...own.title, ta: v || undefined } })} className="mt-1" /></label>
            <Field label="Title in English" value={own.title?.en ?? ""} placeholder={d.title?.en} onChange={(v) => setOwn({ title: { ...own.title, en: v || undefined } })} />
            {!isShortOnly && (
              <div className="mt-3">
                <span className="text-sm font-semibold"><T>{"Thumbnail"}</T></span>
                <Thumbs id={id} build={build} channel={c.id} chosen={own.thumbnail ?? d.thumbnail?.choice ?? 1} onChoose={(n) => setOwn({ thumbnail: n })} />
              </div>
            )}
          </Card>
        )
      })}

      {!isShortOnly && (
        <CutoutCard id={id} build={build} cut={d.thumbnail?.cut} onChange={(cut) => {
          const th = { ...d.thumbnail }
          if (cut) th.cut = cut; else delete th.cut
          set({ thumbnail: th })
        }} />
      )}

      <Card title="Opening and ending">
        <p className="text-sm text-muted"><T>{"Each channel's own, from its art (More → Art studio). Switch off for this video if it does not fit."}</T></p>
        <label className="mt-2 flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={d.hook !== false} onChange={(e) => set({ hook: e.target.checked })} className="mt-1 size-6 shrink-0" />
          <span><span className="font-semibold"><T>{"Start with the best moment"}</T></span><br />
            <span className="text-sm text-muted"><T>{"2.5 seconds of the liveliest piece before the opening, so viewers stay."}</T></span></span>
        </label>
        {([["opening", "Opening (long video, after the best moment)", true], ["ending", "Ending (long video)", true],
          ["short_opening", "Opening at the start of the Short (3 s, with its sound)", true],
          ["short_ending", "Ending at the end of the Short (with its sound)", true],
          ["badge", "Badge at the end of the Short", true]] as const).map(([k, label, byDefault]) => (
          <label key={k} className="mt-2 flex min-h-10 cursor-pointer items-center gap-3">
            <input type="checkbox" checked={byDefault ? d.bumpers?.[k] !== false : d.bumpers?.[k] === true}
              onChange={(e) => set({ bumpers: { ...d.bumpers, [k]: e.target.checked } })} className="size-6 shrink-0" />
            <span className="font-semibold">{t(label)}</span>
          </label>
        ))}
        <p className="mt-1 text-xs text-muted"><T>{"Both videos run: the best moment, the opening, the video, the ending. On a Short the opening and ending are shown whole over a blurred copy, upright; the ending adds about 10 s, so switch it off for a very short Short."}</T></p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {mine.map((c) => <Bumpers key={c.id} name={c.name} files={art?.channels?.[c.folder ?? ""] ?? null} />)}
        </div>
      </Card>

      {!isShortOnly && (
        <Card title="Start of the long video">
          <Field label="Name strap for the first 3 seconds (empty: the day and the Tamil title)" value={d.strap ?? ""} onChange={(v) => set({ strap: v || undefined })} />
          {chapters && chapters.length >= 3 && (
            <p className="mt-2 text-sm text-muted">Chapters (added to the description): {chapters.map((c) => c.label).join(" · ")}</p>
          )}
        </Card>
      )}

      <Card title="Background music">
        <label className="block">
          <span className="text-sm font-semibold"><T>{"Track"}</T></span>
          <select value={d.music?.track ?? ""} onChange={(e) => set({ music: e.target.value ? { ...d.music, track: e.target.value } : undefined })}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2">
            <option value="">{t("No music (the clips' own sound)")}</option>
            {tracks.map((f) => <option key={f} value={f}>{trackName(f)}</option>)}
          </select>
        </label>
        {d.music?.track && (
          <label className="mt-3 block">
            <span className="text-sm font-semibold"><T>{"How loud"}</T>: {Math.round((d.music.volume ?? 0.14) * 100 / 0.14)}%</span>
            <input type="range" min={0.04} max={0.3} step={0.01} value={d.music.volume ?? 0.14}
              onChange={(e) => set({ music: { ...d.music, volume: Number(e.target.value) } })} className="mt-1 w-full" />
          </label>
        )}
        <p className="mt-2 text-sm text-muted">
          {tracks.length ? <T>{"Quiet under the clips, and quieter still while the voice speaks."}</T>
            : <T>{"No music yet: find free music below, or add tracks in More → Music."}</T>}
        </p>
        {d.music_idea?.mood && (
          <p className="mt-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">✨ <b>{t("Claude suggests")}</b>: {d.music_idea.mood}
            {d.music?.track ? "" : ` · ${t("search below")}`}</p>
        )}
        <details className="mt-3" open={!d.music?.track && !!d.music_idea?.search}>
          <summary className="cursor-pointer text-sm font-semibold text-brand"><T>{"Find free music for this video (CC0 and CC BY only)"}</T></summary>
          <div className="mt-2">
            <FreeMusic have={tracks} suggested={d.music_idea?.search ? { label: d.music_idea.search, q: d.music_idea.search } : undefined}
              onAdded={(file) => set({ music: { ...d.music, track: file } })} />
          </div>
        </details>
      </Card>

      <Card title="Descriptions and tags" right={<Button small kind="secondary" onClick={fill}><span className="flex items-center gap-1"><Wand2 className="size-4" aria-hidden /> <T>{"Fill in automatically"}</T></span></Button>}>
        <div className="space-y-3">
          {mine.map((c) => (
            <Area key={c.id} label={`${t("Description on")} ${c.name}`} value={d.description?.[c.id] ?? ""}
              onChange={(v) => set({ description: { ...d.description, [c.id]: v } })} />
          ))}
          <Field label="Tags (separated by commas)" value={(d.tags ?? []).join(", ")}
            onChange={(v) => set({ tags: v.split(",").map((t) => t.trim()).filter(Boolean) })} />
          <p className="text-xs text-muted">{(d.tags ?? []).join(",").length} of 500 characters. Every description ends with &quot;{footer()}&quot;.</p>
        </div>
      </Card>

      <div className="flex items-center gap-2">
        <Button disabled={!draft || busy} onClick={async () => {
          setBusy(true)
          const latest = (await link.readJson<Edit>(name)) ?? {}
          await link.writeJson(name, { ...latest, ...draft })
          if (info?.status === "ready" || info?.status === "uploaded") {
            await newJob(link, id, "build", { final: "1" }) // the full quality follows the new titles, thumbnail and opening
            toast(t("Saved: the laptop makes the full quality again with these details"), "info")
          }
          await reload()
          setDraft(null)
          setBusy(false)
          toast("Details saved")
        }}><T>{"Save details"}</T></Button>
        {draft && <><span className="text-sm font-semibold text-amber-700">not saved</span><Button kind="ghost" onClick={() => setDraft(null)}><T>{"Undo"}</T></Button></>}
      </div>
      <p className="text-xs text-muted"><T>{"Titles, day, strap, music, the chosen thumbnails and the opening and ending show in the next build (Edit → Rebuild)."}</T></p>
    </>
  )
}

/** A channel's opening, ending and Short badge as they are now, to watch. */
function Bumpers({ name, files }: { name: string; files: Record<string, { file: string }> | null }) {
  const link = useLink()
  const [urls, setUrls] = useState<Record<string, string>>({})
  const keys = ["opening.mp4", "ending.mp4", "short-badge.mp4"].filter((k) => files?.[k])
  useEffect(() => {
    ;(async () => {
      const out: Record<string, string> = {}
      for (const k of keys) out[k] = await link.fileUrl(files![k].file)
      setUrls(out)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, keys.join()])
  return (
    <div className="rounded-xl bg-cream p-2 text-sm">
      <b>{name}</b>
      {!keys.length ? <p className="text-muted"><T>{"No opening or ending yet: its videos are made without them."}</T></p> : (
        <div className="mt-1 grid grid-cols-3 gap-1.5">
          {keys.map((k) => (
            <figure key={k} className="flex flex-col gap-0.5">
              {urls[k] ? <video src={urls[k]} controls muted playsInline preload="metadata" className="aspect-video w-full rounded-lg bg-black object-contain" /> : <div className="aspect-video rounded-lg bg-slate-200" />}
              <figcaption className="text-center text-xs text-muted">{k === "opening.mp4" ? "Opening" : k === "ending.mp4" ? "Ending" : "Short badge"}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  )
}

function Thumbs({ id, build, channel, chosen, onChoose }: { id: string; build: Build | null; channel: string; chosen: number; onChoose: (n: number) => void }) {
  const link = useLink()
  const [urls, setUrls] = useState<Record<string, string>>({})
  const files = (build?.files ?? []).filter((f) => f.startsWith(`${channel}-thumbnail-`) && /-\d\.png$/.test(f))
  useEffect(() => {
    ;(async () => {
      const out: Record<string, string> = {}
      for (const f of files) out[f] = `${await link.fileUrl(`episodes/${id}/out/${f}`)}${link.kind === "local" ? `?v=${build?.version}` : ""}`
      setUrls(out)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build?.version, link, id])
  if (!files.length) return <p className="text-sm text-muted"><T>{"Three choices appear here after the next build of the long video."}</T></p>
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {files.map((f) => {
        const n = Number(f.match(/-(\d)\.png$/)![1])
        return (
          <button key={f} type="button" onClick={() => onChoose(n)} aria-pressed={chosen === n}
            className={`overflow-hidden rounded-xl border-4 ${chosen === n ? "border-brand" : "border-transparent"}`}>
            {urls[f] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={urls[f]} alt={`Choice ${n}`} className="w-full" />
            )}
            <span className="block bg-white py-1 text-sm font-semibold">{chosen === n ? "✓ Chosen" : `Choice ${n}`}</span>
          </button>
        )
      })}
    </div>
  )
}

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="mt-2 block">
      <span className="text-sm font-semibold">{label}</span>
      <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-xl border border-line px-3 py-2 placeholder:text-slate-400" />
    </label>
  )
}

function Area({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={7} className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm" />
    </label>
  )
}
