# Merry Farm Stories

The animated cartoon series (made with Gemini for character sheets and Google Flow for video clips). Everything for the series lives in this folder.

This is our own farm world, shared by every series we make. **The Farm Kid** (based on Ryan, always 3 years old) is its host: he opens the videos, narrates and talks to the viewer. The other characters (Paati, Thatha, Rani, Raja, Kutti Raja and the villains) can appear in any series.

Not here: the channels' openings, endings and Shorts badges stay in `MerryFarms/animations/` and `NivaJoyNithin/animations/`, because the video tools read them from there (see [docs/animations.md](../docs/animations.md)).

## Layout

| Folder / file | What it holds |
| --- | --- |
| [characters/README.md](characters/README.md) | Every character: status, Gemini sheet prompts, Flow voices, fix prompts |
| [characters/sheets/](characters/sheets/) | The approved character sheet images (`<name>_sheet.png`) |
| `episodes/<part>/story.md` | The episode's story, character notes and 30-shot list |
| `episodes/<part>/test-clips.md` | Flow test prompts, credit plan and the Results log |
| `episodes/<part>/clips/` | Downloaded Flow clips (`clip-<shot>-try<n>.mp4`; `.mp4` files are not stored in git) |

## Episodes

| Part | Folder | Stage |
| --- | --- | --- |
| 1 — The Fifteenth Egg | [episodes/part-1-the-fifteenth-egg/](episodes/part-1-the-fifteenth-egg/) | Testing in Flow: clip A passed (22 Nov 2026), clip B next |
