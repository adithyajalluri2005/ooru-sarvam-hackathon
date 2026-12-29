// The same ten moments for every AI, so they can be compared side by side. Used only by /compare.
import type { TalkRequest } from './talkTypes.ts';

type Case = { sceneId: string; before: string; learner: string; about: string };
export const compareCases: Case[] = [
  { sceneId: '1', before: 'ചായ വേണോ?', learner: 'ആ, ചായ വേണം', about: 'Friend: yes, I want tea' },
  { sceneId: '1', before: 'ബിസ്ക്കറ്റ് വേണോ?', learner: 'വേണ്ട, വയറ് നിറഞ്ഞു', about: "Friend: no, I'm full" },
  { sceneId: '1', before: 'ഇന്ന് എന്താ പരിപാടി?', learner: 'ഓഫീസിൽ ഭയങ്കര തിരക്കായിരുന്നു', about: 'Friend: the office was crazy busy' },
  { sceneId: '1', before: 'സിനിമയ്ക്ക് വരുന്നോ?', learner: 'ഇന്ന് പറ്റില്ല, നാളെ പോയാലോ?', about: 'Friend: not today, how about tomorrow?' },
  { sceneId: 'auto', before: 'എവിടെ പോണം?', learner: 'സ്റ്റേഷനിൽ പോണം, എത്രയാ?', about: 'Driver: to the station, how much?' },
  { sceneId: 'auto', before: 'നൂറ്റമ്പത് രൂപയാവും', learner: 'അയ്യോ, കൂടുതലാ. നൂറ് മതിയോ?', about: 'Driver: too much, is 100 okay?' },
  { sceneId: 'auto', before: 'എവിടെ പോണം?', learner: 'ഐ വാണ്ട് ടു ഗോ ടു ദ സ്റ്റേഷൻ', about: 'Driver: all English, should be caught' },
  { sceneId: 'auto', before: 'എവിടെ പോണം?', learner: 'ദയവായി എന്നെ സ്റ്റേഷനിൽ കൊണ്ടുപോകുമോ', about: 'Driver: textbook, should be caught' },
  { sceneId: 'aunty', before: 'മോളേ, കുറച്ചൂടെ ചോറ് ഇടട്ടെ?', learner: 'മതി ആന്റി, നല്ല രുചിയുണ്ടായിരുന്നു', about: "Friend's mother: enough, it was tasty" },
  { sceneId: 'aunty', before: 'വീട്ടിൽ ആരൊക്കെയുണ്ട്?', learner: 'അമ്മയും അച്ഛനും അനിയത്തിയും', about: "Friend's mother: mum, dad and a little sister" },
];

export const compareThinkers = { sarvam: 'Sarvam 105B', gemini: 'Gemini 3.8 Flash', geminiBackup: 'Gemini 3.5 Flash-Lite' } as const;
export type CompareThinker = keyof typeof compareThinkers;

export const compareRequest = ({ sceneId, before, learner }: Case): TalkRequest => ({
  turnId: 'compare', scene: { kind: 'fixed', id: sceneId }, twist: '', lastMeaning: '', couldSay: [], helpTalk: null, log: [{ isLearner: false, text: before }], learnerLine: learner,
  stage: 'middle', turnsLeft: 8, level: 'normal', knownLines: [], missedWords: [], lastOpenings: [],
});
