# Where things stand

Read this first in a new session, with README.md. Update it in the same commit as each change.

_Last updated: 30 Nov 2026_

## Channels

| Channel | State |
|---|---|
| Merry Farms | **Created 15 Nov 2026**, handle **@Merry-Farms**, on its own dedicated Google account (kept out of git). Art ready in `MerryFarms/brand/` (Merry Egg, LOCKED in the app repo). Still to do in YouTube Studio: upload the art, set the watermark, invite Joy (and the owner's own account) as Managers, verify with a phone number. |
| NivaJoyNithin | Existing family channel, **renamed** on 15 Nov 2026: name NivaJoyNithin, handle **@NivaJoyNithin** (was @joicevelankanni6485). Design **LOCKED** (`NivaJoyNithin/brand/BRAND.md`). Full art set built (`tools/build_njn_brand.py`); upload to YouTube Studio still to be confirmed. |
| Seithi Suvadu (studio client) | Tamil news channel, onboarding Dec 2026. **Art pack built 5 Dec 2026** (`SeithiSuvadu/`, `brand/BRAND.md`): tidy redraw of the owner's logo, channel picture, banner, corner badge, thumbnail frame, news-style opening (4 s) and ending (8 s) with sounds, Shorts badge, top and bottom frames with a typed headline. Samples in `SeithiSuvadu/samples/`. To give it: More → Art library, once his studio and channel exist. |

Joy is the mother, Niva her daughter, Nithin her son. Content: the farm's journey from the first chicks. No delivery,
ordering or selling for now.

## Done

- Portable tools in `resources/` (ffmpeg 8.1, faster-whisper, edge-tts); Tamil subtitles via ASS with complex shaping.
- Tamil AI voice test (Pallavi, Valluvar) in `episodes/000-voice-test/`.
- 30-day filming plan for Batch 1 (Sonali, arrived 7 Nov 2026): https://claude.ai/artifact/M5tAiqv6MNtz87UYJQKHEF
- Shooting sheet for Joy, 16–22 Nov, in Tamil, with Joy's Google Drive steps (days 10–16, family moments for NivaJoyNithin): https://claude.ai/artifact/9Rd6KKr62DaThyHfCjrNZb
- Feasibility study for the video app (₹0): https://claude.ai/artifact/9zZc5vqYHvqG7PXT8W79KN
- Private GitHub repo: amalvanathaiyan/merry-farms-youtube.

## Decided

- One shoot feeds both channels; each video is built twice with its own opening, ending and watermark.
- **App (16 Nov 2026, replaces "PWA on the laptop"): plan in `docs/app-plan.md`.** A PWA on **Vercel** where people do
  everything (shoot plan, pick clips from Drive, review or type the voice-over script, choose a voice, preview, feedback,
  approve and schedule); the **laptop is a background worker** (analysis, voice-over, editing, upload). Clips always
  travel by Drive; between the PWA and the laptop, **Supabase or Drive is kept open** behind one link layer (whichever
  proves easier). A normal video needs no AI; Claude only on request.
  **Any laptop (16 Nov 2026):** the worker installs and signs in on any Windows laptop; nothing lives only on one
  laptop; clips stay in Drive until the video is published. **Channel control from the PWA:** videos, banner,
  watermark, description, comments, stats yes; profile picture, name, handle, Managers only in YouTube Studio. **Free tools only:** scripts suggested by Claude Code in headless mode on the
  existing plan; voices from Azure Speech free tier, Google Cloud TTS free amount, Indic Parler-TTS and IndicF5 (laptop).
  ElevenLabs (Mandira) not used: its free plan has no commercial licence.
- **Filming (16 Nov 2026):** long videos in landscape, portrait clips become Shorts (the first feeder clip is a Short).
- **Approval (16 Nov 2026):** anyone on the PWA's sign-in list (owner, Joy, Nithin) can approve and publish; no separate roles.
- **LOCKED (15 Nov 2026): clips travel by a shared Google Drive folder.** All in the **Merry Farms Google account** (decided 15 Nov 2026): Joy adds
  that account to the Drive app on her phone and uploads the day's clips (Wi-Fi, original quality) into `Merry-Farms-Clips/dayNN`;
  Google Drive for desktop on the laptop, signed in to the same account, syncs it; the app sorts clips by recording time
  (no renaming) and clears each day's clips from Drive and its Trash once the video is published (changed 16 Nov 2026, so any laptop can rebuild until then), to stay under the free 15 GB.
- **Video upload (15 Nov 2026):** the Google Cloud project for the YouTube API is owned by the Merry Farms Google account.
- **Voice-over (15 Nov 2026):** Joy only films; nobody speaks on camera. The Tamil lines in each day's script are added as an AI voice-over by our tool (edge-tts) during editing; the owner fills the [bracketed] facts first. Family moments may keep the family's own voices.
- Admin sign-in for the owner and Joy (separate logins recommended); YouTube connected once per channel; tokens
  encrypted on the laptop, never in git; Google Cloud project in "In production".

## Next

**Owner's setup checklist: `docs/evening-checklist.md`** (Supabase SQL and sign-in, Vercel, password, Google
Cloud, connecting the channels, YouTube Studio).

