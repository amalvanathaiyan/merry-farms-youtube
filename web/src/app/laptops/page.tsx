"use client"
/* Laptops: which computers make the videos, whether they are on, and what they are doing. */
import { SectionHeader } from "@/components/section-header"
import { T } from "@/lib/i18n"
import { laptopOn, useLaptops } from "@/components/shell"
import { timeAgo } from "@/components/ui"

export default function LaptopsPage() {
  const laptops = useLaptops()
  return (
    <>
      <SectionHeader section="laptops" back={{ href: "/more", label: "More" }} />
      {laptops.map((l) => {
        const on = laptopOn(l)
        return (
          <div key={l.name} className="flex items-start gap-3 rounded-2xl border-2 border-line bg-white p-4">
            <span className={`mt-1.5 size-3 shrink-0 rounded-full ${on ? "bg-green-500" : "bg-slate-400"}`} aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="text-lg font-bold">{l.name}</div>
              <div className="text-sm text-muted">
                {on ? (l.state === "busy" ? "On, making a video now" : "On, ready for work") : `Off · last seen ${timeAgo(l.last_seen)}`}
              </div>
              <div className="mt-1 text-sm text-muted">
                {l.claude ? "Can ask Claude by itself" : "Claude only by hand (copy mode)"}
                {l.clips_folder ? " · sees the Drive clips" : " · cannot see the Drive clips"}
                {l.version ? ` · worker ${l.version}` : ""}
              </div>
            </div>
          </div>
        )
      })}
      {!laptops.length && <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted"><T>{"No laptop has connected yet."}</T></p>}
      <div className="rounded-2xl border-2 border-line bg-white p-4 text-sm leading-relaxed">
        <h2 className="text-lg font-bold"><T>{"How a laptop is linked"}</T></h2>
        <p className="mt-1 text-muted"><T>{"Videos are made on a laptop, not in the app. When none is on, new work waits and starts by itself once one is."}</T></p>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5">
          <li><T>{"Your sign-in (Google, in this app) is for people. A laptop has its own sign-in: the studio's worker account and its password, typed once on the laptop when it is set up and kept locked on that laptop only."}</T></li>
          <li><T>{"Setting up: on the laptop, get the project and run tools\\setup-laptop.ps1. It installs the free tools, asks for the worker password once, and starts the worker at every Windows sign-in."}</T></li>
          <li><T>{"Clips: the laptop needs Google Drive for desktop, signed in to the farm's Google account, so it sees the Merry-Farms-Clips folder."}</T></li>
          <li><T>{"Claude (optional): Claude Code on the laptop, signed in once with your Claude subscription. See More → Claude."}</T></li>
          <li><T>{"Then the laptop shows here with a green dot. If it does not: check that it is on, signed in to Windows, and online."}</T></li>
        </ol>
      </div>
    </>
  )
}
