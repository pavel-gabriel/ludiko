import { describe, expect, it, vi, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import i18n from '@/i18n/config'
import UpdateCheck from '@/components/lobby/UpdateCheck'

function mockSW(reg: Partial<ServiceWorkerRegistration> | undefined) {
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: vi.fn().mockResolvedValue(reg), addEventListener: vi.fn() },
  })
}

describe('Settings → check for updates', () => {
  afterEach(() => {
    // @ts-expect-error cleanup of the test double
    delete navigator.serviceWorker
  })

  it('shows the installed version and says when it is up to date', async () => {
    await i18n.changeLanguage('ro')
    const update = vi.fn().mockResolvedValue(undefined)
    mockSW({ waiting: null, installing: null, update } as unknown as ServiceWorkerRegistration)
    render(<UpdateCheck />)
    expect(screen.getByText(/Versiunea instalată:/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Caută actualizări' }))
    await waitFor(() => expect(screen.getByText('Ai cea mai nouă versiune.')).toBeTruthy())
    expect(update).toHaveBeenCalled()
  })

  it('offers "Actualizează acum" when a new version is waiting and activates it', async () => {
    await i18n.changeLanguage('ro')
    const postMessage = vi.fn()
    mockSW({ waiting: { postMessage } as unknown as ServiceWorker, installing: null, update: vi.fn() } as unknown as ServiceWorkerRegistration)
    render(<UpdateCheck />)
    fireEvent.click(screen.getByRole('button', { name: 'Caută actualizări' }))
    const apply = await screen.findByRole('button', { name: 'Actualizează acum' })
    fireEvent.click(apply)
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
  })
})
