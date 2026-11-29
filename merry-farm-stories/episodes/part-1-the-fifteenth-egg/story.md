# Merry Farm Stories — Part 1: The Fifteenth Egg

Last updated: Nov 22, 2026

## Episode overview

One hen lays 15 eggs. Crows, dogs, a snake, a storm and a hungry kite try to take them, and an old farm couple fights to keep them. The smallest egg, the one nobody expected to hatch, becomes the farm's next rooster.

| Item | Plan |
| --- | --- |
| Runtime | About 4 minutes (30 shots of 8 seconds) |
| Format | 16:9 YouTube, 1080p (generated at 720p, upscaled) |
| Style | Bright 3D animated comic style; the characters talk, no narrator |
| Setting | Small native-chicken farm in a Tamil Nadu village: red soil, tamarind tree, thatched shed, mud-walled house |
| Tone | Warm and tense in turns; every loss is implied, never shown |
| Series | Merry Farm Stories, Part 1 — the origin of Kutti Raja, hero of the following episodes |

**Logline:** Paati bets her family's future on ten surviving eggs, against her husband's wishes and every predator in the village, and the last egg to hatch changes everything.

## Character bible

These are original Merry Farm cartoon characters, designed to be reused across the whole channel. Each has a fixed look, personality, voice and catchphrase. Paste the same look description every time a character appears, and attach their character sheet image.

### Heroes

| Name | Personality and voice | Catchphrase | Fixed look (paste into prompts) |
| --- | --- | --- | --- |
| Rani | Mother hen. Fussy, fearless, loving; warm, bossy voice | "Under my wings. Now!" | Cartoon hen, round plump body, golden-brown feathers with black-tipped neck, small red comb, big amber eyes with long lashes, yellow legs |
| Raja | Rooster. Proud and a show-off, but truly brave; booming, dramatic voice | "Raja is here!" | Tall cartoon rooster, puffed chest, flame-orange neck feathers, glossy green-black tail, oversized red comb, confident grin |
| Paati | Farmer's wife. Kind, sharp-tongued, wise; gentle but firm voice | "Not today!" | Cartoon Indian grandmother, round face, grey bun, big red bindi, maroon cotton saree, gold nose stud, glass bangles |
| Thatha | Farmer. Grumpy, worried about money, soft heart; gruff, tired voice | "Aiyo, what a waste!" | Cartoon Indian grandfather, thin and tall, white stubble, bushy eyebrows, white veshti, towel over shoulder |
| Kutti Raja | The 15th egg's chick and hero of the series from Part 2. Tiny, curious, never gives up; squeaky voice | "I can do it!" | Tiny round cartoon chick, pale yellow fluff, brown stripe on head, oversized feet, huge shiny eyes; later a slim young rooster in Raja's colours |

### Recurring villains

| Name | Personality and voice | Catchphrase | Fixed look (paste into prompts) |
| --- | --- | --- | --- |
| The Kaa-Kaa Brothers | Two scheming crows, comic thieves; one talks fast, one only says "Kaa!" | "Breakfast is served!" | Two cartoon black crows, scruffy feathers, sneaky half-closed eyes, one wears a tiny torn red scarf |
| Bhairav | Stray dog gang leader, all bark; growly voice | "This yard is MINE." | Skinny cartoon stray dog, patchy brown fur, one floppy ear, crooked grin |
| Keeri | Mongoose, quick and slippery; hissing whisper | "Just looking…" | Slim grey cartoon mongoose, bushy tail, beady red eyes |
| Saara | Rat snake, slow and smooth-talking; long hissy voice | "Ssso many eggsss…" | Long brown cartoon rat snake, glossy scales, sleepy-lidded eyes |
| Parunthu | Kite, silent sky shadow; only screeches | (screech) | Large cartoon brown kite with sharp wings, white head, piercing yellow eyes |

**Step 1 before any video:** make one character sheet image per character in Gemini (front, side and back views on a plain white background). Approve them once, then attach the sheet to every shot that character is in. This is what keeps them looking the same across every episode, and the sheets become your brand assets.

### Preparing the characters in Gemini

