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

/** A throw-away client: makes a login for someone else while the one asking stays signed in. */
function tempClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "mf-login-new" } })
}

/** The portal makes a studio owner's login (adding a tenant by hand): email + a first password to hand over.
 * "existed" = the address already had a login; its own password stays (they can use "Forgot password"). */
export async function makeLogin(email: string, password: string, name = ""): Promise<{ error: string | null; existed: boolean }> {
  if (password.length < MIN_PASSWORD) return { error: `The password needs at least ${MIN_PASSWORD} characters.`, existed: false }
  const { error } = await tempClient().auth.signUp({ email: email.trim().toLowerCase(), password, options: { data: { name } } })
  if (!error) return { error: null, existed: false }
  if (/already registered|already exists/i.test(error.message)) return { error: null, existed: true }
  return { error: error.message, existed: false }
}

/** Sign up on the sign-in screen: a login (or the person's existing one, with its password), then their own studio
 * (web/supabase/2026-11-19-sign-up.sql). Returns the studio's id, or an error message. */
export async function signUpWithStudio(email: string, password: string, name: string, studio: string): Promise<{ error: string | null; tenant?: string; confirm?: boolean }> {
  const sb = supabase()
  const address = email.trim().toLowerCase()
  if (isFamilyEmail(address)) return { error: "Use your own email address." }
  if (password.length < MIN_PASSWORD) return { error: `The password needs at least ${MIN_PASSWORD} characters.` }
  if (!(await sb.auth.getSession()).data.session) {
    const made = await sb.auth.signUp({ email: address, password, options: { data: { name, studio_name: studio }, emailRedirectTo: `${window.location.origin}/signup` } })
    if (made.error) {
      if (!/already registered|already exists/i.test(made.error.message)) {
        return { error: /signups not allowed|disabled/i.test(made.error.message) ? "Sign-up is closed just now. Ask the portal to add you." : made.error.message }
      }
      const back = await sb.auth.signInWithPassword({ email: address, password })
      if (back.error) return { error: "This email already has a login. Sign in with its password (or use Forgot password), then come back to make your studio." }
    } else if (!made.data.session) {
      return { error: null, confirm: true } // the project asks for the email to be confirmed first
    }
  }
  return createMyStudio(studio)
}

/** A signed-in person without a studio makes one (one per login). */
export async function createMyStudio(studio: string): Promise<{ error: string | null; tenant?: string }> {
  const { data, error } = await supabase().rpc("create_my_studio", { studio_name: studio.trim() })
  if (error) return { error: /function|schema cache/i.test(error.message) ? "Sign-up needs the new SQL (2026-11-19-sign-up.sql) run in Supabase first." : error.message }
  try { localStorage.setItem("mf-tenant", data as string) } catch {}
  return { error: null, tenant: data as string }
}
