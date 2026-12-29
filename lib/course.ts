// One course, made from its JSON file. The browser loads one language (lib/currentCourse.ts) and the server
// has them all (lib/server/courses.ts). Line numbers mean the same thing in every language.
import type { LanguageCode } from './languages.ts';
import { openToEveryone } from './settings.ts';
import { makeSpelling } from './spelling.ts';

/** One line of the language: `ml` is always its own script, `ro` the same words in English letters. */
export type Line = { ml: string; ro: string; en: string };
export type LineKind = 'say' | 'hear';
export type CourseLine = Line & { id: string; kind: LineKind; note: string; textbook?: { ml: string; ro: string } };
export type Situation = {
  /** Which half of the module it belongs to. */
  half: 1 | 2;
  q: string;
  why?: string;
  right?: string[];
  wrong?: string[];
  options?: { ml: string; ro: string }[];
  answer?: number;
};
export type ConversationTurn = Line & { who: 'them' | 'you'; wrong?: string[] };
export type Tone = 'friend' | 'shop' | 'elder';
export type Voice = 'male' | 'female';
export type Face = 'auto' | 'chai' | 'market' | 'anu' | 'rahul';
export type PracticeCall = {
  person: string; place: string; goal: string; others: string; tone: Tone; voice: Voice; twists: string[];
};
export type CourseModule = {
  id: number; name: string; can: string; pattern: string; task: string;
  lines: CourseLine[]; lookUp: Line[]; conversation: ConversationTurn[]; conversation2: ConversationTurn[]; situations: Situation[]; practiceCall: PracticeCall;
};
export type Assignment = {
  id: string; name: string; person: string; place: string; goal: string; others: string; tone: Tone; face: Face;
  twists: string[]; opensAfterModule: number;
  sampleTalk?: {
    turns?: { says: Line; options: (Line & { verdict: string })[] }[];
    goodbye?: Line;
    switchesToEnglish?: string;
  };
};
type Stage = { name: string; can: string; modules: number[] };
export type Language = {
  code: LanguageCode; sarvamCode: string; name: string; nativeName: string; unicodeScript: string; city: string;
  /** Asked at the end of every explanation: "Shall we go?" */
  shallWeGo: Line;
  /** "Okay", "yes" or "got it" after an explanation, the way speech recognition writes them. */
  goingOnWords: string[];
};
/** scripts/check.mjs checks what is inside the files, so the shape can be trusted. */
export type CourseFile = { language: Language; stages: Stage[]; modules: CourseModule[]; scenes: Assignment[] };

// What is the same in every language

/** Each half of a module has two lessons with new lines, and one that uses them. */
export const lessonsPerModule = 6;
export const lessonsPerHalf = 3;
export const linesPerHalf = 8;
const modulesPerCourse = 35;

export const isModuleId = (id: number) => Number.isInteger(id) && id >= 1 && id <= modulesPerCourse;
export const moduleOfLine = (id: string) => Number(id.split('.')[0]);
export const isInFirstHalf = (id: string) => Number(id.split('.')[1]) <= linesPerHalf;
export const isLineId = (id: string) => /^\d{1,2}\.\d{1,2}$/.test(id) && isModuleId(moduleOfLine(id)) && Number(id.split('.')[1]) >= 1 && Number(id.split('.')[1]) <= linesPerHalf * 2;

export const lessonKey = (moduleId: number, part: number) => `${moduleId}-${part}`;
const areDone = (doneLessons: readonly string[], moduleId: number, lessons: number) =>
  Array.from({ length: lessons }, (_, part) => lessonKey(moduleId, part)).every((key) => doneLessons.includes(key));
export const isModuleDone = (doneLessons: readonly string[], moduleId: number) => areDone(doneLessons, moduleId, lessonsPerModule);
/** A conversation needs only the first half of its module: its phrases come from there. Those in `openToEveryone` need nothing. */
export const isAssignmentOpen = (assignment: Assignment, doneLessons: readonly string[], isEverythingOpen: boolean) =>
  isEverythingOpen || openToEveryone.includes(assignment.id) || areDone(doneLessons, assignment.opensAfterModule, lessonsPerHalf);

export const firstName = (person: string) => person.split(',')[0] ?? person;
export function faceOf(practice: PracticeCall): Face {
  // Friends are young. Everyone else is a grown-up at work, or older.
  if (practice.tone === 'friend') return practice.voice === 'male' ? 'rahul' : 'anu';
  if (practice.voice === 'male') return /auto|driver|conductor/i.test(practice.person) ? 'auto' : 'chai';
  return 'market';
}
const voiceOfFace = (face: Face): Voice => (face === 'auto' || face === 'chai' || face === 'rahul' ? 'male' : 'female');

