import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChoiceItem, FillGapItem, Item, ItemResult, NumberInputItem, SubjectId } from '@/engine/types'
import { learnerService } from '@/learner'
import { PLACEMENT_LOG_MAX, type PlacementLogEntry } from '@/learner/contract'
import { answerText, appendLog, visualText, buildLogEntry, decodeLog, encodeLog, LOG_JSON_MAX, LOG_TEXT_MAX, mergeLogs, sanitizeLog } from '@/learner/evaluationLog'
import { AHEAD_MIN_SKILLS, NEAR_MAX_MISSING, verdictFor } from '@/learner/evaluationOps'
import { _resetMemoryForTests } from '@/profiles/db'
import { createProfile, getProgress } from '@/profiles/profileService'
import { merge, parseChildDoc, progressForCloud, toFamilyChild } from '@/family/merge'
import type { Grade } from '@/engine/types'

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).getTime()
const MAR_20 = at(2027, 3, 20)

const provenance = { id: 'p', kind: 'item', title: 't', author: 'Ludiko', source: 'own', licence: 'OWN' } as const
const choice = (skillId: string, n: number): ChoiceItem => ({
  id: `${skillId}#${n}`,
  skillId,
  type: 'choice',
  difficulty: 1,
  reviewStatus: 'beta',
  provenance,
  prompt: { ro: `Cât face 7 + ${n}?` },
  options: [
    { id: 'ok', text: { ro: String(7 + n) } },
    { id: 'no', text: { ro: String(8 + n) } },
  ],
  correctId: 'ok',
})
const result = (item: Item, correct: boolean, response: ItemResult['response']): ItemResult => ({ itemId: item.id, correct, response, timeMs: 5 })

beforeEach(() => {
  _resetMemoryForTests()
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(MAR_20)
})
afterEach(() => vi.useRealTimers())

describe('verdict vs. the child\'s grade', () => {
  const target = { grade: 2 as Grade, semester: 1 as const }
  const v = (over: Partial<Parameters<typeof verdictFor>[0]>) =>
    verdictFor({ grade: 2, target, reached: { grade: 2, semester: 1 }, missingCount: 0, ...over })

  it('no gaps at the class level: "at"', () => {
    expect(v({}).kind).toBe('at')
    expect(v({ reached: { grade: 2, semester: 2 } }).kind).toBe('at')
  })

  it('no gaps and later-grade skills already mastered: "above"', () => {
    expect(v({ aheadCount: AHEAD_MIN_SKILLS }).kind).toBe('above')
    expect(v({ aheadCount: AHEAD_MIN_SKILLS - 1 }).kind).toBe('at')
    // gaps cancel "above"
    expect(v({ aheadCount: 9, missingCount: 1 }).kind).toBe('near')
  })

  it('a few things to catch up, or still inside the class\'s grade: "near"', () => {
    expect(v({ missingCount: 1 }).kind).toBe('near')
    expect(v({ missingCount: NEAR_MAX_MISSING, reached: { grade: 1, semester: 2 } }).kind).toBe('near')
    expect(v({ missingCount: 12, reached: { grade: 2, semester: 1 } }).kind).toBe('near') // same grade, earlier semester
    expect(v({ missingCount: 0, reached: { grade: 1, semester: 2 } }).kind).toBe('near') // unknowns, not gaps
  })

  it('working at an earlier grade with more to catch up: "below"', () => {
    expect(v({ missingCount: NEAR_MAX_MISSING + 1, reached: { grade: 1, semester: 2 } }).kind).toBe('below')
    expect(v({ missingCount: 9, reached: { grade: 0, semester: 1 } }).kind).toBe('below')
    expect(v({ missingCount: 9, reached: null }).kind).toBe('below')
  })

  it('carries the numbers the screens show', () => {
    expect(v({ missingCount: 4, reached: { grade: 1, semester: 1 } })).toEqual({
      kind: 'below',
      grade: 2,
      reached: { grade: 1, semester: 1 },
      missingCount: 4,
    })
  })
})

