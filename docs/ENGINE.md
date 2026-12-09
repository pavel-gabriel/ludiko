# Learning engine (Phase 1A)

Pure, deterministic TypeScript in `src/engine/{mastery,diagnostic,planner}` — no UI, no clock,
no randomness (callers pass `now`). Implements docs/PLAN.md §4 (core loop, level statement) and §6.
Tests: `tests/engine.*.test.ts` (incl. an end-to-end learner simulation; route + next island in
`tests/engine.route.test.ts`).

## Session flow (how the UI calls it)

```
first time (or start of semester):
  st = createPlacement(skills, { grade, semester, subject })      // skills = getAllSkills()
  loop  p = nextProbe(st); if p.done → break
        results = play p.itemsWanted items of p.skillId           // boolean[]
        st = recordProbe(st, p.skillId, results)                  // persist st (plain JSON) → resumable bites
  result = placementResult(st)
  levelStatement(result, 'ro' | 'en')                             // parents/teachers only
  progress.skills = { ...progressFromPlacement(result, now), ...existingRecordsWithAttempts }

every day:
  mission = planMission(skills, progress.skills, { now, minutes: 10 })
  for step of mission.steps:
    new      → show the skill's explanation frames, then step.itemCount items
    practice / review → step.itemCount items
    each answer:  progress.skills[id] = updateMastery(progress.skills[id], { correct, itemType, now, optionCount })
    check    → play skill.masteryCheck.items items, then
               progress.skills[id] = applyMasteryCheck(rec, results, skill.masteryCheck, { itemType, now }).record
  save progress
```

## Mastery — `mastery/` (BKT + state machine + spaced review)

Standard Bayesian Knowledge Tracing per skill. `guessFor(itemType, optionCount?)`: true-false 0.5,
choice-like 0.25 (or 1/options), typed number-input / fill-gap 0.05, order/sort/match 0.1,
read-and-answer 0.2. Slip 0.1, transit 0.1, prior 0.2; p clamped to [0.01, 0.99].

| From | To | When |
|---|---|---|
| unknown | learning / gap | first answer correct / wrong |
| gap | learning | a correct answer |
| learning | practised | p ≥ 0.7 and ≥ 3 attempts |
| practised | learning | p < 0.5 |
| practised | mastered | **passed mastery check** (`applyMasteryCheck`), or p ≥ 0.95 with ≥ 15 attempts |
| mastered | learning | p < 0.6 (slipped; one error is tolerated) |

Ready for a check (`isReadyForCheck`): practised, p ≥ 0.85, ≥ 5 attempts.

Spaced review ladder: 1 → 3 → 7 → 14 → 30 → 60 days. A correct answer while the review is due
(12 h tolerance) moves one step up; extra correct answers before it is due change nothing; a wrong
answer moves 2 steps down. Passing a check moves one step up. All numbers live in
`DEFAULT_MASTERY_CONFIG` (override per call).

## Placement — `diagnostic/`

* **Scope**: subject skills with (grade, semester) ≤ declared; the target is the highest level with
  content (a grade III child is placed against II/2 while content ends there).
* **Anchors (6–10)**: greedy set cover over "skill + all its prerequisites" — end-of-chain skills
  cover the most — then topped up with the hubs (most transitive dependants) of the target grade.
  Small graphs: every skill. Probed highest level first.
* **Probe**: 3 items; pass = ≥ 2/3 (`passRatio`). Direct confidence 0.5 + 0.45·|2·ratio − 1|
  (3/3 → 0.95, 2/3 → 0.65).
* **Inference**: pass ⇒ every prerequisite is likely mastered with confidence `conf · 0.9^distance`;
  fail ⇒ every dependant is a gap. Direct evidence beats inference; between inferences, fail wins ties.
  An inferred pass below 0.5 stays `unknown`.
* **Walk down** (`nextProbe`): after a fail, probe the midpoint of the longest *unresolved*
  prerequisite chain below it (binary search on the chain); a fail there becomes the new failure.
  Then remaining anchors (skipped if inferred gap or inferred mastered ≥ 0.8), then a sweep of any
  still-unknown skill. Budget: `maxProbes` = 12 skills (~36 items, several 3-minute bites).
  On the real 18-skill graph: perfect child 4 probes; a child missing only `mat.add.carry.20` 9.
