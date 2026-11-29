# Part 1 — test clips in Flow (free credits)

Purpose: before planning all 30 shots, use the free daily Flow credits (50 a day, refreshing at 2:31 PM) to check that the characters stay the same between clips, that they speak **Tamil** in voices that suit them, and that the lips match. The full story is in [story.md](story.md); the character sheets are in [characters/](../../characters/README.md).

**The whole video is in Tamil.** Every spoken word is Tamil with a rural Tamil Nadu accent. No English, no subtitles.

## Credit plan for one day (50 credits)

All tests run on **Omni 1.2 Flash at 360p: 8 credits a clip**. It is the cheapest option, it allows two speaking characters, and 360p is enough to judge the language, the voices and the lip-sync. The looks were already proven at 720p by clip A, try 1.

| Step | Clip | Cost | Left |
| --- | --- | --- | --- |
| 1 | A at 360p | 8 | 42 |
| 2 | B at 360p | 8 | 34 |
| 3 | One retry of whichever failed (if needed) | 8 | 26 |
| 4 | The best one again at 720p, only if both passed | 24 | 2 |

Rules that save credits:

- **Never press go without seeing the cost.** If the chat panel names anything other than Omni 1.2 Flash, 360p, 1 video, 8 credits, stop and correct it.
- **Change one thing per retry**, and write down what changed in the Results table.
- **Two failed tries of the same clip → stop** and bring the clips to Claude rather than guessing again.
- Veo 3.1 Fast (20 credits) is not used: it allows only one voiced character and costs more than twice as much.

## Before the first clip (free)

1. labs.google/flow, signed in as the channel account → open **The Rooster - Part1 - Test**.
2. **Characters** (left menu) → open **Paati**. If she has a voice or audio setting, check it: a young or English-sounding voice there is probably why try 1 sounded wrong. Remove it, or set its description to: *an old Tamil village grandmother, about 65, slightly husky, warm, unhurried, rural Tamil accent*. Do the same for **Rani**: *a warm, bossy Tamil village mother, clearly younger and brighter than Paati*.
3. In the right-hand chat panel, start a **new session** so the earlier English clip does not steer it.

## How to send each clip

In the chat panel: **+** → attach the characters named for the clip → paste the **request** block, then the **prompt** block under it, in the same message → arrow. The panel should answer with the settings and cost; check them against the plan, then reply **go**.

## Test clip A — shot 4 (only Paati speaks)

Attach: **Paati**, **Rani**.

Request:

```
Make exactly ONE video: Omni 1.2 Flash, 360p, 16:9, 8 seconds. Use the attached Paati and Rani characters for their looks and voices. Use my prompt below exactly as written: do not rewrite, shorten or translate it, and keep the dialogue in Tamil script as given. Before generating, show me the model, resolution, number of videos and credit cost, and wait for me to say "go".
```

Prompt:

```
Bright stylized 3D animated family-film look, original cartoon characters with big expressive eyes and soft rounded shapes, warm colours, rural Tamil Nadu village farm with red soil. 16:9. Static medium shot at the characters' eye level.

Setting: a hay nest inside a thatched shed, morning light, red soil and trees outside.

Characters:
- Paati: an elderly cartoon village woman from Tamil Nadu, about 65, warm brown skin, round face, grey hair in a bun, big red bindi, maroon cotton saree with a gold border, gold nose stud, glass bangles. She sits in the hay on the left.
- Rani: a cartoon hen, round plump body, golden-brown feathers with black-tipped neck feathers, small red comb, big amber eyes with long lashes, yellow legs. She sits beside Paati on the right and stays silent.

Action: Paati lifts a warm brown egg from the hay, dabs a yellow turmeric dot on it, writes the number 4 on it with a piece of charcoal, and smiles at Rani. Rani fluffs her feathers happily.

Speech: only Paati speaks, once, in Tamil, starting at about 2 seconds and finished by 6 seconds. Her voice is an old Tamil village grandmother's: slightly husky and aged, warm and affectionate, unhurried, rural Tamil Nadu accent. She says:
"இன்னொண்ணு! நாலாவது முட்டை, என் தங்கம்!"

Sound: soft farm sounds only (hens clucking, birds). No background music, no narrator, no other speech, no English words.
Picture: no subtitles, no captions, no on-screen text; the only writing is the number 4 on the egg.
```

## Test clip B — shot 12 (Paati, then Rani)

Attach: **Paati**, **Rani**.

Request: the same block as clip A.

Prompt:

