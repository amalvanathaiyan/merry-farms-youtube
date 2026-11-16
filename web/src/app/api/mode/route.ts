/* Which link this app uses: "local" when it runs on a laptop with LINK_FOLDER set, else "supabase". */
import { linkFolder } from "@/lib/local-folder"

export function GET() {
  return Response.json({ link: linkFolder() ? "local" : "supabase" })
}
