"use client"
/* Talk to Claude about this video: tell it what is wrong or what it is ("these are mahogany trees, 4 years old",
 * "make it longer", "a happier title"); Claude changes the lines, trims, titles or descriptions, says what it did,
 * and the laptop builds the video again by itself. The conversation is kept with the video (chat.json); a job per
 * message (tools/worker.py do_revise), automatic or by copy-paste like every Claude request. */
import { MessageCircle, Send, Sparkles } from "lucide-react"
import { useState } from "react"
import { ManualPack } from "@/components/episode/claude"
import { Button, Card, timeAgo } from "@/components/ui"
import { useApp, useJson, useLink } from "@/lib/app-context"
import { useT } from "@/lib/i18n"
import { newJob, now, type Job } from "@/lib/link"
import type { Settings } from "@/lib/types"

export interface ChatMessage { role: "you" | "claude"; text: string; at: string; by?: string; changed?: string[] }

const IDEAS = [
  "These are mahogany trees we planted 4 years ago",
  "Make the voice-over longer: use more of the clip",
  "A shorter, catchier title",
  "Say it more simply, for children",
]

const PART: Record<string, string> = { short: "Short", long: "long video", title: "title", description: "description", tags: "tags" }

export function ClaudeChat({ id, jobs }: { id: string; jobs: Job[] }) {
  const { t } = useT()
  const link = useLink()
  const { user } = useApp()
  const [settings] = useJson<Settings>("settings.json")
  const [chat, reload] = useJson<{ messages: ChatMessage[] }>(`episodes/${id}/chat.json`)
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  if (settings?.claude?.ai_off) return null
  const messages = chat?.messages ?? []
  const last = jobs.filter((j) => j.type === "revise").at(-1)
  const answering = jobs.some((j) => j.type === "answer" && (j.state === "queued" || j.state === "running"))
  const waiting = last?.state === "waiting_for_answer" && !answering ? last : null
  // the last word is the family's: Claude has it (from the moment Send is pressed, before the job shows here)
  const awaiting = messages.at(-1)?.role === "you" && last?.state !== "failed" && !waiting
  const working = answering || awaiting || (last && ["queued", "running", "resting"].includes(last.state))
  const building = jobs.some((j) => j.type === "build" && (j.state === "queued" || j.state === "running"))

  const send = async (words: string) => {
    if (!words.trim() || working || waiting) return
    setSending(true)
    const name = `episodes/${id}/chat.json`
    const cur = (await link.readJson<{ messages: ChatMessage[] }>(name)) ?? { messages: [] }
    await link.writeJson(name, { messages: [...(cur.messages ?? []), { role: "you", text: words.trim(), at: now(), by: user ?? undefined }] })
    await newJob(link, id, "revise", { mode: settings?.claude?.automatic ? "automatic" : "manual" })
    setText("")
    await reload()
    setSending(false)
  }

  return (
    <Card title={<span className="flex items-center gap-2"><MessageCircle className="size-5 text-violet-700" aria-hidden />{t("Talk to Claude about this video")}</span>}>
      <p className="text-sm text-muted">{t("Tell Claude what it is or what to change, in Tamil or English. It changes the lines, trims or titles and the video is built again by itself.")}</p>
      {messages.length > 0 && (
        <ol className="mt-3 flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
          {messages.map((m, i) => (
            <li key={i} className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.role === "you" ? "self-end bg-brand text-white" : "self-start bg-violet-50 text-violet-950"}`}>
              {m.role === "claude" && <span className="mb-0.5 flex items-center gap-1 text-xs font-semibold text-violet-700"><Sparkles className="size-3.5" aria-hidden />Claude</span>}
              <span className="whitespace-pre-wrap">{m.text}</span>
              <span className={`mt-0.5 block text-[11px] ${m.role === "you" ? "text-white/75" : "text-violet-700/70"}`}>
                {m.role === "you" && m.by ? `${m.by.split("@")[0]} · ` : ""}{timeAgo(m.at)}
                {m.role === "claude" && m.changed?.length ? ` · ${t("changed")}: ${m.changed.map((c) => t(PART[c] ?? c)).join(", ")}` : ""}
              </span>
            </li>
          ))}
        </ol>
      )}
      {working && (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900" role="status">
          <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-violet-200 border-t-violet-700" />
          {last?.state === "resting" ? t("Claude is resting (usage limit); it tries again by itself.") : last?.state === "running" || answering ? t("Claude is reading your message and changing the video…") : t("Waiting for the laptop…")}
        </p>
      )}
      {!working && building && messages.at(-1)?.role === "claude" && messages.at(-1)?.changed?.length ? (
        <p className="mt-3 rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900" role="status">{t("Building the new version: watch it above when it is ready.")}</p>
      ) : null}
      {waiting?.request && <ManualPack id={id} request={waiting.request} />}
      {last?.state === "failed" && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-900">{last.message}</p>}
      {!messages.length && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {IDEAS.map((x) => (
            <button key={x} type="button" onClick={() => setText(t(x))} className="rounded-full border border-violet-200 bg-white px-3 py-1 text-sm text-violet-900">{t(x)}</button>
          ))}
        </div>
      )}
      <form className="mt-3 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(text) }}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} disabled={!!working || !!waiting}
          placeholder={t("e.g. These are mahogany trees, 4 years old. Use the whole clip.")}
          className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2 disabled:opacity-60" />
        <Button type="submit" disabled={sending || !text.trim() || !!working || !!waiting}>
          <Send className="size-4" aria-hidden /> {t("Send")}
        </Button>
      </form>
    </Card>
  )
}
