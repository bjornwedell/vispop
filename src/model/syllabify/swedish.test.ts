import { describe, expect, it } from 'vitest';
import { syllabifySwedish } from './swedish';

const split = (word: string) => syllabifySwedish(word).join('-');

describe('syllabifySwedish', () => {
  it.each([
    ['och', 'och'],
    ['i', 'i'],
    ['vinter', 'vin-ter'],
    ['kommer', 'kom-mer'],
    ['sjunga', 'sjun-ga'],
    ['tacka', 'tac-ka'],
    ['andra', 'an-dra'],
    ['kanske', 'kan-ske'],
    ['syster', 'sys-ter'],
    ['fönster', 'fön-ster'],
    ['människa', 'män-nis-ka'],
    ['stjärnorna', 'stjär-nor-na'],
    ['duschar', 'du-schar'],
    ['teater', 'te-a-ter'],
    ['Maria', 'Ma-ri-a'],
    ['Augusti', 'Au-gus-ti'],
    ['idé', 'i-dé'],
    ['hm', 'hm'],
  ])('%s -> %s', (word, expected) => {
    expect(split(word)).toBe(expected);
  });

  it('keeps punctuation attached', () => {
    expect(syllabifySwedish('(sjunga,')).toEqual(['(sjun', 'ga,']);
    expect(syllabifySwedish('stjärnor!')).toEqual(['stjär', 'nor!']);
  });

  it('splits at hyphens and keeps the hyphen on the first part', () => {
    expect(syllabifySwedish('hej-hopp')).toEqual(['hej-', 'hopp']);
  });

  it('preserves the original text when joined', () => {
    for (const word of ['Glädjens', 'blomstertid', "sjung'", 'väntan...']) {
      expect(syllabifySwedish(word).join('')).toBe(word);
    }
  });
});
