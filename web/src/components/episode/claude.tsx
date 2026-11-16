"use client"
/* "Suggest with Claude": automatic (a laptop asks Claude Code) or manual (copy into claude.ai, paste the answer
 * back). With automatic off, the app asks which. Shows what Claude used for this video (the usage meter). */
import { useEffect, useState } from "react"
import { T } from "@/lib/i18n"
import { Button, Card, fmtTokens, StateChip, timeAgo } from "@/components/ui"
import { useJson, useLink } from "@/lib/app-context"
import { newJob, type Job } from "@/lib/link"
import type { ClaudeEpisode, Settings } from "@/lib/types"

export function ClaudeCard({ id, jobs }: { id: string; jobs: Job[] }) {
  const link = useLink()
  const base = `episodes/${id}`
  const [settings, reloadSettings] = useJson<Settings>("settings.json")
  const [meter] = useJson<ClaudeEpisode>(`${base}/claude.json`)
  const [asking, setAsking] = useState(false)
  if (settings?.claude?.ai_off) return null

  const suggestJobs = jobs.filter((j) => j.type === "suggest")
  const last = suggestJobs[suggestJobs.length - 1]
  const active = last && ["queued", "running", "resting", "waiting_for_answer"].includes(last.state)
  const automatic = !!settings?.claude?.automatic

  const run = async (mode: "automatic" | "manual") => {
    setAsking(false)
    await newJob(link, id, "suggest", { mode })
  }

  return (
    <Card title={<span id="claude"><T>{"Suggest with Claude"}</T></span>} right={meter?.total && (
      <span className="text-xs text-muted">this video: {meter.total.requests}× · {fmtTokens(meter.total.tokens_in + meter.total.tokens_out)} tokens</span>)}>
      <p className="text-sm text-muted">
        <T>{"Optional. Claude looks at pictures of the clips and the facts you wrote, and drafts the trims, the Tamil lines,\n        titles and descriptions. You check everything before it is used."}</T>
      </p>

      {last && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <StateChip state={last.state} /> <span className="text-muted">{last.message} · {timeAgo(last.heartbeat ?? last.created)}</span>
        </div>
      )}

      {last?.state === "waiting_for_answer" && last.request && <ManualPack id={id} request={last.request} />}

      {!active && !asking && (
        <div className="mt-3">
          <Button kind="secondary" onClick={() => (automatic ? run("automatic") : setAsking(true))}>
            {last ? "Suggest again" : "Suggest a first edit"}
          </Button>
        </div>
      )}
      {asking && (
        <div className="mt-3 space-y-2 rounded-xl bg-violet-50 p-3">
          <p className="text-sm"><T>{"Automatic Claude is off. How do you want to ask?"}</T></p>
          <div className="flex flex-wrap gap-2">
            <Button kind="secondary" onClick={() => run("manual")}><T>{"Do it manually (claude.ai)"}</T></Button>
            <Button kind="ghost" onClick={async () => {
              await link.writeJson("settings.json", { ...settings, claude: { ...settings?.claude, automatic: true } })
              await reloadSettings()
              run("automatic")
            }}><T>{"Turn on automatic"}</T></Button>
            <Button kind="ghost" onClick={() => setAsking(false)}><T>{"Cancel"}</T></Button>
          </div>
        </div>
      )}

      {meter?.requests?.length ? (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold"><T>{"Claude use for this video"}</T></summary>
          <ul className="mt-2 space-y-1">
            {meter.requests.map((r) => (
              <li key={r.request + r.at} className="text-muted">
                {new Date(r.at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })} · {r.for} · {r.mode}
                {" · "}{fmtTokens(r.tokens_in)} in / {fmtTokens(r.tokens_out)} out{r.seconds ? ` · ${r.seconds} s` : ""} · {r.laptop}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Card>
  )
}

function ManualPack({ id, request }: { id: string; request: string }) {
  const link = useLink()
  const dir = `episodes/${id}/claude/${request}`
  const [prompt, setPrompt] = useState("")
  const [sheet, setSheet] = useState("")
  const [answer, setAnswer] = useState("")
  const [copied, setCopied] = useState(false)
  const [sent, setSent] = useState(false)
  useEffect(() => {
    ;(async () => {
      setPrompt((await link.readText(`${dir}/prompt.txt`)) ?? "")
      setSheet(await link.fileUrl(`${dir}/sheet.jpg`))
    })()
  }, [link, dir])

  return (
    <ol className="mt-3 list-decimal space-y-3 rounded-xl border border-violet-200 bg-violet-50/50 p-3 pl-8 text-sm">
      <li>
        Save the picture sheet:{" "}
        {sheet && <a href={sheet} download="sheet.jpg" target="_blank" className="font-semibold text-brand underline">sheet.jpg</a>}
        {sheet && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={sheet} alt="pictures of the clips" className="mt-2 max-h-40 rounded-lg" />
        )}
      </li>
      <li>
        Copy the request:{" "}
        <Button small kind="ghost" onClick={async () => { await navigator.clipboard.writeText(prompt); setCopied(true) }}>
          {copied ? "Copied ✓" : "Copy request"}
        </Button>
      </li>
      <li>
        <T>{"Open"}</T> <a href="https://claude.ai/new" target="_blank" className="font-semibold text-brand underline">claude.ai</a> (or the Claude app),
        attach the picture, paste the request, send.
      </li>
      <li>
        <T>{"Copy Claude's whole answer and paste it here:"}</T>
        <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={4} className="mt-1 w-full rounded-lg border border-line px-2 py-1" />
        <div className="mt-1">
          <Button small disabled={!answer.trim() || sent} onClick={async () => {
            await link.writeText(`${dir}/answer.txt`, answer)
            await newJob(link, id, "answer", { request })
            setSent(true)
          }}>{sent ? "Sent ✓" : "Use this answer"}</Button>
        </div>
      </li>
    </ol>
  )
}
