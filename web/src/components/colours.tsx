"use client"
/* Settings → Colours: the six palettes; the choice applies at once and is kept on this phone. */
import { useState } from "react"
import { Card } from "@/components/ui"
import { applyPalette, currentPalette, PALETTES } from "@/lib/palette"

export function ColoursCard() {
  const [chosen, setChosen] = useState(() => (typeof window === "undefined" ? "" : currentPalette()))
  return (
    <Card title={<span id="colours">Colours</span>}>
      <p className="mb-3 text-sm text-muted">Pick the app&apos;s colours on this phone. Others keep their own choice.</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {PALETTES.map((p) => {
          const on = chosen === p.id
          return (
            <button key={p.id} onClick={() => { applyPalette(p.id); setChosen(p.id) }} aria-pressed={on}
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
