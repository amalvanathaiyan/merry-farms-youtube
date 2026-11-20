"use client"
/* Delete this video (to the bin, kept 30 days; the clips stay in Drive, YouTube is not touched), and the banner a
 * video in the bin shows when opened, with Restore. */
import { RotateCcw, Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useToast } from "@/components/toast"
import { useApp, useLink } from "@/lib/app-context"
import { BIN_DAYS, goneOn, moveToBin, restoreFromBin } from "@/lib/episodes"
import { T, useT } from "@/lib/i18n"
import type { EpisodeInfo } from "@/lib/types"

const onYouTube = (e: EpisodeInfo) => Object.values(e.uploads ?? {}).some((k) => Object.values(k ?? {}).some((u) => u?.id))

export function DeleteVideo({ info, label = "Delete this video", strong }: { info: EpisodeInfo; label?: string; strong?: boolean }) {
  const { t } = useT()
  const link = useLink()
  const { user, role } = useApp()
  const toast = useToast()
  const router = useRouter()
  const [asking, setAsking] = useState(false)
  if (role === "viewer" || info.deleted) return null
  if (!asking) return (
    <button type="button" onClick={() => setAsking(true)}
      className={`flex items-center gap-1.5 rounded-xl px-3 py-2 font-semibold ${strong ? "bg-red-700 text-white" : "border-2 border-red-200 bg-white text-red-700"}`}>
      <Trash2 className="size-4" aria-hidden /> {t(label)}</button>
  )
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-950">
      <span>{t("It goes to the bin for {d} days, then is deleted for good. The clips stay in Google Drive.", { d: BIN_DAYS })}</span>
      {onYouTube(info) && <b><T>It is on YouTube and stays there: delete it on YouTube first (in the Upload list) if you want it gone.</T></b>}
      <div className="flex gap-2">
        <button type="button" onClick={async () => {
          await moveToBin(link, [info.id], user)
          toast(t("Moved to the bin: restore it from Videos → Bin within {d} days", { d: BIN_DAYS }))
          router.push("/videos")
        }} className="rounded-lg bg-red-700 px-3 py-2 font-semibold text-white"><T>Yes, delete</T></button>
        <button type="button" onClick={() => setAsking(false)} className="rounded-lg border border-line bg-white px-3 py-2 font-semibold"><T>No, keep it</T></button>
      </div>
    </div>
  )
}

export function InBin({ info, onRestored }: { info: EpisodeInfo; onRestored: () => void }) {
  const { t, lang } = useT()
  const link = useLink()
  const toast = useToast()
  if (!info.deleted) return null
  const when = goneOn(info)?.toLocaleDateString(lang === "ta" ? "ta-IN" : "en-GB", { day: "numeric", month: "short" }) ?? ""
  return (
    <section className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-red-300 bg-red-50 p-3 text-sm text-red-950">
      <Trash2 className="size-5 shrink-0" aria-hidden />
      <span className="flex-1">{t("This video is in the bin: the laptop does nothing with it, and deletes it for good on {d}.", { d: when })}</span>
      <button type="button" onClick={async () => { await restoreFromBin(link, info.id); onRestored(); toast(t("Restored: it is back in Videos")) }}
        className="flex items-center gap-1 rounded-lg bg-leaf px-3 py-2 font-semibold text-white"><RotateCcw className="size-4" aria-hidden /> <T>Restore</T></button>
    </section>
  )
}
