# Studios (tenants): plans and how to run them

Updated 5 Dec 2026. In the app: More → **Tenants** (plans, each studio, extras, YouTube uploads), More → **Art library**
(logos, animations, frames), More → **Usage** (online space).

## The rule

Every studio works on **its own laptop**, in every plan. Merry Frames' laptops never make a studio's videos, and no
studio needs the owner day to day. Merry Frames itself does not depend on one laptop either: any Merry Frames laptop
(set up with More → Laptops → Add another Merry Frames laptop) makes Merry Frames' videos, uploads and does the daily
backup and usage check.

## The three plans

| | **Starter** (`free`) | **Studio** (`studio`) | **Pro** (`pro`) |
|---|---|---|---|
| Who it is for | One channel, to start | A growing channel: its logo and frames on every video | Everything done for it, uploads included |
| Price | Free | set by you | set by you |
| Channels | 1 | 2 | 5 |
| Videos a month | 8 | 30 | no limit |
| Online space (its share of the free Supabase space; big files stay on its laptop) | 150 MB | 400 MB | 600 MB |
| Made on | its own laptop | its own laptop | its own laptop |
| Claude | copy mode (pastes Claude's answer) | copy mode | writes and checks by itself |
| Art from Merry Frames | not included (can ask) | logo + frames | logo + opening/ending + frames |
| YouTube uploads | by hand (Download for YouTube) or its own Google Cloud | same | with Merry Frames' Google Cloud |
| Support | Help pages | WhatsApp, within 2 days | WhatsApp, same day |

Every plan always has: sign-up and its own studio, its own laptop with the one-click setup (it updates itself), adding
clips from any phone or computer, editing in the app on any device, captions, free voices, Download for YouTube, the
Help guide.

The numbers and words can be changed on the Tenants page (**Plans: what each includes**); a change applies to every
studio on that plan. Limits now: channels and videos a month are checked by the app; Claude by the laptop; online
space is shown on the Usage page ("over its plan's … MB" in red).

## Granting more than the plan ("extras")

On a studio's card → **What it gets**: more videos a month, more channels, more online space, Claude by itself; and a
note why (only admins see it). Empty = as the plan says. The studio then gets plan + extras (its More → Account shows
it). Art and YouTube uploads can be given to **any** studio whatever its plan:

- **Art:** More → Art library → the pack → Give to a channel → tick logo, animations, frames → Give. It is copied to
  the studio at once. Take a part away the same way.
- **YouTube uploads with Merry Frames' Google Cloud:** the studio's card → tick the switch. Then in Google Cloud
  (Google Auth Platform → Audience → Test users) add the studio's channel Google account. Untick to stop.

## Procedures

**A new studio signs up**
1. With "Approve new sign-ups automatically" on (Tenants), it starts on Starter at once. Otherwise: its card →
   Approve.
2. Check its card once: name, plan, people.
3. If it asked for art (its request is listed first in the Art library): make the pack (with Claude, on the laptop
   with the project), then Give.

**A studio wants more** (upgrade)
1. Its card → Plan → Studio or Pro. Saved at once; its Account page shows the new plan.
2. Give what the new plan includes: art (Art library) and, for Pro, YouTube uploads (the switch + test user).

**Something only for one studio** (a favour, a trial of a feature, a bigger month)
- Its card → What it gets → set the extra and write why → Save what it gets. Remove it later the same way.

**A studio goes over its online space** (Usage page shows red)
- Ask it to choose Settings → Where big files are kept → On this studio's laptop, then Move existing big files, or
  give it more online space as an extra (the whole free project has 1 GB for everyone).

**Pausing or ending a studio**
- Its card → Status → paused (nothing is made or uploaded; it can still sign in) or ended. Take away its art and
  switch off YouTube uploads too.

**Every month**
- Usage page: anyone near or over its space. Tenants: anyone on a trial to move to active, anyone to pause.
- Google Cloud: the test users list matches the studios switched on.