1. **Openings and endings: BUILT 15 Nov 2026** (`tools/build_animations.cjs`, needs puppeteer-core in `resources/node`; HTML sources in each channel's `animations/`, MP4s rebuilt from them; sounds added 21 Nov 2026: `tools/sounds.py` makes them from scratch (no files to license) into each channel's `sounds/`, laid under the animations by make_video; the opening and ending can also go on a Short, upright over a blurred fill, chosen per video in Details). Planned in `docs/animations.md` (ending words for both: நன்றி! / Thanks for watching / See you next time). Merry Farms tagline: எங்கள் பண்ணைப் பயணம் · Our farm journey (banner rebuilt 15 Nov 2026).
2. **Render command BUILT 16 Nov 2026** (`tools/make_video.py`, phase 1 of `docs/app-plan.md`): `edit.json` → each channel's long video (opening + body + ending with fade) and Short, burned-in Tamil subtitles plus `.srt` for captions, loudness −14 LUFS, thumbnails from the channel frames, `--preview` 720p copies. First episode: `episodes/20261116-feeder/` (Joy's portrait feeder clip as a Short; the voice line is a placeholder to review). Shorts badges BUILT 16 Nov 2026 (`node tools/build_animations.cjs mf-badge njn-badge`), added to every Short automatically. Voices still via edge-tts until the Azure free key is set up.
3. **Laptop worker STARTED 16 Nov 2026** (phase 2): `tools/worker.py` (setup / run / once / job / status) with
   `tools/link.py` (the link layer; folder link built: Drive for desktop's `Merry-Farms-App`, Supabase/Drive API
   later) and `tools/clips.py` (finds clips on any laptop as `drive:<day>/<file>`, checks resolution, bitrate,
   recording time, orientation, brightness). Jobs built: `scan`, `build` (previews, subtitles, thumbnails to the link).
   Also built (16 Nov 2026): `analyse` (tools/analyse.py: scenes, movement, dark/shaky, speech, pictures, best
   stretch), `suggest` and `answer` (tools/suggest.py: Claude automatic via lean `claude -p`, about 7,000 tokens and
   13 s a request, or manual pack prompt.txt + sheet.jpg for claude.ai; the answer becomes
   `episodes/<id>/suggestion.json`, never the edit directly), the usage meter (`episodes/<id>/claude.json`,
   `claude-usage.json`), `worker.py install` (starts at sign-in, keeps the laptop awake during jobs) and
   `tools/setup-laptop.ps1` (any laptop, one step). Tested with a test link folder; the real link folder is not
   set up yet. **Phase 2 done.**
