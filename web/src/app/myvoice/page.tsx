"use client"
/* My voice: record about 10 minutes of yourself reading, the laptop trains a voice model on it (RVC through Applio,
 * free and MIT; tools/myvoice.py), and then any voice-over (the app voice lines, or a family member's recording)
 * can come out in your voice: "Sound like me" in a video's Edit tab. Only your own voice (Applio's terms), so the
 * page asks first. Training runs on the laptop at low priority, about 30 minutes a round for 10 minutes of voice.
 * Several voices per studio (lib/voices.ts): Add a voice, one page per voice, Delete this voice. */
import { AudioLines, Check, Mic, Play, Plus, RotateCcw, ShieldCheck, Square, Trash2 } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useRef, useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { TamilText } from "@/components/tamil-text"
import { useToast } from "@/components/toast"
import { useApp, useJson, useLink, useWatch } from "@/lib/app-context"
import { laptopOn, useLaptops } from "@/components/shell"
import { measure, recordType, takeHint } from "@/lib/audio"
import { T, useT } from "@/lib/i18n"
import { episodeJobs, newJob, now, type Job } from "@/lib/link"
import { VOICES, type MyVoiceStatus, type VoiceSample } from "@/lib/types"
import { addVoice, readVoices, saveVoices, useVoices, voicePrefix, type VoiceEntry } from "@/lib/voices"

const GOAL = 10 // minutes of voice for a good model
const LEAST = 3
const ROUND_MIN_PER_VOICE_MIN = 3 // measured: about 3 minutes of training per minute of voice, per round (tools/worker.py)

/** Sentences to read: everyday farm talk with all of Tamil's sounds (long and short vowels, ழ ள ல, ற ர, ண ந ன). */
const READ: string[] = [
  "வணக்கம்! இது எங்கள் மெர்ரி ஃபார்ம்ஸ். இன்று உங்களுக்கு எங்கள் பண்ணையைக் காட்டப் போகிறோம்.",
  "காலை ஆறு மணிக்கே எழுந்து கோழிகளுக்குத் தீவனம் போட்டோம்.",
  "குஞ்சுகள் இன்று மிகவும் சுறுசுறுப்பாக ஓடி விளையாடுகின்றன.",
  "மழை பெய்ததால் கொட்டகையை நன்றாகச் சுத்தம் செய்தோம்.",
  "தண்ணீர்ப் பாத்திரங்களை ஒவ்வொரு நாளும் மாற்றுவது மிக முக்கியம்.",
  "இந்த வாழை மரம் போன வருடம் நட்டது; இப்போது குலை தள்ளியிருக்கிறது.",
  "பழைய கிணற்றில் இன்னும் நல்ல தண்ணீர் இருக்கிறது.",
  "நாளை சந்தைக்குப் போய் புதிய விதைகள் வாங்க வேண்டும்.",
  "எங்கள் பாட்டி சொன்ன முறையில் இயற்கை உரம் தயாரிக்கிறோம்.",
  "வெயில் அதிகமாக இருப்பதால் மதியம் ஆடுகளை நிழலில் கட்டினோம்.",
  "இன்று பன்னிரண்டு முட்டைகள் கிடைத்தன. நேற்றை விட இரண்டு அதிகம்!",
  "இந்தக் கோழி மிகவும் அமைதியானது; குழந்தைகள் அதைத் தூக்கி விளையாடுவார்கள்.",
  "மாலை நேரத்தில் பறவைகளின் சத்தம் கேட்கவே இனிமையாக இருக்கிறது.",
  "தோட்டத்தில் தக்காளி, கத்தரிக்காய், வெண்டைக்காய் எல்லாம் நன்றாக வளர்கின்றன.",
  "உங்களுக்கு இந்த வீடியோ பிடித்திருந்தால், லைக் செய்து சப்ஸ்கிரைப் செய்யுங்கள்.",
  "அடுத்த வீடியோவில் புதிய குஞ்சுகள் பொரிப்பதைப் பார்க்கலாம்.",
  "பசுமாடு இன்று காலையில் ஐந்து லிட்டர் பால் கொடுத்தது.",
  "வயலில் வேலை செய்துவிட்டு, மரத்தடியில் உட்கார்ந்து டீ குடித்தோம்.",
  "இந்த மண் மிகவும் வளமானது; எதை விதைத்தாலும் நன்றாக முளைக்கும்.",
  "குளிர் காலத்தில் குஞ்சுகளுக்குச் சூடு கொடுக்க விளக்கு போடுகிறோம்.",
  "எங்கள் நாய் பண்ணையை இரவு முழுவதும் காவல் காக்கிறது.",
  "இது என்ன பறவை என்று உங்களுக்குத் தெரியுமா? கமெண்டில் சொல்லுங்கள்.",
  "ஒன்று, இரண்டு, மூன்று, நான்கு, ஐந்து, ஆறு, ஏழு, எட்டு, ஒன்பது, பத்து.",
  "திங்கள், செவ்வாய், புதன், வியாழன், வெள்ளி, சனி, ஞாயிறு.",
  "அழகான பழங்கள் இந்த மழைக்காலத்தில் நிறைய விளைந்திருக்கின்றன.",
  "கொஞ்சம் பொறுங்கள், அந்தக் கோழி எங்கே ஒளிந்திருக்கிறது என்று பார்ப்போம்.",
  "நாங்கள் எந்த ரசாயனமும் பயன்படுத்தாமல் இயற்கையாக வளர்க்கிறோம்.",
  "சின்னக் குழந்தைகளுக்கு விலங்குகளைப் பற்றிக் கற்றுக்கொடுக்க இந்தப் பண்ணை ஒரு நல்ல இடம்.",
  "இன்றைக்கு இவ்வளவுதான். மீண்டும் சந்திப்போம், நன்றி!",
  "ஏன் இந்தக் கோழிகள் எப்போதும் ஒரே இடத்தில் கூடுகின்றன? வாருங்கள், கண்டுபிடிப்போம்.",
]

