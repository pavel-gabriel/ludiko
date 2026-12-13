# "Cei mici (3–6 ani)": little-kids games

Games for kindergarten children (3–6 years) who cannot read yet. Route `/mici` (home) and `/mici/:game` (runner),
both lazy chunks. Code: `src/little/`. Tests: `tests/little*.test.ts(x)`.

## How a child gets here

- **Profile "Grădiniță (3–6 ani)"** (first option of the class select in `ProfileForm`, `GradeChangeCard` in the parent
  area). Stored as `stage: 'kinder'` with `grade: 0` (`src/profiles/stage.ts`). A kinder profile:
  - is NOT pregătitoare: the learner area (`RequireProfile`) redirects it to `/mici`; the home page's main card is
    "Cei mici" (`little-entry`) instead of "Învăț"; the parent page shows a short card (`parent-kinder`) that opens `/mici`;
  - moves to pregătitoare (or any class) through `GradeChangeCard` / the profile edit form: `levelPatch(0)` drops `stage`,
    `profileStore.update` sees the change and calls `learnerService.restartForGrade` like any grade change;
  - syncs to the family cloud with `stage` (`CloudProfile.stage`; `firestore.rules` `validChildProfile` allows only
    `stage == 'kinder'` and only with `grade == 0`). On an equal-timestamp merge the side with a stage wins, so an older
    app version that drops the field does not erase it.
- **Wizard tile "Cei mici"** (step 1 of the setup wizard, solo only; filter chip "Cei mici (3–6 ani)"). Picking it
  navigates to `/mici`. Rooms, duel and teacher sessions do not list it (`littleAllowed(context)` in `setupModel.ts`).
- Anyone can open `/mici` directly (no profile = progress stored under the `device` key, age band 3–4).

## Contract (`src/little/types.ts`)

- `LittleGameDef` (registry entry): `id`, `emoji`, `tone`, spoken `title`/`intro` (`{ro,en}`), `ages`, `levels`
  (`LittleLevelDef[]`: level number, ages it is offered to, a parent-facing `about` line), `ready`, `load` (lazy import).
- `LittleGameModule<T extends LittleTask>`: `makeRound({level, age, lang, seed}) => T[]` (pure, seeded, `ROUND_TASKS` = 5
  tasks) and `TaskView` (`{task, age, kit, onDone}`), the screen for one task. `TaskView` calls `onDone({firstTry, wrongTries})`
  exactly once, when the task is solved. The runner remounts it per task (`key`).
- `LittleTask`: `id`, `kind` (game-defined), `instruction: {say, word, picture}`: `say` is the full spoken sentence,
  `word` + `picture` are what is SHOWN (the child cannot read, so the picture carries the meaning; the word helps the parent).
- `LittleKit` (passed to `TaskView`): `lang`, `say` (always speaks), `sayTap` (speaks only if sound is on), `voiceOn`,
  `reducedMotion`, `playRight`.
- Progress (`LittleProgress`, localStorage `ludiko-little-<profileId|device>`, PRIVACY_DATA_MAP D21, not synced): per game
  level, best level, rounds, stars, last played; stickers (max 120); the age band the parent chose.

## Shared pieces

