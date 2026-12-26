// Tries the real AIs by hand. It costs a few credits, so npm run check never runs it.
//   npm run try voices          one line in six voices, saved in voices/
//   npm run try hear <file>     what Saaras hears in a recording, in both modes
//   npm run try openings        the same scene started three times
//   npm run try chat            a six-turn call in the terminal
//   npm run try verdicts        English, mixed and Malayalam lines, and what the AI says about each
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { hear, speak } from '../lib/server/sarvam.ts';
import { talk } from '../lib/server/talk.ts';
import type { TalkRequest } from '../lib/talkTypes.ts';

const base: TalkRequest = {
  turnId: 'try', scene: { kind: 'fixed', id: '1' }, twist: 'The tea is too hot', log: [], learnerLine: null, stage: 'opening',
  turnsLeft: 8, level: 'normal', knownLines: [], missedWords: [], lastOpenings: [],
};
async function timed<Answer>(work: () => Promise<Answer>) {
  const startedAt = Date.now();
  const answer = await work();
  return { answer, tookMs: Date.now() - startedAt };
}

async function voices() {
  mkdirSync('voices', { recursive: true });
  await Promise.all(['priya', 'ishita', 'shubh', 'ritu', 'aditya', 'rahul'].map(async (speaker) => {
    const { answer, tookMs } = await timed(() => speak({ text: 'കഴിച്ചോ? വാ, ഒരു ചായ കുടിക്കാം.', voice: 'female', speaker }));
    writeFileSync(`voices/${speaker}.mp3`, answer);
    console.log(`voices/${speaker}.mp3 in ${tookMs} ms`);
  }));
}

async function hearFile(file: string) {
  const type = `audio/${extname(file).slice(1).replace('mp3', 'mpeg').replace('m4a', 'mp4')}`;
  for (const mode of ['verbatim', 'transcribe', 'codemix'] as const) {
    const { answer, tookMs } = await timed(() => hear(new Blob([readFileSync(file)], { type }), mode));
    console.log(`${mode}: ${answer} (${tookMs} ms)`);
  }
}

async function openings() {
  const lastOpenings: string[] = [];
  for (const twist of ['She made too many snacks', 'She is watching a film', 'The tea is too hot']) {
    const answer = await talk({ ...base, twist, lastOpenings: [...lastOpenings] });
    if (answer.isBlocked) throw new Error('blocked');
    lastOpenings.push(answer.reply.ml);
    console.log(`${answer.reply.ro} · ${answer.reply.ml} (${answer.reply.en})`);
  }
}

async function chat() {
  const log: TalkRequest['log'] = [];
  for (const learnerLine of [null, 'ആ, ചായ വേണം', 'പഞ്ചസാര വേണ്ട', 'ബിസ്ക്കറ്റ് വേണ്ട', 'ഓഫീസിൽ നിന്ന് വന്നതാ', 'ദയവായി വെള്ളം തരുമോ', 'പിന്നെ കാണാം']) {
    const stage = learnerLine === null ? 'opening' : learnerLine === 'പിന്നെ കാണാം' ? 'last' : 'middle';
    const { answer, tookMs } = await timed(() => talk({ ...base, log: [...log], learnerLine, stage }));
    if (answer.isBlocked) throw new Error('blocked');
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
    const answer = await talk({ ...base, scene: { kind: 'fixed', id: 'auto' }, twist: '', log, learnerLine, stage: 'middle' });
    return { learnerLine, expected, got: answer.isBlocked ? 'blocked' : answer.verdict };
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
