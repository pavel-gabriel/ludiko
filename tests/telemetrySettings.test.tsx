import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import SettingsPage from '@/components/lobby/SettingsPage'
import { useSettingsStore } from '@/store/settingsStore'
import { BUFFER_KEY, DEVICE_KEY } from '@/telemetry/consent'
import i18n from '@/i18n/config'

// the real client is loaded lazily by the stub; here only what the switch asks of it matters
const client = vi.hoisted(() => ({ optOut: vi.fn(), page: vi.fn(), track: vi.fn() }))
vi.mock('@/telemetry/client', () => client)

function renderSettings() {
  return render(<MemoryRouter><SettingsPage /></MemoryRouter>)
}
const sw = () => screen.getByTestId('telemetry-switch')

function setSignal(on: boolean) {
  Object.defineProperty(navigator, 'globalPrivacyControl', { value: on, configurable: true })
}

beforeEach(async () => {
  localStorage.clear()
  useSettingsStore.setState({ telemetry: undefined })
  setSignal(false)
  client.optOut.mockClear()
  await i18n.changeLanguage('en')
})
afterEach(() => setSignal(false))

describe('Settings: anonymous usage stats switch', () => {
  it('is ON by default, with the explanation and a privacy link', () => {
    renderSettings()
    expect(sw()).toHaveAttribute('role', 'switch')
    expect(sw()).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('Send anonymous usage stats')).toBeInTheDocument()
    const help = document.querySelector('#telemetry-help')
    expect(help).not.toBeNull()
    expect(help!.textContent!.length).toBeGreaterThan(20)
    expect(help!.querySelector('a')).not.toBeNull()
  })

  it('is OFF by default when the browser sends Global Privacy Control', () => {
    setSignal(true)
    renderSettings()
    expect(sw()).toHaveAttribute('aria-checked', 'false')
  })

  it('an explicit choice beats the browser signal', () => {
    setSignal(true)
    useSettingsStore.setState({ telemetry: true })
    renderSettings()
    expect(sw()).toHaveAttribute('aria-checked', 'true')
  })

  it('turning it off stores false and wipes the device id and the buffer', () => {
    localStorage.setItem(DEVICE_KEY, '{"id":"x"}')
    localStorage.setItem(BUFFER_KEY, '[1,2,3]')
    renderSettings()
    fireEvent.click(sw())
    expect(useSettingsStore.getState().telemetry).toBe(false)
    expect(sw()).toHaveAttribute('aria-checked', 'false')
    expect(localStorage.getItem(DEVICE_KEY)).toBeNull()
    expect(localStorage.getItem(BUFFER_KEY)).toBeNull()
  })

  it('turning it back on stores true', () => {
    useSettingsStore.setState({ telemetry: false })
    renderSettings()
    expect(sw()).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(sw())
    expect(useSettingsStore.getState().telemetry).toBe(true)
    expect(sw()).toHaveAttribute('aria-checked', 'true')
  })

  it('is in Romanian too', async () => {
    await i18n.changeLanguage('ro')
    renderSettings()
    expect(screen.getByText('Trimite statistici anonime')).toBeInTheDocument()
  })
})
