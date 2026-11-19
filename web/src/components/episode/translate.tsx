"use client"
/* Translate all lines with Claude (until a free offline translator is added: IndicTrans2, in STATUS.md's to-do):
 *   English → Tamil  the voice-over lines written in English become Tamil voice-over lines
 *   Tamil → English  the Tamil lines become the English captions (in place of the laptop's guess from listening)
 * Two ways: the family's Claude subscription on a laptop with Claude Code (tools/worker.py translate), or copy-paste
 * into claude.ai (free). Every line is shown before it is used; the video's label then says Claude helped. */
import { Languages } from "lucide-react"
import { useState } from "react"
import { laptopOn, useLaptops } from "@/components/shell"
import { useToast } from "@/components/toast"
import { Button, Card } from "@/components/ui"
import { useJson, useLink, useStudio } from "@/lib/app-context"
import { useT } from "@/lib/i18n"
import { newJob, type Job } from "@/lib/link"
import type { Edit, Segment } from "@/lib/types"

type Dir = "en-ta" | "ta-en"
type Ref = { kind: "long" | "short"; i: number }
const hasLatin = (s: string) => /[A-Za-z]/.test(s)
const hasTamil = (s: string) => /[஀-௿]/.test(s)

/** The pieces to translate, numbered across the video and the Short. */
function pieces(edit: Edit | null, dir: Dir): (Ref & { text: string })[] {
  const out: (Ref & { text: string })[] = []
  for (const kind of ["long", "short"] as const)
    (edit?.[kind]?.segments ?? []).forEach((s: Segment, i) => {
      const line = (s.line ?? "").trim()
      if (!line) return
      if (dir === "en-ta" ? hasLatin(line) && !hasTamil(line) : hasTamil(line)) out.push({ kind, i, text: line })
    })
  return out
}

function request(items: { text: string }[], dir: Dir, channels: string) {
  const what = dir === "en-ta"
    ? "Translate these voice-over lines from English to natural spoken Tamil (a family talking about their farm, simple words, the same length or shorter so they fit the clip). Write channel names the way they are said, in Tamil letters: Merry Farms = மெர்ரி ஃபார்ம்ஸ்."
    : "Translate these Tamil voice-over lines to simple, natural English for YouTube's English captions. Keep it close to the Tamil; write channel names in English (மெர்ரி ஃபார்ம்ஸ் = Merry Farms)."
  return `${what}${channels ? ` The channels: ${channels}.` : ""}\nAnswer with the same numbers, one line each, nothing else.\n\n${items.map((x, n) => `${n + 1}. ${x.text}`).join("\n")}`
}

/** "1. …" lines of an answer → by number. */
function parse(answer: string): Record<number, string> {
  const out: Record<number, string> = {}
  for (const row of answer.split(/\r?\n/)) {
    const m = row.match(/^\s*\**\s*(\d+)\s*[.):\-]\s*(.+?)\s*$/)
    if (m) out[Number(m[1])] = m[2].replace(/^\*+|\*+$/g, "").trim()
  }
  return out
}

export function TranslateCard({ id }: { id: string }) {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const base = `episodes/${id}`
  const [edit, reload] = useJson<Edit>(`${base}/edit.json`)
  const laptops = useLaptops()
  const studio = useStudio()
  const [dir, setDir] = useState<Dir>("ta-en")
  const [answer, setAnswer] = useState("")
  const [copied, setCopied] = useState(false)
  const [asking, setAsking] = useState(false)
  const items = pieces(edit, dir)
  const req = request(items, dir, "")
  const got = parse(answer)
  const ready = items.length > 0 && items.every((_, n) => got[n + 1])
  const canAuto = (!studio || !!studio.plan?.claude) && laptops.some((l) => l.claude && laptopOn(l))

  const ask = async () => {
    setAsking(true)
    const jobId = await newJob(link, id, "translate", { request: req })
    for (let n = 0; n < 100; n++) {
      await new Promise((r) => setTimeout(r, 3000))
      const j = await link.readJson<Job>(`${base}/jobs/${jobId}.json`)
      if (j?.state === "done") { setAnswer((await link.readText(`${base}/translate/${jobId}.txt`)) ?? ""); break }
      if (j?.state === "failed" || j?.state === "resting") { toast(j.message ?? t("Claude could not translate"), "problem"); break }
    }
    setAsking(false)
  }

  const use = async () => {
    const latest = (await link.readJson<Edit>(`${base}/edit.json`)) ?? {}
    items.forEach((x, n) => {
      const seg = latest[x.kind]?.segments?.[x.i]
      const text = got[n + 1]
      if (!seg || !text) return
      if (dir === "en-ta") seg.line = text
      else { seg.line_en = text; seg.line_en_from = (seg.line ?? "").trim() }
    })
    const from = latest.lines_from ?? { by: "none" as const }
    await link.writeJson(`${base}/edit.json`, {
      ...latest,
      ...(dir === "en-ta" ? { lines_from: { ...from, by: from.by === "none" ? "you" as const : from.by, translated: true } } : { captions_en_by: "claude" }),
    })
    await reload()
    setAnswer("")
    toast(t(dir === "en-ta" ? "Tamil lines in place: hear them in the editor, then build" : "English captions in place: they are used at the next build"))
  }

  return (
    <Card title={<span className="flex items-center gap-2"><Languages className="size-5 text-brand" aria-hidden /> {t("Translate the lines")}</span>}>
      <div className="flex flex-wrap gap-1.5">
        {([["ta-en", "Tamil → English captions"], ["en-ta", "English → Tamil voice-over"]] as [Dir, string][]).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={dir === k} onClick={() => { setDir(k); setAnswer("") }}
            className={`min-h-9 rounded-lg border-2 px-3 text-sm font-semibold ${dir === k ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>{t(label)}</button>
        ))}
      </div>
      <p className="mt-2 text-sm text-muted">{items.length
        ? t(dir === "en-ta" ? "{n} line(s) written in English will become Tamil." : "{n} Tamil line(s) get English captions from Claude (better than the laptop's guess from listening).", { n: items.length })
        : t(dir === "en-ta" ? "No line written in English: write a piece's line in English first." : "No Tamil lines yet.")}</p>

      {items.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <Button kind="secondary" disabled={!canAuto || asking} onClick={ask}>{asking ? t("Claude is translating…") : t("Ask Claude now (your subscription)")}</Button>
            <Button kind="ghost" onClick={async () => { await navigator.clipboard.writeText(req); setCopied(true) }}>{copied ? t("Copied ✓: paste it in claude.ai") : t("Copy for claude.ai (free)")}</Button>
          </div>
          {!canAuto && <p className="text-xs text-muted">{t("No laptop with Claude Code is on, so: copy, open claude.ai, paste, send, then paste Claude's answer below.")} <a href="https://claude.ai/new" target="_blank" rel="noreferrer" className="font-semibold text-brand">claude.ai</a></p>}
          <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={4} placeholder={t("Claude's answer (numbered lines)")} className="w-full rounded-xl border border-line px-3 py-2 text-sm" />
          {answer && (
            <ol className="flex flex-col gap-1 text-sm">
              {items.map((x, n) => (
                <li key={n} className="rounded-lg bg-cream p-2">
                  <span className="text-muted">{x.text}</span><br />
                  {got[n + 1] ? <b>{got[n + 1]}</b> : <span className="text-amber-700">{t("missing in the answer")}</span>}
                </li>
              ))}
            </ol>
          )}
          <Button disabled={!ready} onClick={use}>{t("Use these")}</Button>
        </div>
      )}
    </Card>
  )
}
