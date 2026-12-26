// Splits prompts/ooru-prompt.md into its parts and fills the blanks. No instructions live here.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Tone } from '../course.ts';
import type { ReportLine } from '../talkTypes.ts';
import { call } from '../settings.ts';

export const promptFile = readFileSync(join(process.cwd(), 'prompts/ooru-prompt.md'), 'utf8');

export function promptParts(file: string): Record<string, string> {
  const parts: Record<string, string> = {};
  let current = '';
  for (const line of file.split('\n')) {
    const heading = line.match(/^=== (\w+) ===$/)?.[1];
    if (heading) {
      current = heading;
      parts[heading] = '';
    } else if (current) parts[current] += `${line}\n`;
  }
  return parts;
}

const parts = promptParts(promptFile);
const part = (name: string) => {
  const text = parts[name];
  if (!text) throw new Error(`The prompt file has no ${name} part`);
  return text;
};
const fillings = new Map(part('FILLINGS').split('\n').filter(Boolean).map((line) => {
  const colon = line.indexOf(': ');
  return [line.slice(0, colon), line.slice(colon + 2)];
}));
export function filling(name: string): string {
  const text = fillings.get(name);
  if (!text) throw new Error(`The prompt file has no filling called ${name}`);
  return text;
}

/** Text from outside goes into the prompt as plain words: no tags, no blanks, one line. */
export const plain = (text: string, longest: number) => text.replace(/[<>{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, longest);

export type CallStage = 'opening' | 'middle' | 'closing' | 'last';
export type TalkFacts = {
  person: string; place: string; goal: string; others: string; tone: Tone; twist: string; isPractice: boolean;
  styleLines: string[]; stiffLines: string[]; knownWords: string[]; missedWords: string[]; lastOpenings: string[];
  log: { isLearner: boolean; text: string }[];
  stage: CallStage; turnsLeft: number; level: 'easy' | 'normal' | 'quick';
  /** Null when the AI opens the call. */
  learnerLine: string | null;
};
export type Question = { system: string; user: string };

const listed = (items: string[], none: string) => items.join(', ') || none;
const bullets = (items: string[]) => items.map((item) => `- ${item}`).join('\n');

export function talkPrompt(facts: TalkFacts): Question {
  const { stage, learnerLine } = facts;
  const hasTime = stage === 'opening' || stage === 'middle';
  const blanks: Record<string, string> = {
    person: plain(facts.person, 120), place: plain(facts.place, 120), goal: plain(facts.goal, 200),
    others: plain(facts.others, 80) || 'Nobody', twist: plain(facts.twist, 160) || 'nothing special',
    practice: facts.isPractice ? filling('practice') : '',
    tone: filling(`tone_${facts.tone}`),
    style_lines: bullets(facts.styleLines.slice(0, 10)), stiff_lines: bullets(facts.stiffLines.slice(0, 5)),
    known_words: listed(facts.knownWords, 'almost nothing yet'), missed_words: listed(facts.missedWords.map((word) => plain(word, 80)), 'none so far'),
    last_openings: listed(facts.lastOpenings.map((line) => plain(line, 120)), 'nothing yet'),
    already_said: listed(facts.log.filter((line) => !line.isLearner).slice(-20).map((line) => plain(line.text, 120)), 'nothing yet'),
    turns_left: String(facts.turnsLeft), stage: stage === 'last' ? 'closing' : stage, level: facts.level,
    time: filling(hasTime ? 'time_plenty' : 'time_nearly_up'),
  };
  const system = (part('VOICE') + part('CALL')).replace(/\{(\w+)\}/g, (whole, name: string) => blanks[name] ?? whole);
  const past = facts.log.slice(-call.linesOfMemory).map((line) => `${line.isLearner ? 'Learner' : 'You'}: ${plain(line.text, 200)}`).join('\n');
  const said = learnerLine === null ? '' : `THE LEARNER JUST SAID\n<learner>${plain(learnerLine, 300)}</learner>\n\n`;
  return { system, user: `THE CALL SO FAR\n${past || '(nothing yet)'}\n\n${said}${filling(`ask_${stage}`)}` };
}

export type AgainReason = 'dead_end' | 'repeat' | 'new_words' | 'no_goodbye';
/** The same question, plus a note on why the last reply didn't pass. */
export const askAgain = (question: Question, reason: AgainReason, aboutToSay: string, newWords: string[] = []): Question => ({
  ...question,
  user: `${question.user}\n\n${filling(`again_${reason}`).replace('{about_to_say}', plain(aboutToSay, 120)).replace('{new_words}', plain(newWords.join(', '), 200))}`,
});

/** The learner is lost: the line they didn't follow, and the help so far. */
export function explainPrompt({ line, meaning, before, couldSay, help, learnerLine }: { line: string; meaning: string; before: string[]; couldSay: { ml: string; en: string }[]; help: TalkFacts['log']; learnerLine: string }): Question {
  const soFar = help.map((one) => `${one.isLearner ? 'Learner' : 'You'}: ${plain(one.text, 600)}`).join('\n');
  return {
    system: part('EXPLAIN'),
    user: `THE TALK JUST BEFORE IT\n${before.map((one) => plain(one, 200)).join('\n') || '(nothing)'}\n\nTHE LINE THEY DIDN'T FOLLOW\n${plain(line, 200)}\n${meaning ? `It means: ${plain(meaning, 300)}\n` : ''}\nREPLIES THAT FIT IT\n${couldSay.map((one) => `${plain(one.ml, 200)}: ${plain(one.en, 200)}`).join('\n') || '(none listed)'}\n\nYOUR HELP SO FAR\n${soFar || '(nothing yet, so this is the first time)'}\n\nTHE LEARNER JUST SAID\n<learner>${plain(learnerLine, 300)}</learner>`,
  };
}

export const scenePrompt = (situation: string): Question => ({ system: part('SCENE'), user: `<situation>${plain(situation, 400)}</situation>` });

export const checkPrompt = (line: { ml: string; en: string }, heard: string): Question => ({
  system: part('CHECK'),
  user: `The line: ${line.ml}\nIt means: ${line.en}\n<heard>${plain(heard, 300)}</heard>`,
});

export function reportPrompt(scene: { person: string; goal: string }, isGoalReached: boolean, lines: ReportLine[]): Question {
  const talk = lines.map((line, index) => {
    const notes = line.isLearner && line.verdict ? ` [${line.verdict}${line.better ? `, better: ${plain(line.better, 200)}` : ''}]` : '';
    return `${index + 1}. ${line.isLearner ? 'Learner' : 'Local'}: ${plain(line.text, 300)}${notes}`;
  });
  const facts = `They talked to: ${plain(scene.person, 120)}\nTheir goal: ${plain(scene.goal, 200)}\nGoal reached: ${isGoalReached ? 'yes' : 'no'}`;
  return { system: part('REPORT'), user: `${facts}\n<call>\n${talk.join('\n')}\n</call>` };
}