* **Result**: per-skill `{ state: mastered | gap | unknown, confidence, observed }`;
  `gaps` foundations first (prerequisite depth, then level); `frontier` = gaps whose prerequisites are
  all mastered (teach next). **Level** = the highest (grade, semester) such that every in-scope skill
  at or below it is (likely) mastered (`null` if even the first semester is incomplete).
  `missingCount` = number of gaps; `estimatedWeeks` = ⌈missing · 3.5 missions ÷ 5 missions/week⌉
  (deliberately conservative; recalibrate from real gap-closure data, PLAN §14).
* `levelStatement(result, lang)` → "Matematică: nivel clasa a II-a, semestrul 2. Clasa reală: a III-a.
  Lipsesc 4 competențe — estimat 3 săptămâni de misiuni." (en too). Parents/teachers only.
* `progressFromPlacement(result, now)` seeds mastery records: likely-mastered skills get
  p = 0.6 + 0.35·confidence and an early review (1/3/7 days by confidence) — that review is the
  re-check of inferred skills; gaps get p ≈ 0.05–0.15.

## Learning window — `src/learner/window.ts`

Learning (daily challenges, the islands map, the evaluation) works on ONE band of the skill graph per child:
grade G → **semester 2 of grade G−1 … semester 1 of grade G+1** (grade III → II/2 … IV/1), clamped to
pregătitoare/1 … VIII/2. Nothing lower or higher is planned, shown as an island or evaluated.

- Missions: `planDay` gives the planner only `windowSkills(subject, grade)`; the ceiling for new islands is the
  window's top (`missionCeiling`). The route still goes lowest level first, so G+1/1 comes after G is done.
- Islands map: `buildSkillMap(…, { grade })` lists only window skills. Rotation "has work" looks only at them.
- Evaluation: `createPlacement(…, { floor: window.from })` over window skills up to the class level (never the
  G+1 part: not-yet-taught material must not count as gaps). Failing at the floor gives "nivel sub clasa a II-a,
  semestrul 2" (`PlacementResult.floor`) and summary level = the semester just under the floor.
- Free play ("Exerciții din materii", Antrenament, teacher assignments) is NOT limited by the window.
- Tests: `tests/learningWindow.test.ts` (every grade × subject × semester).

## Mission planner — `planner/`

`planMission(skills, progress, { now, minutes = 10, subject?, ceiling? })` →
`{ steps: { kind, skillId, itemCount }[], totalItems, estimatedSeconds }`.

* **review**: up to 2 mastered skills whose review is due, most overdue first (3 items).
* **new**: at most 1 — **the next island on the route** (`route.ts`, below): a `gap` whose
  prerequisites are all ≥ practised (gap repair, in route order), else the first never-seen skill on
  the route whose prerequisites are all ≥ practised, within `ceiling` (6 items + 60 s explanation).
* **check**: 1 skill ready for its mastery check (`masteryCheck.items`, never shrunk).
* **practice**: 1–2 learning/practised skills (learning first, then due, then least recently seen).
* Review/practice/check never pick a skill with a prerequisite in `gap`.
* **Budget**: ⌊(minutes·60 − explanation) / 25 s⌋ items. Priority review₁ → new → check → practice₁
  → review₂ → practice₂; leftover budget tops up practice/new steps (≤ 10 items each).
* **Order shown**: review₁ (warm-up), check, new, practice₁, review₂, practice₂ — each skill once,
  so never the same skill twice in a row. Nothing to do ⇒ the earliest upcoming reviews.

## Island route — `planner/route.ts`

The child's map and the planner share ONE ordered path through a subject's skills, so islands are
conquered one after another instead of "randomly".

