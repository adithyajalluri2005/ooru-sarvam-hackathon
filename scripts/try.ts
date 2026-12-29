// Tries the real AIs by hand. It costs a few credits, so npm run check never runs it.
//   npm run try voices          the same lines in several voices, on the page voices/index.html
//   npm run try hear <file>     what Saaras hears in a recording, in both modes
//   npm run try openings        the same scene started three times
//   npm run try chat            a six-turn call in the terminal
//   npm run try verdicts        English, mixed and Malayalam lines, and what the AI says about each
// Malayalam only. The tests cover the other languages.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { courseIn } from '../lib/server/courses.ts';
import { hear, speak } from '../lib/server/sarvam.ts';
import { talk } from '../lib/server/talk.ts';
import { speakers } from '../lib/settings.ts';
import type { TalkRequest } from '../lib/talkTypes.ts';

const course = courseIn('ml');
const { allLines, language } = course;
const base: TalkRequest = {
  turnId: 'try', scene: { kind: 'fixed', id: '1' }, twist: 'The tea is too hot', log: [], learnerLine: null, lastMeaning: '', couldSay: [], helpTalk: null, stage: 'opening',
  turnsLeft: 8, level: 'normal', knownLines: [], missedWords: [], lastOpenings: [],
};
async function timed<Answer>(work: () => Promise<Answer>) {
  const startedAt = Date.now();
  const answer = await work();
  return { answer, tookMs: Date.now() - startedAt };
}

const voiceChoices = [
  ['Female', 'bulbul:v3', 'priya'], ['Female', 'bulbul:v4-flash', 'anagha_ml_companion'], ['Female', 'bulbul:v4-flash', 'nimisha_ml_companion'],
  ['Male', 'bulbul:v3', 'shubh'], ['Male', 'bulbul:v4-flash', 'midhun_ml_companion'], ['Male', 'bulbul:v4-flash', 'sreejith_ml_customer'],
] as const;
/** The same course lines in every voice, on one page, so a person can choose by ear. */
async function voices() {
  mkdirSync('voices', { recursive: true });
  const said = [...new Map(allLines.filter((line) => /ശരി|നന്ദി|ഇരിക്ക|മനസ്സിലായില്ല|വഴി|പഴ/.test(line.ml)).map((line) => [line.ml, line])).values()];
  const isAbout = (word: string) => said.find((line) => line.ml.includes(word));
  const lines = ['ശരി', 'നന്ദി', 'ഇരിക്ക', 'മനസ്സിലായില്ല', 'വഴി', 'പഴ'].map(isAbout).filter((line) => line !== undefined);
  const rows = await Promise.all(lines.map(async (line, row) => {
    const cells = await Promise.all(voiceChoices.map(async ([, model, speaker]) => {
      const file = `${speaker}-${row}.mp3`;
      writeFileSync(`voices/${file}`, await speak(language, { text: line.ml, voice: 'female', speaker, model }));
      return `<td><audio controls preload="none" src="${file}"></audio></td>`;
    }));
    return `<tr><th>${line.ro}<br>${line.ml}<br><small>${line.en}</small></th>${cells.join('')}</tr>`;
  }));
  const heads = voiceChoices.map(([kind, model, speaker]) => `<th>${kind}<br>${speaker.split('_')[0]}<br><small>${`${model}${Object.values<string>(speakers.ml).includes(speaker) ? ', in the app now' : ''}`}</small></th>`);
  writeFileSync('voices/index.html', `<!doctype html><meta charset="utf-8"><title>Choose a voice</title><style>body{font:18px system-ui;margin:24px}td,th{padding:10px;text-align:left}audio{width:190px}</style><h1>Choose one female and one male voice</h1><table><tr><th></th>${heads.join('')}</tr>${rows.join('')}</table>`);
  console.log(`${lines.length} lines in ${voiceChoices.length} voices. Open voices/index.html`);
}

