"use client"
/* Storage: space used in Google Drive (Joy's clips), in Supabase (previews and pictures for the app) and on the laptop
 * (full-quality videos), what can be cleared because the video is on YouTube, and what to back up first. */
import { Archive, Cloud, FolderOpen, HardDrive, RefreshCw, Trash2 } from "lucide-react"
import { T } from "@/lib/i18n"
import { useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { timeAgo } from "@/components/ui"
import { useVideos } from "@/components/videos"
import { useJson, useLink, useWatch } from "@/lib/app-context"
import { clipUses, type ClipState } from "@/lib/library"
import { newJob } from "@/lib/link"
import type { ClipsFile, Settings } from "@/lib/types"

interface Report {
  at: string
  laptop: string
  drive: { total: number; used: number; free: number; clips: number; files: Record<string, number> }
  link: { kind: string; total: number; limit: number | null; kinds: Record<string, number>; episodes: Record<string, number> }
  laptop_disk: { worker: number; full_quality: Record<string, number>; free: number; total: number }
}

// Google and Supabase count a GB as 1024 MB ("15 GB" is 16.1 billion bytes)
const MB = 1024 ** 2
const mb = (n = 0) => (n >= 1024 * MB ? `${(n / 1024 / MB).toFixed(1)} GB` : `${Math.max(0, n / MB).toFixed(n < 10 * MB ? 1 : 0)} MB`)

export default function StoragePage() {
  const link = useLink()
  const toast = useToast()
  const [clips] = useJson<ClipsFile>("clips.json")
  const [rows] = useVideos()
  const [reports, setReports] = useState<Report[]>([])
  const [settings, reloadSettings] = useJson<Settings>("settings.json")
  const [cleanups] = useJson<{ at: string; laptop: string; done: string[] }[]>("storage-cleanups.json")
  const auto = settings?.storage?.auto !== false
  const archivable = rows.filter((x) => (x.status.stage === "uploaded" || x.status.stage === "ready") && !x.info.archived)
  const archived = rows.filter((x) => x.info.archived)
  const [asking, setAsking] = useState<"" | "clips" | "previews" | "laptop">("")
  useWatch("storage/", async () => {
    const names = await link.list("storage/")
    setReports(((await Promise.all(names.map((n) => link.readJson<Report>(n)))).filter(Boolean) as Report[]).sort((a, b) => b.at.localeCompare(a.at)))
  })
  const r = reports[0]
  const uploaded = new Set(rows.filter((x) => x.status.stage === "uploaded").map((x) => x.info.id))
  const uses = clipUses(clips?.days ?? {}, rows)
  const clipBytes = (s: ClipState) => uses.filter((u) => u.state === s).reduce((t, u) => t + (r?.drive.files?.[u.clip.src] ?? u.clip.size ?? 0), 0)
  const previewsUploaded = Object.entries(r?.link.episodes ?? {}).filter(([e]) => uploaded.has(e)).reduce((t, [, n]) => t + n, 0)
  const laptopUploaded = Object.entries(r?.laptop_disk.full_quality ?? {}).filter(([e]) => uploaded.has(e)).reduce((t, [, n]) => t + n, 0)

  const clear = async (what: "clips" | "previews" | "laptop") => {
    await newJob(link, "_app", "clear", { what })
    setAsking("")
    toast("The laptop is clearing it", "info")
  }

  return (
    <>
      <SectionHeader section="storage" back={{ href: "/more", label: "More" }}
        hint={r ? `Measured ${timeAgo(r.at)} by ${r.laptop}` : "Not measured yet"} />
      <button type="button" onClick={async () => { await newJob(link, "_app", "storage"); toast("Measuring again", "info") }}
        className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-line bg-white font-semibold">
        <RefreshCw className="size-5" aria-hidden /> <T>{"Measure again"}</T>
      </button>

      {r && (
        <>
          <Place icon={<FolderOpen className="size-6" aria-hidden />} title="Google Drive" note="Joy's clips (Merry Farms account, free 15 GB)"
            used={r.drive.used} total={r.drive.total}>
            <Line label="Clips not used yet" value={clipBytes("waiting")} />
            <Line label="Clips in videos being made" value={clipBytes("in-video") + clipBytes("ready")} />
            <Line label="Clips of videos on YouTube" value={clipBytes("uploaded")} strong />
            <Clear can={clipBytes("uploaded") > 0} asking={asking === "clips"} onAsk={() => setAsking("clips")} onCancel={() => setAsking("")}
              onYes={() => clear("clips")} label="Move those clips to Drive's Trash"
              warn="Back up first if you want the originals (copy them to the laptop or an external drive). Then empty Drive's Trash to free the space." />
          </Place>

          <Place icon={<Cloud className="size-6" aria-hidden />} title="Supabase" note="Previews and pictures for this app (free 1 GB)"
            used={r.link.total} total={r.link.limit ?? 0}>
            <Line label="Video previews" value={r.link.kinds.previews} />
            <Line label="Clip pictures" value={r.link.kinds.pictures} />
            <Line label="Claude requests" value={r.link.kinds.claude} />
            <Line label="Previews of videos on YouTube" value={previewsUploaded} strong />
            <Clear can={previewsUploaded > 0} asking={asking === "previews"} onAsk={() => setAsking("previews")} onCancel={() => setAsking("")}
              onYes={() => clear("previews")} label="Delete those previews" warn="The videos stay on YouTube and on the laptop." />
          </Place>

          <Place icon={<HardDrive className="size-6" aria-hidden />} title={`Laptop (${r.laptop})`} note="Full-quality videos and working files"
            used={r.laptop_disk.total - r.laptop_disk.free} total={r.laptop_disk.total}>
            <Line label="Worker folder in all" value={r.laptop_disk.worker} />
            <Line label="Full-quality videos" value={Object.values(r.laptop_disk.full_quality).reduce((a, b) => a + b, 0)} />
            <Line label="Full-quality videos already on YouTube" value={laptopUploaded} strong />
            <Clear can={laptopUploaded > 0} asking={asking === "laptop"} onAsk={() => setAsking("laptop")} onCancel={() => setAsking("")}
              onYes={() => clear("laptop")} label="Delete those from the laptop"
              warn="YouTube keeps its copy. Any video can be built again from its clips while they are still in Drive." />
          </Place>
        </>
      )}

      <section className="rounded-2xl border-2 border-line bg-white p-4">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><Archive className="size-6" aria-hidden /></span>
          <div className="min-w-0">
            <h2 className="text-lg leading-tight font-bold"><T>{"Archive"}</T></h2>
            <p className="text-sm text-muted"><T>{"Old videos moved to the laptop: clips, full-quality videos and the edit. Frees Drive and Supabase; can be rebuilt."}</T></p>
          </div>
        </div>
        <label className="mt-3 flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={auto} className="mt-1 size-6 shrink-0" onChange={async (e) => {
            await link.writeJson("settings.json", { ...settings, storage: { ...settings?.storage, auto: e.target.checked } })
            await reloadSettings()
            toast(e.target.checked ? "Automatic clean-up on" : "Automatic clean-up off")
          }} />
          <span><span className="font-semibold"><T>{"Clean up automatically"}</T></span><br />
            <span className="text-sm text-muted"><T>{"When Supabase or Drive is 80% full, the laptop frees space down to 70%, oldest first, only from videos already on YouTube or archived."}</T></span></span>
        </label>
        {archivable.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-2">
            {archivable.map((v) => (
              <li key={v.info.id} className="flex items-center justify-between gap-2 rounded-xl bg-cream p-2.5">
                <span className="min-w-0"><span className="block font-semibold wrap-anywhere">{v.info.name}</span>
                  <span className="text-xs text-muted">{v.status.label}</span></span>
                <button type="button" onClick={async () => { await newJob(link, v.info.id, "archive"); toast("The laptop is archiving it", "info") }}
                  className="shrink-0 rounded-xl border-2 border-line bg-white px-3 py-2 text-sm font-semibold"><T>{"Archive"}</T></button>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-sm text-muted"><T>{"No finished videos to archive yet."}</T></p>}
        {archived.length > 0 && <p className="mt-3 text-sm text-muted">Archived: {archived.map((v) => `${v.info.name} (on ${v.info.archived!.laptop})`).join(", ")}.</p>}
        {cleanups?.length ? (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer font-semibold">Automatic clean-ups ({cleanups.length})</summary>
            <ul className="mt-1 text-muted">{[...cleanups].reverse().slice(0, 10).map((c) => <li key={c.at}>{timeAgo(c.at)}: {c.done.join(", ")}</li>)}</ul>
          </details>
        ) : null}
      </section>

      <div className="rounded-2xl bg-white p-4 text-sm leading-relaxed text-muted">
        <p className="font-semibold text-ink"><T>{"What is kept where"}</T></p>
        <p><T>{"Joy's clips stay in Google Drive until their video is on YouTube, so any laptop can rebuild it. Previews in Supabase are\n          small copies for watching in the app. Full-quality videos are on the laptop that made them. Nothing is deleted without you\n          pressing a button here, except the automatic clean-up above, which only touches videos already on YouTube or archived."}</T></p>
      </div>
    </>
  )
}

function Place({ icon, title, note, used, total, children }: {
  icon: React.ReactNode; title: string; note: string; used: number; total: number; children: React.ReactNode
}) {
  const pct = total ? Math.min(100, (used / total) * 100) : 0
  return (
    <section className="rounded-2xl border-2 border-line bg-white p-4">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">{icon}</span>
        <div className="min-w-0">
          <h2 className="text-lg leading-tight font-bold">{title}</h2>
          <p className="text-sm text-muted">{note}</p>
        </div>
      </div>
      {total > 0 && (
        <>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-brand-soft" role="meter" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full ${pct > 85 ? "bg-red-600" : pct > 65 ? "bg-amber-500" : "bg-brand"}`} style={{ width: `${Math.max(pct, 1)}%` }} />
          </div>
          <p className="mt-1 text-sm text-muted tabular-nums">{mb(used)} used of {mb(total)} · {mb(total - used)} free</p>
        </>
      )}
      <dl className="mt-3 flex flex-col gap-1 text-sm">{children}</dl>
    </section>
  )
}

function Line({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className={strong ? "font-semibold" : "text-muted"}>{label}</dt>
      <dd className="tabular-nums">{mb(value)}</dd>
    </div>
  )
}

function Clear({ can, asking, onAsk, onCancel, onYes, label, warn }: {
  can: boolean; asking: boolean; onAsk: () => void; onCancel: () => void; onYes: () => void; label: string; warn: string
}) {
  if (!can) return <p className="mt-2 text-sm text-muted"><T>{"Nothing to clear yet: space is freed only for videos already on YouTube."}</T></p>
  if (!asking) {
    return (
      <button type="button" onClick={onAsk} className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-red-200 font-semibold text-red-700 hover:bg-red-50">
        <Trash2 className="size-5" aria-hidden /> {label}
      </button>
    )
  }
  return (
    <div className="mt-3 rounded-xl bg-red-50 p-3">
      <p className="text-sm text-red-900">{warn}</p>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={onYes} className="rounded-xl bg-red-700 px-4 py-2 font-semibold text-white"><T>{"Yes, clear it"}</T></button>
        <button type="button" onClick={onCancel} className="rounded-xl border border-line bg-white px-4 py-2 font-semibold"><T>{"Cancel"}</T></button>
      </div>
    </div>
  )
}
