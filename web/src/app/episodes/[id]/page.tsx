"use client"
/* One video: the steps (Build → Check → Ready to upload), three tabs (Watch, Edit, Details) and one main action at
 * the bottom that always says what to do next. */
import { useRouter, useSearchParams, useParams } from "next/navigation"
import { Suspense, useState } from "react"
import { ClaudeCard } from "@/components/episode/claude"
import { DetailsCard } from "@/components/episode/details"
import { EditorCard } from "@/components/episode/editor"
import { PreviewCard } from "@/components/episode/preview"
import { Button } from "@/components/ui"
import { useJson, useLink, useWatch } from "@/lib/app-context"
import { episodeJobs, newJob, now, type Job } from "@/lib/link"
import { STAGE_STYLE, videoStatus } from "@/lib/status"
import type { Analysis, Build, EpisodeInfo } from "@/lib/types"

type Tab = "watch" | "edit" | "details"

export default function VideoPage() {
  return <Suspense><Video /></Suspense>
}

function Video() {
  const { id } = useParams<{ id: string }>()
  const q = useSearchParams()
  const router = useRouter()
  const link = useLink()
  const base = `episodes/${id}`
  const [info, reloadInfo] = useJson<EpisodeInfo>(`${base}/episode.json`)
  const [build] = useJson<Build>(`${base}/build.json`)
  const [jobs, setJobs] = useState<Job[]>([])
  const [analyses, setAnalyses] = useState<Record<string, Analysis>>({})
  const [tab, setTab] = useState<Tab>((q.get("tab") as Tab) || "watch")
  const [busy, setBusy] = useState(false)

  useWatch(`${base}/jobs/`, async () => setJobs(await episodeJobs(link, id)))
  useWatch("analysis/", async () => {
    if (!info) return
    const out: Record<string, Analysis> = {}
    for (const src of info.clips) {
      const [day, file] = src.split(":")[1].split("/")
      const a = await link.readJson<Analysis>(`analysis/${day}/${file.replace(/\.[^.]+$/, "")}.json`)
      if (a) out[src] = a
    }
    setAnalyses(out)
  }, [info])

  if (!info) return <p className="text-muted">Loading…</p>
  const status = videoStatus(info, jobs, build)
  const setStatus = async (s: EpisodeInfo["status"]) => {
    setBusy(true)
    await link.writeJson(`${base}/episode.json`, { ...info, status: s, ...(s === "ready" ? { ready_at: now() } : {}) })
    await reloadInfo()
    setBusy(false)
  }
  const rebuild = async () => {
    setBusy(true)
    await newJob(link, id, "build")
    setJobs(await episodeJobs(link, id))
    setBusy(false)
    setTab("watch")
  }

  return (
    <>
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <button onClick={() => router.push("/")} className="mb-1 text-sm font-semibold text-brand">‹ Videos</button>
        <h1 className="text-xl font-bold">{info.name}</h1>
        <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${STAGE_STYLE[status.stage]}`}>{status.label}</span>
        <span className="ml-2 text-sm text-muted">{status.hint}</span>
        <ol className="mt-4 flex items-center gap-1 text-xs font-semibold">
          {["Build", "Check and edit", "Ready to upload"].map((s, i) => {
            const n = i + 1
            const done = status.step > n || status.stage === "ready" || status.stage === "uploaded"
            const on = status.step === n && !done
            return (
              <li key={s} className="flex flex-1 items-center gap-1">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${done ? "bg-green-500 text-white" : on ? "bg-brand text-white" : "bg-slate-200 text-muted"}`}>
                  {done ? "✓" : n}
                </span>
                <span className={on ? "text-ink" : "text-muted"}>{s}</span>
              </li>
            )
          })}
        </ol>
      </div>

      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-white p-1 shadow-sm">
        {([["watch", "Watch"], ["edit", "Edit"], ["details", "Details"]] as [Tab, string][]).map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)}
            className={`rounded-xl py-2.5 font-semibold ${tab === t ? "bg-brand text-white" : "text-muted"}`}>{label}</button>
        ))}
      </div>

      {tab === "watch" && <PreviewCard id={id} status={status} />}
      {tab === "edit" && (
        <>
          <EditorCard id={id} info={info} analyses={analyses} jobs={jobs} onRebuild={rebuild} />
          <ClaudeCard id={id} jobs={jobs} />
        </>
      )}
      {tab === "details" && <DetailsCard id={id} />}

      <div className="fixed inset-x-0 bottom-[60px] z-10 border-t border-line bg-cream/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-end gap-2 px-4 py-3">
          {(status.stage === "new" || status.stage === "problem") && (
            <Button disabled={busy} onClick={rebuild}>{status.stage === "problem" ? "Try again" : "Build video"}</Button>
          )}
          {(status.stage === "building" || status.stage === "waiting") && (
            <Button disabled>{status.stage === "building" ? "Building…" : "Waiting for the laptop…"}</Button>
          )}
          {status.stage === "check" && (
            <>
              {tab !== "edit" && <Button kind="ghost" onClick={() => setTab("edit")}>Change something</Button>}
              <Button kind="secondary" disabled={busy} onClick={() => setStatus("ready")}>Ready to upload ✓</Button>
            </>
          )}
          {status.stage === "ready" && (
            <>
              <Button kind="ghost" disabled={busy} onClick={() => setStatus("editing")}>Back to editing</Button>
              <Button onClick={() => router.push("/uploads")}>Upload list</Button>
            </>
          )}
        </div>
      </div>
    </>
  )
}