* `routeOrder(skills)`: Kahn's topological sort with a priority — among skills whose prerequisites are
  already on the route, the lowest (grade, semester) first, then the order the skills are authored in
  `content/skills/**` (registry order). Every prerequisite comes before its dependants; the route never
  goes back to an earlier level (content validation keeps prerequisites at or below a skill's level).
  Prerequisites outside the set are ignored; a cycle cannot loop. `routeIndex` = skillId → position.
* `newCandidates(skills, progress, { ceiling })`: gaps with ready prerequisites (route order), then
  never-seen skills with ready prerequisites within the ceiling (route order). `nextIsland` = the first.
  The planner's `new` step takes it; a due review still opens the mission (warm-up) and a check /
  practice still run, as before.
* **Why it was "random" before:** `new` was sorted by *prerequisite depth* first (then level), so a
  shallow grade I geometry skill (depth 1) came before grade 0 addition (depth 2), and grade III numbers
  before grade I subtraction — while the map showed a grade/semester grid in alphabetical order with no
  visible sequence, and placement-known skills were shown as "Cucerită" like real achievements.
* Read model (`learner/readModels.buildSkillMap`, `getSkillMap`): nodes in route order with `route`
  (position), `next` (the planner's next island, same ceiling as the mission) and `known` (mastered by
  the level check and not practised since — placement seeding never stamps `stateChangedAt`). The map
  shows numbered stops on a dotted path, the next island highlighted, known islands as "Știi deja"
  (skipped), with filter chips (Toate / De făcut / În lucru / Gata / Ascunse) and a remembered toggle for
  locked islands.

## Content packs (lazy content, docs/PLAN.md §10)

A child only downloads the subjects and grades they use; the engine stays synchronous over what is loaded.

* **Skill index** (`src/engine/content/registry.ts`, always loaded, precached): every skill of every subject
  and grade from `content/skills/**` (eager glob). `getAllSkills` / `getSkill` / `getSkillsBySubject` — so
  placement, planner, route, map, availability and cross-subject prerequisites (geo → mat, fiz → mat) work
  without any pack.
* **Packs** (`src/engine/content/packs/<packId>.ts`, one lazy chunk group each): `packId = <subject>-<band>`,
  band `p` = grades 0–IV, `g` = V–VIII (`packIds.ts`; 16 packs: `mat-p`, `mat-g`, `rom-p`, `rom-g`, `eng-p`,
  `eng-g`, `stiinte-p`, `logic-p`, `civ-p`, `ist-p`, `ist-g`, `geo-p`, `geo-g`, `bio-g`, `fiz-g`, `chim-g`).
  A pack module imports `virtual:ludiko-pack/<packId>` (its static items + explanations) and the generator
  modules its skills use (which self-register and import their `content/data` datasets).
* **Build split** (`scripts/contentPacksPlugin.ts`, a Vite plugin also active in vitest): splits
  `content/{items,explanations}` by record — an item goes to its skill's pack, an explanation to the pack of
  every skill/item referencing it (or whose id it is) — so file names do not matter. After bundling it
  lists the chunks reachable only through packs; `vite.config.ts` removes them from the workbox precache.
* **Registry over loaded packs**: `registerPack`, `isPackLoaded`, `isSkillContentLoaded`;
  `getItemsForSkill` / `getExplanation` return nothing until the skill's pack is loaded, and
  `generateItems` throws "Unknown generator … is its content pack loaded?".
* **Async boundary** (`src/engine/content/packs.ts`): `ensurePacks(ids)`, `ensureContentForSkills(skills)`,
  `ensureContent(subject, maxGrade?)`, `packsFor({ subjects, maxGrade })`, `packsForSkills`, `prefetchPacks`
  (sequential, never throws). Callers:
  * `learnerService.getTodayMission` / `getTodayBits` / `placementNext` await the packs of the skills they
    return, so Mission/Bit/Placement pages stay synchronous;
  * `<ContentGate packs>` / `usePacks` (`src/ui/content/ContentGate.tsx`) — `/practice/:skillId`, exam runs
    (`blueprintSkills(bp)`), the skill picker list; loading / friendly offline error with retry;
  * ClassAssignmentPage, ChallengePage, `initRoomGame` (host builds race items), admin report rebuild await
    `ensureContentForSkills` first;
  * `skillHasItems` trusts a declared `bank` source and `skillUsable` answers optimistically (uncached)
    until the skill's pack is loaded.
* **Offline**: the learner home calls `prefetchProfileContent(grade, subjects)` (`src/learner/prefetch.ts`)
  once rendered: packs of the child's playable subjects for grades ≤ theirs, math and Romanian first, the
  child's own band first, one at a time in idle time (skipped with Save-Data). The service worker caches
  every non-precached `/assets/*.js` with CacheFirst (`ludiko-packs`, hashed so immutable).
* **Tests**: `tests/setup.ts` calls `loadAllContentForTests()` (`tests/helpers/loadAllContent.ts`, eager glob
  of every pack), so tests keep calling `generateItems` / `getItemsForSkill` synchronously.
  `tests/contentPacks.test.ts` checks the split loses nothing, every pack alone registers the generators its
  skills use (`vi.resetModules`), pack sizes, and what grade I / VIII profiles download.
* **Adding content**: a new subject or band needs `src/engine/content/packs/<packId>.ts`; a new generator
  module must be imported by the pack(s) whose skills use it (the per-pack test fails otherwise). Keep
  gimnaziu-only datasets out of modules primary generators import (e.g. `romGimVocabData.ts`).

Numbers (2026-11, `npm run build`): index 412 KB raw / 43 KB gzip; largest pack `ist-g` 405 / 95 KB;
grade I child's packs 151 KB gzip, grade VIII 601 KB gzip; precache 5.4 MB → 2.7 MB. Before: one 2.2 MB
(352 KB gzip) registry chunk + a 977 KB (298 KB gzip) generators chunk loaded before the learner home.

## Duel layout (two on one phone, face to face)

"Doi pe același telefon" (`/interactive` -> `/game/interactive`, `InteractiveGamePage`) puts the phone between the two
players: the screen is two equal halves with a 44 px strip between them (`DuelSplit.tsx`). **Player 1 plays the bottom
half, player 2 the top half, turned 180 degrees** (`rotate-180`), so each child reads their own half the right way up.
The strip holds the exit button and, for the timed memory game, the clock (twice, once turned). The page never scrolls
(`fixed inset-0`), and every game draws inside its half: a name bar (avatar, name, score + thin progress bar for the
races), then the game.

* **Items** are drawn with `ItemLayoutContext = 'compact'` (provided by `ItemQuestionCard compact`): shorter prompt,
  prompt/option visuals at `size="xs"` (150 px), no read-aloud / how-to line (two children, one speaker), 48 px
  targets. Number-input and numeric fill-gap put the prompt + answer box left and a 48 px `Numpad` right (`ItemShell`
  `aside`); the compact numpad does not listen to the physical keyboard (two numpads would take the same key). order /
  sort / match have their three controls in one row; after an answer the verdict (and for a wrong one the right
  answer) **replaces the controls** instead of growing the card, except choice / true-false / hotspot / fill-gap with
  options, whose options stay on screen with the right one green (`revealInPlace`). A wrong answer moves on by itself
  (`wrongAutoMs`), no "Mai departe".
* **Fit**: `FitContent` scales a half's content down with CSS `zoom` (never below 85 %, so 48 px targets stay over
  40 px) when it is taller than the half, and only past that scrolls **inside the half**. It measures at scale 1, so the
  scale never flickers.
