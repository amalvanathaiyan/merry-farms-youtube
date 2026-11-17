"use client"
/* What YouTube will show, and how the long video opens: titles, the batch day, a thumbnail chosen from three, the
 * hook and the name strap, a description and tags per channel ("Fill in automatically" from templates, no AI).
 * Saved into the edit (edit.json); a rebuild draws titles and day on the thumbnails. */
import { Wand2 } from "lucide-react"
import { T } from "@/lib/i18n"
import { useEffect, useState } from "react"
import { useToast } from "@/components/toast"
import { Button, Card } from "@/components/ui"
import { useJson, useLink } from "@/lib/app-context"
import { useT } from "@/lib/i18n"
import { useChannels } from "@/lib/channels"
import { trackName, useMusic } from "@/lib/music"
import { describe, footer, tagsFor, type Chapter } from "@/lib/packaging"
import type { Build, Edit, EpisodeInfo } from "@/lib/types"

type Fields = Pick<Edit, "title" | "description" | "tags" | "day" | "hook" | "strap" | "thumbnail" | "music">
const KEYS: (keyof Fields)[] = ["title", "description", "tags", "day", "hook", "strap", "thumbnail", "music"]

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
          <Field label="Title in Tamil (on the thumbnail)" value={d.title?.ta ?? ""} onChange={(v) => set({ title: { ...d.title, ta: v } })} />
          <Field label="Title in English" value={d.title?.en ?? ""} onChange={(v) => set({ title: { ...d.title, en: v } })} />
          <label className="block">
            <span className="text-sm font-semibold"><T>{"Batch day (badge on the thumbnail, \"நாள் 10\")"}</T></span>
            <input type="number" min={1} value={d.day ?? ""} onChange={(e) => set({ day: e.target.value ? Number(e.target.value) : undefined })}
              className="mt-1 w-28 rounded-xl border border-line px-3 py-2" />
          </label>
        </div>
      </Card>

      {!isShortOnly && (
        <Card title="Thumbnail">
          <Thumbs id={id} build={build} chosen={d.thumbnail?.choice ?? 1} onChoose={(n) => set({ thumbnail: { ...d.thumbnail, choice: n } })} />
        </Card>
      )}

      {!isShortOnly && (
        <Card title="Start of the long video">
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" checked={d.hook !== false} onChange={(e) => set({ hook: e.target.checked })} className="mt-1 size-6 shrink-0" />
            <span><span className="font-semibold"><T>{"Start with the best moment"}</T></span><br />
              <span className="text-sm text-muted">2.5 seconds of the liveliest piece before the opening, so viewers stay.</span></span>
          </label>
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
            : <T>{"No music yet: add free tracks in More → Music."}</T>}
        </p>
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
          await reload()
          setDraft(null)
          setBusy(false)
          toast("Details saved")
        }}><T>{"Save details"}</T></Button>
        {draft && <><span className="text-sm font-semibold text-amber-700">not saved</span><Button kind="ghost" onClick={() => setDraft(null)}><T>{"Undo"}</T></Button></>}
      </div>
      <p className="text-xs text-muted"><T>{"Titles, day, strap, music and the chosen thumbnail show in the next build (Edit → Rebuild)."}</T></p>
    </>
  )
}

function Thumbs({ id, build, chosen, onChoose }: { id: string; build: Build | null; chosen: number; onChoose: (n: number) => void }) {
  const link = useLink()
  const [urls, setUrls] = useState<Record<string, string>>({})
  const first = (build?.files ?? []).find((f) => /-thumbnail-1\.png$/.test(f))?.replace(/-thumbnail-1\.png$/, "")
  const files = (build?.files ?? []).filter((f) => first && f.startsWith(`${first}-thumbnail-`) && /-\d\.png$/.test(f))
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

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="mt-2 block">
      <span className="text-sm font-semibold">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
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
