import courseFile from '../course/malayalam.json' with { type: 'json' };

/** One line of Malayalam: script, Manglish and meaning. */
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
export type Face = 'auto' | 'chai' | 'market' | 'anu';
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
type Course = { stages: Stage[]; modules: CourseModule[]; scenes: Assignment[] };

// scripts/check.mjs checks what is inside the file, so the shape can be trusted here.
const course = courseFile as Course;

export const { stages, modules, scenes: assignments } = course;
/** Each half of a module has two lessons with new lines, and one that uses them. */
export const lessonsPerModule = 6;
export const lessonsPerHalf = 3;
export const linesPerHalf = 8;
export const allLines = modules.flatMap((module) => module.lines);

const linesById = new Map(allLines.map((line) => [line.id, line]));
const modulesById = new Map(modules.map((module) => [module.id, module]));

export function lineById(id: string): CourseLine {
  const line = linesById.get(id);
  if (!line) throw new Error(`The course has no line ${id}`);
  return line;
}

/** What to say when you're lost. It's the first line of module 2. */
export const askForHelp = lineById('2.1');
/** Asked at the end of every explanation: "Shall we go?" */
export const shallWeGo: Line = { ml: 'പോവാം?', ro: 'povaam?', en: 'Shall we go?' };
/** "Okay", "yes" or "got it" after an explanation, the way speech recognition writes them. This never judges anyone's Malayalam. */
const goingOnWords = new Set('ശരി ആ ആഹ് ആം അതെ ഓക്കെ ഓകെ ഓക്കേ ഓക്കെയ് യെസ് യാ യെ ഷെരി ഷെറി ഷേരി ചെറി മനസ്സിലായി പോകാം പോവാം നമുക്ക് ഇനി ok okay yes yeah yep sure sheri shari sherry cherry aa ah'.split(' '));
export function isGoingOn(text: string) {
  const said = text.toLowerCase().split(/[\s.,!?]+/).filter(Boolean);
  return said.length > 0 && said.length <= 4 && said.every((word) => goingOnWords.has(word));
}

export const moduleById = (id: number) => modulesById.get(id);
export const moduleOfLine = (id: string) => Number(id.split('.')[0]);
export const isInFirstHalf = (id: string) => Number(id.split('.')[1]) <= linesPerHalf;

export const lessonKey = (moduleId: number, part: number) => `${moduleId}-${part}`;

export function isModuleDone(doneLessons: readonly string[], moduleId: number) {
  return Array.from({ length: lessonsPerModule }, (_, part) => part).every((part) => doneLessons.includes(lessonKey(moduleId, part)));
}

export function nextLesson(doneLessons: readonly string[], fromModule = 1) {
  for (const courseModule of modules) {
    if (courseModule.id < fromModule) continue;
    for (let part = 0; part < lessonsPerModule; part++) {
      if (!doneLessons.includes(lessonKey(courseModule.id, part))) return { module: courseModule, part };
    }
  }
  return null;
}

/** A conversation needs only the first half of its module: its phrases come from there. */
export const isAssignmentOpen = (assignment: Assignment, doneLessons: readonly string[], isEverythingOpen: boolean) =>
  isEverythingOpen || Array.from({ length: lessonsPerHalf }, (_, part) => part).every((part) => doneLessons.includes(lessonKey(assignment.opensAfterModule, part)));

export const firstName = (person: string) => person.split(',')[0] ?? person;

export function faceOf(practice: PracticeCall): Face {
  if (practice.voice === 'male') return /auto|driver|conductor/.test(practice.person) ? 'auto' : 'chai';
  return practice.tone === 'friend' ? 'anu' : 'market';
}

export const voiceOfFace = (face: Face): Voice => (face === 'auto' || face === 'chai' ? 'male' : 'female');

/** What a call needs to know about who the learner meets. */
export type Scene = Pick<PracticeCall, 'person' | 'place' | 'goal' | 'others' | 'tone' | 'twists'> & {
  /** A module number, an assignment id, or "own". */
  id: string; name: string; face: Face; voice: Voice; isPractice: boolean; switchesToEnglish: string;
};
const englishGoodbye = "Okay, okay. Let's just speak in English.";

/** Each stage ends with a call. Eight lines from one module are too few for a real chat. */
export const stageCalls = new Map(stages.flatMap((stage) => {
  const last = stage.modules.at(-1);
  return last === undefined ? [] : [[last, stage] as const];
}));
/** "Skip to a conversation" opens the scene of the first module, for people who haven't done a lesson. */
export const tasterCall = 1;

/** The scene behind /call/6 or /call/auto. Modules in the middle of a stage have no call. */
export function sceneById(id: string): Scene | null {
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

/** The calls in Talk have one errand and end when it's done. All the others are open chats. */
export const isGuidedCall = (scene: Scene) => !scene.isPractice && scene.id !== 'own';

export type OwnScene = Pick<PracticeCall, 'person' | 'place' | 'goal' | 'others' | 'tone' | 'voice' | 'twists'>;
export const sceneFromOwn = (own: OwnScene): Scene => ({
  ...own, id: 'own', name: 'Your own situation', face: faceOf(own), isPractice: false, switchesToEnglish: englishGoodbye,
});

export const modulesUpTo = (id: number) => modules.filter((one) => one.id <= id);

/** The modules a scene leans on for wording. */
export const modulesFor = (sceneId: string) => {
  const stage = stageCalls.get(Number(sceneId));
  if (stage) return modules.filter((one) => stage.modules.includes(one.id));
  const isModule = modulesById.has(Number(sceneId));
  const last = isModule ? Number(sceneId) : (assignments.find((one) => one.id === sceneId)?.opensAfterModule ?? 28);
  return modules.filter((one) => one.id <= last && one.id > last - (isModule ? 1 : 2));
};
