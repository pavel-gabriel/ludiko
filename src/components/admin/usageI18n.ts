import i18n from '@/i18n/config';
import ro from './usage.ro.json';
import en from './usage.en.json';

/* The strings of the usage stats page (namespace `usage.*`). They are admin-only, so they live next to the page and are
   added to the i18n instance when this lazy chunk loads, instead of weighing on the app's first bundle. */
export function registerUsageStrings(): void {
  i18n.addResourceBundle('ro', 'translation', { usage: ro }, true, true);
  i18n.addResourceBundle('en', 'translation', { usage: en }, true, true);
}
