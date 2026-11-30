"use client"
/* The Google Cloud client's public id, for Google sign-in in the browser (Drive uploads, connecting a YouTube
 * channel). From Vercel's NEXT_PUBLIC_GOOGLE_CLIENT_ID if set; otherwise from a laptop that has the client file
 * (its heartbeat shares the id, never the secret), so no Vercel setting or redeploy is needed; a studio with only
 * its own laptop gets it from google-client.json, which the portal's laptop writes into every studio's space. */
import { useLaptops } from "@/components/shell"
import { useJson } from "./app-context"
import { CLIENT_ID, setClientId } from "./drive-upload"

export function useGoogleClient(): { id: string; web: boolean } {
  const laptops = useLaptops()
  const [shared] = useJson<{ client_id?: string; kind?: string }>("google-client.json")
  const fromLaptop = laptops.find((l) => l.google_client_id && l.google_client_kind === "web")?.google_client_id ?? ""
  const fromPortal = shared?.kind === "web" ? shared.client_id ?? "" : ""
  const id = CLIENT_ID || fromLaptop || fromPortal
  setClientId(id)
  return { id, web: !!id }
}

const SCOPES = "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.force-ssl"
export const CONNECT_KEY = "mf-youtube-connect"

/** Off to Google's sign-in for one channel; Google comes back to /connect with a one-time code. */
export function startYouTubeConnect(clientId: string, channel: string, laptop: string) {
  const state = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("")
  try { sessionStorage.setItem(CONNECT_KEY, JSON.stringify({ state, channel, laptop })) } catch {}
  const q = new URLSearchParams({
    client_id: clientId, redirect_uri: `${window.location.origin}/connect`, response_type: "code", scope: SCOPES,
    access_type: "offline", prompt: "consent select_account", state, include_granted_scopes: "true",
  })
  window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${q}`
}
