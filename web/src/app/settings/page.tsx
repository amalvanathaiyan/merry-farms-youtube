import { redirect } from "next/navigation"

// Settings were split into Colours and text, Claude and Laptops (all on More).
export default function SettingsPage() {
  redirect("/more")
}