4. **PWA STARTED 16 Nov 2026** (phase 3, `web/`, Next.js 16 + Tailwind like Farm For You; see `web/README.md`):
   home, clips (with checks), new video, video page (clip pictures, Claude suggest automatic/manual with paste-back
   and usage meter, script editor with voice-length check, build, previews per channel, notes at a moment,
   thumbnails), plan, settings (Claude automatic/model/AI off, monthly use, laptops). Works today in **local mode**
   (on a laptop, against the worker's link folder; tested end to end with the test worker: build v2 from the app,
   manual Claude answer pasted in the app). `npm run build` passes. **Still in phase 3:** the Supabase link for the
   worker, Supabase project "Merry Farms Studio" (created 16 Nov 2026, https://cwgjwbhjlxnlbhmyqlnn.supabase.co, org "Merry Farms Studio"; schema run, owner + worker members; email sign-in; locked when signed out: checked), Vercel project (root `web`), plan.json from the 30-day plan,
   "Ask Claude" to apply notes. Then publishing (phase 4).
   **Redesigned 16 Nov 2026 (blue, simpler):** four tabs: Videos (list with picture, status, next step), + New
   (1. choose clips by picture, 2. name, Build: the laptop makes a plain edit itself, no AI), Upload list (videos
   marked "Ready to upload"; uploading is phase 4), More (plan, clip check, settings, laptops, Claude use). A video:
   steps Build → Check and edit → Ready to upload; tabs Watch / Edit (voice, pieces, Claude) / Details (titles,
   descriptions, tags); one main action at the bottom. **Colours:** six calm palettes (Slate Teal default, Farm Red,
   Deep Forest, Indigo Ink, Aubergine, Olive & Brass) under Settings → Colours, chosen per phone.
   **App renamed "Merry Frames Studio" (16 Nov 2026)**; film-strip icon around the locked Merry Egg (`web/brand/`).
   Farm For You's UX rules applied: one menu definition (`web/src/lib/sections.ts`), main menu Today · Drive · Videos ·
   Upload · More (bottom bar on phones, left menu on computers, counts), a header band with picture + help line and
   picture+word tabs on every page, big More tiles, messages after every action, Help page, Colours and text (larger
   text), Install the app. Drive page: every clip with what happened to it. Storage page: Drive / Supabase / laptop
   space, clearing for videos on YouTube, archive to the laptop, automatic clean-up at 80 % (down to 70 %, only videos
   on YouTube or archived). Upload list: planned date and time per channel, "one a day". Every video carries a small
   "© <year> Merry Frames" mark; descriptions will end with the copyright notice (added at upload). Worker 0.3: storage,
   clear, archive jobs; clips found in the archive when no longer in Drive. Worker: clip pictures in the clip check; build without an
   edit makes a plain one.

## Where the app is (17 Nov 2026)

Merry Frames Studio (`web/`, PWA) + laptop worker (`tools/worker.py` 0.7, starts at Windows sign-in on Amal-PC via a
Startup shortcut) + Supabase "Merry Farms Studio" (email sign-in). All pushed to GitHub (main).

Built and tested: Farm For You-style menus (Today · Drive · Videos · Upload · More), Help, six colour palettes, larger
text, Tamil/English (follows each person), Drive library, storage with archive and automatic clean-up, automatic
trim (`tools/autotrim.py`), crisp picture and sound, quick 720p drafts + full quality when marked ready, YouTube
packaging (hook, name strap, chapters, three thumbnails with day badge, descriptions/tags from templates), the editor
(real clips via 360p copies, Start/End/Split here, hear a line, text on screen, speed), eight free Tamil voices with
samples, Claude suggestions automatic or by hand with a usage meter, © Merry Frames mark, shooting plan days 10–16
(`docs/plans/`), a plan day's lines filled into the first edit without AI.

Added 17 Nov (later): the app is generic. **Any number of YouTube channels** (`channels.json`, More → Channels; each
video picks its channels; a new channel needs no art). **Clips from several places**: Google Drive (default), Clips →
Add videos from this device (original files, up to 50 MB each), a laptop's `Videos\Merry Frames Inbox` folder, and a
local library on laptops without Drive. **Background music**: More → Music (or a laptop's `Music\Merry Frames Music`
folder), chosen per video in Details, dipping under the voice. **Help in Tamil and English**; editor and Upload
buttons in Tamil. Worker 0.9.

Then: **recorded voice-over** in the editor (while the piece plays), a voice choice per piece (app voice, my
recording, none), **frame-by-frame** trimming (timecode, scrubber, keys), a **track view** (pictures, original sound,
voice, music) and a **sound mix** per video; **free music catalogue** (Openverse, CC0/CC BY only, credits added to
descriptions); **content review** after every draft (sensitive words, flashing, background sound, children; Claude
too in automatic mode) that must be checked before Ready to upload; **Add clips** page with direct upload to Google
Drive (needs `docs/setup-drive-upload.md`); NivaJoyNithin art v6.

Later on 17 Nov: Settings page; Channels test/connect/disconnect per laptop; Art studio (gallery + Claude
refinements with preview); videos from photos and parts of several clips; transitions (cut, crossfade, through
black, slide); recorded voice written down as subtitles on the laptop (faster-whisper); undo/redo in the editor;
Help updated; music now mixed in its own pass (a sound gap found in an end-to-end test). Plan for one name:
`docs/rename-plan.md` (not done yet). Owner's setup (Vercel, Google Cloud, connect channels) planned for this evening.

Evening of 17 Nov: tenants and Family ID sign-in, laptop-first storage, daily backup, Shorts maker, share from the
phone's gallery, smarter automatic trimming. Then **captions** (`tools/captions.py`): the laptop writes down what
people say in each piece (Tamil) and English (whisper's translation, also of the voice-over), the family corrects
them in the editor ("Words said in this clip", "In English"), every upload carries a Tamil and an English caption
track, and Settings → Captions chooses where subtitles are burned in. Listening is slow (about 10 s per second of
speech on Amal-PC), so drafts don't wait: a captions job runs right after a draft, and the full-quality build always
listens first. The caption files sent to YouTube are now timed to the whole video (they were early by the hook and
opening). And the portal's **Usage** page (`tools/usage.py`, More → Usage, a warning on Today at 70%): each studio's
share of the free Supabase space, measured once a day. Then **More → Setup checklist**: tonight's steps checked live from the app
(database rules, sign-in switch, online address, password and username, Google clients, connected channels, first
upload), with tick boxes for what an app cannot see.

**Editor, stronger (17 Nov, step 1 of 4):** the editor opens on the **whole video**, played in the browser straight
from the edit (pieces back to back from the small copies, transitions, voices, recordings, music dipping under the
voice, text on screen, subtitles), with no build. Under it a **timeline** to scale: play head, zoom, tracks for
pictures (held last frames striped), voice, text/subtitles and music; drag a piece to reorder, drag the chosen
piece's edges to trim. "Voice all lines" asks the laptop to voice every line once (worker `voice_all`,
`episodes/<id>/voice/index.json`). The per-piece frame-by-frame player stays as the second tab. Step 2 done: **texts on screen**, as many per
piece as wanted, each a label, title (pops in), name strap or plain text, at the top, middle or bottom, white or
yellow, small/medium/large, from N seconds for N seconds ("Now" takes the play head); shown in the preview exactly as
the builder draws them, and tappable on the timeline. Fixed on the way: drafts (720p) placed subtitles and texts
higher than the final video; they now share the full-size layout. Step 3 done: **look** per piece: ready-made colours (vivid, warm, cool, brighter, soft, black and white) and
sliders (brightness, contrast, colour, warmth), "use on every piece"; **framing** by dragging a frame and zooming,
still or a slow zoom and pan from a start framing to an end framing; **hold the last picture** 0.5–5 s. Preview and
draft match. Step 4 done: **sound** per piece: the
clip's own sound fades in/out, the voice moved earlier or later in its piece ("Now" takes the play head), and the
music under each piece (the video's, none, or another track; pieces in a row share one stretch that fades at its
edges), all shown on the timeline and heard in the preview. Then **editing tools** in the whole-video view: split
and slow motion at the play head, copy, remove; select several pieces (Ctrl/Shift+click, or "Select several" on a
phone) and change transition, speed, clip sound, music or look on all of them; copy and paste a piece's style; saved
styles by name for every video (`styles.json`); keys for all of it (`lib/edit-ops.ts`, `components/editor/edit-bar.tsx`).

Built, not yet tried against YouTube: publishing (`tools/youtube.py`, worker publish/unpublish/remove, automatic
sending of ready videos with a time). Needs `docs/setup-youtube.md` first.

## Next

1. **Owner:** Google sign-in client for Drive upload (`docs/setup-drive-upload.md`), with the YouTube setup.
   **Owner:** Vercel project `merry-frames-studio` (root `web`, the two Supabase keys), add its address to Supabase
   Redirect URLs; then the app works on any phone.
2. **Owner:** YouTube API + connect both channels (`docs/setup-youtube.md`); then try one real upload together.
3. **Sign-in the Farm For You way: built** (email or username + password, Family ID + password made by the owner,
   forgot password; email code kept as a fallback). Needs the two SQL files and one switch (docs/setup-supabase.md).
4. Add a few free tracks (YouTube Audio Library, "No attribution required") in More → Music; the next shooting plan
   (days 17+) when the sheet for the following week exists.

## Waiting on people

- **Supabase project "Merry Farms Studio" + Vercel project `merry-farms-studio`** (root `web`): steps in `docs/setup-supabase.md`.

- Google Drive setup for clips: **working 16 Nov 2026**. Laptop path `G:\My Drive\Merry-Farms-Clips`. First upload (`20261116/feeder_set_up_20261116.mp4`) arrived but is **not original quality** (480×1040, ~1 Mbps, no recording time in the file), so it was likely shared through another app. Joy must upload from the Drive app's **+ → Upload**, picking clips from the camera folder, without renaming. Day folders may be named by date (`20261116`) or `dayNN`.

- Merry Farms channel: upload art, watermark, Managers, phone verification (steps in the feasibility study).
- Upload the NivaJoyNithin art in YouTube Studio.
- Voice accounts: Azure free account; billing on for the Merry Farms Cloud project (Google TTS free amount, ₹0 budget alert); Hugging Face account accepting the AI4Bharat terms.

## Sign up and separate studio logins (19 Nov 2026)

- **Sign up** on the sign-in screen (`/signup`, open without sign-in): a login plus the person's own studio straight
  away, as a trial on the Free plan (`web/supabase/2026-11-19-sign-up.sql`, function `create_my_studio`: one studio
  per login; writes `t/<id>/studio.json`, an empty channel list and `signups/<id>.json` for the portal). The laptop
  serves new sign-ups at once (`tools/tenants.py served`); the Tenants page adds them to `tenants.json` (badge
  "signed up"), where the portal changes the plan, pauses or ends them.
- **Adding a tenant or a person by hand** can now make their login (a first password), so they sign in as themselves
  and see only their studio.
- Plans apply: videos a month (New video), channels (Channels page), Claude (laptop), status line on every page
  (review / paused / ended), "Your plan" on More → Password and sign-in. A new studio no longer shows Merry Farms
  and NivaJoyNithin as its channels.
- Worker 1.3: each studio's YouTube logins are kept in its own folder (`MerryFarmsWorker/tenants/<id>/youtube`), and
  the laptop's status tells each studio only about its own clip folder and channels.
- **Owner:** run `2026-11-19-sign-up.sql` in Supabase; check Authentication → "Allow new users to sign up" is on.

## Each studio on its own laptop and its own Drive (30 Nov 2026, worker 3.16)

Found when the first outside studio signed up (29 Nov): the device upload was hidden under "small videos", Drive upload
sent their clips into *their* Drive where no laptop looked, and the worker could only be set up from the private repo
with the platform's worker password. Decided: **each studio's worker runs on the studio's own laptop, clips go to the
studio's own Google Drive (optional), adding from the device works for everyone.**

- **Add clips:** "From this phone or laptop" first and main for every studio (any size, pieces through Supabase,
  `web/src/lib/send-clip.ts`; also the gallery Share page, no 50 MB limit any more); "Google Drive (if you use it)"
  second. Warns when the studio's laptop is off or not set up.
- **The studio's own Drive folder:** Settings → Clips → "Clips folder in your Google Drive" (`settings.json` →
  `clips.folder`, default **Merry Frames Clips**; tenant #1 keeps Merry-Farms-Clips; `web/src/lib/clips-folder.ts`).
  Upload to my Google Drive asks Google only for **drive.file** (files the app makes: not restricted, no paid review);
  tenant #1 keeps full Drive access for its hand-made folder. The Google client id reaches studios without a portal
  laptop through `t/<id>/google-client.json` (written daily by a portal laptop, `tenants.share_google_client`).
- **One-click laptop setup:** More → Laptops → choose "Google Drive yes/no" → **Download the setup file**
  (`Merry Frames setup.cmd`, made in the browser for this studio and login). It fetches `web/public/worker/install.ps1`,
  which asks for the person's own app password, downloads the worker from `/api/worker/code` (signed-in only; the zip
  `web/worker/worker.zip` is made by **`tools/pack_worker.py`: run it after every worker change, same commit**),
  installs Google Drive for desktop with winget if chosen and waits for the sign-in, makes the clips folder (My
  Drive\<folder>, or Videos\<folder> without Drive), then runs `tools/setup-laptop.ps1 -Tenant -Email` (Python and
  ffmpeg only; no Git/Node on a studio laptop) and starts the worker at every sign-in. Running the file again updates.
  Installs into `%LOCALAPPDATA%\MerryFramesStudio\app`. Windows shows "Windows protected your PC" once (no paid
  code signing).
