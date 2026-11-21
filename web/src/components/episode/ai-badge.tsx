"use client"
/* Was AI used for this video? Always said plainly at the top of a video: Claude's suggestion (automatic on a laptop
 * with the family's subscription, or copy-paste in claude.ai), or the lines' source without AI (the shooting plan,
 * written by you, or none yet). From the edit (request, lines_from) and the video's Claude meter (claude.json). */
import { Sparkles } from "lucide-react"
import { useJson } from "@/lib/app-context"
import { useT } from "@/lib/i18n"
import type { ClaudeEpisode, Edit } from "@/lib/types"

export function AiBadge({ id }: { id: string }) {
  const { t } = useT()
  const [edit] = useJson<Edit>(`episodes/${id}/edit.json`)
  const [meter] = useJson<ClaudeEpisode>(`episodes/${id}/claude.json`)
  if (!edit) return null
  const from = edit.lines_from ?? { by: edit.request ? "claude" : "none" }
  const asked = meter?.requests?.length ?? 0
  const used = !!edit.request || from.by === "claude"
  const helped = [from.translated && t("Tamil lines translated by Claude"), edit.captions_en_by === "claude" && t("English captions translated by Claude")].filter(Boolean)
  const last = meter?.requests?.at(-1)
  const changed = from.changed ? ` · ${t("changed by you")}` : ""
  if (used) {
    const how = (from.mode ?? last?.mode) === "automatic" ? t("automatic, on the laptop with your Claude subscription") : t("copy-paste in claude.ai")
    return (
      <p className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-violet-50 px-3 py-1.5 text-sm text-violet-900">
        <Sparkles className="size-4 shrink-0" aria-hidden /> <b>{t("Voice-over by Claude")}</b>
        <span>· {t("lines, trims and titles written by Claude after looking at the clips")} ({how}){changed}{helped.length ? ` · ${helped.join(" · ")}` : ""}</span>
      </p>
    )
  }
  const said = from.by === "plan" ? t("from the shooting plan, day {d}", { d: from.day ?? "?" })
    : from.by === "you" ? t("written by you") : t("none yet: add lines in the editor, or ask Claude to write them")
  return (
    <p className={`mt-2 flex flex-wrap items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm ${helped.length ? "bg-violet-50 text-violet-900" : "bg-slate-100 text-slate-700"}`}>
      {helped.length ? <Sparkles className="size-4 shrink-0" aria-hidden /> : null}
      <b>{t("Voice-over")}</b> <span>· {said}{changed}{helped.length ? ` · ${helped.join(" · ")}` : ""}{asked ? ` · ${t("Claude's suggestion is waiting on the Edit tab")}` : ""}</span>
    </p>
  )
}