- [ ] Open gemini.google.com (or the Gemini app) and choose image creation.
- [ ] Paste the sheet prompt for one character from the table below. Generate 3–4 versions.
- [ ] Pick the best one and fix details in the same chat, for example "make the comb bigger, keep everything else the same".
- [ ] Download it and name it clearly, for example `rani_sheet.png`. Keep all sheets in `merry-farm-stories/characters/sheets/` (and in your git repo).
- [ ] Repeat for every character. Kutti Raja needs two sheets: chick and young rooster.
- [ ] Make one group picture of all five heroes standing together; use it for the channel banner and thumbnails.
- [ ] When making each video shot in Flow or Gemini, upload the sheets of the characters in that shot as reference images.

**Sheet prompt template** (the start of every character prompt):

> Character design turnaround sheet of an original cartoon character: front view, side view, back view, and a face close-up with three expressions (happy, angry, scared). Bright stylized 3D animated family-film look, soft rounded shapes, consistent proportions in every view, plain white background, no text.

| Character | Add to the template |
| --- | --- |
| Rani | A plump mother hen with golden-brown feathers, black-tipped neck feathers, small red comb, big amber eyes with long lashes, yellow legs. Warm, caring, a little bossy. |
| Raja | A tall proud rooster with puffed chest, flame-orange neck feathers, glossy green-black tail, oversized red comb, confident grin. Heroic and a bit of a show-off. |
| Paati | A kind Indian village grandmother about 65, round face, grey hair in a bun, big red bindi, maroon cotton saree, gold nose stud, glass bangles. Gentle but firm. |
| Thatha | A thin, tall Indian village grandfather about 70, white stubble, bushy eyebrows, white veshti, off-white shirt, towel over one shoulder. Grumpy face with a soft heart. |
| Kutti Raja (chick) | A tiny round newly hatched chick, pale yellow fluff, brown stripe on the head, oversized feet, huge shiny eyes. Curious and determined. |
| Kutti Raja (young rooster) | The same character grown up: a slim young rooster with flame-orange neck feathers and green-black tail like his father, small new comb, keeps the brown head stripe and huge shiny eyes. |
| Kaa-Kaa Brothers | Two scruffy black crows side by side, sneaky half-closed eyes, one wearing a tiny torn red scarf. Comic thieves. |
| Bhairav | A skinny stray dog with patchy brown fur, one floppy ear, crooked grin. Loud but not scary. |
| Keeri | A slim grey mongoose with a bushy tail and beady red eyes. Sly. |
| Saara | A long brown rat snake with glossy scales and sleepy-lidded eyes. Smooth-talking, not frightening. |
| Parunthu | A large brown kite bird with sharp wings, white head and piercing yellow eyes. |

**Group picture prompt:**

> Rani the hen, Raja the rooster, Paati, Thatha and little chick Kutti Raja standing together in front of a thatched village farm shed in Tamil Nadu, smiling, bright stylized 3D animated family-film look, 16:9, no text. (Attach all five sheets.)

**Style line (start every prompt with this):**

> Bright stylized 3D animated family-film look, original cartoon characters with big expressive eyes and soft rounded shapes, warm colours, rural Tamil Nadu village farm with red soil, 16:9, characters speak with clear lip-sync, no on-screen text, no background music.

**Recurring places:** the hay nest behind the thatched shed, the tamarind tree where crows sit, the mud-walled kitchen with a wood-fired hearth, and the low stone wall at the edge of the yard.

## Refined storyline

Four acts, each ending on a turn that makes viewers keep watching. The core of your story stays the same: 15 eggs, about 10 set to hatch, 21 days of sitting, 6–7 chicks, about 4 survivors after a month.

### Act 1 — The Fifteen Eggs (Days 1–15)

Rani starts laying in a hidden hay nest behind the shed. Each morning Paati picks up the warm egg, marks it with a turmeric dot and a number, and scratches a tally on the kitchen wall.

The crows in the tamarind tree are watching. On Day 5 one snatches egg number 5. Raja charges and drives them off, but the crows keep coming back.

