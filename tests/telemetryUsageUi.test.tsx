import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import UsageSection from '@/components/admin/UsageSection'
import UsageView from '@/components/admin/UsageView'
import { makeFixtureDocs } from '@/telemetry/dev/fixtures'
import type { UsageLoad } from '@/telemetry/usageService'
import i18n from '@/i18n/config'

const DAY = 86_400_000
const NOW = Date.now()
const docs = makeFixtureDocs({ now: NOW })

beforeEach(async () => { await i18n.changeLanguage('en') })

describe('UsageView (fixture data)', () => {
  const view = () => render(<UsageView docs={docs} from={NOW - 7 * DAY} to={NOW + 60_000} offsetMin={0} />)

  it('shows KPIs, daily chart, access log, pages, games, learning and the other tables', () => {
    view()
    const v = screen.getByTestId('usage-view')
    expect(v.querySelector('svg')).not.toBeNull()
    expect(within(v).getAllByRole('table').length).toBeGreaterThanOrEqual(5)
    expect(within(v).getAllByRole('heading', { level: 2 }).length).toBeGreaterThanOrEqual(6)
    expect(screen.getByTestId('usage-csv')).toBeInTheDocument()
  })

  it('filters the access log by device and clears the filter', () => {
    view()
    const links = screen.getAllByTestId('usage-device-link')
    expect(links.length).toBeGreaterThan(1)
    fireEvent.click(links[0])
    expect(screen.getByTestId('usage-device-filter')).toBeInTheDocument()
    const rows = screen.getAllByTestId('usage-device-link')
    expect(new Set(rows.map((r) => r.textContent)).size).toBe(1)
    const clear = screen.getByTestId('usage-device-filter').parentElement!.querySelector('button')!
    fireEvent.click(clear)
    expect(screen.queryByTestId('usage-device-filter')).toBeNull()
  })

  it('exports the CSV', () => {
    const url = vi.fn(() => 'blob:x')
    Object.assign(URL, { createObjectURL: url, revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    view()
    fireEvent.click(screen.getByTestId('usage-csv'))
    expect(url).toHaveBeenCalledTimes(1)
    expect((url.mock.calls[0] as unknown as [Blob])[0].type).toContain('text/csv')
    expect(click).toHaveBeenCalled()
    click.mockRestore()
  })

  it('shows a notice when the data was truncated, and an empty state', () => {
    const { unmount } = render(<UsageView docs={docs} from={NOW - 7 * DAY} to={NOW + 60_000} offsetMin={0} truncated />)
    expect(screen.getByTestId('usage-truncated')).toBeInTheDocument()
    unmount()
    render(<UsageView docs={[]} from={NOW - DAY} to={NOW} />)
    expect(screen.getByTestId('usage-empty')).toBeInTheDocument()
  })
})

describe('usage strings', () => {
  const flat = (o: unknown, prefix = ''): string[] =>
    Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => (typeof v === 'object' && v ? flat(v, `${prefix}${k}.`) : [`${prefix}${k}`]))

  it('ro and en have the same keys', async () => {
    const ro = (await import('@/components/admin/usage.ro.json')).default
    const en = (await import('@/components/admin/usage.en.json')).default
    expect(flat(ro).sort()).toEqual(flat(en).sort())
    expect(flat(ro).length).toBeGreaterThan(50)
  })

  it('are registered once the page module is loaded, in both languages', () => {
    expect(i18n.t('usage.title', { lng: 'en' })).not.toBe('usage.title')
    expect(i18n.t('usage.title', { lng: 'ro' })).not.toBe('usage.title')
  })
})

describe('UsageSection (period picker)', () => {
  it('loads with 30 days of lookback before the period and reloads when the period changes', async () => {
    const load = vi.fn(async (_since: number): Promise<UsageLoad> => ({ docs, truncated: false }))
    render(<UsageSection load={load} />)
    expect(screen.getByTestId('usage-section')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('usage-view')).toBeInTheDocument())
    expect(load).toHaveBeenCalledTimes(1)
    // default 7 days = today + 6 days back, plus 30 days of lookback
    const since7 = load.mock.calls[0][0]
    expect(NOW - since7).toBeGreaterThan(35 * DAY)
    expect(NOW - since7).toBeLessThan(37.1 * DAY)

    const buttons = within(screen.getByRole('group', { name: i18n.t('usage.period.label') })).getAllByRole('button')
    expect(buttons).toHaveLength(4)
    fireEvent.click(buttons[3])
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2))
    expect(NOW - load.mock.calls[1][0]).toBeGreaterThan(118 * DAY)
    expect(buttons[3]).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(buttons[0])
    await waitFor(() => expect(load).toHaveBeenCalledTimes(3))
    expect(NOW - load.mock.calls[2][0]).toBeLessThan(31.1 * DAY)
  })

  it('shows an error when loading fails', async () => {
    render(<UsageSection load={() => Promise.reject(new Error('denied'))} />)
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
  })
})
