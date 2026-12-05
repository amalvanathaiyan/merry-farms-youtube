/* Every place in the app, in one list: its address, picture, name and one line of help. The menu, the More page and
 * each page's header all read from here (the Farm For You pattern), so names and pictures never disagree. */
import {
  AudioLines, Bot, Building2, Images, Gauge, ListChecks, CalendarDays, KeyRound, CircleHelp, CloudUpload, Music, Settings2, Sparkles, Tv, Clapperboard, FolderOpen, HardDrive, LayoutGrid, Laptop, Palette, PlusCircle, Sun, TrendingUp, Upload, Youtube, type LucideIcon,
} from "lucide-react"

export type SectionKey =
  | "today" | "drive" | "videos" | "new" | "upload" | "more" | "plan" | "storage" | "laptops" | "claude" | "display" | "help" | "channels" | "music" | "add" | "settings" | "brand" | "tenants" | "usage" | "setup" | "account" | "youtube" | "insights" | "myvoice" | "library"

export interface Section {
  href: string
  title: string
  hint: string
  icon: LucideIcon
}

export const SECTIONS: Record<SectionKey, Section> = {
  today: { href: "/", title: "Today", hint: "What needs you now", icon: Sun },
  videos: { href: "/videos", title: "Videos", hint: "Every video and where it is", icon: Clapperboard },
  new: { href: "/new", title: "New video", hint: "Choose clips from Drive and build", icon: PlusCircle },
  upload: { href: "/uploads", title: "Upload list", hint: "Finished videos waiting for YouTube", icon: Upload },
  insights: { href: "/insights", title: "What works", hint: "Learned from your views: best day, time, length, titles", icon: TrendingUp },
  youtube: { href: "/youtube", title: "On YouTube", hint: "Every video on each channel: views, privacy, titles", icon: Youtube },
  more: { href: "/more", title: "More", hint: "Plan, storage, laptops, Claude, display", icon: LayoutGrid },
  plan: { href: "/plan", title: "Shooting plan", hint: "What to film each day", icon: CalendarDays },
  drive: { href: "/drive", title: "Clips", hint: "Every clip: from Drive, a laptop or uploaded here", icon: FolderOpen },
  storage: { href: "/storage", title: "Storage", hint: "Space used, what to clear, what to back up", icon: HardDrive },
  laptops: { href: "/laptops", title: "Laptops", hint: "The computers that make the videos", icon: Laptop },
  claude: { href: "/claude", title: "Claude", hint: "AI help: on or off, and how much is used", icon: Bot },
  display: { href: "/display", title: "Colours and text", hint: "Your colours and text size, on every device", icon: Palette },
  channels: { href: "/channels", title: "Channels", hint: "The YouTube channels videos go to", icon: Tv },
  add: { href: "/add", title: "Add clips", hint: "Upload to Google Drive, through the app or from a laptop", icon: CloudUpload },
  tenants: { href: "/tenants", title: "Tenants", hint: "Families and creators: applications, plans, people", icon: Building2 },
  library: { href: "/library", title: "Art library", hint: "Logos, animations and frames for studios' channels: only you give them", icon: Images },
  setup: { href: "/setup", title: "Setup checklist", hint: "The owner's setup steps, ticked as each one starts working", icon: ListChecks },
  usage: { href: "/usage", title: "Usage", hint: "Each studio's share of the free Supabase space", icon: Gauge },
  account: { href: "/account", title: "Password and sign-in", hint: "Your password, username and family logins", icon: KeyRound },
  settings: { href: "/settings", title: "Settings", hint: "Every choice the app and laptops use", icon: Settings2 },
  brand: { href: "/brand", title: "Art studio", hint: "Logos and animations, refined with Claude", icon: Sparkles },
  music: { href: "/music", title: "Music", hint: "Free background music for the videos", icon: Music },
  myvoice: { href: "/myvoice", title: "My voice", hint: "Train a voice model on your recordings: any voice-over in your voice", icon: AudioLines },
  help: { href: "/help", title: "Help", hint: "How to use Merry Frames, step by step", icon: CircleHelp },
}

/** The bottom menu (phones) and the left menu (computers): at most five. */
export const MAIN_MENU: SectionKey[] = ["today", "drive", "videos", "upload", "more"]

/** The big tiles on More. */
export const MORE_TILES: SectionKey[] = ["youtube", "insights", "myvoice", "help", "account", "settings", "channels", "music", "brand", "plan", "storage", "laptops", "claude", "display"]

/** Which main-menu item a page belongs to. */
export function menuOf(path: string): SectionKey {
  if (path === "/") return "today"
  if (path.startsWith("/drive") || path.startsWith("/clips")) return "drive"
  if (path.startsWith("/videos") || path.startsWith("/episodes") || path.startsWith("/new")) return "videos"
  if (path.startsWith("/uploads") || path.startsWith("/youtube") || path.startsWith("/insights")) return "upload"
  return "more"
}
