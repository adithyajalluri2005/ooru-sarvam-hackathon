# Decisions

When a decision changes, edit its row, and fix every file it affects on the same day.

## Decided

| Decision | Who and when | Why |
| --- | --- | --- |
| The first language is Malayalam | Aakash, 26 Dec | someone who has moved to Kerala for work |
| 35 fixed modules, daily needs first | Aakash, 26 Dec | the order follows real life |
| Tap and choose, like a game | Aakash, 26 Dec | it is not a book |
| More than one answer can be right | Aakash, 26 Dec | everyone speaks their own way |
| Every line in Manglish and Malayalam script | Aakash, 26 Dec | learners can't read the script |
| Set scenes, then the learner's own situation | Aakash, 26 Dec | practise first, then real life |
| Calls are spoken, with no text box | Aakash, 26 Dec | it should feel like ringing a friend |
| It sounds like people aged 18 to 25 | Aakash, 26 Dec | never an uncle from the 90s |
| Gemini runs the talk. Sarvam hears and speaks | Aakash, 26 Dec | see open question 5 |
| One prompt file for all AI | Aakash, 26 Dec | one place to improve |
| Native speakers correct the wording later | Aakash, 26 Dec | the course is a draft until then |

## Waiting for both of us

Nobody builds on these until both have said yes. Then move the row up, with both names.

| # | Question | Suggestion | Why |
| --- | --- | --- | --- |
| 1 | Does Malayalam replace the Chennai Tamil prototype? | yes, and keep Tamil runnable in `legacy/` until we submit. **Aakash: yes** | one language done well |
| 2 | Next.js, or the plain Node server in this repo? | Next.js, as the PRD says, reusing the ideas below. **Aakash: yes** | it goes live on Vercel easily |
| 3 | Do these rules replace the Python workbench? | yes. **Aakash: yes** | see below |
| 4 | Who takes which tasks? | the split in `docs/TASKS.md`. **Aakash: no fixed split. Whoever is free takes the next task** | fewer collisions |
| 5 | Stay with Gemini, or move the talk to Sarvam 105B? | start with Gemini. Compare both in task 2 with the same ten lines. **Aakash: compare both, then choose** | judges may score how central Sarvam is. The model sits behind one function, so switching is cheap |
| 6 | Is the app called Ooru or DesiLingo? | pick one before task 1, because it is on every screen. **Aakash: DesiLingo** | |
| 7 | When someone says a line aloud in a lesson and it means something else, may the app say so? | yes: say what was heard and what it means, and never block the learner. **Aakash: yes** | "Everyone says it a bit differently" for a wrong word felt broken when Aakash tried it. Changes `AGENTS.md` section 5 and the PRD's three rules |
| 8 | How long is a call? | at least three minutes, then a goodbye, instead of 5 or 10 turns. **Aakash: yes** | short calls didn't feel like a conversation. Changes "The call" in the PRD |
| 9 | Does the AI write a report after each call? | yes: one extra AI request when a call ends, with no score. **Aakash: yes** | learners want to see what they said and what to work on. Adds a row to the call budget in `docs/RULES.md` section 2 |
| 10 | Is there a call after every module? | no: one at the end of each of the five stages, plus the five set conversations and your own situation. **Aakash: yes** | in calls after a single module most words had never been taught. Changes L5 in the PRD |
| 11 | What happens when the learner is lost in a call? | the talk stops, the person explains the whole line in English, answers any more questions, asks "povaam?", and then says the same line again. It never costs patience. **Aakash: this is Aakash's own design** | before, the talk just carried on. Explaining one word and rewording the line wasn't enough |
| 12 | Which voices? | `bulbul:v4-flash` with anagha and sreejith, both made for Malayalam. **Aakash: yes, by ear** | the v3 voices didn't pronounce Malayalam well |
| 13 | One app from both people's calls? | yes. Adithya's guided calls in Talk, and Aakash's help when lost, stage calls and voices. The food call after module 5 is left out, because of row 10. It's still on Adithya's branch. **Aakash: yes** | two versions were growing apart |
| 14 | Five languages instead of one? | yes, with the four new ones marked beta. **Aakash: yes** | it was "later" in the PRD. Changes `AGENTS.md`: the first lines, and section 5, which says the course lives only in `course/malayalam.json` and names Manglish and Malayalam script |
| 15 | When does a conversation in Talk open, now that a module has six lessons? | after the first three. **Aakash: approved in the plan** | nothing that was open closes again |
| 16 | Which voices for the new languages? | one woman and one man made for each, listed in `lib/settings.ts`. **Aakash: "use your picks"** | nobody has compared them by ear yet |
| 17 | May each turn ask Sarvam Prism one more small question, and may a slow request be sent twice? | yes. **Aakash: approved in the plan** | it triples the textbook lines noticed, and nobody waits 20 seconds. Changes the call budget in `docs/RULES.md` section 2, which has no row for either |
| 18 | Is a good line at the wrong moment its own result? | yes, "Good line, wrong moment", worth 0. **Aakash: approved in the plan** | asking an auto driver for a toilet was praised |
| 19 | Is the auto ride open from the start? | yes. **Aakash: approved in the plan** | a new visitor met five locked cards |
| 20 | Can someone type a situation on the first page and start without checking the scene? | yes. "Change the scene" is still there. **Aakash: approved in the plan** | the best part was three screens away |
| 21 | One friendly surprise per auto ride? | yes, with lines from the course only. Two of the old twists, lunch and the broken meter, are replaced. **Aakash: approved in the plan** | every ride went the same way |
| 22 | May a sixth button, "Done talking", show while the learner speaks? | yes. **Aakash: approved in the plan** | in a noisy place the mic can't tell that they've stopped. The PRD lists five buttons |

## What we kept from the Tamil prototype

`legacy/server.mjs` already solves problems we will meet again. Read it before tasks 5, 6 and 10:
- each turn has an ID, so sending it twice counts once;
- a second request waits its turn while one is being answered. On Vercel this needs another way, because copies of the
  server don't share memory;
- a size limit on every request, and a time limit on every outside call;
- it refuses requests that come from another website;
- "Undo" for the last turn;
- made voice lines are kept and reused.

## What we kept from the first workbench

**Kept, because they are good:** one rules file for every agent, the repo as the memory instead of the chat, a written
check for each task, staying inside the task, writing down failed attempts and risks, a yes for new packages, and the
five review questions.

**Changed, after testing the scripts on 26 December:**

| What the scripts did | What we do now |
| --- | --- |
| passed a task that doesn't exist | the board in `docs/TASKS.md`, and a person tries each task |
| stayed passed after the code was broken, until someone ran the test again | the check runs on the current code, and again on GitHub |
| stayed failed for ever after one failure, even once it was fixed | only the newest result counts |
| never noticed changes outside the task | files are named before work, and the other person reads the change |
| kept handover notes out of git, so they stayed on one laptop | logs are in `docs/log/`, in git |
| one state file for everybody, which two people would keep overwriting | one log file per person |
