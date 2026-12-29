# DesiLingo: rules for every coding agent

Two people build this, each with their own coding agent. **This file is the one set of rules for all of us.**
`CLAUDE.md` only points here. If a rule isn't in this repo, it doesn't exist: chats and laptops are not shared.

DesiLingo is a web app that teaches spoken, everyday Malayalam through short lessons and voice calls with an AI local.
It is a hackathon entry, due before midnight IST at the end of **29 December 2026**.

| File | Answers | Read it |
| --- | --- | --- |
| `docs/TASKS.md` | what is next, who does it, how we check it | every session |
| `docs/log/` | what each person did last | every session |
| `docs/PRD.md` | what we build, and its rules | before building a screen |
| `docs/RULES.md` | how we write code, call APIs and test | before writing code |
| `docs/API.md` | how Gemini and Sarvam work, and what we measured | before an API call |
| `docs/DECISIONS.md` | what is decided, by whom, and what is still open | before suggesting a change of direction |
| `docs/CURRICULUM.md` | the course, readable. Made from `course/malayalam.json` | when talking about wording |

## 1. Start of a session

1. `git pull`, then read the board in `docs/TASKS.md` and the newest entry in both files in `docs/log/`.
2. Take one `todo` task. Put your person's name on it, set it to `doing`, and get that small change onto the main
   branch before you build, so the other person sees it.
3. Work on a branch named after it, such as `task-03-lessons`.
4. Say in two or three lines what you will build, which files you will touch, and how it could fail.
   **Wait for your person's yes.**

## 2. While working

- **Ask, don't guess.** When something is unclear, ask one short question with your recommendation.
- **A question is not an instruction.** For "should we…?" or "what about…?", explain the options and wait.
- **Stay inside the task.** If you must touch a file you didn't name, say so first. Other problems you notice go in
  your log, not in this change.
- **Do only what this week needs.** No accounts, payments or scaling work.
- **Never rewrite the other person's work** without both people agreeing. If both changed the same thing, show both
  versions and ask.
- **A new package needs a yes:** what it does, its size, and why we can't do without it.
- **If the docs and the live API disagree,** the live API wins. Say so, and fix `docs/API.md`.
- **Never open, print or commit** `.env` files or keys. This repo is public.
- **Commit, push, merge, deploy and delete need your person's yes.** Never force-push.

## 3. Done means all of these

- [ ] The task's own check in `docs/TASKS.md` passes.
- [ ] `npm run check` passes **on the code as it is now**. Run it again after your last edit, and paste its last lines.
      Until task 1 is finished, run `node scripts/check.mjs` instead.
- [ ] You used the app yourself, at phone size and laptop size.
- [ ] You tried to break it: double tap, no mic, no internet, a slow API.
- [ ] You read your whole change once more and answered the five questions in `docs/RULES.md` section 7.
- [ ] **A person tried it and said yes.** Until then the status is `try`, not `done`.

Say honestly which it is: "I ran it", "I read it" or "I think". Never call a task done because the code looks right.

## 4. End of a session

Add an entry at the top of **your own person's** file in `docs/log/`. Never edit the other person's.
Keep the last five entries. Then commit it, and push it once your person says yes.

```
### 26 Dec, 6 pm · task 3
Done:      what works now
Checked:   the commands you ran, and their real results
Failed:    what you tried that didn't work, so nobody repeats it
Careful:   risks, half-finished parts, things the other person must know
Next:      one step
```

## 5. Never break these

- **Web app, full window.** No phone frame.
- **A call is a voice call:** a face, listening and talking. No chat window and no text box in a call.
- **The course lives only in `course/malayalam.json`.** The app never makes up lessons.
- **The AI's instructions live only in `prompts/ooru-prompt.md`.** No prompts inside code.
- **Lessons are tap and choose.** Nobody types an answer.
- **There is never one perfect sentence.** More than one option can be right, and speaking in a lesson is never marked
  wrong. In calls the AI judges meaning. Code never marks speech by comparing it with a stored line.
- **Every Malayalam line shows in Manglish (`ro`) and Malayalam script (`ml`),** everywhere, always.
- **Don't rewrite any Malayalam.** Native speakers correct it, in the JSON file, in task 11.
- **Young and casual, never textbook, never an uncle from the 90s.** Leaving out "I" and "you" is correct.
- **Keys stay on the server.** Never in browser code, logs or git.
- **Code moves the patience score.** The AI only names the verdict.
- **Never show a pronunciation score.** We can't measure one.

## 6. Keep these rules working

- **A rule that nobody checks gets broken.** When you add one, add its check to `scripts/check.mjs`, or a line in
  section 3.
- **Each fact lives in one file.** When it changes, change it there the same day, and don't leave the old version.
- **Changing this file, `docs/RULES.md` or `docs/DECISIONS.md` needs both people's yes.**
- **Never weaken a check to make it pass.**
- This file stays under 120 lines, and `docs/RULES.md` under 150. Don't add more documents.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
