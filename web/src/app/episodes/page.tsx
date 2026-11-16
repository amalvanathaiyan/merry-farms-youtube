import { redirect } from "next/navigation"

// The list of videos lives at /videos.
export default function EpisodesPage() {
  redirect("/videos")
}
