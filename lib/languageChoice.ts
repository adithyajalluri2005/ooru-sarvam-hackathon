// Which language is being learnt. Saved in this browser. Each tab reads it once, so changing it in one tab
// never pulls the language out from under a call in another.
import { useSyncExternalStore } from 'react';
import { firstLanguage, isLanguageCode, type LanguageCode } from './languages.ts';

const storageKey = 'desilingo-language';
let chosen: LanguageCode | null = null;
const listeners = new Set<() => void>();

function load(): LanguageCode {
  try {
    const saved = localStorage.getItem(storageKey);
    return isLanguageCode(saved) ? saved : firstLanguage;
  } catch (error) {
    console.warn('Could not read the saved language', error);
    return firstLanguage;
  }
}

export const getLanguage = () => (chosen ??= load());

export function chooseLanguage(code: LanguageCode) {
  chosen = code;
  try {
    localStorage.setItem(storageKey, code);
  } catch (error) {
    console.warn('Could not save the language, so it lasts until the page closes', error);
  }
  listeners.forEach((tell) => tell());
}

export function onLanguageChange(tell: () => void) {
  listeners.add(tell);
  return () => { listeners.delete(tell); };
}

export const useLanguage = () => useSyncExternalStore(onLanguageChange, getLanguage, () => firstLanguage);
