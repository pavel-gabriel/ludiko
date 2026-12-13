/**
 * "Sunete și litere": the word and letter lists (own wording, `licence: OWN`, docs/LEGAL_CONTENT_POLICY.md).
 *
 *  - Words are child-familiar things with ONE unambiguous emoji picture; the base (dictionary) form is spoken, so no
 *    gender agreement is needed ("Ascultă: mașină"). Syllables are written by hand and checked twice in
 *    tests/littleSoundsLetters.test.ts (they join back to the word, and the rule-based `syllabify` agrees).
 *  - Romanian letters are written with comma-below Ș and Ț (U+0218/U+021A), never the cedilla forms.
 *  - Letters have a spoken NAME and a spoken SOUND, written the way a Romanian voice reads them clearly
 *    ("mmm", "bă"), plus an example word: "A, ca în «albină»".
 */
import type { LittleLang } from '../../types'

export interface WordDef {
  id: string
  emoji: string
  /** the spoken/shown word (dictionary form) */
  text: string
  /** syllables, in order (their concatenation is `text`) */
  syl: string[]
  /** the letter it starts with (upper case; the key of a LetterDef) */
  first: string
  /** usable for "which sound does it start with" (false when the first letter does not make its usual sound) */
  fs: boolean
}

export interface LetterDef {
  /** upper case letter, e.g. "Ș" */
  id: string
  lower: string
  /** how the voice says its name: "me" */
  name: string
  /** how the voice says its sound: "mmm" (stops get a short vowel: "bă") */
  sound: string
  /** id of the example word */
  wordId: string
  vowel: boolean
}

const w = (id: string, emoji: string, text: string, syl: string, fs = true): WordDef => ({
  id,
  emoji,
  text,
  syl: syl.split('-'),
  first: text[0].toLocaleUpperCase('ro'),
  fs,
})

/* ------------------------------------------------------------------ Romanian */

export const WORDS_RO: readonly WordDef[] = [
  /* one syllable */
  w('mar', '🍎', 'măr', 'măr'),
  w('cal', '🐴', 'cal', 'cal'),
  w('ou', '🥚', 'ou', 'ou'),
  w('urs', '🐻', 'urs', 'urs'),
  w('tren', '🚂', 'tren', 'tren'),
  w('nor', '☁️', 'nor', 'nor'),
  w('nas', '👃', 'nas', 'nas'),
  w('lup', '🐺', 'lup', 'lup'),
  w('tort', '🎂', 'tort', 'tort'),
  w('stea', '⭐', 'stea', 'stea'),
  /* two syllables */
  w('minge', '⚽', 'minge', 'min-ge'),
  w('para', '🍐', 'pară', 'pa-ră'),
  w('peste', '🐟', 'pește', 'peș-te'),
  w('casa', '🏠', 'casă', 'ca-să'),
  w('luna', '🌙', 'lună', 'lu-nă'),
  w('soare', '☀️', 'soare', 'soa-re'),
  w('rata', '🦆', 'rață', 'ra-ță'),
  w('vaca', '🐄', 'vacă', 'va-că'),
  w('oaie', '🐑', 'oaie', 'oa-ie'),
  w('tractor', '🚜', 'tractor', 'trac-tor'),
  w('zebra', '🦓', 'zebră', 'ze-bră'),
  w('floare', '🌸', 'floare', 'floa-re'),
  w('dinte', '🦷', 'dinte', 'din-te'),
  w('gura', '👄', 'gură', 'gu-ră'),
  w('sarpe', '🐍', 'șarpe', 'șar-pe'),
  w('tantar', '🦟', 'țânțar', 'țân-țar'),
  w('paine', '🍞', 'pâine', 'pâi-ne'),
  w('kiwi', '🥝', 'kiwi', 'ki-wi'),
  w('vulpe', '🦊', 'vulpe', 'vul-pe'),
  w('balon', '🎈', 'balon', 'ba-lon'),
  w('carte', '📖', 'carte', 'car-te'),
  w('broasca', '🐸', 'broască', 'broas-că'),
  w('robot', '🤖', 'robot', 'ro-bot'),
  w('morcov', '🥕', 'morcov', 'mor-cov'),
  /* three syllables */
  w('masina', '🚗', 'mașină', 'ma-și-nă'),
  w('pisica', '🐱', 'pisică', 'pi-si-că'),
  w('banana', '🍌', 'banană', 'ba-na-nă'),
  w('elefant', '🐘', 'elefant', 'e-le-fant'),
  w('albina', '🐝', 'albină', 'al-bi-nă'),
  w('ananas', '🍍', 'ananas', 'a-na-nas'),
  w('avion', '✈️', 'avion', 'a-vi-on'),
  w('inima', '❤️', 'inimă', 'i-ni-mă'),
  w('iepure', '🐰', 'iepure', 'ie-pu-re', false),
  w('fluture', '🦋', 'fluture', 'flu-tu-re'),
  w('umbrela', '☂️', 'umbrelă', 'um-bre-lă'),
  w('telefon', '📞', 'telefon', 'te-le-fon'),
  w('pepene', '🍉', 'pepene', 'pe-pe-ne'),
  /* four syllables */
  w('bicicleta', '🚲', 'bicicletă', 'bi-ci-cle-tă'),
  w('hipopotam', '🦛', 'hipopotam', 'hi-po-po-tam'),
  w('inghetata', '🍦', 'înghețată', 'în-ghe-ța-tă'),
  w('elicopter', '🚁', 'elicopter', 'e-li-cop-ter'),
]

