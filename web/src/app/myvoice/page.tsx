"use client"
/* My voice: record about 10 minutes of yourself reading, the laptop trains a voice model on it (RVC through Applio,
 * free and MIT; tools/myvoice.py), and then any voice-over (the app voice lines, or a family member's recording)
 * can come out in your voice: "Sound like me" in a video's Edit tab. Only your own voice (Applio's terms), so the
 * page asks first. Training runs on the laptop at low priority, about 30 minutes a round for 10 minutes of voice. */
import { AudioLines, Check, Mic, Play, RotateCcw, ShieldCheck, Square, Trash2 } from "lucide-react"
import { useRef, useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { TamilText } from "@/components/tamil-text"
import { useToast } from "@/components/toast"
import { useApp, useJson, useLink } from "@/lib/app-context"
import { measure, recordType, takeHint } from "@/lib/audio"
import { T, useT } from "@/lib/i18n"
import { newJob, now, type Job } from "@/lib/link"
import { VOICES, type MyVoiceStatus, type VoiceSample } from "@/lib/types"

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
  const { t } = useT()
  const link = useLink()
  const { user, role } = useApp()
  const [consent, reloadConsent] = useJson<{ own?: boolean; by?: string; at?: string }>("myvoice/consent.json")
  const [samplesFile, reloadSamples] = useJson<VoiceSample[]>("myvoice/samples.json")
  const [st] = useJson<MyVoiceStatus>("myvoice/status.json")
  const samples = samplesFile ?? []
  const minutes = samples.reduce((a, s) => a + (s.seconds || 0), 0) / 60
  const canEdit = role !== "viewer"
  const training = st?.state === "starting" || st?.state === "preparing" || st?.state === "training"

  const agree = async () => {
    await link.writeJson("myvoice/consent.json", { own: true, by: user ?? "", at: now() })
    await reloadConsent()
  }

  return (
    <>
      <SectionHeader section="myvoice" />

      {!consent?.own ? (
        <section className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-4">
          <b className="flex items-center gap-2"><ShieldCheck className="size-5 text-leaf" aria-hidden /> <T>{"Only your own voice"}</T></b>
          <p className="text-sm"><T>{"You record yourself reading for about 10 minutes. The laptop learns your voice from it, and then any voice-over can come out in your voice: the app voice lines, or a recording by someone in the family."}</T></p>
          <p className="text-sm text-muted"><T>{"Free: the voice tools (RVC through Applio) are open source under the MIT licence, and your recordings and the voice model stay with your studio and its laptop. Their terms allow only voices you own or have permission to use, and nothing deceptive or harmful."}</T></p>
          {canEdit && (
            <button type="button" onClick={agree} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-leaf px-4 font-bold text-white">
              <Check className="size-5" aria-hidden /> <T>{"This is my own voice: start"}</T></button>
          )}
        </section>
      ) : (
        <>
          <Recorder samples={samples} minutes={minutes} onChange={reloadSamples} canEdit={canEdit} />
          <TrainCard st={st} minutes={minutes} training={training} canEdit={canEdit} />
          {st?.model && <TryCard />}
          <p className="text-xs text-muted">{t("Agreed by {by} on {at}.", { by: consent.by || "—", at: (consent.at ?? "").slice(0, 10) })} <T>{"RVC through Applio (MIT); pretrained on the VCTK corpus (CC BY 4.0); ContentVec and FCPE (MIT). YouTube asks you to tick \"altered or synthetic content\" when a realistic voice is made this way."}</T></p>
        </>
      )}
    </>
  )
}

