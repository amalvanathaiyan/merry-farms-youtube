"use client"
/* A studio's channel: the logo, animations and frames Merry Frames gave it (lib/art.ts), and asking for them. Only
 * Merry Frames' admins give art (More → Art library); a studio cannot switch it on itself. */
import { Check, Palette } from "lucide-react"
import { useState } from "react"
import { useToast } from "@/components/toast"
import { useApp, useJson, useLink } from "@/lib/app-context"
import { ART_PARTS, PART_LABEL, type ArtPart, type ArtRequests, type GivenChannel } from "@/lib/art"
import type { Channel } from "@/lib/channels"
import { T, useT } from "@/lib/i18n"

export function ChannelArt({ channel, given }: { channel: Channel; given?: GivenChannel }) {
  const link = useLink()
  const { user } = useApp()
  const toast = useToast()
  const { t } = useT()
  const [asks, reload] = useJson<ArtRequests>("art-request.json")
  const [asking, setAsking] = useState(false)
  const has = given?.parts ?? []
  const missing = ART_PARTS.filter((p) => !has.includes(p))
  const [parts, setParts] = useState<ArtPart[]>(missing)
  const [note, setNote] = useState("")
  const waiting = (asks?.requests ?? []).find((r) => r.channel === channel.id && !r.done)

  const send = async () => {
    const cur = (await link.readJson<ArtRequests>("art-request.json")) ?? { requests: [] }
    const rest = cur.requests.filter((r) => !(r.channel === channel.id && !r.done))
    await link.writeJson("art-request.json", {
      requests: [...rest, { channel: channel.id, parts, note: note.trim() || undefined, at: new Date().toISOString(), by: user ?? undefined }].slice(-50),
    })
    await reload()
    setAsking(false)
    toast(t("Asked: Merry Frames will make it and switch it on for this channel"))
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-cream p-3 text-sm">
      <div className="flex items-center gap-2 font-semibold"><Palette className="size-4 text-brand" aria-hidden /> <T>{"Logo, animations and frames"}</T></div>
      <ul className="flex flex-col gap-0.5">
        {ART_PARTS.map((p) => (
          <li key={p} className={has.includes(p) ? "text-green-800" : "text-muted"}>
            {has.includes(p) ? "✓ " : "– "}{t(PART_LABEL[p])}{has.includes(p) ? "" : ` (${t("not yet")})`}
          </li>
        ))}
      </ul>
      {has.length > 0 && given?.name && <p className="text-xs text-muted">{t("From Merry Frames: {name}", { name: given.name })}</p>}
      {waiting && !asking && (
        <p className="flex items-center gap-1 text-amber-800"><Check className="size-4" aria-hidden /> {t("Asked on {day}: Merry Frames will switch it on when it is ready.", { day: new Date(waiting.at).toLocaleDateString() })}</p>
      )}
      {missing.length > 0 && !asking && (
        <button type="button" onClick={() => { setParts(missing); setAsking(true) }}
          className="self-start rounded-xl border-2 border-brand px-3 py-2 font-semibold text-brand">{waiting ? t("Change what I asked") : t("Ask Merry Frames for these")}</button>
      )}
      {asking && (
        <div className="flex flex-col gap-2">
          {missing.map((p) => (
            <label key={p} className="flex min-h-9 items-center gap-2">
              <input type="checkbox" className="size-5" checked={parts.includes(p)}
                onChange={(e) => setParts(e.target.checked ? [...parts, p] : parts.filter((x) => x !== p))} />
              {t(PART_LABEL[p])}
            </label>
          ))}
          <label className="flex flex-col gap-1">
            <span className="font-semibold"><T>{"Anything Merry Frames should know (your logo, colours, style)"}</T></span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={600} className="rounded-xl border border-line px-3 py-2" />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={!parts.length} onClick={send} className="flex-1 rounded-xl bg-brand py-2.5 font-semibold text-white disabled:opacity-40"><T>{"Send"}</T></button>
            <button type="button" onClick={() => setAsking(false)} className="rounded-xl border-2 border-line px-4 py-2.5 font-semibold"><T>Cancel</T></button>
          </div>
        </div>
      )}
    </div>
  )
}
