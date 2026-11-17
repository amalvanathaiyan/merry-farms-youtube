"use client"
/* The channel's logo on the video (instead of YouTube's own watermark): on or off, and which corner. Each channel's
 * version gets that channel's logo (tools/make_video.py with_logo); the preview shows the first channel's. */
import { T, useT } from "@/lib/i18n"
import type { Edit } from "@/lib/types"

type Corner = "tl" | "tr" | "bl" | "br"
const CORNERS: [Corner, string][] = [["tl", "Top left"], ["tr", "Top right"], ["bl", "Bottom left"], ["br", "Bottom right"]]

export const defaultCorner = (kind: "long" | "short"): Corner => (kind === "long" ? "tl" : "tr")

export function LogoPanel({ edit, kind, onChange }: { edit: Edit; kind: "long" | "short"; onChange: (logo: Edit["logo"]) => void }) {
  const { t } = useT()
  const on = !!edit.logo?.on
  const corner = edit.logo?.corner ?? defaultCorner(kind)
  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-3 text-sm">
      <label className="flex min-h-10 cursor-pointer items-center gap-3 font-semibold">
        <input type="checkbox" className="size-6 shrink-0" checked={on} onChange={(e) => onChange(e.target.checked ? { on: true, corner: edit.logo?.corner } : undefined)} />
        <T>{"Channel logo on the video"}</T>
      </label>
      {on && (
        <div className="flex flex-wrap gap-1.5">
          {CORNERS.map(([c, label]) => (
            <button key={c} type="button" aria-pressed={corner === c} onClick={() => onChange({ on: true, corner: c })}
              className={`min-h-9 rounded-lg border-2 px-2.5 text-xs font-semibold ${corner === c ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>{t(label)}</button>
          ))}
        </div>
      )}
      <p className="text-xs text-muted"><T>{"Each channel's video gets its own logo, for the whole video. The © mark stays in the other top corner."}</T></p>
    </section>
  )
}