* **Memory** boards (`InteractiveMemoryPanel`) measure their half and pick the column count that makes the biggest
  square cards (`bestMemoryGrid`); at most **20 pairs** in a duel (`DUEL_MAX_MEMORY_PAIRS`) so 44 px cards fit a 360 px
  phone. "Ce lipsește?" (`MissingBoard compact`): one or two rows of ~56 px pictures, the four answers in one row.
* **What a duel cannot show** — one list, `src/services/duelSupport.ts`: `DUEL_UNSUPPORTED_ITEM_TYPES`
  (`read-and-answer`: a passage needs the whole screen; `listen-and-answer`: two audio prompts at once), typed free-text
  `fill-gap` (the OS keyboard would cover a half), `order` with more than 8 cards (`duelItemSupported(item)`), and
  `DUEL_UNSUPPORTED_GAMES` (empty: every wizard tile has a half layout). `GameSettings.duel` (set by `toRoomSettings`
  for the duel context, local games only) makes `gameKind` return `'duel'`: `buildGameItems` skips those items and picks
  other items of the same skill, `skillUsable(id, 'duel')` is false when nothing is left (the skill picker greys it
  with "Nu se poate juca pe jumătate de ecran", `play.notPlayableDuel`). Both types are also kept out of every race by
  `allowedTypes`, so no skill with only passages (the text-comprehension skills) is offered for games at all.
