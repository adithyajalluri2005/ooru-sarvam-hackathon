// The languages someone can choose. Everything else about a language lives in its own course file.

export const languages = [
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', isBeta: false },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', isBeta: true },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', isBeta: true },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', isBeta: true },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', isBeta: true },
] as const;
export type LanguageCode = (typeof languages)[number]['code'];
export const firstLanguage: LanguageCode = 'ml';
export const isLanguageCode = (value: unknown): value is LanguageCode => languages.some((one) => one.code === value);
