// Turns a language's own script into English letters, for lines nobody wrote that version for, such as what the
// learner just said. Words the course already writes both ways always come first.
import type { Language, Line } from './course.ts';
import type { LanguageCode } from './languages.ts';

// Indian scripts share one plan in Unicode: "ka" sits at the same place in each block. So one table serves all five.
const blockStart: Record<LanguageCode, number> = { ml: 0x0d00, te: 0x0c00, ta: 0x0b80, kn: 0x0c80, hi: 0x0900 };
const vowels: Record<number, string> = { 0x05: 'a', 0x06: 'aa', 0x07: 'i', 0x08: 'ee', 0x09: 'u', 0x0a: 'oo', 0x0b: 'ru', 0x0d: 'e', 0x0e: 'e', 0x0f: 'e', 0x10: 'ai', 0x11: 'o', 0x12: 'o', 0x13: 'o', 0x14: 'au' };
const vowelSigns: Record<number, string> = { 0x3e: 'aa', 0x3f: 'i', 0x40: 'ee', 0x41: 'u', 0x42: 'oo', 0x43: 'ru', 0x45: 'e', 0x46: 'e', 0x47: 'e', 0x48: 'ai', 0x49: 'o', 0x4a: 'o', 0x4b: 'o', 0x4c: 'au', 0x57: 'au' };
const consonants: Record<number, string> = {
  0x15: 'k', 0x16: 'kh', 0x17: 'g', 0x18: 'gh', 0x19: 'ng', 0x1a: 'ch', 0x1b: 'chh', 0x1c: 'j', 0x1d: 'jh', 0x1e: 'nj', 0x1f: 't', 0x20: 'th', 0x21: 'd', 0x22: 'dh', 0x23: 'n',
  0x24: 'th', 0x25: 'th', 0x26: 'd', 0x27: 'dh', 0x28: 'n', 0x29: 'n', 0x2a: 'p', 0x2b: 'f', 0x2c: 'b', 0x2d: 'bh', 0x2e: 'm', 0x2f: 'y', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'l', 0x34: 'zh', 0x35: 'v',
  0x36: 'sh', 0x37: 'sh', 0x38: 's', 0x39: 'h',
};
const [nasalAbove, nasal, breath, dotBelow, virama] = [0x01, 0x02, 0x03, 0x3c, 0x4d];

type Rules = {
  /** Letter groups that don't sound like their parts. The first one that fits is used. */
  groups: [string, string][];
  own?: Record<number, string>;
  /** Letters that stand alone at the end of a syllable. */
  finals?: Record<string, string>;
  /** Words learners say that no lesson teaches. */
  words?: [string, string][];
};
const rules: Record<LanguageCode, Rules> = {
  ml: {
    groups: [['സ്റ്റേഷന്റ', 'stationt'], ['സ്റ്റേഷന', 'station'], ['ട്ട', 'tt'], ['ണ്ട', 'nd'], ['മ്പ', 'mb'], ['ണ്ഡ', 'nd'], ['ങ്ങ', 'ng'], ['ഞ്ഞ', 'nj'], ['റ്റ', 'tt'], ['ന്റ', 'nt'], ['ൻറ', 'nt'], ['ച്ച', 'ch'], ['ത്ത', 'th'], ['സ്റ്റ', 'st'], ['ന്ത', 'nth'], ['ങ്ക', 'nk'], ['ഞ്ച', 'nch'], ['ക്ഷ', 'ksh'], ['ള്ള', 'll']],
    finals: { ൺ: 'n', ൻ: 'n', ർ: 'r', ൽ: 'l', ൾ: 'l', ൿ: 'k' },
    words: [['സ്റ്റേഷൻ', 'station'], ['സെറ്റ്', 'set'], ['താങ്ക്സ്', 'thanks']],
  },
  te: { groups: [['స్టేషన', 'station'], ['చ్చ', 'ch'], ['త్త', 'th'], ['ట్ట', 'tt'], ['క్ష', 'ksh'], ['జ్ఞ', 'gn']], own: { 0x36: 's' } },
  kn: { groups: [['ಸ್ಟೇಷನ', 'station'], ['ಚ್ಚ', 'ch'], ['ತ್ತ', 'th'], ['ಟ್ಟ', 'tt'], ['ಕ್ಷ', 'ksh'], ['ಜ್ಞ', 'jn'], ['ಸ್ವ', 'sw'], ['ಜ್ವ', 'jw']] },
  ta: { groups: [['ஸ்டேஷன', 'station'], ['ஃப', 'f'], ['ங்க', 'ng'], ['ஞ்ச', 'nj'], ['ண்ட', 'nd'], ['ந்த', 'ndh'], ['ம்ப', 'mb'], ['ன்ற', 'ndr'], ['ற்ற', 'tr'], ['க்க', 'kk'], ['ச்ச', 'ch'], ['ட்ட', 'tt'], ['த்த', 'th'], ['ப்ப', 'pp'], ['க்ஷ', 'ksh']], own: { 0x1a: 's' } },
  hi: { groups: [['स्टेशन', 'station'], ['क्ष', 'ksh'], ['ज्ञ', 'gy'], ['ज़', 'z'], ['च्च', 'cch'], ['फ़', 'f']], own: { 0x24: 't', 0x1f: 't', 0x2b: 'ph', 0x1e: 'n' } },
};
/** Between vowels, one Tamil letter turns soft: k sounds like g, and t like d. */
const softTamil: Record<number, string> = { 0x15: 'g', 0x1f: 'd', 0x24: 'dh', 0x2a: 'b' };

