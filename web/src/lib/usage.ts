/* The portal's Usage record (usage.json, written by a portal laptop: tools/usage.py). */
export interface StudioUse { files: number; database: number; records: number; on_laptops: number; kinds: Record<string, number>; biggest: [string, number][] }
export interface Usage {
  at: string; laptop: string; limits: { files: number; database: number }; database_exact?: number | null
  total: { files: number; database: number; records: number; on_laptops: number }; studios: Record<string, StudioUse>
}

export const MB = 1024 ** 2
export const mb = (n = 0) => (n >= 1024 * MB ? `${(n / 1024 / MB).toFixed(2)} GB` : n < MB / 10 ? `${Math.ceil(n / 1024)} KB`
  : `${(n / MB).toFixed(n < 10 * MB ? 1 : 0)} MB`)
/** Warn at 70 %, urgent at 90 %. */
export const level = (part: number) => (part >= 0.9 ? "urgent" : part >= 0.7 ? "warn" : "ok")