const l = (id: string, name: string, sound: string, wordId: string, vowel = false): LetterDef => ({
  id,
  lower: id.toLocaleLowerCase('ro'),
  name,
  sound,
  wordId,
  vowel,
})

/** The 26 letters that have a clear child-familiar example word (J Q W X Y are only traced, see EXTRA_NAMES_RO) */
export const LETTERS_RO: readonly LetterDef[] = [
  l('A', 'a', 'aaa', 'albina', true),
  l('Ă', 'ă', 'ăăă', 'mar', true),
  l('Â', 'â', 'îîî', 'paine', true),
  l('B', 'be', 'bă', 'banana'),
  l('C', 'ce', 'că', 'casa'),
  l('D', 'de', 'dă', 'dinte'),
  l('E', 'e', 'eee', 'elefant', true),
  l('F', 'fe', 'fff', 'fluture'),
  l('G', 'ghe', 'gă', 'gura'),
  l('H', 'ha', 'hă', 'hipopotam'),
  l('I', 'i', 'iii', 'inima', true),
  l('Î', 'î', 'îîî', 'inghetata', true),
  l('K', 'ka', 'kă', 'kiwi'),
  l('L', 'le', 'lll', 'luna'),
  l('M', 'me', 'mmm', 'masina'),
  l('N', 'ne', 'nnn', 'nor'),
  l('O', 'o', 'ooo', 'ou', true),
  l('P', 'pe', 'pă', 'pisica'),
  l('R', 're', 'rrr', 'rata'),
  l('S', 'se', 'sss', 'soare'),
  l('Ș', 'șe', 'șșș', 'sarpe'),
  l('T', 'te', 'tă', 'tren'),
  l('Ț', 'țe', 'ță', 'tantar'),
  l('U', 'u', 'uuu', 'urs', true),
  l('V', 've', 'vvv', 'vaca'),
  l('Z', 'ze', 'zzz', 'zebra'),
]

/** The rest of the Romanian alphabet: only traced (no picture word), with the name the voice says */
export const EXTRA_NAMES_RO: Record<string, string> = { J: 'je', Q: 'chiu', W: 'dublu ve', X: 'ics', Y: 'igrec' }

/* ------------------------------------------------------------------ English */

export const WORDS_EN: readonly WordDef[] = [
  w('car', '🚗', 'car', 'car'),
  w('bus', '🚌', 'bus', 'bus'),
  w('ball', '⚽', 'ball', 'ball'),
  w('cat', '🐱', 'cat', 'cat'),
  w('dog', '🐶', 'dog', 'dog'),
  w('nose', '👃', 'nose', 'nose'),
  w('fish', '🐟', 'fish', 'fish'),
  w('sun', '☀️', 'sun', 'sun'),
  w('moon', '🌙', 'moon', 'moon'),
  w('star', '⭐', 'star', 'star'),
  w('tree', '🌳', 'tree', 'tree'),
  w('egg', '🥚', 'egg', 'egg'),
  w('duck', '🦆', 'duck', 'duck'),
  w('house', '🏠', 'house', 'house'),
  w('cake', '🎂', 'cake', 'cake'),
  w('pig', '🐷', 'pig', 'pig'),
  w('gift', '🎁', 'gift', 'gift'),
  w('kite', '🪁', 'kite', 'kite'),
  w('juice', '🧃', 'juice', 'juice'),
  w('apple', '🍎', 'apple', 'ap-ple'),
  w('rabbit', '🐰', 'rabbit', 'rab-bit'),
  w('monkey', '🐵', 'monkey', 'mon-key'),
  w('tiger', '🐯', 'tiger', 'ti-ger'),
  w('flower', '🌸', 'flower', 'flow-er'),
  w('zebra', '🦓', 'zebra', 'ze-bra'),
  w('lion', '🦁', 'lion', 'li-on'),
  w('robot', '🤖', 'robot', 'ro-bot'),
  w('pizza', '🍕', 'pizza', 'piz-za'),
  w('penguin', '🐧', 'penguin', 'pen-guin'),
  w('rocket', '🚀', 'rocket', 'rock-et'),
  w('turtle', '🐢', 'turtle', 'tur-tle'),
  w('hippo', '🦛', 'hippo', 'hip-po'),
  w('banana', '🍌', 'banana', 'ba-na-na'),
  w('elephant', '🐘', 'elephant', 'el-e-phant'),
  w('umbrella', '☂️', 'umbrella', 'um-brel-la'),
  w('butterfly', '🦋', 'butterfly', 'but-ter-fly'),
  w('octopus', '🐙', 'octopus', 'oc-to-pus'),
  w('dinosaur', '🦕', 'dinosaur', 'di-no-saur'),
  w('violin', '🎻', 'violin', 'vi-o-lin'),
  w('bicycle', '🚲', 'bicycle', 'bi-cy-cle'),
  w('helicopter', '🚁', 'helicopter', 'hel-i-cop-ter'),
  w('television', '📺', 'television', 'tel-e-vi-sion'),
  w('watermelon', '🍉', 'watermelon', 'wa-ter-mel-on', false),
]

