"use client"
/* Pairing a laptop without anyone's password (web/supabase/2026-12-06-laptop-pairing.sql): the laptop gets its own
 * hidden family login ("laptop-…", editor, a long random password nobody sees) and a one-time code, valid 60 minutes,
 * that hands that login to it. The setup file carries the code; the laptop asks for it when the file is older. The
 * laptop's login is removed like any family login (More → Password and sign-in). */
import { addFamilyMember, familyEmail } from "./auth"
import { supabase } from "./link-supabase"

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789" // no 0/O or 1/I: easy to read out and type

function random(chars: string, n: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(n))
  return Array.from(bytes, (b) => chars[b % chars.length]).join("")
}

/** A new laptop login and its pairing code ("ABCD-EFGH"), or why it could not be made. */
export async function makePairing(tenant: string): Promise<{ code?: string; error?: string }> {
  const id = `laptop-${random("abcdefghjkmnpqrstuvwxyz23456789", 6)}`
  const password = random("ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789", 32)
  const name = `Laptop ${new Date().toLocaleDateString()}`
  const failed = await addFamilyMember(tenant, id, name, "editor", password)
  if (failed) return { error: failed }
  const code = random(LETTERS, 8)
  const { error } = await supabase().rpc("create_pairing", { code, studio: tenant, login: { email: familyEmail(id, tenant), password } })
  if (error) return { error: /function|schema cache/i.test(error.message) ? "Pairing codes work after the 6 Dec SQL (web/supabase/2026-12-06-laptop-pairing.sql) is run once." : error.message }
  return { code: `${code.slice(0, 4)}-${code.slice(4)}` }
}
