/* Shapes of the shared files (written by tools/*.py and by this app). */

export interface ClipInfo {
  src: string // "drive:<day>/<file>"
  name: string
  size: number
  width?: number
  height?: number
  orientation?: "portrait" | "landscape"
  seconds?: number
  mbps?: number
  recorded?: string | null
  brightness?: number
  audio?: boolean
  warnings: string[]
  thumb?: string // link name of a small picture
  proxy?: string // link name of a small 360p copy for the editor (a 720p picture for a photo)
  kind?: "photo" // photos are pieces too, shown for a few seconds with a slow zoom
}

export interface ClipsFile {
  days: Record<string, ClipInfo[]>
  scanned?: string
  scanned_by?: string
  error?: string
}

export interface Laptop {
  name: string
  last_seen: string
  state: "idle" | "busy" | "off"
  job?: string | null
  version?: string
  claude?: boolean
  clips_folder?: string
  /** the clips folder is in Google Drive for desktop (else on the laptop itself) */
  shared_library?: boolean
  clips_name?: string
  /** a studio's own laptop (works only for that studio) */
  own_laptop?: boolean
  youtube?: string[] // channels this laptop can publish to
  /** My voice (Applio) is installed on this laptop */
  myvoice?: boolean
  youtube_client?: boolean // the Google Cloud client file is on this laptop (setup step 5)
  google_client_id?: string // that client's public id (never its secret)
  google_client_kind?: "web" | "desktop"
}

export interface Segment {
  src: string
  in: number
  out: number
  line?: string
  clip_volume?: number
  speed?: number
  fix?: { stabilize?: boolean; brighten?: boolean }
  text?: string // (older) words on screen for the piece's first 4 s; now texts
  /** Texts on screen, each timed from the piece's start, placed and styled (tools/make_video.py add_captions). */
  texts?: TextItem[]
  /** Colour, each −1…1: bright, contrast, sat (−1 = black and white), warm (negative = cooler). */
  look?: Look
  /** Framing: a still crop (from only, or from = to), or a slow zoom and pan from one framing to the other. */
  zoom?: { from?: Framing; to?: Framing }
  /** Seconds the last picture is held at the end of the piece. */
  freeze?: number
  /** The clip's own sound fades in / out over these seconds. */
  fade_in?: number
  fade_out?: number
  /** When the voice starts, seconds from the piece's start (default 0.25). */
  voice_at?: number
  /** Music under this piece: a track of the library, "" for none; not set = the video's music. */
  music?: string
  label?: string // chapter name
  /** A voice recorded in the app for this piece: "rec/<file>.webm" under the episode. */
  rec?: string
  /** Which voice the piece uses (default: the recording if any, else the app voice if there is a line). */
  voice_src?: "app" | "recorded" | "none"
  /** How this piece starts after the one before (0.6 s): cut (default), fade, black (dip through black), slide. */
  transition?: "cut" | "fade" | "black" | "slide"
  /** Footage filmed the other way round: "fill" crops the middle to fill the frame; default: fit on blurred sides. */
  frame?: "fill" | "fit"
  /** Fill on a Short: follow the action instead of the middle (tools/follow.py); on unless switched off. */
  follow?: boolean
  /** What people say in the clip, written down by the laptop (tools/captions.py), in the clip's own seconds; the
   * family can correct it. It becomes the subtitles (Tamil, and English for YouTube). */
  said?: Said[]
  /** The part of the clip that was listened to; listened again only when the piece grows past it. */
  said_range?: [number, number]
  /** English of the voice-over line (for YouTube's English captions); line_en_from: the line it belongs to. */
  line_en?: string
  line_en_from?: string
}

export interface Look { bright?: number; contrast?: number; sat?: number; warm?: number; preset?: string }
/** s: zoom 1…3; x, y: the middle of what is shown, 0…1 of the frame. */
export interface Framing { s: number; x: number; y: number }

export interface TextItem {
  text: string
  /** label: bold on a box · title: big, pops in · lower: a name strap, bottom left · plain: like a subtitle */
  style?: "label" | "title" | "lower" | "plain"
  pos?: "top" | "middle" | "bottom"
  color?: "white" | "yellow"
  size?: "s" | "m" | "l"
  at?: number // seconds after the piece starts (default 0.2)
  dur?: number // seconds on screen (default 4; 0 = to the end of the piece)
}

export interface Said { s: number; e: number; ta: string; en?: string }

