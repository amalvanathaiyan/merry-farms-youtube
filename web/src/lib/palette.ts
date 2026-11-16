/* The app's six colour palettes (values in src/app/globals.css). The choice is kept on each phone. */

export interface Palette {
  id: string
  name: string
  note: string
  brand: string
  leaf: string
  soft: string
  bg: string
}

export const PALETTES: Palette[] = [
  { id: "slate-teal", name: "Slate Teal", note: "Deep blue-green, sage for done", brand: "#2f4f5f", leaf: "#5b7b5a", soft: "#e3ecef", bg: "#f7f6f3" },
  { id: "farm-red", name: "Farm Red", note: "The Merry Egg's red, softened", brand: "#8c2f39", leaf: "#4f6f52", soft: "#f3e3e5", bg: "#faf7f2" },
  { id: "deep-forest", name: "Deep Forest", note: "Field green with brass", brand: "#2e5339", leaf: "#a07a2f", soft: "#e2ece4", bg: "#f6f5f0" },
  { id: "indigo-ink", name: "Indigo Ink", note: "Soft ink blue", brand: "#3b4a7a", leaf: "#5e7f6e", soft: "#e6e9f3", bg: "#f6f6f8" },
  { id: "aubergine", name: "Aubergine", note: "Muted plum with olive", brand: "#5b3a5e", leaf: "#6f8a5a", soft: "#efe6f0", bg: "#f8f6f6" },
  { id: "olive-brass", name: "Olive & Brass", note: "Dark olive with gold", brand: "#535b30", leaf: "#9a7a33", soft: "#eceee0", bg: "#f7f6ef" },
]

const KEY = "mf-palette"
export const DEFAULT_PALETTE = "slate-teal"

export function currentPalette(): string {
  try {
    return localStorage.getItem(KEY) || DEFAULT_PALETTE
  } catch {
    return DEFAULT_PALETTE
  }
}

export function applyPalette(id: string) {
  const p = PALETTES.find((x) => x.id === id) ?? PALETTES[0]
  if (p.id === DEFAULT_PALETTE) delete document.documentElement.dataset.palette
  else document.documentElement.dataset.palette = p.id
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", p.brand)
  try {
    localStorage.setItem(KEY, p.id)
  } catch {}
}

const TEXT_KEY = "mf-text"

export function currentTextSize(): "normal" | "large" {
  try {
    return localStorage.getItem(TEXT_KEY) === "large" ? "large" : "normal"
  } catch {
    return "normal"
  }
}

export function applyTextSize(size: "normal" | "large") {
  if (size === "large") document.documentElement.dataset.text = "large"
  else delete document.documentElement.dataset.text
  try {
    localStorage.setItem(TEXT_KEY, size)
  } catch {}
}

/** Runs before the page shows, so the chosen colours and text size appear without a flash of the default ones. */
export const PALETTE_BOOT = `try{var p=localStorage.getItem("${KEY}");if(p&&p!=="${DEFAULT_PALETTE}")document.documentElement.dataset.palette=p;if(localStorage.getItem("${TEXT_KEY}")==="large")document.documentElement.dataset.text="large"}catch(e){}`