export default function MyVoicePage() {
  return <Suspense><Voices /></Suspense>
}

/** The list of voices (Add a voice), or one voice (?v=<id>): its recordings, training, a try, rename and delete. */
function Voices() {
  const { t } = useT()
  const q = useSearchParams()
  const router = useRouter()
  const link = useLink()
  const { user, role } = useApp()
  const [voices, reloadVoices, loading] = useVoices()
  const canEdit = role !== "viewer"
  const open = q.get("v")
  const voice = voices.find((v) => v.id === open)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState("")
  const [agreed, setAgreed] = useState(false)

  const add = async () => {
    const id = await addVoice(link, name, user ?? "")
    await reloadVoices()
    setAdding(false); setName(""); setAgreed(false)
    router.push(`/myvoice?v=${id}`)
  }

  if (open && voice) return <OneVoice voice={voice} canEdit={canEdit} onChange={reloadVoices} />
  if (open && !loading && !voice) return (
    <>
      <SectionHeader section="myvoice" />
      <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted"><T>{"This voice was deleted."}</T></p>
      <Link href="/myvoice" className="font-semibold text-brand"><T>{"All voices"}</T></Link>
    </>
  )
  return (
    <>
      <SectionHeader section="myvoice" />
      <p className="text-sm"><T>{"Each person records about 10 minutes of reading. The laptop learns that voice, and then any voice-over can come out in it: the app voice lines, or a recording by someone else in the family."}</T></p>
      <VoiceInstall />
      {voices.map((v) => <VoiceRow key={v.id} voice={v} />)}
      {!voices.length && !loading && <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted"><T>{"No voices yet."}</T></p>}
      {canEdit && (adding ? (
        <section className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-4">
          <b className="flex items-center gap-2"><ShieldCheck className="size-5 text-leaf" aria-hidden /> <T>{"Add a voice"}</T></b>
          <label className="text-sm font-semibold"><T>{"Whose voice?"}</T>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("A name, e.g. Amal or Joy")}
              className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 font-normal" /></label>
          <label className="flex items-start gap-3 rounded-xl bg-cream p-3 text-sm">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-6 shrink-0" />
            <span><T>{"This is the voice of the person who will record, and they agree to it being used for the studio's videos."}</T></span>
          </label>
          <p className="text-xs text-muted"><T>{"Free: the voice tools (RVC through Applio) are open source under the MIT licence, and the recordings and voice models stay with your studio and its laptop. Their terms allow only voices you own or have permission to use, and nothing deceptive or harmful."}</T></p>
          <div className="flex gap-2">
            <button type="button" disabled={!agreed || !name.trim()} onClick={add} className="min-h-12 flex-1 rounded-xl bg-leaf px-4 font-bold text-white disabled:opacity-50"><T>{"Add and start recording"}</T></button>
            <button type="button" onClick={() => setAdding(false)} className="min-h-12 rounded-xl border-2 border-line px-4 font-semibold"><T>{"Cancel"}</T></button>
          </div>
        </section>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand bg-white font-bold text-brand">
          <Plus className="size-5" aria-hidden /> <T>{"Add a voice"}</T></button>
      ))}
      <p className="text-xs text-muted"><T>{"RVC through Applio (MIT); pretrained on the VCTK corpus (CC BY 4.0); ContentVec and FCPE (MIT). YouTube asks you to tick \"altered or synthetic content\" when a realistic voice is made this way: the laptop does it for you."}</T></p>
    </>
  )
}

