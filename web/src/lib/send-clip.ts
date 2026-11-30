"use client"
/* Sending one video or photo from this phone or laptop through the app (no Google account needed), any size, the
 * original file: a small one goes into the link as incoming/<day>/<file>; a bigger one in 20 MB pieces
 * (incoming/<day>/<file>.parts/0001 …, then done.json), which the studio's laptop takes as they arrive and joins
 * back into the original (tools/worker.py take_uploads), then files into the clips under the day it was made. */
import type { Link } from "./link"
import { newJob } from "./link"

const PIECE = 20 * 1024 * 1024 // well under the online storage's 50 MB a file; small enough to resend on a weak signal
export const safeName = (name: string) => name.replace(/[\\/:*?"<>|#%]+/g, "_")

async function tries<T>(fn: () => Promise<T>, times = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await fn() } catch (e) {
      if (i >= times) throw e
      await new Promise((ok) => setTimeout(ok, 2000 * i)) // a weak signal: wait and send the piece again
    }
  }
}

/** Send one file; onProgress gets 0..1. Throws when a piece still fails after a few tries. */
export async function sendThroughApp(link: Link, file: File, day: string, onProgress: (p: number) => void): Promise<void> {
  const name = `incoming/${day}/${safeName(file.name)}`
  if (!link.maxFile || file.size <= link.maxFile) {
    await tries(() => link.writeFile(name, file))
    onProgress(1)
    return
  }
  const count = Math.ceil(file.size / PIECE)
  for (let k = 0; k < count; k++) {
    await tries(() => link.writeFile(`${name}.parts/${String(k + 1).padStart(4, "0")}`, file.slice(k * PIECE, (k + 1) * PIECE)))
    onProgress((k + 1) / count)
    if ((k + 1) % 10 === 0) await newJob(link, "_app", "scan") // the laptop takes the pieces so far, keeping storage small
  }
  await link.writeJson(`${name}.parts/done.json`, { name: safeName(file.name), size: file.size, pieces: count, piece: PIECE })
}
