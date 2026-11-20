"use client"
/* The whole video, played in the browser straight from the edit: every piece back to back from the clips' small
 * copies, with the transitions, the voices (recorded, or the app voice once the laptop has voiced the line), the
 * clip sound at its level, the music dipping under the voice, the text on screen and the subtitles. Nothing is built:
 * a change shows at once. (The laptop's draft remains the exact result: steadying, colour and the sound levelling.)
 *
 * Two video layers take turns, so the next piece is loaded and waiting before it starts; one clock (wall time) drives
 * everything, and pauses itself while a clip is still loading. */
import { Pause, Play, SkipBack, Wand2 } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useToast } from "@/components/toast"
import { useLink } from "@/lib/app-context"
import { framingAt, framingCss, lookCss, pieceAt, voiceUse, type Cue, type Layout } from "@/lib/edit-layout"
import { T, useT } from "@/lib/i18n"
import { newJob, type Job } from "@/lib/link"
import type { ClipInfo, Edit, Segment } from "@/lib/types"
import { voiceFileName } from "@/lib/voice-files"
import { useTrainedVoices } from "@/lib/voices"

export interface Voices {
  seconds: Record<number, number>; urls: Record<number, string>; missing: number; reload: () => void
  /** Sound like me: the trained voice used, and how many lines are not in it yet (those play in their usual voice). */
  mine?: { name: string; missing: number }
}

type MineIndex = Record<string, { trained?: string; files?: Record<string, { file: string; seconds: number }> }>

/** For each piece: its voice's address and length when known (recordings: from the file; app voice: once voiced;
 * with Sound like me on, the trained voice's copy once the laptop has made it: episodes/<id>/voice/mine.json). */
