"use client"
/* Videos: every video with its picture, status and next step, in tabs by where it is. */
import { CheckCircle2, Clapperboard, Hammer, PlusCircle, Upload } from "lucide-react"
import Link from "next/link"
import { Suspense, useState } from "react"
import { useSearchParams } from "next/navigation"
import { SectionHeader } from "@/components/section-header"
import { useVideos, VideoCard, type VideoRow } from "@/components/videos"
import { T } from "@/lib/i18n"

type Filter = "working" | "ready" | "uploaded" | "all"
const IN: Record<Filter, (r: VideoRow) => boolean> = {
  working: (r) => !["ready", "uploaded"].includes(r.status.stage),
  ready: (r) => r.status.stage === "ready",
  uploaded: (r) => r.status.stage === "uploaded",
  all: () => true,
}

export default function VideosPage() {
  return <Suspense><Videos /></Suspense>
}

function Videos() {
  const q = useSearchParams()
  const [rows, loading] = useVideos()
  const [filter, setFilter] = useState<Filter>((q.get("show") as Filter) || "working")
  const shown = rows.filter(IN[filter])
  return (
    <>
      <SectionHeader section="videos" active={filter} onTab={(k) => setFilter(k as Filter)} tabs={[
        { key: "working", label: "Working on", icon: Hammer, count: rows.filter(IN.working).length },
        { key: "ready", label: "Ready", icon: CheckCircle2, count: rows.filter(IN.ready).length },
        { key: "uploaded", label: "On YouTube", icon: Upload, count: rows.filter(IN.uploaded).length },
        { key: "all", label: "All", icon: Clapperboard, count: rows.length },
      ]} />
      <Link href="/new" className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand px-4 font-bold text-white hover:bg-brand-dark">
        <PlusCircle className="size-5" aria-hidden /> <T>New video from Drive</T>
      </Link>
      {shown.map((r) => <VideoCard key={r.info.id} row={r} />)}
      {!shown.length && (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">
          <T>{loading ? "Loading…" : filter === "working" ? "No videos being worked on. Start a new one." : "None yet."}</T>
        </p>
      )}
    </>
  )
}
