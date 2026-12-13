/**
 * Words and pictures of "Potriviri și perechi" (pure data, own wording: docs/LEGAL_CONTENT_POLICY.md `licence: OWN`).
 * Pictures are system emoji or the two small SVG drawings of visuals.tsx; nothing third-party.
 *
 * Romanian forms are the DEFINITE singular ("vaca", "câinele") because every sentence names a known thing:
 * "Vaca face mu, mu", "Vaca și vițelul!".
 */

/** What is drawn: an emoji (optionally smaller), or one of our own SVG drawings */
export type Visual = { kind: 'emoji'; emoji: string; scale?: number } | { kind: 'art'; art: 'brush' | 'paste' }

const emoji = (e: string, scale?: number): Visual => ({ kind: 'emoji', emoji: e, scale })

/** A thing named in both languages (definite forms: "vaca" / "the cow") */
export interface Named {
  ro: string
  en: string
}

/* ------------------------------------------------------------------ level 1: who makes this sound */

export interface AnimalDef {
  id: string
  emoji: string
  name: Named
  sound: Named
  /** Known by every 3-year-old: the only ones the youngest hear */
  early: boolean
}

const animal = (id: string, e: string, ro: string, roSound: string, en: string, enSound: string, early = false): AnimalDef => ({
  id,
  emoji: e,
  name: { ro, en },
  sound: { ro: roSound, en: enSound },
  early,
})

export const ANIMALS: readonly AnimalDef[] = [
  animal('cow', '🐄', 'vaca', 'mu, mu', 'the cow', 'moo, moo', true),
  animal('dog', '🐶', 'câinele', 'ham, ham', 'the dog', 'woof, woof', true),
  animal('cat', '🐱', 'pisica', 'miau, miau', 'the cat', 'meow, meow', true),
  animal('duck', '🦆', 'rața', 'mac, mac', 'the duck', 'quack, quack', true),
  animal('sheep', '🐑', 'oaia', 'bee, bee', 'the sheep', 'baa, baa', true),
  animal('pig', '🐷', 'porcul', 'groh, groh', 'the pig', 'oink, oink', true),
  animal('horse', '🐴', 'calul', 'iha, iha', 'the horse', 'neigh, neigh'),
  animal('frog', '🐸', 'broasca', 'oac, oac', 'the frog', 'ribbit, ribbit'),
  animal('rooster', '🐓', 'cocoșul', 'cucurigu', 'the rooster', 'cock-a-doodle-doo'),
  animal('hen', '🐔', 'găina', 'cot, cot', 'the hen', 'cluck, cluck'),
  animal('bee', '🐝', 'albina', 'bzz, bzz', 'the bee', 'buzz, buzz'),
  animal('bird', '🐦', 'pasărea', 'cip, cip', 'the bird', 'tweet, tweet'),
]

/* ------------------------------------------------------------------ level 2: mother and baby */

export interface FamilyDef {
  id: string
  mother: { visual: Visual; name: Named }
  baby: { visual: Visual; name: Named }
}

const family = (id: string, mEmoji: string, mRo: string, mEn: string, bEmoji: string, bRo: string, bEn: string): FamilyDef => ({
  id,
  mother: { visual: emoji(mEmoji), name: { ro: mRo, en: mEn } },
  baby: { visual: emoji(bEmoji, 0.8), name: { ro: bRo, en: bEn } },
})

export const FAMILIES: readonly FamilyDef[] = [
  family('cow', '🐄', 'vaca', 'the cow', '🐮', 'vițelul', 'the calf'),
  family('hen', '🐔', 'găina', 'the hen', '🐥', 'puiul', 'the chick'),
  family('sheep', '🐑', 'oaia', 'the sheep', '🐑', 'mielul', 'the lamb'),
  family('dog', '🐕', 'câinele', 'the dog', '🐶', 'cățelul', 'the puppy'),
  family('cat', '🐈', 'pisica', 'the cat', '🐱', 'pisoiul', 'the kitten'),
  family('horse', '🐎', 'calul', 'the horse', '🐴', 'mânzul', 'the foal'),
  family('pig', '🐖', 'porcul', 'the pig', '🐷', 'purcelul', 'the piglet'),
  family('goat', '🐐', 'capra', 'the goat', '🐐', 'iedul', 'the kid'),
  family('duck', '🦆', 'rața', 'the duck', '🦆', 'bobocul', 'the duckling'),
]

/* ------------------------------------------------------------------ level 3: object and its shadow */

export interface ShadowDef {
  id: string
  emoji: string
  name: Named
}

