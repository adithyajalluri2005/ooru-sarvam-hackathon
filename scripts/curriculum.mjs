// Writes docs/CURRICULUM.md from course/malayalam.json, so people can read the course.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url);
const cell = (text) => String(text ?? '').replaceAll('|', '\\|');
const both = (line) => `${cell(line.ro)} · ${cell(line.ml)}`;

function lineRow(line) {
  const book = line.textbook && line.textbook.ml !== line.ml ? both(line.textbook) : 'same';
  return `| ${line.id} | ${line.kind === 'say' ? 'say' : 'hear'} | ${cell(line.en)} | ${both(line)} | ${line.kind === 'hear' ? '' : book} |`;
}

function situationText(situation, lines) {
  const works = situation.options
    ? [situation.options[situation.answer]]
    : situation.right.map((id) => lines.get(id));
  return `- ${situation.q} **${works.map(both).join('**, or **')}**`;
}

function moduleText(module, lines) {
  const talkText = (turns) => turns.map((turn) => `- ${turn.who === 'you' ? '**You**' : 'Them'}: ${both(turn)} (${turn.en})`);
  const extra = module.lookUp.length ? ['', `**Extra words:** ${module.lookUp.map((word) => `${both(word)} (${word.en})`).join('; ')}`] : [];
  return [
    `### ${module.id}. ${module.name}`, '', `You can: ${module.can}.`, '',
    '| Id | | Meaning | What people say | In a book |', '| --- | --- | --- | --- | --- |', ...module.lines.map(lineRow), ...extra, '',
    '**What would you say?**', '', ...module.situations.map((situation) => situationText(situation, lines)), '',
    '**The first conversation**', '', ...talkText(module.conversation), '',
    '**The second conversation**', '', ...talkText(module.conversation2), '',
    `**Habit:** ${module.pattern}`, '', `**Try today:** ${module.task}`, '',
    `**Practice call:** ${module.practiceCall.person}, at ${module.practiceCall.place}. ${module.practiceCall.goal}.`, '',
  ].join('\n');
}

export function curriculumText(course) {
  const lines = new Map(course.modules.flatMap((module) => module.lines).map((line) => [line.id, line]));
  const byId = new Map(course.modules.map((module) => [module.id, module]));
  const stages = course.stages.map((stage) => [
    `## ${stage.name}`, '', `${stage.can}.`, '', ...stage.modules.map((id) => moduleText(byId.get(id), lines)),
  ].join('\n'));
  const scenes = course.scenes.map((scene) => `| ${scene.name} | ${cell(scene.person)} | ${cell(scene.goal)} | module ${scene.opensAfterModule} |`);
  return [
    '# The course, readable', '',
    'Made from `course/malayalam.json` by `node scripts/curriculum.mjs`. **Don\'t edit this file.** Change the JSON, then run the script.', '',
    `**Wording status:** ${course.status}.`, '',
    `${course.modules.length} modules, ${lines.size} lines.`, '',
    ...stages, '## Assignments', '', '| Scene | Who you meet | Your goal | Opens after |', '| --- | --- | --- | --- |', ...scenes, '',
  ].join('\n');
}

const isRunDirectly = process.argv[1] === fileURLToPath(import.meta.url);
if (isRunDirectly) {
  const course = JSON.parse(readFileSync(new URL('course/malayalam.json', root), 'utf8'));
  writeFileSync(new URL('docs/CURRICULUM.md', root), curriculumText(course));
  console.log('Wrote docs/CURRICULUM.md');
}
