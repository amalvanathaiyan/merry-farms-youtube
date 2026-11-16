"use client"
/* Visible feedback after every action ("Saved", "The laptop is building it"): a message that slides up above the
 * menu for a few seconds. */
import { CheckCircle2, Info, TriangleAlert } from "lucide-react"
import { createContext, useCallback, useContext, useState } from "react"

type Tone = "done" | "info" | "problem"
interface Toast { id: number; text: string; tone: Tone }

const Ctx = createContext<(text: string, tone?: Tone) => void>(() => {})

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const show = useCallback((text: string, tone: Tone = "done") => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t.slice(-2), { id, text, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500)
  }, [])
  return (
    <Ctx.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[150px] z-30 flex flex-col items-center gap-2 px-4 lg:bottom-6">
        {toasts.map((t) => {
          const Icon = t.tone === "done" ? CheckCircle2 : t.tone === "problem" ? TriangleAlert : Info
          return (
            <div key={t.id} className={`flex max-w-md items-center gap-2 rounded-2xl px-4 py-3 font-semibold text-white shadow-lg motion-safe:animate-[toast-in_.2s_ease-out] ${t.tone === "problem" ? "bg-red-700" : t.tone === "info" ? "bg-ink" : "bg-leaf"}`}>
              <Icon className="size-5 shrink-0" aria-hidden /> {t.text}
            </div>
          )
        })}
      </div>
    </Ctx.Provider>
  )
}

export const useToast = () => useContext(Ctx)