* Tests: `tests/duelLayout.test.tsx` (halves, rotation, every item type compact, exclusions, wizard).

## Study plan ("Planul meu de studiu", `src/studyPlan/`, `src/ui/studyPlan/`)

After a test with at least one wrong answer the child gets ONE plan per test run: a section per skill with a wrong answer, in
route order (`routeOrder`), each with **Unde ai greșit** (the child's own wrong items, read only), **De ce?** (`diagnose.ts`),
**Hai să învățăm** (the skill's explanation frames + 1-2 freshly generated worked examples, `worked.ts`), **Exersează**
(`PRACTICE_ITEMS` = 5 items through `SessionRunner`, so mastery/rewards are recorded as usual) and, at the end of the plan,
**Testul de verificare** (`retest.ts`: 2-3 items per skill, at most `RETEST_MAX_ITEMS` = 12, mixed). Result "Înainte: 2/5 · Acum: 5/5";
a skill that passes is `fixed`, one that does not stays in the plan with a new "De ce?" from the re-test answers and a new round.
* **Entry points** ("Vezi planul de studiu", `PlanEntry`): level-evaluation report + celebration (`EvaluationPlanEntry`, built from
  `PlacementRecord.log`), Testul-fulger result (`ChallengePage`), exam practice results (`ExamRunPage`, `ExamGimRunPage`, gentle wording).
  The learner home shows `PlanHomeCard` ("Ai un plan de studiu: 3 lucruri de reparat"), `/learn/plans` lists them, the parent page
  has `ParentPlans` (one short line per open plan). Routes `/learn/plan/:planId`, `/learn/plans` are lazy.
* **Plan creation is idempotent**: the id comes from source + ref + run time (`planIdFor`), `ensurePlan` returns the stored plan, so
  reopening the same results never makes a second one.
* **Storage** (`store.ts`): localStorage `ludiko-studyplans-<profileId>`, this device only, never synced, no cloud field, no rules change
  (PRIVACY_DATA_MAP D18). Newest 10 plans, none older than 60 days, every read validated field by field (answers through
  `sanitizeEntry` of the evaluation log codec). Only skill ids, bounded answer text, timestamps and counters are stored.
  Deleted with the profile.
* **Diagnosis** (`diagnose.ts`, pure, unit-tested in `tests/studyPlanDiagnose.test.ts`): works on the compact text form and returns a
  language-free `{kind, params}`; the UI renders `studyPlan.why.<kind>`. Number answers (most specific first): `remainder` (division
  remainder ignored), `order-of-ops` / `parens-ignored` (the answer equals the left-to-right result), `wrong-op` (another operator on the
  same operands), `echo-operand`, `carry` / `borrow` (column slips), `zeros` (power of ten), `off-by-place` (10 / 100), `column-swap` /
  `swapped-digits`, `off-by-one`, `table-step`, `sign`, else `number-other`. True/false: `tf-math-*`, `tf-said-*`. Choice and text:
  `chosen` (+ the item's explanation), `diacritics`, `spelling`, `text-other`. Order / sort / match: `order-swap`, `order-reversed`,
  `order-positions`, `sort`, `match`. No answer: `no-answer`; anything else: `fallback` ("Încă nu ai exersat destul aici"). Wording
  never blames ("Se pare că...", "Atenție la...").
* **Worked examples** (`worked.ts`, `expr.ts`): deterministic (seeded by plan id + skill + round); column addition/subtraction with the
  carry/borrow highlighted, order of operations step by step, inverse operation for equations, otherwise the item's own explanation.
* **Strings** live in the lazy module `src/studyPlan/strings.ts` (registered with `i18n.addResourceBundle`, ro + en), NOT in
  `ro.json`/`en.json`: those are in the entry chunk, which has a size budget.
* **Not done on purpose**: the daily planner does not prefer plan skills (it needs a hook in `planMission` and the learner reading
  device storage, which would make `planDay` impure); a failed mastery check does not create a plan (the check is 3 items of one skill,
  the bit already explains and retries). `PlanSource` has `'mission'` reserved for that.
* Tests: `tests/studyPlanDiagnose.test.ts`, `tests/studyPlanCore.test.ts` (build, retest, store caps/validation/privacy, worked examples),
  `tests/studyPlanUi.test.tsx` (the flow wrong -> plan -> learn -> practise -> re-test -> result, entries from the report and Testul-fulger).

## Simulation (tests/engine.simulation.test.ts)

Grade II learner who knows only grade 0 (13 gaps after placement): with pLearn 0.2/item and 8 % slips,
all gaps close in ~13–15 daily missions; a slow learner (pLearn 0.04, 15 % slips) closes them in
~35–45. Every mission stays ≤ 10 minutes.

## English as a foreign language, primary (`eng.*.0`–`eng.*.4`)

41 skills for grades 0–IV (programa *Limba modernă 1*, tagged `LM1-CP-IV-2013`, codes to verify), British spelling.
Content: `content/skills/eng/grade0–4.json`, `content/explanations/eng/grade0–4.json` (3 frames each) and the curated
datasets `content/data/eng/primary-{vocab,lists,grammar,reading}.json` (all own work, `ai-draft`, awaiting an English teacher).
Generators (`src/engine/items/generators/engPrimary*.ts`): `eng-primary-vocab` (picture↔word, ro↔en, odd one out,
match, sort, true/false), `eng-primary-number` (1–10/20/100), `eng-primary-calendar` (days, months, seasons),
`eng-primary-time` (o'clock … quarter to, five-minute steps), `eng-primary-grammar` (gap / translate / true-false /
word order over the sentence bank, plus adjective opposites), `eng-primary-greet`, `eng-primary-read` (original 30–70
word texts + 3 questions). Prompts are Romanian with an English version; distractors come only from words already taught.

**Listening (no recorded audio).** An English word or phrase taught inside a prompt or explanation frame is written
between `«…»` (e.g. `ro: "Ascultă și alege imaginea: «cat»."`). `src/ui/speech/englishSpeech.ts` extracts the marked text;
`ItemShell` shows an extra "Ascultă" button for `eng` items of grades 0–II, `FramesPlayer` for the frames of every `eng`
skill, and the reading passage is read with an English voice. `useReadAloud('en')` / `<ReadAloudButton lang="en">` pick an
English voice (en-GB first, then en-US) regardless of the UI language; without an argument nothing changes. The button is
hidden when the device has no English voice.

## English V–VIII (`eng.*.5` – `eng.*.8`)

47 skills (11 / 12 / 12 / 12) following *Limba modernă 1, gimnaziu* (A1+ → A2/B1; competence codes `LM1-V-VIII-2017`, to verify):
vocabulary by topic, present simple/continuous, past simple/continuous, present perfect, future forms, questions and
negatives, articles, plurals, countable/uncountable, comparatives, modals, prepositions, pronouns, adverbs of frequency,
conditionals 0/1, passive, reported speech (basics), phrasal verbs, word formation, verb patterns, reading and functional
language (shopping, directions, invitations, opinions/phone/email). Grade V skills hang on the grade IV skills
(`eng.present.4`, `eng.continuous.4`, `eng.questions.4`, `eng.jobs.4`, `eng.wordorder.4`, `eng.reading.4`, `eng.adjectives.4`).

Generators (`src/engine/items/generators/engGim*.ts`, data in `content/data/eng/gim-*.json`, British spelling): `eng-gim-verb`
(modes present, present-q, continuous, past, past-q, past-cont, future, perfect, perfect-vs, tense-mix; morphology rules in
`engGimData.ts`), `eng-gim-irregular` (66 irregular verbs, sets A/B), `eng-gim-noun` (plural, article, countable),
`eng-gim-adj`, `eng-gim-vocab` (23 topics), `eng-gim-order` (96 sentences), `eng-gim-quiz` (23 curated topics: gap entries
double as choice and true/false), `eng-gim-passive`, `eng-gim-reported`, `eng-gim-wordform`. Instructions are bilingual
(`Alege varianta corectă: <English>` / `Choose the correct option: <English>`); distractors are malformed or contradict the
cue, and `tests/engGimnaziu.test.ts` checks every answer and every distractor with an independent grammar judge.
Reading banks (`content/items/eng/gim5-8.json`): 20 original texts of 83–153 words (rising by grade), 4 questions each.
Explanations (3 frames, ro + en) are in `content/explanations/eng/grade5-8.json` (no «…» listen markers yet).
All content is ai-draft / beta and needs review by an English teacher.
