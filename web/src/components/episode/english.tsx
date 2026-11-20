"use client"
/* English version (Details tab): makes a copy of the video in English as its own video (lib/english.ts), or, on the
 * copy, says what it is a version of and offers to remake it after the Tamil video changed. */
import { Globe } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useToast } from "@/components/toast"
import { useApp, useJson, useLink } from "@/lib/app-context"
import { englishOf, makeEnglish, missingEnglish } from "@/lib/english"
import { T, useT } from "@/lib/i18n"
import type { Edit, EpisodeInfo } from "@/lib/types"

export function EnglishCard({ id }: { id: string }) {
  const { t } = useT()
  const link = useLink()
  const router = useRouter()
  const toast = useToast()
  const { role } = useApp()
  const [info] = useJson<EpisodeInfo>(`episodes/${id}/episode.json`)
  const [edit] = useJson<Edit>(`episodes/${id}/edit.json`)
  const source = info?.english_of
  const [copy] = useJson<EpisodeInfo>(source ? null : `episodes/${id}-en/episode.json`)
  const [voice, setVoice] = useState("neerja")
  const [busy, setBusy] = useState(false)
  if (!info || !edit || role === "viewer") return null

  const make = async (from: EpisodeInfo, fromEdit: Edit) => {
    setBusy(true)
    const enId = await makeEnglish(link, from, fromEdit, voice)
    setBusy(false)
    toast(t("English version made: the laptop is building its first draft"), "info")
    router.push(`/episodes/${enId}`)
  }

  if (source) return <EnglishOf source={source} voice={voice} setVoice={setVoice} busy={busy} make={make} />
  const missing = missingEnglish(edit)
  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-4">
      <b className="flex items-center gap-2"><Globe className="size-5 text-sky-700" aria-hidden /> <T>{"English version"}</T></b>
      <p className="text-sm text-muted"><T>{"The same video in English, as its own video: the English lines spoken by an English voice (or your trained voice with Sound like me), the English title and English subtitles, marked English on YouTube."}</T></p>
      <EnglishLines edit={edit} />
      {missing > 0 && <p className="text-sm text-amber-800">{t("{n} piece(s) have no English line yet: they will have no voice-over. Edit tab → Translate the lines (Tamil → English) fills them in.", { n: missing })}</p>}
      <VoicePick voice={voice} setVoice={setVoice} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => make(info, edit)} className="min-h-11 rounded-xl bg-sky-700 px-4 font-bold text-white disabled:opacity-60">
          <T>{copy ? "Make it again from this video" : "Make the English version"}</T></button>
        {copy && <Link href={`/episodes/${copy.id}`} className="flex min-h-11 items-center rounded-xl border-2 border-line px-4 font-semibold"><T>{"Open the English version"}</T></Link>}
      </div>
      {copy && <span className="text-xs text-muted"><T>{"Making it again replaces the English version's edit (its uploads stay)."}</T></span>}
    </section>
  )
}

/** The English lines the copy will speak, to check first: the laptop's are written from listening and can be rough. */
function EnglishLines({ edit }: { edit: Edit }) {
  const rows = (["long", "short"] as const).flatMap((k) => (edit[k]?.segments ?? []).filter((s) => (s.line ?? "").trim() && s.voice_src !== "none")
    .map((s, i) => ({ k, i, en: englishOf(s) })))
  if (!rows.length) return null
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-semibold text-brand"><T>{"See the English lines"}</T></summary>
      <ol className="mt-1 flex flex-col gap-1">
        {rows.map((r) => <li key={`${r.k}${r.i}`} className={r.en ? "" : "text-amber-800"}>{r.k === "short" ? "Short" : "▶"} {r.i + 1}: {r.en || "—"}</li>)}
      </ol>
      <p className="mt-1 text-xs text-muted"><T>{"English written by the laptop from listening can be rough (names especially). For better English: Edit tab → Translate the lines (Tamil → English) with Claude, or correct them in the editor."}</T></p>
    </details>
  )
}

function VoicePick({ voice, setVoice }: { voice: string; setVoice: (v: string) => void }) {
  return (
    <label className="text-sm"><T>{"English voice"}</T>{" "}
      <select value={voice} onChange={(e) => setVoice(e.target.value)} className="rounded-lg border border-line bg-white px-2 py-1">
        <option value="neerja">Neerja (woman, India)</option>
        <option value="prabhat">Prabhat (man, India)</option>
      </select>
    </label>
  )
}

function EnglishOf({ source, voice, setVoice, busy, make }: { source: string; voice: string; setVoice: (v: string) => void; busy: boolean
  make: (from: EpisodeInfo, edit: Edit) => Promise<void> }) {
  const [from] = useJson<EpisodeInfo>(`episodes/${source}/episode.json`)
  const [fromEdit] = useJson<Edit>(`episodes/${source}/edit.json`)
  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-sky-200 bg-sky-50 p-4 text-sm">
      <b className="flex items-center gap-2"><Globe className="size-5 text-sky-700" aria-hidden /> <T>{"This is the English version"}</T></b>
      {from ? <Link href={`/episodes/${source}`} className="font-semibold text-brand">{from.name} →</Link> : <span className="text-muted"><T>{"The Tamil video was deleted."}</T></span>}
      {from && fromEdit && (
        <>
          <VoicePick voice={voice} setVoice={setVoice} />
          <button type="button" disabled={busy} onClick={() => make(from, fromEdit)} className="self-start rounded-xl border-2 border-sky-700 px-3 py-2 font-semibold text-sky-800 disabled:opacity-60">
            <T>{"Make it again from the Tamil video"}</T></button>
        </>
      )}
    </section>
  )
}