/** One consonant and the vowel after it. An unwritten "a" is the one a letter has when no vowel sign follows. */
type Sound = { sound: string; vowel: string; isUnwritten?: boolean };

const invisible = /[\u200b-\u200d]/g;
const bare = (word: string) => word.replace(/[.,?!"“”।\u200b-\u200d]/g, '');

export function makeSpelling({ code, unicodeScript }: Pick<Language, 'code' | 'unicodeScript'>, lines: readonly Pick<Line, 'ml' | 'ro'>[]) {
  const start = blockStart[code];
  const { groups, own = {}, finals = {}, words = [] } = rules[code];
  const scriptLetter = new RegExp(`\\p{Script=${unicodeScript}}`, 'u');
  const scriptRun = new RegExp(`[\\p{Script=${unicodeScript}}\\u200b-\\u200d]+`, 'gu');
  const foreignLetter = new RegExp(`[^\\p{Script=${unicodeScript}}\\p{Script=Latin}\\p{Script=Common}\\p{Script=Inherited}]`, 'u');
  const hasScript = (text: string) => scriptLetter.test(text);

  const courseWords = new Map(words);
  for (const { ml, ro } of lines) {
    const [scriptParts, latinParts] = [ml.split(' ').map(bare), ro.split(' ').map(bare)];
    if (scriptParts.length !== latinParts.length) continue;
    scriptParts.forEach((word, index) => {
      const latin = latinParts[index];
      if (latin && hasScript(word) && !courseWords.has(word)) courseWords.set(word, latin);
    });
  }

  const place = (letter: string) => (letter ? letter.charCodeAt(0) - start : -1);
  const nasalBefore = (next: number) => (next < 0 || (next >= 0x2a && next <= 0x2e) ? 'm' : 'n');

  function spell(word: string): string {
    const text = word.normalize('NFC').replace(invisible, '');
    const sounds: Sound[] = [];
    const addVowel = (vowel: string) => sounds.push({ sound: '', vowel });
    for (let index = 0; index < text.length;) {
      const group = groups.find(([letters]) => text.startsWith(letters, index));
      const letters = group?.[0] ?? text.charAt(index);
      const at = place(letters);
      const isAfterVowel = index > 0 && sounds.at(-1)?.vowel !== '';
      let sound = group?.[1] ?? own[at] ?? consonants[at];
      if (!group && code === 'ml' && at === 0x1f && index > 0) sound = 'd';
      index += letters.length;
      if (sound === undefined) {
        if (at === nasalAbove) addVowel('n');
        else if (at === nasal) addVowel(code === 'ml' ? 'm' : code === 'hi' && index >= text.length ? 'n' : nasalBefore(place(text.charAt(index))));
        else if (at === breath) addVowel('h');
        else if (at !== dotBelow && at !== virama) addVowel(vowels[at] ?? finals[letters] ?? vowelSigns[at] ?? (at >= 0 && at < 0x80 ? '' : letters));
        continue;
      }
      if (place(text.charAt(index)) === dotBelow) index++;
      const next = place(text.charAt(index));
      const isWordEnd = index + 1 >= text.length;
      if (!group && code === 'ta' && isAfterVowel && next !== virama) sound = softTamil[at] ?? sound;
      const sign = vowelSigns[next];
      if (next === virama) {
        sounds.push({ sound, vowel: code === 'ml' && isWordEnd ? 'u' : '' });
        index++;
      } else if (sign !== undefined) {
        // Hindi writes a long vowel at the end of a word that English letters keep short: "aati", "thoda".
        sounds.push({ sound, vowel: code === 'hi' && isWordEnd ? ({ aa: 'a', ee: 'i' }[sign] ?? sign) : sign });
        index++;
      } else sounds.push({ sound, vowel: 'a', isUnwritten: true });
    }
    return (code === 'hi' ? withoutSilentA(sounds) : sounds).map(({ sound, vowel }) => sound + vowel).join('');
  }

  return {
    hasScript,
    /** The AI sometimes slips letters of another script, such as Chinese, into the middle of a word. */
    hasForeignLetters: (text: string) => foreignLetter.test(text),
    scriptWords: (text: string) => text.match(scriptRun)?.filter(hasScript) ?? [],
    toLatin: (text: string) => text.replace(scriptRun, (word) => courseWords.get(bare(word)) ?? spell(word)).replace(/ ?।/g, '.'),
  };
}

/** In Hindi the last "a" of a word isn't said, and neither is one in the middle with a full syllable on both sides. */
function withoutSilentA(sounds: Sound[]) {
  const kept = sounds.map((one) => ({ ...one }));
  for (let index = kept.length - 1; index > 0; index--) {
    const [before, here, after] = [kept[index - 1], kept[index], kept[index + 1]];
    if (!here?.isUnwritten) continue;
    if (!after || (before?.vowel && after.sound && after.vowel)) here.vowel = '';
  }
  return kept;
}