export function useVoices(id: string, edit: Edit | null | undefined, segs: Segment[]): Voices {
  const link = useLink()
  const trained = useTrainedVoices()
  const mineOn = edit?.voice?.mine
  const who = mineOn ? trained.find((v) => v.id === edit?.voice?.who) ?? trained[0] : undefined
  const [found, setFound] = useState<{ key: string; seconds: Record<number, number>; urls: Record<number, string>; missing: number; mineMissing: number }>({ key: "", seconds: {}, urls: {}, missing: 0, mineMissing: 0 })
  const [round, setRound] = useState(0)
  const key = JSON.stringify([segs.map((s) => [s.rec, s.line, s.voice_src]), edit?.voice, round, who?.id, who?.model.trained])
  useEffect(() => {
    let gone = false
    ;(async () => {
      const index = (await link.readJson<Record<string, number>>(`episodes/${id}/voice/index.json`)) ?? {}
      const mineAll = who ? (await link.readJson<MineIndex>(`episodes/${id}/voice/mine.json`)) ?? {} : {}
      const mineFiles = who && mineAll[who.id]?.trained === who.model.trained ? mineAll[who.id]?.files ?? {} : {}
      const seconds: Record<number, number> = {}
      const urls: Record<number, string> = {}
      let missing = 0, mineMissing = 0
      /** The trained voice's copy of this line or recording, when Sound like me is on and the laptop has made it. */
      const mine = async (k: string, i: number): Promise<boolean> => {
        const m = mineFiles[k]
        if (!m) { mineMissing++; return false }
        const url = await link.fileUrl(m.file).catch(() => "")
        if (!url) { mineMissing++; return false }
        urls[i] = url
        seconds[i] = m.seconds
        return true
      }
      await Promise.all(segs.map(async (s, i) => {
        const use = voiceUse(s)
        if (use === "recorded" && s.rec && who && mineOn === "all" && await mine(s.rec, i)) return
        if (use === "app" && who) {
          const file = await voiceFileName(s.line ?? "", edit?.voice)
          if (await mine(file, i)) return
        }
        if (use === "recorded" && s.rec) {
          const url = await link.fileUrl(`episodes/${id}/${s.rec}`).catch(() => "")
          if (!url) return
          urls[i] = url
          const secs = await new Promise<number>((ok) => {
            const a = new Audio()
            a.preload = "metadata"
            a.onloadedmetadata = () => ok(Number.isFinite(a.duration) ? a.duration : 0)
            a.onerror = () => ok(0)
            a.src = url
          })
          if (secs > 0) seconds[i] = secs
        } else if (use === "app") {
          const file = await voiceFileName(s.line ?? "", edit?.voice)
          if (index[file]) {
            seconds[i] = index[file]
            urls[i] = await link.fileUrl(`episodes/${id}/voice/${file}`).catch(() => "")
          } else missing++
        }
      }))
      if (!gone) setFound({ key, seconds, urls, missing, mineMissing })
    })()
    return () => { gone = true }
  }, [key, id, link]) // eslint-disable-line react-hooks/exhaustive-deps
  const reload = useCallback(() => setRound((r) => r + 1), [])
  return { seconds: found.seconds, urls: found.urls, missing: found.missing, reload,
    ...(who ? { mine: { name: who.name, missing: found.mineMissing } } : {}) }
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

export function WholePlayer({ id, edit, kind, lay, clipBySrc, voices, time, onTime, logo }: {
  id: string; edit: Edit; kind: "long" | "short"; lay: Layout; clipBySrc: Record<string, ClipInfo>; voices: Voices
  time: number; onTime: (t: number, piece: number) => void; logo?: { url: string; corner: "tl" | "tr" | "bl" | "br" }
}) {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const vids = [useRef<HTMLVideoElement>(null), useRef<HTMLVideoElement>(null)]
  const voiceEl = useRef<HTMLAudioElement>(null)
  const musicEl = useRef<HTMLAudioElement>(null)
  const [urls, setUrls] = useState<Record<string, string>>({}) // link name → address
  const [musicUrls, setMusicUrls] = useState<Record<string, string>>({})
  const [playing, setPlaying] = useState(false)
  const [shownT, setShownT] = useState(time)
  const [slots, setSlots] = useState<[number, number]>([-1, -1]) // which piece each layer holds
  const [voicing, setVoicing] = useState(false)
  const clock = useRef({ t: time, last: 0, playing: false })

  // the small copies (and photos) of every clip in the video
  const names = useMemo(() => [...new Set(lay.pieces.map((p) => clipBySrc[p.seg.src]?.proxy).filter(Boolean) as string[])], [lay, clipBySrc])
  useEffect(() => {
    let gone = false
    Promise.all(names.map(async (n) => [n, await link.fileUrl(n).catch(() => "")] as const)).then((pairs) => {
      if (!gone) setUrls(Object.fromEntries(pairs))
    })
    return () => { gone = true }
  }, [names, link])
  const trackKey = [...new Set(lay.music.map((m) => m.track))].join("|")
  useEffect(() => {
    let gone = false
    const tracks = trackKey ? trackKey.split("|") : []
    Promise.all(tracks.map(async (tr) => [tr, await link.fileUrl(`music/${tr}`).catch(() => "")] as const)).then((pairs) => {
      if (!gone) setMusicUrls(Object.fromEntries(pairs))
    })
    return () => { gone = true }
  }, [trackKey, link])

  const srcOf = useCallback((i: number) => (i >= 0 && lay.pieces[i] ? urls[clipBySrc[lay.pieces[i].seg.src]?.proxy ?? ""] ?? "" : ""), [lay, urls, clipBySrc])

  /** Put everything where it belongs at time T (and play or hold each layer). Returns whether a clip is still loading. */
  const place = useCallback((T: number, run: boolean): boolean => {
    const cur = pieceAt(lay, T)
    let loading = false
    const want: [number, number] = [-1, -1]
    if (cur >= 0) {
      want[cur % 2] = cur
      const other = cur + 1 < lay.pieces.length ? cur + 1 : cur - 1
      if (other >= 0) want[other % 2] = other
    }
    setSlots((s) => (s[0] === want[0] && s[1] === want[1] ? s : want))
    want.forEach((pi, slot) => {
      const el = vids[slot].current
      if (!el || pi < 0) return
      const p = lay.pieces[pi]
      const src = srcOf(pi)
      if (p.photo || !src) return
      if (el.getAttribute("src") !== src) { el.src = src; el.load() }
      const speed = clamp(p.seg.speed || 1, 0.25, 4)
      const local = T - p.start
      const active = pi === cur || (local >= 0 && local < p.len) // the earlier piece stays on during an overlap
      const target = clamp(p.seg.in + clamp(local, 0, p.shown) * speed, p.seg.in, Math.max(p.seg.in, p.seg.out - 0.04))
      el.playbackRate = speed
      // the clip's own sound at its level, faded in and out as chosen
      const end = Math.min(p.shown, p.len)
      const fi = p.seg.fade_in ?? 0, fo = p.seg.fade_out ?? 0
      const fade = Math.min(fi ? clamp(local / fi, 0, 1) : 1, fo ? clamp((end - local) / fo, 0, 1) : 1)
      el.volume = clamp((p.seg.clip_volume ?? (p.voice !== "none" ? 0.5 : 1)) * (edit.mix?.original ?? 1) * fade, 0, 1)
      const holding = local >= p.shown || local < 0
      if (run && active && !holding) {
        if (Math.abs(el.currentTime - target) > 0.3) el.currentTime = target
        if (el.paused) el.play().catch(() => {})
        if (el.readyState < 3) loading = true
      } else {
        if (!el.paused) el.pause()
        if (Math.abs(el.currentTime - target) > 0.04) el.currentTime = target
        el.muted = !active
      }
      if (active) el.muted = false
    })
    // the voice of the piece on screen
    const v = voiceEl.current
    const p = cur >= 0 ? lay.pieces[cur] : null
    const vurl = p ? voices.urls[p.i] : ""
    const vt = p ? T - p.start - p.voiceAt : -1
    if (v) {
      if (p && vurl && vt >= 0 && vt < p.vlen) {
        if (v.getAttribute("src") !== vurl) { v.src = vurl; v.load() }
        v.volume = clamp(p.voice === "recorded" ? (edit.mix?.recorded ?? 1) : (edit.mix?.voice ?? 1), 0, 1)
        if (run) {
          if (Math.abs(v.currentTime - vt) > 0.3) v.currentTime = vt
          if (v.paused) v.play().catch(() => {})
        }
      } else if (!v.paused) v.pause()
    }
    // the music, lower under any voice
    const m = musicEl.current
    const part = lay.music.find((x) => T >= x.a && T < x.b)
    const murl = part ? musicUrls[part.track] : ""
    if (m && !murl && !m.paused) m.pause()
    if (m && part && murl) {
      if (m.getAttribute("src") !== murl) { m.src = murl; m.load() }
      const base = clamp((edit.music?.volume ?? 0.14) * (edit.mix?.music ?? 1) * 2.5, 0, 1)
      const under = !!p && vt >= -0.3 && vt < p.vlen + 0.4
      // each stretch of music fades in and out (longer at the very start and end of the video)
      const fin = part.a < 0.1 ? 1.5 : 1, fout = part.b > lay.total - 0.1 ? 2.5 : 1
      const edge = Math.min(clamp((T - part.a) / fin, 0, 1), clamp((part.b - T) / fout, 0, 1))
      m.volume = (under ? base * 0.35 : base) * edge
      const mt = (T - part.a) % (m.duration || 1e9)
      if (run) {
        if (Math.abs(m.currentTime - mt) > 0.5) m.currentTime = mt
        if (m.paused) m.play().catch(() => {})
      } else if (!m.paused) m.pause()
    }
    return loading
  }, [lay, srcOf, voices.urls, edit.mix, edit.music, musicUrls]) // eslint-disable-line react-hooks/exhaustive-deps

  // the clock
  const report = useRef({ onTime, lastReport: 0 })
  useEffect(() => { report.current.onTime = onTime })
  useEffect(() => {
    let raf = 0
    const tick = (now: number) => {
      const c = clock.current
      if (c.playing) {
        const dt = c.last ? (now - c.last) / 1000 : 0
        c.last = now
        const loading = place(c.t, true)
        if (!loading) c.t += dt
        if (c.t >= lay.total) { c.t = lay.total; c.playing = false; setPlaying(false); place(c.t, false) }
        setShownT(c.t) // the picture, texts and transitions every frame; the rest of the editor 5 times a second
        if (now - report.current.lastReport > 200) {
          report.current.lastReport = now
          report.current.onTime(c.t, pieceAt(lay, c.t))
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [place, lay])

  // a seek from outside (the timeline) while not playing
  useEffect(() => {
    const c = clock.current
    if (c.playing || Math.abs(c.t - time) < 0.05) return
    c.t = clamp(time, 0, lay.total)
    const id = setTimeout(() => { setShownT(c.t); place(c.t, false) }, 0)
    return () => clearTimeout(id)
  }, [time, lay, place])
  useEffect(() => { const id = setTimeout(() => place(clock.current.t, false), 0); return () => clearTimeout(id) }, [urls, place])

  const toggle = useCallback(() => {
    const c = clock.current
    if (c.playing) {
      c.playing = false
      setPlaying(false)
      place(c.t, false)
      onTime(c.t, pieceAt(lay, c.t))
      return
    }
    if (c.t >= lay.total - 0.05) c.t = 0
    c.last = 0
    c.playing = true
    setPlaying(true)
  }, [lay, place, onTime])
  const keys = useRef(toggle)
  useEffect(() => { keys.current = toggle })
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable]") || e.key !== " ") return
      e.preventDefault()
      keys.current()
    }
    window.addEventListener("keydown", key)
    const voice = voiceEl.current
    const music = musicEl.current
    return () => {
      window.removeEventListener("keydown", key)
      voice?.pause()
      music?.pause()
    }
  }, [])

  const voiceAll = async () => {
    setVoicing(true)
    const jobId = await newJob(link, id, "voice_all")
    for (let n = 0; n < 400; n++) { // the trained voice takes a few minutes for a whole video
      await new Promise((r) => setTimeout(r, 2500))
      const j = await link.readJson<Job>(`episodes/${id}/jobs/${jobId}.json`)
      if (j?.state === "done") { setVoicing(false); voices.reload(); toast(j.message ?? t("Done")); return }
      if (j?.state === "failed") break
    }
    setVoicing(false)
    toast(t("The laptop did not finish: is it on?"), "problem")
  }

  const T0 = shownT
  const cur = pieceAt(lay, T0)
  const texts = lay.texts.filter((x) => T0 >= x.a && T0 < x.b)
  const subs = lay.cues.filter((x) => T0 >= x.a && T0 < x.b)
  const box = kind === "short" ? "mx-auto aspect-[9/16] h-[min(60vh,560px)] max-w-full" : "aspect-video w-full"
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`

  const layerStyle = (pi: number): React.CSSProperties => {
    if (pi < 0) return { opacity: 0 }
    const p = lay.pieces[pi]
    const local = T0 - p.start
    if (local < 0 || local >= p.len) return { opacity: 0 }
    const how = p.seg.transition ?? "cut"
    if (pi > 0 && p.overlap > 0.05 && local < p.overlap) {
      const k = local / p.overlap
      if (how === "slide") return { opacity: 1, transform: `translateX(${(1 - k) * 100}%)`, zIndex: 2 }
      if (how === "black") return { opacity: k < 0.5 ? 0 : (k - 0.5) * 2, zIndex: 2 }
      return { opacity: k, zIndex: 2 }
    }
    const next = lay.pieces[pi + 1]
    if (next && (next.seg.transition ?? "cut") === "black" && T0 >= next.start) {
      const k = (T0 - next.start) / Math.max(0.05, next.overlap)
      return { opacity: k < 0.5 ? 1 - k * 2 : 0, zIndex: 1 }
    }
    return { opacity: 1, zIndex: pi === cur ? 1 : 0 }
  }
  const fit = (pi: number) => {
    const p = pi >= 0 ? lay.pieces[pi] : null
    const c = p ? clipBySrc[p.seg.src] : undefined
    const sameWay = (c?.orientation === "portrait") === (kind === "short")
    return p?.seg.frame === "fill" || sameWay ? "object-cover" : "object-contain"
  }

  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-ink p-2 text-white">
      <div className={`relative overflow-hidden rounded-xl bg-black [container-type:inline-size] ${box}`}>
        {[0, 1].map((slot) => {
          const pi = slots[slot]
          const p = pi >= 0 ? lay.pieces[pi] : null
          const base = layerStyle(pi)
          // the piece's colour and framing (a crop, or a slow zoom and pan across the moving part of the piece)
          const k = p ? clamp((T0 - p.start) / Math.max(0.1, p.shown), 0, 1) : 0
          const frame = p ? framingAt(p.seg.zoom, k) : null
          const own = frame ? framingCss(frame) : p?.photo ? `translate(${-3 * k}%, ${-3 * k}%) scale(${1 + 0.06 * k})` : ""
          const style: React.CSSProperties = { ...base, transformOrigin: "0 0", transform: `${base.transform ?? ""} ${own}`.trim() || undefined,
            filter: p ? lookCss(p.seg.look) || undefined : undefined }
          if (p?.photo) {
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={slot} src={srcOf(pi) || undefined} alt="" className={`absolute inset-0 size-full ${fit(pi)}`} style={style} />
            )
          }
          return <video key={slot} ref={vids[slot]} playsInline preload="auto" className={`absolute inset-0 size-full ${fit(pi)}`} style={style} />
        })}
        {logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo.url} alt="" className="pointer-events-none absolute z-10 opacity-85" style={{
            width: kind === "long" ? "6.5%" : "11%",
            ...(logo.corner[1] === "l" ? { left: kind === "long" ? "2.5%" : "4%" } : { right: kind === "long" ? "2.5%" : "4%" }),
            ...(logo.corner[0] === "t" ? { top: kind === "long" ? "4%" : "7.5%" } : { bottom: kind === "long" ? "6%" : "20%" }),
          }} />
        )}
        {texts.map((x) => <TextOverlay key={`${x.piece}-${x.n}`} cue={x} kind={kind} t={T0} />)}
        {subs.slice(-1).map((x) => (
          <span key={`${x.a}`} className="absolute inset-x-[4%] z-10 text-center font-bold [text-shadow:0_0_4px_#000,0_0_8px_#000]" lang="ta"
            style={{ bottom: kind === "long" ? "5.2%" : "21.9%", fontSize: kind === "long" ? "3cqw" : "5.9cqw" }}>
            <span className="rounded bg-[#18402a]/40 px-[0.4em] [box-decoration-break:clone]">{x.text}</span>
          </span>
        ))}
        {!lay.pieces.length && <span className="absolute inset-0 grid place-items-center text-sm text-white/70"><T>{"No pieces yet. Add one below."}</T></span>}
      </div>
      <audio ref={voiceEl} preload="auto" />
      <audio ref={musicEl} preload="auto" loop />
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => { clock.current.t = 0; setShownT(0); place(0, clock.current.playing); onTime(0, 0) }}
          aria-label={t("Back to the start")} className="grid size-11 place-items-center rounded-xl bg-white/10"><SkipBack className="size-5" aria-hidden /></button>
        <button type="button" onClick={toggle} aria-label={t(playing ? "Pause" : "Play the whole video")}
          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand font-bold">
          {playing ? <Pause className="size-5" aria-hidden /> : <Play className="size-5" aria-hidden />} {t(playing ? "Pause" : "Play the whole video")}
        </button>
        <span className="w-24 shrink-0 text-right text-sm tabular-nums">{mmss(T0)} / {mmss(lay.total)}</span>
      </div>
      {(voices.missing > 0 || (voices.mine?.missing ?? 0) > 0) && (
        <button type="button" disabled={voicing} onClick={voiceAll}
          className="flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/30 text-sm font-semibold disabled:opacity-60">
          <Wand2 className="size-4" aria-hidden /> {voicing ? t(voices.mine ? "The laptop is making the lines in {name}'s voice (a few minutes)…" : "The laptop is voicing the lines…", { name: voices.mine?.name ?? "" })
            : voices.missing > 0 ? t("{n} line(s) not voiced yet: voice them on the laptop", { n: voices.missing })
            : t("{n} line(s) not in {name}'s voice yet: make them on the laptop", { n: voices.mine!.missing, name: voices.mine!.name })}
        </button>
      )}
      {voices.mine && <p className="text-center text-xs text-white/80">{t("Sound like me: {name}'s voice", { name: voices.mine.name })}{voices.mine.missing ? ` · ${t("lines not made yet play in the app voice")}` : ""}</p>}
      <p className="text-center text-xs text-white/70"><T>{"A quick preview from the small copies. The draft is the exact result (steadying, colour, sound levels)."}</T></p>
    </section>
  )
}

/** One text on screen, as the builder draws it (sizes and places from tools/make_video.py add_captions, as shares of
 * the frame), with its fade or pop. */
function TextOverlay({ cue, kind, t }: { cue: Cue; kind: "long" | "short"; t: number }) {
  const it = cue.item
  if (!it) return null
  const long = kind === "long"
  const W = long ? 1920 : 1080, H = long ? 1080 : 1920
  const scale = { s: 0.8, m: 1, l: 1.3 }[it.size]
  const px = it.style === "lower" ? (long ? 46 : 52) : { label: 54, title: 92, plain: 52 }[it.style] + (long ? 0 : 10)
  const fontSize = `${((px * scale) / W) * 100}cqw`
  const fadeIn = it.style === "title" ? 0.25 : it.style === "plain" ? 0.15 : 0.2
  const fadeOut = it.style === "title" || it.style === "lower" ? 0.3 : fadeIn
  const opacity = Math.max(0, Math.min(1, (t - cue.a) / fadeIn, (cue.b - t) / fadeOut))
  const pop = it.style === "title" ? 0.85 + 0.15 * Math.min(1, (t - cue.a) / 0.26) : 1
  const color = it.color === "yellow" ? "#FFD700" : "#FFFFFF"
  const box: React.CSSProperties = { opacity, fontSize, color, zIndex: 11 }
  let place: React.CSSProperties
  if (it.style === "lower") place = { left: `${((long ? 70 : 50) / W) * 100}%`, bottom: `${((long ? 120 : 560) / H) * 100}%` }
  else if (it.pos === "middle") place = { left: "3%", right: "3%", top: "50%", transform: `translateY(-50%) scale(${pop})`, textAlign: "center" }
  else if (it.pos === "bottom") place = { left: "3%", right: "3%", bottom: `${((long ? 170 : 560) / H) * 100}%`, transform: `scale(${pop})`, textAlign: "center" }
  else place = { left: "3%", right: "3%", top: `${((long ? 70 : 260) / H) * 100}%`, transform: `scale(${pop})`, textAlign: "center" }
  const inner = it.style === "label" ? "rounded-[0.15em] bg-[#18402a]/60 px-[0.3em] py-[0.05em]"
    : it.style === "lower" ? "rounded-[0.15em] bg-[#383020]/70 px-[0.35em] py-[0.08em]"
      : it.style === "title" ? "[text-shadow:0_0_0.06em_#000,0_0_0.06em_#000,0.04em_0.04em_0.08em_#000]"
        : "[text-shadow:0_0_0.04em_#000,0_0_0.06em_#000]"
  return (
    <span className="pointer-events-none absolute leading-tight font-extrabold" style={{ ...box, ...place }} lang="ta">
      <span className={`${inner} [box-decoration-break:clone]`}>{it.text}</span>
    </span>
  )
}
