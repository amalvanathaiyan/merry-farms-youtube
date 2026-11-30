"use client"
/* Uploading clips from this phone or laptop straight into the studio's own Google Drive (<clips folder>/<YYYYMMDD>/,
 * lib/clips-folder.ts), any size, in 16 MB pieces with progress. Every studio except tenant #1 asks Google only for
 * drive.file (the files this app makes: not a restricted permission, so no paid review and no access to anything
 * else in the person's Drive); tenant #1 keeps full Drive access for its hand-made Merry-Farms-Clips folder. Google sign-in in the browser (Google Identity Services); the access lasts about an
 * hour and is kept in memory only. Needs NEXT_PUBLIC_GOOGLE_CLIENT_ID: a free OAuth client of type "Web application"
 * (docs/setup-drive-upload.md). Nothing goes through Supabase. */

export const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ""
let clientId = CLIENT_ID // or the one a laptop shares (lib/google-client.ts)
export const setClientId = (id: string) => { if (id) clientId = id }
const FULL = "https://www.googleapis.com/auth/drive"
const OWN_FILES = "https://www.googleapis.com/auth/drive.file"
const DIR = "application/vnd.google-apps.folder"
const PIECE = 16 * 1024 * 1024 // a multiple of 256 KB, as Drive asks

interface TokenClient { requestAccessToken: (o?: { prompt?: string }) => void }
interface GoogleOAuth {
  accounts: { oauth2: { initTokenClient: (c: { client_id: string; scope: string; callback: (r: { access_token?: string; error?: string; expires_in?: number }) => void }) => TokenClient } }
}
declare global { interface Window { google?: GoogleOAuth } }

let token = ""
let expires = 0
let tokenScope = ""

function loadScript(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve()
  return new Promise((ok, fail) => {
    const s = document.createElement("script")
    s.src = "https://accounts.google.com/gsi/client"
    s.onload = () => ok()
    s.onerror = () => fail(new Error("Google sign-in could not load"))
    document.head.appendChild(s)
  })
}

export const signedIn = (full = false) => !!token && Date.now() < expires - 60_000 && tokenScope === (full ? FULL : OWN_FILES)

/** Google's sign-in window (the studio's own Google account; the one its laptop's Google Drive uses). */
export async function signIn(full = false): Promise<void> {
  await loadScript()
  const scope = full ? FULL : OWN_FILES
  await new Promise<void>((ok, fail) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId, scope,
      callback: (r) => {
        if (!r.access_token) return fail(new Error(r.error ?? "not signed in"))
        token = r.access_token
        tokenScope = scope
        expires = Date.now() + (r.expires_in ?? 3600) * 1000
        ok()
      },
    })
    client.requestAccessToken({ prompt: token ? "" : "select_account" })
  })
}

async function api(path: string, init: RequestInit = {}) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/${path}`, {
    ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) },
  })
  if (!r.ok) throw new Error(`Google Drive: ${r.status} ${(await r.text()).slice(0, 200)}`)
  return r.json()
}

async function folder(name: string, parent?: string): Promise<string> {
  const q = `name='${name.replace(/'/g, "\\'")}' and mimeType='${DIR}' and trashed=false` + (parent ? ` and '${parent}' in parents` : "")
  const found = await api(`files?q=${encodeURIComponent(q)}&fields=files(id)&spaces=drive`)
  if (found.files?.length) return found.files[0].id
  const made = await api("files?fields=id", { method: "POST", body: JSON.stringify({ name, mimeType: DIR, ...(parent ? { parents: [parent] } : {}) }) })
  return made.id
}

/** One file into <top>/<day>/ in the signed-in person's Drive, resumable; onProgress gets 0..1. Returns the Drive
 * file id. With drive.file the search sees only folders this app made, so the app makes the folder the first time. */
export async function uploadToDrive(file: File, day: string, onProgress: (p: number) => void, top: string, full = false): Promise<string> {
  if (!signedIn(full)) await signIn(full)
  const parent = await folder(day, await folder(top, "root"))
  const start = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json; charset=UTF-8",
      "x-upload-content-type": file.type || "video/mp4", "x-upload-content-length": String(file.size) },
    body: JSON.stringify({ name: file.name, parents: [parent] }),
  })
  const where = start.headers.get("location")
  if (!start.ok || !where) throw new Error(`Google Drive did not start the upload (${start.status})`)
  let sent = 0
  while (sent < file.size) {
    const end = Math.min(sent + PIECE, file.size)
    const r = await fetch(where, { method: "PUT", headers: { "content-range": `bytes ${sent}-${end - 1}/${file.size}` }, body: file.slice(sent, end) })
    if (r.status === 200 || r.status === 201) {
      onProgress(1)
      return (await r.json()).id
    }
    if (r.status !== 308) throw new Error(`Google Drive stopped the upload (${r.status})`)
    const range = r.headers.get("range")
    sent = range ? Number(range.split("-")[1]) + 1 : end
    onProgress(sent / file.size)
  }
  throw new Error("the upload ended without an answer")
}

/** The day a clip was filmed, from a camera-style file name (VID_20261115_…, IMG-20261116-WA…, PXL_20261115…,
 * feeder_20261116), or null. Shared files lose their own date on the way, so the name is the best guide. */
export function dayFromName(name: string): string | null {
  const m = /(20\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])/.exec(name)
  return m ? `${m[1]}${m[2]}${m[3]}` : null
}

export const ymd = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`
}
