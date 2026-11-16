/* "local" link: the app runs on a laptop (npm run dev / start) and reads the worker's link folder through
 * /api/local (src/app/api/local/[...path]/route.ts). Changes are noticed by checking every few seconds. */
import type { Link } from "./link"

const api = (name: string) => `/api/local/${name.split("/").map(encodeURIComponent).join("/")}`

export const localLink: Link = {
  kind: "local",
  async readJson(name) {
    const r = await fetch(api(name), { cache: "no-store" })
    if (!r.ok) return null
    try {
      return await r.json()
    } catch {
      return null
    }
  },
  async writeJson(name, data) {
    await localLink.writeText(name, JSON.stringify(data, null, 1))
  },
  async readText(name) {
    const r = await fetch(api(name), { cache: "no-store" })
    return r.ok ? r.text() : null
  },
  async writeText(name, text) {
    const r = await fetch(api(name), { method: "PUT", body: text })
    if (!r.ok) throw new Error(`could not save ${name}: ${r.status}`)
  },
  async list(prefix) {
    const r = await fetch(`/api/local-list?prefix=${encodeURIComponent(prefix)}`, { cache: "no-store" })
    return r.ok ? r.json() : []
  },
  async fileUrl(name) {
    return api(name)
  },
  watch(_prefix, onChange) {
    const t = setInterval(onChange, 4000)
    return () => clearInterval(t)
  },
}
