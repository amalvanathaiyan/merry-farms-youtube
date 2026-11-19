"use client"
/* A text box with Tamil typing (lib/tamil-typing.ts): with "அ" on, a word typed in English letters turns into Tamil
 * when it is finished (space, comma, full stop). The switch is remembered on this device. Phones can also use their
 * own Tamil keyboard (Gboard: Tamil). */
import { useRef, useState } from "react"
import { useT } from "@/lib/i18n"
import { toTamil, typedTamil } from "@/lib/tamil-typing"

const KEY = "mf-tamil-typing"
const remembered = () => { try { return localStorage.getItem(KEY) !== "0" } catch { return true } }

export function TamilText({ value, onChange, rows, placeholder, className = "" }: {
  value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; className?: string
}) {
  const { t } = useT()
  const [on, setOn] = useState(remembered)
  const box = useRef<HTMLTextAreaElement & HTMLInputElement>(null)
  const change = (next: string, caret: number | null) => {
    const done = on && caret != null ? typedTamil(next, caret) : null
    onChange(done ? done.text : next)
    if (done) requestAnimationFrame(() => box.current?.setSelectionRange(done.caret, done.caret))
  }
  const field = "w-full rounded-xl border border-line bg-white px-3 py-2"
  const hasLatin = /[A-Za-z]/.test(value)
  return (
    <div className={className}>
      {rows ? (
        <textarea ref={box} value={value} rows={rows} lang="ta" placeholder={placeholder} className={field}
          onChange={(e) => change(e.target.value, e.target.selectionStart)} />
      ) : (
        <input ref={box} value={value} lang="ta" placeholder={placeholder} className={field}
          onChange={(e) => change(e.target.value, e.target.selectionStart)} />
      )}
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
        <button type="button" aria-pressed={on} onClick={() => { const v = !on; setOn(v); try { localStorage.setItem(KEY, v ? "1" : "0") } catch {} }}
          className={`rounded-lg border-2 px-2 py-0.5 font-semibold ${on ? "border-brand bg-brand text-white" : "border-line bg-white text-muted"}`}>
          அ {t(on ? "Tamil typing on" : "Tamil typing off")}
        </button>
        {on && <span className="text-muted">{t("Type in English letters: vaNakkam → வணக்கம், saappaadu → சாப்பாடு")}</span>}
        {on && hasLatin && <button type="button" onClick={() => onChange(toTamil(value))} className="font-semibold text-brand">{t("Turn all into Tamil")}</button>}
      </div>
    </div>
  )
}
