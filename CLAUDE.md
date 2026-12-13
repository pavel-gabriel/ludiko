# Ludiko - Educational Math Games for Kids

## Quick Reference
- **Stack**: React 19 + TypeScript + Vite 6 + Tailwind 3 + Firebase (Auth, RTDB, Firestore)
- **Build**: `npm run build` (tsc + vite build) | **Test**: `npm test` (vitest)
- **Deploy**: GitHub Pages via `.github/workflows/deploy.yml` (push to main)
- **Path alias**: `@/` = `src/` (configured in vite.config.ts + tsconfig.json)
- **Base URL**: `/ludiko/` (GitHub Pages subpath)

## Product Direction (v2)
- **Read `docs/PLAN.md` first** — Ludiko is becoming a free tutor that checks a child's level, finds gaps
  (skill graph across grades, tagged with RO programa competences) and fixes them through play; offline-first PWA.
- Evidence/market: `docs/MARKET_RESEARCH.md`. Track roadmap progress via the checkboxes in `docs/PLAN.md` §13.
- **Content & IP rules are mandatory: `docs/LEGAL_CONTENT_POLICY.md`.** Never copy textbook/workbook/exam
  text or images; only own, CC0/CC BY/CC BY-SA, public-domain or official-text material (no NC/ND, no GPL in
  the bundle). Every third-party asset/library goes in `content/credits.json`; `provenance` on content records;
  enforced by `tests/contentPolicy.test.ts` (runs before deploy).
- Current code below is v1; games will be rebuilt as modes over a shared item model.

## Working Rules: Agent Orchestration
- **Default to orchestration:** split work into independent parts and run them as **parallel sub-agents**
  (isolated worktrees) whenever possible; the main session plans, writes shared contracts first, merges,
  resolves conflicts, verifies in the browser and reports.
- **Pick the most efficient model per task (consumption vs. ROI):**
  - `haiku` — small, well-specified, mechanical tasks (config, simple services, CI scripts, data entry).
  - `sonnet` — default for features, UI, generators, tests, content drafting.
  - `opus` — only where reasoning quality pays off (core algorithms, architecture, tricky integrations).
  - Effort: `low`/`medium` by default; `high` only for child-facing UX or complex logic.
- Before parallel work, commit a **shared contract** (types/interfaces/data shapes) so agents don't collide.
- Agents' worktrees may start from `main`: every agent prompt must begin with merging the working branch.
- Each agent: own i18n namespace, lazy routes, no new deps unless approved, follow the content/IP policy,
  run `npm test`, `npm run build`, `npm run check:size`, commit locally, never push.

## Architecture

### Routes (src/app/AppRoutes.tsx)
`/` HomePage | `/create` CreateRoom | `/join` JoinRoom | `/lobby` LobbyPage | `/game` GameRouter