function stateLine(st: MyVoiceStatus | null, minutes: number, t: (s: string, v?: Record<string, string | number>) => string): string {
  if (st?.state === "training") return t("Training: round {r} of {n}", { r: st.round ?? 0, n: st.rounds ?? 0 })
  if (st?.state === "waiting") return t("Waiting for its turn to train")
  if (st?.state === "starting" || st?.state === "preparing") return t("Getting ready to train")
  if (st?.model) return t("Ready: {r} rounds on {m} minutes", { r: st.model.rounds ?? "?", m: st.model.minutes ?? "?" })
  if (st?.state === "failed") return t("The training stopped")
  return t("{m} minutes recorded", { m: minutes.toFixed(1) })
}

function VoiceRow({ voice }: { voice: VoiceEntry }) {
  const { t } = useT()
  const p = voicePrefix(voice.id)
  const [st] = useJson<MyVoiceStatus>(`${p}status.json`)
  const [samples] = useJson<VoiceSample[]>(`${p}samples.json`)
  const minutes = (samples ?? []).reduce((a, s) => a + (s.seconds || 0), 0) / 60
  return (
    <Link href={`/myvoice?v=${voice.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-sm hover:border-brand">
      <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${st?.model ? "bg-green-100 text-green-800" : "bg-slate-100 text-muted"}`}><AudioLines className="size-5" aria-hidden /></span>
      <span className="min-w-0 flex-1"><b className="block truncate">{voice.name}</b><span className="text-sm text-muted">{stateLine(st, minutes, t)}</span></span>
      <span className="text-xl text-muted">›</span>
    </Link>
  )
}