| Module | What |
|---|---|
| `LittleShell.tsx` | full-screen frame: 🏠 **hold to exit** (900 ms ring; a short tap only nudges; keyboard/AT click exits), 🔊 replay, stars progress. No timer. |
| `LittleFeedback.tsx` | `StarsProgress`, `InstructionCard` (big picture + word when there is no voice), `RoundCelebration` (mascot, confetti unless reduced motion, sticker, 🏠 / ▶️) |
| `feedback.ts` + `useTaskFeedback.ts` | gentle feedback: wrong = wiggle + kind line ("Hai să mai încercăm!"), never a "wrong" sound or word (`NEVER_SAY`); after `HINT_AFTER_WRONG` (2) wrong tries the right answer glows (`little-hint`); right = sound + praise, next task after `RIGHT_PAUSE_MS` |
| `drag.ts` | pointer drag controller (pure, tested) + `useDragDrop`; generous snap (`SNAP_PX`), tap slop. Every drag task also works by **tap item, then tap target** |
| `ui/BigChoice.tsx`, `ui/SortBoard.tsx` | big answer card (≥112 px); sorting into baskets (drag or tap-tap, hint glows item + basket) |
| `art.tsx`, `lexicon.ts` | own inline SVG: shapes, toys, baskets, paint blobs, dot cards; emoji things. Colours, shapes, toys and things with Romanian gender and forms |
| `agreement.ts` | Romanian agreement: `withColor` ("mingea roșie", "baloanele roșii"), `numeral` (un/o, doi/două), `quantity` ("douăzeci de mere"), `thereAre`, `howMany` (câți/câte), `many`, `themClitic` |
| `adaptive.ts` | next level from first-try score: ≥4 of 5 up, ≤1 down, else same; clamped to the levels for the age band |
| `rng.ts` | seeded helpers (mulberry32) |
| `strings.ts` | lazy UI strings (`little.*`), registered with `i18n.addResourceBundle`; NOT in ro.json/en.json |

## Add a game

1. Create `src/little/games/<id>/generator.ts` (pure: `makeRound(input)` returning 5 tasks per level/age, seeded) and
   `src/little/games/<id>/index.tsx` with `TaskView` and a default export `const game: LittleGameModule<YourTask> = { makeRound, TaskView }`.
   Use `useTaskFeedback(kit, onDone)`, `BigChoice` / `SortBoard` / `useDragDrop`, `art.tsx` pictures, `agreement.ts` for any
   sentence with a number or colour. Write `say` in Romanian first, then English.
2. In `src/little/registry.ts`: set `load: () => import('./games/<id>')`, replace the placeholder `levels`, set `ready: true`.
   The `/mici` home, runner, progress, stickers, telemetry (`game_end`, `ctx: 'little'`, `type: <id>`, `variant: l<level>`,
   `theme: <age>`) and the route pattern `/mici/:game` pick it up.
3. Tests: add the game to `tests/littleGenerators.test.ts` (every level × age × language × many seeds: 5 tasks, valid
   answers, no "wrong" words) and a component test that plays one round including a wrong tap → hint.
4. A brand-new id (not one of the 9 in `LITTLE_GAME_IDS`) also needs: `LITTLE_GAME_IDS`, telemetry `GAME_TYPES`
   (`src/telemetry/types.ts`, ≤16 chars), `LITTLE_GAMES` in `src/telemetry/route.ts`, the admin labels
   (`src/components/admin/usage.*.json`); `tests/littleContract.test.ts` checks the lists agree.

Coming-soon ids already reserved: `matching`, `puzzle`, `patterns`, `compare`, `sounds-letters`, `tracing`, `montessori`
(hidden while `SHOW_COMING_SOON` is false).

## UX rules (mandatory)

- **Voice first, no reading needed.** Every instruction is spoken (`kit.say`) and shown as a picture. With sound off or no
  voice on the device, the instruction card turns big (picture + word) so a parent can read it. 🔊 always speaks (like "Citește-mi").
- **Targets ≥ 64 px** (answers usually 96–112 px), lots of spacing, nothing important near the screen edges.
- **No timer, no score, no losing.** Stars fill per task; every round ends in a celebration and a sticker.
- **Gentle feedback.** No "wrong" sound, no red X, no "greșit". Wiggle + kind line; hint after 2 wrong tries.
- **Exit is hard to hit by accident** (hold 🏠). No links out, no ads, no text input.
- **Drag always has a tap alternative.** Reduced motion: no confetti, no wiggle/bounce animations.
- **Romanian grammar must agree** (gender/number of colours, numerals, câți/câte). Counting aloud uses plain "unu, doi, trei";
  naming a quantity agrees with the noun ("două mere", "doi pești").
