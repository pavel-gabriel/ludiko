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
