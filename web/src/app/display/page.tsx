"use client"
/* Colours and text: this phone's colours and a larger text size (Farm For You's display settings). */
import { useState } from "react"
import { T } from "@/lib/i18n"
import { ColoursCard } from "@/components/colours"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { useApp } from "@/lib/app-context"
import { applyTextSize, currentTextSize } from "@/lib/palette"
import { savePrefs } from "@/lib/prefs"

export default function DisplayPage() {
  const toast = useToast()
  const { link, user } = useApp()
  const [size, setSize] = useState(() => (typeof window === "undefined" ? "normal" : currentTextSize()))
  return (
    <>
      <SectionHeader section="display" back={{ href: "/more", label: "More" }} />
      <ColoursCard />
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-line bg-white p-4">
        <input type="checkbox" checked={size === "large"} className="mt-1 size-6 shrink-0" onChange={(e) => {
          const next = e.target.checked ? "large" : "normal"
          applyTextSize(next)
          setSize(next)
          if (link && user) savePrefs(link, user, { text: next })
          toast(next === "large" ? "Larger text on" : "Normal text")
        }} />
        <span><span className="text-lg font-bold"><T>{"Larger text"}</T></span><br /><span className="text-sm text-muted"><T>{"Everything in the app a little bigger, on every device you sign in on."}</T></span></span>
      </label>
    </>
  )
}
