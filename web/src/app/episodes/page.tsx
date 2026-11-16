"use client"
import Link from "next/link"
import { useState } from "react"
import { Card, LinkButton, timeAgo } from "@/components/ui"
import { useLink, useWatch } from "@/lib/app-context"
import { listEpisodes } from "@/lib/episodes"
import type { EpisodeInfo } from "@/lib/types"

export default function EpisodesPage() {
  const link = useLink()
  const [eps, setEps] = useState<EpisodeInfo[]>([])
  useWatch("episodes/", async () => setEps(await listEpisodes(link)))
  return (
    <Card title="Videos" right={<LinkButton href="/clips">New from clips</LinkButton>}>
      {eps.length ? (
        <ul className="divide-y divide-line">
          {eps.map((e) => (
            <li key={e.id}>
              <Link href={`/episodes/${e.id}`} className="flex items-center justify-between py-3">
                <span className="font-semibold">{e.name}</span>
                <span className="text-sm text-muted">{e.clips.length} clips · {timeAgo(e.created)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="text-muted">No videos yet. Start from the clips.</p>}
    </Card>
  )
}
