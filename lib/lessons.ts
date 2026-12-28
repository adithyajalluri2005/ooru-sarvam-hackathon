// Builds the six lessons of any module from the course. Tap and choose, and there is never one perfect sentence.
import { faceOf, lessonsPerHalf, moduleOfLine, type ConversationTurn, type Course, type CourseLine, type CourseModule, type Face, type Line, type Voice } from './course.ts';
import type { SavedWord } from './progress.ts';

export type Option = { ml: string; ro: string; en: string; isRight: boolean };
type Question = { title: string; subtitle?: string; options: Option[]; why: string };
export type Exercise =
  | { kind: 'card'; line: CourseLine }
  /** `line` is what the question teaches. A miss goes into My words. */
  | ({ kind: 'mean' | 'pick' | 'friend'; line: Line; lineId?: string } & Question)
  | ({ kind: 'situation' } & Question)
  | ({ kind: 'reply'; before: ConversationTurn[]; face: Face; theirVoice: Voice } & Question)
  | { kind: 'pairs'; title: string; lines: Line[]; meanings: Line[] };
export type QuestionExercise = Exclude<Exercise, { kind: 'card' | 'pairs' }>;
export const isQuestion = (exercise: Exercise): exercise is QuestionExercise => exercise.kind !== 'card' && exercise.kind !== 'pairs';

export function shuffled<Item>(items: readonly Item[]): Item[] {
  return items.map((item) => ({ item, order: Math.random() })).sort((a, b) => a.order - b.order).map(({ item }) => item);
}

const sameMeaning = (first: string, second: string) => first.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') === second.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const right = ({ ml, ro, en }: Line): Option => ({ ml, ro, en, isRight: true });
const wrong = ({ ml, ro, en }: Line): Option => ({ ml, ro, en, isRight: false });

/** Lines that differ from this one, and from each other, in both words and meaning. */
function otherLines(line: Line, count: number, pool: readonly CourseLine[]): CourseLine[] {
  const chosen: CourseLine[] = [];
  for (const other of shuffled(pool)) {
    if (chosen.length === count) break;
    if ([line, ...chosen].every((one) => one.ml !== other.ml && !sameMeaning(one.en, other.en))) chosen.push(other);
  }
  return chosen;
}

const upToModule = ({ allLines }: Course, moduleId: number) => allLines.filter((line) => moduleOfLine(line.id) <= Math.max(moduleId, 2));

const whatDoesItMean = (course: Course, line: CourseLine): Exercise => ({
  kind: 'mean', line, lineId: line.id, title: 'What does this mean?', why: line.note,
  options: shuffled([right(line), ...otherLines(line, 2, upToModule(course, moduleOfLine(line.id))).map(wrong)]),
});

function howDoYouSayIt(line: Line & { id?: string; note?: string }, pool: readonly CourseLine[]): Exercise {
  return {
    kind: 'pick', line, ...(line.id ? { lineId: line.id } : {}), title: `How do you say “${line.en}”${/[?!]$/.test(line.en) ? '' : '?'}`, why: line.note ?? '',
    options: shuffled([right(line), ...otherLines(line, 2, pool).map(wrong)]),
  };
}

function friendOrBook(line: CourseLine): Exercise | null {
  if (line.kind !== 'say' || !line.textbook || line.textbook.ml === line.ml) return null;
  return {
    kind: 'friend', line, lineId: line.id, title: 'Both are correct. Which one sounds like a friend?', subtitle: line.en, why: line.note,
    options: shuffled([right(line), wrong({ ...line.textbook, en: 'The book version' })]),
  };
}

const tapThePairs = (lines: readonly Line[]): Exercise => ({ kind: 'pairs', title: 'Tap the pairs', lines: shuffled(lines), meanings: shuffled(lines) });

function situationsOf({ lineById }: Course, courseModule: CourseModule, half: 1 | 2): Exercise[] {
  return courseModule.situations.filter((situation) => situation.half === half).map((situation) => ({
    kind: 'situation' as const, title: situation.q, why: situation.why ?? '',
    options: shuffled(situation.options
      ? situation.options.map((option, index) => ({ ...option, en: '', isRight: index === situation.answer }))
      : [...(situation.right ?? []).map((id) => right(lineById(id))), ...(situation.wrong ?? []).map((id) => wrong(lineById(id)))]),
  }));
}

function conversationOf({ lineById }: Course, courseModule: CourseModule, half: 1 | 2): Exercise[] {
  const { practiceCall } = courseModule;
  const conversation = half === 1 ? courseModule.conversation : courseModule.conversation2;
  return conversation.flatMap((turn, index) => (turn.who === 'them' ? [] : [{
    kind: 'reply' as const, title: index ? 'Which reply fits?' : `You go first. Say “${turn.en}”`, why: '',
    before: conversation.slice(Math.max(0, index - 3), index), face: faceOf(practiceCall), theirVoice: practiceCall.voice,
    options: shuffled([right(turn), ...(turn.wrong ?? []).map((id) => wrong(lineById(id)))]),
  }]));
}

/** Null is the lesson that uses the lines of its half. */
const linesInPart = [[0, 1, 2, 5], [3, 4, 6, 7], null, [8, 9, 10, 13], [11, 12, 14, 15], null] as const;

/** `part` is 0 to 5. */
export function buildLesson(course: Course, moduleId: number, part: number): Exercise[] {
  const courseModule = course.moduleById(moduleId);
  if (!courseModule) throw new Error(`The course has no module ${moduleId}`);
  const positions = linesInPart[part];
  if (!positions) {
    const half = part < lessonsPerHalf ? 1 : 2;
    const lookUp = courseModule.lookUp.length ? [tapThePairs(shuffled(courseModule.lookUp).slice(0, 4))] : [];
    return [...situationsOf(course, courseModule, half), ...lookUp, ...conversationOf(course, courseModule, half)];
  }
  const lines = positions.map((position) => courseModule.lines[position]).filter((line) => line !== undefined);
  const older = shuffled(course.allLines.filter((line) => moduleOfLine(line.id) < moduleId)).slice(0, (part % lessonsPerHalf) + 1);
  const friend = lines.map(friendOrBook).find((exercise) => exercise !== null);
  return [
    ...lines.flatMap((line, index) => [{ kind: 'card' as const, line }, index % 2 ? howDoYouSayIt(line, courseModule.lines) : whatDoesItMean(course, line)]),
    tapThePairs(lines),
    ...(friend ? [friend] : []),
    ...older.map((line) => whatDoesItMean(course, line)),
  ];
}

const checkLineIds = ['1.1', '2.1', '3.1', '5.2', '13.4', '21.2'];
/** The six questions that let a book learner skip ahead. */
export const buildLevelCheck = (course: Course): Exercise[] => checkLineIds.map((id) => howDoYouSayIt(course.lineById(id), upToModule(course, moduleOfLine(id))));

export const buildWordQuiz = ({ allLines }: Course, words: readonly SavedWord[]): Exercise[] =>
  words.slice(0, 6).map((word) => howDoYouSayIt(allLines.find((line) => line.ml === word.ml) ?? word, allLines));

/** The same question again, with its options in a new order. */
export const askedAgain = <One extends QuestionExercise>(exercise: One): One => ({ ...exercise, options: shuffled(exercise.options) });
