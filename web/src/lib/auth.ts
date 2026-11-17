"use client"
/* Sign-in the Farm For You way (web/supabase/2026-11-17-sign-in.sql):
 *   owners and portal admins: email or username + password, "Forgot password" by email
 *   family members: Family ID + password on one studio, made and reset by the owner
 *   the email code stays as a fallback (and for anyone without a password yet). */
import { createClient } from "@supabase/supabase-js"
import { supabase } from "./link-supabase"

export const MIN_PASSWORD = 8
const FAMILY_DOMAIN = "family.merryframes.internal"

/** A family member's hidden login (they never see it): niva + merryframes → niva.merryframes@family.merryframes.internal */
export const familyEmail = (code: string, studio: string) => `${code.trim().toLowerCase()}.${studio.trim().toLowerCase()}@${FAMILY_DOMAIN}`
export const isFamilyEmail = (email: string | null | undefined) => !!email && email.toLowerCase().endsWith(`@${FAMILY_DOMAIN}`)
export const familyIdOk = (code: string) => /^[a-z][a-z0-9_-]{1,19}$/.test(code.trim().toLowerCase())

/** Owner or admin: an email, or a username (looked up), with a password. Returns an error message, or null. */
export async function signInWithLogin(login: string, password: string): Promise<string | null> {
  let email = login.trim()
  if (!email.includes("@")) {
    const { data, error } = await supabase().rpc("username_email", { u: email })
    if (error) return "Usernames work after tonight's sign-in SQL; use your email for now."
    if (!data) return "Wrong email, username or password."
    email = data as string
  }
  const { error } = await supabase().auth.signInWithPassword({ email, password })
  if (!error) return null
  if (/confirm/i.test(error.message)) return "This login is not confirmed yet: ask the studio's owner."
  return "Wrong email, username or password."
}

/** Family member: Family ID + password on one studio. */
export async function signInFamily(studio: string, code: string, password: string): Promise<string | null> {
  const { error } = await supabase().auth.signInWithPassword({ email: familyEmail(code, studio), password })
  return error ? "Wrong Family ID or password. The studio's owner can give you a new password." : null
}

/** "Forgot password": a link by email to set a new one (never says whether the address is known). */
export async function sendPasswordReset(email: string): Promise<string | null> {
  const { error } = await supabase().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/account?reset=1` })
  if (error?.status === 429) return "Too many emails just now; try again in an hour."
  return null
}

export async function setMyPassword(password: string): Promise<string | null> {
  if (password.length < MIN_PASSWORD) return `At least ${MIN_PASSWORD} characters.`
  const { error } = await supabase().auth.updateUser({ password })
  return error ? error.message : null
}

/** The owner makes a family member's login: a sign-up on a separate, throw-away client (the owner stays signed in),
 * then the database confirms it and adds the person to the studio with their role. */
export async function addFamilyMember(studio: string, code: string, name: string, role: string, password: string): Promise<string | null> {
  if (!familyIdOk(code)) return "A Family ID is 2–20 letters or digits, starting with a letter."
  if (password.length < MIN_PASSWORD) return `The password needs at least ${MIN_PASSWORD} characters.`
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  const temp = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "mf-family-new" } })
  const made = await temp.auth.signUp({ email: familyEmail(code, studio), password, options: { data: { name } } })
  if (made.error && !/already registered/i.test(made.error.message)) return made.error.message
  const { error } = await supabase().rpc("add_family_member", { code, studio, member_role: role, display_name: name })
  if (error) return /function|schema cache/i.test(error.message) ? "This works after tonight's sign-in SQL." : error.message
  if (made.error) { // the login already existed: give it the password the owner just chose
    const r = await supabase().rpc("set_family_password", { code, studio, new_password: password })
    if (r.error) return r.error.message
  }
  return null
}

export interface FamilyMember { family_id: string; name: string; role: string | null; last_sign_in: string | null }
