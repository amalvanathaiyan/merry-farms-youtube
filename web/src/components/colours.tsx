"use client"
/* Colours: the six palettes; the choice applies at once and follows the person to every device (src/lib/prefs.ts). */
import { useState } from "react"
import { T } from "@/lib/i18n"
import { Card } from "@/components/ui"
import { useApp } from "@/lib/app-context"
import { applyPalette, currentPalette, PALETTES } from "@/lib/palette"
import { savePrefs } from "@/lib/prefs"

export function ColoursCard() {
  const { link, user } = useApp()
  const [chosen, setChosen] = useState(() => (typeof window === "undefined" ? "" : currentPalette()))
  return (
    <Card title={<span id="colours"><T>{"Colours"}</T></span>}>
      <p className="mb-3 text-sm text-muted"><T>{"Your colours follow you to every phone and laptop you sign in on. Others keep their own."}</T></p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {PALETTES.map((p) => {
          const on = chosen === p.id
          return (
            <button key={p.id} onClick={() => {
              applyPalette(p.id)
              setChosen(p.id)
              if (link && user) savePrefs(link, user, { palette: p.id })
            }} aria-pressed={on}
              className={`rounded-xl border-2 p-2 text-left ${on ? "border-ink" : "border-line"}`} style={{ background: p.bg }}>
              <div className="flex gap-1">
                <span className="h-6 flex-[2] rounded-md" style={{ background: p.brand }} />
                <span className="h-6 flex-1 rounded-md" style={{ background: p.leaf }} />
                <span className="h-6 flex-1 rounded-md" style={{ background: p.soft }} />
              </div>
              <div className="mt-1.5 text-sm font-bold" style={{ color: p.brand }}>{p.name}{on ? " ✓" : ""}</div>
              <div className="text-xs text-muted">{p.note}</div>
            </button>
          )
        })}
      </div>
    </Card>
  )
}
