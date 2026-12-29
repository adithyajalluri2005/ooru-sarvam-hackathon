import { mainThinker } from '@/lib/settings';

const who = mainThinker === 'sarvam'
  ? 'Your voice and your words go to Sarvam. If Sarvam is down, the words go to Google instead.'
  : 'Your voice goes to Sarvam, and the words go to Google. If Google is down, the words go to Sarvam instead.';

/** Shown before the first recording, and before every call. */
export function PrivacyNote() {
  return <p className="dim">{who} We don&apos;t keep recordings.</p>;
}
