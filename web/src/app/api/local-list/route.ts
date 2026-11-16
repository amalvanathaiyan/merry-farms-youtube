/* The "local" link's list: every file under a prefix, as link names. Only when LINK_FOLDER is set. */
import { readdir } from "node:fs/promises"
import path from "node:path"
import { linkFolder, safePath } from "@/lib/local-folder"

export async function GET(req: Request) {
  const root = linkFolder()
  const prefix = new URL(req.url).searchParams.get("prefix") ?? ""
  const base = prefix ? safePath(prefix.replace(/\/$/, "")) : root
  if (!root || !base) return Response.json([], { status: root ? 200 : 404 })
  try {
    const entries = await readdir(base, { recursive: true, withFileTypes: true })
    const names = entries
      .filter((e) => e.isFile() && !e.name.endsWith(".tmp"))
      .map((e) => path.relative(root, path.join(e.parentPath, e.name)).split(path.sep).join("/"))
    return Response.json(names)
  } catch {
    return Response.json([])
  }
}