async function hearFile(file: string) {
  const type = `audio/${extname(file).slice(1).replace('mp3', 'mpeg').replace('m4a', 'mp4')}`;
  for (const mode of ['verbatim', 'transcribe', 'codemix'] as const) {
    const { answer, tookMs } = await timed(() => hear(language, new Blob([readFileSync(file)], { type }), mode));
    console.log(`${mode}: ${answer} (${tookMs} ms)`);
  }
}

async function openings() {
  const lastOpenings: string[] = [];
  for (const twist of ['She made too many snacks', 'She is watching a film', 'The tea is too hot']) {
    const answer = await talk(course, { ...base, twist, lastOpenings: [...lastOpenings] });
    if (answer.isBlocked || answer.help) throw new Error('blocked, or it thought you were lost');
    lastOpenings.push(answer.reply.ml);
    console.log(`${answer.reply.ro} · ${answer.reply.ml} (${answer.reply.en})`);
  }
}

async function chat() {
  const log: TalkRequest['log'] = [];
  for (const learnerLine of [null, 'ആ, ചായ വേണം', 'പഞ്ചസാര വേണ്ട', 'ബിസ്ക്കറ്റ് വേണ്ട', 'ഓഫീസിൽ നിന്ന് വന്നതാ', 'ദയവായി വെള്ളം തരുമോ', 'പിന്നെ കാണാം']) {
    const stage = learnerLine === null ? 'opening' : learnerLine === 'പിന്നെ കാണാം' ? 'last' : 'middle';
    const { answer, tookMs } = await timed(() => talk(course, { ...base, log: [...log], learnerLine, stage }));
    if (answer.isBlocked || answer.help) throw new Error('blocked, or it thought you were lost');
    if (learnerLine) {
      log.push({ isLearner: true, text: learnerLine });
      console.log(`  you: ${learnerLine} [${answer.verdict}${answer.better ? `, better: ${answer.better.ro}` : ''}]`);
    }
    log.push({ isLearner: false, text: answer.reply.ml });
    console.log(`them: ${answer.reply.ro} (${answer.reply.en}) ${tookMs} ms${answer.isGoalReached ? ' GOAL' : ''}`);
  }
}

async function verdictsOf() {
  const log = [{ isLearner: false, text: 'എവിടെ പോണം?' }];
  const cases: [string, string][] = [
    ['ഐ വാണ്ട് ടു ഗോ ടു ദ സ്റ്റേഷൻ', 'english'], ['I want to go to the station', 'english'], ['പ്ലീസ് ടേക്ക് മി ടു ദി സ്റ്റേഷൻ', 'english'],
    ['കാൻ യു ഡ്രോപ്പ് മി അറ്റ് ദ സ്റ്റേഷൻ', 'english'], ['സ്റ്റേഷനിൽ പോണം', 'natural'], ['സ്റ്റേഷൻ', 'natural'], ['സ്റ്റേഷൻ വരെ ഒന്ന് ഡ്രോപ്പ് ചെയ്യാമോ', 'natural'],
    ['റെയിൽവേ സ്റ്റേഷനിലേക്കാ ചേട്ടാ', 'natural'], ['ദയവായി എന്നെ റെയിൽവേ സ്റ്റേഷനിൽ കൊണ്ടുപോകുമോ', 'textbook'], ['മഴ കസേര പച്ച', 'unclear'],
  ];
  const results = await Promise.all(cases.map(async ([learnerLine, expected]) => {
    const answer = await talk(course, { ...base, scene: { kind: 'fixed', id: 'auto' }, twist: '', log, learnerLine, stage: 'middle' });
    return { learnerLine, expected, got: answer.isBlocked ? 'blocked' : answer.help ? 'lost' : answer.verdict };
  }));
  results.forEach((one) => console.log(`${one.got === one.expected ? 'ok  ' : 'DIFF'} ${one.got.padEnd(9)} (${one.expected}) ${one.learnerLine}`));
}

const [, , command, file] = process.argv;
if (command === 'voices') await voices();
else if (command === 'hear' && file) await hearFile(file);
else if (command === 'openings') await openings();
else if (command === 'chat') await chat();
else if (command === 'verdicts') await verdictsOf();
else console.log('Say what to try: voices, hear <file>, openings, chat or verdicts.');