describe('evaluation answer log', () => {
  const entry = (i: number, correct = false): PlacementLogEntry => ({
    at: i,
    skillId: 'mat.add.20',
    type: 'choice',
    prompt: `Întrebarea ${i}`,
    options: ['a', 'b'],
    correctText: 'a',
    answerText: 'b',
    correct,
  })

  it('keeps only the last 60 entries', () => {
    let log: PlacementLogEntry[] | undefined
    for (let i = 0; i < 75; i++) log = appendLog(log, entry(i))
    expect(log).toHaveLength(PLACEMENT_LOG_MAX)
    expect(log![0].at).toBe(15)
    expect(log!.at(-1)!.at).toBe(74)
  })

  it('snapshots the question as shown, the answer and the correct answer, with every text capped', () => {
    const item = choice('mat.add.10', 3)
    const e = buildLogEntry(item, result(item, false, { type: 'choice', selectedId: 'no' }), 99)!
    expect(e).toEqual({
      at: 99,
      skillId: 'mat.add.10',
      type: 'choice',
      prompt: 'Cât face 7 + 3?',
      options: ['10', '11'],
      correctText: '10',
      answerText: '11',
      correct: false,
    })
    const long = { ...item, prompt: { ro: 'x'.repeat(900) } }
    expect(buildLogEntry(long, result(long, true, { type: 'choice', selectedId: 'ok' }), 1)!.prompt.length).toBeLessThanOrEqual(LOG_TEXT_MAX)
    expect(buildLogEntry({ ...item, skillId: 'nope.nothing' }, result(item, true, { type: 'choice', selectedId: 'ok' }), 1)).toBeUndefined()
  })

  it('writes pictures out in words/emoji, in the question and in picture-only options', () => {
    expect(visualText({ kind: 'objects', icon: '🍌', count: 3 })).toBe('🍌🍌🍌')
    expect(visualText({ kind: 'money', amounts: [5000, 1000, 50] })).toBe('50 lei + 10 lei + 50 bani')
    expect(visualText({ kind: 'clock', hours: 3, minutes: 5 })).toBe('ceas: 3:05')
    const item: ChoiceItem = {
      ...choice('mat.add.10', 1),
      prompt: { ro: 'Câte banane sunt?' },
      visual: { kind: 'objects', icon: '🍌', count: 4 },
      options: [
        { id: 'ok', visual: { kind: 'objects', icon: '⭐', count: 2 } },
        { id: 'no', visual: { kind: 'objects', icon: '⭐', count: 5 } },
      ],
    }
    const e = buildLogEntry(item, result(item, false, { type: 'choice', selectedId: 'no' }), 1)!
    expect(e.prompt).toBe('Câte banane sunt? 🍌🍌🍌🍌')
    expect(e.options).toEqual(['⭐⭐', '⭐⭐⭐⭐⭐'])
    expect(e.correctText).toBe('⭐⭐')
    expect(e.answerText).toBe('⭐⭐⭐⭐⭐')
    expect(JSON.stringify(e)).not.toMatch(/\[objects\]|\[imagine\]/)
  })

  it('writes the answer as text for typed and fill-the-gap items too', () => {
    const num: NumberInputItem = { ...choice('mat.add.10', 1), type: 'number-input', correct: 8 } as unknown as NumberInputItem
    expect(answerText(num, { type: 'number-input', value: 9 })).toBe('9')
    const gap = { ...choice('mat.add.10', 1), type: 'fill-gap', template: { ro: '{{gap}} + 7 = 15' }, correct: '8' } as unknown as FillGapItem
    expect(answerText(gap, { type: 'fill-gap', value: '7' })).toBe('7')
    expect(answerText(choice('mat.add.10', 1), { type: 'true-false', value: false })).toBe('Fals')
  })

  it('sanitises whatever comes back: unknown keys dropped, strings cut, 60 entries, bad rows ignored', () => {
    const dirty = [
      { ...entry(1), profileId: 'secret', note: 'free text' },
      { ...entry(2), prompt: 'y'.repeat(999) },
      { at: 'x' },
      'text',
      ...Array.from({ length: 80 }, (_, i) => entry(100 + i)),
    ]
    const clean = sanitizeLog(dirty)
    expect(clean).toHaveLength(PLACEMENT_LOG_MAX)
    expect(clean.every((e) => !('profileId' in e) && !('note' in e))).toBe(true)
    expect(sanitizeLog([dirty[1]])[0].prompt.length).toBeLessThanOrEqual(LOG_TEXT_MAX)
    expect(sanitizeLog('nope')).toEqual([])
  })

  it('travels as one bounded string and decodes back; a doctored string is harmless', () => {
    const log = Array.from({ length: 60 }, (_, i) => entry(i))
    const json = encodeLog(log)!
    expect(typeof json).toBe('string')
    expect(json.length).toBeLessThanOrEqual(LOG_JSON_MAX)
    expect(decodeLog(json)).toEqual(log)
    expect(encodeLog([])).toBeUndefined()
    expect(decodeLog('not json')).toEqual([])
    expect(decodeLog('x'.repeat(LOG_JSON_MAX + 1))).toEqual([])
    expect(decodeLog(JSON.stringify([{ ...entry(1), secret: 'x' }]))[0]).not.toHaveProperty('secret')
  })

  it('two devices\' logs of the same evaluation are united, deduplicated and capped', () => {
    const a = Array.from({ length: 40 }, (_, i) => entry(i))
    const b = Array.from({ length: 40 }, (_, i) => entry(i + 30)) // 10 shared
    const m = mergeLogs(a, b)
    expect(m).toHaveLength(PLACEMENT_LOG_MAX)
    expect(m.at(-1)!.at).toBe(69)
    expect(mergeLogs(b, a)).toEqual(m) // order of the sides does not matter
  })
})

