"use client"
/* On the Watch tab: what Claude is doing for this video (looking at the clips, waiting for a pasted answer) and,
 * once it has looked, its review of the clips. The full Claude controls stay on the Edit tab. */
import { Sparkles } from "lucide-react"
import { ClaudeCard } from "@/components/episode/claude"
import { Card } from "@/components/ui"
import { useJson } from "@/lib/app-context"
import { T } from "@/lib/i18n"
import type { Job } from "@/lib/link"
import type { Edit } from "@/lib/types"

export function ClaudeStatus({ id, jobs }: { id: string; jobs: Job[] }) {
  const [edit] = useJson<Edit>(`episodes/${id}/edit.json`)
  const last = jobs.filter((j) => j.type === "suggest").at(-1)
  const answering = jobs.some((j) => j.type === "answer" && (j.state === "queued" || j.state === "running"))
  if (last?.state === "waiting_for_answer" && !answering) return <ClaudeCard id={id} jobs={jobs} />
  const working = answering || (last && ["queued", "running", "resting"].includes(last.state))
  const review = edit?.claude_review ?? []
  if (!working && !review.length) return null
  return (
    <Card title={<span className="flex items-center gap-2"><Sparkles className="size-5 text-violet-700" aria-hidden /><T>{"Claude's review"}</T></span>}>
      {working && (
        <p className="flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">
          <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-violet-200 border-t-violet-700" />
          {last?.state === "resting" ? <T>{"Claude is resting (usage limit); it tries again by itself."}</T>
            : <T>{"Claude is looking at the clips and writing the voice-over. The video is built again with it by itself."}</T>}
        </p>
      )}
      {review.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{review.map((r) => <li key={r}>{r}</li>)}</ul>
      )}
    </Card>
  )
}
