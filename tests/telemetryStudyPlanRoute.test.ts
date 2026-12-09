import { describe, expect, it } from 'vitest'
import { routePattern } from '@/telemetry/route'

describe('study plan pages in the usage stats', () => {
  it('keep the page, never the plan id', () => {
    expect(routePattern('/learn/plans')).toBe('/learn/plans')
    expect(routePattern('/learn/plan/sp-1765280000000-mat-abc')).toBe('/learn/plan/:planId')
  })
})
