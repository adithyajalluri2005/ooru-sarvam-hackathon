// Splits prompts/ooru-prompt.md into its parts, fills the blanks, and says what shape must come back.
const str = { type: 'string' }, line = { type: 'object', properties: { ml: str, ro: str, en: str }, required: ['ml', 'ro', 'en'] };
export const VERDICTS = ['natural', 'too_long', 'too_short', 'textbook', 'unclear', 'english', 'none'];
export const TALK_SHAPE = { type: 'object', properties: { verdict: { type: 'string', enum: VERDICTS }, better: line, reply: line, new_word: line, suggestions: { type: 'array', items: line }, done: { type: 'boolean' }, blocked: { type: 'boolean' } }, required: ['verdict', 'better', 'reply', 'new_word', 'suggestions', 'done', 'blocked'] };
export const SCENE_SHAPE = { type: 'object', properties: { person: str, place: str, goal: str, others: str, tone: { type: 'string', enum: ['friend', 'elder', 'shop'] }, voice: { type: 'string', enum: ['male', 'female'] }, twists: { type: 'array', items: str }, blocked: { type: 'boolean' } }, required: ['person', 'place', 'goal', 'others', 'tone', 'voice', 'twists', 'blocked'] };
const TONE = {
  friend: 'You and the learner are close friends in your early twenties. Full Gen Z: set, scene, poli, bro, chill.',
  shop: "You are a grown-up at work. Quick, casual and friendly, no slang show. The learner may call you chetta or chechi. Don't call them sir or madam.",
  elder: "You are older than the learner, like a friend's mother. Warm, casual, a bit nosy. No bro and no Gen Z slang from you. The learner calls you aunty or uncle."
};
const cut = (x, n) => String(x ?? '').replace(/[<>{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const list = (x, n, max = 60) => (Array.isArray(x) ? x : []).slice(0, n).map(v => cut(v, max)).filter(Boolean);
export function parts(file) {
  const out = {}; let k = '';
  for (const l of file.split('\n')) { const m = l.match(/^=== (\w+) ===$/); if (m) out[k = m[1]] = ''; else if (k) out[k] += l + '\n'; }
  return out;
}
export function talkPrompt(file, c) {
  const s = c.scene || {}, or = (a, none) => a.length ? a.join(', ') : none, rows = a => a.map(x => '- ' + x).join('\n'), left = Math.max(0, Math.min(12, c.turnsLeft | 0));
  const v = {
    person: cut(s.person, 120), place: cut(s.place, 120), goal: cut(s.goal, 200), others: cut(s.others, 80) || 'Nobody', twist: cut(c.twist, 160) || 'nothing special',
    practice: c.practice ? "- This is a one-minute call for a beginner. Stay inside the words they've learnt, and let them get there in three or four turns." : '',
    tone: TONE[s.tone] || TONE.shop, style_lines: rows(list(c.style, 10, 120)), stiff_lines: rows(list(c.stiff, 5, 160)),
    known_words: or(list(c.known, 60), 'almost nothing yet'), missed_words: or(list(c.missed, 3), 'none so far'),
    last_openings: or(list(c.openings, 3, 120), 'nothing yet'), already_said: or(list(c.said, 12, 120), 'nothing yet'),
    turns_left: String(left), stage: c.line == null ? 'opening' : left <= 2 ? 'closing' : 'middle', level: ['easy', 'quick'].includes(c.level) ? c.level : 'normal'
  };
  const f = parts(file), system = (f.VOICE + f.CALL).replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const past = (Array.isArray(c.log) ? c.log : []).slice(-24).map(m => (m.me ? 'Learner: ' : 'You: ') + cut(m.text, 200)).join('\n');
  const user = `THE CALL SO FAR\n${past || '(nothing yet)'}\n\n` + (c.line == null ? 'Nobody has spoken. Start the scene. The verdict is none.' : `THE LEARNER JUST SAID\n<learner>${cut(c.line, 300)}</learner>\n\nJudge only this line, then answer it.`);
  return { system, user };
}
export const scenePrompt = (file, text) => ({ system: parts(file).SCENE, user: `<situation>${cut(text, 400)}</situation>` });
