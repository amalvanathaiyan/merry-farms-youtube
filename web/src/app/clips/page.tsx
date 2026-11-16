import { redirect } from "next/navigation"

// The clip check became the Drive page.
export default function ClipsPage() {
  redirect("/drive")
}
