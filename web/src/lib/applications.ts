/* Channel applications (the Farm For You sign-up pattern): applications/<id>.json, added by anyone on /apply,
 * read and decided only by the portal on the Tenants page. */
export const AGREEMENT_VERSION = "2026-11-17"

export interface Application {
  id: string
  number?: number
  owner: string
  phone: string
  email: string
  channel: string
  handle: string
  google: string
  language: string
  topic: string
  samples: string
  message?: string
  plan: string
  agreement: string
  agreed_at: string
  created: string
  status: "applied" | "review" | "more" | "approved" | "rejected" | "hold"
  checklist?: Record<string, boolean>
  notes?: string
  reply?: string
  reviewer?: string
  decided?: string
  tenant?: string
}

export const STATUSES: Application["status"][] = ["applied", "review", "more", "approved", "rejected", "hold"]
export const CHECKS: { key: string; label: string }[] = [
  { key: "contact", label: "Mobile and email confirmed" },
  { key: "ownership", label: "Channel connected: YouTube shows it is theirs" },
  { key: "samples", label: "Sample videos watched; content rules fit" },
  { key: "call", label: "Short call done (if needed)" },
]
