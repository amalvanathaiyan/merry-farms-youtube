"use client"
/* One channel's YouTube connection on every laptop: test it, connect it, or disconnect it. Connecting happens right
 * here, on this phone or computer: Google's sign-in opens, the channel's owner allows it, and the laptop finishes it
 * (app/connect). With only an older "Desktop app" client on the laptop, the sign-in opens in the laptop's browser
 * instead. Results come back in youtube-status.json. */
import { Download, ExternalLink, ImageUp, Link2, Link2Off, PlugZap } from "lucide-react"
import { useEffect, useState } from "react"
import { laptopOn, useLaptops } from "@/components/shell"
import { useToast } from "@/components/toast"
import { useJson, useLink } from "@/lib/app-context"
import { startYouTubeConnect, useGoogleClient } from "@/lib/google-client"
import type { Channel } from "@/lib/channels"
import { T, useT } from "@/lib/i18n"
import { newJob } from "@/lib/link"

interface Entry { checked: string; ok: boolean; connected: boolean; title?: string; channel_id?: string; subscribers?: string; videos?: string; message?: string }
type Status = Record<string, Record<string, Entry>>

const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000)
  return m < 1 ? "now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`
}

export function ChannelConnections({ channel }: { channel: Channel }) {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const laptops = useLaptops()
  const [status] = useJson<Status>("youtube-status.json")
  const [asked, setAsked] = useState("")
  const google = useGoogleClient()

  const ask = async (laptop: string, action: "test" | "connect" | "disconnect" | "branding" | "unwatermark") => {
    if (action === "connect" && google.web) return startYouTubeConnect(google.id, channel.id, laptop) // here, on this device
    await newJob(link, "_app", "youtube", { channel: channel.id, action, laptop, ...(action === "branding" ? { which: "banner" } : {}) })
    setAsked(`${laptop}:${action}`)
    toast(t(action === "connect" ? "Google's sign-in opens on {laptop}: choose {name}'s account there"
      : action === "branding" ? "{laptop} is sending {name}'s banner to YouTube" : action === "unwatermark" ? "{laptop} is taking YouTube's watermark off {name}" : "Asked {laptop}; the answer appears here in a moment",
      { laptop, name: channel.name }), "info")
  }

  if (!laptops.length) return <p className="text-sm text-muted"><T>{"No laptop has joined yet."}</T></p>
  return (
    <div className="flex flex-col gap-2">
      {laptops.map((l) => {
        const e = status?.[channel.id]?.[l.name]
        const has = l.youtube?.includes(channel.id) || e?.connected
        const on = laptopOn(l)
        return (
          <div key={l.name} className="flex flex-col gap-1.5 rounded-xl border border-line p-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`size-2.5 rounded-full ${e ? (e.ok ? "bg-green-600" : "bg-red-600") : has ? "bg-amber-500" : "bg-line"}`} aria-hidden />
              <b className="mr-auto">{l.name}{on ? "" : ` (${t("off")})`}</b>
              <button type="button" disabled={!on || !has} onClick={() => ask(l.name, "test")}
                className="flex min-h-9 items-center gap-1 rounded-lg border-2 border-line px-2.5 font-semibold disabled:opacity-40"><PlugZap className="size-4" aria-hidden /> <T>{"Test"}</T></button>
              <button type="button" disabled={!on} onClick={() => ask(l.name, "connect")}
                className="flex min-h-9 items-center gap-1 rounded-lg border-2 border-brand px-2.5 font-semibold text-brand disabled:opacity-40"><Link2 className="size-4" aria-hidden /> {has ? t("Connect again") : t("Connect")}</button>
              {has && (
                <button type="button" disabled={!on} onClick={() => ask(l.name, "disconnect")} aria-label={t("Disconnect")}
                  className="flex min-h-9 items-center rounded-lg border-2 border-line px-2 text-red-700 disabled:opacity-40"><Link2Off className="size-4" aria-hidden /></button>
              )}
            </div>
            {has && on && (
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => ask(l.name, "branding")}
                  className="flex min-h-9 items-center gap-1.5 rounded-lg border-2 border-line px-2.5 font-semibold">
                  <ImageUp className="size-4" aria-hidden /> <T>{"Update banner on YouTube"}</T></button>
                <button type="button" onClick={() => ask(l.name, "unwatermark")}
                  className="flex min-h-9 items-center gap-1.5 rounded-lg border-2 border-line px-2.5 font-semibold">
                  <T>{"Remove YouTube's watermark"}</T></button>
              </div>
            )}
            {e ? (
              <p className={e.ok ? "text-green-800" : "text-red-700 wrap-anywhere"}>
                {e.ok ? `✓ “${e.title}” · ${e.subscribers ?? "?"} ${t("subscribers")} · ${e.videos ?? "?"} ${t("videos")}` : e.message}
                <span className="text-muted"> · {ago(e.checked)}</span>
              </p>
            ) : (
              <p className="text-muted">{has ? t("Connected; not tested from the app yet.") : t("Not connected on this laptop.")}</p>
            )}
            {asked.startsWith(`${l.name}:`) && !e && <p className="text-xs text-muted"><T>{"Waiting for the laptop…"}</T></p>}
          </div>
        )
      })}
      <LogoRow channel={channel} youtubeId={Object.values(status?.[channel.id] ?? {}).find((x) => x.channel_id)?.channel_id} />
      <p className="text-xs text-muted"><T>{"The banner comes from the channel's art (Art studio). The logo on videos is chosen in the editor (Channel logo on the video), so YouTube's own watermark is not needed."}</T></p>
      <p className="text-xs text-muted">{google.web
        ? t("Connect opens Google's sign-in here: sign in with the Google account that owns the channel and allow it. The laptop keeps the access; it must be on.")
        : t("Connecting needs the Google Cloud client file on that laptop first: press Download JSON on the client in Google Cloud and the laptop takes it from Downloads by itself (docs/setup-youtube.md).")}</p>
    </div>
  )
}

/** The channel's logo (profile picture): YouTube lets no app change it, so: download it here, then YouTube Studio. */
function LogoRow({ channel, youtubeId }: { channel: Channel; youtubeId?: string }) {
  const link = useLink()
  const { t } = useT()
  const [url, setUrl] = useState("")
  useEffect(() => {
    if (!channel.folder) return
    let gone = false
    link.fileUrl(`art/${channel.folder}/profile-800.png`).then((u) => { if (!gone) setUrl(u) }).catch(() => {})
    return () => { gone = true }
  }, [channel.folder, link])
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-2 text-sm">
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-12 rounded-full border border-line" />
      )}
      <span className="mr-auto min-w-40 font-semibold"><T>{"Logo (profile picture)"}</T>
        <span className="block text-xs font-normal text-muted"><T>{"Only YouTube Studio can change it: Customization → Branding → Picture → Change → Publish."}</T></span></span>
      {url && <a href={url} download={`${channel.folder}-logo.png`} className="flex min-h-9 items-center gap-1.5 rounded-lg border-2 border-line px-2.5 font-semibold">
        <Download className="size-4" aria-hidden />{t("Download the logo")}</a>}
      <a href={youtubeId ? `https://studio.youtube.com/channel/${youtubeId}/editing/images` : "https://studio.youtube.com"} target="_blank" rel="noreferrer" className="flex min-h-9 items-center gap-1.5 rounded-lg border-2 border-brand px-2.5 font-semibold text-brand">
        <ExternalLink className="size-4" aria-hidden />{t("Open YouTube Studio")}</a>
    </div>
  )
}
