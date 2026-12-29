# Adithya's log

Newest first. Keep the last five. The shape of an entry is in `AGENTS.md` section 4.

### 28 Dec, 8:13 pm - task 1, production deployment
Done:      Deployed 087d270 from task-13-languages to https://desilingo-opal.vercel.app with functions in Mumbai. Manual CLI deployment from a clean export, no Git integration.
Checked:   npm run check passed. Production /, /learn, /talk and a lesson MP3 returned 200. Sarvam speech returned audio. Empty requests to hear, speak and talk returned 400.
Failed:    The saved Vercel login expired. Device login worked.
Careful:   Only SARVAM_API_KEY was configured at first launch. No real microphone or phone test yet.
Next:      Confirm GEMINI_API_KEY in Production, redeploy and try a full call.

### 27 Dec, 05:50 PM - tasks 5 to 7, food and tea
Done:      Food Practice moves from the menu to ordering and packing. Tea Talk uses the tea stall dialogue and checks the quantity and sugar request before closing.
Checked:   Live calls used five Food answers and four Tea answers. Double taps ended each call once. Ran all five recorded Food phrases through speech recognition. Tried unrelated orders, early payment and changes to quantity and sugar.
Failed:    The original tea call accepted lunch. Food repeated the same question. Both reproductions passed after the fix.
Careful:   The model interprets corrections. Desktop access failed, so phone and laptop layouts still need a human check.
Next:      Try both calls with a microphone and change the order halfway through.

### 27 Dec, 05:12 PM - tasks 5 to 7, practice and review
Done:      Practice offers the current module's phrases. Talk gives earlier learned cards a place in the same goal. Auto continues after the fare through the left turn and stop, then payment if the cards are available.
Checked:   Live server and CallSession without a microphone, including double taps, five passenger turns in Practice and eight in Talk. Live speech returned audio. Ran npm run check and the tests by explicit filename on Windows.
Failed:    A complaint sometimes skipped the discount request. Taught meaning examples helped. A sample that ran out could loop, so the retry can select a fresh course pair. Desktop and browser access failed.
Careful:   The other scenes rely on semantic choices. Food and tea sometimes pick awkward replies with the limited taught vocabulary. The app counts opportunities, not exact matches to the learner's speech.
Next:      Try the ride by voice at phone and laptop sizes with help off and earlier fare cards completed.

### 27 Dec, 04:38 PM - tasks 5 to 7, focused calls
Done:      Practice uses one module. Fixed Talk adds earlier finished cards. Auto keeps the driver on destination and price, then finishes at INR 120. Hints are open in Practice and optional in Talk.
Checked:   Local API turns with the live model for a price objection, a discount request, a direct counteroffer and a detour. Driver speech returned audio. Exercised both Auto paths through CallSession without a mic, including a double tap. Ran npm run check.
Failed:    Early driver outputs were truncated. Four structured fields now carry the meaning. The desktop and browser connectors were unavailable twice.
Careful:   Waiting for a human try on mobile and laptop. The custom scene clock still follows decision 8. Other fixed scenes depend on AI judgement and use the lesson dialogue when a reply goes outside the vocabulary.
Next:      Try the Auto assignment by voice with help off and check the result after the deal.
