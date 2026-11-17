"use client"
/* Before uploading: what the laptop's content review found (tools/review.py): sensitive words, flashing, and
 * reminders (background music claims, children on screen); with Claude, anything else YouTube might restrict.
 * Nothing is changed or blocked by itself: a person looks and marks each one as checked. */
import { Bot, CheckCircle2, ShieldAlert } from "lucide-react"
import { useToast } from "@/components/toast"
import { useJson, useLink } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import { newJob } from "@/lib/link"

export interface Flag { check: string; level: "look" | "remember"; where: string; what: string; why: string; checked?: string | null }
export interface Review { reviewed: string; flags: Flag[]; claude?: boolean }

/** Things to look at that nobody has marked as checked yet. */
export const openFlags = (r: Review | null) => (r?.flags ?? []).filter((f) => f.level === "look" && !f.checked)

export function ReviewCard({ id }: { id: string }) {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const name = `episodes/${id}/review.json`
  const [review, reload] = useJson<Review>(name)
  const [settings] = useJson<{ claude?: { automatic?: boolean } }>("settings.json")
  if (!review) return null
  const open = openFlags(review)
  const mark = async (i: number, on: boolean) => {
    const latest = (await link.readJson<Review>(name)) ?? review
    const flags = latest.flags.map((f, j) => (j === i ? { ...f, checked: on ? new Date().toISOString() : null } : f))
    await link.writeJson(name, { ...latest, flags })
    await reload()
  }
  return (
    <section className={`flex flex-col gap-2 rounded-2xl border-2 p-3 ${open.length ? "border-amber-400 bg-amber-50" : "border-line bg-white"}`}>
      <div className="flex items-center gap-2">
        {open.length ? <ShieldAlert className="size-5 text-amber-700" aria-hidden /> : <CheckCircle2 className="size-5 text-green-700" aria-hidden />}
        <b className="flex-1">{open.length ? t("Before uploading: {n} thing(s) to look at", { n: open.length }) : t("Before uploading: nothing to look at")}</b>
      </div>
      <ul className="flex flex-col gap-2">
        {review.flags.map((f, i) => (
          <li key={i} className={`rounded-xl border p-2 text-sm ${f.checked ? "border-line bg-white/60 opacity-70" : f.level === "look" ? "border-amber-300 bg-white" : "border-line bg-white"}`}>
            <div className="font-semibold wrap-anywhere">{f.check === "claude" && <Bot className="mr-1 inline size-4" aria-label="Claude" />}{f.what} <span className="font-normal text-muted">· {f.where}</span></div>
            <div className="text-muted wrap-break-word">{f.why}</div>
            {f.level === "look" && (
              <label className="mt-1 flex min-h-9 cursor-pointer items-center gap-2 font-semibold">
                <input type="checkbox" checked={!!f.checked} onChange={(e) => mark(i, e.target.checked)} className="size-5" />
                <T>{"I looked; it is fine"}</T>
              </label>
            )}
          </li>
        ))}
      </ul>
      {settings?.claude?.automatic && (
        <button type="button" onClick={async () => { await newJob(link, id, "review", { claude: "1" }); toast(t("Claude is asked to look at the video"), "info") }}
          className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border-2 border-line bg-white font-semibold">
          <Bot className="size-4" aria-hidden /> <T>{"Ask Claude to check too"}</T>
        </button>
      )}
      <p className="text-xs text-muted"><T>{"Checked after every draft, without AI: sensitive words, flashing, background sound and children. The laptop never changes the video by itself."}</T></p>
    </section>
  )
}
