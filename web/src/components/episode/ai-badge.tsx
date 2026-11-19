"use client"
/* Was AI used for this video? Always said plainly at the top of a video: Claude's suggestion (automatic on a laptop
 * with the family's subscription, or copy-paste in claude.ai), or no AI at all (lines from the shooting plan, written
 * by you, or none yet). From the edit (request, lines_from) and the video's Claude meter (claude.json). */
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
  const last = meter?.requests?.at(-1)
  const changed = from.changed ? ` · ${t("changed by you")}` : ""
  if (used) {
    const how = (from.mode ?? last?.mode) === "automatic" ? t("automatic, on the laptop with your Claude subscription") : t("copy-paste in claude.ai")
    return (
      <p className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-violet-50 px-3 py-1.5 text-sm text-violet-900">
        <Sparkles className="size-4 shrink-0" aria-hidden /> <b>{t("Claude helped")}</b>
        <span>{t("lines, trims and titles suggested by Claude")} ({how}){changed}</span>
      </p>
    )
  }
  const said = from.by === "plan" ? t("voice-over lines from the shooting plan (day {d}, {n} of {of} lines)", { d: from.day ?? "?", n: from.lines ?? "?", of: from.of ?? "?" })
    : from.by === "you" ? t("voice-over lines written by you") : t("no voice-over lines yet")
  return (
    <p className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-sm text-slate-700">
      <b>{t("No AI")}</b> <span>· {said}{changed}{asked ? ` · ${t("Claude was asked {n}× but its suggestion is not in use", { n: asked })}` : ""}</span>
    </p>
  )
}
