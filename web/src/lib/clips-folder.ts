"use client"
/* The studio's clips folder in Google Drive: each studio keeps its clips in its OWN Google Drive, in a folder named
 * here (Settings → Clips, or Set up a laptop). Its own laptop, with Google Drive for desktop signed in to the same
 * Google account, finds the folder by this name (tools/clips.py) under "My Drive". Tenant #1 keeps Merry-Farms-Clips. */
import { useApp, useJson } from "./app-context"
import { TENANT1 } from "./tenant"
import type { Settings } from "./types"

export const DEFAULT_FOLDER = "Merry Frames Clips"
export const TENANT1_FOLDER = "Merry-Farms-Clips"

/** Characters Google Drive for desktop or Windows would not keep in a folder name. */
export const cleanFolder = (name: string) => name.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60)

export function folderFor(tenant: string, settings: Settings | null): string {
  return cleanFolder(settings?.clips?.folder ?? "") || (tenant === TENANT1 ? TENANT1_FOLDER : DEFAULT_FOLDER)
}

/** This studio's clips folder name, and whether the app may use full Drive access (tenant #1 only: its folder was
 * made by hand and Joy adds clips with the Drive app; every other studio's folder is made by the app itself). */
export function useClipsFolder(): { folder: string; full: boolean } {
  const { tenant } = useApp()
  const [settings] = useJson<Settings>("settings.json")
  return { folder: folderFor(tenant, settings), full: tenant === TENANT1 }
}
