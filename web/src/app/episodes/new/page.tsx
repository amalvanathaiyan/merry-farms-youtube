"use client"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useMemo, useState } from "react"
import { Button, Card, dayLabel } from "@/components/ui"
import { useJson, useLink } from "@/lib/app-context"
import { createEpisode } from "@/lib/episodes"
import type { ClipsFile } from "@/lib/types"

export default function NewEpisodePage() {
  return <Suspense><NewEpisode /></Suspense>
}

function NewEpisode() {
  const link = useLink()
  const router = useRouter()
  const q = useSearchParams()
  const [clips] = useJson<ClipsFile>("clips.json")
  const all = useMemo(() => Object.values(clips?.days ?? {}).flat(), [clips])
  const initial = q.get("clips")?.split("|") ?? (q.get("day") ? (clips?.days[q.get("day")!] ?? []).map((c) => c.src) : [])
  const [picked, setPicked] = useState<string[] | null>(null)
  const chosen = picked ?? initial
  const [name, setName] = useState("")
  const [context, setContext] = useState("")
  const [busy, setBusy] = useState(false)
  const day = chosen[0]?.split(":")[1]?.split("/")[0] ?? ""

  return (
    <Card title="New video">
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        const id = await createEpisode(link, name.trim() || "Video", day, chosen, context)
        router.push(`/episodes/${id}`)
      }}>
        <label className="block">
          <span className="font-semibold">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Feeders are ready"
            className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
        </label>
        <label className="block">
          <span className="font-semibold">What happened (facts for the script)</span>
          <textarea value={context} onChange={(e) => setContext(e.target.value)} rows={3}
            placeholder="Day 10 of the first batch. 250 Sonali chicks. Feeders and drinkers set up under the lamps."
            className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
          <span className="text-xs text-muted">Only what is written here (and what the clips show) goes into the voice-over.</span>
        </label>
        <div>
          <span className="font-semibold">Clips {day && `(${dayLabel(day)})`}</span>
          <ul className="mt-1 space-y-1">
            {all.filter((c) => chosen.includes(c.src) || c.src.includes(`:${day}/`)).map((c) => (
              <li key={c.src}>
                <label className="flex items-center gap-2">
                  <input type="checkbox" className="h-5 w-5 accent-[#a8262b]" checked={chosen.includes(c.src)}
                    onChange={() => setPicked(chosen.includes(c.src) ? chosen.filter((x) => x !== c.src) : [...chosen, c.src])} />
                  <span className="truncate">{c.name}</span>
                  <span className="text-xs text-muted">{c.orientation === "portrait" ? "Short" : "long"}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
        <Button type="submit" disabled={busy || !chosen.length}>Create</Button>
      </form>
    </Card>
  )
}
