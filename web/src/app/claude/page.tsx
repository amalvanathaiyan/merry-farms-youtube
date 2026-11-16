"use client"
/* Claude: use it at all, automatic or by hand, which model, and how much it was used each month. */
import { SectionHeader } from "@/components/section-header"
import { T } from "@/lib/i18n"
import { useToast } from "@/components/toast"
import { fmtTokens } from "@/components/ui"
import { useJson, useLink } from "@/lib/app-context"
import { ageSeconds } from "@/lib/link"
import type { ClaudeMonth, Settings } from "@/lib/types"

export default function ClaudePage() {
  const link = useLink()
  const toast = useToast()
  const [settings, reload] = useJson<Settings>("settings.json")
  const [usage] = useJson<Record<string, ClaudeMonth>>("claude-usage.json")
  const claude = settings?.claude ?? {}
  const set = async (patch: Partial<NonNullable<Settings["claude"]>>, said: string) => {
    await link.writeJson("settings.json", { ...settings, claude: { ...claude, ...patch } })
    await reload()
    toast(said)
  }
  const months = Object.entries(usage ?? {}).sort(([a], [b]) => b.localeCompare(a))

  return (
    <>
      <SectionHeader section="claude" back={{ href: "/more", label: "More" }} />
      <div className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-4">
        <Toggle label="Use Claude" note="Off hides every Claude button; everything else still works." on={!claude.ai_off}
          set={(v) => set({ ai_off: !v }, v ? "Claude is on" : "Claude is off")} />
        {!claude.ai_off && (
          <>
            <Toggle label="Automatic" note="On: a laptop asks Claude by itself. Off: you copy the request into claude.ai (free) and paste the answer back."
              on={!!claude.automatic} set={(v) => set({ automatic: v }, v ? "Automatic is on" : "Automatic is off: you'll be asked each time")} />
            <label className="block">
              <span className="font-semibold"><T>{"Model for automatic"}</T></span>
              <select value={claude.model ?? "sonnet"} onChange={(e) => set({ model: e.target.value }, "Model saved")}
                className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5">
                <option value="sonnet">Sonnet (uses less of the plan)</option>
                <option value="opus">Opus (best Tamil, uses more)</option>
                <option value="haiku">Haiku (lightest)</option>
              </select>
            </label>
          </>
        )}
      </div>

      <div className="rounded-2xl border-2 border-line bg-white p-4">
        <h2 className="text-lg font-bold"><T>{"Use by month"}</T></h2>
        {months.length ? (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead><tr className="text-left text-muted"><th className="py-1"><T>{"Month"}</T></th><th><T>{"Requests"}</T></th><th><T>{"Automatic / by hand"}</T></th><th><T>{"Tokens"}</T></th></tr></thead>
              <tbody>
                {months.map(([m, u]) => (
                  <tr key={m} className="border-t border-line">
                    <td className="py-1.5">{m}</td><td>{u.requests}</td><td>{u.automatic} / {u.manual}</td>
                    <td>{fmtTokens(u.tokens_in + u.tokens_out)}{u.resting_until && ageSeconds(u.resting_until) < 0 ? " · resting" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="mt-1 text-muted"><T>{"Not used yet."}</T></p>}
        <p className="mt-3 text-sm text-muted"><T>{"Each video also shows its own use. If automatic requests often have to wait (\"Claude is resting\"), a Claude subscription may be worth it."}</T></p>
      </div>
    </>
  )
}

function Toggle({ label, note, on, set }: { label: string; note: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-1 size-6 shrink-0" />
      <span><span className="font-semibold">{label}</span><br /><span className="text-sm text-muted">{note}</span></span>
    </label>
  )
}