```
Bright stylized 3D animated family-film look, original cartoon characters with big expressive eyes and soft rounded shapes, warm colours, rural Tamil Nadu village farm with red soil. 16:9. Static medium shot at the characters' eye level.

Setting: inside a mud-walled village kitchen, a bamboo basket lined with hay on the floor, warm evening light.

Characters:
- Paati: an elderly cartoon village woman from Tamil Nadu, about 65, warm brown skin, round face, grey hair in a bun, big red bindi, maroon cotton saree with a gold border, gold nose stud, glass bangles. She kneels beside the basket.
- Rani: a cartoon hen, round plump body, golden-brown feathers with black-tipped neck feathers, small red comb, big amber eyes with long lashes, yellow legs. She sits in the basket.

Action: Paati gently tucks a few brown eggs, each with a yellow turmeric dot, under Rani. Rani fluffs up proudly and settles on the eggs.

Speech, in Tamil only, each line said once, in this order:
1. At about 1 second, Paati speaks softly, in the voice of an old Tamil village grandmother: slightly husky and aged, warm, unhurried, rural Tamil Nadu accent:
"பத்து முட்டை, ராணி. சூடா வச்சுக்கோ."
2. At about 5 seconds, Rani answers, her beak moving with the words, in the warm, bossy, confident voice of a Tamil village mother, clearly younger and brighter than Paati's:
"என்கிட்ட விடுங்க!"

Sound: soft kitchen and farm sounds only. No background music, no narrator, no other speech, no English words.
Picture: no subtitles, no captions, no on-screen text.
```

## If something goes wrong

| What you see or hear | Change for the next try (one at a time) |
| --- | --- |
| English, or mixed Tamil and English | Replace each Tamil line with its Latin-letter version below, and add `Language: Tamil.` on the line before it |
| Tamil words garbled or mispronounced | Same: try the Latin-letter version |
| Paati still sounds young or foreign | Fix her voice in **Characters → Paati** first; if there is no voice setting, attach only Rani as a character and describe Paati in the text |
| The wrong character speaks | Add `Rani's beak stays closed while Paati speaks.` (and the opposite for Rani's line) |
| The line is cut off at the end | Use a shorter line: clip A `நாலாவது முட்டை, என் தங்கம்!` |
| Subtitles or words appear on screen | Move the **Picture** line to the very top of the prompt |
| Paati's skin too light | Add `her skin colour exactly as in her character sheet` |

Latin-letter lines: A — "Innonnu! Naalaavadhu muttai, en thangam!" · B — Paati: "Pathu muttai, Rani. Soodaa vechukko." Rani: "Enkitta vidunga!"

**Better voice later:** a Flow Character can carry a voice sample. A 10–20 second Tamil recording of a real elderly woman, made by us with her permission, attached to Paati would keep her voice the same in every episode. Don't use voice samples from the internet or TTS sites.

## What to check

- [ ] Every word is Tamil, with a village accent; no English
- [ ] Paati sounds like an old Tamil grandmother; Rani sounds clearly different from her
- [ ] The right character speaks, and the lips (or beak) match the words
- [ ] The full line is said before the clip ends
- [ ] Paati and Rani look like their sheets (Paati's skin tone, Rani's comb)
- [ ] No subtitles, captions or watermark

Download each clip into `clips/` as `clip-A-try2.mp4`, `clip-B-try1.mp4` and so on, and add a row to the Results table.

## Results

| Date | Clip | Model / credits | What worked | What went wrong |
| --- | --- | --- | --- | --- |
| 22 Nov 2026 | A, try 1 (`clips/clip-A-try1.mp4`, 1280×720, 8 s, with sound) | Veo 3.1 Fast, 20 credits; Paati as a character entity, Rani from the text only (Veo Fast allows one voiced character) | Paati matches her sheet (bun, bindi, maroon saree, bangles, nose stud); Rani matches her sheet closely even without it, comb included; full action: lifts egg, turmeric dot, writes "4"; thatched shed and red soil; no watermark seen in the frames; lip-sync good | Voice does not suit Paati; spoke English (the prompt had English dialogue; prompts are now Tamil only); Paati's skin lighter than on her sheet (now "warm brown skin") |
| 22 Nov 2026 | A, try 2 (`clips/clip-A-try2.mp4`, 640×360, 8 s, with sound) | Omni 1.2 Flash, 360p, 8 credits; the new Tamil prompt | Voice okay for Paati; skin now warm brown like her sheet; Paati and Rani both match their sheets; full action (turmeric bowl, dot, "4", Rani fluffs up); static camera; no subtitles or watermark in the frames | Rani's beak opens at the end (about 7.5 s): check it is a cluck, not words |
