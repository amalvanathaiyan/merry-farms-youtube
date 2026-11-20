/* My voice: the studio's trained voices (myvoice/voices.json). Each voice has its own recordings, consent, training
 * and model; "main" is the first one, kept where the single voice always was (tools/myvoice.py link_prefix). */
import { useState } from "react"
import { useApp, useJson, useWatch } from "./app-context"
import type { Link } from "./link"
import { now } from "./link"
import type { MyVoiceStatus } from "./types"

export interface VoiceEntry {
  id: string
  name: string
  created?: string
  consent?: { own?: boolean; by?: string; at?: string }
}

export const MAIN = "main"

/** Where a voice's recordings, status and tries are in the link. */
export function voicePrefix(id: string): string {
  return id === MAIN ? "myvoice/" : `myvoice/v/${id}/`
}

/** The voices; a studio from before several voices has only the first one (its consent in myvoice/consent.json). */
export function useVoices(): [VoiceEntry[], () => Promise<void>, boolean] {
  const [list, reload, loading] = useJson<VoiceEntry[]>("myvoice/voices.json")
  const [old, reloadOld, loadingOld] = useJson<VoiceEntry["consent"]>("myvoice/consent.json")
  const voices = Array.isArray(list) ? list : old?.own ? [{ id: MAIN, name: "My voice", consent: old }] : []
  return [voices, async () => { await reload(); await reloadOld() }, loading || loadingOld]
}

/** The current list as stored (the old single voice taken in), to change and save. */
export async function readVoices(link: Link): Promise<VoiceEntry[]> {
  const list = await link.readJson<VoiceEntry[]>("myvoice/voices.json")
  if (Array.isArray(list)) return list
  const old = await link.readJson<VoiceEntry["consent"]>("myvoice/consent.json")
  return old?.own ? [{ id: MAIN, name: "My voice", consent: old }] : []
}

export async function saveVoices(link: Link, list: VoiceEntry[]) {
  await link.writeJson("myvoice/voices.json", list)
}

/** A new voice (the first one takes "main", where a single voice always was). */
export async function addVoice(link: Link, name: string, by: string): Promise<string> {
  const list = await readVoices(link)
  const stored = await link.readJson<VoiceEntry[]>("myvoice/voices.json")
  const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 20)
  // "main" only for a studio's very first voice: once a list exists, a deleted "main" may still be being cleared
  const id = Array.isArray(stored) || list.length ? `${slug || "voice"}-${Math.random().toString(36).slice(2, 6)}` : MAIN
  await saveVoices(link, [...list, { id, name: name.trim() || "Voice", created: now(), consent: { own: true, by, at: now() } }])
  return id
}

/** The voices with a trained model (for "Sound like me" and "In my voice"), first one first. */
export function useTrainedVoices(): (VoiceEntry & { model: NonNullable<MyVoiceStatus["model"]> })[] {
  const { link } = useApp()
  const [voices] = useVoices()
  const [models, setModels] = useState<Record<string, MyVoiceStatus["model"]>>({})
  useWatch("myvoice/", async () => {
    if (!link) return
    const all = await link.readAll<MyVoiceStatus>("myvoice/", "status.json")
    const out: Record<string, MyVoiceStatus["model"]> = {}
    for (const [name, st] of all) {
      const m = name.match(/^myvoice\/(?:v\/([^/]+)\/)?status\.json$/)
      if (m && st?.model) out[m[1] ?? MAIN] = st.model
    }
    setModels(out)
  })
  return voices.filter((v) => models[v.id]).map((v) => ({ ...v, model: models[v.id]! }))
}
