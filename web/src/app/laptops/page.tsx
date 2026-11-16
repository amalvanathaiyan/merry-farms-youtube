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
      <div className="rounded-2xl bg-white p-4 text-sm leading-relaxed text-muted">
        <p><T>{"Videos are made on a laptop. When none is on, new videos wait and start by themselves once one is."}</T></p>
        <p className="mt-2">Adding a laptop: on that laptop, get the project and run <b>tools\setup-laptop.ps1</b>. It installs the free tools,
          asks for the laptops&apos; password once, and starts the worker at every sign-in.</p>
      </div>
    </>
  )
}
