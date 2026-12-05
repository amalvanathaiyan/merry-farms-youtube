"use client"
/* Art studio: each channel's pictures and animations as they are now, and refinements asked of Claude when the
 * current ones get boring. Claude (on a laptop with a subscription) changes a COPY; a preview comes back here; "Use it"
 * puts it in place (the old one is kept) and rebuilds, "No" sets it aside. The Merry Egg itself is never changed. */
import { Bot, Check, Sparkles, X } from "lucide-react"
import { useEffect, useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { laptopOn, useLaptops } from "@/components/shell"
import { useToast } from "@/components/toast"
import { useApp, useJson, useLink } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import { newJob } from "@/lib/link"
import { TENANT1 } from "@/lib/tenant"

interface Proposal { id: string; item: string; request: string; said?: string; files: string[]; laptop: string; made: string; state: "proposed" | "used" | "rejected" }
interface Art {
  updated: string
  channels: Record<string, Record<string, { file: string; stamp: number }>>
  items: Record<string, { channel: string; label: string }>
  proposals: Proposal[]
}

const NAMES: Record<string, string> = { MerryFarms: "Merry Farms", NivaJoyNithin: "NivaJoyNithin" }

function Media({ file, video, className = "" }: { file: string; video?: boolean; className?: string }) {
  const link = useLink()
  const [url, setUrl] = useState("")
  useEffect(() => { link.fileUrl(file).then(setUrl) }, [file, link])
  if (!url) return <div className={`animate-pulse rounded-xl bg-line ${className}`} />
  return video
    ? <video src={url} controls playsInline loop muted className={`rounded-xl bg-black ${className}`} />
    // eslint-disable-next-line @next/next/no-img-element
    : <img src={url} alt="" className={`rounded-xl object-contain ${className}`} />
}

export default function ArtStudioPage() {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const [art] = useJson<Art>("art.json")
  const laptops = useLaptops()
  const { tenant } = useApp()
  const [claudeSettings] = useJson<{ claude?: { automatic?: boolean } }>("settings.json")
  const [item, setItem] = useState("njn-picture")
  const [request, setRequest] = useState("")
  const claudeLaptop = laptops.find((l) => l.claude && laptopOn(l))

  const ask = async () => {
    await newJob(link, "_app", "art", { action: "refine", item, request, ...(claudeLaptop ? { laptop: claudeLaptop.name } : {}) })
    setRequest("")
    toast(t("Asked; a preview appears below in a few minutes"), "info")
  }
  const decide = async (p: Proposal, action: "apply" | "reject") => {
    await newJob(link, "_app", "art", { action, id: p.id, laptop: p.laptop })
    toast(t(action === "apply" ? "Putting it in place; the art is rebuilt in a few minutes" : "Set aside"), "info")
  }

  if (tenant !== TENANT1) return (
    <>
      <SectionHeader section="brand" back={{ href: "/more", label: "More" }} />
      <p className="rounded-2xl bg-brand-soft p-4 text-sm"><T>{"Your channel's logo, opening and ending, and frames are made by Merry Frames. See what your channel has, or ask for them, in More → Channels."}</T></p>
    </>
  )

  return (
    <>
      <SectionHeader section="brand" back={{ href: "/more", label: "More" }} />
      {!art && <p className="text-muted"><T>{"Waiting for a laptop to share the art…"}</T></p>}

      {art && Object.entries(art.channels).map(([ch, files]) => (
        <section key={ch} className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-3">
          <h2 className="text-lg font-bold">{NAMES[ch] ?? ch}</h2>
          <div className="grid grid-cols-3 gap-2">
            {files["profile-800.png"] && <Media file={files["profile-800.png"].file} className="aspect-square w-full rounded-full" />}
            {files["banner-2560x1440.png"] && <div className="col-span-2"><Media file={files["banner-2560x1440.png"].file} className="aspect-video w-full" /></div>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {["opening.mp4", "ending.mp4"].map((f) => files[f] && <Media key={f} file={files[f].file} video className="aspect-video w-full" />)}
          </div>
          <div className="flex flex-wrap items-end gap-2 text-xs text-muted">
            {files["short-badge.mp4"] && <div className="w-24"><Media file={files["short-badge.mp4"].file} video className="aspect-[9/16] w-full" /><T>{"Shorts badge"}</T></div>}
            {files["watermark-150.png"] && <div className="w-16"><Media file={files["watermark-150.png"].file} className="size-16 bg-ink/80 p-1" /><T>{"Watermark"}</T></div>}
            {files["thumbnail-example.png"] && <div className="min-w-40 flex-1"><Media file={files["thumbnail-example.png"].file} className="aspect-video w-full" /><T>{"Thumbnail"}</T></div>}
          </div>
        </section>
      ))}

      <section className="flex flex-col gap-3 rounded-2xl border-2 border-brand bg-white p-4">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Sparkles className="size-5 text-brand" aria-hidden /> <T>{"Refine with Claude"}</T></h2>
        <label className="block">
          <span className="text-sm font-semibold"><T>{"What to change"}</T></span>
          <select value={item} onChange={(e) => setItem(e.target.value)} className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2">
            {Object.entries(art?.items ?? {}).map(([k, v]) => <option key={k} value={k}>{NAMES[v.channel] ?? v.channel}: {t(v.label)}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold"><T>{"How (in your own words, Tamil or English)"}</T></span>
          <textarea rows={3} value={request} onChange={(e) => setRequest(e.target.value)} lang="ta"
            placeholder={t("e.g. make the chicks hop once at the start; add falling leaves in the ending")}
            className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
        </label>
        <button type="button" disabled={!request.trim() || !claudeLaptop || !claudeSettings?.claude?.automatic} onClick={ask}
          className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand px-4 font-bold text-white disabled:opacity-40">
          <Bot className="size-5" aria-hidden /> <T>{"Ask Claude for a preview"}</T>
        </button>
        <p className="text-xs text-muted">
          {!claudeSettings?.claude?.automatic ? t("Needs Claude in automatic mode (More → Claude) and a subscription.")
            : !claudeLaptop ? t("Needs a laptop with Claude Code switched on.")
            : t("Claude changes a copy on {laptop}; nothing changes until you choose “Use it”. The Merry Egg itself is never changed.", { laptop: claudeLaptop.name })}
        </p>
      </section>

      {(art?.proposals ?? []).map((p) => (
        <section key={p.id} className={`flex flex-col gap-2 rounded-2xl border-2 p-3 ${p.state === "proposed" ? "border-amber-400 bg-amber-50" : "border-line bg-white opacity-75"}`}>
          <div className="text-sm"><b>{NAMES[art!.items[p.item]?.channel] ?? ""}: {t(art!.items[p.item]?.label ?? p.item)}</b> · {new Date(p.made).toLocaleString()}</div>
          <p className="text-sm">“{p.request}”</p>
          {p.said && <p className="text-sm text-muted"><Bot className="mr-1 inline size-4" aria-hidden />{p.said}</p>}
          {p.files.map((f) => <Media key={f} file={f} video={f.endsWith(".mp4")} className="w-full" />)}
          {p.state === "proposed" ? (
            <div className="flex gap-2">
              <button type="button" onClick={() => decide(p, "apply")} className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-brand py-2.5 font-semibold text-white"><Check className="size-4" aria-hidden /> <T>{"Use it"}</T></button>
              <button type="button" onClick={() => decide(p, "reject")} className="flex items-center gap-1 rounded-xl border-2 border-line bg-white px-4 py-2.5 font-semibold"><X className="size-4" aria-hidden /> <T>{"No"}</T></button>
            </div>
          ) : <p className="text-sm font-semibold">{p.state === "used" ? t("In use") : t("Set aside")}</p>}
        </section>
      ))}
    </>
  )
}