describe('the placement records the answers; the report lists the mistakes', () => {
  async function evaluate(subject: SubjectId, grade: Grade, knows: boolean) {
    const p = await createProfile({ nickname: 'Ana', avatar: '🦊', grade, language: 'ro' })
    let n = 0
    for (let i = 0; i < 80; i++) {
      const r = await learnerService.placementNext(p.id, subject, MAR_20)
      if ('unavailable' in r) throw new Error('unavailable')
      if (r.done) break
      const results: boolean[] = []
      for (let k = 0; k < r.itemCount; k++) {
        const item = choice(r.skillId, ++n)
        results.push(knows)
        await learnerService.recordItemResult(
          p.id,
          item,
          result(item, knows, { type: 'choice', selectedId: knows ? 'ok' : 'no' }),
          { retry: false, mode: 'placement' },
        )
      }
      await learnerService.placementRecord(p.id, subject, r.skillId, results)
    }
    return { p, answered: n }
  }

  it('logs first-try placement answers on the record, capped at 60', async () => {
    const { p, answered } = await evaluate('mat', 2, false)
    const rec = await learnerService.getPlacement(p.id, 'mat')
    expect(answered).toBeGreaterThan(0)
    expect(rec!.log!.length).toBe(Math.min(answered, PLACEMENT_LOG_MAX))
    expect(rec!.log!.every((e) => e.correct === false)).toBe(true)
  })

  it('retries and answers of other modes are not logged', async () => {
    const p = await createProfile({ nickname: 'Ana', avatar: '🦊', grade: 2, language: 'ro' })
    const first = await learnerService.placementNext(p.id, 'mat', MAR_20)
    if (!('skillId' in first)) throw new Error('no probe')
    const item = choice(first.skillId, 1)
    const r = result(item, false, { type: 'choice', selectedId: 'no' })
    await learnerService.recordItemResult(p.id, item, r, { retry: true, mode: 'placement' })
    await learnerService.recordItemResult(p.id, item, r, { retry: false, mode: 'practice' })
    expect((await learnerService.getPlacement(p.id, 'mat'))!.log).toBeUndefined()
  })

  it('an answer after the evaluation is finished is not logged into it', async () => {
    const { p } = await evaluate('mat', 2, true)
    const before = (await learnerService.getPlacement(p.id, 'mat'))!.log!.length
    const item = choice('mat.add.10', 99)
    await learnerService.recordItemResult(p.id, item, result(item, false, { type: 'choice', selectedId: 'no' }), { retry: false, mode: 'placement' })
    expect((await learnerService.getPlacement(p.id, 'mat'))!.log!.length).toBe(before)
  })

  it('the report: verdict, known, gaps in plain skill ids, and each wrong answer', async () => {
    const { p } = await evaluate('mat', 2, false)
    const report = (await learnerService.getEvaluationReport(p.id, 'mat'))!
    expect(report.subject).toBe('mat')
    expect(report.verdict.grade).toBe(2)
    expect(['near', 'below']).toContain(report.verdict.kind)
    expect(report.verdict.missingCount).toBeGreaterThan(0)
    expect(report.gaps.length).toBe(report.verdict.missingCount)
    expect(report.answeredCount).toBeGreaterThan(0)
    expect(report.mistakes.length).toBe(report.answeredCount)
    expect(report.mistakes[0]).toMatchObject({ correct: false, answerText: expect.any(String), correctText: expect.any(String), prompt: expect.stringContaining('Cât face') })
    expect(report.scopeCount).toBeGreaterThan(0)
  })

  it('a child who knows everything: "at" the class level, no gaps, no mistakes', async () => {
    const { p } = await evaluate('mat', 2, true)
    const report = (await learnerService.getEvaluationReport(p.id, 'mat'))!
    expect(report.verdict).toMatchObject({ kind: 'at', missingCount: 0 })
    expect(report.gaps).toEqual([])
    expect(report.mistakes).toEqual([])
    expect(report.known.length).toBeGreaterThan(0)
  })

  it('no report until the evaluation is finished, and none after a redo', async () => {
    const p = await createProfile({ nickname: 'Ana', avatar: '🦊', grade: 2, language: 'ro' })
    expect(await learnerService.getEvaluationReport(p.id, 'mat')).toBeUndefined()
    await learnerService.placementNext(p.id, 'mat', MAR_20)
    expect(await learnerService.getEvaluationReport(p.id, 'mat')).toBeUndefined()
    const { p: q } = await evaluate('mat', 2, true)
    expect(await learnerService.getEvaluationReport(q.id, 'mat')).toBeDefined()
    await learnerService.resetPlacement(q.id, 'mat')
    expect(await learnerService.getEvaluationReport(q.id, 'mat')).toBeUndefined()
  })

  it('an evaluation made before the log existed still has a report (without the mistakes)', async () => {
    const { p } = await evaluate('mat', 2, false)
    const progress = await getProgress(p.id)
    expect(progress.placements!.mat!.log).toBeDefined()
    const { updateProgress } = await import('@/profiles/profileService')
    await updateProgress(p.id, (pr) => {
      delete pr.placements!.mat!.log
    })
    const report = (await learnerService.getEvaluationReport(p.id, 'mat'))!
    expect(report.answeredCount).toBe(0)
    expect(report.mistakes).toEqual([])
    expect(report.gaps.length).toBeGreaterThan(0)
  })
})

