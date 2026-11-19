/* "local" link: the app runs on a laptop (npm run dev / start) and reads the worker's link folder through
 * /api/local (src/app/api/local/[...path]/route.ts). Changes are noticed by checking every few seconds. */
import type { Link } from "./link"

const api = (name: string) => `/api/local/${name.split("/").map(encodeURIComponent).join("/")}`

export const localLink: Link = {
  kind: "local",
  async readJson(name) {
    // a file being replaced by the worker can fail to read for a moment: try again before saying it is not there
    for (let attempt = 0; attempt < 4; attempt++) {
      const r = await fetch(api(name), { cache: "no-store" })
      if (r.status === 404) return null
      if (r.ok) {
        try {
          return await r.json()
        } catch {}
      }
      await new Promise((res) => setTimeout(res, 150 * (attempt + 1)))
    }
    return null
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
  async writeFile(name, file) {
    const r = await fetch(api(name), { method: "PUT", body: file })
    if (!r.ok) throw new Error(`could not save ${name}: ${r.status}`)
  },
  maxFile: null,
  async readAll(prefix, contains) {
    const names = (await localLink.list(prefix)).filter((n) => n.endsWith(".json") && (!contains || n.includes(contains)))
    return (await Promise.all(names.map(async (n) => [n, await localLink.readJson(n)] as [string, never]))).filter(([, d]) => d != null)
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
