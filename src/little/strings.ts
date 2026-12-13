/**
 * Texts of the "Cei mici" area (namespace `little.*`). Like src/studyPlan/strings.ts they live in this lazy module, not
 * in src/i18n/ro.json / en.json (first-paint budget): importing it registers them with i18next. The child never needs
 * to read them: they are accessible names, parent hints and spoken lines. Game instructions are built by each game's
 * pure generator (spoken text), not here.
 */
import i18n from '@/i18n/config'

const ro = {
  home: {
    title: 'Cei mici',
    choose: 'Alege un joc!',
    stickers: 'Autocolantele mele',
    noStickers: 'Primul autocolant vine după primul joc.',
    back: 'Înapoi la Ludiko (ține apăsat)',
    parentTitle: 'Pentru părinți',
    parentHint: 'Copilul nu trebuie să citească: fiecare sarcină se spune cu voce și are o imagine. Nu există cronometru și nici răspunsuri „greșite”: copilul încearcă de câte ori vrea. Ca să iasă dintr-un joc, butonul 🏠 se ține apăsat o secundă.',
    age: 'Vârsta copilului',
    soundOff: 'Sunetul este oprit din Setări: instrucțiunile apar ca imagine și cuvânt; butonul 🔊 le spune totuși cu voce.',
    noVoice: 'Pe acest dispozitiv nu am găsit o voce în română. Instrucțiunile apar ca imagine și cuvânt. Poți instala o voce din setările telefonului.',
    comingSoon: 'În curând',
  },
  age: { '3-4': '3–4 ani', '5-6': '5–6 ani' },
  shell: {
    exit: 'Acasă (ține apăsat)',
    replay: 'Ascultă din nou',
    progress: '{{done}} din {{total}}',
    loading: 'Se pregătește jocul…',
  },
  round: {
    again: 'Încă o dată',
    home: 'Alte jocuri',
    sticker: 'Autocolantul tău',
  },
  parent: {
    title: '{{name}} este la grădiniță',
    body: 'Pentru grădiniță nu facem evaluări de nivel și nu dăm verdicte: copilul se joacă la „Cei mici” (culori, forme, numărat…), cu voce și imagini, fără cronometru. Când începe școala, alege „Clasa pregătitoare” mai jos.',
    open: 'Deschide „Cei mici”',
  },
}

const en = {
  home: {
    title: 'Little ones',
    choose: 'Pick a game!',
    stickers: 'My stickers',
    noStickers: 'The first sticker comes after the first game.',
    back: 'Back to Ludiko (press and hold)',
    parentTitle: 'For parents',
    parentHint: 'Your child does not need to read: every task is spoken and has a picture. There is no timer and no "wrong" answer: the child tries as many times as they like. To leave a game, press and hold the 🏠 button for a second.',
    age: "Child's age",
    soundOff: 'Sound is off in Settings: instructions appear as a picture and a word; the 🔊 button still reads them aloud.',
    noVoice: 'This device has no English voice. Instructions appear as a picture and a word.',
    comingSoon: 'Coming soon',
  },
  age: { '3-4': '3–4 years', '5-6': '5–6 years' },
  shell: {
    exit: 'Home (press and hold)',
    replay: 'Listen again',
    progress: '{{done}} of {{total}}',
    loading: 'Getting the game ready…',
  },
  round: {
    again: 'Once more',
    home: 'Other games',
    sticker: 'Your sticker',
  },
  parent: {
    title: '{{name}} is in kindergarten',
    body: 'For kindergarten there are no level checks and no verdicts: your child plays the "Little ones" games (colours, shapes, counting…), with voice and pictures and no timer. When school starts, choose "Preparatory class" below.',
    open: 'Open "Little ones"',
  },
}

/** Add the `little` texts to i18next (both languages); safe to call many times */
export function registerLittleStrings(): void {
  if (i18n.exists('little.home.title', { lng: 'ro' })) return
  i18n.addResourceBundle('ro', 'translation', { little: ro }, true, true)
  i18n.addResourceBundle('en', 'translation', { little: en }, true, true)
}

registerLittleStrings()

export const LITTLE_TEXTS = { ro, en }
