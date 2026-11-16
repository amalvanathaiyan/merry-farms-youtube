# Merry Frames Studio (the PWA)

The app where the family does everything (docs/app-plan.md): clips by day, new video, Claude's suggestion
(automatic or manual) with its usage meter, the script editor, build, previews with notes, the shooting plan,
settings. The heavy work is done by a laptop worker (`../tools/worker.py`); the two share files through the
**link** (`src/lib/link.ts`, same names as `../tools/link.py`).

## Two ways to run

| | Link | How |
|---|---|---|
| **On a laptop** (works today) | the worker's link folder | `.env.local`: `LINK_FOLDER=G:/My Drive/Merry-Farms-App` (the folder in the worker's `%LOCALAPPDATA%\MerryFarmsWorker\config.json`), then `npm run dev` and open http://localhost:3000. No sign-in: it is this laptop. Phones on the same Wi-Fi: `npm run dev -- -H 0.0.0.0` and open http://<laptop-ip>:3000 |
| **On Vercel** (any phone, anywhere) | Supabase | Step by step: `../docs/setup-supabase.md` (project "Merry Farms Studio"). In short: run `supabase/schema.sql`, add the family's emails to `members` and as users (email sign-in: a link and a code by email). Vercel: new project from this repo, **Root Directory `web`**, env `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (see `.env.example`). The worker needs the Supabase link too (not built yet). |

`npm run build` must pass before pushing (Vercel runs the same).

## Where things are

- `src/app/` pages: `/` home, `/plan`, `/clips`, `/episodes`, `/episodes/new`, `/episodes/[id]`, `/settings`;
  `api/local*` and `api/mode` serve the local link (only when `LINK_FOLDER` is set; 404 on Vercel).
- `src/components/episode/` the video page's parts: clips, Claude, editor, preview.
- `src/lib/` link (local, Supabase), app state, episodes, shared file shapes (`types.ts`).
