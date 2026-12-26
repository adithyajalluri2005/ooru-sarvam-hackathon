// Records every fixed line once, at normal and slow speed, into public/sound.
// Run: npm run record. Only new or changed lines are recorded, so running it again costs nothing.
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { speak } from '../lib/server/sarvam.ts';
import { fixedSounds, soundFileName, type Speed } from '../lib/soundFiles.ts';

const folder = 'public/sound';
const pauseMs = 480; // Sarvam allows 150 a minute. This stays near 120.
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

mkdirSync(folder, { recursive: true });
const jobs = fixedSounds().flatMap((sound) => (['normal', 'slow'] as Speed[]).map((speed) => ({ ...sound, speed, file: soundFileName(sound, speed) })));
const needed = new Set(jobs.map((job) => job.file));
const old = readdirSync(folder).filter((file) => file.endsWith('.mp3') && !needed.has(file));
old.forEach((file) => rmSync(`${folder}/${file}`));
const missing = jobs.filter((job) => !existsSync(`${folder}/${job.file}`));
console.log(`${jobs.length} sounds needed, ${missing.length} to record, ${old.length} old ones removed.`);

const failed: string[] = [];
async function record(job: (typeof jobs)[number]) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      writeFileSync(`${folder}/${job.file}`, await speak({ text: job.ml, voice: job.voice, isSlow: job.speed === 'slow' }));
      return;
    } catch (error) {
      if (attempt === 3) failed.push(`${job.ml} (${job.voice}, ${job.speed}): ${error instanceof Error ? error.message : 'unknown'}`);
      else await wait(4000 * attempt);
    }
  }
}
const running: Promise<void>[] = [];
for (const job of missing) {
  running.push(record(job));
  if (running.length % 100 === 0) console.log(`${running.length} of ${missing.length} started`);
  await wait(pauseMs);
}
await Promise.all(running);
if (failed.length) {
  console.error(`${failed.length} failed. Run it again:\n${failed.join('\n')}`);
  process.exitCode = 1;
} else console.log('All sounds are recorded.');
