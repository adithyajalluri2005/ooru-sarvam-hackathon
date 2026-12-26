import { patience } from './settings.ts';

export const verdicts = ['natural', 'too_long', 'too_short', 'textbook', 'unclear', 'english', 'none'] as const;
export type Verdict = (typeof verdicts)[number];
export type Moment = Exclude<Verdict, 'none'> | 'silent';

export const verdictNames: Record<Moment, string> = {
  natural: 'Natural.', too_long: 'Longer than needed.', too_short: 'Too short here.', textbook: 'Sounds like a textbook.',
  unclear: 'Not clear.', english: 'That was English.', silent: 'You froze.',
};

export const patienceAfter = (score: number, moment: Moment) => Math.max(0, Math.min(patience.max, score + patience.change[moment]));