On Day 9, stray dogs raid the nest at night. Rani's screams wake Paati, who runs out with a lantern. Three eggs lie broken in the dirt.

**Turn:** Rain has failed this year and money is tight. Thatha wants to sell the remaining eggs at the market. Paati refuses: "These are not eggs. These are next year."

### Act 2 — Twenty-One Days

By Day 15, 10 eggs survive. The last one, egg 15, is the smallest and has a hairline crack. Thatha says throw it away. Paati quietly seals the crack with a drop of candle wax and slips it under Rani with the other nine.

Rani barely leaves the nest. On the 12th day of sitting, a storm floods the shed, and Paati carries the whole basket, hen and all, into the kitchen beside the hearth.

On the 18th night, a rat snake slides toward the basket in the dark. Rani puffs up and fights while Raja sounds the alarm. Thatha, the one who wanted to sell the eggs, is first to the door. He pins the snake with a stick and carries it out to the fields. **This is his change of heart.**

On the 21st day the chicks hatch one by one: six of them. Three eggs never hatch. Egg 15 stays silent.

**Turn:** Paati holds egg 15 up to a torch, sees nothing, and sadly sets it aside. At dawn the next day it rocks, cracks, and a tiny wet chick pushes out. The seventh chick is Kutti Raja.

### Act 3 — The Dangerous Month

Paati feeds the chicks water and finely ground rice and keeps them warm at night. Rani starts leading them out to scratch for food.

The yard is full of danger:

1. **Mongoose:** a mongoose watches from the hedge. Rani flares her wings and charges it. When the dust settles, one chick is missing.
2. **Kite:** a kite circles overhead. Rani gives the alarm call, and the chicks vanish under her wings. Raja leaps at the diving bird and drives it off, but injures his wing.
3. **Crow:** a crow takes another chick while Paati is fetching water.
4. **Monsoon sickness:** after a week of rain, two chicks turn weak and droopy. Paati nurses them in a basket by the hearth. One recovers; one does not.

**Turn:** After one month, four chicks remain. One of them is little Kutti Raja, still the smallest, always last behind his mother.

### Act 4 — Full Circle (months later)

The four have grown: two young hens and two young roosters. Raja is older now, and his wing never fully healed.

One dawn the yard is silent. Raja does not crow, and Paati rushes out, afraid.

**Turn:** Kutti Raja, now a sleek young rooster in his father's colours, hops onto the stone wall and crows for the first time. From the shed, old Raja answers. Two roosters, old and new.

In the hay behind the shed, Rani's daughter lays her very first egg. Paati picks it up, smiles, marks it with a turmeric dot and writes **1**. Thatha watches from the doorway, smiling too.

**Last line (Kutti Raja, from the wall):** "Fifteen eggs. Four of us. And the smallest one said… I can do it!"

## Shot list and Gemini prompts

30 shots of about 8 seconds each make a 4-minute episode, told only through the characters' own lines. For every shot, paste: the style line + the shot prompt (each [TAG] replaced by that character's look) + the dialogue, written as: Rani says in a warm, bossy voice: "…". Keep each line under 15 words so it fits the clip. Attach the character sheets of everyone in the shot.

### Act 1 — The Fifteen Eggs

