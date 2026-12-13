import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import Button from '@/components/ui/Button'
import EmojiPicker, { EMOJI_OPTIONS } from '@/components/ui/EmojiPicker'
import { NICKNAME_MAX, type ChildProfile, type ProfileLanguage } from '@/profiles/types'
import type { ProfileInput } from '@/profiles/profileService'
import { PROFILE_LEVELS, levelLabelKey, levelOf, levelPatch, parseLevel, type ProfileLevel } from '@/profiles/stage'

interface Props {
  initial?: ChildProfile
  defaultLanguage: ProfileLanguage
  onSubmit: (input: ProfileInput) => void | Promise<void>
  onCancel: () => void
}

export default function ProfileForm({ initial, defaultLanguage, onSubmit, onCancel }: Props) {
  const { t } = useTranslation()
  const [nickname, setNickname] = useState(initial?.nickname ?? '')
  const [avatar, setAvatar] = useState(initial?.avatar ?? EMOJI_OPTIONS[Math.floor(Math.random() * EMOJI_OPTIONS.length)])
  /* "Grădiniță (3–6 ani)" or a school grade (src/profiles/stage.ts) */
  const [level, setLevel] = useState<ProfileLevel>(initial ? levelOf(initial) : 1)
  const [language, setLanguage] = useState<ProfileLanguage>(initial?.language ?? defaultLanguage)
  const [busy, setBusy] = useState(false)

  const valid = nickname.trim().length > 0

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    try {
      await onSubmit({ nickname: nickname.trim(), avatar, ...levelPatch(level), language })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="card w-full max-w-sm flex flex-col gap-5">
      <h2 className="text-2xl font-extrabold text-ludiko-purple text-center">
        {initial ? t('profiles.editTitle') : t('profiles.newTitle')}
      </h2>

      <div>
        <label htmlFor="profile-nickname" className="block font-bold mb-1">{t('profiles.nickname')}</label>
        <div className="flex flex-wrap items-center gap-2">
          <EmojiPicker selected={avatar} onChange={setAvatar} />
          <input
            id="profile-nickname"
            value={nickname}
            maxLength={NICKNAME_MAX}
            onChange={(e) => setNickname(e.target.value)}
            placeholder={t('profiles.nicknamePlaceholder')}
            autoComplete="off"
            className="flex-1 min-w-0 px-4 py-3 text-lg rounded-xl border-2 border-gray-200 focus:border-ludiko-purple outline-none"
          />
        </div>
        <p className="text-sm opacity-70 mt-1">{t('privacyHints.nickname')}</p>
      </div>

      <div>
        <label htmlFor="profile-grade" className="block font-bold mb-1">{t('profiles.grade')}</label>
        <select
          id="profile-grade"
          value={String(level)}
          onChange={(e) => setLevel(parseLevel(e.target.value))}
          className="w-full px-4 py-3 text-lg rounded-xl border-2 border-gray-200 focus:border-ludiko-purple outline-none bg-white"
        >
          {PROFILE_LEVELS.map((g) => (
            <option key={g} value={String(g)}>{t(levelLabelKey(g))}</option>
          ))}
        </select>
        {initial && level !== levelOf(initial) && (
          <p role="status" className="text-sm font-bold text-ludiko-text/80 mt-1">{t('learn.parent.grade.confirmBody')}</p>
        )}
      </div>

      <div>
        <span className="block font-bold mb-1">{t('profiles.language')}</span>
        <div className="flex gap-2">
          {(['ro', 'en'] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={language === l}
              onClick={() => setLanguage(l)}
              className={`flex-1 py-3 rounded-xl font-bold text-lg border-2 ${
                language === l ? 'bg-ludiko-purple/20 border-ludiko-purple' : 'bg-white border-gray-200'
              }`}
            >
              {l === 'ro' ? 'Română' : 'English'}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Button type="submit" variant="green" size="lg" disabled={!valid || busy}>
          {initial ? t('profiles.save') : t('profiles.create')}
        </Button>
        <Button type="button" variant="yellow" size="md" onClick={onCancel}>
          {t('profiles.cancel')}
        </Button>
      </div>
    </form>
  )
}
