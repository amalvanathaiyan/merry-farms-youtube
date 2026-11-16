"use client"
/* Tamil and English (the Farm For You way: plain Tamil, a switch with each language written in its own script).
 * Text is written in English in the code; t("English") gives the Tamil from src/lib/ta.ts when Tamil is chosen, or the
 * English when no Tamil is written yet (so nothing is ever blank). {name} in a text is filled from `vars`.
 * The choice follows the person to every device (users/<email>.json, src/lib/prefs.ts) and is kept on the device. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { TA } from "./ta"

export type Lang = "en" | "ta"
const KEY = "mf-lang"

interface LangState {
  lang: Lang
  setLang: (l: Lang) => void
  t: (text: string, vars?: Record<string, string | number>) => string
}

const fill = (s: string, vars?: Record<string, string | number>) =>
  vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s

const Ctx = createContext<LangState>({ lang: "en", setLang: () => {}, t: (s, v) => fill(s, v) })

function stored(): Lang {
  try {
    return localStorage.getItem(KEY) === "ta" ? "ta" : "en"
  } catch {
    return "en"
  }
}

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en")
  useEffect(() => {
    const l = stored()
    if (l !== "en") queueMicrotask(() => setLangState(l))
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    try {
      localStorage.setItem(KEY, l)
    } catch {}
  }, [])
  const t = useCallback((text: string, vars?: Record<string, string | number>) => fill(lang === "ta" ? TA[text] ?? text : text, vars), [lang])
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useT = () => useContext(Ctx)

/** <T>English text</T>: the text in the chosen language. */
export function T({ children, vars }: { children: string; vars?: Record<string, string | number> }) {
  const { t } = useT()
  return <>{t(children, vars)}</>
}
