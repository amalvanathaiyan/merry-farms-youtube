"use client"
/* The channel's top and bottom frames on the video (an art-library part, tools/make_video.py with_bands) and the
 * video's headline written in them, like a TV news caption. Shown only when one of the video's channels has frames. */
import { T, useT } from "@/lib/i18n"
import type { Edit } from "@/lib/types"

export function FramesPanel({ edit, onChange }: { edit: Edit; onChange: (bands: Edit["bands"]) => void }) {
  const { t } = useT()
  const on = edit.bands?.on !== false
  const headline = edit.bands?.headline ?? ""
  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-3 text-sm">
      <label className="flex min-h-10 cursor-pointer items-center gap-3 font-semibold">
        <input type="checkbox" className="size-6 shrink-0" checked={on}
          onChange={(e) => onChange({ ...edit.bands, on: e.target.checked })} />
        <T>{"Top and bottom frames"}</T>
      </label>
      {on && (
        <label className="flex flex-col gap-1">
          <span className="font-semibold"><T>{"Headline in the frame"}</T></span>
          <input value={headline} maxLength={90} placeholder={t("e.g. Heavy rain in Chennai: schools closed tomorrow")}
            onChange={(e) => onChange({ ...edit.bands, on: true, headline: e.target.value })}
            className="rounded-xl border border-line px-3 py-2 text-base" />
        </label>
      )}
      <p className="text-xs text-muted">
        <T>{"Long videos are fitted between the frames, so nothing is hidden; on Shorts the frames lie over the picture. The headline is written in the frame for the whole video; leave it empty for none. You see it in the made video, not in this preview."}</T>
      </p>
    </section>
  )
}
