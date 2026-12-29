'use client';
import { chooseLanguage, useLanguage } from '@/lib/languageChoice';
import { languages } from '@/lib/languages';

/** Changes the language everywhere. Each one keeps its own progress. */
export function LanguageSwitch() {
  const code = useLanguage();
  return (
    <div className="chips" role="group" aria-label="Language">
      {languages.map((one) => (
        <button key={one.code} aria-pressed={one.code === code} onClick={() => chooseLanguage(one.code)}>
          <b lang={one.code}>{one.nativeName}</b> {one.name}{one.isBeta ? <small className="beta">beta</small> : null}
        </button>
      ))}
    </div>
  );
}
