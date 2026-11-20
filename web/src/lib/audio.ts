/* Recording in the browser: the best type this phone or computer records, and how a take sounds (used by the
 * voice-over recording screen and My voice). */

/** The recording type to ask the browser for (Chrome and Android: webm/opus; iPhone: mp4). */
export function recordType(): string {
  if (typeof MediaRecorder === "undefined") return ""
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((x) => MediaRecorder.isTypeSupported?.(x)) ?? ""
}

/** How a take sounds, measured in the browser: its loudest point and its average loudness while speaking. */
export async function measure(blob: Blob): Promise<{ peak: number; loud: number; seconds: number }> {
  try {
    const ctx = new AudioContext()
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer())
    const d = buf.getChannelData(0)
    let peak = 0, sum = 0, n = 0
    for (let i = 0; i < d.length; i += 4) {
      const a = Math.abs(d[i])
      if (a > peak) peak = a
      if (a > 0.01) { sum += a * a; n++ } // only while there is sound
    }
    ctx.close()
    return { peak, loud: n ? Math.sqrt(sum / n) : 0, seconds: buf.duration }
  } catch {
    return { peak: 0.5, loud: 0.1, seconds: 0 }
  }
}

/** A plain hint about a take, or "" when it sounds fine. */
export function takeHint(t: { peak: number; loud: number; seconds: number }): string {
  if (t.seconds && t.seconds < 0.6) return "Very short: was anything said?"
  if (t.loud < 0.03) return "Too quiet: hold the phone closer (about a hand's width) or speak up."
  if (t.peak > 0.98) return "Too loud: it may crackle. Hold the phone a little further away."
  return ""
}