function Recorder({ samples, minutes, onChange, canEdit }: { samples: VoiceSample[]; minutes: number; onChange: () => Promise<void>; canEdit: boolean }) {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const [n, setN] = useState(() => samples.length % READ.length)
  const [own, setOwn] = useState<string | null>(null)
  const text = own ?? READ[n % READ.length]
  const rec = useRef<MediaRecorder | null>(null)
  const [state, setState] = useState<"" | "rec" | "saving">("")
  const [take, setTake] = useState<{ blob: Blob; url: string; seconds: number; peak: number; loud: number } | null>(null)
  const [secs, setSecs] = useState(0)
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
    const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
    const parts: Blob[] = []
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
    r.onstop = async () => {
      stream.getTracks().forEach((x) => x.stop())
      if (tick.current) clearInterval(tick.current)
      const blob = new Blob(parts, { type: r.mimeType || type || "audio/webm" })
      setTake({ blob, url: URL.createObjectURL(blob), ...(await measure(blob)) })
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
      await link.writeFile(`myvoice/samples/${name}`, take.blob)
      const list = (await link.readJson<VoiceSample[]>("myvoice/samples.json")) ?? []
      await link.writeJson("myvoice/samples.json", [...list, { name, seconds: Math.round(take.seconds * 10) / 10, at: now(), text }])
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
    const list = (await link.readJson<VoiceSample[]>("myvoice/samples.json")) ?? []
    await link.writeJson("myvoice/samples.json", list.filter((x) => x.name !== s.name))
    await onChange()
  }
  const hint = take ? takeHint(take) : ""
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
      {take && (
        <div className={`flex flex-col gap-2 rounded-xl p-3 text-sm ${hint ? "bg-amber-50 text-amber-900" : "bg-green-50 text-green-900"}`}>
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
              <button type="button" onClick={keep} disabled={state === "saving"} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-green-700 text-lg font-bold text-white disabled:opacity-60">
                <Check className="size-5" aria-hidden /> {state === "saving" ? t("Sending…") : t("Keep, next sentence")}</button>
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
                <button type="button" aria-label={t("Listen")} onClick={async () => new Audio(await link.fileUrl(`myvoice/samples/${s.name}`)).play().catch(() => {})}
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

function TrainCard({ st, minutes, training, canEdit }: { st: MyVoiceStatus | null; minutes: number; training: boolean; canEdit: boolean }) {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const [rounds, setRounds] = useState(30)
  const hours = (r: number) => Math.max(1, Math.round((r * ROUND_MIN_PER_VOICE_MIN * minutes + minutes) / 60))
  const train = async (more: boolean) => {
    await newJob(link, "_app", "voice_train", { rounds: String(rounds), ...(more ? {} : { fresh: "1" }) })
    toast(t("Sent to the laptop: training starts in a minute"), "info")
  }
  const enough = minutes >= LEAST
  const pct = st?.rounds ? Math.min(100, ((st.round ?? 0) / st.rounds) * 100) : 0
  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-4">
      <b className="flex items-center gap-2"><AudioLines className="size-5 text-brand" aria-hidden /> <T>{"2. The laptop learns your voice"}</T></b>
      {training ? (
        <>
          <div className="h-3 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-brand" style={{ width: `${pct}%` }} /></div>
          <span className="text-sm">{st?.state === "training"
            ? t("Training on {l}: round {r} of {n}, about {h} hour(s) left. The laptop keeps making videos meanwhile; it can be turned off, training continues later.", { l: st.laptop ?? "", r: st.round ?? 0, n: st.rounds ?? 0, h: st.hours_left ?? "?" })
            : t("Getting your recordings ready on {l}…", { l: st?.laptop ?? "" })}</span>
          {st?.model && <span className="text-sm text-green-800"><T>{"A first version is saved already: try it below while it keeps learning."}</T></span>}
          {canEdit && <button type="button" onClick={async () => { await newJob(link, "_app", "voice_stop"); toast(t("Stopping the training"), "info") }}
            className="self-start rounded-xl border-2 border-red-200 px-3 py-2 font-semibold text-red-700"><T>{"Stop"}</T></button>}
        </>
      ) : (
        <>
          {st?.model && <span className="text-sm text-green-800">{t("Your voice is ready: {r} rounds on {m} minutes of recordings.", { r: st.model.rounds ?? "?", m: st.model.minutes ?? "?" })}</span>}
          {st?.state === "failed" && <span className="text-sm text-red-800">{t("The training stopped: {m}", { m: st.message ?? "" })}</span>}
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

function TryCard() {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const [text, setText] = useState("வணக்கம்! இன்று எங்கள் பண்ணையில் புதிய குஞ்சுகள் பொரித்திருக்கின்றன.")
  const [voice, setVoice] = useState("pallavi")
  const [busy, setBusy] = useState("")
  const [url, setUrl] = useState("")
  const run = async (params: Record<string, string>) => {
    setBusy(t("The laptop is turning it into your voice (about a minute)…"))
    setUrl("")
    const jobId = await newJob(link, "_app", "voice_try", params)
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
