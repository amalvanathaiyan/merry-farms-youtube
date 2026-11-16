"use client"
import { useState } from "react"
import { ColoursCard } from "@/components/colours"
import { Button, Card, fmtTokens, StateChip, timeAgo } from "@/components/ui"
import { useApp, useJson, useLink, useWatch } from "@/lib/app-context"
import { ageSeconds } from "@/lib/link"
import { supabase } from "@/lib/link-supabase"
import type { ClaudeMonth, Laptop, Settings } from "@/lib/types"

export default function SettingsPage() {
  const link = useLink()
  const { user } = useApp()
  const [settings, reload] = useJson<Settings>("settings.json")
  const [usage] = useJson<Record<string, ClaudeMonth>>("claude-usage.json")
  const [laptops, setLaptops] = useState<Laptop[]>([])
  useWatch("laptops/", async () => {
    const names = await link.list("laptops/")
    setLaptops((await Promise.all(names.map((n) => link.readJson<Laptop>(n)))).filter(Boolean) as Laptop[])
  })
  const claude = settings?.claude ?? {}
  const setClaude = async (patch: Partial<NonNullable<Settings["claude"]>>) => {
    await link.writeJson("settings.json", { ...settings, claude: { ...claude, ...patch } })
    reload()
  }
  const months = Object.entries(usage ?? {}).sort(([a], [b]) => b.localeCompare(a))

  return (
    <>
      <ColoursCard />

      <Card title={<span id="claude">Claude</span>}>
        <div className="space-y-3">
          <Toggle label="Use Claude at all" note="Off hides every Claude button; everything else still works."
            on={!claude.ai_off} set={(v) => setClaude({ ai_off: !v })} />
          {!claude.ai_off && (
            <>
              <Toggle label="Automatic" note="On: a laptop asks Claude by itself (Claude Code on that laptop). Off: you are asked to do it by hand in claude.ai, or to turn this on."
                on={!!claude.automatic} set={(v) => setClaude({ automatic: v })} />
              <label className="block">
                <span className="font-semibold">Model for automatic</span>
                <select value={claude.model ?? "sonnet"} onChange={(e) => setClaude({ model: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-line px-3 py-2">
                  <option value="sonnet">Sonnet (default, uses less of the plan)</option>
                  <option value="opus">Opus (best Tamil, uses more)</option>
                  <option value="haiku">Haiku (lightest)</option>
                </select>
              </label>
            </>
          )}
        </div>
        <h3 className="mt-5 font-bold">Use by month</h3>
        {months.length ? (
          <table className="mt-2 w-full text-sm">
            <thead><tr className="text-left text-muted"><th>Month</th><th>Requests</th><th>Automatic / manual</th><th>Tokens</th></tr></thead>
            <tbody>
              {months.map(([m, u]) => (
                <tr key={m} className="border-t border-line">
                  <td className="py-1">{m}</td><td>{u.requests}</td><td>{u.automatic} / {u.manual}</td>
                  <td>{fmtTokens(u.tokens_in + u.tokens_out)}{u.resting_until && ageSeconds(u.resting_until) < 0 ? " · resting" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-muted">Not used yet.</p>}
        <p className="mt-2 text-xs text-muted">If automatic requests often have to wait (&quot;Claude is resting&quot;), a Claude subscription may be worth it.</p>
      </Card>

      <Card title={<span id="laptops">Laptops</span>}>
        {laptops.length ? (
          <ul className="space-y-2">
            {laptops.map((l) => {
              const on = l.state !== "off" && ageSeconds(l.last_seen) < 90
              return (
                <li key={l.name} className="flex flex-wrap items-center gap-2">
                  <StateChip state={on ? l.state : "off"} />
                  <b>{l.name}</b>
                  <span className="text-sm text-muted">seen {timeAgo(l.last_seen)} · worker {l.version}{l.claude ? " · has Claude Code" : " · manual Claude only"}</span>
                </li>
              )
            })}
          </ul>
        ) : <p className="text-muted">No laptop has connected yet. On a laptop: tools\setup-laptop.ps1</p>}
      </Card>

      <Card title="This app">
        <p className="text-sm text-muted">Signed in as {user}. Link: {link.kind === "local" ? "this laptop's link folder" : "Supabase"}.</p>
        {link.kind === "supabase" && <div className="mt-3"><Button kind="ghost" onClick={() => supabase().auth.signOut()}>Sign out</Button></div>}
      </Card>
    </>
  )
}

function Toggle({ label, note, on, set }: { label: string; note: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-1 h-5 w-5" />
      <span><span className="font-semibold">{label}</span><br /><span className="text-sm text-muted">{note}</span></span>
    </label>
  )
}
