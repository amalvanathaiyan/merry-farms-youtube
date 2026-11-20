/* The clip bin (clipbin.json: {src: {at, by}}): a clip deleted in the app is hidden at once and kept 30 days; Restore
 * brings it back; after 30 days, or Delete for good now, the laptop deletes the file (Drive for desktop moves it to
 * Google Drive's Trash for 30 more days) unless a video still being worked on uses it (tools/worker.py clip_purge). */
import { useJson } from "./app-context"
import { newJob, now, type Link } from "./link"

export const CLIP_BIN_DAYS = 30
export type ClipBin = Record<string, { at: string; by?: string }>

export function useClipBin(): [ClipBin, () => Promise<void>] {
  const [bin, reload] = useJson<ClipBin>("clipbin.json")
  return [bin ?? {}, reload]
}

export async function binClips(link: Link, srcs: string[], by?: string | null) {
  const bin = (await link.readJson<ClipBin>("clipbin.json")) ?? {}
  for (const s of srcs) bin[s] = { at: now(), ...(by ? { by } : {}) }
  await link.writeJson("clipbin.json", bin)
}

export async function restoreClips(link: Link, srcs: string[]) {
  const bin = (await link.readJson<ClipBin>("clipbin.json")) ?? {}
  for (const s of srcs) delete bin[s]
  await link.writeJson("clipbin.json", bin)
}

export async function purgeClips(link: Link, srcs: string[]) {
  if (srcs.length) await newJob(link, "_app", "clip_purge", { srcs: srcs.join("|") })
}

/** When a clip in the bin is deleted for good. */
export function clipGoneOn(at: string): Date {
  return new Date(new Date(at).getTime() + CLIP_BIN_DAYS * 86400e3)
}
