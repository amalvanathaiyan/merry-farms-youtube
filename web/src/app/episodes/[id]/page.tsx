"use client"
/* One video: the steps (Build → Check → Ready to upload), three tabs (Watch, Edit, Details) and one main action at
 * the bottom that always says what to do next. */
import { DownloadCard } from "@/components/episode/download-card"
import { useRouter, useSearchParams, useParams } from "next/navigation"
import { Suspense, useState } from "react"
import { ClaudeCard } from "@/components/episode/claude"
import { ClaudeStatus } from "@/components/episode/claude-review"
import { ClaudeChat } from "@/components/episode/claude-chat"
import { LaptopOff } from "@/components/laptop-off"
import { ReadySheet } from "@/components/episode/ready-sheet"
import { useVideos } from "@/components/videos"
import { DetailsCard } from "@/components/episode/details"
import { EditorCard } from "@/components/episode/editor"
import { AiBadge } from "@/components/episode/ai-badge"
import { MissingClips } from "@/components/episode/missing-clips"
import { DeleteVideo, InBin } from "@/components/episode/delete-video"
import { EnglishCard } from "@/components/episode/english"
import { MoreShortsCard } from "@/components/episode/more-shorts"
import { PreviewCard } from "@/components/episode/preview"
import { TranslateCard } from "@/components/episode/translate"
import { openFlags, ReviewCard, type Review } from "@/components/episode/review"
import { FileText, PencilLine, Play } from "lucide-react"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { Button } from "@/components/ui"
import { useJson, useLink, useWatch } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import { episodeJobs, newJob, now, type Job } from "@/lib/link"
import { STAGE_STYLE, videoStatus } from "@/lib/status"
import type { Analysis, Build, Edit, EpisodeInfo, Final } from "@/lib/types"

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
  const [final] = useJson<Final>(`${base}/final.json`)
  const [jobs, setJobs] = useState<Job[]>([])
  const [analyses, setAnalyses] = useState<Record<string, Analysis>>({})
  const [editFile] = useJson<Edit>(`episodes/${id}/edit.json`)
  const hasLong = !!editFile?.long?.segments?.length
  const [tab, setTab] = useState<Tab>((q.get("tab") as Tab) || "watch")
  const [busy, setBusy] = useState(false)
  const [readying, setReadying] = useState(false)
  const [allRows] = useVideos()
  const toast = useToast()
  const { t } = useT()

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
  const status = videoStatus(info, jobs, build, final)
  const markReady = async (patch: Partial<EpisodeInfo>) => {
    await link.writeJson(`${base}/episode.json`, { ...((await link.readJson<EpisodeInfo>(`${base}/episode.json`)) ?? info), ...patch })
    if (!final) await newJob(link, id, "build", { final: "1" }) // full quality, made once
    await reloadInfo()
    setReadying(false)
    const timed = Object.keys(patch.schedule ?? {}).some((ch) => patch.approved?.[ch] && !info.schedule?.[ch])
    toast(t(timed ? "Approved: the laptop makes the full quality and uploads it at its time by itself" : "Approved: choose the time in the Upload list"))
  }
  const askReady = async () => {
    const open = openFlags(await link.readJson<Review>(`${base}/review.json`))
    if (open.length) {
      setTab("watch")
      toast(t("Look at the {n} thing(s) under Before uploading first", { n: open.length }), "problem")
      return
    }
    setReadying(true)
  }
  const setStatus = async (s: EpisodeInfo["status"]) => {
    if (s === "ready") {
      const open = openFlags(await link.readJson<Review>(`${base}/review.json`))
      if (open.length) {
        setTab("watch")
        toast(t("Look at the {n} thing(s) under Before uploading first", { n: open.length }), "problem")
        return
      }
    }
    setBusy(true)
    await link.writeJson(`${base}/episode.json`, { ...info, status: s, ...(s === "ready" ? { ready_at: now(), approved: info.approved ?? {} } : {}) })
    if (s === "ready" && !final) await newJob(link, id, "build", { final: "1" }) // full quality, made once
    await reloadInfo()
    setBusy(false)
    toast(t(s === "ready" ? "In the upload list: approve it there for each channel; the laptop is making the full quality" : "Back to editing"))
  }
  const rebuild = async () => {
    setBusy(true)
    await newJob(link, id, "build")
    setJobs(await episodeJobs(link, id))
    setBusy(false)
    setTab("watch")
    toast(t("Sent to the laptop: building the new version"), "info")
  }

  return (
    <>
      <SectionHeader section="videos" title={info.name} hint={null} back={{ href: "/videos", label: "Videos" }} active={tab}
        onTab={(k) => setTab(k as Tab)} tabs={[
          { key: "watch", label: "Watch", icon: Play },
          { key: "edit", label: "Edit", icon: PencilLine },
          { key: "details", label: "Details", icon: FileText },
        ]}>
        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${STAGE_STYLE[status.stage]}`}>{t(status.label)}</span>
        <span className="ml-2 text-sm text-muted">{t(status.hint)}</span>
        <AiBadge id={id} />
        <ol className="mt-3 flex items-center gap-1 text-xs font-semibold">
          {["Build", "Check and edit", "Ready to upload"].map((s, i) => {
            const n = i + 1
            const done = status.step > n || status.stage === "ready" || status.stage === "uploaded"
            const on = status.step === n && !done
            return (
              <li key={s} className="flex flex-1 items-center gap-1">
                <span className={`flex size-6 shrink-0 items-center justify-center rounded-full ${done ? "bg-leaf text-white" : on ? "bg-brand text-white" : "bg-white text-muted"}`}>
                  {done ? "✓" : n}
                </span>
                <span className={on ? "text-ink" : "text-muted"}>{t(s)}</span>
              </li>
            )
          })}
        </ol>
      </SectionHeader>

      <InBin info={info} onRestored={reloadInfo} />
      {(status.stage === "waiting" || jobs.some((j) => j.state === "queued")) && <LaptopOff what={info.name} />}
      <MissingClips id={id} info={info} />
      {tab === "watch" && <><ClaudeStatus id={id} jobs={jobs} /><PreviewCard id={id} status={status} /><DownloadCard id={id} />{build && <ClaudeChat id={id} jobs={jobs} />}<ReviewCard id={id} />{hasLong && <MoreShortsCard id={id} jobs={jobs} />}</>}
      {tab === "edit" && (
        <>
          <EditorCard id={id} info={info} analyses={analyses} jobs={jobs} onRebuild={rebuild} />
          <TranslateCard id={id} />
          <ClaudeCard id={id} jobs={jobs} />
        </>
      )}
      {tab === "details" && <><DetailsCard id={id} /><EnglishCard id={id} /><div className="flex justify-end"><DeleteVideo info={info} /></div></>}

      {readying && <ReadySheet info={info} others={allRows.map((r) => r.info)} onDone={markReady} onClose={() => setReadying(false)} />}
      {!info.deleted && <div className="fixed inset-x-0 bottom-[76px] z-10 border-t border-line bg-cream/95 backdrop-blur lg:bottom-0">
        <div className="mx-auto flex max-w-3xl items-center justify-end gap-2 px-4 py-3">
          {(status.stage === "new" || status.stage === "problem") && (
            <Button disabled={busy} onClick={rebuild}><T>{status.stage === "problem" ? "Try again" : "Build video"}</T></Button>
          )}
          {(status.stage === "building" || status.stage === "waiting") && (
            <Button disabled><T>{status.stage === "building" ? "Building…" : "Waiting for the laptop…"}</T></Button>
          )}
          {status.stage === "check" && (
            <>
              <Button kind="ghost" onClick={() => router.push(`/episodes/${id}/editor`)}><T>Change something</T></Button>
              <Button kind="secondary" disabled={busy} onClick={askReady}><T>Ready to upload ✓</T></Button>
            </>
          )}
          {status.stage === "ready" && (
            <>
              <Button kind="ghost" disabled={busy} onClick={() => setStatus("editing")}><T>Back to editing</T></Button>
              <Button onClick={() => router.push("/uploads")}><T>Upload list</T></Button>
            </>
          )}
        </div>
      </div>}
    </>
  )
}
