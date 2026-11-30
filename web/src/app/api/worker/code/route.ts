/* The laptop worker for a studio's own laptop (web/worker/worker.zip, made by tools/pack_worker.py), handed only to
 * someone signed in to the app: the setup script (public/worker/install.ps1) signs in with the studio's login first
 * and sends its access token. The code is not public; nothing secret is in it. */
import { readFile } from "node:fs/promises"
import path from "node:path"

export const runtime = "nodejs"

export async function GET(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!token || !url || !key) return new Response("sign in first", { status: 401 })
  const who = await fetch(`${url}/auth/v1/user`, { headers: { authorization: `Bearer ${token}`, apikey: key } })
  if (!who.ok) return new Response("sign in first", { status: 401 })
  const zip = await readFile(path.join(process.cwd(), "worker", "worker.zip"))
  return new Response(new Uint8Array(zip), {
    headers: { "content-type": "application/zip", "content-disposition": 'attachment; filename="merry-frames-worker.zip"', "cache-control": "no-store" },
  })
}