- **Own art only**: emoji + inline SVG drawn here. Nothing copied; any third-party asset goes in `content/credits.json`
  (none so far).

## Games

- **Culori și forme** (`colors-shapes`): 1 tap the colour you hear, 2 "what colour is it?", 3 sort by colour into baskets,
  4 tap the shape, 5 sort by shape, 6 (5–6) colour AND shape. 3–4 year olds get 2 options at first and the first colours/shapes.
- **Numărăm cu degețelul** (`counting`): 1 tap-count up to 4/5 (numbers appear on each tapped thing, total at the end),
  2 "show me N" into a basket + ✔️, 3 "where are there more?", 4 count to 8/10, 5 (5–6) match dot cards, 6 (5–6) match digits.
- **Potriviri și perechi** (`matching`, `src/little/games/matching/`): 1 "Cine face mu, mu?" (the onomatopoeia is SPOKEN by the voice, tap
  the animal; a wrong tap says what that animal says), 2 mother ↔ baby (drag the baby to its mother: vacă–vițel, găină–pui, oaie–miel…),
  3 object ↔ shadow (the SAME emoji painted as a dark shape with `filter: brightness(0)`), 4 things that go together (șosetă–pantof,
  cheie–lacăt, periuță–pastă, ploaie–umbrelă…, the dragged side varies; toothbrush and toothpaste are own SVG), 5 gentle memory with
  2 → 3 → 4 face-down pairs (no timer, no move counter, no "wrong" line; mix-ups are only counted silently for the adaptive level, and after 3 a
  pair whose two cards were both seen glows). Levels 2–4 share `PairBoard` (targets on top, things below, drag or tap-then-tap, hint glows the
  next thing and its target; 2 pairs at first, 3 later). Data in `data.ts` (Romanian definite forms), generator pure and seeded.
- **Puzzle cu imagini** (`puzzle`, `src/little/games/puzzle/`): 2 (halves) → 4 → 6 pieces for everyone, 9 pieces from 5 years. Pictures are
  own SVG scenes (`scenes.tsx`: drawn meadow/sea/road/sky/table/village backgrounds + big emoji, 18 scenes: animals, vehicles, fruit, a house) cut
  into rectangles IN CODE: a piece is the same scene seen through a smaller SVG `viewBox` (`ScenePiece`). `layout.ts` (pure) picks the biggest
  board such that the board AND all loose pieces fit the screen at once (pieces below the board on a phone, beside it on a tablet; never over the
  board; whole-pixel cells so placed pieces show no seam), and decides drops: within 0.6 of a cell of its own place = snap + a short Web Audio
  "click" (`click.ts`, silent with sound off); dropped on the board elsewhere = back with a wiggle and a kind line (a wrong try); dropped
  in the open = quietly back to its slot. The board shows the whole picture faintly for 3–4 (always) and 5–6 (levels 1–2 clear, 3 fainter, 4 none
  until the hint). Completion: praise + "Este o vacă!" spoken, board pops, sparkles. Touch: pieces have `touch-action: none`, pointer capture,
  no page scroll (the stage is sized to the screen). Also playable by tapping a piece and then its place.

