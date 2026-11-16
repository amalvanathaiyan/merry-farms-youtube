/* What happened to each clip: which videos use it and where those videos are (Drive page, storage advice). */
import type { VideoRow } from "@/components/videos"
import type { ClipInfo } from "./types"

export type ClipState = "waiting" | "in-video" | "ready" | "uploaded"

export interface ClipUse {
  clip: ClipInfo
  day: string
  videos: VideoRow[]
  state: ClipState
}

export function clipUses(days: Record<string, ClipInfo[]>, rows: VideoRow[]): ClipUse[] {
  const out: ClipUse[] = []
  for (const [day, clips] of Object.entries(days)) {
    for (const clip of clips) {
      const videos = rows.filter((r) => r.info.clips.includes(clip.src))
      const stages = videos.map((v) => v.status.stage)
      const state: ClipState = !videos.length ? "waiting"
        : stages.every((s) => s === "uploaded") ? "uploaded"
        : stages.some((s) => s === "ready" || s === "uploaded") ? "ready"
        : "in-video"
      out.push({ clip, day, videos, state })
    }
  }
  return out
}

export const CLIP_STATE: Record<ClipState, { label: string; style: string }> = {
  waiting: { label: "Not used yet", style: "bg-amber-100 text-amber-900" },
  "in-video": { label: "In a video", style: "bg-sky-100 text-sky-900" },
  ready: { label: "Video ready to upload", style: "bg-green-100 text-green-900" },
  uploaded: { label: "On YouTube", style: "bg-slate-200 text-slate-800" },
}