function OneVoice({ voice, canEdit, onChange }: { voice: VoiceEntry; canEdit: boolean; onChange: () => Promise<void> }) {
  const { t } = useT()
  const link = useLink()
  const router = useRouter()
  const toast = useToast()
  const p = voicePrefix(voice.id)
  const [samplesFile, reloadSamples] = useJson<VoiceSample[]>(`${p}samples.json`)
  const [st] = useJson<MyVoiceStatus>(`${p}status.json`)
  const samples = samplesFile ?? []
  const minutes = samples.reduce((a, s) => a + (s.seconds || 0), 0) / 60
  const training = st?.state === "starting" || st?.state === "preparing" || st?.state === "training" || st?.state === "waiting"
  const [renaming, setRenaming] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)

  const rename = async () => {
    const list = await readVoices(link)
    await saveVoices(link, list.map((v) => v.id === voice.id ? { ...v, name: renaming?.trim() || v.name } : v))
    setRenaming(null)
    await onChange()
  }
  const remove = async () => {
    const list = await readVoices(link)
    await saveVoices(link, list.filter((v) => v.id !== voice.id))
    await newJob(link, "_app", "voice_delete", { who: voice.id })
    await onChange()
    toast(t("{n} deleted: the laptop removes its recordings and model", { n: voice.name }))
    router.push("/myvoice")
  }

  return (
    <>
      <SectionHeader section="myvoice" title={voice.name} hint={null} back={{ href: "/myvoice", label: "My voice" }} />
      {canEdit && (renaming === null ? (
        <button type="button" onClick={() => setRenaming(voice.name)} className="self-start text-sm font-semibold text-brand"><T>{"Rename"}</T></button>
      ) : (
        <div className="flex gap-2">
          <input value={renaming} onChange={(e) => setRenaming(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-2" />
          <button type="button" onClick={rename} className="rounded-xl bg-brand px-3 py-2 font-semibold text-white"><T>{"Save"}</T></button>
        </div>
      ))}
      <Recorder prefix={p} samples={samples} minutes={minutes} onChange={reloadSamples} canEdit={canEdit} />
      <TrainCard who={voice.id} st={st} minutes={minutes} training={training} canEdit={canEdit} prefix={p} onSamples={reloadSamples} />
      {st?.model && <TryCard who={voice.id} prefix={p} />}
      {canEdit && (!asking ? (
        <button type="button" onClick={() => setAsking(true)} className="flex items-center justify-center gap-2 rounded-xl border-2 border-red-200 bg-white px-3 py-2 font-semibold text-red-700">
          <Trash2 className="size-4" aria-hidden /> <T>{"Delete this voice"}</T></button>
      ) : (
        <div className="flex flex-col gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-950">
          <span><T>{"Its recordings, training and voice model are deleted for good. Videos that use it go back to their usual voice when built again; videos already on YouTube stay as they are."}</T></span>
          <div className="flex gap-2">
            <button type="button" onClick={remove} className="rounded-lg bg-red-700 px-3 py-2 font-semibold text-white"><T>{"Yes, delete this voice"}</T></button>
            <button type="button" onClick={() => setAsking(false)} className="rounded-lg border border-line bg-white px-3 py-2 font-semibold"><T>{"No, keep it"}</T></button>
          </div>
        </div>
      ))}
      <p className="text-xs text-muted">{t("Agreed by {by} on {at}.", { by: voice.consent?.by || "—", at: (voice.consent?.at ?? "").slice(0, 10) })}</p>
    </>
  )
}

const SILENT = 0.02 // a take whose loudest moment stays below this heard nothing (a muted or blocked microphone)

/** What to do when no sound reaches the app from the microphone. */
function MicHelp() {
  const { t } = useT()
  return (
    <div className="rounded-xl border-2 border-red-300 bg-red-50 p-3 text-sm text-red-900" role="alert">
      <b>{t("No sound is reaching the app from the microphone.")}</b>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        <li>{t("Check the microphone is not muted (a switch or key on the headset or laptop).")}</li>
        <li>{t("Laptop: Windows Settings → Privacy & security → Microphone: let the browser use the microphone; then reload this page.")}</li>
        <li>{t("Browser: tap the lock or microphone sign next to the address and choose the right microphone.")}</li>
        <li>{t("Phone: allow the microphone for the browser in the phone's settings.")}</li>
      </ul>
    </div>
  )
}

function Recorder({ prefix, samples, minutes, onChange, canEdit }: { prefix: string; samples: VoiceSample[]; minutes: number; onChange: () => Promise<void>; canEdit: boolean }) {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const [n, setN] = useState(() => samples.length % READ.length)
  const [own, setOwn] = useState<string | null>(null)
  const text = own ?? READ[n % READ.length]
  const rec = useRef<MediaRecorder | null>(null)
  const [state, setState] = useState<"" | "rec" | "saving">("")
  const [take, setTake] = useState<{ blob: Blob; url: string; seconds: number; peak: number; loud: number; heard: number } | null>(null)
  const [secs, setSecs] = useState(0)
  const [level, setLevel] = useState(0) // the microphone's sound now (0–1), shown as a meter while recording
  const [heard, setHeard] = useState(0) // the loudest moment so far in this take (for the warning)
  const heardMax = useRef(0) // the loudest moment of this take, measured live (a muted microphone gives 0)
  const tick = useRef<ReturnType<typeof setInterval> | null>(null)

  const start = async () => {
    let stream: MediaStream
    try {
      // no noise suppression or echo cancellation: they change the voice, and the model should learn the real one
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } })
    } catch {
      toast(t("The microphone is not allowed: allow it for this site in the browser."), "problem")
      return
    }
    const type = recordType()
    // a live sound meter: a muted or blocked microphone gives silence, not an error, so show what arrives
    const ctx = new AudioContext()
    const an = ctx.createAnalyser()
    an.fftSize = 1024
    ctx.createMediaStreamSource(stream).connect(an)
    const buf = new Float32Array(an.fftSize)
    heardMax.current = 0
    setHeard(0)
    const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
    const parts: Blob[] = []
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
    r.onstop = async () => {
      stream.getTracks().forEach((x) => x.stop())
      if (tick.current) clearInterval(tick.current)
      ctx.close().catch(() => {})
      setLevel(0)
      const blob = new Blob(parts, { type: r.mimeType || type || "audio/webm" })
      const m = await measure(blob)
      setTake({ blob, url: URL.createObjectURL(blob), ...m, heard: heardMax.current })
      setState("")
    }
    rec.current = r
    setTake(null)
    setSecs(0)
    r.start()
    setState("rec")
    const t0 = Date.now()
    tick.current = setInterval(() => {
      const s = (Date.now() - t0) / 1000
      setSecs(s)
      an.getFloatTimeDomainData(buf)
      let p = 0
      for (let i = 0; i < buf.length; i++) p = Math.max(p, Math.abs(buf[i]))
      heardMax.current = Math.max(heardMax.current, p)
      setLevel(p)
      setHeard(heardMax.current)
      if (s > 60 && r.state === "recording") r.stop() // a minute at most per take
    }, 250)
  }
  const stop = () => { if (rec.current?.state === "recording") rec.current.stop() }

  const keep = async () => {
    if (!take) return
    setState("saving")
    const ext = take.blob.type.includes("mp4") ? "m4a" : "webm"
    const name = `${new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14)}-${Math.random().toString(36).slice(2, 5)}.${ext}`
    try {
      await link.writeFile(`${prefix}samples/${name}`, take.blob)
      const list = (await link.readJson<VoiceSample[]>(`${prefix}samples.json`)) ?? []
      await link.writeJson(`${prefix}samples.json`, [...list, { name, seconds: Math.round(take.seconds * 10) / 10, at: now(), text }])
      await onChange()
      setTake(null)
      setOwn(null)
      setN((x) => x + 1)
      toast(t("Kept"))
    } catch (e) {
      toast((e as Error).message, "problem")
    }
    setState("")
  }
  const remove = async (s: VoiceSample) => {
    const list = (await link.readJson<VoiceSample[]>(`${prefix}samples.json`)) ?? []
    await link.writeJson(`${prefix}samples.json`, list.filter((x) => x.name !== s.name))
    await onChange()
  }
  const silentTake = !!take && take.heard < SILENT
  const hint = take ? (silentTake ? "Nothing was heard: no sound reached the app from the microphone. This take cannot be kept." : takeHint(take)) : ""
  const pct = Math.min(100, (minutes / GOAL) * 100)

  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-4">
      <b className="flex items-center gap-2"><Mic className="size-5 text-red-700" aria-hidden /> <T>{"1. Record yourself reading"}</T></b>
      <div>
        <div className="h-3 overflow-hidden rounded-full bg-slate-200"><div className={`h-full ${minutes >= LEAST ? "bg-leaf" : "bg-amber-500"}`} style={{ width: `${pct}%` }} /></div>
        <span className="text-sm text-muted">{t("{m} of {g} minutes recorded ({k} takes). At least {l} minutes; 10 gives a good voice.", { m: minutes.toFixed(1), g: GOAL, k: samples.length, l: LEAST })}</span>
      </div>
      <div className="rounded-xl bg-cream p-4">
        <p className="text-2xl leading-relaxed font-semibold text-ink">{text}</p>
        <div className="mt-2 flex flex-wrap gap-3 text-sm">
          <button type="button" onClick={() => { setOwn(null); setN((x) => x + 1) }} className="font-semibold text-brand"><T>{"Another sentence"}</T></button>
          <details>
            <summary className="cursor-pointer font-semibold text-brand"><T>{"Read your own words"}</T></summary>
            <TamilText value={own ?? ""} onChange={setOwn} rows={3} className="mt-1" />
          </details>
        </div>
      </div>
      {state === "rec" && (
        <div className="flex flex-col gap-1">
          <div className="h-4 overflow-hidden rounded-full bg-slate-200" role="meter" aria-label={t("Sound from the microphone")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}>
            <div className={`h-full transition-[width] duration-150 ${level > 0.9 ? "bg-red-600" : "bg-leaf"}`} style={{ width: `${Math.min(100, Math.round(level * 140))}%` }} />
          </div>
          {secs > 2 && heard < SILENT ? <MicHelp /> : <span className="text-xs text-muted"><T>{"The green bar moves while you speak."}</T></span>}
        </div>
      )}
      {silentTake && <MicHelp />}
      {take && (
        <div className={`flex flex-col gap-2 rounded-xl p-3 text-sm ${silentTake ? "bg-red-50 text-red-900" : hint ? "bg-amber-50 text-amber-900" : "bg-green-50 text-green-900"}`}>
          <audio src={take.url} controls className="w-full" />
          <span>{hint ? t(hint) : t("Sounds good.")} ({take.seconds.toFixed(1)} s)</span>
        </div>
      )}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          {state === "rec" ? (
            <button type="button" onClick={stop} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-red-700 text-lg font-bold text-white">
              <Square className="size-5" aria-hidden /> {t("Stop")} · {secs.toFixed(0)} s</button>
          ) : take ? (
            <>
              {!silentTake && <button type="button" onClick={keep} disabled={state === "saving"} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-green-700 text-lg font-bold text-white disabled:opacity-60">
                <Check className="size-5" aria-hidden /> {state === "saving" ? t("Sending…") : t("Keep, next sentence")}</button>}
              <button type="button" onClick={start} className="flex min-h-14 items-center gap-2 rounded-2xl border-2 border-line bg-white px-4 font-semibold">
                <RotateCcw className="size-5" aria-hidden /> <T>{"Again"}</T></button>
            </>
          ) : (
            <button type="button" onClick={start} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-red-600 text-lg font-bold text-white">
              <Mic className="size-5" aria-hidden /> <T>{"Record"}</T></button>
          )}
        </div>
      )}
      <p className="text-xs text-muted"><T>{"Tip: a quiet room with soft things around (curtains, a bed), the phone a hand's width away, your normal calm speaking voice. Read several sentences in one take if you like (up to a minute)."}</T></p>
      {samples.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-brand">{t("Your takes ({n})", { n: samples.length })}</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {[...samples].reverse().map((s) => (
              <li key={s.name} className="flex items-center gap-2 rounded-lg border border-line p-2">
                <button type="button" aria-label={t("Listen")} onClick={async () => new Audio(await link.fileUrl(`${prefix}samples/${s.name}`)).play().catch(() => {})}
                  className="rounded-lg border border-line p-1.5"><Play className="size-4" aria-hidden /></button>
                <span className="min-w-0 flex-1 truncate">{s.text ?? s.name}</span>
                <span className="text-muted tabular-nums">{s.seconds.toFixed(0)} s</span>
                {canEdit && <button type="button" aria-label={t("Remove")} onClick={() => remove(s)} className="rounded-lg border border-red-200 p-1.5 text-red-700"><Trash2 className="size-4" aria-hidden /></button>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

function TrainCard({ who, st, minutes, training, canEdit, prefix, onSamples }: {
  who: string; st: MyVoiceStatus | null; minutes: number; training: boolean; canEdit: boolean; prefix: string; onSamples: () => Promise<void>
}) {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const laptops = useLaptops()
  const [rounds, setRounds] = useState(30)
  const [sent, setSent] = useState(false) // pressed: no second press until the laptop has the request
  const [jobs, setJobs] = useState<Job[]>([])
  useWatch("episodes/_app/jobs/", async () => setJobs((await episodeJobs(link, "_app")).filter((j) => j.type === "voice_train" && j.params?.who === who)))
  const hours = (r: number) => Math.max(1, Math.round((r * ROUND_MIN_PER_VOICE_MIN * minutes + minutes) / 60))
  const asked = jobs.at(-1)
  const pending = asked && (asked.state === "queued" || asked.state === "running") ? asked : null
  const train = async (more: boolean) => {
    if (pending || sent) return
    setSent(true)
    await newJob(link, "_app", "voice_train", { who, rounds: String(rounds), ...(more ? {} : { fresh: "1" }) })
    setJobs((await episodeJobs(link, "_app")).filter((j) => j.type === "voice_train" && j.params?.who === who))
    setSent(false)
  }
  const removeSilent = async () => {
    const gone = new Set(st?.silent ?? [])
    const list = (await link.readJson<VoiceSample[]>(`${prefix}samples.json`)) ?? []
    await link.writeJson(`${prefix}samples.json`, list.filter((x) => !gone.has(x.name)))
    await link.writeJson(`${prefix}status.json`, { ...st, silent: [], message: t("The silent takes were removed: record again, watching the green bar.") })
    await onSamples()
    toast(t("{n} silent take(s) removed", { n: gone.size }))
  }
  const on = laptops.filter(laptopOn)
  const pendingText = !pending ? "" : pending.state === "running" ? (pending.message && pending.message !== "starting" ? stepText(pending.message, t) : t("The laptop has started on it…"))
    : !on.length ? t("Waiting: the laptop is off. It starts as soon as it is on.")
    : on.some((l) => l.state === "busy") ? t("Waiting: the laptop is finishing another job first.") : t("Sent: the laptop picks it up in a few seconds…")
  const enough = minutes >= LEAST
  const pct = st?.rounds ? Math.min(100, ((st.round ?? 0) / st.rounds) * 100) : 0
  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-4">
      <b className="flex items-center gap-2"><AudioLines className="size-5 text-brand" aria-hidden /> <T>{"2. The laptop learns your voice"}</T></b>
      {(pending || sent) && !training ? (
        <div className="flex items-center gap-2 rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900" role="status">
          <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-sky-200 border-t-sky-700" />
          <span>{pendingText || t("Sending to the laptop…")}</span>
        </div>
      ) : training ? (
        <>
          <div className="h-3 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-brand" style={{ width: `${pct}%` }} /></div>
          <span className="text-sm">{st?.state === "waiting" ? t("Waiting for its turn: {m}", { m: st.message ?? "" }) : st?.state === "training"
            ? t("Training on {l}: round {r} of {n}, about {h} hour(s) left. The laptop keeps making videos meanwhile; it can be turned off, training continues later.", { l: st.laptop ?? "", r: st.round ?? 0, n: st.rounds ?? 0, h: st.hours_left ?? "?" })
            : t("Getting your recordings ready on {l}…", { l: st?.laptop ?? "" })}</span>
          {st?.model && <span className="text-sm text-green-800"><T>{"A first version is saved already: try it below while it keeps learning."}</T></span>}
          {canEdit && <button type="button" onClick={async () => { await newJob(link, "_app", "voice_stop", { who }); toast(t("Stopping the training"), "info") }}
            className="self-start rounded-xl border-2 border-red-200 px-3 py-2 font-semibold text-red-700"><T>{"Stop"}</T></button>}
        </>
      ) : (
        <>
          {st?.model && <span className="text-sm text-green-800">{t("Your voice is ready: {r} rounds on {m} minutes of recordings.", { r: st.model.rounds ?? "?", m: st.model.minutes ?? "?" })}</span>}
          {st?.state === "failed" && <span className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-900">{t("The training stopped: {m}", { m: st.message ?? "" })}</span>}
          {asked?.state === "failed" && st?.state !== "failed" && <span className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-900">{t("The training stopped: {m}", { m: asked.message ?? "" })}</span>}
          {canEdit && (st?.silent?.length ?? 0) > 0 && (
            <button type="button" onClick={removeSilent} className="self-start rounded-xl border-2 border-red-300 bg-white px-3 py-2 font-semibold text-red-700">
              {t("Remove the {n} silent take(s)", { n: st?.silent?.length ?? 0 })}</button>
          )}
          {st?.state === "stopped" && <span className="text-sm text-muted">{t("Stopped at round {r} of {n}.", { r: st.round ?? 0, n: st.rounds ?? 0 })}</span>}
          {!enough && <span className="text-sm text-amber-800">{t("Record at least {l} minutes first.", { l: LEAST })}</span>}
          {canEdit && enough && (
            <>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("How long to train")}>
                {[[10, "Quick try"], [30, "Good"], [60, "Best"]].map(([r, label]) => (
                  <button key={r} type="button" role="radio" aria-checked={rounds === r} onClick={() => setRounds(r as number)}
                    className={`rounded-xl border-2 px-3 py-2 text-left text-sm ${rounds === r ? "border-brand bg-brand/5" : "border-line"}`}>
                    <b>{t(label as string)}</b><br />{t("{r} rounds · about {h} h", { r, h: hours(r as number) })}</button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => train(false)} className="min-h-12 rounded-xl bg-brand px-4 font-bold text-white">
                  <T>{st?.model ? "Train again from the start" : "Train my voice"}</T></button>
                {st?.model && <button type="button" onClick={() => train(true)} className="min-h-12 rounded-xl border-2 border-brand px-4 font-bold text-brand">
                  {t("Train more (+{r} rounds)", { r: rounds })}</button>}
              </div>
              <span className="text-xs text-muted"><T>{"The laptop has no graphics card, so training is slow: it runs in the background at low priority and saves a usable voice every 5 rounds. New recordings? Train again from the start to include them."}</T></span>
            </>
          )}
        </>
      )}
    </section>
  )
}

/** The laptop's step while it prepares the training, in plain words. */
function stepText(m: string, t: (s: string, v?: Record<string, string | number>) => string): string {
  const f = /^fetching recording (\d+) of (\d+)/.exec(m)
  if (f) return t("Getting your recordings: {a} of {b}", { a: f[1], b: f[2] })
  if (m.startsWith("listening")) return t("Listening to the recordings…")
  if (m.startsWith("cleaning")) return t("Cleaning the recordings…")
  return m
}

function TryCard({ who, prefix }: { who: string; prefix: string }) {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const [text, setText] = useState("வணக்கம்! இன்று எங்கள் பண்ணையில் புதிய குஞ்சுகள் பொரித்திருக்கின்றன.")
  const [voice, setVoice] = useState("pallavi")
  const [busy, setBusy] = useState("")
  void prefix // tries land in <prefix>try/ (written by the laptop)
  const [url, setUrl] = useState("")
  const run = async (params: Record<string, string>) => {
    setBusy(t("The laptop is turning it into your voice (about a minute)…"))
    setUrl("")
    const jobId = await newJob(link, "_app", "voice_try", { who, ...params })
    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 3000))
      const j = await link.readJson<Job & { file?: string }>(`episodes/_app/jobs/${jobId}.json`)
      if (j?.state === "done" && j.file) { setUrl(await link.fileUrl(j.file)); setBusy(""); return }
      if (j?.state === "failed") { setBusy(""); toast(j.message ?? t("It did not work"), "problem"); return }
      if (j?.message) setBusy(j.message)
    }
    setBusy("")
    toast(t("The laptop did not answer: is it on?"), "problem")
  }
  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-4">
      <b className="flex items-center gap-2"><Play className="size-5 text-leaf" aria-hidden /> <T>{"3. Hear a line in your voice"}</T></b>
      <TamilText value={text} onChange={setText} rows={2} />
      <label className="text-sm"><T>{"Spoken first by"}</T>{" "}
        <select value={voice} onChange={(e) => setVoice(e.target.value)} className="rounded-lg border border-line bg-white px-2 py-1">
          {VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}: {v.note}</option>)}
        </select>
      </label>
      <button type="button" disabled={!!busy || !text.trim()} onClick={() => run({ text, voice })}
        className="min-h-12 rounded-xl bg-leaf px-4 font-bold text-white disabled:opacity-60"><T>{"Hear it in my voice"}</T></button>
      {busy && <span className="text-sm text-muted">{busy}</span>}
      {url && <audio src={url} controls autoPlay className="w-full" />}
      <span className="text-xs text-muted"><T>{"To use it in a video: open the video → Edit → Sound like me."}</T></span>
    </section>
  )
}