- **Sunete și litere** (`sounds-letters`, `src/little/games/sounds-letters/`): 1 "Ce auzi?" (hear a word, tap its picture among 2–3),
  2 clap the syllables (the word is spoken in syllables, the child taps the 🥁 once per syllable, ✔️, then picks 1–3 (3–4) or 1–4 (5–6)
  claps), 3 (5–6) first sound ("Cu ce sunet începe «mașină»? mmm…": tap the picture that starts the same, or the letter),
  4 (5–6) hear a letter ("litera «a», aaa, ca în «albină»") and tap it among 3–4 big capitals, including Ă Â Î Ș Ț, 5 (5–6) big ↔
  small letters. 3–4 year olds play levels 1–2 only.
  - Data (`data.ts`, own, `licence: OWN`): ~50 Romanian words with ONE unambiguous emoji each, hand-made syllable splits (every split is
    unit-tested twice: it joins back to the word and the rule-based `syllables.ts` agrees), 26 letters with spoken name + spoken
    sound + example word (J Q W X Y have no clear child-familiar word: they are only traced). English has its own word list (own
    syllables, first sounds) and a 21-letter alphabet without diacritics; the tasks are the same.
  - Letters are Ș/Ț with comma-below (U+0218/U+021A), never the cedilla forms (tests check).
  - Speech: the voice reads text, so names and sounds are written the way a Romanian voice says them clearly: names "a, ă, be, ce…";
    sounds "mmm, sss, aaa" for sounds that can be held and a short vowel for stops ("bă, că, tă"); the sound is always said next to a
    word ("mmm, mașină") so a voice that mangles a lone sound still gives the child the word. `normaliseRo` strips « ».
    **Needs a listen on a real device** (jsdom has no voice): check ă/â/î/ș/ț and "ssss" on the voices you target.
  - The drum is an own Web Audio blip (follows the sound switch). Nothing to read: every target is a picture or a big letter.
- **Trasăm cu degetul** (`tracing`, `src/little/games/tracing/`): follow a dotted path with the finger: 1 straight lines (left→right,
  top→bottom; slanted for 5–6), 2 zigzag/waves/curves/hills (spiral for 5–6), 3 circle/square/triangle, 4 digits (0–5 and 7 for 3–4,
  0–9 for 5–6), 5 (5–6) uppercase letters with numbered start dots and arrows for the stroke order (31 letters incl. Ă Â Î Ș Ț),
  6 (5–6) **Litere de atins** (Montessori sandpaper-letter idea): a big letter with a grainy sand texture on a coloured board
  (blue = vowel, pink = consonant), traced while its sound is spoken, then its example picture appears.
  - Stroke data is own code (`strokes.ts`: polylines + quadratic curves + elliptical arcs sampled to points, in a 100×100 box); the
    tests check that every point stays in the box, every stroke has a start dot, ids/diacritics are right.
  - Logic is pure (`core.ts`, tested): each stroke becomes checkpoints 2.5 units apart; they are covered IN ORDER when the finger passes
    within the tolerance (generous 11 for 3–4, 8 for 5–6, 10/6.5 for letters; the segment between pointer events is walked in small
    steps, a lookahead of 4 forgives a lost checkpoint); a stroke is done at 85% of its checkpoints. Going off the path never fails: the
    trail simply does not grow. Lifting the finger keeps the progress.
  - Pointer events (touch + mouse + pen, one code path), `touch-action: none` on the board = no page scroll while tracing. The trail is
    drawn in colour (one colour per stroke). No wrong answers exist, so the hint is the start dot pulsing harder after two touches that
    covered nothing (a still thick ring with reduced motion). The adaptive level uses "first try" = at most one such miss. A hidden
    "Termină desenul" button (keyboard/AT only) lets an adult finish a drawing.


### Ce urmează? (`patterns`) — `src/little/games/patterns/`

