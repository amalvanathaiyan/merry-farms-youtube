"use client"
import Link from "next/link"
import { useState } from "react"
import { VideoCard, useVideos } from "@/components/videos"
import { useLink, useWatch } from "@/lib/app-context"
import { allJobs } from "@/lib/link"

export default function VideosPage() {
  const link = useLink()
  const [rows, loading] = useVideos()
  const [waiting, setWaiting] = useState<string[]>([])
  useWatch("episodes/", async () => {
    setWaiting((await allJobs(link)).filter((j) => j.state === "waiting_for_answer").map((j) => j.episode))
  })
  const working = rows.filter((r) => !["ready", "uploaded"].includes(r.status.stage))
  const ready = rows.filter((r) => r.status.stage === "ready")

  return (
    <>
      <Link href="/new" className="flex items-center justify-center gap-2 rounded-2xl bg-brand px-4 py-4 text-lg font-bold text-white shadow-sm hover:bg-brand-dark">
        <span className="text-2xl leading-none">+</span> New video from Drive
      </Link>

      {waiting.length > 0 && (
        <Link href={`/episodes/${waiting[0]}?tab=edit`} className="block rounded-2xl bg-violet-50 p-4 font-semibold text-violet-900">
          Claude&apos;s answer is waiting to be pasted →
        </Link>
      )}

      <Section title="Working on" empty={loading ? "Loading…" : "No videos yet. Press New video to start."}>
        {working.map((r) => <VideoCard key={r.info.id} row={r} />)}
      </Section>

      {ready.length > 0 && (
        <Section title={`Ready to upload (${ready.length})`}>
          {ready.map((r) => <VideoCard key={r.info.id} row={r} />)}
        </Section>
      )}
    </>
  )
}

function Section({ title, children, empty }: { title: string; children: React.ReactNode; empty?: string }) {
  const has = Array.isArray(children) ? children.length > 0 : !!children
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">{title}</h2>
      {has ? children : <p className="rounded-2xl border border-dashed border-line p-4 text-center text-muted">{empty}</p>}
    </section>
  )
}
