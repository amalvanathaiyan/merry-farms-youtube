/* Privacy policy (open to everyone, no sign-in): what Merry Frames Studio keeps, where, and what it does with
 * Google (YouTube and Drive) access. Linked from Google Cloud's consent screen (Branding → Privacy policy). */
import Link from "next/link"

export const metadata = { title: "Privacy · Merry Frames Studio" }

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-5 text-[15px] leading-relaxed">
      <h1 className="text-2xl font-bold">Privacy policy</h1>
      <p className="text-sm text-muted">Merry Frames Studio · last updated 17 November 2026</p>
      <p>
        Merry Frames Studio is a private video studio used by Merry Farms and the families and creators it invites. It turns their own
        clips into videos and publishes them to their own YouTube channels. It is not a public service and shows no advertising.
      </p>
      <h2 className="text-lg font-bold">What we keep</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Your sign-in: email address or username, and a password kept by our sign-in provider (Supabase), never readable by us.</li>
        <li>What you make in the studio: video edits, titles, descriptions, voice recordings, music choices, notes and settings.</li>
        <li>Small preview copies of your videos and pictures, so the family can watch drafts on their phones.</li>
      </ul>
      <p>The original clips stay in your own Google Drive; the finished videos are made on the studio&apos;s own laptop.</p>
      <h2 className="text-lg font-bold">Google access (YouTube and Drive)</h2>
      <p>When a channel owner presses <b>Connect</b>, Google asks them to allow the studio to:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li><b>YouTube</b>: upload the videos the owner marks ready, with their title, description, thumbnail, captions and playlist,
          and pause or remove them when asked. Nothing is uploaded or changed without the owner&apos;s action.</li>
        <li><b>Google Drive</b>: upload clips from the owner&apos;s phone into their own Drive folder, when they choose to.</li>
      </ul>
      <p>
        The access is kept only on the studio&apos;s laptop, encrypted for that laptop. It is not shared with anyone, not sold, not used for
        advertising and not used to train any AI. The use of information received from Google APIs adheres to the{" "}
        <a className="text-brand underline" href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>,
        including the Limited Use requirements. The owner can remove the access at any time in the studio (Channels → Disconnect)
        or in their Google account (myaccount.google.com/permissions).
      </p>
      <h2 className="text-lg font-bold">Where it is stored</h2>
      <p>Records and preview copies are stored with Supabase; the app itself runs on Vercel. Both keep it private to the studio.</p>
      <h2 className="text-lg font-bold">Removing your data</h2>
      <p>Ask us and we delete your sign-in and everything you made in the studio. Videos already on YouTube stay on your channel until you remove them there.</p>
      <h2 className="text-lg font-bold">Contact</h2>
      <p>merryfarms4u@gmail.com</p>
      <p><Link href="/" className="font-semibold text-brand underline">Merry Frames Studio</Link></p>
    </main>
  )
}
