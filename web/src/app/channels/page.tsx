"use client"
/* Channels: every YouTube channel videos are made for (any number). Add, change or remove one; see which laptops can
 * upload to it. Merry Frames' own channels take their opening, ending, Shorts badge and thumbnail frame from their
 * folders; a studio's channel has only the logo, animations and frames Merry Frames gave it (components/channel-art),
 * and asks for them here. Anything missing is simply left out of its videos. */
import { Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { ChannelArt } from "@/components/channel-art"
import { ChannelConnections } from "@/components/channel-connections"
import { useToast } from "@/components/toast"
import { useLink, useStudio } from "@/lib/app-context"
import { useGivenArt } from "@/lib/art"
import { useChannels, type Channel } from "@/lib/channels"
import { T, useT } from "@/lib/i18n"

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "")

export default function ChannelsPage() {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const [channels, reload] = useChannels()
  const [editing, setEditing] = useState<Channel | null>(null)
  const [removing, setRemoving] = useState("")
  const studio = useStudio()
  const maxChannels = studio?.plan?.channels
  const full = maxChannels != null && channels.length >= maxChannels
  const art = useGivenArt()

  const save = async (list: Channel[], said: string) => {
    await link.writeJson("channels.json", { channels: list })
    await reload()
    toast(t(said))
  }

  return (
    <>
      <SectionHeader section="channels" back={{ href: "/more", label: "More" }} />
      {channels.map((c) => {
        return (
          <section key={c.id} className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-4">
            <div className="flex items-center gap-3">
              <span className="size-10 shrink-0 rounded-full" style={{ background: c.colors?.title_bg ?? "#2f4f5f" }} aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="text-lg font-bold wrap-anywhere">{c.name}</div>
                <div className="text-sm text-muted wrap-anywhere">{c.handle ?? ""}{c.playlist ? ` · ${c.playlist}` : ""}</div>
              </div>
            </div>
            <ChannelConnections channel={c} />
            {art.studio && <ChannelArt channel={c} given={art.given[c.id]} />}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setEditing(c)} className="rounded-xl border-2 border-line px-3 py-2 font-semibold"><T>Change</T></button>
              {removing !== c.id ? (
                <button type="button" onClick={() => setRemoving(c.id)} disabled={channels.length < 2 && !studio}
                  className="flex items-center gap-1 rounded-xl border-2 border-red-200 px-3 py-2 font-semibold text-red-700 disabled:opacity-40">
                  <Trash2 className="size-4" aria-hidden /> <T>Remove</T></button>
              ) : (
                <span className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-2 text-sm">
                  <T>New videos will no longer be made for it. Videos already on YouTube stay.</T>
                  <button type="button" onClick={async () => { await save(channels.filter((x) => x.id !== c.id), "Channel removed"); setRemoving("") }}
                    className="rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white"><T>Yes, remove</T></button>
                  <button type="button" onClick={() => setRemoving("")} className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold"><T>Cancel</T></button>
                </span>
              )}
            </div>
          </section>
        )
      })}

      {!editing && full && (
        <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900"><T vars={{ n: String(maxChannels) }}>{"Your plan has room for {n} channel(s). To add more, contact the portal about a bigger plan."}</T></p>
      )}
      {!editing && !full && (
        <button type="button" onClick={() => setEditing({ id: "", name: "" })}
          className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand px-4 font-bold text-white">
          <Plus className="size-5" aria-hidden /> <T>Add a channel</T></button>
      )}
      {editing && (
        <ChannelForm channel={editing} onCancel={() => setEditing(null)} onSave={async (c) => {
          const exists = channels.some((x) => x.id === c.id)
          await save(exists ? channels.map((x) => (x.id === c.id ? c : x)) : [...channels, c], exists ? "Channel saved" : "Channel added")
          setEditing(null)
        }} />
      )}
      <p className="px-1 text-sm text-muted">
        {art.studio
          ? <T>{"A new channel needs no art to start: videos are made without a logo, opening, ending or frames until Merry Frames switches them on for it."}</T>
          : <T>A new channel needs no art to start: videos are made without an opening, ending or Shorts badge until its folder has them.</T>}
      </p>
    </>
  )
}

function ChannelForm({ channel, onSave, onCancel }: { channel: Channel; onSave: (c: Channel) => Promise<void>; onCancel: () => void }) {
  const { t } = useT()
  const [c, setC] = useState<Channel>({ ...channel })
  const isNew = !channel.id
  const set = (patch: Partial<Channel>) => setC({ ...c, ...patch })
  const id = isNew ? slug(c.name) : c.id
  return (
    <form className="flex flex-col gap-3 rounded-2xl border-2 border-brand bg-white p-4" onSubmit={(e) => {
      e.preventDefault()
      onSave({ ...c, id, folder: c.folder || c.name.replace(/[^A-Za-z0-9]+/g, "") })
    }}>
      <h2 className="text-lg font-bold">{isNew ? t("Add a channel") : c.name}</h2>
      <Field label={t("Name")} value={c.name} onChange={(v) => set({ name: v })} required />
      <Field label={t("Handle (e.g. @MyChannel)")} value={c.handle ?? ""} onChange={(v) => set({ handle: v })} />
      <Field label={t("Playlist for its videos")} value={c.playlist ?? ""} onChange={(v) => set({ playlist: v })} />
      <Field label={t("Hashtags")} value={c.hashtags ?? ""} onChange={(v) => set({ hashtags: v })} />
      <Field label={t("Tags (separated by commas)")} value={(c.tags ?? []).join(", ")} onChange={(v) => set({ tags: v.split(",").map((x) => x.trim()).filter(Boolean) })} />
      <Field label={t("How it is named in other channels' descriptions")} value={c.about ?? ""} onChange={(v) => set({ about: v })} />
      <div className="grid grid-cols-3 gap-2 text-sm">
        <Color label={t("Title colour")} value={c.colors?.title_bg ?? "#2f4f5f"} onChange={(v) => set({ colors: { ...c.colors, title_bg: v } })} />
        <Color label={t("Second colour")} value={c.colors?.en_fg ?? "#2f4f5f"} onChange={(v) => set({ colors: { ...c.colors, en_fg: v } })} />
        <Color label={t("Light colour")} value={c.colors?.en_bg ?? "#f7f6f3"} onChange={(v) => set({ colors: { ...c.colors, en_bg: v } })} />
      </div>
      {isNew && c.name && <p className="text-xs text-muted">{t("Its id")}: <code>{id}</code></p>}
      <div className="flex gap-2">
        <button type="submit" disabled={!c.name.trim() || !id} className="flex-1 rounded-xl bg-brand py-2.5 font-semibold text-white disabled:opacity-40"><T>Save</T></button>
        <button type="button" onClick={onCancel} className="rounded-xl border-2 border-line px-4 py-2.5 font-semibold"><T>Cancel</T></button>
      </div>
    </form>
  )
}

function Field({ label, value, onChange, required }: { label: string; value: string; onChange: (v: string) => void; required?: boolean }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <input value={value} required={required} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
    </label>
  )
}

function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="font-semibold">{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-10 w-full rounded-lg border border-line" />
    </label>
  )
}
