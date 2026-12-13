import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import Button from '@/components/ui/Button'
import FamilyImportPrompt from '@/components/family/FamilyImportPrompt'
import { familyAvailable } from '@/family/api'
import { useFamilySession } from '@/family/useFamilySession'
import ProfileForm from './ProfileForm'
import ProfileSettings from './ProfileSettings'
import { useProfileStore } from '@/store/profileStore'
import { isPersistent } from '@/profiles/db'
import type { ChildProfile, ProfileLanguage } from '@/profiles/types'
import { levelLabelKey, levelOf } from '@/profiles/stage'

type View =
  | { name: 'pick' }
  | { name: 'create' }
  | { name: 'created'; profile: ChildProfile }
  | { name: 'settings'; id: string }
  | { name: 'edit'; id: string }

export default function ProfilePickerPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { profiles, activeProfile, loaded, load, create, update, setActive, remove } = useProfileStore()
  const [deleting, setDeleting] = useState<ChildProfile | null>(null)
  const [view, setView] = useState<View>({ name: 'pick' })
  const [managing, setManaging] = useState(false)
  const family = useFamilySession()

  useEffect(() => {
    if (!loaded) void load()
  }, [loaded, load])

  const lang: ProfileLanguage = i18n.language?.startsWith('en') ? 'en' : 'ro'
  const byId = (id: string) => profiles.find((p) => p.id === id)

  const choose = (p: ChildProfile) => {
    if (managing) {
      setView({ name: 'settings', id: p.id })
      return
    }
    setActive(p.id)
    if (p.language !== i18n.language) void i18n.changeLanguage(p.language)
    navigate('/')
  }

  let body: React.ReactNode

  if (view.name === 'create') {
    body = (
      <ProfileForm
        defaultLanguage={lang}
        onCancel={() => setView({ name: 'pick' })}
        onSubmit={async (input) => {
          const p = await create(input)
          setActive(p.id)
          setView({ name: 'created', profile: p })
        }}
      />
    )
  } else if (view.name === 'created') {
    const p = view.profile
    body = (
      <div className="card w-full max-w-sm flex flex-col items-center gap-4 text-center">
        <div className="text-7xl" aria-hidden="true">{p.avatar}</div>
        <h2 className="text-2xl font-extrabold text-ludiko-purple">{t('profiles.recoveryTitle')}</h2>
        <p
          data-testid="recovery-code"
          className="text-3xl font-mono font-extrabold tracking-wider bg-ludiko-yellow/50 rounded-xl px-4 py-3"
        >
          {p.recoveryCode}
        </p>
        <p className="opacity-80">{t('profiles.recoveryHint')}</p>
        <Button variant="green" size="lg" className="w-full" onClick={() => navigate('/')}>
          {t('profiles.done')}
        </Button>
      </div>
    )
  } else if (view.name === 'settings' && byId(view.id)) {
    body = (
      <ProfileSettings
        profile={byId(view.id)!}
        onEdit={() => setView({ name: 'edit', id: view.id })}
        onClose={() => setView({ name: 'pick' })}
      />
    )
  } else if (view.name === 'edit' && byId(view.id)) {
    body = (
      <ProfileForm
        initial={byId(view.id)!}
        defaultLanguage={lang}
        onCancel={() => setView({ name: 'settings', id: view.id })}
        onSubmit={async (input) => {
          await update(view.id, input)
          setView({ name: 'settings', id: view.id })
        }}
      />
    )
  } else {
    body = (
      <div className="w-full max-w-sm flex flex-col items-center gap-5">
        {!isPersistent() && loaded && (
          <p role="alert" className="text-sm bg-ludiko-orange/60 rounded-xl p-3 text-center">
            {t('profiles.notPersistent')}
          </p>
        )}
        {profiles.length === 0 && loaded && <p className="text-center opacity-80">{t('profiles.empty')}</p>}
        {family && !family.accepted && <FamilyImportPrompt className="w-full" />}
        {managing && profiles.length > 0 && (
          <p className="w-full rounded-xl bg-ludiko-purple/10 p-3 text-center text-sm font-semibold" data-testid="manage-hint">
            {t('profiles.manageHint')}
          </p>
        )}
        <div className="grid grid-cols-2 gap-4 w-full">
          {profiles.map((p) => (
            <div key={p.id} className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => choose(p)}
              aria-pressed={activeProfile?.id === p.id}
              className={`relative w-full bg-white rounded-3xl shadow-md p-4 flex flex-col items-center gap-1 min-h-[9rem] active:scale-95 transition-transform ${
                activeProfile?.id === p.id ? 'ring-4 ring-ludiko-purple' : ''
              }`}
            >
              {family?.syncedIds.includes(p.id) && (
                <span
                  role="img"
                  aria-label={t('family.badge')}
                  title={t('family.badge')}
                  data-testid={`cloud-badge-${p.id}`}
                  className="absolute right-3 top-2 text-xl leading-none"
                >
                  ☁️
                </span>
              )}
              <span className="text-6xl" aria-hidden="true">{p.avatar}</span>
              <span className="font-extrabold text-lg max-w-full truncate">{p.nickname}</span>
              <span className="text-xs opacity-70">{t(levelLabelKey(levelOf(p)))}</span>
            </button>
            {managing && (
              <button
                type="button"
                onClick={() => setDeleting(p)}
                data-testid={`delete-profile-${p.id}`}
                aria-label={t('profiles.deleteNamed', { name: p.nickname })}
                className="min-h-[44px] w-full rounded-2xl border-2 border-red-300 bg-red-50 px-2 text-sm font-bold text-red-700 active:scale-95"
              >
                <span aria-hidden="true">🗑️ </span>
                {t('profiles.delete')}
              </button>
            )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => setView({ name: 'create' })}
            className="rounded-3xl border-4 border-dashed border-ludiko-purple/50 bg-ludiko-purple/10 p-4 flex flex-col items-center justify-center gap-1 min-h-[9rem] active:scale-95 transition-transform"
          >
            <span className="text-5xl text-ludiko-purple" aria-hidden="true">+</span>
            <span className="font-extrabold text-lg text-ludiko-purple">{t('profiles.add')}</span>
          </button>
        </div>
        {deleting && (
          <div role="alertdialog" aria-labelledby="delete-title" className="w-full rounded-2xl bg-red-50 p-4 flex flex-col gap-2 shadow" data-testid="delete-confirm">
            <p id="delete-title" className="font-bold text-center">
              <span aria-hidden="true">{deleting.avatar} </span>
              {t('profiles.deleteConfirm', { name: deleting.nickname })}
            </p>
            {family?.syncedIds.includes(deleting.id) && (
              <p className="text-sm text-center">{t('profiles.deleteSynced')}</p>
            )}
            <Button
              variant="pink"
              onClick={async () => {
                const id = deleting.id
                setDeleting(null)
                await remove(id)
              }}
            >
              {t('profiles.deleteYes')}
            </Button>
            <Button variant="yellow" onClick={() => setDeleting(null)}>{t('profiles.deleteNo')}</Button>
          </div>
        )}
        <Button variant={managing ? 'purple' : 'yellow'} size="md" className="w-full" onClick={() => { setManaging(!managing); setDeleting(null) }} aria-pressed={managing}>
          {t('profiles.manage')}
        </Button>
        <p className="text-xs opacity-60 text-center">{t('profiles.privacy')}</p>
        {/* a brand-new device: a parent can sign in to bring the children over (no account UI otherwise) */}
        {profiles.length === 0 && loaded && !family && familyAvailable() && (
          <Link to="/learn/account" className="min-h-[44px] text-sm font-bold underline text-center" data-testid="family-profiles-link">
            {t('family.profilesLink')}
          </Link>
        )}
      </div>
    )
  }

  return (
    <div className="page relative">
      {view.name === 'pick' && (
        <>
          <button
            onClick={() => navigate('/')}
            className="absolute top-4 left-4 w-11 h-11 rounded-full bg-white shadow flex items-center justify-center text-xl"
            aria-label={t('profiles.back')}
          >
            ←
          </button>
          <h1 className="text-4xl font-extrabold text-ludiko-purple mb-6 text-center">{t('profiles.who')}</h1>
        </>
      )}
      {body}
    </div>
  )
}
