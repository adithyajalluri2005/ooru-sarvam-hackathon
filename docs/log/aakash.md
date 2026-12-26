# Aakash's log

Newest first. Keep the last five. The shape of an entry is in `AGENTS.md` section 4.

### 26 Dec, 9:40 PM · tasks 1 to 10
Done:      the whole app runs locally: 105 lessons, 1,014 recordings, live voice calls, 35 practice calls, 5 assignments, patience, results, My words, your own situation, limits and failures. `/compare` puts the three AIs side by side, only on the laptop that runs the app
Checked:   `npm run check` passes with 32 tests. In a real browser with a made-up voice as the mic: a 7-turn call that ended after three minutes, English only until the driver switched, a full lesson with the mic, a blocked mic, no internet mid-call, two violent situations refused, phone and small laptop size
Failed:    Sarvam judged English lines as natural until the prompt made it name the language first. Port 4190 doesn't open in browsers, use 4200
Careful:   not live yet, so task 1's own check is open. No person has tried the mic. Task 2's voice picks and ten recordings are open. The limits per visitor are soft: each server copy counts alone. One branch holds all ten tasks. The lesson mic and three-minute calls differ from `AGENTS.md` section 5 and `docs/RULES.md` section 2, which still need both people's yes (DECISIONS 7 and 8)
Next:      Aakash tries it, picks the AI and voices, then push and go live

### 26 Dec, 7:39 PM · task 0
Done:      kit copied in word for word, Tamil app in `legacy/`, first workbench removed, app renamed to DesiLingo
Checked:   `node scripts/check.mjs`: all repo rules hold. `cd legacy && npm test`: 5 pass, 0 fail. `.env` is ignored. No key found in the git history
Failed:    nothing
Careful:   Adithya still has to answer `docs/DECISIONS.md` 1 to 8. Aakash chose to start building before that. These PRD features are in no task: landing and level screens, six-question check, share card, progress page, "Check the wording" list. Suggested: the first three in task 4, the rest in task 8. The prototype loads fonts from Google, but `npm run check` must work offline, so the font files go in the repo
Next:      task 1