/** How loud each sound track is in the whole video: 1 = normal, 0 = off, up to 2. */
export interface Mix { original?: number; voice?: number; recorded?: number; music?: number }

export interface Edit {
  title?: { ta?: string; en?: string }
  /** "en": an English version (lib/english.ts); its title is in title.ta, its lines are English. */
  lang?: "en"
  /** mine: turn the voice-over into the studio's own trained voice (My voice): "app" the app voice lines, "all" also
   * recordings by others. */
  voice?: { name?: string; rate?: string; mine?: "app" | "all"; who?: string }
  long?: { segments: Segment[] }
  short?: { segments: Segment[] }
  /** cut: lift out the subject tapped at x, y (shares of the picture) on thumbnail choice `choice` (SAM 2). */
  thumbnail?: { segment?: number; at?: number; choice?: number; cut?: { choice: number; x: number; y: number } }
  day?: number
  hook?: boolean
  strap?: string
  request?: string // the Claude suggestion this edit came from
  /** Where the voice-over lines came from: the shooting plan (no AI), Claude, or the family; changed = edited since. */
  lines_from?: { by: "plan" | "claude" | "you" | "none"; day?: number; lines?: number; of?: number; mode?: "automatic" | "manual"; changed?: boolean; translated?: boolean }
  /** The English captions were translated by Claude from the written lines (Translate the lines). */
  captions_en_by?: "claude"
  crisp?: boolean
  description?: Record<string, string> // per channel id
  /** What differs per channel: its own title (on YouTube and its thumbnail) and its own thumbnail choice (1-3). */
  channel?: Record<string, { title?: { ta?: string; en?: string }; thumbnail?: number }>
  /** The channel's opening, ending (long video) and badge (Short): all on unless switched off. */
  bumpers?: { opening?: boolean; ending?: boolean; badge?: boolean; short_opening?: boolean; short_ending?: boolean }
  tags?: string[]
  /** Claude's notes on the clips (what works, what is weak, what to check), from its first look. */
  claude_review?: string[]
  /** Claude's idea for the music (its first look): the mood and words to search free music with. */
  music_idea?: { mood?: string; search?: string }
  /** Background music from the shared library (link music/<track>), quieter under the voice. */
  music?: { track?: string; volume?: number }
  mix?: Mix
  /** The channel's logo burned into the video (each channel its own), in a corner. */
  logo?: { on?: boolean; corner?: "tl" | "tr" | "bl" | "br" }
  /** The channel's top and bottom frames (an art-library part) with this video's headline in them: on unless off. */
  bands?: { on?: boolean; headline?: string }
}

export interface Suggestion extends Edit {
  review?: string[]
  music?: { track?: string; volume?: number; mood?: string; search?: string }
  made: string
  mode: "automatic" | "manual"
  request: string
}

export interface EpisodeInfo {
  id: string
  name: string
  clips: string[]
  context: string
  created: string
  plan_day?: number
  /** Where the first voice-over comes from (New video): Claude writes it after looking at the clips, the family
   * writes it, or the shooting plan's day plan_day. Missing on older videos: none. */
  lines?: "claude" | "you" | "plan"
  /** Left unnamed in New video: Claude's title becomes its name. */
  auto_name?: boolean
  status?: "editing" | "ready" | "uploaded"
  /** Target lengths in seconds for the automatic trim. */
  target?: { short?: number; long?: number }
  ready_at?: string
  archived?: { at: string; laptop: string; folder: string }
  /** In the bin (deleted in the app): hidden everywhere, kept 30 days, then the laptop deletes it for good. */
  deleted?: { at: string; by?: string }
  /** Planned publish time per channel, in UTC ("2026-11-20T12:30:00.000Z"). */
  schedule?: Record<string, string | undefined> // per channel id
  /** The channels this video is for (empty: all). */
  channels?: string[]
  /** Approved for upload, per channel (Upload list). Missing on videos made before: every channel counts as approved. */
  approved?: Record<string, { at: string; by?: string }>
  /** A Short made from another video (Shorts from this video): that video's id, the moment's score and start. */
  parent?: string
  /** An English version of that video (lib/english.ts). */
  english_of?: string
  lang?: "en"
  score?: number
  moment_at?: number
  /** What is on YouTube, per channel and kind (written by the laptop's publish job). */
  uploads?: Record<string, Record<string, { id: string; url: string; at: string; publish_at?: string | null; privacy?: string; warnings?: string[]; synthetic?: boolean }>>
}

