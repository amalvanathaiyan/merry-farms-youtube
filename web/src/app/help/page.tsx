"use client"
/* Help: how to use Merry Frames Studio, in plain words, one topic per section (opened one at a time). */
import { ChevronDown } from "lucide-react"
import { SectionHeader } from "@/components/section-header"

const TOPICS: { title: string; body: React.ReactNode }[] = [
  {
    title: "How a video is made, start to finish",
    body: (
      <ol className="list-decimal space-y-1.5 pl-5">
        <li><b>Joy films</b> on the phone: long videos with the phone held sideways, Shorts upright. Nobody needs to speak.</li>
        <li><b>Joy uploads</b> the clips to Google Drive: Drive app (Merry Farms account) → Merry-Farms-Clips → the day&apos;s folder →
          <b> + → Upload</b>, chosen from the camera folder. Never share clips from WhatsApp or the gallery: that shrinks them.</li>
        <li>The laptop sees the new clips by itself within a few minutes. They appear under <b>Drive → Not used</b>.</li>
        <li>Press <b>New video</b>, tap the clips, choose the length, give it a name, press <b>Build video</b>. The laptop trims the
          clips by itself (keeps the moving and talking parts) and makes a quick <b>draft</b> for both channels (about a minute
          for a Short).</li>
        <li>Open the video, <b>Watch</b> the draft. To change it, use <b>Edit</b> → <b>Open the editor</b>, then <b>Save and build a draft</b>.</li>
        <li>Fill <b>Details</b> (titles, day, thumbnail, descriptions and tags: <b>Fill in automatically</b> does most of it).</li>
        <li>When it is right, press <b>Ready to upload</b>. The laptop makes the <b>full quality</b> once (1440p, steadied, cleaned)
          and the video waits in the <b>Upload list</b>, where you choose when it goes out.</li>
      </ol>
    ),
  },
  {
    title: "The menu",
    body: (
      <ul className="space-y-1.5">
        <li><b>Today</b>: what needs you now (videos to check, Claude answers to paste), whether the laptop is on, today&apos;s shots.</li>
        <li><b>Drive</b>: every clip Joy uploaded, by day: not used yet, in which video, or already on YouTube; with quality warnings.</li>
        <li><b>Videos</b>: every video and where it is: working on, ready, on YouTube.</li>
        <li><b>Upload</b>: finished videos waiting for YouTube, with their planned date and time.</li>
        <li><b>More</b>: this help, the shooting plan, storage, laptops, Claude, colours and text, installing the app, signing out.</li>
      </ul>
    ),
  },
  {
    title: "The editor",
    body: (
      <ul className="space-y-1.5">
        <li>It plays the real clip (a small copy). <b>Play piece</b> plays just the chosen piece; <b>−1 s</b> / <b>+1 s</b> move a little.</li>
        <li><b>Start here</b> and <b>End here</b> set the piece&apos;s start and end where the video is now. <b>Split here</b> cuts it in two.</li>
        <li>The strip under the player shows the pieces in order, as wide as they are long. Tap one to choose it; move it
          earlier or later, copy or remove it with the buttons above its settings. <b>+</b> adds a piece from another clip.</li>
        <li>For each piece: the Tamil <b>voice-over line</b> (<b>Hear it</b> plays it in a few seconds), <b>text on screen</b>,
          <b>speed</b> (slow motion to 4× fast) and how loud the clip&apos;s own sound is.</li>
        <li><b>Save</b> keeps the changes; <b>Save and build a draft</b> also asks the laptop for a new version to watch.</li>
      </ul>
    ),
  },
  {
    title: "Crisp picture and sound",
    body: (
      <ul className="space-y-1.5">
        <li><b>Make it crisp</b> (in Edit, on by default): shaky pieces are steadied, dark ones brightened and cleaned, everything
          sharpened a little; background noise is reduced and the clip&apos;s sound goes quiet while the voice speaks.</li>
        <li>Drafts are 720p so they are quick; the full quality (long videos at 1440p, which YouTube shows sharper) is made once,
          when you press <b>Ready to upload</b>.</li>
        <li><b>Trim again automatically</b> (in Edit) throws the pieces away and lets the laptop choose again, keeping titles and details.</li>
      </ul>
    ),
  },
  {
    title: "Editing a video",
    body: (
      <ul className="space-y-1.5">
        <li><b>Watch</b> shows the latest version for each channel (Merry Farms, NivaJoyNithin; long video and Short). Add a note at any
          moment as a reminder.</li>
        <li><b>Edit</b>: choose the voice and its speed; for each piece, which clip, from which second to which second, and the Tamil
          voice-over line. Empty line = the clip keeps its own sound. Under each line it shows how long the voice takes; if longer
          than the clip, the last picture is held.</li>
        <li><b>Details</b>: titles, the batch day (a badge on the thumbnail), one of three thumbnails, whether the long video starts
          with its best moment, the name strap, a description for each channel and tags. <b>Fill in automatically</b> writes the
          descriptions (with chapters and the copyright line) and tags from templates.</li>
        <li>Every change is only kept after <b>Save</b>; <b>Save and rebuild</b> makes a new version.</li>
      </ul>
    ),
  },
  {
    title: "Publishing to YouTube",
    body: (
      <ul className="space-y-1.5" id="publishing">
        <li>In the <b>Upload list</b>, give each ready video a time per channel (or <b>One a day</b>). A laptop sends it by itself once
          the full quality is made: private on YouTube until that time, then public. <b>Send to YouTube now</b> does it at once.</li>
        <li>Each upload gets the title (Tamil | English · நாள்), the description with the copyright line, the tags, the chosen
          thumbnail, Tamil captions, and the channel&apos;s playlist.</li>
        <li>Under <b>On YouTube</b>: the links, <b>Pause</b> (make private) and <b>Delete from YouTube</b>.</li>
        <li><b>Connecting the channels</b> (once, on the laptop): put the Google Cloud client file in place and run
          <b> tools\youtube.py connect merryfarms</b> and <b>… connect nivajoynithin</b>, signing in with each channel&apos;s Google
          account. Steps: docs\setup-youtube.md.</li>
        <li>Custom thumbnails need the channel to be phone-verified in YouTube Studio. YouTube allows about two videos a day on
          both channels for free.</li>
      </ul>
    ),
  },
  {
    title: "Claude (AI help)",
    body: (
      <ul className="space-y-1.5">
        <li>Claude is optional. A normal video needs none: the laptop picks the best part of each clip by itself.</li>
        <li>In <b>Edit</b>, <b>Suggest</b> asks Claude to write the Tamil lines, titles and descriptions from pictures of the clips and
          the facts you wrote. You check everything before it is used.</li>
        <li><b>Automatic</b> (More → Claude): the laptop asks Claude itself. Off: the app gives you a picture and a text to paste into
          claude.ai (free), and a box to paste the answer back.</li>
        <li>Every use is counted: per video and per month (More → Claude).</li>
      </ul>
    ),
  },
  {
    title: "The laptop",
    body: (
      <ul className="space-y-1.5">
        <li>Videos are made on a laptop, never on the phone. The header shows <b>Laptop on</b> or <b>Laptop off</b>.</li>
        <li>When no laptop is on, new work waits and starts by itself later. Nothing is lost.</li>
        <li>Any Windows laptop can do the work: run <b>tools\setup-laptop.ps1</b> on it once.</li>
      </ul>
    ),
  },
  {
    title: "Space and archiving",
    body: (
      <ul className="space-y-1.5">
        <li><b>More → Storage</b> shows the space used in Google Drive (free 15 GB), Supabase (free 1 GB) and the laptop.</li>
        <li><b>Archive</b> moves an old video (its clips, full-quality files and edit) to the laptop and frees Drive and Supabase. It
          can still be rebuilt.</li>
        <li><b>Automatic clean-up</b>: at 80% full, the laptop frees space down to 70%, oldest first, only from videos already on YouTube
          or archived.</li>
        <li>Clips moved out of Drive go to Drive&apos;s Trash: empty the Trash in the Drive app to really free the space.</li>
      </ul>
    ),
  },
  {
    title: "Protecting the videos (copyright and copying)",
    body: (
      <ul className="space-y-1.5">
        <li>Every video carries a small <b>© Merry Frames</b> mark in a corner for its whole length, and the channel&apos;s watermark from
          YouTube Studio. Descriptions end with the same notice.</li>
        <li>Keep the original clips (Drive, then the archive): their recording time proves the footage is yours if someone copies it.</li>
        <li>If someone re-uploads a video: YouTube Studio → <b>Copyright</b> → request a removal. Channels in the YouTube Partner
          Program also get the <b>Copyright Match</b> tool, which finds re-uploads by itself.</li>
        <li>To stay safe yourself: only your own footage, music from the YouTube Audio Library, and the app&apos;s voices and fonts
          (all licensed for YouTube).</li>
      </ul>
    ),
  },
  {
    title: "When something looks wrong",
    body: (
      <ul className="space-y-1.5">
        <li><b>Waiting for the laptop</b>: turn the laptop on; the work starts by itself.</li>
        <li><b>Problem</b> on a video: open it and press <b>Try again</b>. If it fails again, the message under the title says why.</li>
        <li><b>⚠ low resolution</b> on a clip: it was shared through another app. Ask Joy to upload it again from the camera folder.</li>
        <li><b>Claude is resting</b>: the Claude plan&apos;s limit was reached; it tries again by itself, or use the manual way.</li>
      </ul>
    ),
  },
]

export default function HelpPage() {
  return (
    <>
      <SectionHeader section="help" back={{ href: "/more", label: "More" }} />
      {TOPICS.map((t, i) => (
        <details key={t.title} open={i === 0} className="group rounded-2xl border-2 border-line bg-white">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 text-lg font-bold">
            {t.title}
            <ChevronDown className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="px-4 pb-4 leading-relaxed text-ink">{t.body}</div>
        </details>
      ))}
    </>
  )
}
