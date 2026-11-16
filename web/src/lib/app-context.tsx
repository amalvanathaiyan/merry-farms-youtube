"use client"
/* Which link the app uses, who is signed in, and a hook to read a shared file that refreshes itself. */
import type { Session } from "@supabase/supabase-js"
import { createContext, useCallback, useContext, useEffect, useState } from "react"
import type { Link } from "./link"
import { localLink } from "./link-local"
import { supabase, supabaseLink } from "./link-supabase"

interface AppState {
  link: Link | null
  user: string | null // email, or "this laptop" in local mode
  ready: boolean
  error: string | null
}

const Ctx = createContext<AppState>({ link: null, user: null, ready: false, error: null })

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>({ link: null, user: null, ready: false, error: null })

  useEffect(() => {
    let stop = () => {}
    ;(async () => {
      let mode = "supabase"
      try {
        mode = (await (await fetch("/api/mode")).json()).link
      } catch {}
      if (mode === "local") {
        setState({ link: localLink, user: "this laptop", ready: true, error: null })
        return
      }
      try {
        const sb = supabase()
        const apply = (s: Session | null) =>
          setState({ link: s ? supabaseLink : null, user: s?.user.email ?? null, ready: true, error: null })
        apply((await sb.auth.getSession()).data.session)
        stop = sb.auth.onAuthStateChange((_e, s) => apply(s)).data.subscription.unsubscribe
      } catch (e) {
        setState({ link: null, user: null, ready: true, error: (e as Error).message })
      }
    })()
    return () => stop()
  }, [])

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>
}

export const useApp = () => useContext(Ctx)

export function useLink(): Link {
  const { link } = useApp()
  if (!link) throw new Error("not signed in")
  return link
}

/** Read a shared JSON file and keep it fresh while anything under `watch` (default: the file) changes. */
export function useJson<T>(name: string | null, watch?: string): [T | null, () => Promise<void>, boolean] {
  const { link } = useApp()
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const load = useCallback(async () => {
    if (!link || !name) return
    setData(await link.readJson<T>(name))
    setLoading(false)
  }, [link, name])
  useEffect(() => {
    if (!link || !name) return
    const first = setTimeout(load, 0) // first read, then on every change
    const stop = link.watch(watch ?? name, load)
    return () => {
      clearTimeout(first)
      stop()
    }
  }, [link, name, watch, load])
  return [data, load, loading]
}

/** Run something whenever anything under `prefix` changes (and at the start, and when `deps` change). */
export function useWatch(prefix: string, fn: () => void, deps: unknown[] = []) {
  const { link } = useApp()
  useEffect(() => {
    if (!link) return
    const first = setTimeout(fn, 0)
    const stop = link.watch(prefix, fn)
    return () => {
      clearTimeout(first)
      stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, prefix, ...deps])
}
