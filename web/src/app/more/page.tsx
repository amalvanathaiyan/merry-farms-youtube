"use client"
/* More: everything that isn't a daily job, as big tiles (picture, word, one line of help), then installing the app and
 * signing out. (The Farm For You pattern.) */
import { LogOut } from "lucide-react"
import Link from "next/link"
import { InstallPanel } from "@/components/install-app"
import { SectionHeader } from "@/components/section-header"
import { useApp, useLink } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import { supabase } from "@/lib/link-supabase"
import { MORE_TILES, SECTIONS } from "@/lib/sections"
import { TENANT1 } from "@/lib/tenant"

export default function MorePage() {
  const { t } = useT()
  const { portalAdmin, tenant } = useApp()
  const link = useLink()
  const { user } = useApp()
  return (
    <>
      <SectionHeader section="more" />
      <ul className="grid grid-cols-2 gap-3">
        {(portalAdmin ? (["setup", "tenants", "library", "usage", ...MORE_TILES] as const) : MORE_TILES)
          .filter((key) => key !== "brand" || tenant === TENANT1) // a studio's art comes from Merry Frames (Channels)
          .map((key) => {
          const s = SECTIONS[key]
          const Icon = s.icon
          return (
            <li key={key}>
              <Link href={s.href} className="flex h-full min-h-28 flex-col gap-1.5 rounded-2xl bg-brand-soft p-3 transition-transform active:scale-[0.98]">
                <span className="grid size-11 place-items-center rounded-full bg-brand text-white"><Icon className="size-6" aria-hidden /></span>
                <span className="text-lg leading-tight font-bold wrap-anywhere">{t(s.title)}</span>
                <span className="text-sm leading-snug text-muted">{t(s.hint)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
      <InstallPanel />
      <p className="px-1 text-sm text-muted"><T vars={{ user: user ?? "" }}>{"Signed in as {user}."}</T></p>
      {link.kind === "supabase" && (
        <button type="button" onClick={() => supabase().auth.signOut()}
          className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl border-2 border-red-200 bg-white text-base font-bold text-red-700 hover:bg-red-50">
          <LogOut className="size-5" aria-hidden /> <T>Sign out</T>
        </button>
      )}
    </>
  )
}
