/* Where a video is, in words the family uses: one status and one next step. */
import { ageSeconds, type Job } from "./link"
import type { Build, EpisodeInfo, Final } from "./types"

export type Stage = "waiting" | "building" | "problem" | "check" | "ready" | "uploaded" | "new"

export interface Status {
  stage: Stage
  label: string
  hint: string
  step: 1 | 2 | 3 // 1 build, 2 check and edit, 3 ready to upload
  job?: Job // the build being made now (its message and percent)
}

export function videoStatus(info: EpisodeInfo, jobs: Job[], build: Build | null, final?: Final | null): Status {
  if (info.status === "uploaded") return { stage: "uploaded", label: "On YouTube", hint: "Uploaded.", step: 3 }
  if (info.status === "ready") {
    const making = jobs.some((j) => j.type === "build" && j.params?.final && (j.state === "queued" || j.state === "running"))
    if (final) return { stage: "ready", label: "Ready to upload", hint: "Full quality ready, in the upload list.", step: 3 }
    return { stage: "ready", label: "Ready to upload", hint: making ? "The laptop is making the full-quality version." : "Full quality not made yet.", step: 3 }
  }
  const work = jobs.filter((j) => (j.type === "build" && !j.params?.final) || j.type === "analyse")
  const active = work.filter((j) => j.state === "queued" || j.state === "running")
  const running = active.find((j) => j.state === "running" && ageSeconds(j.heartbeat) < 600)
  if (running) return { stage: "building", label: "Building", hint: running.message ?? "The laptop is making the video.", step: 1, job: running }
  if (active.length) return { stage: "waiting", label: "Waiting for the laptop", hint: "It starts when the laptop is on.", step: 1 }
  const lastBuild = [...jobs].reverse().find((j) => j.type === "build" && !j.params?.final)
  if (lastBuild?.state === "failed") return { stage: "problem", label: "Problem", hint: lastBuild.message ?? "The build failed.", step: 1 }
  if (build) return { stage: "check", label: "Check the video", hint: "Watch the draft, change what you like, then mark it ready.", step: 2 }
  return { stage: "new", label: "Not built yet", hint: "Press Build video.", step: 1 }
}

export const STAGE_STYLE: Record<Stage, string> = {
  waiting: "bg-amber-100 text-amber-900",
  building: "bg-sky-100 text-sky-900",
  problem: "bg-red-100 text-red-800",
  check: "bg-violet-100 text-violet-900",
  ready: "bg-green-100 text-green-900",
  uploaded: "bg-slate-200 text-slate-800",
  new: "bg-slate-100 text-slate-700",
}
