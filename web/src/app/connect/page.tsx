"use client"
/* Where Google brings the channel's owner back after "Connect YouTube" (any phone or computer). The one-time code goes
 * to the laptop as a job; the laptop turns it into the lasting access, kept on the laptop only, and tests it. */
import { CheckCircle2, CircleAlert } from "lucide-react"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { useLink } from "@/lib/app-context"
import { CONNECT_KEY } from "@/lib/google-client"
import { T, useT } from "@/lib/i18n"
import { newJob, type Job } from "@/lib/link"

export default function ConnectPage() {
  const link = useLink()
  const { t } = useT()
  const [state, setState] = useState<{ kind: "working" | "done" | "failed"; text: string }>({ kind: "working", text: "" })
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const q = new URLSearchParams(window.location.search)
    const code = q.get("code") ?? "", back = q.get("state") ?? "", error = q.get("error")
    window.history.replaceState(null, "", "/connect") // the code is not left in the address bar or history
    let saved: { state?: string; channel?: string; laptop?: string } = {}
    try { saved = JSON.parse(sessionStorage.getItem(CONNECT_KEY) ?? "{}"); sessionStorage.removeItem(CONNECT_KEY) } catch {}
    const fail = (text: string) => { setTimeout(() => setState({ kind: "failed", text }), 0) }
    if (error) return fail(error === "access_denied" ? t("Google's sign-in was cancelled, so nothing changed.") : error)
    if (!code || !saved.state || saved.state !== back || !saved.channel || !saved.laptop) return fail(t("This sign-in did not start here, or took too long. Press Connect again."))
    ;(async () => {
      const id = await newJob(link, "_app", "youtube", { channel: saved.channel!, action: "exchange", code, redirect: `${window.location.origin}/connect`, laptop: saved.laptop! })
      setState({ kind: "working", text: t("{laptop} is finishing the connection…", { laptop: saved.laptop! }) })
      for (let n = 0; n < 90; n++) {
        await new Promise((r) => setTimeout(r, 2000))
        const j = await link.readJson<Job>(`episodes/_app/jobs/${id}.json`)
        if (j?.state === "done") return setState({ kind: "done", text: j.message ?? "" })
        if (j?.state === "failed") return setState({ kind: "failed", text: j.message ?? t("The laptop could not finish it.") })
      }
      setState({ kind: "failed", text: t("{laptop} did not answer: is it on? Press Connect again when it is.", { laptop: saved.laptop! }) })
    })()
  }, [link, t])

  return (
    <section className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-3xl border-2 border-line bg-white p-6 text-center">
      <h1 className="text-xl font-bold"><T>{"Connect YouTube"}</T></h1>
      {state.kind === "working" && <span className="size-10 animate-spin rounded-full border-4 border-brand-soft border-t-brand" aria-hidden />}
      {state.kind === "done" && <CheckCircle2 className="size-12 text-green-700" aria-hidden />}
      {state.kind === "failed" && <CircleAlert className="size-12 text-red-700" aria-hidden />}
      <p className="wrap-anywhere">{state.text || t("Starting…")}</p>
      {state.kind !== "working" && <Link href="/channels" className="rounded-xl bg-brand px-4 py-2.5 font-semibold text-white"><T>{"Back to Channels"}</T></Link>}
    </section>
  )
}