export interface Analysis {
  src: string
  seconds: number
  orientation: "portrait" | "landscape"
  scenes: number[][]
  dark: number[][]
  shaky: number[][]
  speech: number[][]
  best: number[]
  pictures: { at: number; file: string }[]
}

export interface Build {
  version: number
  built: string
  laptop: string
  files: string[]
  draft?: boolean
}

/** The full-quality videos, made when a video is marked ready (they stay on that laptop for uploading). */
export interface Final {
  built: string
  laptop: string
  folder: string
  files: string[]
  sizes?: Record<string, number>
  from_version?: number
  /** Videos (long / short) whose voice-over is the trained voice (My voice): marked on YouTube as altered or synthetic. */
  synthetic?: string[]
  /** Download for YouTube: the files linked for the laptop's file server (path in the link's names) and the words to
   *  paste into YouTube Studio for each video. */
  download?: { path: string; files: string[]; youtube?: Record<string, { title: string; description: string; tags: string[] }> }
}

export interface ClaudeRequest {
  request: string
  for: string
  mode: "automatic" | "manual"
  at: string
  laptop: string
  tokens_in: number
  tokens_out: number
  cost_usd_list: number
  seconds?: number
  model?: string
}

export interface ClaudeEpisode {
  requests: ClaudeRequest[]
  total: { tokens_in: number; tokens_out: number; cost_usd_list: number; requests: number }
}

export interface ClaudeMonth {
  requests: number
  automatic: number
  manual: number
  tokens_in: number
  tokens_out: number
  cost_usd_list: number
  resting_until?: string
}

export interface Settings {
  claude?: { automatic?: boolean; model?: string; ai_off?: boolean }
  storage?: { auto?: boolean; start?: number; target?: number; files?: "online" | "laptop"; phone_copies?: boolean }
  copyright?: { mark?: string }
  defaults?: { voice?: string; rate?: string; crisp?: boolean }
  /** best: the upload slot learned from views, per channel (What works), suggested in the Upload list */
  uploads?: { time?: string; best?: Record<string, { day: number; hour: number }> }
  review?: { words?: string[] }
  /** Captions (tools/captions.py): spoken = write down what people say in the clips; english = English captions
   * too; burn = where the subtitles are also burned into the picture. */
  /** auto_scan: look on Drive for new clips every 5 minutes by itself (on unless switched off; off: only Check Drive);
   * folder: the clips folder's name in the studio's own Google Drive (lib/clips-folder.ts) */
  clips?: { auto_scan?: boolean; folder?: string }
  captions?: { spoken?: boolean; english?: boolean; burn?: "both" | "shorts" | "none"; style?: "shorts" | "both" | "plain" }
  voices?: Record<string, string>
}

export interface FeedbackNote {
  id: string
  version: number
  channel: string
  kind: "long" | "short"
  at: number
  text: string
  by: string
  made: string
  done?: boolean
}

/** The free Tamil voices (samples in the link: voices/<id>.mp3, made by tools/voice_samples.py). */
/** My voice (myvoice/status.json, written by the laptop): the training and the usable model. */
export interface MyVoiceStatus {
  state?: "waiting" | "starting" | "preparing" | "training" | "done" | "failed" | "stopped"
  round?: number
  rounds?: number
  minutes?: number
  message?: string
  started?: string
  updated?: string
  laptop?: string
  hours_left?: number
  model?: { trained?: string; rounds?: number; minutes?: number }
  /** Takes with no voice in them (a muted or blocked microphone), found when training was asked for. */
  silent?: string[]
}

/** The recordings for My voice (myvoice/samples.json); the files are myvoice/samples/<name>. */
export interface VoiceSample { name: string; seconds: number; at: string; text?: string }

export const VOICES: { id: string; label: string; note: string }[] = [
  { id: "pallavi", label: "Pallavi", note: "woman, India" },
  { id: "valluvar", label: "Valluvar", note: "man, India" },
  { id: "saranya", label: "Saranya", note: "woman, Sri Lanka" },
  { id: "kumar", label: "Kumar", note: "man, Sri Lanka" },
  { id: "kani", label: "Kani", note: "woman, Malaysia" },
  { id: "surya", label: "Surya", note: "man, Malaysia" },
  { id: "venba", label: "Venba", note: "woman, Singapore" },
  { id: "anbu", label: "Anbu", note: "man, Singapore" },
  { id: "neerja", label: "Neerja", note: "woman, India, English" },
  { id: "prabhat", label: "Prabhat", note: "man, India, English" },
]
