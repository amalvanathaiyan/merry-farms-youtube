"use client"
/* Settings: every choice the app and the laptops use, in one place (settings.json in the link), and, read-only, how
 * this app is connected (link, Supabase, Google Drive upload, laptops). Channels, music, Claude and colours keep their
 * own pages; this page links to them. */
import { cleanFolder, folderFor } from "@/lib/clips-folder"
import Link from "next/link"
import { useEffect, useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { laptopOn, useLaptops } from "@/components/shell"
import { useToast } from "@/components/toast"
import { useApp, useJson, useLink } from "@/lib/app-context"
import { useChannels } from "@/lib/channels"
import { clearKept, keptBytes } from "@/lib/file-access"
import { useGoogleClient } from "@/lib/google-client"
import { T, useT } from "@/lib/i18n"
import { newJob } from "@/lib/link"
import { TENANT1 } from "@/lib/tenant"
import { VOICES, type Settings } from "@/lib/types"

export default function SettingsPage() {
  const { id: CLIENT_ID } = useGoogleClient()
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const [saved, reload] = useJson<Settings>("settings.json")
  const [draft, setDraft] = useState<Settings | null>(null)
  const s: Settings = draft ?? saved ?? {}
  const set = (patch: Partial<Settings>) => setDraft({ ...s, ...patch })
  const laptops = useLaptops()
  const [channels] = useChannels()
  const { portalAdmin, tenant } = useApp()
  const year = new Date().getFullYear()
  // an outside studio keeps its drafts on its laptop unless it chose otherwise (tools/worker.py enter_tenant)
  const defaultMode = tenant === TENANT1 ? "online" : "laptop"
  const filesMode = s.storage?.files ?? defaultMode
  const savedMode = saved?.storage?.files ?? defaultMode

  const save = async () => {
    const latest = (await link.readJson<Settings>("settings.json")) ?? {}
    const next = { ...latest, ...draft }
    if (next.clips?.folder !== undefined) next.clips = { ...next.clips, folder: cleanFolder(next.clips.folder) || undefined }
    await link.writeJson("settings.json", next)
    await reload()
    setDraft(null)
    toast(t("Settings saved"))
  }

  return (
    <>
      <SectionHeader section="settings" back={{ href: "/more", label: "More" }} />

      <Group title={t("Clips")}>
        <Check label={t("Look on Drive for new clips by itself, every 5 minutes")} checked={s.clips?.auto_scan !== false}
          onChange={(v) => set({ clips: { ...s.clips, auto_scan: v } })} />
        <p className="text-sm text-muted"><T>{"Off: the laptop looks only when you press Check Drive (Clips page), or when you add clips in the app. It still waits quietly for your requests and sends videos at their upload time."}</T></p>
        <label className="block">
          <span className="text-sm font-semibold"><T>{"Clips folder in your Google Drive"}</T></span>
          <input value={s.clips?.folder ?? folderFor(tenant, saved)} maxLength={60}
            onChange={(e) => set({ clips: { ...s.clips, folder: e.target.value } })}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2" />
          <span className="text-xs text-muted"><T>{"Under My Drive. Your laptop finds it by this name; change it only if your clips are already in another folder."}</T></span>
        </label>
      </Group>

      <Group title={t("New videos")}>
        <label className="block">
          <span className="text-sm font-semibold"><T>{"Voice for new videos"}</T></span>
          <select value={s.defaults?.voice ?? "pallavi"} onChange={(e) => set({ defaults: { ...s.defaults, voice: e.target.value } })}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2">
            {VOICES.map((v) => <option key={v.id} value={v.id}>{v.label} · {v.note}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold"><T>{"Voice speed"}</T></span>
          <select value={s.defaults?.rate ?? "+0%"} onChange={(e) => set({ defaults: { ...s.defaults, rate: e.target.value } })}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2">
            {["-20%", "-10%", "+0%", "+10%", "+20%"].map((r) => <option key={r} value={r}>{r === "+0%" ? t("normal") : r}</option>)}
          </select>
        </label>
        <Check label={t("Make it crisp (steady, brighten, clean the sound)")} checked={s.defaults?.crisp !== false}
          onChange={(v) => set({ defaults: { ...s.defaults, crisp: v } })} />
        <label className="block">
          <span className="text-sm font-semibold"><T>{"Copyright mark on every video"}</T></span>
          <input value={s.copyright?.mark ?? `© ${year} Merry Frames`} onChange={(e) => set({ copyright: { mark: e.target.value } })}
            className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
          <span className="text-xs text-muted"><T>{"Empty: no mark in the corner."}</T></span>
        </label>
      </Group>

      <Group title={t("Uploading")}>
        <label className="block">
          <span className="text-sm font-semibold"><T>{"Usual time for “One a day”"}</T></span>
          <input type="time" value={s.uploads?.time ?? "18:00"} onChange={(e) => set({ uploads: { ...s.uploads, time: e.target.value } })}
            className="mt-1 block rounded-xl border border-line px-3 py-2" />
        </label>
        <p className="text-sm"><Link href="/channels" className="font-semibold text-brand underline">{t("Channels")}</Link>: {channels.map((c) => c.name).join(", ")}</p>
      </Group>

      <Group title={t("Captions")}>
        <p className="text-sm text-muted"><T>{"The laptop writes down what is said, with its own free speech model (no internet, no AI subscription). Correct the words in the editor; every video uploads with Tamil and English captions."}</T></p>
        <Check label={t("Write down what people say in the clips")} checked={s.captions?.spoken !== false}
          onChange={(v) => set({ captions: { ...s.captions, spoken: v } })} />
        <Check label={t("English captions too")} checked={s.captions?.english !== false}
          onChange={(v) => set({ captions: { ...s.captions, english: v } })} />
        <label className="block">
          <span className="text-sm font-semibold"><T>{"Subtitles in the picture"}</T></span>
          <select value={s.captions?.burn ?? "both"} onChange={(e) => set({ captions: { ...s.captions, burn: e.target.value as "both" } })}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2">
            <option value="both">{t("On long videos and Shorts")}</option>
            <option value="shorts">{t("Only on Shorts (long videos: viewers switch captions on)")}</option>
            <option value="none">{t("Never (only YouTube's captions)")}</option>
          </select>
          <span className="text-xs text-muted"><T>{"Many people watch Shorts with the sound off."}</T></span>
        </label>
        <label className="block">
          <span className="text-sm font-semibold"><T>{"Subtitle style"}</T></span>
          <select value={s.captions?.style ?? "shorts"} onChange={(e) => set({ captions: { ...s.captions, style: e.target.value as "shorts" } })}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2">
            <option value="shorts">{t("Word by word on Shorts, plain lines on long videos")}</option>
            <option value="both">{t("Word by word everywhere")}</option>
            <option value="plain">{t("Plain lines everywhere")}</option>
          </select>
          <span className="text-xs text-muted"><T>{"Word by word: a few big words at a time, the word being said lit up in yellow. Shows in the next build."}</T></span>
        </label>
      </Group>

      <Group title={t("Content review")}>
        <label className="block">
          <span className="text-sm font-semibold"><T>{"Your own words to look out for (separated by commas)"}</T></span>
          <textarea rows={2} value={(s.review?.words ?? []).join(", ")} lang="ta"
            onChange={(e) => set({ review: { words: e.target.value.split(",").map((w) => w.trim()).filter(Boolean) } })}
            className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
          <span className="text-xs text-muted"><T>{"Added to the built-in list (injury, death of animals, medicines, weapons, misleading claims) in every check."}</T></span>
        </label>
      </Group>

      <Group title={t("Where big files are kept")}>
        <p className="text-sm text-muted"><T>{"The drafts are the big files. Details, edits, pictures and the editor's small clip copies go through Supabase, so you can edit on any phone."}</T></p>
        {(["online", "laptop"] as const).map((m) => (
          <label key={m} className="flex cursor-pointer items-start gap-3">
            <input type="radio" name="files" checked={filesMode === m} onChange={() => set({ storage: { ...s.storage, files: m } })} className="mt-1 size-5 shrink-0" />
            <span><b>{t(m === "online" ? "Online (Supabase)" : "On this studio's laptop")}</b><br />
              <span className="text-sm text-muted">{t(m === "online"
                ? "Every phone and laptop can watch everything. Uses Supabase's free space (1 GB) and downloads."
                : "Big files stay on the laptop that makes the videos and play there straight from it. Saves most of Supabase's space.")}</span></span>
          </label>
        ))}
        {filesMode === "laptop" && (
          <>
            <Check label={t("Small copies for phones: drafts at 360p (about a seventh of the size), and the editor's clip copies")} checked={s.storage?.phone_copies !== false}
              onChange={(v) => set({ storage: { ...s.storage, phone_copies: v } })} />
            <button type="button" disabled={!!draft || savedMode !== "laptop"}
              onClick={async () => { await newJob(link, "_app", "move_files"); toast(t("A laptop moves the big files already in Supabase; this can take a while"), "info") }}
              className="min-h-10 rounded-xl border-2 border-line bg-white px-3 font-semibold disabled:opacity-40"><T>{"Move existing big files to the laptop now"}</T></button>
            {(draft || savedMode !== "laptop") && <p className="text-xs text-muted"><T>{"Save the settings first."}</T></p>}
          </>
        )}
        <KeptOnDevice />
      </Group>

      {portalAdmin && <BackupsCard />}

      <Group title={t("Space")}>
        <Check label={t("Free space automatically")} checked={s.storage?.auto !== false} onChange={(v) => set({ storage: { ...s.storage, auto: v } })} />
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Pct label={t("Start when full at")} value={s.storage?.start ?? 0.8} onChange={(v) => set({ storage: { ...s.storage, start: v } })} />
          <Pct label={t("Free down to")} value={s.storage?.target ?? 0.7} onChange={(v) => set({ storage: { ...s.storage, target: v } })} />
        </div>
      </Group>

      <Group title={t("More settings on their own pages")}>
        <ul className="flex flex-wrap gap-2 text-sm font-semibold">
          {[["/claude", "Claude"], ["/music", "Music"], ["/display", "Colours and text"], ["/laptops", "Laptops"], ["/storage", "Storage"], ["/brand", "Art studio"]].map(([href, label]) => (
            <li key={href}><Link href={href} className="block rounded-xl border-2 border-line px-3 py-2">{t(label)}</Link></li>
          ))}
        </ul>
      </Group>

      <Group title={t("How this app is connected (read only)")}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="font-semibold"><T>{"Shared link"}</T></dt><dd className="wrap-anywhere">{link.kind === "supabase" ? `Supabase · ${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}` : t("a folder on this laptop")}</dd>
          <dt className="font-semibold"><T>{"Drive upload"}</T></dt><dd>{CLIENT_ID ? t("switched on") : t("not set up (docs/setup-drive-upload.md)")}</dd>
          <dt className="font-semibold"><T>{"Laptops"}</T></dt>
          <dd className="flex flex-col">
            {laptops.length ? laptops.map((l) => (
              <span key={l.name} className="wrap-anywhere">{l.name} · {laptopOn(l) ? t("on") : t("off")} · {t("worker")} {l.version ?? "?"}{l.claude ? " · Claude" : ""} · {l.clips_folder ?? ""}</span>
            )) : t("none yet")}
          </dd>
        </dl>
        <p className="text-xs text-muted"><T>{"Passwords and keys never appear here: they stay on each laptop or in Vercel."}</T></p>
      </Group>

      <div className="sticky bottom-[76px] z-10 flex items-center gap-2 rounded-2xl border border-line bg-cream/95 p-2 backdrop-blur lg:bottom-2">
        <button type="button" disabled={!draft} onClick={save} className="flex-1 rounded-xl bg-brand py-2.5 font-semibold text-white disabled:opacity-40"><T>{"Save settings"}</T></button>
        {draft && <button type="button" onClick={() => setDraft(null)} className="rounded-xl border-2 border-line bg-white px-4 py-2.5 font-semibold"><T>{"Undo"}</T></button>}
      </div>
    </>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-4">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  )
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-3 font-semibold">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-6 shrink-0" />{label}
    </label>
  )
}

function Pct({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="font-semibold">{label}</span>
      <select value={String(value)} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full rounded-xl border border-line bg-white px-2 py-2">
        {[0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9].map((p) => <option key={p} value={p}>{Math.round(p * 100)}%</option>)}
      </select>
    </label>
  )
}

/** Files this device keeps after playing them once (so they are not downloaded from Supabase again). */
function KeptOnDevice() {
  const { t } = useT()
  const [bytes, setBytes] = useState<number | null>(null)
  useEffect(() => { keptBytes().then(setBytes).catch(() => setBytes(0)) }, [])
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-cream p-2 text-sm">
      <span className="flex-1">{t("Kept on this device")}: <b>{bytes === null ? "…" : `${Math.round(bytes / 1e6)} MB`}</b>
        <span className="block text-xs text-muted"><T>{"Videos and pictures played once are kept here, so they are not downloaded again."}</T></span></span>
      <button type="button" onClick={async () => { await clearKept(); setBytes(0) }} className="rounded-lg border-2 border-line bg-white px-3 py-1.5 font-semibold"><T>{"Free this space"}</T></button>
    </div>
  )
}

/** The daily backup (tools/backup.py): when, how big, where; and one now. Portal admins only (it holds every studio). */
function BackupsCard() {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const [b] = useJson<{ last?: string; laptop?: string; file?: string; size?: number; rows?: number; files?: number; copies?: string[] }>("backups.json")
  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-4 text-sm">
      <h2 className="text-lg font-bold"><T>{"Backups"}</T></h2>
      {b?.last ? (
        <p>{t("Last backup")}: <b>{new Date(b.last).toLocaleString()}</b> {t("on")} {b.laptop} · {b.rows} {t("records")}, {b.files} {t("files")}, {Math.max(1, Math.round((b.size ?? 0) / 1000))} KB
          <span className="block text-xs text-muted wrap-anywhere">{(b.copies ?? []).join(" · ")}</span></p>
      ) : <p className="text-muted"><T>{"No backup yet."}</T></p>}
      <p className="text-xs text-muted"><T>{"Once a day a portal laptop saves every record (edits, settings, plans, channels, studios) and the recorded voices and music, on the laptop and in Google Drive (Merry-Frames-Backups); the last 14 are kept. Drafts and videos are not needed: they are made again from the clips."}</T></p>
      <button type="button" onClick={async () => { await newJob(link, "_app", "backup"); toast(t("A laptop makes a backup now"), "info") }}
        className="min-h-10 rounded-xl border-2 border-line px-3 font-semibold"><T>{"Back up now"}</T></button>
    </section>
  )
}
