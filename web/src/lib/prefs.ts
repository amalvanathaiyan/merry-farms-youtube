"use client"
/* Each person's display choices (colours, text size) follow their account: saved in the link as
 * users/<email>.json and applied on every device they sign in on. The device also keeps a copy, so the page shows the
 * right colours before the link answers. */
import { useEffect } from "react"
import { useApp } from "./app-context"
import type { Link } from "./link"
import { applyPalette, applyTextSize, currentPalette, currentTextSize } from "./palette"

export interface Prefs {
  palette?: string
  text?: "normal" | "large"
  updated?: string
}

const fileOf = (user: string) => `users/${user.toLowerCase().replace(/[^a-z0-9@._+-]/g, "_")}.json`

/** Mounted once in the app frame: applies the signed-in person's saved choices on this device. */
export function usePrefsSync() {
  const { link, user } = useApp()
  useEffect(() => {
    if (!link || !user) return
    ;(async () => {
      const p = await link.readJson<Prefs>(fileOf(user))
      if (p?.palette && p.palette !== currentPalette()) applyPalette(p.palette)
      if (p?.text && p.text !== currentTextSize()) applyTextSize(p.text)
      // first sign-in with this account: keep what this device already shows
      if (!p) await savePrefs(link, user, { palette: currentPalette(), text: currentTextSize() })
    })()
  }, [link, user])
}

export async function savePrefs(link: Link, user: string, patch: Prefs) {
  const old = (await link.readJson<Prefs>(fileOf(user))) ?? {}
  await link.writeJson(fileOf(user), { ...old, ...patch, updated: new Date().toISOString() })
}