/** Which laptops have My voice, and installing it on one from here (a voice_setup job only that laptop takes). The
 *  trained voices are kept in the studio's Google Drive too, so every laptop with My voice and Google Drive uses them. */
function VoiceInstall() {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const laptops = useLaptops()
  const [jobs, setJobs] = useState<Job[]>([])
  useWatch("episodes/_app/jobs/", async () => setJobs((await episodeJobs(link, "_app")).filter((j) => j.type === "voice_setup")))
  if (!laptops.length) return null
  const busy = (name: string) => jobs.find((j: Job) => j.type === "voice_setup" && (j.params ?? {}).laptop === name && ["queued", "running"].includes(j.state))
  const missing = laptops.filter((l) => !l.myvoice)
  if (!missing.length) return null
  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 p-3 text-sm">
      <b><T>{"My voice is not installed on these laptops yet"}</T></b>
      {missing.map((l) => {
        const job = busy(l.name)
        return (
          <div key={l.name} className="flex flex-wrap items-center gap-2">
            <span className="mr-auto font-semibold">{l.name}</span>
            {job ? <span className="text-amber-900">{job.state === "running" ? (job.message ?? t("Installing…")) : t("Waiting for the laptop to start…")}</span> : (
              <button type="button" disabled={!laptopOn(l)} onClick={async () => {
                await newJob(link, "_app", "voice_setup", { laptop: l.name })
                toast(t("{laptop} is installing My voice: 30–60 minutes; keep it on", { laptop: l.name }), "info")
              }} className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white disabled:opacity-40">{t("Install on {laptop}", { laptop: l.name })}</button>
            )}
          </div>
        )
      })}
      <p className="text-xs text-muted"><T>{"About 3.5 GB of free voice tools (MIT licence); the laptop makes videos again once it has finished. Trained voices are also kept in your Google Drive (Merry-Frames-Voices), so every laptop with My voice and Google Drive uses them."}</T></p>
    </section>
  )
}
