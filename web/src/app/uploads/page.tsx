"use client"
/* Videos marked "ready to upload". Uploading and scheduling on YouTube is the next phase; until then this is the
 * list of what is finished. */
import Link from "next/link"
import { VideoCard, useVideos } from "@/components/videos"

export default function UploadsPage() {
  const [rows, loading] = useVideos()
  const ready = rows.filter((r) => r.status.stage === "ready")
  const done = rows.filter((r) => r.status.stage === "uploaded")
  return (
    <>
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <h1 className="text-xl font-bold">Upload list</h1>
        <p className="text-sm text-muted">
          Finished videos wait here. Sending them to YouTube (both channels, with a date and time) comes in the next step of
          the app; for now this is the list of what is ready.
        </p>
      </div>
      <section className="space-y-2">
        <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">Ready ({ready.length})</h2>
        {ready.length ? ready.map((r) => <VideoCard key={r.info.id} row={r} />) : (
          <p className="rounded-2xl border border-dashed border-line p-4 text-center text-muted">
            {loading ? "Loading…" : <>Nothing yet. Open a video, check it, and press <b>Ready to upload</b>. <Link href="/" className="text-brand underline">Videos</Link></>}
          </p>
        )}
      </section>
      {done.length > 0 && (
        <section className="space-y-2">
          <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">On YouTube ({done.length})</h2>
          {done.map((r) => <VideoCard key={r.info.id} row={r} />)}
        </section>
      )}
    </>
  )
}
