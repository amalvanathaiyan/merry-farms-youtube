"use client"
/* A line at the top of every page when this studio is not running normally (paused, ended or still under review).
 * Tenant #1 never sees it. */
import Link from "next/link"
import { useStudio } from "@/lib/app-context"
import { T } from "@/lib/i18n"

const SAID: Record<string, string> = {
  review: "Your studio is waiting for review. Meanwhile, connect your channel (More → Channels) and add clips; videos are made and uploaded once it is approved.",
  paused: "Your studio is paused: no new videos are made and nothing is uploaded. Contact the portal to start it again.",
  ended: "Your studio has ended. Your videos can still be seen here; nothing new is made.",
}

export function StudioNotice() {
  const studio = useStudio()
  const said = studio && SAID[studio.status]
  if (!said) return null
  return (
    <p className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <T>{said}</T> <Link href="/account" className="font-semibold underline"><T>{"Your plan"}</T></Link>
    </p>
  )
}