| # | Dialogue | Shot prompt |
| --- | --- | --- |
| 1 | Raja: "Cock-a-doodle… RAJA IS HERE! Wake up, village!" | Sunrise over a small cartoon farm: thatched shed, mud house, tamarind tree, red soil. [RAJA] on a stone wall, crowing dramatically, chest puffed. |
| 2 | Thatha: "Aiyo, no rain again. How will we pay for anything?" | [THATHA] at the doorway staring at the dry sky, scratching his head; [PAATI] sweeping the yard behind him. |
| 3 | Rani (whispering): "Shh. Nobody must know about this place." | [RANI] tiptoes into a hidden hay nest behind the shed, looks left and right, then settles in. |
| 4 | Paati: "One more! Number four, my golden girl." | Close-up: [PAATI] lifts a brown egg from the hay, dabs a turmeric dot and writes a number with charcoal, beaming at [RANI]. |
| 5 | Kaa-Kaa Brother: "Breakfast is served, brother." Other crow: "Kaa!" | The [KAA-KAA BROTHERS] on a tamarind branch, leaning together, grinning down at the shed. |
| 6 | Raja: "Thieves! Come back, you feathered pickpockets!" | A crow flaps off with an egg in its beak; [RAJA] chases across the yard, wings flailing, comically outrun. |
| 7 | Bhairav (growling): "Quiet, boys. Tonight… eggs for everyone." | Moonlit night: [BHAIRAV] and two scruffy stray dogs sneak along a hedge toward the shed. |
| 8 | Rani: "HELP! Paati! PAATI!" Paati: "Not today, you rascals!" | [PAATI] bursts out of the house swinging a lantern and a broom; the dogs scatter yelping; broken eggshells on the ground. |
| 9 | Paati (sadly): "Fifteen laid… five gone." | [PAATI] in the kitchen, striking five charcoal tally marks off a mud wall by firelight. |
| 10 | Thatha: "Sell the rest at the market!" Paati: "These aren't eggs. They are next year." | [THATHA] points at the egg basket, arguing; [PAATI] hugs the basket, standing firm. |

### Act 2 — Twenty-One Days

| # | Dialogue | Shot prompt |
| --- | --- | --- |
| 11 | Thatha: "That small one is cracked. Aiyo, what a waste!" Paati: "We'll see." | [PAATI] holds a tiny cracked egg; [THATHA] shakes his head; she drips candle wax on the crack, smiling quietly. |
| 12 | Paati: "Ten little ones, Rani. Keep them warm." Rani: "Leave it to me." | [PAATI] tucks ten dotted eggs under [RANI] in a bamboo basket; Rani fluffs up proudly. |
| 13 | Raja: "Come walk with me!" Rani: "Twenty-one days, Raja. I'm not moving." | Time-lapse: [RANI] sits firm on the nest while [RAJA] struts past again and again, sun and moon crossing the sky. |
| 14 | Rani: "Water! The water's coming in!" | Cartoon monsoon storm: rain pours into the shed, a puddle creeps toward the basket, lightning flash. |
| 15 | Paati: "Up you come, all of you. Kitchen's warmer." | Soaked [PAATI] carries the basket with [RANI] on it into a cosy mud kitchen beside a glowing hearth. |
| 16 | Saara: "Ssso many eggsss…" Rani: "Not ONE step closer!" | Night: [SAARA] slides toward the basket; [RANI] puffs up to twice her size, wings wide. |
| 17 | Raja: "SNAKE!" Thatha: "Out you go, mister. Find your dinner elsewhere." | [THATHA] in his vest with an oil lamp lifts the snake on a long stick and carries it out the door. |
| 18 | Rani (gasping): "It's happening!" | Macro: an egg rocks, a tiny beak pokes out, a fluffy cartoon chick pops free with a "peep!" |
| 19 | Chicks: "Peep! Peep! Mama!" Raja: "SIX! Raja's children!" | Six fluffy chicks tumble around [RANI]; [RAJA] poses proudly; [PAATI] wipes a happy tear. |
| 20 | Paati (softly): "Not this one. I'm sorry, little one." | [PAATI] holds the small waxed egg up to a torch, sighs, and sets it gently aside. |
| 21 | Kutti Raja (tiny squeak): "Wait! I can do it!" | Dawn: the small waxed egg wobbles and cracks; tiny [KUTTI RAJA] pushes out; [PAATI] and [THATHA] gasp, then laugh. |

### Act 3 — The Dangerous Month

