// Checks the rules a script can check. Needs no key and no internet: node scripts/check.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { curriculumText } from './curriculum.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const problems = [];
const fail = (rule, detail) => problems.push(`${rule}: ${detail}`);
const read = (path) => readFileSync(path, 'utf8');

// Tracked files, plus new ones git doesn't ignore: what a push could publish.
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' })
  .split('\0').filter((path) => path && existsSync(path) && statSync(path).isFile());
const isText = (path) => /\.(m?[jt]sx?|json|md|css|html|ya?ml|txt|example|py|sh)$|(^|\/)\.[^/]+$/.test(path);
const isOurCode = (path) => /\.(m?[jt]sx?)$/.test(path) && !/^(legacy|reference)\//.test(path) && path !== 'scripts/check.mjs';

function checkSecrets() {
  const keyShapes = [
    [/AIza[0-9A-Za-z_-]{30,}/, 'a Google key'],
    [/\bsk_[0-9A-Za-z_]{16,}/, 'a Sarvam-style key'],
    [/(?:GEMINI|SARVAM)_API_KEY[ \t]*[=:][ \t]*['"]?[0-9A-Za-z_-]{12,}/, 'an API key value'],
    [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  ];
  for (const path of files) {
    if (/(^|\/)\.env(\.|$)/.test(path) && !path.endsWith('.env.example')) fail('Keys', `${path} must not be in git`);
    if (!isText(path)) continue;
    const text = read(path);
    for (const [shape, name] of keyShapes) if (shape.test(text)) fail('Keys', `${path} seems to hold ${name}. Replace the key, don't just delete the line`);
  }
}

function checkCodeHomes() {
  const homes = [['api.sarvam.ai', 'lib/server/sarvam.ts'], ['generativelanguage.googleapis.com', 'lib/server/gemini.ts']];
  for (const path of files.filter(isOurCode)) {
    const text = read(path);
    const isTest = /\.test\.|(^|\/)tests?\//.test(path);
    for (const [host, home] of homes) if (text.includes(host) && path !== home && !isTest) fail('One home', `${path} calls ${host}. Only ${home} may`);
    if (/NEXT_PUBLIC_\w*(KEY|SECRET|TOKEN)/.test(text)) fail('Keys', `${path} would send a key to the browser`);
    if (text.includes('dangerouslySetInnerHTML')) fail('Safety', `${path} puts text into the page as HTML`);
    if (/catch\s*(\([^)]*\))?\s*\{\s*\}/.test(text)) fail('Hidden failure', `${path} has an empty catch`);
    if (/\b(it|test|describe)\.(skip|only)\(/.test(text)) fail('Tests', `${path} skips tests`);
  }
}

function checkCourse() {
  const course = JSON.parse(read('course/malayalam.json'));
  const lines = new Map();
  const needBoth = (line, where) => { if (!line?.ml || !line?.ro) fail('Course', `${where} needs both ml and ro`); };
  for (const line of course.modules.flatMap((module) => module.lines)) {
    if (lines.has(line.id)) fail('Course', `line id ${line.id} is used twice`);
    lines.set(line.id, line);
    needBoth(line, `line ${line.id}`);
    if (!line.en) fail('Course', `line ${line.id} has no meaning`);
  }
  const find = (id, where) => lines.get(id) ?? fail('Course', `${where} points to missing line ${id}`);
  const moduleIds = course.modules.map((module) => module.id);
  if (JSON.stringify(course.stages.flatMap((stage) => stage.modules)) !== JSON.stringify(moduleIds)) fail('Course', 'stages and modules don\'t match');
  for (const module of course.modules) {
    const where = `module ${module.id}`;
    if (module.lines.length !== 16) fail('Course', `${where} should have 16 lines`);
    for (const half of [1, 2]) if (module.situations.filter((situation) => situation.half === half).length !== 3) fail('Course', `${where} should have 3 situations in half ${half}`);
    for (const situation of module.situations) {
      const options = situation.options ?? [...situation.right, ...situation.wrong].map((id) => find(id, where)).filter(Boolean);
      options.forEach((option) => needBoth(option, `${where}, "${situation.q}"`));
      if (new Set(options.map((option) => option.ml)).size !== options.length) fail('Course', `${where}, "${situation.q}" shows the same option twice`);
      const hasRight = situation.options ? Boolean(situation.options[situation.answer]) : situation.right.length > 0;
      if (!hasRight) fail('Course', `${where}, "${situation.q}" has no right answer`);
    }
    for (const turn of [...module.conversation, ...module.conversation2]) {
      needBoth(turn, `${where} conversation`);
      for (const id of turn.wrong ?? []) if (find(id, where)?.ml === turn.ml) fail('Course', `${where}: a wrong reply is the same as the right one`);
    }
  }
  for (const scene of course.scenes) if (!moduleIds.includes(scene.opensAfterModule)) fail('Course', `scene ${scene.id} opens after a missing module`);
  if (!existsSync('docs/CURRICULUM.md') || read('docs/CURRICULUM.md').replaceAll('\r\n', '\n') !== curriculumText(course)) fail('Course', 'docs/CURRICULUM.md is out of date. Run: node scripts/curriculum.mjs');
}

function checkPrompt() {
  const known = new Set(['choices_local', 'choices_learner', 'pending', 'driver_examples', 'targets', 'review', 'turns_needed', 'dialogue', 'next_pair', 'local', 'learner', 'suggestion_rule', 'completion_rule', 'time', 'about_to_say', 'new_words', 'person', 'place', 'goal', 'others', 'twist', 'practice', 'tone', 'style_lines', 'stiff_lines', 'known_words',
    'missed_words', 'already_said', 'last_openings', 'turns_left', 'stage', 'level']);
  const [sent] = read('prompts/ooru-prompt.md').replaceAll('\r\n', '\n').split('=== NOTES ===');
  for (const part of ['VOICE', 'CALL', 'LESSON', 'LOST', 'RECOVER', 'TEA', 'ORDER', 'AUTO', 'JUDGE', 'ANSWER', 'SCENE', 'CHECK', 'REPORT', 'EXPLAIN', 'FILLINGS']) if (!sent.includes(`=== ${part} ===`)) fail('Prompt', `the ${part} part is missing`);
  const used = new Set([...sent.matchAll(/\{(\w+)\}/g)].map((match) => match[1]));
  for (const blank of used) if (!known.has(blank)) fail('Prompt', `{${blank}} is a blank nothing fills`);
  for (const blank of known) if (!used.has(blank)) fail('Prompt', `{${blank}} is filled but no longer used`);
}

function checkBoard() {
  const rows = [...read('docs/TASKS.md').matchAll(/^\| (\d+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)];
  if (rows.length === 0) fail('Board', 'the table in docs/TASKS.md is missing');
  const busy = new Map();
  for (const [, id, , rawOwner, rawStatus] of rows) {
    const [owner, status] = [rawOwner.trim(), rawStatus.trim()];
    if (!['todo', 'doing', 'try', 'done'].includes(status)) fail('Board', `task ${id} has the unknown status "${status}"`);
    if (status !== 'todo' && owner === '-') fail('Board', `task ${id} is ${status} but nobody owns it`);
    if (status === 'doing') busy.set(owner, [...(busy.get(owner) ?? []), id]);
  }
  for (const [owner, ids] of busy) if (ids.length > 1) fail('Board', `${owner} has ${ids.length} tasks on doing: ${ids.join(', ')}`);
}

function checkDocs() {
  const limits = { 'AGENTS.md': 120, 'docs/RULES.md': 150 };
  for (const [path, limit] of Object.entries(limits)) {
    const count = read(path).trimEnd().split('\n').length;
    if (count > limit) fail('Docs', `${path} has ${count} lines, the limit is ${limit}`);
  }
  if (read('CLAUDE.md').trim() !== '@AGENTS.md') fail('Docs', 'CLAUDE.md may hold only "@AGENTS.md", so both agents read the same rules');
}

for (const check of [checkSecrets, checkCodeHomes, checkCourse, checkPrompt, checkBoard, checkDocs]) check();
if (problems.length > 0) {
  console.error(`${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`All repo rules hold (${files.length} files checked).`);