/** What a call needs to know about who the learner meets. */
export type Scene = Pick<PracticeCall, 'person' | 'place' | 'goal' | 'others' | 'tone' | 'twists'> & {
  /** A module number, an assignment id, or "own". */
  id: string; name: string; face: Face; voice: Voice; isPractice: boolean; switchesToEnglish: string;
};
const englishGoodbye = "Okay, okay. Let's just speak in English.";
/** The calls in Talk have one errand and end when it's done. All the others are open chats. */
export const isGuidedCall = (scene: Scene) => !scene.isPractice && scene.id !== 'own';
/** "Skip to a conversation" opens the scene of the first module, for people who haven't done a lesson. */
const tasterCall = 1;

export type OwnScene = Pick<PracticeCall, 'person' | 'place' | 'goal' | 'others' | 'tone' | 'voice' | 'twists'>;
export const sceneFromOwn = (own: OwnScene): Scene => ({
  ...own, id: 'own', name: 'Your own situation', face: faceOf(own), isPractice: false, switchesToEnglish: englishGoodbye,
});

export type Course = ReturnType<typeof makeCourse>;
export function makeCourse({ language, stages, modules, scenes: assignments }: CourseFile) {
  const allLines = modules.flatMap((module) => module.lines);
  const linesById = new Map(allLines.map((line) => [line.id, line]));
  const modulesById = new Map(modules.map((module) => [module.id, module]));
  const everyText = modules.flatMap((one) => [...one.lines, ...one.conversation, ...one.conversation2, ...one.lookUp]);
  const spelling = makeSpelling(language, everyText);

  function lineById(id: string): CourseLine {
    const line = linesById.get(id);
    if (!line) throw new Error(`The course has no line ${id}`);
    return line;
  }

  const goingOnWords = new Set(language.goingOnWords);
  function isGoingOn(text: string) {
    const said = text.toLowerCase().split(/[\s.,!?।]+/).filter(Boolean);
    return said.length > 0 && said.length <= 4 && said.every((word) => goingOnWords.has(word));
  }

  function nextLesson(doneLessons: readonly string[], fromModule = 1) {
    for (const courseModule of modules) {
      if (courseModule.id < fromModule) continue;
      for (let part = 0; part < lessonsPerModule; part++) {
        if (!doneLessons.includes(lessonKey(courseModule.id, part))) return { module: courseModule, part };
      }
    }
    return null;
  }

  /** Each stage ends with a call. The lines of one module are too few for a real chat. */
  const stageCalls = new Map(stages.flatMap((stage) => {
    const last = stage.modules.at(-1);
    return last === undefined ? [] : [[last, stage] as const];
  }));

  /** The scene behind /call/6 or /call/auto. Modules in the middle of a stage have no call. */
  function sceneById(id: string): Scene | null {
    const courseModule = modulesById.get(Number(id));
    if (courseModule) {
      const stage = stageCalls.get(courseModule.id);
      if (!stage && courseModule.id !== tasterCall) return null;
      const { practiceCall } = courseModule;
      return { ...practiceCall, id, name: stage ? `${stage.name}. The call` : 'Your first conversation', face: faceOf(practiceCall), isPractice: true, switchesToEnglish: englishGoodbye };
    }
    const assignment = assignments.find((one) => one.id === id);
    if (!assignment) return null;
    const { name, person, place, goal, others, tone, twists, face } = assignment;
    return { id, name, person, place, goal, others, tone, twists, face, voice: voiceOfFace(face), isPractice: false, switchesToEnglish: assignment.sampleTalk?.switchesToEnglish ?? englishGoodbye };
  }

  /** The modules a scene leans on for wording. */
  function modulesFor(sceneId: string) {
    const stage = stageCalls.get(Number(sceneId));
    if (stage) return modules.filter((one) => stage.modules.includes(one.id));
    const isModule = modulesById.has(Number(sceneId));
    const last = isModule ? Number(sceneId) : (assignments.find((one) => one.id === sceneId)?.opensAfterModule ?? 28);
    return modules.filter((one) => one.id <= last && one.id > last - (isModule ? 1 : 2));
  }

  return {
    language, stages, modules, assignments, allLines, stageCalls, ...spelling,
    /** What to say when you're lost. It's the first line of module 2. */
    askForHelp: lineById('2.1'),
    lineById, isGoingOn, nextLesson, sceneById, modulesFor,
    moduleById: (id: number) => modulesById.get(id),
    modulesUpTo: (id: number) => modules.filter((one) => one.id <= id),
  };
}
