/**
 * Is usage telemetry on? On by default, with an opt-out switch in Settings (`settingsStore.telemetry`).
 * A browser that asks not to be tracked (Global Privacy Control or Do Not Track) gets the default OFF; a person's
 * own choice in Settings always wins over that default.
 */

interface PrivacyNavigator {
  globalPrivacyControl?: boolean
  doNotTrack?: string | null
  msDoNotTrack?: string | null
}

/** The browser signals "do not track me" (GPC or DNT) */
export function privacySignal(nav: PrivacyNavigator | undefined = typeof navigator !== 'undefined' ? navigator : undefined): boolean {
  if (!nav) return false
  const win = (typeof window !== 'undefined' ? window : undefined) as { doNotTrack?: string | null } | undefined
  return nav.globalPrivacyControl === true || nav.doNotTrack === '1' || nav.msDoNotTrack === '1' || win?.doNotTrack === '1'
}

/** pref: the stored choice (true/false) or undefined = never chosen */
export function telemetryEnabled(pref: boolean | undefined, signal: boolean = privacySignal()): boolean {
  return pref === undefined ? !signal : pref
}

/** localStorage keys of the telemetry client (cleared on opt-out); here so the tiny entry module needs no other file */
export const DEVICE_KEY = 'ludiko.tm.device'
export const BUFFER_KEY = 'ludiko.tm.buf'
