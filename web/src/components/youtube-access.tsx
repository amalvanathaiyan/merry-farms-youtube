"use client"
/* Tenants → a studio → YouTube uploads with Merry Frames' Google Cloud: on or off, for this studio only
 * (youtube-grants.json at the top of the link; the project laptop hands the client out or takes it back,
 * tools/ytaccess.py). Off by default: a studio can always use its own Google Cloud project instead. */
import { Youtube } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { useToast } from "@/components/toast"
import { useApp } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import { giveYoutubeNow } from "@/lib/art-give"
import { newJob } from "@/lib/link"

interface Grants { studios: Record<string, { on: boolean; by?: string; at?: string }> }

export function YoutubeAccess({ tenantId }: { tenantId: string }) {
  const { base, user } = useApp()
  const toast = useToast()
  const { t } = useT()
  const [grants, setGrants] = useState<Grants | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (base) setGrants((await base.readJson<Grants>("youtube-grants.json")) ?? { studios: {} })
  }, [base])
  useEffect(() => {
    const first = setTimeout(load, 0)
    return () => clearTimeout(first)
  }, [load])

  if (!base || !grants) return null
  const g = grants.studios[tenantId]
  const on = !!g?.on

  const flip = async (next: boolean) => {
    setBusy(true)
    try {
      // read again just before writing: another admin may have changed another studio meanwhile
      const cur = (await base.readJson<Grants>("youtube-grants.json")) ?? { studios: {} }
      const at = new Date().toISOString()
      const studios = { ...cur.studios, [tenantId]: { on: next, by: user ?? "portal", at } }
      await base.writeJson("youtube-grants.json", { studios })
      setGrants({ studios })
      // handed out (or taken back) right now from the app; the project laptop's job is the safety net
      const now = await giveYoutubeNow(base, tenantId, next, at).catch(() => false)
      await newJob(base, "_app", "yt_access")
      toast(t(next
        ? (now ? "Switched on: their laptop can upload with it within minutes" : "Switched on: the main laptop gives them access in a minute or two")
        : "Switched off: their laptop stops uploading with it in a minute or two"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-lg bg-cream p-2">
      <label className="flex min-h-10 cursor-pointer items-center gap-2 font-semibold">
        <input type="checkbox" className="size-5" checked={on} disabled={busy} onChange={(e) => flip(e.target.checked)} />
        <Youtube className="size-4 text-brand" aria-hidden /> <T>{"YouTube uploads with Merry Frames' Google Cloud"}</T>
      </label>
      <p className="text-xs text-muted">
        {on
          ? <T>{"On. Also add their channel's Google account as a test user in Google Cloud (Google Auth Platform → Audience → Test users), or Google refuses the sign-in. Their uploads count against your project's daily uploads."}</T>
          : <T>{"Off: they upload by hand (Download for YouTube) or with their own Google Cloud project (Help → Uploading by the laptop)."}</T>}
        {g?.at && <> · {g.by} · {new Date(g.at).toLocaleDateString()}</>}
      </p>
    </div>
  )
}
