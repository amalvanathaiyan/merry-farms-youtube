/* Tamil typing with English letters (phonetic, the way people text Tamil): "vaNakkam" → வணக்கம், "thangam" →
 * தங்கம், "saappaadu" → சாப்பாடு. Our own rules, no service, no licence: works offline on any phone or laptop.
 *
 *   vowels   a aa/A i ii/ee/I u uu/oo/U e E ai o O au      (ee = ஈ, oo = ஊ; capital E/O = ஏ/ஓ)
 *   letters  k/g ka, ng ங, ch/c/s ச, nj ஞ, t/d ட, N ண, th/dh த, n ந/ன, p/b ப, m ம, y ய, r ர, R ற, l ல, L ள,
 *            zh ழ, v/w வ, j ஜ, sh ஷ, S ஸ, h ஹ, f ஃப, x க்ஸ, ksh க்ஷ, sri ஸ்ரீ;  q = ஃ (aaytham)
 *   n is ந at the start of a word and before th/dh, ன elsewhere (N for ண: paNNai = பண்ணை); nd = ண்ட, nj/ng add their pair
 *   (மஞ்சள், தங்கம்). English words are best typed with Tamil typing switched off. */

const VOWELS: [string, string, string][] = [ // latin, letter, sign after a consonant
  ["aa", "ஆ", "ா"], ["A", "ஆ", "ா"], ["ai", "ஐ", "ை"], ["au", "ஔ", "ௌ"], ["ii", "ஈ", "ீ"], ["ee", "ஈ", "ீ"], ["I", "ஈ", "ீ"],
  ["uu", "ஊ", "ூ"], ["oo", "ஊ", "ூ"], ["U", "ஊ", "ூ"], ["E", "ஏ", "ே"], ["O", "ஓ", "ோ"],
  ["a", "அ", ""], ["i", "இ", "ி"], ["u", "உ", "ு"], ["e", "எ", "ெ"], ["o", "ஒ", "ொ"],
]
const PULLI = "்"
const CONS: [string, string][] = [ // longest first
  ["ksh", "க்ஷ"], ["sri", "ஸ்ரீ"], ["nth", "ந்த"], ["ndh", "ந்த"], ["ng", "ங்க"], ["nj", "ஞ்ச"], ["nd", "ண்ட"], ["mb", "ம்ப"],
  ["th", "த"], ["dh", "த"], ["ch", "ச"], ["sh", "ஷ"], ["zh", "ழ"], ["tt", "ட்ட"], ["rr", "ற்ற"],
  ["k", "க"], ["g", "க"], ["c", "ச"], ["s", "ச"], ["S", "ஸ"], ["j", "ஜ"], ["t", "ட"], ["T", "ட"], ["d", "ட"], ["D", "ட"],
  ["N", "ண"], ["p", "ப"], ["b", "ப"], ["m", "ம"], ["M", "ம"], ["y", "ய"], ["Y", "ய"], ["r", "ர"], ["R", "ற"], ["l", "ல"],
  ["L", "ள"], ["v", "வ"], ["V", "வ"], ["w", "வ"], ["W", "வ"], ["h", "ஹ"], ["H", "ஹ"], ["f", "ஃப"], ["F", "ஃப"], ["x", "க்ஸ"],
  ["z", "ஜ"], ["Z", "ஜ"], ["G", "க"], ["K", "க"], ["P", "ப"], ["B", "ப"], ["C", "ச"], ["J", "ஜ"],
]

function vowelAt(s: string, i: number): [string, string, string] | null {
  for (const v of VOWELS) if (s.startsWith(v[0], i)) return v
  return null
}

/** One word of English letters → Tamil. */
export function tamilWord(w: string): string {
  let out = ""
  let i = 0
  let prevConsonant = false // the last thing written was a consonant still waiting for its vowel
  while (i < w.length) {
    if (w[i] === "q") { out += "ஃ"; i++; prevConsonant = false; continue }
    const v = vowelAt(w, i)
    if (v) {
      out += prevConsonant ? v[2] : v[1]
      i += v[0].length
      prevConsonant = false
      continue
    }
    // n: ந at the start of a word, ன elsewhere (nth/ndh/nd/ng/nj are handled as pairs below)
    let c: [string, string] | undefined = CONS.find(([l]) => w.startsWith(l, i))
    if (!c && (w[i] === "n" || w[i] === "N")) c = w[i] === "N" ? ["N", "ண"] : ["n", i === 0 ? "ந" : "ன"]
    if (!c && w[i] === "n") c = ["n", "ன"]
    if (c && c[0] === "nth" && i === 0) c = ["nth", "ந்த"]
    if (!c) { // anything else (digits, ', -) stays as typed
      if (prevConsonant) out += PULLI
      out += w[i]
      i++
      prevConsonant = false
      continue
    }
    if (prevConsonant) out += PULLI
    out += c[1]
    i += c[0].length
    prevConsonant = true
  }
  if (prevConsonant) out += PULLI
  return out
}

/** A whole text: each run of English letters becomes Tamil; everything else (spaces, digits, punctuation) stays. */
export const toTamil = (text: string) => text.replace(/[A-Za-z]+/g, (w) => tamilWord(w))

/** For a text box: when a word is finished (space, comma, full stop, new line), the English-letter word just before
 * the cursor becomes Tamil. Returns the new text, or null when nothing changes. */
export function typedTamil(next: string, caret: number): { text: string; caret: number } | null {
  const end = next[caret - 1]
  if (!end || !/[\s.,!?;:]/.test(end)) return null
  const before = next.slice(0, caret - 1)
  const m = before.match(/[A-Za-z]+$/)
  if (!m) return null
  const tw = tamilWord(m[0])
  const text = before.slice(0, before.length - m[0].length) + tw + next.slice(caret - 1)
  return { text, caret: caret - m[0].length + tw.length }
}
