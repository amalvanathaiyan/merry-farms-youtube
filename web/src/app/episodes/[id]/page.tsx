"use client"
import { useParams } from "next/navigation"
import { useState } from "react"
import { Card, StateChip, timeAgo } from "@/components/ui"
import { EditorCard } from "@/components/episode/editor"
import { ClaudeCard } from "@/components/episode/claude"
import { PreviewCard } from "@/components/episode/preview"
import { ClipsStrip } from "@/components/episode/clips-strip"
import { useJson, useLink, useWatch } from "@/lib/app-context"
import { episodeJobs, type Job } from "@/lib/link"
import type { Analysis, EpisodeInfo } from "@/lib/types"

export default function EpisodePage() {
  const { id } = useParams<{ id: string }>()
  const link = useLink()
  const base = `episodes/${id}`
  const [info] = useJson<EpisodeInfo>(`${base}/episode.json`)
  const [jobs, setJobs] = useState<Job[]>([])
  const [analyses, setAnalyses] = useState<Record<string, Analysis>>({})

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
  const recent = [...jobs].reverse().slice(0, 4)

  return (
    <>
      <Card title={info.name}>
        {info.context && <p className="text-muted">{info.context}</p>}
        {recent.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {recent.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center gap-2">
                <StateChip state={j.state} />
                <b>{j.type}</b>
                <span className="text-muted">{j.message ?? ""} · {timeAgo(j.heartbeat ?? j.created)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <ClipsStrip info={info} analyses={analyses} />
      <ClaudeCard id={id} jobs={jobs} />
      <EditorCard id={id} info={info} analyses={analyses} jobs={jobs} />
      <PreviewCard id={id} />
    </>
  )
}
