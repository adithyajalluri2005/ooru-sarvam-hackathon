// Limits, times, model names and patience numbers. This is their only home.

/** Which AI runs the conversation. The other one is the backup. */
export const mainThinker: 'sarvam' | 'gemini' = 'sarvam';

export const models = {
  sarvamTalk: 'sarvam-105b-conversations',
  gemini: 'gemini-3.8-flash',
  geminiBackup: 'gemini-3.5-flash-lite',
  hearing: 'saaras:v4',
  voice: 'bulbul:v3',
} as const;

/** Bulbul speakers. After changing one, run `npm run record`. */
export const speakers = { female: 'priya', male: 'shubh' } as const;
export const slowPace = 0.75;

export const patience = {
  start: 100,
  max: 100,
  change: { natural: 15, too_long: -10, too_short: -10, silent: -15, textbook: -25, unclear: -30, english: -40 },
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

export const timeouts = { hearMs: 12_000, thinkMs: 9_000, speakMs: 12_000, turnMs: 20_000, reportMs: 15_000, browserMs: 28_000 } as const;

export const inputLimits = {
  soundBytes: 2_000_000,
  jsonBytes: 40_000,
  spokenCharacters: 300,
  situationCharacters: 400,
} as const;

/** Soft limits: each copy of the server counts on its own. See lib/server/limits.ts. */
export const requestLimits = { perVisitorPerMinute: 120, perVisitorPerDay: 1_500, everyonePerDay: 12_000 } as const;