/** English letters with a clear picture word (I Q W X Y have none). Sounds are the "first sound" of the word. */
export const LETTERS_EN: readonly LetterDef[] = [
  l('A', 'ay', 'aah', 'apple', true),
  l('B', 'bee', 'buh', 'ball'),
  l('C', 'see', 'kuh', 'cat'),
  l('D', 'dee', 'duh', 'dog'),
  l('E', 'ee', 'eh', 'egg', true),
  l('F', 'eff', 'fff', 'fish'),
  l('G', 'gee', 'guh', 'gift'),
  l('H', 'aitch', 'huh', 'house'),
  l('J', 'jay', 'juh', 'juice'),
  l('K', 'kay', 'kuh', 'kite'),
  l('L', 'ell', 'lll', 'lion'),
  l('M', 'em', 'mmm', 'moon'),
  l('N', 'en', 'nnn', 'nose'),
  l('O', 'oh', 'ah', 'octopus', true),
  l('P', 'pee', 'puh', 'pig'),
  l('R', 'ar', 'rrr', 'rabbit'),
  l('S', 'ess', 'sss', 'sun'),
  l('T', 'tee', 'tuh', 'tree'),
  l('U', 'you', 'uh', 'umbrella', true),
  l('V', 'vee', 'vvv', 'violin'),
  l('Z', 'zee', 'zzz', 'zebra'),
]

export const EXTRA_NAMES_EN: Record<string, string> = { I: 'eye', Q: 'cue', W: 'double you', X: 'ex', Y: 'why' }

/* ------------------------------------------------------------------ helpers */

export interface Lexicon {
  words: readonly WordDef[]
  letters: readonly LetterDef[]
}

export const lexiconFor = (lang: LittleLang): Lexicon =>
  lang === 'ro' ? { words: WORDS_RO, letters: LETTERS_RO } : { words: WORDS_EN, letters: LETTERS_EN }

export const wordById = (lex: Lexicon, id: string): WordDef => {
  const found = lex.words.find((x) => x.id === id)
  if (!found) throw new Error(`unknown word ${id}`)
  return found
}

/** Words that can be used for "first sound": their first letter has a LetterDef */
export const soundWords = (lex: Lexicon): WordDef[] => lex.words.filter((x) => x.fs && lex.letters.some((le) => le.id === x.first))

/** Letters that look or sound alike (kept apart in the first tasks): A Ă Â, I Î, S Ș, T Ț, plus a few print look-alikes */
const LOOKALIKE: readonly (readonly string[])[] = [
  ['A', 'Ă', 'Â'],
  ['I', 'Î'],
  ['S', 'Ș', 'Z'],
  ['T', 'Ț'],
  ['M', 'N'],
  ['B', 'D', 'P', 'R'],
  ['O', 'U', 'C'],
  ['E', 'F'],
  ['V', 'U'],
]
export const confusable = (a: string, b: string): boolean => a !== b && LOOKALIKE.some((g) => g.includes(a) && g.includes(b))

/** The letters with a diacritic (Romanian only) */
export const DIACRITIC_LETTERS = ['Ă', 'Â', 'Î', 'Ș', 'Ț']

/** The spoken name of any letter of the alphabet (also J Q W X Y) */
export function letterName(lang: LittleLang, id: string): string {
  const lex = lexiconFor(lang)
  const found = lex.letters.find((x) => x.id === id)
  if (found) return found.name
  return (lang === 'ro' ? EXTRA_NAMES_RO : EXTRA_NAMES_EN)[id] ?? id.toLowerCase()
}
