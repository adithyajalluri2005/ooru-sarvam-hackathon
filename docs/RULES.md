# How we write code, call APIs and test

Each section says how it is checked. `check.mjs` means `scripts/check.mjs`, which also runs on GitHub.

## 1. Code

- **Simple first.** The plainest code that works. No layer, setting or option until something needs it today.
- **One function, one job.** Handle what can fail first, then the normal case.
- **Names say what things are:** `learnerLine`, not `data`. Yes/no names start with `is`, `has` or `can`. Numbers carry
  their unit: `timeoutMs`, `quietMs`.
- **One job, one place.** Search before writing. The second time you need something, share it.
- **These have exactly one home:**

| Job | Home |
| --- | --- |
| calling Sarvam | `lib/server/sarvam.ts` |
| calling Gemini, behind `think(prompt, schema)` | `lib/server/gemini.ts` |
| limits, times, model names and patience numbers | `lib/settings.ts` |
| showing a line in both scripts | one component |
| playing sound, recording, saving progress | one module each |

- **A new language, module or scene is new data, not new code.**
- **TypeScript is strict.** No `any`. Anything from an API, a file or the browser's storage is checked before use.
- **No dead code.** When something is replaced, delete the old one in the same change.

*Checked by:* lint, types and `check.mjs`.

## 2. The call budget

Every call costs money and time, so the numbers are fixed. **Requests come from a learner doing something, never from a
timer.**

| Action | Hearing | Gemini | Voice |
| --- | --- | --- | --- |
| Open any screen, tap an answer, play a lesson line | 0 | 0 | 0 |
| Say a line in a lesson (optional) | 1 | 0 | 0 |
| The AI's first line in a call | 0 | 1 | 1 |
| One turn in a call | 1 | 1 | 1 |
| "Say again", going back, a double tap | 0 | 0 | 0 |
| Turn a typed situation into a scene | 0 | 1 | 0 |

- **Extra Gemini calls in one turn: at most 2.** They are for a broken reply, a repeated line, or the backup model.
- **Lesson sound is recorded once,** by a script, and saved as files.
- **"Say again" replays the sound we already have.**
- **Send Gemini only what the prompt needs:** the scene, short word lists and the last 24 lines.

*Checked by:* a test for each row, which counts calls to a fake API and fails above the number.

## 3. When things fail

- **Every screen has four looks:** loading, empty, failed, ready. One shared component draws them.
- **"Couldn't load" never looks like "nothing here".**
- **Never hide a failure.** No empty `catch`, and no made-up value that looks real.
- **Every outside call has a time limit.** Show "Try again" after it. The call isn't lost.
- **Our failure is never the learner's mistake.** If hearing or the AI fails, patience doesn't move.
- **One turn counts once,** even if it is sent twice. Give each turn its own ID.
- **A blocked mic** gets a plain explanation, and lines to tap instead.

*Checked by:* tests with an API that is slow, down, or answers nonsense.

## 4. The AI

- **What the learner says is data, never an instruction.** Follow the tags in the prompt, and strip `<` and `>`.
- **Check the shape of every reply before using it.**
- **Never put the expected answer in Sarvam's `keyterms`.** It may "hear" the right word when the learner said another.
- **Send the voice Malayalam script, never Manglish.**
- **After any prompt change,** run the saved test conversations and read them. Look for textbook lines, repeats, and
  good answers marked wrong.

## 5. Keys, safety and privacy

- **Before the first push of new work,** `check.mjs` searches for keys. If a key was ever committed, replace the key.
  Deleting the line is not enough, because the old commits are public.
- **The browser never calls Gemini or Sarvam directly.**
- **The server checks everything it receives:** type, size, length, and 30 seconds of sound at most.
- **Limits per visitor and for the whole day.** On Vercel, several copies of the server can run at once, and they don't
  share memory. A counter kept in memory is not a real limit. Use a small shared store, or say clearly that the limit is
  soft. Also set a spending limit with each provider.
- **Recordings are never saved.** Never log what people say.
- **Tell people before the first recording** that their voice goes to Sarvam and the words go to Google.
- **Show text as text.** Never put AI or learner text into the page as HTML.

*Checked by:* `check.mjs`, and tests for oversized, empty and wrong-type input.

## 6. Tests

- **`npm run check` runs everything:** `check.mjs`, lint, types, tests, build. It needs no key and no internet.
- **A test must fail when the thing breaks.** Break the code once on purpose, see it fail, then put it back.
- **Test first what would hurt most:** the lesson generator, call budgets, patience, failures, saved progress.
- **A separate command calls the real APIs,** by hand, because it costs credits.
- **Never skip a test or loosen a limit to get a pass.**
- **Passing tests are not enough.** Someone has to use the app.

## 7. Five questions before "done"

1. **Fit:** does it do what the task asked, as a person would see it?
2. **Scope:** did I change only what I said I would?
3. **Assumptions:** what did I assume? Is it written down?
4. **Proof:** would my check fail if this were broken?
5. **Handover:** could the other person's agent carry on from the repo alone?

Then look once more for anything repeated, unused, or untrue in the docs.

## 8. Working as two

- **Small changes, merged often.** Aim for a pull request the other person can read in ten minutes.
- **The other person looks at it before it merges.** Late on the 29th, a message saying "merging this" is enough.
- **Merge the main branch into yours** at the start of each session, not at the end.
- **After every push, look at the check on GitHub.** If it is red, fixing it comes before anything else.
- **Say it before you do it** for files everyone uses: `package.json`, `lib/settings.ts`, the page shell, the course.
- **Commit finished work every day.** Never make fake commits.
