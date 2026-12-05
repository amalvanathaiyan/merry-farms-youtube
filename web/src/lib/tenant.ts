"use client"
/* Tenants (docs/channel-onboarding-plan.md): each family or creator is a tenant; everything it owns lives under
 * t/<tenant>/ in the link, the same idea as Farm For You's tenantDb(tenantId). Tenant #1, Merry Frames
 * (portal-owned: Merry Farms and NivaJoyNithin), keeps today's names, so nothing moved. The database keeps tenants
 * apart too (web/supabase/2026-11-17-tenants.sql). */
import type { Link } from "./link"

export const TENANT1 = "merryframes"
/** What a signed-in login without any studio is told (the sign-in screen then offers to make one). */
export const NO_STUDIO = "This account is not part of any studio yet."

/** What a plan includes (docs/tenant-plans.md). Empty number = no limit. The portal's admins can grant any studio more
 *  than its plan (Tenant.extras), and give art and YouTube uploads to any channel whatever its plan. */
export interface Plan {
  id: string
  name: string
  /** what it costs, in the portal's words (e.g. "Free", "₹499 a month"); empty = not set yet */
  price?: string
  /** one line saying who it is for */
  summary?: string
  videos_month?: number
  channels?: number
  /** its share of the free online space (Supabase), in MB; big files live on the studio's laptop */
  online_mb?: number
  /** old: Merry Frames' laptops made its videos. Never any more: every studio works on its own laptop */
  portal_laptops?: boolean
  /** Claude writes and checks by itself on the laptop (else the free copy mode) */
  claude?: boolean
  /** art Merry Frames makes for each channel and the admins give in the Art library */
  art?: ("logo" | "animations" | "frames")[]
  /** uploads to YouTube with Merry Frames' Google Cloud (switched on per studio on the Tenants page) */
  youtube_uploads?: boolean
  support?: string
  /** old: the clip storage in GB (before online_mb) */
  storage_gb?: number
  /** 2 = the standard plans of 5 Dec 2026 */
  v?: number
}

/** What the portal's admins grant one studio beyond its plan. Missing = as the plan says. */
export type Extras = Partial<Pick<Plan, "videos_month" | "channels" | "online_mb" | "claude" | "youtube_uploads">> & { note?: string }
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
  /** granted beyond its plan by the portal's admins */
  extras?: Extras
}
export interface TenantsFile { tenants: Tenant[]; plans?: Plan[] }

/** The three plans (docs/tenant-plans.md): the admins can change any number on the Tenants page. */
export const STANDARD_PLANS: Plan[] = [
  { id: "free", v: 2, name: "Starter", price: "Free", summary: "One channel, to start",
    videos_month: 8, channels: 1, online_mb: 150, claude: false, art: [], youtube_uploads: false,
    support: "Help pages in the app" },
  { id: "studio", v: 2, name: "Studio", price: "", summary: "A growing channel: your logo and frames on every video",
    videos_month: 30, channels: 2, online_mb: 400, claude: false, art: ["logo", "frames"], youtube_uploads: false,
    support: "WhatsApp, answered within 2 days" },
  { id: "pro", v: 2, name: "Pro", price: "", summary: "Everything done for you, uploads included",
    channels: 5, online_mb: 600, claude: true, art: ["logo", "animations", "frames"], youtube_uploads: true,
    support: "WhatsApp, answered the same day" },
]
export const DEFAULT_PLANS: Plan[] = [...STANDARD_PLANS, { id: "portal", name: "Portal-owned (no limits)" }]

/** A studio's plan with what the admins granted it on top (what studio.json carries and the laptops follow). */
export function effectivePlan(plan: Plan, extras?: Extras): Plan {
  const out: Plan = { ...plan }
  for (const [k, v] of Object.entries(extras ?? {})) if (k !== "note" && v !== undefined && v !== null) (out as unknown as Record<string, unknown>)[k] = v
  return out
}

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
export interface Studio { tenant: string; name: string; status: Tenant["status"]; plan: Plan | null; plan_id?: string; extras?: Extras }

/** The plan a tenant is on (portal-owned tenants have no limits). */
export function planOf(file: TenantsFile | null, tenant: string): Plan | null {
  if (!tenant || tenant === TENANT1) return null
  const t = file?.tenants.find((x) => x.id === tenant)
  if (!t || t.portal_owned) return null
  const base = [...(file?.plans ?? []), ...DEFAULT_PLANS].find((p) => p.id === (t.plan ?? "free")) ?? DEFAULT_PLANS[0]
  return effectivePlan(base, t.extras)
}
