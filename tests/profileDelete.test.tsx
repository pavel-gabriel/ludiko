import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import i18n from '@/i18n/config'
import ProfilePickerPage from '@/components/profiles/ProfilePickerPage'
import { useProfileStore } from '@/store/profileStore'
import { createProfile, listProfiles } from '@/profiles/profileService'

describe('profile picker: delete one profile', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('ro')
    for (const p of await listProfiles()) await useProfileStore.getState().remove(p.id)
    await createProfile({ nickname: 'Ana', avatar: '🐝', grade: 2, language: 'ro' })
    await createProfile({ nickname: 'Bogdan', avatar: '🦊', grade: 4, language: 'ro' })
    useProfileStore.setState({ loaded: false })
  })

  it('manage mode shows a delete button per profile; confirming removes only that one', async () => {
    render(<MemoryRouter><ProfilePickerPage /></MemoryRouter>)
    await screen.findByText('Ana')
    fireEvent.click(screen.getByRole('button', { name: 'Profiluri și copii de siguranță' }))
    expect(screen.getByTestId('manage-hint')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Șterge profilul lui Ana' }))
    expect(screen.getByTestId('delete-confirm')).toHaveTextContent('Sigur vrei să ștergi profilul „Ana”?')
    fireEvent.click(screen.getByRole('button', { name: 'Nu, păstrez' }))
    expect(screen.queryByTestId('delete-confirm')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Șterge profilul lui Ana' }))
    fireEvent.click(screen.getByRole('button', { name: 'Da, șterge' }))
    await waitFor(() => expect(screen.queryByText('Ana')).toBeNull())
    expect(screen.getByText('Bogdan')).toBeInTheDocument()
    expect((await listProfiles()).map((p) => p.nickname)).toEqual(['Bogdan'])
  })

  it('no delete buttons outside manage mode', async () => {
    render(<MemoryRouter><ProfilePickerPage /></MemoryRouter>)
    await screen.findByText('Ana')
    expect(screen.queryByRole('button', { name: /Șterge profilul lui/ })).toBeNull()
  })
})
