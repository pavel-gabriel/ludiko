# Parent account & cross-device sync — contract

> Status: agreed design. Optional feature: Ludiko keeps working fully without it (local-first).
> Privacy rules from `docs/PLAN.md` §11 apply. The parent is the account holder and gives consent.

## 1. What it does

A parent creates an account (email + password, Firebase Auth) from the parent area. Their children's
profiles and progress then sync between devices (phone, tablet, a grandparent's phone), so a lost
phone no longer means lost progress.

## 2. Consent (shown before the account is created)

Plain-language screen that lists exactly what is stored in the cloud:
- the nickname, avatar, school grade (or "Grădiniță", stored as `stage: 'kinder'` with grade 0) and language of each child profile you sync;
- learning progress (skill states, stars, stickers, play days, missions, placement results).

- the **evaluation answer log** ("Vezi greșelile", added with the evaluation report): for each subject's
  level check, the last 60 answered items as compact snapshots (the question as shown, the answer the child
  gave, the correct answer, the skill id, right/wrong, time). It exists so the parent can see *which*
  questions were missed and why a gap was found. It holds only values the app itself produced (an option's text, a
  typed number), every text capped at 200 characters; it is replaced when the evaluation is redone and deleted with
  the child or the account. Practice, bits, missions and exam answers are **never** logged this way.

What is **never** stored: real names, birth dates, photos, the child's email, answers to practice / bit /
mission / exam items, location.

The parent ticks a checkbox. `consentAt` and `consentVersion` are saved. Links: privacy page (to be
written) and how to delete the account.

## 3. Firestore

```
families/{uid}                       // uid = parent's Firebase Auth uid (email provider only)
  consentAt: number
  consentVersion: string             // e.g. "2026-11-v1"
  createdAt: number
  updatedAt: number

families/{uid}/children/{profileId}
  profile: { id, nickname, avatar, grade, stage?, language, createdAt, updatedAt }   // NO recoveryCode, NO classLink
                                              // stage: only 'kinder' (Grădiniță 3–6), then grade == 0 (firestore.rules validChildProfile)
  progress: ProfileProgress                                                  // as stored locally
  updatedAt: number
  deviceId: string                   // random per-install id, for debugging conflicts only
  deleted?: boolean                  // tombstone so deletions propagate
```

The evaluation answer log is stored inside `progress.placements[subject]` as **`logJson`**: ONE string (a JSON
array of at most 60 entries with capped fields, `src/learner/evaluationLog.ts`). Rules cannot loop over a list, so
the string form lets them bound it: `logJson is string && size() <= 60000`, and a placement record may only have its
known keys (`subject, target, state, startedAt, updatedAt, completedAt, summary, logJson`), so no free-text key can
ride along. The client turns `log` ⇄ `logJson` at the cloud boundary (`progressForCloud` / `parseChildDoc`) and
re-sanitises every entry it reads (unknown keys dropped, strings cut, 60 entries). Cases in
`tests/rules/emulator-rules.mjs`, wording checks in `tests/familyRules.test.ts`.

Rules: only `request.auth.uid == uid` with a non-anonymous provider may read or write `families/{uid}/**`.
Field allowlists apply; `progress` must stay under ~900 KB (doc limit 1 MiB; missions are already
capped at 14). The rules go in a clearly delimited section of `firestore.rules`.

## 4. Sync & merge (pure, unit-tested)

Triggers: sign-in, app start (if signed in), after a bit/placement/practice session (throttled to at
most once a minute), and coming back online. Strategy: pull remote → `merge(local, remote)` →
save locally → push if changed.

Merge rules (deterministic, no data loss):
- **profile fields:** the newer `updatedAt` wins.
- **skills[skillId]:** keep the record with more evidence, compared by `(lastSeen, attempts)`
  lexicographically. Never lower `attempts` or `correct`.
- **stars:** max. **stickers:** union. **playDays:** union, sorted.
- **placements[subject]:** a completed placement beats an in-progress one; otherwise the newer `updatedAt` wins.
  The answer log (`log`) belongs to one evaluation (same `startedAt`): when both sides have the same one the logs are
  united (by time + skill + question) and the newest 60 kept; a different evaluation brings only its own log.
- **levelHistory[subject]:** union by `at`, sorted. **missions:** by (day, subject), keep the one
  with more steps done; keep the last 14.
- **deleted tombstone:** if either side is deleted and newer, delete locally too.

A child profile created on device B, while signed in to the same family, appears on device A on its next sync.

## 5. UI

- Parent area (`/learn/parent`), "Cont de părinte" card:
  - **Signed out:** create an account / sign in / forgot password.
  - **Signed in:** email, the synced children, last sync time, "Sincronizează acum", sign out,
    **delete the cloud account** (deletes `families/{uid}/**` + the Auth user, after confirmation; local data stays), and
    **export** (download JSON of everything stored).
- `/profiles`: a small cloud badge on synced profiles. On a new device after sign-in: "Am găsit 2 copii în cont" → import.
- Never show the parent's email or account UI on child screens.

## 6. Out of scope

Payments, multiple parents per family, teacher access to family data.
