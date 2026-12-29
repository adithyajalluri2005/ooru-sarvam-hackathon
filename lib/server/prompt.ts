// Splits prompts/ooru-prompt.md into its parts and fills the blanks. No instructions live here.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Course, Tone } from '../course.ts';
import type { ReportLine } from '../talkTypes.ts';
import { call } from '../settings.ts';

export const promptFile = readFileSync(join(process.cwd(), 'prompts/ooru-prompt.md'), 'utf8');

export function promptParts(file: string): Record<string, string> {
  const parts: Record<string, string> = {};
  let current = '';
  for (const line of file.split(/\r?\n/)) {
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
function filling(name: string): string {
  const text = fillings.get(name);
  if (!text) throw new Error(`The prompt file has no filling called ${name}`);
  return text;
}

/** Fills the blanks. A numbered line, such as {line 4.1}, comes from the learner's own course. */
function render(course: Course, text: string, blanks: Record<string, string> = {}): string {
  const { language } = course;
  const everywhere: Record<string, string> = {
    language: language.name, language_key: language.name.toLowerCase(), script: language.unicodeScript, city: language.city, ...blanks,
  };
  const both = ({ ml, ro }: { ml: string; ro: string }) => `"${ml}" (${ro})`;
  const numbered = (kind: string, id: string) => {
    if (kind === 'talk') {
      const [moduleId, turn] = id.split('.').map(Number);
      const said = course.moduleById(moduleId ?? 0)?.conversation[(turn ?? 0) - 1];
      if (!said) throw new Error(`The course has no turn ${id}`);
      return both(said);
    }
    const line = course.lineById(id);
    if (kind === 'sound') return line.ro.replace(/[.?!]$/, '');
    return both(kind === 'book' ? line.textbook ?? line : line);
  };
  const once = (from: string) => from
    .replace(/\{(line|book|talk|sound) ([\d.]+)\}/g, (_, kind: string, id: string) => numbered(kind, id))
    .replace(/\{(\w+)\}/g, (whole, name: string) => everywhere[name] ?? fillings.get(`${name}_${language.code}`) ?? fillings.get(name) ?? whole);
  // A filling can hold blanks of its own, so a second round fills those.
  return once(once(text));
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
  /** Extra fillings for this turn only, such as "hold_back". */
  nudges?: string[];
};
export type Question = { system: string; user: string };

const listed = (items: string[], none: string) => items.join(', ') || none;
const bullets = (items: string[]) => items.map((item) => `- ${item}`).join('\n');

type Lesson = {
  dialogue: string[];
  nextPair: string[];
  targets: string[];
  review: string[];
  turnsNeeded: number;
  local: string[];
  learner: string[];
  customerLines: string[];
  isTea: boolean;
  isAuto: boolean;
  driverExamples: string[];
  /** The driver's last line, when it was about something else than the ride. */
  pending: string;
};

export function talkPrompt(course: Course, facts: TalkFacts, lesson?: Lesson): Question {
  const { stage, learnerLine } = facts;
  const hasTime = stage === 'opening' || stage === 'middle';
  const blanks: Record<string, string> = {
    person: plain(facts.person, 120), place: plain(facts.place, 120), goal: plain(facts.goal, 200),
    others: plain(facts.others, 80) || 'Nobody', twist: plain(facts.twist, 160) || 'nothing special',
    suggestion_rule: filling(lesson ? 'lesson_hints' : 'free_hints'),
    completion_rule: filling(lesson ? 'lesson_done' : 'free_done'),
    tone: filling(`tone_${facts.tone}`), practice: facts.isPractice ? filling('practice') : lesson ? filling('assignment') : '',
    style_lines: bullets(facts.styleLines.slice(0, 10)), stiff_lines: bullets(facts.stiffLines.slice(0, 5)),
    known_words: listed(facts.knownWords, 'almost nothing yet'), missed_words: listed(facts.missedWords.map((word) => plain(word, 80)), 'none so far'),
    last_openings: listed(facts.lastOpenings.map((line) => plain(line, 120)), 'nothing yet'),
    already_said: listed(facts.log.filter((line) => !line.isLearner).slice(-20).map((line) => plain(line.text, 120)), 'nothing yet'),
    turns_left: String(facts.turnsLeft), stage: stage === 'last' ? 'closing' : stage, level: facts.level,
    time: filling(hasTime ? 'time_plenty' : 'time_nearly_up'),
  };
  const intro = lesson ? part('LESSON') : part('VOICE') + part('CALL');
  const instructions = lesson?.isTea ? part('TEA') + part('ORDER') + part('JUDGE')
    : lesson?.isAuto ? part('AUTO') + part('JUDGE') : intro + part('LOST') + part('JUDGE') + part('ANSWER');
  if (lesson) {
    blanks.targets = bullets(lesson.targets);
    blanks.review = bullets(lesson.review) || filling('no_review');
    blanks.turns_needed = String(lesson.turnsNeeded);
    blanks.dialogue = bullets(lesson.dialogue);
    blanks.next_pair = lesson.nextPair.length ? bullets(lesson.nextPair) : filling('dialogue_end');
    blanks.local = bullets(lesson.local);
    blanks.learner = bullets(lesson.learner);
    blanks.customer_lines = bullets(lesson.customerLines);
    blanks.driver_examples = bullets(lesson.driverExamples);
    blanks.pending = lesson.pending;
  }
  const system = render(course, instructions, blanks);
  const past = facts.log.slice(-call.linesOfMemory).map((line) => `${line.isLearner ? 'Learner' : 'You'}: ${plain(line.text, 200)}`).join('\n');
  const said = learnerLine === null ? '' : `THE LEARNER JUST SAID\n<learner>${plain(learnerLine, 300)}</learner>\n\n`;
  let ask: string = stage;
  if (lesson && learnerLine !== null) {
    ask = lesson.turnsNeeded === 0 && hasTime ? 'final_answer' : 'lesson';
    if (lesson.turnsNeeded > 0 && hasTime) ask = 'continue_lesson';
    if (lesson.isAuto) ask = 'driver';
    if (lesson.isTea) ask = 'order';
  }
  return { system, user: `THE CALL SO FAR\n${past || '(nothing yet)'}\n\n${said}${[`ask_${ask}`, ...(facts.nudges ?? [])].map((name) => render(course, filling(name), blanks)).join('\n')}` };
}

export type AgainReason = 'dead_end' | 'repeat' | 'new_words' | 'no_goodbye' | 'off_course';
/** The same question, plus a note on why the last reply didn't pass. */
export const askAgain = (course: Course, question: Question, reason: AgainReason, aboutToSay: string, newWords: string[] = []): Question => ({
  ...question,
  user: `${question.user}\n\n${render(course, filling(`again_${reason}`), { about_to_say: plain(aboutToSay, 120), new_words: plain(newWords.join(', '), 200) })}`,
});

export function recoverLesson(course: Course, question: Question, goal: string, locals: string[], replies: string[], hasMore: boolean): Question {
  const fields: Record<string, string> = {
    goal: plain(goal, 200), choices_local: bullets(locals), choices_learner: bullets(replies),
    pending: filling(hasMore ? 'more_exchanges' : 'check_finish'),
  };
  const system = render(course, part('RECOVER'), fields);
  const history = question.user.slice(0, question.user.lastIndexOf('\n') + 1);
  return { system, user: history + filling('ask_recover') };
}

/** The learner is lost: the line they didn't follow, and the help so far. */
export function explainPrompt(course: Course, { line, meaning, before, couldSay, help, learnerLine }: { line: string; meaning: string; before: string[]; couldSay: { ml: string; en: string }[]; help: TalkFacts['log']; learnerLine: string }): Question {
  const soFar = help.map((one) => `${one.isLearner ? 'Learner' : 'You'}: ${plain(one.text, 600)}`).join('\n');
  return {
    system: render(course, part('EXPLAIN')),
    user: `THE TALK JUST BEFORE IT\n${before.map((one) => plain(one, 200)).join('\n') || '(nothing)'}\n\nTHE LINE THEY DIDN'T FOLLOW\n${plain(line, 200)}\n${meaning ? `It means: ${plain(meaning, 300)}\n` : ''}\nREPLIES THAT FIT IT\n${couldSay.map((one) => `${plain(one.ml, 200)}: ${plain(one.en, 200)}`).join('\n') || '(none listed)'}\n\nYOUR HELP SO FAR\n${soFar || '(nothing yet, so this is the first time)'}\n\nTHE LEARNER JUST SAID\n<learner>${plain(learnerLine, 300)}</learner>`,
  };
}

export type SoundsQuestion = { line: string; question: string; everyday: string; written: string };
export const soundsPrompt = (course: Course, line: string): SoundsQuestion => {
  const [question = '', everyday = '', written = ''] = ['question', 'everyday', 'written'].map((name) => render(course, filling(`sounds_${name}`)));
  return { line: plain(line, 300), question, everyday, written };
};

export const scenePrompt = (course: Course, situation: string): Question => ({ system: render(course, part('SCENE')), user: `<situation>${plain(situation, 400)}</situation>` });

export const checkPrompt = (course: Course, line: { ml: string; en: string }, heard: string): Question => ({
  system: render(course, part('CHECK')),
  user: `The line: ${line.ml}\nIt means: ${line.en}\n<heard>${plain(heard, 300)}</heard>`,
});

export function reportPrompt(course: Course, scene: { person: string; goal: string }, isGoalReached: boolean, lines: ReportLine[]): Question {
  const talk = lines.map((line, index) => {
    const notes = line.isLearner && line.verdict ? ` [${line.verdict}${line.better ? `, better: ${plain(line.better, 200)}` : ''}]` : '';
    return `${index + 1}. ${line.isLearner ? 'Learner' : 'Local'}: ${plain(line.text, 300)}${notes}`;
  });
  const facts = `They talked to: ${plain(scene.person, 120)}\nTheir goal: ${plain(scene.goal, 200)}\nGoal reached: ${isGoalReached ? 'yes' : 'no'}`;
  return { system: render(course, part('REPORT')), user: `${facts}\n<call>\n${talk.join('\n')}\n</call>` };
}