- **Worker 3.16:** a studio's own laptop finds the clips folder by the studio's name in any `X:\My Drive`, else
  `Videos\<name>` (or `--clips-dir`); marks `t/<id>/own-laptop.json`, and portal laptops then stop serving that studio
  (`tenants.served`). The Laptops page shows where each laptop's clips are.
- **Simpler still (30 Nov, worker 3.17):** outside studios get **no in-app Google sign-in**: the Drive card on Add
  clips (and the Share page) shows the Google Drive app steps instead (phone → My Drive → clips folder → + → Upload;
  their laptop's Google Drive for desktop syncs it), so nothing per studio in Google Cloud (no drive.file, no test
  users). Merry Farms keeps "Upload to my Google Drive". **Big files on the studio's laptop by default** for outside
  studios (Settings → Where big files are kept; tenant #1 stays online unless chosen): drafts stay on the laptop with a
  360p copy online; the editor's clip copies (already 360p) now always go online while phone copies are on, so
  editing on a phone keeps working (before, laptop mode kept them on the laptop only).
- **Editing:** always in the app, on any phone or browser; the studio's laptop only makes things (drafts, voices,
  final video, upload) and work waits until it is on.
- **Not done yet:** the worker does not update itself (run the setup file again); a pairing code instead of the
  password; Mac laptops; YouTube publishing from a studio's own laptop still needs the Google client file there and
  Google's review of the app (and the shared 10,000 units/day YouTube allowance, about 6 uploads a day in total).

