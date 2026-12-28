import { modules } from './course.ts';

// Malayalam script to Manglish, for lines nobody wrote a Manglish version for, such as what the learner just said.
const vowels: Record<string, string> = { അ: 'a', ആ: 'aa', ഇ: 'i', ഈ: 'ee', ഉ: 'u', ഊ: 'oo', ഋ: 'ru', എ: 'e', ഏ: 'e', ഐ: 'ai', ഒ: 'o', ഓ: 'o', ഔ: 'au' };
const vowelSigns: Record<string, string> = { 'ാ': 'aa', 'ി': 'i', 'ീ': 'ee', 'ു': 'u', 'ൂ': 'oo', 'ൃ': 'ru', 'െ': 'e', 'േ': 'e', 'ൈ': 'ai', 'ൊ': 'o', 'ോ': 'o', 'ൌ': 'au', 'ൗ': 'au' };
const consonants: Record<string, string> = {
  ക: 'k', ഖ: 'kh', ഗ: 'g', ഘ: 'gh', ങ: 'ng', ച: 'ch', ഛ: 'chh', ജ: 'j', ഝ: 'jh', ഞ: 'nj', ട: 't', ഠ: 'th', ഡ: 'd', ഢ: 'dh', ണ: 'n',
  ത: 'th', ഥ: 'th', ദ: 'd', ധ: 'dh', ന: 'n', പ: 'p', ഫ: 'f', ബ: 'b', ഭ: 'bh', മ: 'm', യ: 'y', ര: 'r', റ: 'r', ല: 'l', ള: 'l', ഴ: 'zh', വ: 'v', ശ: 'sh', ഷ: 'sh', സ: 's', ഹ: 'h',
};
const finals: Record<string, string> = { ൺ: 'n', ൻ: 'n', ർ: 'r', ൽ: 'l', ൾ: 'l', ൿ: 'k', 'ം': 'm', 'ഃ': 'h' };
const pairs: [string, string][] = [['സ്റ്റേഷന്റ', 'stationt'], ['സ്റ്റേഷന', 'station'], ['ട്ട', 'tt'], ['ണ്ട', 'nd'], ['മ്പ', 'mb'], ['ണ്ഡ', 'nd'], ['ങ്ങ', 'ng'], ['ഞ്ഞ', 'nj'], ['റ്റ', 'tt'], ['ന്റ', 'nt'], ['ൻറ', 'nt'], ['ച്ച', 'ch'], ['ത്ത', 'th'], ['സ്റ്റ', 'st'], ['ന്ത', 'nth'], ['ങ്ക', 'nk'], ['ഞ്ച', 'nch'], ['ക്ഷ', 'ksh'], ['ള്ള', 'll']];
const virama = '്';

export const isMalayalamScript = (text: string) => /[\u0d00-\u0d7f]/.test(text);

/** Words the course already writes in both scripts, so "സ്റ്റേഷനിൽ" comes out as "stationil". */
const courseWords = new Map([['സ്റ്റേഷൻ', 'station'], ['സെറ്റ്', 'set'], ['താങ്ക്സ്', 'thanks']]); // Not taught, but learners still say them.
const bare = (word: string) => word.replace(/[.,?!"“”\u200b-\u200d]/g, '');
for (const { ml, ro } of modules.flatMap((one) => [...one.lines, ...one.conversation, ...one.conversation2, ...one.lookUp])) {
  const [scriptWords, manglishWords] = [ml.split(' ').map(bare), ro.split(' ').map(bare)];
  if (scriptWords.length !== manglishWords.length) continue;
  scriptWords.forEach((word, index) => {
    const manglish = manglishWords[index];
    if (manglish && isMalayalamScript(word) && !courseWords.has(word)) courseWords.set(word, manglish);
  });
}

export const toManglish = (ml: string) => ml.replace(/[\u0d00-\u0d7f\u200b-\u200d]+/g, (word) => courseWords.get(bare(word)) ?? spell(word));

function spell(word: string): string {
  const text = word.normalize('NFC').replace(/[\u200b-\u200d]/g, '');
  let out = '';
  for (let index = 0; index < text.length;) {
    const pair = pairs.find(([letters]) => text.startsWith(letters, index));
    const letters = pair?.[0] ?? text.charAt(index);
    const isSoftT = letters === 'ട' && index > 0;
    const sound = isSoftT ? 'd' : (pair?.[1] ?? consonants[letters]);
    index += letters.length;
    if (sound === undefined) {
      out += vowels[letters] ?? finals[letters] ?? vowelSigns[letters] ?? letters;
      continue;
    }
    const next = text.charAt(index);
    const isWordEnd = !isMalayalamScript(text.charAt(index + 1));
    if (next === virama) {
      out += sound + (isWordEnd ? 'u' : '');
      index++;
    } else if (vowelSigns[next] !== undefined) {
      out += sound + vowelSigns[next];
      index++;
    } else out += `${sound}a`;
  }
  return out;
}