describe('the answer log in the parent account', () => {
  async function withLog() {
    const { p } = await (async () => {
      const profile = await createProfile({ nickname: 'Ana', avatar: '🦊', grade: 2, language: 'ro' })
      for (let i = 0; i < 60; i++) {
        const r = await learnerService.placementNext(profile.id, 'mat', MAR_20)
        if ('unavailable' in r || r.done) break
        const item = choice(r.skillId, i + 1)
        await learnerService.recordItemResult(profile.id, item, result(item, false, { type: 'choice', selectedId: 'no' }), { retry: false, mode: 'placement' })
        await learnerService.placementRecord(profile.id, 'mat', r.skillId, Array(r.itemCount).fill(false))
      }
      return { p: profile }
    })()
    return { profile: p, progress: await getProgress(p.id) }
  }

  it('leaves the device as `logJson` (one bounded string), never as a raw `log` array', async () => {
    const { progress } = await withLog()
    expect(progress.placements!.mat!.log!.length).toBeGreaterThan(0)
    const cloud = progressForCloud(progress)
    const rec = cloud.placements!.mat! as unknown as Record<string, unknown>
    expect('log' in rec).toBe(false)
    expect(typeof rec.logJson).toBe('string')
    expect((rec.logJson as string).length).toBeLessThanOrEqual(LOG_JSON_MAX)
    // the local progress is untouched
    expect(progress.placements!.mat!.log).toBeDefined()
  })

  it('round-trips through the cloud document reader, which also re-sanitises it', async () => {
    const { profile, progress } = await withLog()
    const doc = { ...toFamilyChild(profile, progress, 'dev'), progress: progressForCloud(progress) }
    const parsed = parseChildDoc(profile.id, JSON.parse(JSON.stringify(doc)))!
    expect(parsed.progress.placements!.mat!.log).toEqual(progress.placements!.mat!.log)
    expect('logJson' in parsed.progress.placements!.mat!).toBe(false)

    const tampered = JSON.parse(JSON.stringify(doc))
    tampered.progress.placements.mat.logJson = JSON.stringify([{ at: 1, skillId: 's', type: 'choice', prompt: 'p'.repeat(999), correctText: 'a', answerText: 'b', correct: false, secret: 'x' }])
    const clean = parseChildDoc(profile.id, tampered)!.progress.placements!.mat!.log!
    expect(clean).toHaveLength(1)
    expect(clean[0].prompt.length).toBeLessThanOrEqual(LOG_TEXT_MAX)
    expect(clean[0]).not.toHaveProperty('secret')
  })

  it('merge: both devices\' answers of the same evaluation are kept; a device without the log does not erase it', async () => {
    const { profile, progress } = await withLog()
    const local = toFamilyChild(profile, progress, 'a')
    // the other device saw the same evaluation (same start) but only the first answers, plus one new one
    const other = JSON.parse(JSON.stringify(local))
    const rec = other.progress.placements.mat
    rec.log = [...rec.log.slice(0, 2), { ...rec.log[0], at: rec.log[0].at + 1_000_000, prompt: 'doar pe celălalt dispozitiv' }]
    rec.updatedAt += 5
    other.deviceId = 'b'
    const merged = merge(local, other)
    const prompts = merged.progress.placements!.mat!.log!.map((e) => e.prompt)
    expect(prompts).toContain('doar pe celălalt dispozitiv')
    expect(merged.progress.placements!.mat!.log!.length).toBe(Math.min(PLACEMENT_LOG_MAX, progress.placements!.mat!.log!.length + 1))
    expect(merge(other, local).progress.placements!.mat!.log).toEqual(merged.progress.placements!.mat!.log) // deterministic

    // a copy without any log (an older app version) never erases the local one
    const bare = JSON.parse(JSON.stringify(local))
    delete bare.progress.placements.mat.log
    bare.progress.placements.mat.updatedAt += 10
    expect(merge(local, bare).progress.placements!.mat!.log).toEqual(local.progress.placements!.mat!.log)
  })

  it('a redone evaluation (a new start) brings its own log, not the old one', async () => {
    const { profile, progress } = await withLog()
    const local = toFamilyChild(profile, progress, 'a')
    const redone = JSON.parse(JSON.stringify(local))
    redone.progress.placements.mat.startedAt += 100_000
    redone.progress.placements.mat.updatedAt += 100_000
    redone.progress.placements.mat.log = [{ ...local.progress.placements!.mat!.log![0], prompt: 'după refacere' }]
    const merged = merge(local, redone)
    expect(merged.progress.placements!.mat!.log!.map((e) => e.prompt)).toEqual(['după refacere'])
  })
})
