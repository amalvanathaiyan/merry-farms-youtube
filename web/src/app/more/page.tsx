"use client"
import Link from "next/link"
import { useState } from "react"
import { Button, fmtTokens, timeAgo } from "@/components/ui"
import { useApp, useJson, useLink, useWatch } from "@/lib/app-context"
import { ageSeconds } from "@/lib/link"
import { supabase } from "@/lib/link-supabase"
import type { ClaudeMonth, Laptop } from "@/lib/types"

const ITEMS = [
  { href: "/plan", title: "Shooting plan", note: "What Joy films each day" },
  { href: "/clips", title: "Clip check", note: "Every clip in Drive, with quality warnings" },
  { href: "/settings", title: "Settings", note: "Colours, Claude and laptops" },
]

export default function MorePage() {
  const link = useLink()
  const { user } = useApp()
  const [usage] = useJson<Record<string, ClaudeMonth>>("claude-usage.json")
  const [laptops, setLaptops] = useState<Laptop[]>([])
  useWatch("laptops/", async () => {
    const names = await link.list("laptops/")
    setLaptops((await Promise.all(names.map((n) => link.readJson<Laptop>(n)))).filter(Boolean) as Laptop[])
  })
  const month = usage?.[new Date().toISOString().slice(0, 7)]

  return (
    <>
      <ul className="overflow-hidden rounded-2xl bg-white shadow-sm">
        {ITEMS.map((i) => (
          <li key={i.href} className="border-b border-line last:border-0">
            <Link href={i.href} className="flex items-center justify-between px-4 py-4 hover:bg-cream">
              <span><span className="block font-bold">{i.title}</span><span className="text-sm text-muted">{i.note}</span></span>
              <span className="text-xl text-muted">›</span>
            </Link>
          </li>
        ))}
      </ul>

      <div id="laptops" className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold">Laptops</h2>
        {laptops.length ? (
          <ul className="mt-2 space-y-1 text-sm">
            {laptops.map((l) => {
              const on = l.state !== "off" && ageSeconds(l.last_seen) < 90
              return (
                <li key={l.name} className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${on ? "bg-green-500" : "bg-slate-400"}`} />
                  <b>{l.name}</b>
                  <span className="text-muted">{on ? (l.state === "busy" ? "working" : "on") : `off, seen ${timeAgo(l.last_seen)}`}</span>
                </li>
              )
            })}
          </ul>
        ) : <p className="mt-1 text-sm text-muted">No laptop yet.</p>}
        <p className="mt-2 text-xs text-muted">Videos are made on a laptop. When none is on, new videos wait and start by themselves later.</p>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold">Claude this month</h2>
        <p className="text-sm text-muted">
          {month ? `${month.requests} requests (${month.automatic} automatic, ${month.manual} manual) · ${fmtTokens(month.tokens_in + month.tokens_out)} tokens` : "Not used this month."}
        </p>
      </div>

      <div className="rounded-2xl bg-white p-4 text-sm shadow-sm">
        <p className="text-muted">Signed in as {user}.</p>
        {link.kind === "supabase" && <div className="mt-2"><Button kind="ghost" small onClick={() => supabase().auth.signOut()}>Sign out</Button></div>}
      </div>
    </>
  )
}
