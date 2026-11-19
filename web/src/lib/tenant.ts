"use client"
/* Tenants (docs/channel-onboarding-plan.md): each family or creator is a tenant; everything it owns lives under
 * t/<tenant>/ in the link, the same idea as Farm For You's tenantDb(tenantId). Tenant #1, Merry Frames
 * (portal-owned: Merry Farms and NivaJoyNithin), keeps today's names, so nothing moved. The database keeps tenants
 * apart too (web/supabase/2026-11-17-tenants.sql). */
import type { Link } from "./link"

export const TENANT1 = "merryframes"
/** What a signed-in login without any studio is told (the sign-in screen then offers to make one). */
export const NO_STUDIO = "This account is not part of any studio yet."

export interface Plan { id: string; name: string; videos_month?: number; channels?: number; storage_gb?: number; claude?: boolean }
export interface Tenant {
  id: string
  name: string
  name_ta?: string
  status: "review" | "trial" | "active" | "paused" | "ended"
  plan?: string
  laptops?: "portal" | "own"
  owners?: string[]
  created?: string
  application?: string
  portal_owned?: boolean
  /** made on the sign-up page by its owner */
  signed_up?: boolean
}
export interface TenantsFile { tenants: Tenant[]; plans?: Plan[] }

export const DEFAULT_PLANS: Plan[] = [
  { id: "free", name: "Free", videos_month: 8, channels: 1, storage_gb: 5, claude: false },
  { id: "portal", name: "Portal-owned (no limits)" },
]

export const tenantPrefix = (t: string) => (!t || t === TENANT1 ? "" : `t/${t}/`)

/** One tenant's view of the link: names under t/<tenant>/ (tenant #1: unchanged). */
export function prefixLink(base: Link, tenant: string): Link {
  const pre = tenantPrefix(tenant)
  if (!pre) return base
  const n = (name: string) => pre + name
  return {
    kind: base.kind,
    maxFile: base.maxFile,
    readJson: (name) => base.readJson(n(name)),
    writeJson: (name, data) => base.writeJson(n(name), data),
    readText: (name) => base.readText(n(name)),
    writeText: (name, text) => base.writeText(n(name), text),
    writeFile: (name, file) => base.writeFile(n(name), file),
    list: async (prefix) => (await base.list(n(prefix))).map((x) => x.slice(pre.length)),
    readAll: async (prefix, contains) => (await base.readAll(n(prefix), contains)).map(([x, d]) => [x.slice(pre.length), d] as [string, never]),
    fileUrl: (name) => base.fileUrl(n(name)),
    watch: (prefix, onChange) => base.watch(n(prefix), onChange),
  }
}

/** What a studio sees about itself (written by the portal): status and plan. Missing for tenant #1. */
export interface Studio { tenant: string; name: string; status: Tenant["status"]; plan: Plan | null }

/** The plan a tenant is on (portal-owned tenants have no limits). */
export function planOf(file: TenantsFile | null, tenant: string): Plan | null {
  if (!tenant || tenant === TENANT1) return null
  const t = file?.tenants.find((x) => x.id === tenant)
  if (!t || t.portal_owned) return null
  return [...(file?.plans ?? []), ...DEFAULT_PLANS].find((p) => p.id === (t.plan ?? "free")) ?? DEFAULT_PLANS[0]
}
