/* The app voice of a line, as the laptop names it (tools/make_video.py voice_line): voice-<sha1(name|rate|text)[:12]>.mp3
 * in episodes/<id>/voice/, with its length in episodes/<id>/voice/index.json (written by the voice and voice_all
 * jobs). Lets the editor play a line it has voiced before without asking the laptop again. */
import type { Edit } from "./types"

/** The Tamil voices' full names (as tools/make_video.py VOICES). */
export const VOICE_NAMES: Record<string, string> = {
  pallavi: "ta-IN-PallaviNeural", valluvar: "ta-IN-ValluvarNeural", saranya: "ta-LK-SaranyaNeural", kumar: "ta-LK-KumarNeural",
  kani: "ta-MY-KaniNeural", surya: "ta-MY-SuryaNeural", neerja: "en-IN-NeerjaNeural", prabhat: "en-IN-PrabhatNeural", venba: "ta-SG-VenbaNeural", anbu: "ta-SG-AnbuNeural",
}

export async function voiceFileName(text: string, voice: Edit["voice"]): Promise<string> {
  const id = voice?.name ?? "pallavi"
  const name = VOICE_NAMES[id] ?? id
  const rate = voice?.rate ?? "+0%"
  const bytes = new TextEncoder().encode(`${name}|${rate}|${text.trim()}`)
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-1", bytes)), (b) => b.toString(16).padStart(2, "0")).join("")
  return `voice-${hash.slice(0, 12)}.mp3`
}
