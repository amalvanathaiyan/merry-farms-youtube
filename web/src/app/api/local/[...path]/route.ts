/* The "local" link's files: GET reads (JSON, text, video with byte ranges, pictures), PUT writes text/JSON.
 * Only when LINK_FOLDER is set, i.e. when the app runs on a laptop; on Vercel this answers 404. */
import { createReadStream } from "node:fs"
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises"
import path from "node:path"
import { Readable } from "node:stream"
import { safePath } from "@/lib/local-folder"

const TYPES: Record<string, string> = {
  ".json": "application/json; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".srt": "text/plain; charset=utf-8",
  ".mp4": "video/mp4", ".jpg": "image/jpeg", ".png": "image/png",
}

async function target(params: Promise<{ path: string[] }>) {
  const { path: parts } = await params
  return safePath(parts.map(decodeURIComponent).join("/"))
}

export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const p = await target(params)
  if (!p) return new Response("not found", { status: 404 })
  let size: number
  try {
    size = (await stat(p)).size
  } catch {
    return new Response("not found", { status: 404 })
  }
  const type = TYPES[path.extname(p).toLowerCase()] ?? "application/octet-stream"
  if (type === "video/mp4") {
    // byte ranges, so the video player can seek
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") ?? "")
    const start = m && m[1] ? Number(m[1]) : 0
    const end = m && m[2] ? Number(m[2]) : size - 1
    const body = Readable.toWeb(createReadStream(p, { start, end })) as ReadableStream
    return new Response(body, {
      status: m ? 206 : 200,
      headers: { "content-type": type, "accept-ranges": "bytes", "content-length": String(end - start + 1),
        ...(m ? { "content-range": `bytes ${start}-${end}/${size}` } : {}), "cache-control": "no-store" },
    })
  }
  try {
    return new Response(new Uint8Array(await readFile(p)), { headers: { "content-type": type, "cache-control": "no-store" } })
  } catch {
    // the worker is replacing the file this very moment (Windows locks it): ask the app to try again
    return new Response("busy", { status: 503 })
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const p = await target(params)
  if (!p) return new Response("not found", { status: 404 })
  await mkdir(path.dirname(p), { recursive: true })
  const tmp = p + ".tmp"
  await writeFile(tmp, Buffer.from(await req.arrayBuffer())) // text or a whole video, byte for byte
  await rename(tmp, p)
  return new Response("ok")
}
