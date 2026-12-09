import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { OTHER_ROUTE, routePattern } from '@/telemetry/route'
import { TOKEN_CHARS } from '@/telemetry/encode'

/** Every route of AppRoutes.tsx, with a real-looking path for each */
const routesSource = readFileSync('src/app/AppRoutes.tsx', 'utf8')

describe('routePattern: patterns, never raw paths', () => {
  it.each([
    ['/', '/'],
    ['', '/'],
    ['/?utm=x', '/'],
    ['/learn', '/learn'],
    ['/learn/', '/learn'],
    ['//learn//parent//', '/learn/parent'],
    ['/learn#section', '/learn'],
    ['/learn?code=ABC123#x', '/learn'],
    ['/lobby?code=ABC123', '/lobby'],
    ['/game', '/game'],
    ['/game/interactive', '/game/interactive'],
    ['/settings', '/settings'],
    ['/privacy', '/privacy'],
    ['/learn/parent/history', '/learn/parent/history'],
    ['/teacher', '/teacher'],
    ['/teacher/login', '/teacher/login'],
    ['/teacher/session/new', '/teacher/session/new'],
    ['/teacher/classes', '/teacher/classes'],
  ])('%s -> %s', (path, expected) => {
    expect(routePattern(path)).toBe(expected)
  })

  it('keeps a subject (a fixed list) and drops anything else in its place', () => {
    for (const s of ['mat', 'rom', 'stiinte', 'ist', 'geo', 'civ', 'logic', 'bio', 'fiz', 'chim', 'eng']) {
      expect(routePattern(`/learn/report/${s}`)).toBe(`/learn/report/${s}`)
      expect(routePattern(`/learn/check/${s}`)).toBe(`/learn/check/${s}`)
      expect(routePattern(`/learn/mission/${s}`)).toBe(`/learn/mission/${s}`)
      expect(routePattern(`/learn/map/${s}`)).toBe(`/learn/map/${s}`)
      expect(routePattern(`/learn/bit/${s}/4`)).toBe(`/learn/bit/${s}/:index`)
    }
    expect(routePattern('/learn/report/ana')).toBe('/learn/report/:subject')
    expect(routePattern('/learn/report/MAT')).toBe('/learn/report/:subject')
    expect(routePattern('/learn/map/mat.x')).toBe('/learn/map/:subject')
    expect(routePattern('/learn/bit/Ana/9')).toBe('/learn/bit/:subject/:index')
  })

  it('keeps a skill id that has the shape of a content id, nothing else', () => {
    expect(routePattern('/practice/mat.add.nocarry.20')).toBe('/practice/mat.add.nocarry.20')
    expect(routePattern('/practice/bio.plant.root.6?mode=sprint')).toBe('/practice/bio.plant.root.6')
    expect(routePattern('/practice/Ana')).toBe('/practice/:skillId')
    expect(routePattern('/practice/ana.popescu')).toBe('/practice/:skillId') // not starting with a subject
    expect(routePattern('/practice/Ana.Popescu')).toBe('/practice/:skillId') // capitals are never in a skill id
    expect(routePattern('/practice/ion@example.com')).toBe('/practice/:skillId')
    expect(routePattern('/practice/mat.add.nocarry.20/extra')).toBe(OTHER_ROUTE)
    expect(routePattern('/practice/' + 'a.b'.repeat(30))).toBe('/practice/:skillId')
    expect(routePattern('/practice/%3Cscript%3E')).toBe('/practice/:skillId')
    expect(routePattern('/practice/mat..add')).toBe('/practice/:skillId')
  })

  it('never reports room codes, session ids, assignment ids, class ids, plan ids or exam ids', () => {
    expect(routePattern('/teacher/live/Xk39fa72Qw')).toBe('/teacher/live/:sessionId')
    expect(routePattern('/teacher/results/s_12345')).toBe('/teacher/results/:sessionId')
    expect(routePattern('/teacher/session/AbC123')).toBe('/teacher/session/:sessionId')
    expect(routePattern('/teacher/session/AbC123/edit')).toBe('/teacher/session/:sessionId/edit')
    expect(routePattern('/teacher/classes/cls-99887')).toBe('/teacher/classes/:classId')
    expect(routePattern('/teacher/classes/cls-99887/codes')).toBe('/teacher/classes/:classId/codes')
    expect(routePattern('/learn/class/asg-4455')).toBe('/learn/class/:assignmentId')
    expect(routePattern('/learn/exam/en2/1')).toBe('/learn/exam/:exam/:test')
    expect(routePattern('/learn/exam/en2/1/B')).toBe('/learn/exam/:exam/:test/:variant')
    // not routes at all: a code in the path of a made-up route is still not reported
    expect(routePattern('/join/ABC123')).toBe(OTHER_ROUTE)
    expect(routePattern('/room/ABC123')).toBe(OTHER_ROUTE)
    expect(routePattern('/plan/plan-77/step/2')).toBe(OTHER_ROUTE)
    expect(routePattern('/learn/plan/plan-77')).toBe('/learn/plan/:planId') // the page, never the id
  })

  it('does not track /admin or the dev fixtures', () => {
    for (const p of ['/admin', '/admin/', '/admin/reports/1', '/dev/usage', '/dev/learn', '/dev/classroom?x=1', '/dev']) {
      expect(routePattern(p), p).toBeNull()
    }
  })

  it('removes the app base path first', () => {
    expect(routePattern('/ludiko/learn/report/mat', '/ludiko/')).toBe('/learn/report/mat')
    expect(routePattern('/ludiko/', '/ludiko/')).toBe('/')
    expect(routePattern('/ludiko/admin', '/ludiko/')).toBeNull()
  })

  it('unknown and very long paths become "/other"', () => {
    expect(routePattern('/definitely/not/a/route')).toBe(OTHER_ROUTE)
    expect(routePattern('/' + 'a'.repeat(500))).toBe(OTHER_ROUTE)
    expect(routePattern('/learn/parent/history/extra')).toBe(OTHER_ROUTE)
  })

  it('a pattern list entry exists for every route of AppRoutes (the table is in step with the router)', () => {
    const routerPaths = [...routesSource.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== '*')
    expect(routerPaths.length).toBeGreaterThan(40)
    for (const p of routerPaths) {
      // fill each ":param" with a recognisable secret and check it never survives (except subject / skill id)
      const real = p.replace(/:subject/g, 'mat').replace(/:skillId/g, 'mat.add.20').replace(/:[A-Za-z]+/g, 'SECRET99')
      const got = routePattern(real)
      if (p.startsWith('/admin') || p.startsWith('/dev/')) { expect(got, p).toBeNull(); continue }
      expect(got, p).not.toContain('SECRET99')
      expect(got, p).not.toBe(OTHER_ROUTE) // every router path is in the table
      expect(got!.split('/').length, p).toBe(p.split('/').length)
    }
  })

  it('fuzz: whatever the path, the result is a known pattern or "/other" and never leaks a made-up id', () => {
    const known = new Set([...routesSource.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]))
    const rnd = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
    const r = rnd(42)
    const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.@% '
    const word = () => Array.from({ length: 3 + Math.floor(r() * 12) }, () => alphabet[Math.floor(r() * alphabet.length)]).join('')
    const heads = ['', 'learn', 'teacher', 'practice', 'game', 'lobby', 'learn/report', 'learn/bit', 'teacher/live', 'teacher/classes', 'x']
    for (let i = 0; i < 1500; i++) {
      const secret = 'Q' + word() + 'Z'
      const path = `/${heads[Math.floor(r() * heads.length)]}/${secret}${r() < 0.5 ? '/' + word() : ''}?code=${word()}#${word()}`
      const got = routePattern(path)
      if (got === null) continue
      expect(got.includes(secret), path).toBe(false)
      expect(got.length, path).toBeLessThanOrEqual(64)
      // only characters the wire format allows
      expect(got.replace(TOKEN_CHARS, '#'), path).toBe(got)
      // shape: a known pattern with at most a subject or a skill id filled in
      const generic = got
        .replace(/^\/(learn\/(?:check|report|mission|map))\/(mat|rom|stiinte|ist|geo|civ|logic|bio|fiz|chim|eng)$/, '/$1/:subject')
        .replace(/^\/learn\/bit\/(mat|rom|stiinte|ist|geo|civ|logic|bio|fiz|chim|eng)\//, '/learn/bit/:subject/')
        .replace(/^\/practice\/(mat|rom|stiinte|ist|geo|civ|logic|bio|fiz|chim|eng)(\.[a-z0-9_]{1,24}){1,6}$/, '/practice/:skillId')
      expect(known.has(generic) || got === OTHER_ROUTE, `${path} -> ${got}`).toBe(true)
    }
  })
})
