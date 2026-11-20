/* English versions: a copy of a video as its own video (id-en, "… (English)"), with each piece's English line as
 * its voice-over (spoken by an English app voice, or a trained voice with Sound like me), the English title, the
 * English of what people say in the clips as subtitles, and marked English for YouTube (edit.lang "en": the laptop
 * sets the title, the audio language and the captions track; tools/worker.py publish, tools/make_video.py LANG). */
import { newJob, now, type Link } from "./link"
import type { Edit, EpisodeInfo, Segment } from "./types"

/** The English of a piece's line, when the laptop (or someone) wrote it for the line as it is now. */
export function englishOf(s: Segment): string {
  const line = (s.line ?? "").trim()
  return line && s.line_en && (!s.line_en_from || s.line_en_from === line) ? s.line_en.trim() : ""
}

/** How many pieces with a voice-over line have no English yet. */
export function missingEnglish(edit: Edit | null): number {
  let n = 0
  for (const k of ["long", "short"] as const)
    for (const s of edit?.[k]?.segments ?? []) if ((s.line ?? "").trim() && s.voice_src !== "none" && !englishOf(s)) n++
  return n
}

function englishPiece(s: Segment): Segment {
  const en = englishOf(s)
  const out: Segment = { ...s, line: en }
  delete out.rec // a recording is in Tamil
  delete out.voice_src
  if (en) { out.line_en = en; out.line_en_from = en } // so the laptop does not translate it again
  else { delete out.line_en; delete out.line_en_from }
  if (s.said) out.said = s.said.map((x) => ({ ...x, ta: (x.en ?? "").trim(), en: "" })).filter((x) => x.ta)
  return out
}

export function englishEdit(edit: Edit, enTitle: string, voiceName: string): Edit {
  const out: Edit = { ...edit, lang: "en", title: { ta: enTitle, en: "" }, voice: { ...edit.voice, name: voiceName } }
  for (const k of ["long", "short"] as const) {
    const part = edit[k]
    if (part) out[k] = { ...part, segments: part.segments.map(englishPiece) }
  }
  delete out.lines_from
  delete out.channel // the channels' own Tamil titles do not fit an English version
  delete out.description
  delete out.strap
  return out
}

/** Make (or remake) the English version and ask the laptop for its first draft; returns its id. */
export async function makeEnglish(link: Link, info: EpisodeInfo, edit: Edit, voiceName: string): Promise<string> {
  const id = `${info.id}-en`
  const enTitle = (edit.title?.en ?? "").trim() || info.name
  const old = await link.readJson<EpisodeInfo>(`episodes/${id}/episode.json`)
  const copy: EpisodeInfo = {
    id, name: `${info.name} (English)`, clips: info.clips, context: info.context, created: old?.created ?? now(),
    english_of: info.id, lang: "en", ...(info.channels ? { channels: info.channels } : {}),
    ...(old?.uploads ? { uploads: old.uploads } : {}),
  }
  await link.writeJson(`episodes/${id}/episode.json`, copy)
  await link.writeJson(`episodes/${id}/edit.json`, englishEdit(edit, enTitle, voiceName))
  await newJob(link, id, "build")
  return id
}
