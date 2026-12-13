/**
 * The little-kids games ("Cei mici", /mici). To add a game (docs/LITTLE.md "Add a game"):
 *   1. create `src/little/games/<id>/index.ts` default-exporting a `LittleGameModule` (makeRound + TaskView);
 *   2. here: set `load: () => import('./games/<id>')`, fill `levels`, and flip `ready` to true.
 * Nothing else changes: the /mici home, the runner, progress, stickers, telemetry and routes pick it up.
 *
 * Titles and intros are spoken, so they are short and friendly. Ordered as on the /mici home.
 */
import type { LittleAge, LittleGameDef, LittleGameId, LittleLevelDef } from './types'

const BOTH: readonly LittleAge[] = ['3-4', '5-6']
const OLDER: readonly LittleAge[] = ['5-6']

const lv = (level: number, ages: readonly LittleAge[], ro: string, en: string): LittleLevelDef => ({ level, ages, about: { ro, en } })

export const LITTLE_GAMES: readonly LittleGameDef[] = [
  {
    id: 'colors-shapes',
    emoji: '🎨',
    tone: 'pink',
    title: { ro: 'Culori și forme', en: 'Colours and shapes' },
    intro: { ro: 'Hai să ne jucăm cu culori și forme!', en: "Let's play with colours and shapes!" },
    ages: BOTH,
    levels: [
      lv(1, BOTH, 'Atinge culoarea pe care o auzi (2–3 jucării).', 'Tap the colour you hear (2–3 toys).'),
      lv(2, BOTH, '„Ce culoare are?”: alege pata de culoare potrivită.', '"What colour is it?": pick the matching paint.'),
      lv(3, BOTH, 'Sortează jucăriile în două coșuri colorate.', 'Sort toys into two coloured baskets.'),
      lv(4, BOTH, 'Atinge forma pe care o auzi.', 'Tap the shape you hear.'),
      lv(5, BOTH, 'Sortează după formă.', 'Sort by shape.'),
      lv(6, OLDER, 'Culoare ȘI formă: „pune triunghiurile albastre în coș”.', 'Colour AND shape: "put the blue triangles in the basket".'),
    ],
    ready: true,
    load: () => import('./games/colors-shapes'),
  },
  {
    id: 'counting',
    emoji: '🍎',
    tone: 'orange',
    title: { ro: 'Numărăm cu degețelul', en: 'Counting with a finger' },
    intro: { ro: 'Hai să numărăm cu degețelul!', en: "Let's count with a finger!" },
    ages: BOTH,
    levels: [
      lv(1, BOTH, 'Atinge fiecare obiect și numără cu voce: până la 5.', 'Tap each thing and count aloud: up to 5.'),
      lv(2, BOTH, '„Arată-mi 3 mere”: atinge până sunt atâtea (până la 5).', '"Show me 3 apples": tap until there are that many (up to 5).'),
      lv(3, BOTH, '„Unde sunt mai multe?” între două grupe.', '"Where are there more?" between two groups.'),
      lv(4, BOTH, 'Numără până la 10.', 'Count up to 10.'),
      lv(5, OLDER, 'Potrivește grupa cu cartonașul cu puncte.', 'Match the group to the dot card.'),
      lv(6, OLDER, 'Potrivește grupa cu cifra; „arată-mi” până la 10.', 'Match the group to the digit; "show me" up to 10.'),
    ],
    ready: true,
    load: () => import('./games/counting'),
  },
  {
    id: 'matching',
    emoji: '🧦',
    tone: 'green',
    title: { ro: 'Potriviri și perechi', en: 'Matching pairs' },
    intro: { ro: 'Hai să găsim perechile!', en: "Let's find the pairs!" },
    ages: BOTH,
    levels: [
      lv(1, BOTH, '„Cine face mu?”: animalul și sunetul lui (atingere).', '"Who says moo?": the animal and its sound (tap).'),
      lv(2, BOTH, 'Mama și puiul: trage puiul la mama lui (2–3 perechi).', 'Mother and baby: drag the baby to its mum (2–3 pairs).'),
      lv(3, BOTH, 'Lucrul și umbra lui: trage-l pe umbră (2–3 perechi).', 'The thing and its shadow: drag it onto the shadow (2–3 pairs).'),
      lv(4, BOTH, 'Ce merge împreună (șosetă–pantof, cheie–lacăt…): trage perechea (2–3).', 'What goes together (sock–shoe, key–lock…): drag the partner (2–3).'),
      lv(5, BOTH, 'Joc de memorie blând: 2, apoi 3, apoi 4 perechi cu fața în jos, fără timp și fără numărătoare.', 'A gentle memory game: 2, then 3, then 4 face-down pairs, no timer, no move counter.'),
    ],
    ready: true,
    load: () => import('./games/matching'),
  },
  {
    id: 'puzzle',
    emoji: '🧩',
    tone: 'blue',
    title: { ro: 'Puzzle cu imagini', en: 'Picture puzzle' },
    intro: { ro: 'Hai să facem un puzzle!', en: "Let's make a puzzle!" },
    ages: BOTH,
    levels: [
      lv(1, BOTH, 'Puzzle din 2 piese (jumătăți), cu conturul imaginii pe tablă.', 'A 2-piece puzzle (halves) with the picture faintly outlined on the board.'),
      lv(2, BOTH, 'Puzzle din 4 piese.', 'A 4-piece puzzle.'),
      lv(3, BOTH, 'Puzzle din 6 piese.', 'A 6-piece puzzle.'),
      lv(4, OLDER, 'Puzzle din 9 piese, fără contur (conturul apare după două încercări greșite).', 'A 9-piece puzzle with no outline (it appears after two mix-ups).'),
    ],
    ready: true,
    load: () => import('./games/puzzle'),
  },
  {
    id: 'patterns',
    emoji: '🔁',
    tone: 'purple',
    title: { ro: 'Ce urmează?', en: 'What comes next?' },
    intro: { ro: 'Hai să vedem ce urmează!', en: "Let's see what comes next!" },
    ages: BOTH,
    levels: [
      lv(1, BOTH, 'Continuă un șir cu două culori (roșu, albastru, roșu, ❓).', 'Continue a two-colour row (red, blue, red, ❓).'),
      lv(2, BOTH, 'Același lucru cu forme și obiecte.', 'The same with shapes and things.'),
      lv(3, BOTH, 'Modele cu repetări: AAB și ABB.', 'Patterns with a repeat: AAB and ABB.'),
      lv(4, BOTH, 'Modele cu trei elemente: ABC.', 'Patterns with three things: ABC.'),
      lv(5, OLDER, 'Șiruri care cresc: 1 punct, 2 puncte, 3 puncte…', 'Growing rows: 1 dot, 2 dots, 3 dots…'),
      lv(6, OLDER, '„Ce lipsește la mijloc?”', '"What is missing in the middle?"'),
    ],
    ready: true,
    load: () => import('./games/patterns'),
  },
  {
    id: 'compare',
    emoji: '🐘',
    tone: 'yellow',
    title: { ro: 'Mare și mic, sus și jos', en: 'Big and small, up and down' },
    intro: { ro: 'Hai să vedem ce e mare și ce e mic!', en: "Let's see what is big and what is small!" },
    ages: BOTH,
    levels: [
      lv(1, BOTH, 'Cel mai mare / cel mai mic dintre jucării.', 'The biggest / the smallest of the toys.'),
      lv(2, BOTH, 'Lung–scurt și înalt–scund.', 'Long–short and tall–short.'),
      lv(3, BOTH, 'Gros–subțire și plin–gol.', 'Thick–thin and full–empty.'),
      lv(4, BOTH, 'Poziții: „Atinge pisica de sub masă” (pe, sub, lângă, în).', 'Places: "Tap the cat under the table" (on, under, next to, in).'),
      lv(5, BOTH, 'Primul / ultimul într-un șir (5–6 ani: și cel din mijloc).', 'First / last in a line (5–6: also the middle one).'),
      lv(6, OLDER, 'În spatele / în fața, plus toate la un loc.', 'Behind / in front of, plus everything mixed.'),
    ],
    ready: true,
    load: () => import('./games/compare'),
  },
  {
    id: 'sounds-letters',
    emoji: '🔤',
    tone: 'blue',
    title: { ro: 'Sunete și litere', en: 'Sounds and letters' },
    intro: { ro: 'Hai să ascultăm sunetele!', en: "Let's listen to the sounds!" },
    ages: BOTH,
    levels: [
      lv(1, BOTH, '„Ce auzi?”: asculți un cuvânt și atingi poza lui (2–3 poze).', '"What do you hear?": hear a word and tap its picture (2–3 pictures).'),
      lv(2, BOTH, 'Bate toba la fiecare silabă, apoi alege câte bătăi (1–3 la 3–4 ani, 1–4 la 5–6).', 'Tap the drum once per syllable, then pick how many claps (1–3 for 3–4, 1–4 for 5–6).'),
      lv(3, OLDER, 'Cu ce sunet începe cuvântul: alege poza sau litera potrivită.', 'Which sound does the word start with: pick the matching picture or letter.'),
      lv(4, OLDER, 'Auzi o literă (sunetul și numele ei) și o atingi printre 3–4 litere mari, cu Ă Â Î Ș Ț.', 'Hear a letter (its sound and name) and tap it among 3–4 capitals, including Ă Â Î Ș Ț.'),
      lv(5, OLDER, 'Potrivește litera mare cu cea mică (și invers).', 'Match the capital with the small letter (and back).'),
    ],
    ready: true,
    load: () => import('./games/sounds-letters'),
  },
  {
    id: 'tracing',
    emoji: '✏️',
    tone: 'green',
    title: { ro: 'Trasăm cu degetul', en: 'Trace with a finger' },
    intro: { ro: 'Hai să desenăm cu degetul!', en: "Let's draw with a finger!" },
    ages: BOTH,
    levels: [
      lv(1, BOTH, 'Trage linii drepte (stânga–dreapta, sus–jos; oblice la 5–6 ani), urmând punctele.', 'Draw straight lines (left–right, top–bottom; slanted for 5–6) along the dots.'),
      lv(2, BOTH, 'Zigzag, unde, curbe și dealuri (spirală la 5–6 ani).', 'Zigzag, waves, curves and hills (a spiral for 5–6).'),
      lv(3, BOTH, 'Cerc, pătrat, triunghi.', 'Circle, square, triangle.'),
      lv(4, BOTH, 'Cifre: 0–5 și 7 la 3–4 ani, 0–9 la 5–6 ani, cu punct de start numerotat.', 'Digits: 0–5 and 7 for 3–4, 0–9 for 5–6, with a numbered start dot.'),
      lv(5, OLDER, 'Litere mari de tipar, cu Ă Â Î Ș Ț, cu ordinea liniilor numerotată.', 'Capital letters, including Ă Â Î Ș Ț, with numbered stroke order.'),
      lv(6, OLDER, '„Litere de atins”: litera mare, cu aspect de nisip, se trasează și se aude sunetul ei (idee Montessori).', '"Letters to touch": a big sandpaper-style letter is traced and its sound is heard (a Montessori idea).'),
    ],
    ready: true,
    load: () => import('./games/tracing'),
  },
  {
    id: 'montessori',
    emoji: '🪵',
    tone: 'orange',
    title: { ro: 'Activități inspirate din Montessori', en: 'Montessori-inspired activities' },
    intro: { ro: 'Hai să lucrăm încet și cu grijă!', en: "Let's work slowly and carefully!" },
    ages: BOTH,
    levels: [
      lv(1, BOTH, 'Turnul: cuburi de la cel mai mare la cel mai mic (3 cuburi).', 'The tower: cubes from the biggest to the smallest (3 cubes).'),
      lv(2, BOTH, 'Nuanțe: potrivește perechile identice.', 'Shades: match the identical pairs.'),
      lv(3, BOTH, 'Turnul cu 5 cuburi.', 'The tower with 5 cubes.'),
      lv(4, BOTH, 'Nuanțe: 3 nuanțe de la închis la deschis.', 'Shades: 3 shades from dark to light.'),
      lv(5, BOTH, 'Scara de bețe 1–5 (roșu/albastru; numărul se aude când bățul e pus).', 'The stair of rods 1–5 (red/blue; each number is spoken as the rod is placed).'),
      lv(6, BOTH, 'Sunetele: găsește două cutii care sună la fel (3 perechi).', 'Sounds: find two boxes that sound the same (3 pairs).'),
      lv(7, OLDER, 'Turnul cu 7 cuburi și 5 nuanțe.', 'The tower with 7 cubes and 5 shades.'),
      lv(8, OLDER, 'Scara 1–10, turnul cu 10 cuburi, 7 nuanțe.', 'The stair 1–10, the tower with 10 cubes, 7 shades.'),
      lv(9, OLDER, 'Cutia cu fuse: câte fuse în fiecare căsuță, de la 0 la 9.', 'The spindle box: how many spindles in each box, from 0 to 9.'),
    ],
    ready: true,
    load: () => import('./games/montessori'),
  },
]

/**
 * Show the games that are not built yet (as disabled "în curând" cards) — for development only. Later agents never
 * need it: a game appears by itself once `ready` is true.
 */
export const SHOW_COMING_SOON = false

/** A game is playable when it is ready AND has a module */
export const isPlayable = (def: LittleGameDef): boolean => def.ready && def.load !== null

/** The games the /mici home shows */
export function visibleGames(showComingSoon: boolean = SHOW_COMING_SOON): LittleGameDef[] {
  return LITTLE_GAMES.filter((g) => isPlayable(g) || showComingSoon)
}

export function getLittleGame(id: string | undefined): LittleGameDef | undefined {
  return LITTLE_GAMES.find((g) => g.id === id)
}

export const littleGameIds = (): LittleGameId[] => LITTLE_GAMES.map((g) => g.id)
