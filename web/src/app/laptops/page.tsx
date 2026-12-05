"use client"
/* Laptops: which computers make the videos, whether they are on, and what they are doing; and setting up the
 * studio's own laptop (or another Merry Frames laptop) in one go: a setup file made here for this studio and login (it fetches
 * public/worker/install.ps1, which signs in, gets the worker, installs Google Drive if wanted, and starts it). */
import { Download, FolderOpen, HardDrive, Laptop as LaptopIcon } from "lucide-react"
import { useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { laptopOn, useLaptops } from "@/components/shell"
import { timeAgo } from "@/components/ui"
import { useApp, useStudio } from "@/lib/app-context"
import { useToast } from "@/components/toast"
import { useClipsFolder } from "@/lib/clips-folder"
import { makePairing } from "@/lib/pairing"
import { T, useT } from "@/lib/i18n"
import { TENANT1 } from "@/lib/tenant"

/** cmd.exe keeps % specially even inside quotes; PowerShell's single quotes double a quote. */
const arg = (v: string) => `'${v.replace(/%/g, "%%").replace(/'/g, "''").replace(/"/g, "")}'`

function setupFile(p: { app: string; tenant: string; email: string; folder: string; studio: string; drive: boolean; voice: boolean; code: string }): string {
  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""
  const sbKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""
  const ps = [
    "$ErrorActionPreference='Stop';",
    "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;",
    "$p=Join-Path $env:TEMP 'merry-frames-install.ps1';",
    `Invoke-WebRequest -UseBasicParsing ${arg(`${p.app}/worker/install.ps1`)} -OutFile $p;`,
    `& $p -App ${arg(p.app)} -Tenant ${arg(p.tenant)} -Email ${arg(p.email)} -SbUrl ${arg(sbUrl)} -SbKey ${arg(sbKey)}`,
    `-Folder ${arg(p.folder)} -Studio ${arg(p.studio)} -Drive ${p.drive ? 1 : 0} -Voice ${p.voice ? 1 : 0}${p.code ? ` -Code ${arg(p.code)}` : ""}`,
  ].join(" ")
  return [
    "@echo off",
    "title Merry Frames Studio - laptop setup",
    "echo Setting up this laptop for Merry Frames Studio. Keep this window open.",
    `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "${ps}"`,
    "if errorlevel 1 pause",
    "",
  ].join("\r\n")
}

export default function LaptopsPage() {
  const laptops = useLaptops()
  const { tenant, user, role, portalAdmin } = useApp()
  const toast = useToast()
  const [code, setCode] = useState("")
  const [pairing, setPairing] = useState(false)
  const studio = useStudio()
  const { folder } = useClipsFolder()
  const { t } = useT()
  const [drive, setDrive] = useState(true)
  const [voice, setVoice] = useState(false)
  const [made, setMade] = useState(false)
  const own = tenant !== TENANT1
  const windows = typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent)

  // the studio's owner (or a Merry Frames admin) pairs the laptop with a one-time code: nobody types a password
  const canPair = own ? role === "owner" : portalAdmin
  const newCode = async (): Promise<string> => {
    if (!canPair) return ""
    setPairing(true)
    try {
      const made = await makePairing(tenant)
      if (made.error) { toast(`${t("No pairing code: the laptop will ask for your password instead")} (${t(made.error)})`, "problem"); return "" }
      setCode(made.code ?? "")
      return made.code ?? ""
    } finally {
      setPairing(false)
    }
  }
  const download = async () => {
    const c = await newCode()
    const text = setupFile({ app: window.location.origin, tenant, email: user ?? "", folder, studio: studio?.name ?? "", drive, voice, code: c })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([text], { type: "application/octet-stream" }))
    a.download = "Merry Frames setup.cmd"
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    setMade(true)
  }

  return (
    <>
      <SectionHeader section="laptops" back={{ href: "/more", label: "More" }} />
      {laptops.map((l) => {
        const on = laptopOn(l)
        return (
          <div key={l.name} className="flex items-start gap-3 rounded-2xl border-2 border-line bg-white p-4">
            <span className={`mt-1.5 size-3 shrink-0 rounded-full ${on ? "bg-green-500" : "bg-slate-400"}`} aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="text-lg font-bold">{l.name}</div>
              <div className="text-sm text-muted">
                {on ? t(l.state === "busy" ? "On, making a video now" : "On, ready for work") : `${t("Laptop off")} · ${t("last seen")} ${timeAgo(l.last_seen)}`}
              </div>
              <div className="mt-1 text-sm text-muted">
                {t(l.claude ? "Can ask Claude by itself" : "Claude only by hand (copy mode)")}
                {l.version ? ` · ${t("worker")} ${l.version}` : ""}
              </div>
              {l.clips_folder && (
                <div className="mt-1 flex items-start gap-1 text-sm text-muted">
                  <FolderOpen className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span className="wrap-anywhere">{t(l.shared_library ? "Clips in Google Drive:" : "Clips on this laptop:")} {l.clips_folder}</span>
                </div>
              )}
            </div>
          </div>
        )
      })}
      {!laptops.length && <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted"><T>{"No laptop has connected yet."}</T></p>}

      {user && (
        <details open={own} className="group flex flex-col gap-3 rounded-2xl border-2 border-brand bg-white p-4 [&[open]>*+*]:mt-3">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-lg font-bold"><LaptopIcon className="size-6 text-brand" aria-hidden /> <T>{own ? "Set up your laptop" : "Add another Merry Frames laptop"}</T></summary>
          {own
            ? <p className="text-sm text-muted"><T>{"Your videos are made on your own Windows laptop. One setup file does everything: it installs the free tools, signs the laptop in to your studio and starts by itself whenever Windows starts."}</T></p>
            : <div className="flex flex-col gap-2 text-sm text-muted">
                <p><T>{"Any Windows laptop you sign in to can help make Merry Frames' videos. One setup file does everything: it installs the free tools, signs the laptop in with your login and starts by itself whenever Windows starts. It gets the channels' openings, endings and thumbnails from the main laptop (the one with the project) by itself."}</T></p>
                <p><T>{"It does everything for Merry Frames: videos, uploads, the daily backup and the usage check, whichever Merry Frames laptop is on. Only making new art (Art studio) needs the laptop with the project."}</T></p>
                <p><T>{"To upload from it: More → Channels → Connect next to this laptop, once (it gets the Google Cloud client by itself)."}</T></p>
              </div>}
          {!windows && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><T>{"Open this page on the Windows laptop you want to use (sign in to the app there), then download the setup file."}</T></p>}

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold"><T>{"Do you keep your videos in Google Drive?"}</T></legend>
            <label className="flex items-start gap-2 rounded-xl border border-line p-2">
              <input type="radio" checked={drive} onChange={() => setDrive(true)} className="mt-1" />
              <span><b><T>{"Yes, use my Google Drive"}</T></b><br /><span className="text-sm text-muted">{own
                ? t("The setup installs Google Drive for desktop (free, from Google), you sign in with your own Google account, and it makes the folder {folder} in My Drive.", { folder })
                : t("The setup installs Google Drive for desktop. Sign in with the Google account whose My Drive has {folder}, so this laptop sees the same clips.", { folder })}</span></span>
            </label>
            <label className="flex items-start gap-2 rounded-xl border border-line p-2">
              <input type="radio" checked={!drive} onChange={() => setDrive(false)} className="mt-1" />
              <span><b><T>{"No, keep them on the laptop"}</T></b><br /><span className="text-sm text-muted">{t("Videos are kept in Videos\\{folder} on the laptop. You add them from your phone in the app.", { folder })}</span></span>
            </label>
          </fieldset>

          <label className="flex items-start gap-2 rounded-xl border border-line p-2 text-sm">
            <input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} className="mt-1" />
            <span><b><T>{"Also install My voice"}</T></b><br /><span className="text-muted"><T>{"Voice-overs in your own voice. About 3.5 GB more and 30–60 minutes; it can also be added later from My voice."}</T></span></span>
          </label>
          <button type="button" onClick={download}
            className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-lg font-bold text-white">
            <Download className="size-6" aria-hidden /> <T>{"Download the setup file"}</T>
          </button>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm">
            <li><T>{"Open the downloaded file Merry Frames setup.cmd (in Downloads)."}</T></li>
            <li><T>{"If Windows says \"Windows protected your PC\": tap More info, then Run anyway. (The file is made by this app for your studio.)"}</T></li>
            <li>{canPair
              ? t("It pairs by itself with the one-time code in the file: no password. If it asks (the file is more than an hour old), type the code shown here, or make a new one.")
              : t("Type the password you use in this app ({email}). It is kept locked on that laptop only.", { email: user })}</li>
            {drive && <li><T>{"When Google Drive opens, sign in with your Google account; the setup waits for it."}</T></li>}
            <li><T>{"Wait until it says Done (10–20 minutes the first time). The laptop then shows here with a green dot."}</T></li>
          </ol>
          {made && <p className="rounded-xl bg-brand-soft p-3 text-sm"><T>{"Downloaded. The laptop keeps itself up to date after that."}</T></p>}
          {canPair && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-2 text-sm">
              {code
                ? <span>{t("Pairing code")}: <b className="font-mono text-lg tracking-widest">{code}</b> <span className="text-muted">{t("(works once, for an hour)")}</span></span>
                : <span className="text-muted"><T>{"A pairing code lets a laptop sign in without your password."}</T></span>}
              <button type="button" disabled={pairing} onClick={() => newCode()}
                className="ml-auto rounded-lg border-2 border-line px-3 py-1.5 font-semibold disabled:opacity-40">{pairing ? t("Making…") : t("New pairing code")}</button>
            </div>
          )}
          {!own && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><T>{"Never run it on the laptop with the project (the one that makes new art): it would replace that laptop's worker."}</T></p>}
        </details>
      )}

      <section className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-4 text-sm leading-relaxed">
        <h2 className="flex items-center gap-2 text-lg font-bold"><HardDrive className="size-5 text-brand" aria-hidden /> <T>{"Where to put your videos"}</T></h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li><T>{"From your phone or any computer: in this app, Clips → Add clips → From this phone or laptop. Any size, no Google account needed."}</T></li>
          <li>{t("Google Drive (if you use it): the Google Drive app on your phone → My Drive → {folder} → + → Upload. Use the same Google account as your laptop's Google Drive.", { folder })}</li>
          <li><T>{"On the laptop: drop them in Videos\\Merry Frames Inbox; they are filed by the day they were filmed."}</T></li>
        </ul>
        <p className="text-muted"><T>{"Claude (optional): Claude Code on the laptop, signed in once with your own Claude subscription. See More → Claude."}</T></p>
      </section>
    </>
  )
}
