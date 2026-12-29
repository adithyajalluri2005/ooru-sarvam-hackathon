# Tasks: build DesiLingo one at a time

**Deadline:** submit before midnight IST at the end of 29 December 2026.

## The board

**This table is the only place that says who does what and where it stands.** Status is `todo`, `doing`, `try` (built, waiting for a person to try it) or `done`. Each person has at most one task on `doing`.

| Task | What | Owner | Status |
| --- | --- | --- | --- |
| 0 | Set up the shared rules | Aakash | try |
| 1 | Set up and go live | Aakash | try |
| 2 | Prove the three APIs work | Aakash | try |
| 3 | The lessons | Aakash | try |
| 4 | Sound, mic practice and progress | Aakash | try |
| 5 | The brain | Aakash | try |
| 6 | The voice call | Aakash | try |
| 7 | Practice calls and assignments | Aakash | try |
| 8 | Result page and My words | Aakash | try |
| 9 | Your own situation | Aakash | try |
| 10 | Make it safe and hard to break | Aakash | try |
| 11 | Fix the wording | - | todo |
| 12 | Submit | - | todo |
| 13 | Five languages, twice the lessons | Aakash | try |
| 14 | Right corrections, and a strong first minute | Aakash | try |

**Suggested split, to agree together:** do 1 and 2 first, because everything stands on them. Then one person takes the lessons (3, 4, 8) and the other takes the calls (5, 6, 7, 9). They touch different files, so you rarely collide. Do 10, 11 and 12 together.

**Not tested yet:** the prompt and the API details come from documentation. Task 2 is the first real test.

## Before task 1

- [ ] A Gemini API key from Google AI Studio
- [ ] A Sarvam API key, with the hackathon credits claimed
- [ ] The wording list sent to the Malayali friends. If you send the prototype link, share the prototype first: it is private until you do
- [ ] `.env.local` filled in by hand on each laptop. Never paste keys into a chat
- [ ] Every team member registered on Luma

---

## Tasks

### Day 1: 26 December

#### Task 1. Set up and go live
Create a Next.js app (App Router, TypeScript, strict) in this repo and keep the existing files. Add one command, `npm run check`, that runs `node scripts/check.mjs`, lint, the type check, tests and the build. Add the fonts, colours and page shell from the prototype: sidebar, and a bottom bar on phones. Load the course from the JSON file with types. Put it on GitHub and Vercel, and add the keys as Vercel environment variables.

**Check:** the live link opens on a laptop and a phone, and Learn lists 35 modules in five stages.

#### Task 2. Prove the three APIs work
Write three small scripts that read `.env.local`. No screens yet.
1. `voices`: save one Malayalam line in six Sarvam voices as MP3 files.
2. `hear`: send a recorded audio file to Saaras in both `verbatim` and `transcribe` modes and print the text.
3. `talk`: fill `prompts/ooru-prompt.md` for two scenes, call Gemini, and print the reply, the verdict on a textbook line, and the time taken.

**Check with Aakash:**
- He picks one female and one male voice by ear.
- He records ten short answers (*kazhicho, padicho, venda, varaam, set, mathi, ethrayaa, engottaa, illa, poli*). At least 8 of 10 should come back right.
- Write down which mode is better and how long each step takes, at the bottom of `docs/API.md`.

If fewer than 8 come back right, stop and decide together before going on.

### Day 2: 27 December

#### Task 3. The lessons
Build the lesson player and all seven tap exercises from "How a lesson works" in the PRD. Write one generator that builds the three lessons for any module from the JSON:
- **Lessons 1 and 2:** four lines each (lines 1, 2, 3, 6, then 4, 5, 7, 8). For each: a new line card, then a meaning or a "how do you say it". Then tap the pairs, one friend-or-book, and one or two older lines.
- **Lesson 3:** the three situations, a match from `lookUp` if there is one, then the conversation.

Wrong options must never mean the same as the right one. Show Manglish and Malayalam on every line, using one shared component.

**Check:** a script plays all 210 lessons of each language with random answers. None gets stuck, none has two identical options, and every question has at least one right answer.

#### Task 4. Sound, mic practice and progress
Record all fixed lines once with a script and save them as files, so taps play instantly. Add the slow speaker and the optional "Say it, if you like". Save progress in the browser. Missed lines go into My words.