A row of cells with a ❓ at the end (or in the middle); the child TAPS a big choice or DRAGS it onto the ❓ (`useDragDrop`, one
zone `slot`). The voice reads the cells rhythmically on the commas: "Roșu, albastru, roșu, albastru… Ce urmează?"; after the right
answer the whole row is read once more. Pure generator: a repeating unit (`AB`, `AAB`, `ABB`, `ABC`) of symbols (colour circles,
shapes, emoji things, growing dot grids), at most `MAX_CELLS` (6) cells with the ❓ so it fits at 360 px; the pattern is always
solvable (the answer's twin is visible one period away). Choices: the unit's own symbols first (a real decision), then new ones.
Levels: 1 AB colours · 2 AB shapes/things · 3 AAB/ABB · 4 ABC · 5 (5–6) growing 1,2,3… (steps +1/+2, 3×3 dot grid) · 6 (5–6) "what
is missing in the middle" (the ❓ is never first or last).

### Mare și mic, sus și jos (`compare`) — `src/little/games/compare/`

Three task kinds. **size** (levels 1–3): 2 things for 3–4 ani ("Atinge mingea mică!"), 3 for 5–6 ("Atinge mingea cea mai mare!"):
big–small toys, long–short (pencil, ribbon), tall–short (tree, flower), thick–thin (book, trunk), full–empty (glass, mug), all drawn
in own SVG (`art.tsx`). **where** (levels 4, 6): a scene in own SVG (cat + box / table / tree), "Atinge pisica de sub masă!" —
the cats are `<g role="button">` in ONE svg, back-layer cats are drawn before the landmark (behind / in the box), so the picture
itself shows pe / sub / lângă / în / în spatele / în fața (`SPOTS`, `POSITIONS_OF`, `CLASHES`: "pe" and "în" never share a scene).
A wrong cat says where it is ("Aici pisica este pe masă."). **line** (level 5, 6): animals walking to a house; first / last (5–6:
also the middle one) — the house is on the right, so the first in line is the right-most. Levels: 1 big–small · 2 long/tall ·
3 thick/full · 4 positions pe/sub/lângă/în · 5 first/last(/middle) · 6 (5–6) behind/in front + mixed.
Romanian agreement is in `agreement.ts` (new, tested in `tests/littleCompare.test.tsx`): `withAdjective` ("mingea mare"),
`superlative` + `superlativeArticle` ("mingea cea mai mare", "creionul cel mai lung", "copacii cei mai înalți"), `positionPhrase`
(pe/sub/lângă/în take the noun, "în spatele/în fața" the genitive: "cutiei", "mesei"; `attributive` for "pisica de sub masă",
"din cutie", "din spatele cutiei") with the `Landmark` type (noun + genitive), and `linePlace` ("primul pui", "prima broască",
"puiul din mijloc").

### Activități inspirate din Montessori (`montessori`) — `src/little/games/montessori/`

Shown to parents as "inspirate din Montessori" (a method name: no trademark, logo or copied material; own drawings and wording).
Calm wood-like palette (`WOOD`), slower motion (`montessori.css`, `mont-slow` wiggle 0.95 s, `mont-settle`), a cream work mat.
**Control of error is in the material:** the ordering activities (`OrderBoard.tsx`: tower, number rods, shades) accept only the
next piece in order; any other piece is shown where it would go (a cube leaning on the tower, a rod breaking the stair, a shade
breaking the gradient) for ~1.1 s with the soft wiggle and a kind line, then goes back to the tray; after 2 tries the piece to take
next glows. Every piece can be dragged onto the work, or tapped and then the work tapped.
Levels: 1 Turnul (3 cubes) · 2 Nuanțe: pairs of identical shades (3 pairs; 4 close ones for 5–6) · 3 Turnul 5 · 4 Nuanțe: 3 shades
dark → light · 5 Scara de bețe 1–5 (red/blue segments, each number spoken when placed, the whole stair read at the end) ·
6 Sunetele: 3 pairs of shakers, Web Audio tones (`tones.ts`: pitch AND number of taps differ; quiet and a 🔇 when sound is off) ·
7 (5–6) Turnul 7 + 5 shades · 8 (5–6) Scara 1–10, Turnul 10, 7 shades · 9 (5–6) Cutia cu fuse: 10 compartments 0–9, put N spindles
into box N (a spindle in another box is sent back with "Aici este căsuța cu cifra 5."; **0** is explained gently: "Zero înseamnă
niciun fus. Căsuța rămâne goală." and the ✔️ is the right answer), the ✔️ checks the count and says how many are in.
