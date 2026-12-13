import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useReadAloud } from '@/ui/speech/useReadAloud'
import { useSettingsStore } from '@/store/settingsStore'
import { playCorrect, playFinish } from '@/utils/sounds'
import type { LittleKit, LittleLang } from './types'

export const langOf = (language: string | undefined): LittleLang => ((language ?? 'ro').toLowerCase().startsWith('en') ? 'en' : 'ro')

/** prefers-reduced-motion, live */
export function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)'
  const get = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches
  const [reduced, setReduced] = useState(get)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const m = window.matchMedia(query)
    const on = () => setReduced(m.matches)
    m.addEventListener?.('change', on)
    return () => m.removeEventListener?.('change', on)
  }, [])
  return reduced
}

export interface LittleVoice extends LittleKit {
  /** The device has a voice for the language (else the 🔊 button is hidden and words are shown) */
  hasVoice: boolean
  soundOn: boolean
  playRound: () => void
  stop: () => void
}

/**
 * Voice and sounds for the little games (docs/LITTLE.md "Sound and voice"):
 *  - instructions are spoken AUTOMATICALLY only while sound is on in Settings (`voiceOn`); with sound off the
 *    instruction is shown as a big picture + word instead;
 *  - the 🔊 button (`say`) always speaks: it is the child's or parent's explicit request, as the app's "Citește-mi";
 *  - things spoken because they were tapped (`sayTap`) and the effects follow the sound switch.
 * Uses the app's read-aloud voice (src/ui/speech: best ro voice, sentence queue, slower "small" age-band rate).
 */
export function useLittleKit(): LittleVoice {
  const { i18n } = useTranslation()
  const lang = langOf(i18n.language)
  const voice = useReadAloud(undefined, 'small')
  const soundOn = useSettingsStore((s) => s.soundEnabled)
  const reducedMotion = useReducedMotion()
  const { speak, stop, available } = voice
  return useMemo<LittleVoice>(
    () => ({
      lang,
      say: (text: string) => speak(text),
      sayTap: (text: string) => {
        if (soundOn) speak(text)
      },
      voiceOn: soundOn && available,
      hasVoice: available,
      soundOn,
      reducedMotion,
      playRight: () => playCorrect(),
      playRound: () => playFinish(),
      stop,
    }),
    [lang, speak, stop, available, soundOn, reducedMotion],
  )
}