const shadow = (id: string, e: string, ro: string, en: string): ShadowDef => ({ id, emoji: e, name: { ro, en } })

/** Things with clearly different outlines (a shadow must be recognisable and different from the others) */
export const SHADOWS: readonly ShadowDef[] = [
  shadow('elephant', '🐘', 'elefantul', 'the elephant'),
  shadow('giraffe', '🦒', 'girafa', 'the giraffe'),
  shadow('fish', '🐟', 'peștele', 'the fish'),
  shadow('butterfly', '🦋', 'fluturele', 'the butterfly'),
  shadow('car', '🚗', 'mașina', 'the car'),
  shadow('plane', '✈️', 'avionul', 'the plane'),
  shadow('tree', '🌳', 'copacul', 'the tree'),
  shadow('house', '🏠', 'casa', 'the house'),
  shadow('star', '⭐', 'steaua', 'the star'),
  shadow('apple', '🍎', 'mărul', 'the apple'),
  shadow('banana', '🍌', 'banana', 'the banana'),
  shadow('balloon', '🎈', 'balonul', 'the balloon'),
  shadow('rooster', '🐓', 'cocoșul', 'the rooster'),
  shadow('snail', '🐌', 'melcul', 'the snail'),
]

/* ------------------------------------------------------------------ level 4: things that go together */

export interface TogetherDef {
  id: string
  first: { visual: Visual; name: Named }
  second: { visual: Visual; name: Named }
}

const together = (id: string, a: Visual, aRo: string, aEn: string, b: Visual, bRo: string, bEn: string): TogetherDef => ({
  id,
  first: { visual: a, name: { ro: aRo, en: aEn } },
  second: { visual: b, name: { ro: bRo, en: bEn } },
})

export const TOGETHER: readonly TogetherDef[] = [
  together('sock', emoji('🧦'), 'șoseta', 'the sock', emoji('👟'), 'pantoful', 'the shoe'),
  together('key', emoji('🔑'), 'cheia', 'the key', emoji('🔒'), 'lacătul', 'the lock'),
  together('rain', emoji('🌧️'), 'ploaia', 'the rain', emoji('☂️'), 'umbrela', 'the umbrella'),
  together('teeth', { kind: 'art', art: 'brush' }, 'periuța', 'the toothbrush', { kind: 'art', art: 'paste' }, 'pasta de dinți', 'the toothpaste'),
  together('dog', emoji('🐶'), 'câinele', 'the dog', emoji('🦴'), 'osul', 'the bone'),
  together('rabbit', emoji('🐰'), 'iepurele', 'the rabbit', emoji('🥕'), 'morcovul', 'the carrot'),
  together('bee', emoji('🐝'), 'albina', 'the bee', emoji('🌻'), 'floarea', 'the flower'),
  together('spoon', emoji('🥄'), 'lingura', 'the spoon', emoji('🍲'), 'supa', 'the soup'),
  together('pencil', emoji('✏️'), 'creionul', 'the pencil', emoji('📄'), 'foaia', 'the paper'),
  together('milk', emoji('🥛'), 'laptele', 'the milk', emoji('🍪'), 'fursecul', 'the cookie'),
  together('monkey', emoji('🐒'), 'maimuța', 'the monkey', emoji('🍌'), 'banana', 'the banana'),
  together('ball', emoji('⚽'), 'mingea', 'the ball', emoji('🥅'), 'poarta', 'the goal'),
]

/* ------------------------------------------------------------------ level 5: memory cards */

export interface CardDef {
  id: string
  emoji: string
  name: Named
}

const card = (id: string, e: string, ro: string, en: string): CardDef => ({ id, emoji: e, name: { ro, en } })

export const CARDS: readonly CardDef[] = [
  card('apple', '🍎', 'mărul', 'the apple'),
  card('banana', '🍌', 'banana', 'the banana'),
  card('strawberry', '🍓', 'căpșuna', 'the strawberry'),
  card('dog', '🐶', 'câinele', 'the dog'),
  card('cat', '🐱', 'pisica', 'the cat'),
  card('car', '🚗', 'mașina', 'the car'),
  card('flower', '🌸', 'floarea', 'the flower'),
  card('duck', '🦆', 'rața', 'the duck'),
  card('fish', '🐟', 'peștele', 'the fish'),
  card('balloon', '🎈', 'balonul', 'the balloon'),
  card('star', '⭐', 'steaua', 'the star'),
  card('butterfly', '🦋', 'fluturele', 'the butterfly'),
]