| # | Dialogue | Shot prompt |
| --- | --- | --- |
| 22 | Paati: "Slowly, slowly. Plenty for everyone." Kutti Raja: "Wait for me!" | [PAATI] sprinkles ground rice on a stone and pours water in a clay saucer; seven chicks rush in, [KUTTI RAJA] last. |
| 23 | Rani: "Scratch, look, peck. That's how we find food." | [RANI] leads seven chicks across a sunny yard, demonstrating scratching; chicks copy her clumsily. |
| 24 | Keeri: "Just looking…" Rani: "Look somewhere ELSE!" | [KEERI] peeks from a hedge; [RANI] charges in a puff of dust; chicks scatter. No contact shown. |
| 25 | Rani: "Under my wings. NOW!" Raja: "Raja is here!" | [PARUNTHU]'s shadow sweeps the yard; chicks dive under [RANI]; [RAJA] leaps at the kite, which flies off; Raja lands holding a sore wing. |
| 26 | Paati (softly): "Stay with me, little ones. Stay warm." | Rainy evening: [PAATI] tends two weak chicks in a cloth-lined basket by the hearth, gently feeding water by fingertip. |
| 27 | Rani: "Four of you. My four brave ones." Kutti Raja: "Five, counting you, Amma!" | Golden evening: [RANI] with four growing chicks; [KUTTI RAJA] the smallest, cuddling into her wing. |

### Act 4 — Full Circle

| # | Dialogue | Shot prompt |
| --- | --- | --- |
| 28 | Paati: "No crowing? Raja…? Raja!" | Misty dawn, silent yard; [PAATI] hurries out of the house, worried, looking toward the shed. |
| 29 | Young Kutti Raja: "COCK-A-DOODLE-DOO!" Old Raja (from the shed): "That's my boy!" | Grown-up [KUTTI RAJA], a slim young rooster, hops onto the stone wall and crows; older [RAJA] with a bent wing crows back proudly. |
| 30 | Kutti Raja: "Fifteen eggs. Four of us. And the smallest one said… I can do it!" | [PAATI] lifts a fresh egg from the hay, dabs a turmeric dot and writes "1"; [THATHA] smiles at the door; camera pulls back over the farm at sunrise. |

**End card:** Merry Farm logo with "Merry" in red and "Farm" in green, "Farm Stories — Part 1", subscribe prompt, and a 3-second teaser: "Next time… Kutti Raja!".

## Production notes

The biggest quality win is the character sheets: approve each character's look once, then attach those sheets to every shot in every episode.

**Making it look good**

- One action and at most two speakers per shot. Clips with more get muddled.
- Name the voice style in each prompt ("Raja says in a booming, dramatic voice") so every character keeps the same voice.
- If a voice drifts between clips, generate the clips silent and record or generate the voices separately, then lip-sync in editing.
- Generate at 720p, keep the best take, then upscale to 1080p.
- Expect 1–2 retries per shot; the hatching and chase shots usually need the most.
- Register the character names and keep the sheets in one folder; they are your brand assets for merchandise, shorts and future episodes.

**Staying YouTube-safe**

- Every predator moment cuts away before contact. Losses are shown by a missing chick or an empty spot, never injury.
- Cartoon style is family-friendly, which suits YouTube; mark the video "not made for kids" or "made for kids" deliberately, as that setting changes comments and ads.
- Farm facts are kept accurate: 21-day incubation, broody hen behaviour, ground rice and water for chicks.

**Estimated cost (30 shots × 8 seconds, about 2 tries each)**

| Route | Cost for this episode |
| --- | --- |
| Google AI Pro + Flow | About 1,450 credits, which fits in one month of Pro (₹1,950) |
| Gemini API, Omni 1.2 Flash at $0.07/sec | About $34 (roughly ₹3,100) |

**Next episodes, starring Kutti Raja**

1. Kutti Raja vs the Kaa-Kaa Brothers: he guards the new eggs, the way his father once did.
2. Raja's Last Fight: Kutti Raja and old Raja face a jungle cat together, and the son becomes the protector.
3. The Crowing Contest: the smallest rooster in the village enters the temple-festival crowing contest.
4. Monsoon Rescue: the farm floods and Kutti Raja leads the flock to safety in one night.
5. The Duck Who Thought She Was a Chicken: Paati slips a duck egg under Rani, and Kutti Raja gets a very strange sibling.

Rates checked 22 Nov 2026: [Gemini Omni API pricing](https://aibusinessweekly.net/p/google-gemini-video), [Flow credits per plan](https://nhimg.org/google-gemini-omni-and-flow-explained).
