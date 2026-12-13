/**
 * A small rule-based Romanian syllabifier, used ONLY by the tests as a second opinion on the hand-written splits
 * of data.ts (the game itself uses the curated splits, never this function). It knows the patterns of the curated
 * word list, not the whole language:
 *   vowel groups are one nucleus when they are a common diphthong ("soa-re", "pâi-ne"), else each vowel is its own
 *   (hiatus: "a-vi-on", and two touching groups: "oa-ie");
 *   "gh" before a vowel is one consonant ("în-ghe-ța-tă");
 *   one consonant between nuclei goes with the next vowel (ma-și-nă);
 *   a stop (b c d f g p t) followed by l or r stays together (bi-ci-cle-tă, um-bre-lă);
 *   any other group of consonants is split after its first one (min-ge, trac-tor, țân-țar).
 */
const VOWELS = 'aăâeiîou'
const DIPHTHONGS = ['ea', 'oa', 'ie', 'âi', 'ou', 'ui', 'ai', 'ei', 'oi', 'au', 'eu', 'ău']
const STOPS = 'bcdfgpt'
const LIQUIDS = 'lr'

const isVowel = (c: string | undefined): boolean => c !== undefined && VOWELS.includes(c)

interface Tok {
  vowel: boolean
  s: string
}

function tokenize(w: string): Tok[] {
  const toks: Tok[] = []
  for (let i = 0; i < w.length; ) {
    if (isVowel(w[i])) {
      const pair = w.slice(i, i + 2)
      const joined = DIPHTHONGS.includes(pair) ? pair : w[i]
      toks.push({ vowel: true, s: joined })
      i += joined.length
    } else if (w.slice(i, i + 2) === 'gh' && isVowel(w[i + 2])) {
      toks.push({ vowel: false, s: 'gh' })
      i += 2
    } else {
      toks.push({ vowel: false, s: w[i] })
      i += 1
    }
  }
  return toks
}

export function syllabify(word: string): string[] {
  const toks = tokenize(word.toLocaleLowerCase('ro'))
  const nuclei = toks.map((t, i) => (t.vowel ? i : -1)).filter((i) => i >= 0)
  if (nuclei.length === 0) return [word]
  const out: string[] = []
  let onset = toks.slice(0, nuclei[0]).map((t) => t.s).join('')
  for (let k = 0; k < nuclei.length; k++) {
    const from = nuclei[k]
    const to = k + 1 < nuclei.length ? nuclei[k + 1] : toks.length
    const run = toks.slice(from + 1, to).map((t) => t.s)
    let coda: string[]
    let nextOnset: string[]
    if (k + 1 === nuclei.length) {
      coda = run
      nextOnset = []
    } else if (run.length <= 1) {
      coda = []
      nextOnset = run
    } else {
      const together = STOPS.includes(run[run.length - 2]) && LIQUIDS.includes(run[run.length - 1])
      const take = together ? 2 : 1
      coda = run.slice(0, run.length - take)
      nextOnset = run.slice(run.length - take)
    }
    out.push(onset + toks[from].s + coda.join(''))
    onset = nextOnset.join('')
  }
  return out
}
