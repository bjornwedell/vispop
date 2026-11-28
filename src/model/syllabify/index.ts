import type { LanguageCode } from '../types';
import { syllabifySwedish } from './swedish';

export type Syllabifier = (word: string) => string[];

export interface LanguageOption {
  code: LanguageCode;
  name: string;
}

const syllabifiers: Record<LanguageCode, Syllabifier> = {
  sv: syllabifySwedish,
};

export const LANGUAGES: LanguageOption[] = [{ code: 'sv', name: 'Svenska' }];

export const DEFAULT_LANGUAGE: LanguageCode = 'sv';

export function syllabify(word: string, language: LanguageCode): string[] {
  const syllabifier = syllabifiers[language] ?? syllabifiers[DEFAULT_LANGUAGE];
  return syllabifier(word);
}
