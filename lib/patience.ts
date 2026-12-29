import { patience } from './settings.ts';

/** What the AI may answer. */
export const verdicts = ['natural', 'too_long', 'too_short', 'textbook', 'unclear', 'english', 'none'] as const;
/** "off_topic" is for the calls with one errand: the line was fine, but not for this moment. */
export type Verdict = (typeof verdicts)[number] | 'off_topic';
export type Moment = Exclude<Verdict, 'none'> | 'silent';

export const verdictNames: Record<Moment, string> = {
  natural: 'Natural.', too_long: 'Longer than needed.', too_short: 'Too short here.', textbook: 'Sounds like a textbook.',
  unclear: 'Not clear.', english: 'That was English.', off_topic: 'Good line, wrong moment.', silent: 'You froze.',
};

export const patienceAfter = (score: number, moment: Moment) => Math.max(0, Math.min(patience.max, score + patience.change[moment]));
