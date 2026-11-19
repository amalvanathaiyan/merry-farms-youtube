"use client"
/* Which link the app uses, who is signed in, which tenant (studio) is open, and a hook to read a shared file that
 * refreshes itself. */
import type { Session } from "@supabase/supabase-js"
import { createContext, useCallback, useContext, useEffect, useState } from "react"
import type { Link } from "./link"
import { localLink } from "./link-local"
import { supabase, supabaseLink } from "./link-supabase"
import { NO_STUDIO, prefixLink, TENANT1, type Studio, type TenantsFile } from "./tenant"

interface TenantChoice { id: string; name: string; role: "owner" | "editor" | "viewer" }

interface AppState {
  link: Link | null
  /** The whole link (portal pages: tenants.json, applications/); the same as `link` for tenant #1. */
  base: Link | null
  user: string | null // email, or "this laptop" in local mode
  ready: boolean
  error: string | null
  tenant: string
  tenants: TenantChoice[]
  role: TenantChoice["role"]
  portalAdmin: boolean
  setTenant: (id: string) => void
}

const NONE: AppState = {
  link: null, base: null, user: null, ready: false, error: null, tenant: TENANT1, tenants: [], role: "owner",
  portalAdmin: false, setTenant: () => {},
}
const Ctx = createContext<AppState>(NONE)
const TENANT_KEY = "mf-tenant"

/** Which tenants this person may open (docs/channel-onboarding-plan.md). Before the tenant SQL is run, everyone
 * signed in is tenant #1's and a portal admin, exactly as before. */
async function tenantsFor(base: Link, local: boolean): Promise<{ list: TenantChoice[]; admin: boolean }> {
  const file = await base.readJson<TenantsFile>("tenants.json").catch(() => null)
  const named = (id: string) => (id === TENANT1 ? "Merry Frames" : file?.tenants.find((t) => t.id === id)?.name ?? id)
  let member = true
  let admin = true
  let mine: { tenant: string; role: TenantChoice["role"] }[] = []
  if (!local) {
    const sb = supabase()
    const m = await sb.rpc("is_member")
    member = !m.error && !!m.data
    const a = await sb.rpc("is_portal_admin")
    admin = a.error ? member : !!a.data
    const tm = await sb.from("tenant_members").select("tenant, role")
    if (!tm.error) mine = (tm.data ?? []) as typeof mine
  }
  const list: TenantChoice[] = []
  if (member || admin) list.push({ id: TENANT1, name: named(TENANT1), role: "owner" })
  for (const r of mine) if (!list.some((x) => x.id === r.tenant)) list.push({ id: r.tenant, name: named(r.tenant), role: r.role })
  if (admin) for (const t of file?.tenants ?? []) if (!list.some((x) => x.id === t.id)) list.push({ id: t.id, name: t.name, role: "owner" })
  return { list, admin }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(NONE)

  const setTenant = useCallback((id: string) => {
    try { localStorage.setItem(TENANT_KEY, id) } catch {}
    setState((s) => {
      const choice = s.tenants.find((t) => t.id === id)
      if (!choice || !s.base) return s
      return { ...s, tenant: id, role: choice.role, link: prefixLink(s.base, id) }
    })
  }, [])

  useEffect(() => {
    let stop = () => {}
    const open = async (base: Link, user: string, local: boolean) => {
      const { list, admin } = await tenantsFor(base, local)
      let saved = ""
      try { saved = localStorage.getItem(TENANT_KEY) ?? "" } catch {}
      const choice = list.find((t) => t.id === saved) ?? list[0]
      setState({
        link: choice ? prefixLink(base, choice.id) : null, base, user, ready: true,
        error: choice ? null : NO_STUDIO,
        tenant: choice?.id ?? TENANT1, tenants: list, role: choice?.role ?? "viewer", portalAdmin: admin, setTenant,
      })
    }
    ;(async () => {
      let mode = "supabase"
      try {
        mode = (await (await fetch("/api/mode")).json()).link
      } catch {}
      if (mode === "local") {
        await open(localLink, "this laptop", true)
        return
      }
      try {
        const sb = supabase()
        const apply = (s: Session | null) => {
          if (s) open(supabaseLink, s.user.email ?? "", false)
          else setState({ ...NONE, ready: true, setTenant })
        }
        apply((await sb.auth.getSession()).data.session)
        stop = sb.auth.onAuthStateChange((e, s) => { if (e !== "TOKEN_REFRESHED") apply(s) }).data.subscription.unsubscribe
      } catch (e) {
        setState({ ...NONE, ready: true, error: (e as Error).message, setTenant })
      }
    })()
    return () => stop()
  }, [setTenant])

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>
}

export const useApp = () => useContext(Ctx)

export function useLink(): Link {
  const { link } = useApp()
  if (!link) throw new Error("not signed in")
  return link
}

/** One call for a burst of changes: waits until changes pause (0.4 s), but never longer than 2 s. */
function bundled(fn: () => void): [() => void, () => void] {
  let timer: ReturnType<typeof setTimeout> | null = null
  let first = 0
  const fire = () => { timer = null; first = 0; fn() }
  const call = () => {
    const now = Date.now()
    if (!first) first = now
    if (timer) clearTimeout(timer)
    timer = setTimeout(fire, now - first > 1600 ? 0 : 400)
  }
  return [call, () => { if (timer) clearTimeout(timer) }]
}

/** Read a shared JSON file and keep it fresh while anything under `watch` (default: the file) changes. */
export function useJson<T>(name: string | null, watch?: string): [T | null, () => Promise<void>, boolean] {
  const { link } = useApp()
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const load = useCallback(async () => {
    if (!link || !name) return
    setData(await link.readJson<T>(name))
    setLoading(false)
  }, [link, name])
  useEffect(() => {
    if (!link || !name) return
    const first = setTimeout(load, 0) // first read, then on every change
    const [later, cancel] = bundled(load)
    const stop = link.watch(watch ?? name, later)
    return () => {
      clearTimeout(first)
      cancel()
      stop()
    }
  }, [link, name, watch, load])
  return [data, load, loading]
}

/** Run something whenever anything under `prefix` changes (and at the start, and when `deps` change). */
export function useWatch(prefix: string, fn: () => void, deps: unknown[] = []) {
  const { link } = useApp()
  useEffect(() => {
    if (!link) return
    const first = setTimeout(fn, 0)
    const [later, cancel] = bundled(fn)
    const stop = link.watch(prefix, later)
    return () => {
      clearTimeout(first)
      cancel()
      stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, prefix, ...deps])
}

/** This studio's status and plan (t/<id>/studio.json, written by the portal or at sign-up); null for tenant #1,
 * which has no limits. */
export function useStudio(): Studio | null {
  const { tenant } = useApp()
  const [s] = useJson<Studio>(tenant === TENANT1 ? null : "studio.json")
  return s
}
