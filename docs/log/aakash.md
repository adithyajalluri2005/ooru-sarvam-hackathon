# Aakash's log

Newest first. Keep the last five. The shape of an entry is in `AGENTS.md` section 4.

### 26 Dec, 10:55 PM · task 6, the help Aakash designed
Done:      when the learner is lost the talk stops. They ask in any language, the person explains the whole line in English, answers more questions, asks "povaam?", and after "sheri" says the very same line again. The code holds that line. It replaces the one-word help from 10:30 PM
Checked:   `npm run check` with 47 tests. 14 follow-ups twice each with the real AI, and five whole help talks. In a real browser by voice, at laptop size and at phone size with help off: lost in English and in Malayalam, a word question, "how do I answer?", "sheri", the same line, then a real answer. Patience stayed at 100
Failed:    the browser refused the new kind of answer while every test passed. Browser and server now share one check, `isTalkAnswer`. Once the AI explained "chatha", a word nobody had said, so the server now leaves such words out
Careful:   the explanations are the AI's own words and no native speaker has checked them. "povaam?" needs that check too. DECISIONS 11 needs Adithya's yes. Many calls at once hit Sarvam's limit per minute
Next:      Aakash tries it with a real voice

### 26 Dec, 10:30 PM · tasks 5, 6 and 7, after Aakash's own calls
Done:      asking for help in a call works: the person explains one word in English and asks again, at no cost. "I'm stuck" shows the last line word by word, with "Slower" and "I didn't understand". Calls only at the end of a stage. The server limits untaught words there. New voices, picked by ear: anagha and sreejith on `bulbul:v4-flash`, and all lesson lines recorded again. Manglish in calls is spelled by our code, because the AI wrote things like "ponno"
Checked:   `npm run check` with 42 tests. The help on nine scenes with two ways of asking: 18 of 18 answered with a real word from the talk, and nonsense or English still judged as before. In a real browser with a made-up voice: a stage call to its goodbye, the auto ride with help off, a blocked mic, no internet, a double tap, phone and laptop size, and a full lesson with the new sounds
Failed:    the AI first copied the example from the prompt and told someone "sugar" for a word that wasn't sugar. The server now checks that the explained word was really said. A JSON field that may be blank must be plain text, see `docs/API.md`
Careful:   replies take about 1.0 s now, 0.7 s before, because each one carries its word meanings and some are asked for twice. About a fifth of the words in stage calls are still new, a third before. The word meanings come from the AI and no native speaker has checked them. DECISIONS 10 to 12 need Adithya's yes. `next dev` adds its own text to `AGENTS.md`: don't commit that
Next:      Aakash gets lost on purpose in a call with a real voice

### 26 Dec, 9:55 PM · task 11, first corrections
Done:      Aakash's wording: "sheri" instead of "set", "nandi" instead of "thanks", "irikkuka" for sit. 27 lines changed in Malayalam, in lessons, conversations and sample talks, and 16 more only in Manglish ("shari" is now spelled "sheri"). The call prompt uses and accepts the same words
Checked:   `npm run check`. 38 sounds recorded again and the old ones removed. 20 real AI replies: none said "set" or "thanks", and "nandi" was never marked textbook
Failed:    nothing
Careful:   16.6 became "okke sheriyaayo?" because "set aayo" had "set" inside it. Ask a native speaker about that one and about "irikkuka". `reference/` still has the old words, because it is the prototype
Next:      more corrections from the "Check the wording" list

### 26 Dec, 9:45 PM · task 8, the report
Done:      after a call the AI writes a short report, and the full talk shows in Manglish, Malayalam and English. Aakash asked for it
Checked:   `npm run check` with 34 tests. Real reports for a good, a weak and a one-line call, and two calls in a real browser
Failed:    the first version praised a line said in English and made up a meaning for nonsense. The server now refuses both
Careful:   it adds one AI request per call, which `docs/RULES.md` section 2 doesn't list yet (DECISIONS 9). Reports aren't saved, so they go when the page closes
Next:      Aakash tries it with a real voice

### 26 Dec, 9:40 PM · tasks 1 to 10
Done:      the whole app runs locally: 105 lessons, 1,014 recordings, live voice calls, 35 practice calls, 5 assignments, patience, results, My words, your own situation, limits and failures. `/compare` puts the three AIs side by side, only on the laptop that runs the app
Checked:   `npm run check` passes with 32 tests. In a real browser with a made-up voice as the mic: a 7-turn call that ended after three minutes, English only until the driver switched, a full lesson with the mic, a blocked mic, no internet mid-call, two violent situations refused, phone and small laptop size
Failed:    Sarvam judged English lines as natural until the prompt made it name the language first. Port 4190 doesn't open in browsers, use 4200
Careful:   not live yet, so task 1's own check is open. No person has tried the mic. Task 2's voice picks and ten recordings are open. The limits per visitor are soft: each server copy counts alone. One branch holds all ten tasks. The lesson mic and three-minute calls differ from `AGENTS.md` section 5 and `docs/RULES.md` section 2, which still need both people's yes (DECISIONS 7 and 8)
Next:      Aakash tries it, picks the AI and voices, then push and go live
