"use client"
/* What YouTube will show: titles, a description per channel, tags. Saved into the edit (edit.json). */
import { useState } from "react"
import { Button, Card } from "@/components/ui"
import { useJson, useLink } from "@/lib/app-context"
import type { Edit } from "@/lib/types"

export function DetailsCard({ id }: { id: string }) {
  const link = useLink()
  const name = `episodes/${id}/edit.json`
  const [saved, reload] = useJson<Edit>(name)
  const [draft, setDraft] = useState<Pick<Edit, "title" | "description" | "tags"> | null>(null)
  const [busy, setBusy] = useState(false)
  const d = draft ?? { title: saved?.title, description: saved?.description, tags: saved?.tags }
  const set = (patch: Partial<typeof d>) => setDraft({ ...d, ...patch })

  return (
    <Card title="Details for YouTube">
      <div className="space-y-3">
        <Field label="Title in Tamil" value={d.title?.ta ?? ""} onChange={(v) => set({ title: { ...d.title, ta: v } })} />
        <Field label="Title in English" value={d.title?.en ?? ""} onChange={(v) => set({ title: { ...d.title, en: v } })} />
        <Area label="Description on Merry Farms" value={d.description?.merryfarms ?? ""}
          onChange={(v) => set({ description: { ...d.description, merryfarms: v } })} />
        <Area label="Description on NivaJoyNithin" value={d.description?.nivajoynithin ?? ""}
          onChange={(v) => set({ description: { ...d.description, nivajoynithin: v } })} />
        <Field label="Tags (separated by commas)" value={(d.tags ?? []).join(", ")}
          onChange={(v) => set({ tags: v.split(",").map((t) => t.trim()).filter(Boolean) })} />
      </div>
      <div className="mt-4 flex items-center gap-2">
        <Button disabled={!draft || busy} onClick={async () => {
          setBusy(true)
          const latest = (await link.readJson<Edit>(name)) ?? {}
          await link.writeJson(name, { ...latest, ...draft })
          await reload()
          setDraft(null)
          setBusy(false)
        }}>Save</Button>
        {draft && <span className="text-sm font-semibold text-amber-700">not saved</span>}
      </div>
      <p className="mt-2 text-xs text-muted">
        The Tamil title is also drawn on the long video&apos;s thumbnail (rebuild to update it). Every description ends with
        &quot;© {new Date().getFullYear()} Merry Frames. All rights reserved. Please do not re-upload.&quot;, added when the video is sent to YouTube.
      </p>
    </Card>
  )
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
    </label>
  )
}

function Area({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={4} className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
    </label>
  )
}
