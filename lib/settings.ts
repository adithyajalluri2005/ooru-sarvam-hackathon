// Limits, times, model names and patience numbers. This is their only home.
import type { LanguageCode } from './languages.ts';

/** Which AI runs the conversation. The other one is the backup. */
export const mainThinker: 'sarvam' | 'gemini' = 'sarvam';

export const models = {
  sarvamTalk: 'sarvam-105b-conversations',
  gemini: 'gemini-3.8-flash',
  geminiBackup: 'gemini-3.5-flash-lite',
  /** Answers one small question about the learner's line. See lib/server/bookish.ts. */
  sounds: 'sarvam-prism',
  hearing: 'saaras:v4',
  voice: 'bulbul:v4-flash',
} as const;

/** Bulbul speakers, each made for its language. Malayalam was picked by ear, the others from Sarvam's list. After changing one, run `npm run record`. */
export const speakers: Record<LanguageCode, { female: string; male: string }> = {
  ml: { female: 'anagha_ml_companion', male: 'sreejith_ml_customer' },
  te: { female: 'sravani_te_companion', male: 'charan_te_companion' },
  ta: { female: 'nila_ta_customer', male: 'arun_ta_customer' },
  kn: { female: 'sahana_kn_customer', male: 'darshan_kn_customer' },
  hi: { female: 'roopa_hi_companion', male: 'kabir_hi_conversational' },
};
/** "Slow" plays the same recording at this speed, in lessons and in calls. */
export const slowReplay = 0.7;

export const patience = {
  start: 100,
  max: 100,
  change: { natural: 15, off_topic: 0, too_long: -10, too_short: -10, silent: -15, textbook: -25, unclear: -30, english: -40 },
} as const;

export const call = {
  /** Custom situations stay open this long. Fixed calls can finish earlier. */
  leastMs: 180_000,
  /** Turns left to reach the goal once that time is up. */
  goodbyeTurns: 2,
  /** With help on, the mic switches itself off after this many silences in a row. */
  silencesBeforeMute: 3,
  linesOfMemory: 24,
  /** The report looks at the last lines of a long call. */
  linesInReport: 60,
} as const;

/** Calls in Talk that are open from the start, so a new visitor can try one. The others open through lessons. */
export const openToEveryone: readonly string[] = ['auto'];

/** What the server allows in a reply. */
export const talkRules = {
  /** More untaught words than this in one line, and the AI is asked for an easier one. */
  mostNewWords: 1,
  /** The longest stage has 144 lines. The learner's own lines are sent first. */
  mostKnownLines: 80,
} as const;

/** How sure Prism must be that a line sounds written. docs/API.md has the numbers behind it.
 *  Below `notABook` it overrules the other AI. */
export const hearingBook = { leastSure: 0.7, notABook: 0.4 } as const;

/** In the learner's own situation: how many turns the person holds back, and when their news comes in. */
export const ownCall = { turnsHoldingBack: 3, twistOnTurn: 2 } as const;

export const mic = {
  checkEveryMs: 50,
  quietestSpeech: 0.002,
  noiseRatio: 2.5,
  peakRatio: 0.12,
  backgroundSamples: 60,
  calibrationSamples: 8,
  speechWindow: 5,
  speechSamples: 3,
  /** Quiet after speech that means "I've finished". */
  quietMs: 900,
  longestMs: 15_000,
  /** Nothing said for this long counts as silence. */
  silenceMs: 8_000,
} as const;

/** Halfway through its time, a slow answer gets company: the backup AI is asked too, and hearing or speaking is sent once more. */
export const timeouts = {
  hearMs: 10_000, thinkMs: 9_000, speakMs: 10_000, soundsMs: 2_000, turnMs: 13_000, reportMs: 15_000,
  /** How long the browser waits before it shows "Try again". A report may take longer than a turn. */
  browserMs: 15_000, browserReportMs: 28_000,
} as const;

export const inputLimits = {
  soundBytes: 2_000_000,
  jsonBytes: 40_000,
  spokenCharacters: 300,
  /** An explanation is longer than a line of talk. */
  explainedCharacters: 700,
  situationCharacters: 400,
} as const;

/** Soft limits: each copy of the server counts on its own. See lib/server/limits.ts. */
export const requestLimits = { perVisitorPerMinute: 120, perVisitorPerDay: 1_500, everyonePerDay: 12_000 } as const;
