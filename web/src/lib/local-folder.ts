import "server-only"
import path from "node:path"

/** The worker's link folder, for the "local" link. Only when LINK_FOLDER is set (never on Vercel). */
export function linkFolder(): string | null {
  return process.env.LINK_FOLDER || null
}

/** Resolve a link name inside the folder, refusing anything that climbs out of it. */
export function safePath(name: string): string | null {
  const root = linkFolder()
  if (!root) return null
  const p = path.resolve(root, name)
  return p.startsWith(path.resolve(root) + path.sep) ? p : null
}
