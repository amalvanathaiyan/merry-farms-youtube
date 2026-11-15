# Openings and endings (plan)

Planned 15 Nov 2026. Both channels get an opening and an ending in their own locked style; the editing command
joins them to every video automatically.

## Rules for both channels

| | Opening | Ending | Shorts |
|---|---|---|---|
| Length | **3 s**: longer openings make viewers leave | **10 s**: YouTube's end screen needs at least 5 s | No opening; a **1 s** badge at the end |
| Size | 1920×1080, 30 fps | 1920×1080, 30 fps | 1080×1920 |
| Layout | Full frame | Characters and words on the **left 40%**; the right side kept clear for YouTube's end-screen buttons (Subscribe, next video) | Badge in the lower middle |
| Sound | A short sound effect, the same every time | A gentle music bed that fades out | One soft sound |
| Join | Cut into the video | 0.3 s fade from the video | Cut |

**Ending words, both channels:**

> **நன்றி!**
> Thanks for watching
> மீண்டும் சந்திப்போம் · See you next time

"See you next time" fits whether videos go out daily or weekly, so it never needs changing.

**Watermark:** each channel's watermark is set once in YouTube Studio (Customization → Branding → Video watermark);
YouTube shows it on every video by itself, so it is not burned into the video files.

## Merry Farms (the locked Merry Egg and its app opening)

### Opening, 3 s

| Time | What happens | Sound |
|---|---|---|
| 0.0–0.3 | The cream field fades in; a soft grass line at the bottom | — |
| 0.3–0.9 | The Merry Egg drops in from the top and bounces twice (squash and stretch); its shadow grows | Two soft bounces |
| 0.9–1.3 | The three leaves unfurl around its base, one after another | Light rustle |
| 1.3–1.5 | The red comb pops up | Pop |
| 1.5–1.8 | The egg blinks and gives a little wiggle | — |
| 1.8–2.6 | "**Merry** **Farms**" (red, green) slides in beside the egg; the Tamil line fades in under it | A cluck |
| 2.6–3.0 | Hold, then cut to the video | — |

### Ending, 10 s

- Cream field background. The Merry Egg on the left, larger, on a loop: blinks, wiggles, leaves sway.
- Under it, the ending words above.
- Right side clear for end-screen buttons. Music fades over the last 2 s.

### Shorts badge, 1 s

The egg pops up in the lower middle with **@MerryFarms** under it (handle to be confirmed when the channel exists).

## NivaJoyNithin (the locked Joy and her chicks)

### Opening, 3 s

| Time | What happens | Sound |
|---|---|---|
| 0.0–0.3 | The warm glow fades in; the grass slides up | — |
| 0.3–0.8 | **Niva** hops in from the left (two small hops); her flower spins | Peep |
| 0.8–1.3 | **Nithin** hops in from the right; his comb wiggles, his tail flicks | Higher peep |
| 1.3–1.8 | **Joy** pops up between them (squash and stretch) and blinks | Cluck |
| 1.8–2.6 | The name appears one word at a time, each with a small hop from its bird: **Niva** (gold) → **Joy** (brown) → **Nithin** (red) | A soft pluck per word |
| 2.6–3.0 | The tagline fades in, then cut to the video | — |

### Ending, 10 s

- Warm field. The three on the left on a gentle loop: blinking at different moments, Niva's flower bobbing,
  Nithin's tail flicking, Joy bobbing.
- Under them, the ending words above. Right side clear for end-screen buttons. Music fades over the last 2 s.

### Shorts badge, 1 s

Joy and the chicks pop up in a small circle with **@NivaJoyNithin** under it.

## Sounds

Start with free sound effects and music from the YouTube Audio Library. Better later: Joy's own recordings of the
chicks and hens (the daily 20 s "farm sound" clip), so the peeps and clucks are the real birds.

## How they are made (₹0)

1. Each animation is an HTML page that animates the locked SVG drawings with CSS.
2. Chrome (already on the laptop), driven by the free puppeteer-core library, steps through the animation frame by
   frame and saves each frame.
3. ffmpeg joins the frames into MP4 and mixes in the sound.
4. Saved per channel: `MerryFarms/animations/` and `NivaJoyNithin/animations/` (`opening.mp4`, `ending.mp4`,
   `short-badge.mp4`); the HTML sources stay in git, the MP4s are rebuilt from them.

## Open question

- The Merry Farms banner's Tamil line says நாட்டுக்கோழி முட்டை · நாட்டுக்கோழி. The batch is Sonali and nothing is
  sold yet, so a journey line such as **எங்கள் பண்ணைப் பயணம் · Our farm journey** may fit better, in the banner and
  the opening alike.