## Art library: logos, animations and frames given by Merry Frames (5 Dec 2026, worker 3.18)

- A **pack** is a folder with `pack.json` (first: `SeithiSuvadu/`, built by `tools/build_ss_brand.py` and
  `tools/sounds.py SeithiSuvadu`): parts **logo** (picture, banner, corner badge, thumbnail frame), **animations**
  (opening, ending, Shorts badge, their sounds) and **frames** (top and bottom bands, `frames/bands.json`).
- **Only Merry Frames' admins give art** (More → **Art library**, portal admins only): pack → studio → channel → which
  parts; take a part away and it goes from the studio too. Grants live in `art-grants.json` at the top of the link,
  which studios cannot read or write. A portal laptop (`tools/artlib.py`) lists the packs (`art-library.json`,
  previews in `library/`) and copies each studio exactly its given parts to `t/<id>/given-art/<pack>/` with
  `art-given.json`, once a day and at once via an `art_deliver` job when an admin gives or takes away.
- The studio's laptop downloads its channels' parts to `<home>/art/<channel>/` and make_video reads **only those**
  (`MF_ART_DIRS`): a studio channel given nothing gets no opening, ending, logo or frames, even if its folder names a
  pack; tenant #1 keeps its own folders. A given pack's colours are used when the channel has none of its own.