**Check:** finish module 2 and reload, and the progress is still there. Say a line in your own way, and nothing marks you wrong.

#### Task 5. The brain
A server route `/api/talk`. It takes the scene, the talk so far and the learner's last line, fills `prompts/ooru-prompt.md`, calls Gemini, checks the reply's shape and returns it. `reference/prompt.js` already splits and fills the prompt: port it, with tests. Follow "What the code does" in the prompt's notes and the call budget in `docs/RULES.md` section 2. Put the model behind one function, `think(prompt, schema)`, so it can be swapped. If the main model fails, try the backup once.

**Check:** play a six-turn call in the terminal. Start the same scene three times and get three different openings.

#### Task 6. The voice call
The Call screen. This loop is the heart of the product:

1. The AI speaks first, through Bulbul.
2. The mic opens when it stops talking, never while it's talking.
3. The app notices the learner has finished: about 0.9 seconds of quiet after speech.
4. That one recording goes to Saaras, the text goes to Gemini, the reply goes to Bulbul.
5. Repeat until `done`, or until the learner ends the call.

Buttons: mute, say again, text, I'm stuck, end. **No chat window and no text box.**

**Check:** have a hands-free practice call for module 2 in Chrome. Print the seconds from "stopped talking" to "reply starts".

If hands-free isn't reliable by tonight, add a "tap to talk" button and move on.

### Day 3: 28 December

#### Task 7. Practice calls and assignments
Call setup, the five calls at the end of a stage, and the five assignments with their unlock rules. Pick one `twist` at random per call. Add help on and off, and the patience meter using the PRD's numbers.

**Check:** play the auto ride twice and it goes differently. Speak only English with help off, and the driver switches to English.

**This is already a demo you can submit. Everything after this makes it better.**

#### Task 8. Result page and My words
Result page: time, up to three better lines with a speaker, new words to save, the full talk folded away, try again. My words as quiz cards. Send up to three missed words into the next call.

**Check:** make a mistake in a call. It shows on the result page, then in My words, and leaves after two right answers in a row.

#### Task 9. Your own situation
A box to type the situation, `/api/scene` using the SCENE part of `prompts/ooru-prompt.md`, a screen to check and edit the scene, then the same call screen.

**Check:** "My landlord wants the rent early" works. A violent situation is refused politely.

### Day 4: 29 December

#### Task 10. Make it safe and hard to break
The limits in `docs/RULES.md` sections 2 and 5, no keys or transcripts in logs. Handle a blocked mic, a slow or failed API, and a lost connection, all without losing the call. Add the privacy note and "Skip to a conversation".

**Check:** block the mic, switch off the internet mid-call, and try with a wrong key. Each shows a clear message and a way to carry on.

#### Task 11. Fix the wording
Aakash pastes in the corrections his Malayali friends copied from "Check the wording". Each starts with a line number such as `21.2`. Update the JSON, in both scripts, wherever that line appears, and re-record only the lines that changed. Then run `node scripts/curriculum.mjs`. Don't edit any line they didn't mention.

**Check:** no old audio plays for a changed line. Write down how many lines they changed, because it's a good number for the pitch.

#### Task 13. Five languages, twice the lessons
The new Malayalam course, then Telugu, Tamil, Kannada and Hindi: a language choice, a voice for each, and separate progress. New wording stays marked beta until someone who grew up with the language has checked it.

**Check:** someone who speaks each language plays one lesson and one call in it, and reads its first six modules on "Check the wording".

#### Task 14. Right corrections, and a strong first minute
From an outside review of the live link. Corrections that say what the learner meant, bookish and off-topic lines noticed, no 20-second waits, characters who hold back. On the first page: "Try it now", and the book beside the street. The auto ride is open to everyone, with one friendly surprise each time. Then small things: a preview picture for shared links, "Done talking", the patience meter explained, a better lesson ending, days in a row.

**Check:** someone new types a situation on the first page and is in a call within a minute. Two auto rides go differently. Ask the driver for a toilet: he isn't impressed.

#### Task 12. Submit
README with a screenshot, the live link, how to run it, and which Sarvam products it uses. Test the live link in a private window on a laptop and a phone. Then help Aakash with a script for a short demo video that shows a real call.

**Check:** Aakash submits before the evening. Don't leave it for midnight.
