"use client"
import Link from "next/link"
import { useState } from "react"
import { Card, dayLabel, LinkButton, StateChip, timeAgo } from "@/components/ui"
import { useJson, useLink, useWatch } from "@/lib/app-context"
import { allJobs, type Job } from "@/lib/link"
import type { ClipsFile, EpisodeInfo } from "@/lib/types"
import { listEpisodes } from "@/lib/episodes"

export default function Home() {
  const link = useLink()
  const [jobs, setJobs] = useState<Job[]>([])
  const [episodes, setEpisodes] = useState<EpisodeInfo[]>([])
  const [clips] = useJson<ClipsFile>("clips.json")
  useWatch("episodes/", async () => {
    setJobs((await allJobs(link)).slice(0, 6))
    setEpisodes((await listEpisodes(link)).slice(0, 5))
  })
  const days = Object.keys(clips?.days ?? {})
  const latest = days[0]
  const waiting = jobs.filter((j) => j.state === "waiting_for_answer")

  return (
    <>
      {waiting.length > 0 && (
        <Card title="Waiting for you">
          {waiting.map((j) => (
            <Link key={j.id} href={`/episodes/${j.episode}#claude`} className="block py-1 font-semibold text-brand">
              {j.episode}: paste Claude&apos;s answer →
            </Link>
          ))}
        </Card>
      )}

      <Card title="Newest clips" right={<Link href="/clips" className="text-sm font-semibold text-brand">All clips →</Link>}>
        {latest ? (
          <div className="space-y-2">
            <p>
              <b>{dayLabel(latest)}</b>: {clips!.days[latest].length} clips
              {clips!.days[latest].some((c) => c.warnings.length) && <span className="text-amber-700"> · some need a look</span>}
            </p>
            <LinkButton href={`/episodes/new?day=${latest}`}>Make a video from these</LinkButton>
          </div>
        ) : (
          <p className="text-muted">No clips yet. Joy uploads them to Merry-Farms-Clips in Google Drive; a laptop lists them here.</p>
        )}
      </Card>

      <Card title="Videos" right={<Link href="/episodes" className="text-sm font-semibold text-brand">All →</Link>}>
        {episodes.length ? (
          <ul className="divide-y divide-line">
            {episodes.map((e) => (
              <li key={e.id}><Link href={`/episodes/${e.id}`} className="block py-2 font-semibold">{e.name}</Link></li>
            ))}
          </ul>
        ) : <p className="text-muted">None yet.</p>}
      </Card>

      <Card title="Laptop work">
        {jobs.length ? (
          <ul className="space-y-2 text-sm">
            {jobs.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center gap-2">
                <StateChip state={j.state} />
                {j.episode === "_app"
                  ? <Link href="/clips" className="font-semibold">clip check</Link>
                  : <Link href={`/episodes/${j.episode}`} className="font-semibold">{j.type} · {j.episode}</Link>}
                <span className="text-muted">{j.laptop ? `${j.laptop}, ` : ""}{timeAgo(j.heartbeat ?? j.created)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted">Nothing yet.</p>}
      </Card>
    </>
  )
}
