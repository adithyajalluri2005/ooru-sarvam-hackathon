// How many requests one visitor, and everyone together, may send.
// SOFT LIMIT: on Vercel each running copy of the server counts on its own, and forgets when it restarts.
// The real ceiling is the spending limit set with Sarvam and Google.
import { requestLimits } from '../settings.ts';

const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;
type Count = { used: number; endsAt: number };
const counts = new Map<string, Count>();

function isWithin(name: string, most: number, windowMs: number, now: number) {
  const saved = counts.get(name);
  const count = saved && saved.endsAt > now ? saved : { used: 0, endsAt: now + windowMs };
  count.used++;
  counts.set(name, count);
  return count.used <= most;
}

export function isAllowed(visitor: string, now = Date.now()): boolean {
  if (counts.size > 5_000) for (const [name, count] of counts) if (count.endsAt <= now) counts.delete(name);
  // The visitor is checked first, so one person over their limit can't use up everyone's day.
  return isWithin(`minute ${visitor}`, requestLimits.perVisitorPerMinute, minuteMs, now)
    && isWithin(`day ${visitor}`, requestLimits.perVisitorPerDay, dayMs, now)
    && isWithin('everyone', requestLimits.everyonePerDay, dayMs, now);
}