- Studios see on **Channels** what each channel has, and **ask** ("Ask Merry Frames for these", with a note):
  `art-request.json` in their space; requests are listed first in the Art library and answered when given.
- **Frames** (`make_video.with_bands`): long videos are fitted between the bands (nothing hidden, sides filled with a
  blurred copy); Shorts get the bands over the picture; the video's **headline**, typed in the editor (Top and bottom
  frames, shown only when a channel of the video has frames), is written in the band. Logo and frames panels in the
  editor show only when the studio's channel was given them.

## Download for YouTube, and the new-studio guide (5 Dec 2026, worker 3.19)

- **Download for YouTube** (a video's Watch tab, once the full quality is made): each finished video and its
  thumbnail, downloaded from the laptop that made it (hard-linked into the file server's folder, `?dl=1` saves it;
  big files never go online), with the title, description and tags to copy into YouTube Studio (a studio's text
  without Merry Frames' footer). Works in the app opened on that laptop; elsewhere it says which laptop has them.
- **Help → Start here**: sign-up → install the app → add the channel → ask for art → set up the laptop → add clips →
  first video → upload by hand; and **Uploading by the laptop: your own Google Cloud** (project, YouTube Data API v3,
  consent screen External + test user, upload and force-ssl scopes, Desktop client JSON into Downloads, Connect,
  Publish app to stop the 7-day sign-out). Google's videos.insert page (checked 5 Dec 2026) gives each project a
  dedicated upload quota of about 100 uploads a day and no longer mentions the private lock for unaudited projects.
- A studio does **not** need Claude: the free plan uses the manual way (paste into claude.ai) or plain editing.

## More Merry Frames laptops with the setup file (5 Dec 2026, worker 3.20)

- More → Laptops → **Add another Merry Frames laptop** (folded; the same setup file as a studio's, with tenant
  `merryframes`): any Windows laptop signed in with a Merry Frames login. It works **only for Merry Frames**
  (`tenants.served`: a laptop with a tenant in its settings serves only that one); studios, the art library, backups,
  Google client sharing and the Art studio stay on the **project laptop** (`worker.PROJECT`: the git clone). It never
  takes `art` or `art_deliver` jobs, nor uploads while none of Merry Frames' channels is connected on it.
- The channels' art reaches it through the link: the project laptop shares each Merry Frames channel folder's
  animations, sounds, pictures and frames as `own-art/<folder>/` + `own-art.json` once a day (`artlib.share_own`);
  the other laptop downloads what changed into its app folder (`artlib.fetch_own`).
- To upload from it: the Google Cloud client file into its Downloads and Connect there; until then the project laptop
  uploads.

## YouTube uploads with Merry Frames' Google Cloud, per studio (5 Dec 2026, worker 3.21)

- Tenants → each studio → **YouTube uploads with Merry Frames' Google Cloud** (off by default). Switches live in
  `youtube-grants.json` (top of the link). The project laptop (`tools/ytaccess.py`, daily and at once via a
  `yt_access` job) puts the client into a switched-on studio's space (`youtube-access.json`, and the public
  `google-client.json` for the app's Connect button) and deletes both when switched off; the laptop working for the
  studio keeps a copy (`granted-client.json`) only while it is on.
- Which client a studio uses (`youtube.use_clients`): its own client file first (from Downloads, installed only on the
  studio's own laptop), then the granted one, else none. A portal laptop no longer uses Merry Frames' client for a
  studio that is not switched on (before, any studio served by the portal laptop could connect with it).
  `share_google_client` (public id to every studio) is replaced by this.
- Still the admin's step: add the studio's channel Google account as a test user in Google Cloud while the app is in
  Testing. Their uploads share the project's daily uploads.

## Studios independent of the owner and the project laptop (5 Dec 2026, worker 3.22)

- **Sign-ups without waiting:** Tenants → "Approve new sign-ups automatically" (`signup-policy.json`); the sign-up
  function then starts a new studio as a trial. **Needs `web/supabase/2026-12-05-independent-studios.sql` run once**
  (owner step). The same SQL stops a studio from writing what the portal decides for it (studio.json: status and
  plan; art-given.json, given-art/; youtube-access.json, google-client.json): before, an owner could edit its plan.
- **Self-updating laptops:** a laptop set up with the setup file checks `<app>/worker/version.txt` hourly between
  jobs (written by `tools/pack_worker.py`), downloads `/api/worker/code` with its sign-in, unpacks it over the app
  folder and restarts. Laptops installed before 3.22 need the setup file run once more.
- **Grants without the project laptop:** giving art (Art library) or switching on YouTube uploads (Tenants) is done
  by the admin's app at once (`web/src/lib/art-give.ts`: copies `library/<pack>/…`, which the project laptop now puts
  online with each pack, and `youtube-client-shared.json`); the project laptop's jobs remain the safety net.
- What a studio does need from Merry Frames: nothing day to day. Optional: art (asked on Channels, given by an admin),
  uploads with Merry Frames' Google Cloud (or its own project), a bigger plan.

## Three plans, extras, and no laptop anyone depends on (5 Dec 2026, worker 3.23)

- **Plans** (docs/tenant-plans.md, Tenants → Plans): Starter (free), Studio, Pro: channels, videos a month, online
  space (MB of the free Supabase space), Claude, art included, YouTube uploads with Merry Frames' Google Cloud,
  support, price (to be set). Saved once into tenants.json (v 2) the first time an admin opens Tenants.
- **Extras** per studio (its card → What it gets): more videos, channels, online space, Claude, with a note; studio.json
  carries plan + extras (`effectivePlan`), plus plan_id and extras. Art and YouTube uploads: any studio, any plan.
- **No studio relies on Merry Frames' laptops**: `tenants.served` = the studio's own laptop only; Merry Frames'
  laptops serve only Merry Frames. **Merry Frames relies on no single laptop**: the daily backup and usage run on
  any Merry Frames laptop (the first on each day), a new one fetches the Google Cloud client by itself
  (`youtube-client-shared.json`), and grants are made from the app. Still tied to the laptop with the project:
  making new art (Art studio, art packs) and My voice training/models.
- Usage page: each studio's space against its plan.

## My voice on any laptop (5 Dec 2026, worker 3.24)

- **Install anywhere:** `tools/setup_myvoice.py` no longer needs git (Applio 3.7.1 and SAM 2 come as pinned GitHub
  zips; downloads with urllib). From the app: My voice → **Install on <laptop>** (a `voice_setup` job only that
  laptop takes, with progress); or the setup file's **Also install My voice**. Laptops report `myvoice` in their
  heartbeat.
- **Models in Google Drive:** each save while training copies model.pth/.index/.json to
  `My Drive/Merry-Frames-Voices/<studio>/<voice>/` (next to the studio's clips folder); any laptop of the studio with
  My voice and Google Drive takes a newer one before using it (`myvoice.pull_model`); voices trained earlier go to
  Drive the first time they are used. Never online (Supabase). Without Google Drive a model stays on its laptop.
  Training itself continues where it stopped only on the same laptop (another laptop starts the rounds again).

## To do (decided 19 Nov 2026)

- **Free offline translation: IndicTrans2** (AI4Bharat, MIT; 200M distilled models en→indic and indic→en, gated on
  Hugging Face: share contact details). Needs a Hugging Face read token kept only on the laptop and the owner's OK to
  install PyTorch (~1 GB). Then: "Translate to Tamil / English" on every line box, and English captions translated
  from the written lines instead of listened. Until then translation goes through Claude (Edit tab → Translate the
  lines: the subscription on a laptop with Claude Code, or copy-paste into claude.ai).
- **Voice cloning (20 Nov 2026): My voice is built with RVC** (More → My voice; worker 3.0, tools/myvoice.py and
  tools/rvc_runner.py). Licences checked: Applio 3.7.1 (MIT, terms: own voice or with permission, commercial use
  allowed), its HiFi-GAN 40k base (MIT tag, trained on VCTK, CC BY 4.0: credited on the page), ContentVec (MIT), FCPE
  pitch (MIT, weights bundled with torchfcpe; RMVPE and crepe not used). Installed outside git: resources/applio
  (tag 3.7.1) and resources/rvc (its own Python: torch 2.11 CPU, Applio's engine requirements without the GPU parts).
  Measured on Amal-PC: training ≈ 3 min per minute of voice per round (10 min of voice ≈ 30 min a round; 30 rounds
  ≈ 15 h, in the background at low priority, saved every 5 rounds, continued after a restart); converting a video's
  lines adds ≈ 3–4 min to a build. RVC changes a voice, it does not read text: "Sound like me" turns the Edge app
  voice lines (or recordings by others) into the trained voice. Several voices per studio (worker 3.3): More → My
  voice lists them, Add a voice (a name and that person's consent), one page per voice, Rename, Delete this voice
  (recordings, status, model and Applio's files removed); one trains at a time per laptop, the next waits its turn;
  a video's Edit tab has "Whose voice" and the editor's "In my voice" uses it. The first voice stays where the single
  voice was (myvoice/), others are myvoice/v/<id>/ (web/src/lib/voices.ts, tools/myvoice.py). **IndicF5 still on hold** (code has no licence,
  weights gated with conditions not visible, training data partly non-commercial-unknown): the owner reads the gated
  conditions on huggingface.co/ai4bharat/IndicF5 before it is considered as the text-to-speech step.
- **Decide:** keep the Edge read-aloud voices (free, terms for published videos unclear) or publish with recorded voices only.
- Done 20 Nov 2026: clip bin (Clips → pick → Delete; Bin tab, 30 days, then Drive's Trash; never a clip a video still being worked on uses) and exact word timing (tools/wordtime.py). English versions done too (Details → English version: a copy with the English lines, an English voice Neerja or Prabhat or a trained voice, English title and subtitles, marked English on YouTube). **Thumbnail cut-out: done with SAM 2** (21 Nov): Details → Cut-out thumbnail, tap the subject on one of the three pictures; the build lifts it out with Meta's SAM 2 (code and checkpoints Apache 2.0, free; resources/sam2 pinned at 2b90b9f, sam2.1_hiera_tiny, run in resources/rvc; tools/sam_runner.py) and shows it big with a white outline over the blurred picture; a tap on the floor or background gives the usual thumbnail. OpenCV GrabCut (no model) was tried first and cut floor patches on brooder footage; the paid or unclearly licensed removers (BRIA RMBG, U-2-Net, IS-Net, BiRefNet weights) were not used.

## Owner's to-do (21 Nov 2026, to do later; everything else is built and tested)

1. **My voice:** More → My voice → My voice: finish ~10 min of reading (1 take so far), Train my voice (Good, ~15 h
   overnight), then Hear it in my voice. Add Joy's voice the same way if she wants one.
2. **One real video end to end:** cut-out thumbnail (tap a chick near the camera), word-by-word captions on the Short,
   Sound like me once trained; approve Merry Farms only; upload; check the "altered or synthetic" label on YouTube.
3. **Its English version:** check the English lines (translate with Claude if rough), build, upload.
4. **What to film next** (What works): add one idea to the shooting plan.
5. **Decide:** keep the Edge app voices for published videos, or not.
6. **IndicF5:** paste its access conditions (huggingface.co/ai4bharat/IndicF5; never a token) to judge the licence.
7. **IndicTrans2:** a free Hugging Face read token, kept on the laptop only, for free offline translation.
8. **Housekeeping:** run `web/supabase/2026-11-19-sign-up.sql` if not done and try one sign-up; profile pictures on both
   channels; Joy tries Add videos; clear old drafts and clips with the bins.
9. **Then tell Claude** what looks or sounds off on real videos (voice, caption timing, English, cut-out): next fixes.
