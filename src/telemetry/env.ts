/**
 * Coarse device facts for the usage stats. Pure functions over plain inputs (testable); `readEnv()` reads the
 * browser. Nothing here identifies a person: OS and browser FAMILY, device class, a country guessed from the
 * time zone (never from the IP), the UI language.
 */
import type { BrowserFamily, DeviceClass, OsFamily } from './types.ts'

export function osFamily(ua: string, touchPoints = 0): OsFamily {
  if (/Android/i.test(ua)) return 'android'
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios'
  if (/CrOS/i.test(ua)) return 'chromeos'
  // iPadOS 13+ presents itself as a Mac, with a touch screen
  if (/Macintosh|Mac OS X/i.test(ua)) return touchPoints > 1 ? 'ios' : 'macos'
  if (/Windows/i.test(ua)) return 'windows'
  if (/Linux|X11/i.test(ua)) return 'linux'
  return 'other'
}

export function browserFamily(ua: string): BrowserFamily {
  if (/SamsungBrowser/i.test(ua)) return 'samsung'
  if (/Edg(e|A|iOS)?\//i.test(ua)) return 'edge'
  if (/OPR\/|Opera|OPiOS/i.test(ua)) return 'other'
  if (/Firefox|FxiOS/i.test(ua)) return 'firefox'
  if (/CriOS|Chrome|Chromium/i.test(ua)) return 'chrome'
  if (/Safari/i.test(ua)) return 'safari'
  return 'other'
}

/** phone / tablet / desktop from the viewport and the pointer (no model names) */
export function deviceClass(width: number, height: number, coarsePointer: boolean, ua = ''): DeviceClass {
  const mobileUa = /Mobi|Android|iPhone|iPod|iPad/i.test(ua)
  if (!coarsePointer && !mobileUa) return 'desktop'
  const short = Math.min(width, height)
  if (short < 600) return 'phone'
  return Math.max(width, height) <= 1400 ? 'tablet' : 'desktop'
}

/** Small table of the zones Romanian families live in: ISO country. Anything else keeps only the zone's region. */
const ZONE_COUNTRY: Record<string, string> = {
  'Europe/Bucharest': 'RO',
  'Europe/Chisinau': 'MD',
  'Europe/Kiev': 'UA', 'Europe/Kyiv': 'UA',
  'Europe/Madrid': 'ES', 'Atlantic/Canary': 'ES',
  'Europe/Rome': 'IT',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'Europe/London': 'GB',
  'Europe/Dublin': 'IE',
  'Europe/Brussels': 'BE',
  'Europe/Amsterdam': 'NL',
  'Europe/Vienna': 'AT',
  'Europe/Budapest': 'HU',
  'Europe/Sofia': 'BG',
  'Europe/Belgrade': 'RS',
  'Europe/Athens': 'GR',
  'Europe/Lisbon': 'PT',
  'Europe/Zurich': 'CH',
  'Europe/Stockholm': 'SE',
  'Europe/Copenhagen': 'DK',
  'Europe/Oslo': 'NO',
  'Europe/Prague': 'CZ',
  'Europe/Warsaw': 'PL',
  'America/Toronto': 'CA', 'America/Vancouver': 'CA',
  'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US',
  'Asia/Jerusalem': 'IL',
  'Australia/Sydney': 'AU',
}

const REGIONS = ['Africa', 'America', 'Antarctica', 'Asia', 'Atlantic', 'Australia', 'Europe', 'Indian', 'Pacific']

/** "Europe/Bucharest" -> "RO", "Europe/Chisinau" -> "MD", "Asia/Tokyo" -> "Asia", anything odd -> "other" */
export function countryFromTimeZone(zone: string | undefined | null): string {
  if (!zone || typeof zone !== 'string') return 'other'
  if (ZONE_COUNTRY[zone]) return ZONE_COUNTRY[zone]
  const region = zone.split('/')[0]
  return REGIONS.includes(region) ? region : 'other'
}

export interface EnvFacts {
  dc: DeviceClass
  os: OsFamily
  br: BrowserFamily
  pwa: boolean
  cc: string
}

/** Reads the browser (called once per session). Every access is guarded: a missing API gives the "other" bucket. */
export function readEnv(): EnvFacts {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined
  const ua = nav?.userAgent ?? ''
  const win = typeof window !== 'undefined' ? window : undefined
  const media = (q: string) => {
    try { return win?.matchMedia?.(q).matches === true } catch { return false }
  }
  let zone: string | undefined
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone } catch { /* no Intl */ }
  const standalone = media('(display-mode: standalone)') || (nav as { standalone?: boolean } | undefined)?.standalone === true
  return {
    dc: deviceClass(win?.innerWidth ?? 1024, win?.innerHeight ?? 768, media('(pointer: coarse)'), ua),
    os: osFamily(ua, nav?.maxTouchPoints ?? 0),
    br: browserFamily(ua),
    pwa: standalone,
    cc: countryFromTimeZone(zone),
  }
}
