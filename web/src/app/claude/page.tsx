"use client"
/* Claude: use it at all, automatic or by hand, which model, and how much it was used each month. */
import { SectionHeader } from "@/components/section-header"
import { T, useT } from "@/lib/i18n"
import { laptopOn, useLaptops } from "@/components/shell"
import { useToast } from "@/components/toast"
import { fmtTokens } from "@/components/ui"
import { useJson, useLink, useStudio } from "@/lib/app-context"
import { ageSeconds } from "@/lib/link"
import type { ClaudeMonth, Settings } from "@/lib/types"

export default function ClaudePage() {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const [settings, reload] = useJson<Settings>("settings.json")
  const [usage] = useJson<Record<string, ClaudeMonth>>("claude-usage.json")
  const claude = settings?.claude ?? {}
  const set = async (patch: Partial<NonNullable<Settings["claude"]>>, said: string) => {
    await link.writeJson("settings.json", { ...settings, claude: { ...claude, ...patch } })
    await reload()
    toast(t(said))
  }
  const mode = claude.ai_off ? "off" : claude.automatic ? "automatic" : "manual"
  const laptops = useLaptops()
  const months = Object.entries(usage ?? {}).sort(([a], [b]) => b.localeCompare(a))
  const studio = useStudio()

  return (
    <>
      <SectionHeader section="claude" back={{ href: "/more", label: "More" }} />
      {studio && !studio.plan?.claude && (
        <p className="rounded-2xl bg-brand-soft p-3 text-sm"><T>{"Your plan uses Claude's copy mode: the laptop prepares the request, you paste it into claude.ai (a free account is enough) and paste the answer back. Claude by itself comes with the Pro plan."}</T></p>
      )}
      <div className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-4">
        <h2 className="text-lg font-bold"><T>{"How should Claude help?"}</T></h2>
        <p className="-mt-2 text-sm text-muted"><T>{"Claude looks at pictures of a new video's clips and writes the voice-over lines (Tamil with English), titles, descriptions and a short review."}</T></p>
        <Mode on={mode === "automatic"} pick={() => set({ ai_off: false, automatic: true }, "Claude: automatic")} title="Automatic (recommended)"
          note="A laptop with Claude Code asks Claude by itself and the lines are used at once. Uses your Claude subscription's allowance, no extra cost." />
        <Mode on={mode === "manual"} pick={() => set({ ai_off: false, automatic: false }, "Claude: copy and paste")} title="Copy and paste (free)"
          note="The app gives you one request and a picture sheet; you paste them into claude.ai (the free plan works) and paste the answer back." />
        <Mode on={mode === "off"} pick={() => set({ ai_off: true }, "Claude is off")} title="Off"
          note="No Claude anywhere in the app: you write every line yourself." />
        {mode === "automatic" && (
          <label className="block">
            <span className="font-semibold"><T>{"Model for automatic"}</T></span>
            <select value={claude.model ?? "sonnet"} onChange={(e) => set({ model: e.target.value }, "Model saved")}
              className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5">
              <option value="sonnet">Sonnet (uses less of the plan)</option>
              <option value="opus">Opus (best Tamil, uses more)</option>
              <option value="haiku">Haiku (lightest)</option>
            </select>
          </label>
        )}
      </div>

      <div className="rounded-2xl border-2 border-line bg-white p-4">
        <h2 className="text-lg font-bold"><T>{"How Claude is connected"}</T></h2>
        <ul className="mt-2 space-y-1.5 text-sm">
          {laptops.map((l) => (
            <li key={l.name} className="flex items-start gap-2">
              <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${l.claude ? "bg-green-500" : "bg-slate-400"}`} aria-hidden />
              <span><b>{l.name}</b>: {l.claude ? t("Claude Code is installed: it can ask Claude by itself.") : t("no Claude Code: only copy and paste.")}
                {" "}{laptopOn(l) ? t("On now.") : t("Off now: automatic requests wait until it is on.")}</span>
            </li>
          ))}
          {!laptops.length && <li className="text-muted"><T>{"No laptop has connected yet."}</T></li>}
        </ul>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted">
          <li><T>{"Claude is not signed in inside this app. Automatic works through Claude Code, a free program on the laptop."}</T></li>
          <li><T>{"On the laptop: install Claude Code (claude.com/claude-code), open a terminal, type claude and sign in with the Claude account that has the subscription. Once."}</T></li>
          <li><T>{"Restart the laptop (or its worker): this page then shows it can ask Claude by itself."}</T></li>
          <li><T>{"Copy and paste needs nothing on the laptop: any claude.ai account, the free one too."}</T></li>
        </ol>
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

function Mode({ on, pick, title, note }: { on: boolean; pick: () => void; title: string; note: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={pick}
      className={`rounded-xl border-2 p-3 text-left ${on ? "border-brand bg-brand-soft/40" : "border-line bg-white"}`}>
      <span className="flex items-center gap-2 font-semibold">
        <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-brand" : "border-line"}`}>
          {on && <span className="size-2.5 rounded-full bg-brand" />}
        </span><T>{title}</T>
      </span>
      <span className="mt-1 block text-sm text-muted"><T>{note}</T></span>
    </button>
  )
}
