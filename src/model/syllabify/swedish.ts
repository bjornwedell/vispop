const VOWELS = new Set('aeiouyåäöéèáàüæø');

const SJ_SOUNDS = ['skj', 'stj', 'sch', 'sj'];

/** Consonant clusters that may start a syllable inside a word (maximal onset). */
const ONSETS = new Set([
  'skr', 'skv', 'spr', 'spl', 'str', 'skj', 'stj', 'sch',
  'bl', 'br', 'dr', 'fl', 'fr', 'gl', 'gr', 'kl', 'kr', 'kv', 'pl', 'pr', 'tr',
  'sk', 'sl', 'sm', 'sn', 'sp', 'st', 'sv', 'sj', 'tj', 'ch', 'th', 'ph',
]);

const isLetter = (ch: string) => /\p{L}/u.test(ch);

interface Nucleus {
  start: number;
  end: number;
}

function findNuclei(lower: string[]): Nucleus[] {
  const nuclei: Nucleus[] = [];
  for (let i = 0; i < lower.length; i++) {
    if (!VOWELS.has(lower[i])) continue;
    // "au" is the one common Swedish diphthong; other vowel pairs are separate syllables (te-a-ter).
    if (lower[i] === 'a' && lower[i + 1] === 'u') {
      nuclei.push({ start: i, end: i + 1 });
      i++;
    } else {
      nuclei.push({ start: i, end: i });
    }
  }
  return nuclei;
}

/** Number of chars of the consonant cluster that belong to the next syllable. */
function charsToNextSyllable(cluster: string): number {
  if (cluster.length <= 1) return cluster.length;
  // s right after a vowel stays with it (sys-ter, mis-sa), unless it is a sj-sound (du-schar).
  if (cluster.startsWith('s') && !SJ_SOUNDS.some((sj) => cluster.startsWith(sj))) {
    return cluster.length - 1;
  }
  for (let len = Math.min(3, cluster.length); len >= 2; len--) {
    if (ONSETS.has(cluster.slice(-len))) return len;
  }
  return 1;
}

function syllabifySegment(segment: string): string[] {
  const chars = Array.from(segment);
  const lower = chars.map((c) => c.toLowerCase());
  const nuclei = findNuclei(lower);
  if (nuclei.length <= 1) return [segment];

  const splits: number[] = [];
  for (let n = 0; n < nuclei.length - 1; n++) {
    const from = nuclei[n].end + 1;
    const to = nuclei[n + 1].start;
    const cluster = lower
      .slice(from, to)
      .filter(isLetter)
      .join('');
    const toNext = charsToNextSyllable(cluster);
    // Walk back from the next vowel over `toNext` letters (skipping non-letters such as ').
    let split = to;
    let remaining = toNext;
    while (remaining > 0 && split > from) {
      split--;
      if (isLetter(lower[split])) remaining--;
    }
    splits.push(split);
  }

  const parts: string[] = [];
  let start = 0;
  for (const split of splits) {
    parts.push(chars.slice(start, split).join(''));
    start = split;
  }
  parts.push(chars.slice(start).join(''));
  return parts.filter((p) => p.length > 0);
}

/**
 * Splits a Swedish word (may include punctuation) into sung syllables.
 * One syllable per vowel; consonants between vowels are divided so that the next
 * syllable gets a pronounceable onset (vin-ter, an-dra, kan-ske, sjun-ga).
 */
export function syllabifySwedish(word: string): string[] {
  // Keep hyphens attached to the end of the preceding part: "hej-hopp" -> "hej-", "hopp".
  const segments = word.split(/(?<=-)/);
  return segments.flatMap(syllabifySegment);
}