### Game Types (src/components/games/)
- **MathRace/** — Math questions, Race to Finish or Timed Sprint modes. Also serves the
  numeric games via `generateNumericQuestion()` + `Question.kind`: **Equations**
  (`equations`, find the missing number e.g. `a + 7 = 15` for + − × ÷, rendered by
  `EquationExpression.tsx`), **Counting**, **Number Sequence**
- **ShapeMatch/** — Tap the correct shape, Race to Finish only
- **MemoryGame/** — Card flip matching pairs

### Duel / "Doi pe același telefon" (src/components/games/InteractiveGame/)
Face to face: `DuelSplit` = two equal halves, player 1 at the bottom, player 2 on top turned 180° (`rotate-180`), exit in the
middle strip; every game and item type draws INSIDE its half (items via `ItemLayoutContext` 'compact', memory boards size
their own grid, content scales/scrolls inside the half only). What cannot be shown there is ONE list in
`src/services/duelSupport.ts` (`DUEL_UNSUPPORTED_ITEM_TYPES`, `duelItemSupported`, `DUEL_MAX_MEMORY_PAIRS`; the wizard greys out
such skills with "Nu se poate juca pe jumătate de ecran", duel generation skips them). Details: docs/ENGINE.md "Duel layout".

### Learning window (src/learner/window.ts)
Daily challenges, islands and the evaluation for grade G use only skills from semester 2 of G−1 to semester 1 of G+1
(`learningWindow`, `windowSkills`); the evaluation stops at the class level. Free play is not limited. docs/ENGINE.md.
Grade change (parent area `GradeChangeCard`, or the profile edit form) → `profileStore.update` → `learnerService.restartForGrade`:
every evaluation becomes a fresh one for the new grade (a later `startedAt` wins in the family merge); skill progress stays.

### Anonymous usage stats (src/telemetry/)
Contract `types.ts` (versioned). On by default, opt-out in Settings (`settingsStore.telemetry`; GPC/DNT = default off). Only an
anonymous random device id (rotated every 30 days): never IPs, names, nicknames, emails, free text or profile ids. The app imports
only `track.ts` (stub: `track(name, data)`, `trackPage`, `setTelemetryEnabled`); the client (`client.ts`) loads lazily. Pure parts:
`core.ts` (injected deps), `session.ts`, `buffer.ts`, `encode.ts` (packed wire format bounded by the `telemetry` rules in
`firestore.rules`), `transport.ts` (Firestore REST, no SDK). Admin: `/admin` tab "Statistici de utilizare" (`aggregate.ts`,
`components/admin/Usage*.tsx`, dev fixture page `/dev/usage`). New event or field: change `types.ts`, `encode.ts`, the rules and
`tests/rules/emulator-rules.mjs` together, and update `docs/PRIVACY_DATA_MAP.md` + `src/legal/privacy.ts`. Retention 180 days:
`scripts/privacy/cleanup-telemetry.mjs`. Details: docs/ADMIN.md "Usage stats".

### Study plan (src/studyPlan/, src/ui/studyPlan/)
After a test with a wrong answer ("Vezi planul de studiu" on the evaluation report, Testul-fulger and exam results): one plan per run, a
section per skill (Unde ai greșit / De ce? via pure `diagnose.ts` / Hai să învățăm with worked examples / Exersează / Testul de verificare).
Routes `/learn/plan/:planId`, `/learn/plans`; learner-home `PlanHomeCard`, parent `ParentPlans`. Stored ONLY on the device
(localStorage `ludiko-studyplans-<profileId>`, PRIVACY_DATA_MAP D18; not synced). Strings in lazy `src/studyPlan/strings.ts`, not ro/en.json
(entry-chunk budget). Details: docs/ENGINE.md "Study plan".

### Cei mici, 3–6 ani (src/little/, routes `/mici`, `/mici/:game`)
Voice-first games for kindergarten children (no reading, ≥64px targets, hold-to-exit, no timer, gentle feedback, drag + tap fallback).
Contract `src/little/types.ts` (`LittleGameModule` = seeded `makeRound` + `TaskView`); games in `src/little/registry.ts` (add one:
`games/<id>/`, set `load`, `levels`, `ready`). Profile "Grădiniță (3–6 ani)" = `stage: 'kinder'` + grade 0 (`src/profiles/stage.ts`;
synced, rules allow only that), redirected from the learner area to `/mici`. Progress only on the device (`ludiko-little-<profileId>`,
PRIVACY_DATA_MAP D21). Strings in lazy `src/little/strings.ts`. Details: docs/LITTLE.md.

### Setup wizard (src/components/setup/, teacher: src/components/teacher/SessionConfig.tsx)
- Step 1 "Ce jucăm?" (`GamePicker`): ONE games zone: `FilterChips` (Toate · Matematică · Toate materiile · Memorie și atenție;
  `GAME_FILTERS`, `GAME_TAGS`, `tilesFor`, kept by the wizard for the visit only) above a single grid of equal tiles (`GAME_TILES`):
  Exerciții din materii (`race`; step 2 picks skills), Memorie, Calcule, Ecuații, Numărăm, Șirul numerelor, Forme. Sprint is not a tile.
  A filter that hides the chosen game un-chooses it (`withFilter`, `SetupChoices.gamePicked`, `gameIssue` blocks Înainte).
  `withGame`, `chosenGame` in setupModel.ts. There is no "Jocul clasic" card any more.
- Step 2 is "Ce exersăm?" (skills; in rooms/teacher sessions it starts with "Cum jucăm?" Cursă/Sprint via `PaceChooser`),
  "Ce imagini?" (memory) or "Setări joc" (`ClassicOptionsStep`: operations + "Câte operații?", shape mode, Cursă/Sprint in rooms);
  a classic game without settings skips it (`stepsFor(context, choices)`).
- Calcule/Ecuații with `settings.operationCount` 2 or 3 (absent = 1): `src/services/mathExpression.ts` (precedence, whole numbers,
  range, operation mix; expression stored in `Question.terms/ops/unknownIndex`, generated once by the host). Rules in database.rules.json.

### Game Flow
1. Host creates room → RTDB `rooms/{id}` with code, players, settings
2. Others join by 6-char code → `joinRoomByCode` queries RTDB `orderByChild('code')`
3. Host clicks Start → status='playing' → all navigate to `/game`
4. GameRouter picks component by `room.settings.gameType` (pickers group types into
   Math / Other via `GAME_TYPES[].category` + `GameTypePicker`; `usesOperations()` gates the +−×÷ setting)
5. Each player tracks own question via `localIndex` (local state)
6. Only correct answers call `recordCorrectAnswer` (RTDB progress)
7. Game ends when host finishes all questions (Race) or timer expires (Sprint)
8. Results: "Replay" resets room to waiting, "New Game" goes to home

### State Management
- **Zustand stores** (`src/store/`): roomStore (room + currentPlayer), settingsStore (persisted prefs), gameStore
- **Firebase RTDB**: Live room state, player progress, game phase sync
- **Firebase Firestore**: Game history for persistent leaderboard
- **Local state**: localIndex, timer, countdown — all per-component

### Services (src/services/)
- `firebase.ts` — Lazy init, guarded by `firebaseEnabled` flag (works without env vars)
- `roomManager.ts` — CRUD rooms in RTDB, join by code, disconnect cleanup
- `session/` — `GameSessionPort` (what game pages use): `localSession.ts` (in memory; solo + two-on-one-phone rooms have `room.local`, no Firebase/network) or `rtdbPort.ts` (multiplayer, lazy-imported so Firebase stays out of solo chunks); pick via `useSessionPort(room)`. `gameState.ts` = Firebase-free game plan builder
- `gameSession.ts` — Init game state, listen, record answers, advance phases
- `gameEngine.ts` — Pure functions: generate math/shape/memory questions
- `authService.ts` — Anonymous Firebase Auth (guarded by firebaseEnabled)
- `historyService.ts` — Firestore game history + leaderboard computation

### i18n (src/i18n/)
- Languages: `ro.json` (Romanian, default), `en.json`
- Detection: localStorage → navigator
- Page title updates dynamically via App.tsx

### Key Patterns
- `key={localIndex}` on QuestionCard/ShapeCard forces clean remount per question
- Content is lazy (docs/ENGINE.md "Content packs"): skill index always loaded; items/explanations/generators per
  subject × grade band in `src/engine/content/packs/<id>.ts` — await `ensureContentForSkills` / `<ContentGate>` before
  generating items; a new generator module must be imported by the pack(s) that use it
- Sounds via Web Audio oscillators (`src/utils/sounds.ts`), respects settingsStore.soundEnabled
- Firebase env vars from `.env` locally, GitHub Actions secrets in CI
- SPA routing on GitHub Pages: `public/404.html` + redirect script in `index.html`

## Firebase Config
- Project: `ludiko-2e197`
- RTDB rules: `database.rules.json` — `.read` at `/rooms` level for join queries
- Firestore rules: `firestore.rules`
- All env vars prefixed `VITE_FIREBASE_*`

## Conventions
- Components: PascalCase files, one component per file
- Styles: Tailwind utility classes, custom colors prefixed `ludiko-`
- No semicolons in some files (mixed — not enforced)
- Tests in `tests/` directory, vitest + jsdom + @testing-library/react
