// Records every fixed line once into public/sound, one folder per language.
// Run: npm run record. Only new or changed lines are recorded, so running it again costs nothing.
// For one language only: npm run record te
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { languages } from '../lib/languages.ts';
import { courseIn } from '../lib/server/courses.ts';
import { speak } from '../lib/server/sarvam.ts';
import { fixedSounds, soundPath } from '../lib/soundFiles.ts';

const pauseMs = 480; // Sarvam allows 150 a minute. This stays near 120.
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const wanted = process.argv.slice(2);
const jobs = languages.filter(({ code }) => !wanted.length || wanted.includes(code)).flatMap(({ code }) => {
  const course = courseIn(code);
  const folder = `public/sound/${code}`;
  mkdirSync(folder, { recursive: true });
  const all = fixedSounds(course).map((sound) => ({ ...sound, course, path: `public${soundPath(code, sound)}` }));
  const needed = new Set(all.map((job) => job.path));
  const old = readdirSync(folder).filter((file) => file.endsWith('.mp3') && !needed.has(`${folder}/${file}`));
  old.forEach((file) => rmSync(`${folder}/${file}`));
  const missing = all.filter((job) => !existsSync(job.path));
  console.log(`${code}: ${all.length} sounds needed, ${missing.length} to record, ${old.length} old ones removed.`);
  return missing;
});

const failed: string[] = [];
async function record({ course, ml, voice, path }: (typeof jobs)[number]) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      writeFileSync(path, await speak(course.language, { text: ml, voice }));
      return;
    } catch (error) {
      if (attempt === 3) failed.push(`${course.language.code} ${ml} (${voice}): ${error instanceof Error ? error.message : 'unknown'}`);
      else await wait(4000 * attempt);
    }
  }
}
const running: Promise<void>[] = [];
for (const job of jobs) {
  running.push(record(job));
  if (running.length % 100 === 0) console.log(`${running.length} of ${jobs.length} started`);
  await wait(pauseMs);
}
await Promise.all(running);
if (failed.length) {
  console.error(`${failed.length} failed. Run it again:\n${failed.join('\n')}`);
  process.exitCode = 1;
} else console.log('All sounds are recorded.');
