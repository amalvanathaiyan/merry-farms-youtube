"use client"
/* Hearing a line before building: the laptop voices it (a "voice" job) and the app plays it. Every step is shown, so
 * nobody is left guessing: waiting for the laptop (and which one is busy, or that it is off), voicing, then a player
 * that is always there to tap (phones block sound that starts by itself after a wait). */
import { useEffect, useRef, useState } from "react"
import { laptopOn, useLaptops } from "@/components/shell"
import { useLink } from "@/lib/app-context"
import { useT } from "@/lib/i18n"
import { newJob, type Job } from "@/lib/link"

export type VoiceAsk =
  | { phase: "" }
  | { phase: "waiting" | "voicing"; secs: number; laptop?: string }
  | { phase: "ready"; url: string; blocked: boolean }
  | { phase: "failed"; message: string }

/** Ask the laptop to voice something for episode `id` and follow the job. `limit`: seconds before giving up. */
export function useVoiceAsk(id: string, limit: number) {
  const link = useLink()
  const [s, setS] = useState<VoiceAsk>({ phase: "" })
  const run = useRef(0)
  const ask = async (params: Record<string, string>) => {
    const me = ++run.current
    const started = Date.now()
    setS({ phase: "waiting", secs: 0 })
    const jobId = await newJob(link, id, "voice", params)
    while (run.current === me) {
      await new Promise((r) => setTimeout(r, 1000))
      if (run.current !== me) return
      const secs = Math.round((Date.now() - started) / 1000)
      const j = await link.readJson<Job & { voice_file?: string }>(`episodes/${id}/jobs/${jobId}.json`)
      if (j?.state === "done" && j.voice_file) {
        const url = await link.fileUrl(j.voice_file)
        const a = new Audio(url)
        let blocked = false
        await a.play().catch(() => { blocked = true }) // a phone may refuse: the player below is there to tap
        if (run.current === me) setS({ phase: "ready", url, blocked })
        return
      }
      if (j?.state === "failed") { setS({ phase: "failed", message: j.message ?? "" }); return }
      if (secs > limit) { setS({ phase: "failed", message: "" }); return }
      setS({ phase: j?.state === "running" ? "voicing" : "waiting", secs, laptop: j?.laptop })
    }
  }
  const reset = () => { run.current++; setS({ phase: "" }) }
  return { state: s, ask, reset, busy: s.phase === "waiting" || s.phase === "voicing" }
}

/** What is happening with the request, in words, and the player once it is ready. */
export function VoiceAskStatus({ state, onClose }: { state: VoiceAsk; onClose: () => void }) {
  const { t } = useT()
  const laptops = useLaptops()
  const player = useRef<HTMLAudioElement>(null)
  useEffect(() => { if (state.phase === "ready") player.current?.load() }, [state])
  if (state.phase === "") return null
  const on = laptops.filter(laptopOn)
  const busyWith = on.find((l) => l.state === "busy")
  const text = state.phase === "waiting"
    ? (!on.length ? t("The laptop is off: it voices this as soon as it is on.")
      : busyWith ? t("Waiting: {name} is finishing another job first ({s} s)", { name: busyWith.name, s: state.secs })
      : t("Sent to the laptop… ({s} s)", { s: state.secs }))
    : state.phase === "voicing" ? t("Voicing on {name}… ({s} s)", { name: state.laptop ?? "", s: state.secs })
    : state.phase === "failed" ? (state.message || t("The laptop did not answer in time. Is it on? Try again."))
    : state.phase === "ready" && state.blocked ? t("Ready: tap ▶ to listen") : t("Playing. Tap ▶ to hear it again.")
  return (
    <div className={`flex flex-col gap-1.5 rounded-lg px-2.5 py-2 text-sm ${state.phase === "failed" ? "bg-red-50 text-red-900" : "bg-sky-50 text-sky-900"}`} role="status">
      <span className="flex items-center gap-2">
        {(state.phase === "waiting" || state.phase === "voicing") && <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-sky-200 border-t-sky-700" />}
        <span className="flex-1">{text}</span>
        {(state.phase === "ready" || state.phase === "failed") && (
          <button type="button" onClick={onClose} aria-label={t("Close")} className="px-1 font-bold">×</button>
        )}
      </span>
      {(state.phase === "waiting" || state.phase === "voicing") && (
        <span className="h-1.5 overflow-hidden rounded-full bg-white">
          <span className="block h-full rounded-full bg-sky-600 transition-all" style={{ width: state.phase === "voicing" ? "70%" : "25%" }} />
        </span>
      )}
      {state.phase === "ready" && <audio ref={player} src={state.url} controls className="h-9 w-full" />}
    </div>
  )
}
