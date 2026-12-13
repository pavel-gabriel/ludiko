/**
 * Route PATTERN sanitizer: turns a real path into the route pattern of AppRoutes, so no room code, session id,
 * assignment id, plan id, class id or anything typed by a person can reach telemetry.
 *
 *   /learn/report/mat            -> /learn/report/mat           (a subject is a fixed list: kept)
 *   /practice/mat.add.nocarry.20 -> /practice/mat.add.nocarry.20 (a skill id is public content: kept, if it has the id shape)
 *   /teacher/live/Xk39fa         -> /teacher/live/:sessionId
 *   /anything/else               -> /other
 *   /admin, /dev/*               -> null (never tracked)
 *
 * Query string, hash and the app base path are dropped first. Only paths listed in PATTERNS are ever reported.
 */

/** The little-kids game ids (src/little/types.ts LITTLE_GAME_IDS; a test keeps them in step): public, so kept */
const LITTLE_GAMES = ['colors-shapes', 'counting', 'matching', 'puzzle', 'patterns', 'compare', 'sounds-letters', 'tracing', 'montessori']
const SUBJECTS = ['mat', 'rom', 'stiinte', 'ist', 'geo', 'civ', 'logic', 'bio', 'fiz', 'chim', 'eng']
/** Same shape as the content skill ids ("mat.add.nocarry.20", "bio.plant.root.6") and starting with a subject; anything else is not kept */
const SKILL_ID = /^[a-z]{2,8}(\.[a-z0-9_]{1,24}){1,6}$/

/** Every route of AppRoutes.tsx, with ":name" for the parts that must never be reported */
const PATTERNS: string[] = [
  '/', '/profiles', '/practice', '/practice/:skillId',
  '/learn', '/learn/check/:subject', '/learn/report/:subject', '/learn/mission/:subject', '/learn/bit/:subject/:index',
  '/learn/map/:subject', '/learn/challenge', '/learn/parent', '/learn/parent/history', '/learn/family', '/learn/exam',
  '/learn/exam/:exam/:test', '/learn/exam/:exam/:test/:variant', '/learn/album', '/learn/account',
  '/learn/class/:assignmentId', '/learn/plans', '/learn/plan/:planId',
  '/singleplayer', '/multiplayer', '/settings', '/credits', '/privacy', '/terms', '/create', '/join', '/lobby',
  '/interactive', '/game', '/game/interactive', '/mici', '/mici/:game',
  '/teacher/login', '/teacher', '/teacher/session/new', '/teacher/session/:sessionId/edit',
  '/teacher/session/:sessionId', '/teacher/live/:sessionId', '/teacher/results/:sessionId', '/teacher/classes',
  '/teacher/classes/:classId', '/teacher/classes/:classId/codes',
]

const COMPILED = PATTERNS.map((p) => p.split('/').slice(1))

/** Is the page tracked at all? (the owner's own browsing of /admin and the dev fixtures is not) */
function skipped(segments: string[]): boolean {
  const first = segments[0]
  return first === 'admin' || first === 'dev'
}

export const OTHER_ROUTE = '/other'

/**
 * Pattern of `pathname`, or null when that page is never tracked. `base` is the app base path (import.meta.env.BASE_URL).
 */
export function routePattern(pathname: string, base = '/'): string | null {
  let path = String(pathname ?? '')
  const cut = path.search(/[?#]/)
  if (cut >= 0) path = path.slice(0, cut)
  if (base !== '/' && path.startsWith(base)) path = '/' + path.slice(base.length)
  if (path.length > 300) return OTHER_ROUTE
  const segments = path.split('/').filter((s) => s !== '')
  if (skipped(segments)) return null
  if (segments.length === 0) return '/'

  for (const pattern of COMPILED) {
    if (pattern.length !== segments.length) continue
    const out: string[] = []
    let match = true
    for (let i = 0; i < pattern.length; i++) {
      const want = pattern[i]
      const got = segments[i]
      if (!want.startsWith(':')) {
        if (want !== got) { match = false; break }
        out.push(want)
      } else if (want === ':subject') {
        out.push(SUBJECTS.includes(got) ? got : want)
      } else if (want === ':game') {
        out.push(LITTLE_GAMES.includes(got) ? got : want)
      } else if (want === ':skillId') {
        out.push(SKILL_ID.test(got) && got.length <= 60 && SUBJECTS.includes(got.split('.')[0]) ? got : want)
      } else {
        out.push(want)
      }
    }
    if (match) return '/' + out.join('/')
  }
  return OTHER_ROUTE
}
