# API details

From the official docs, read on 26 December 2026. Check them against the real responses in task 2.

## Gemini: the conversation
`POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`
Header: `x-goog-api-key`

```json
{
  "systemInstruction": { "parts": [{ "text": "the filled VOICE and CALL parts of prompts/ooru-prompt.md" }] },
  "contents": [{ "role": "user", "parts": [{ "text": "the talk so far and the learner's new line" }] }],
  "generationConfig": {
    "responseFormat": { "text": { "mimeType": "APPLICATION_JSON", "schema": {} } },
    "thinkingConfig": { "thinkingLevel": "low" }
  }
}
```

- The reply text is in `candidates[0].content.parts[].text`. Parse it as JSON.
- Start with `gemini-3.8-flash`, thinking `low` (`minimal` gives an error on this model).
- `gemini-3.5-flash-lite` is the fast one and allows `minimal`. Compare both in task 2: pick the better Malayalam, unless it's too slow.
- Google calls `generateContent` "legacy" next to its newer Interactions API, but still documents it.
- Docs: https://ai.google.dev/gemini-api/docs/generate-content/structured-output

**What `/api/talk` must get back:**

```json
{
  "language": "malayalam | mixed | english | none",
  "book_words": "",
  "confused": false,
  "verdict": "natural | too_long | too_short | textbook | unclear | english | none",
  "better":   { "ml": "", "ro": "", "en": "" },
  "reply":    { "ml": "", "ro": "", "en": "" },
  "words": [{ "ml": "", "ro": "", "en": "" }],
  "new_word": { "ml": "", "ro": "", "en": "" },
  "suggestions": [{ "ml": "", "ro": "", "en": "" }],
  "done": false,
  "blocked": false
}
```

`ml` is Malayalam script, `ro` is how it sounds in English letters, `en` is the meaning. `words` explains the reply word by word, for "I'm stuck". When `confused` is true the reply is dropped and EXPLAIN is asked instead: `they_said`, `to_whom` (you, the line), `wants` (explain, go_on, replied) and `say`. A clear call for help, and everything said during the help, goes to EXPLAIN first. It answers in about 0.3 to 0.6 s.

For Auto, the server opens with the first driver line from the course. The model returns a verdict, a destination flag (`station`), the latest passenger intent (`move`) and `blocked`. The driver's own lines track the fare, ride, stop and optional payment. The response can include an English `cue` describing the next situation. An empty closing line means skip speech and go straight to the result.

For Food Practice and the tea assignment, the opening and all spoken replies come from the course. The model identifies the latest order (`item`), modification (`detail`) and action (`move`), plus `verdict` and `blocked`. The server uses the pending question to carry forward confirmed details. Lunch requires a meal and takeaway. Tea requires two teas with exactly one unsweetened. A request for the total alone completes neither order.

**Call prompts.** Custom situations use VOICE and CALL. Fixed scenes normally use LESSON. Auto uses AUTO, Food Practice uses LUNCH and ORDER, and the tea stall uses TEA and ORDER. Each includes JUDGE. Only free-form replies use ANSWER. RECOVER can select a fresh course pair by number when the example ends, within the existing retry budget.

| Blank | Where it comes from |
| --- | --- |
| `{person}` `{place}` `{goal}` `{others}` | The scene, or the module's `practiceCall`, in the JSON |
| `{twist}` | One of the scene's twists, picked at random. "nothing special" if it has none |
| `{targets}` `{review}` `{turns_needed}` | Current speaking cards, earlier taught replies and remaining opportunities to answer. |
| `{driver_examples}` | Module 4 and applicable learned lines for the speech classifier. |
| `{choices_local}` `{choices_learner}` `{pending}` | Numbered local and learner lines for one retry, plus whether a useful exchange is still needed. |
| `{practice}` | Practice uses the current lesson. Assignments also allow earlier learned lines. |
| `{dialogue}` `{next_pair}` `{local}` `{learner}` | Sample dialogue, next exchange, the local's lines and the available learner replies |
| `{suggestion_rule}` `{completion_rule}` | Choose hints and finish by goal for fixed calls, by time for custom situations |
| `{tone}` | From the scene's `tone`, see below |
| `{style_lines}` | Up to ten lines (`ml`) from the related modules |
| `{stiff_lines}` | Up to five `textbook` lines from the same modules |
| `{known_words}` | Lines the learner has finished, and in a stage call every line of that stage (`ml`), up to 80 |
| `{new_words}` | Only in FILLINGS: the untaught words in a reply |
| `{missed_words}` | Up to three from My words |
| `{already_said}` | What the AI has said in this call, up to twenty lines |
| `{last_openings}` | The AI's first line in the last three calls |
| `{turns_left}` | 8 until three minutes have passed, then 2, 1, 0. Only custom prompts use this counter |
| `{time}` | From FILLINGS: plenty of time, or nearly up |
| `{about_to_say}` | The reply that didn't pass, when the code asks once more |
| `{stage}` | `opening` before the first line, `closing` when 2 turns or fewer are left, otherwise `middle` |
| `{level}` | Starts at `normal`. Two weak lines in a row make it `easy`, three natural lines in a row make it `quick` |

| Tone | Text |
| --- | --- |
| `friend` | You and the learner are close friends in your early twenties. Full Gen Z: set, scene, poli, bro, chill. |
| `shop` | You are a grown-up at work. Quick, casual and friendly, no slang show. The learner may call you chetta or chechi. Don't call them sir or madam. |
| `elder` | You are older than the learner, like a friend's mother. Warm, casual, a bit nosy. No bro and no Gen Z slang from you. The learner calls you aunty or uncle. |

Put the learner's words inside `<learner>` tags, and remove any `<` or `>` from them first.

**What `/api/report` must get back:** `summary`, `went_well` (line number and text), `work_on`, `try_next`, `meanings` (line number and English). The server drops praise for a line that wasn't natural and meanings for an unclear line. A test on 26 December took about 0.9 s.

**What `/api/scene` must get back:** `person`, `place`, `goal`, `others`, `tone` (friend, elder, shop), `voice` (male, female), `twists` (three), `blocked`. The learner's text goes inside `<situation>` tags.

## Sarvam Saaras: hearing
`POST https://api.sarvam.ai/speech-to-text`, multipart form
Header: `api-subscription-key`

| Field | Value |
| --- | --- |
| `file` | The recording. WebM, MP4, OGG, WAV and MP3 all work. 30 seconds at most |
| `model` | `saaras:v4` |
| `language_code` | `ml-IN` |
| `mode` | `verbatim`, so it doesn't tidy up how people talk. Compare with `transcribe` |

The text is in `transcript`. There's a `keyterms` field, but never put the expected answer in it, or it may "hear" the right word when the learner said it wrong.

## Sarvam Bulbul: speaking
`POST https://api.sarvam.ai/text-to-speech`, JSON
Header: `api-subscription-key`

```json
{ "text": "കഴിച്ചോ?", "language_code": "ml-IN", "model": "bulbul:v4-flash", "speaker": "anagha_ml_companion", "pace": 1, "output_audio_codec": "mp3" }
```

- The sound is in `audios`, a list of base64 strings. Decode and join them.
- Send Malayalam script, not English letters.
- Use `pace` 0.75 for the slow speaker.
- **v4 Flash has four voices made for Malayalam:** `anagha_ml_companion`, `nimisha_ml_companion`, `midhun_ml_companion` and `sreejith_ml_customer`. Aakash picked anagha and sreejith by ear on 26 December. They also speak the English line at the end of a failed call and the English explanations. For English with Malayalam words in it, send `en-IN`: Saaras heard those words back better than with `ml-IN`. A v3 speaker name doesn't work on v4.
- Docs: https://docs.sarvam.ai/api-reference/text-to-speech/convert

## Mic tips
- Turn on `echoCancellation` and `noiseSuppression`.
- Phones block sound until a tap. Start the audio inside the "Start the call" click.
- Safari records MP4, Chrome records WebM. Send whatever type the browser gives.
- Switch the mic off when the call ends, so the browser's red dot goes away.

## Limits and prices, read on 26 December 2026

Sarvam, pay as you go: 150 requests a minute for hearing and 150 for speaking. Hearing costs ₹0.49 a minute, speaking ₹2.00 per 1,000 characters. Check https://docs.sarvam.ai/api-reference-docs/ratelimits before relying on these. Gemini's limits depend on your key: read them in Google AI Studio and write them here.

Saaras returns the words it heard. Its docs list no pronunciation score, so the app never shows one.

## What is in the course file

| Field | What it is |
| --- | --- |
| `stages` | Five stages and the module numbers in each |
| `modules[].lines` | Eight lines. `kind` is `say` or `hear`. `ml` is Malayalam script, `ro` is Manglish, `en` is the meaning. `textbook` is the book version. Ids look like `21.2` |
| `modules[].situations` | A question with `right` and `wrong` line ids. **`right` can have more than one.** A few have their own `options` and `answer` instead |
| `modules[].conversation` | The fixed talk. On `you` turns, `wrong` lists replies that don't fit |
| `modules[].lookUp` | Extra words for the match exercise, such as days and vegetables |
| `modules[].pattern`, `task` | The speaking habit and the real-life task, shown when the module is done |
| `modules[].practiceCall` | Person, place, goal, tone, voice and twists for the AI call |
| `scenes` | The five assignments, with `opensAfterModule` |

## What we measured

Real results go here, newest first. A measured result beats anything above it.

| Date | Who | What was tested | Result |
| --- | --- | --- | --- |
| 26 Dec | Aakash | Same ten moments, one try each (`/compare`) | Sarvam 105B: 10 of 10, usually 0.6 s. Gemini 3.5 Flash-Lite: 10 of 10, usually 2.5 s. Gemini 3.8 Flash: 0 of 10 (overloaded or too slow) |
| 26 Dec | Aakash | Full turn in a real browser with a made-up voice | The reply appears about 1 s after the recording ends, and the voice starts about half a second later. The quiet that ends a turn adds 0.9 s |
| 26 Dec | Aakash | 95 lines judged by Sarvam 105B | 42 of 43 good lines were natural. Textbook lines were caught 12 of 40 times, so it's gentle. English is caught only because the AI names the language first |
| 26 Dec | Aakash | Sarvam chat, about 6 requests a second | Answers 429. Normal use is far below that |
| 26 Dec | Aakash | Saaras modes, 18 lines spoken by Bulbul | `verbatim` keeps textbook words and writes English in Malayalam letters. `codemix` writes English in English, but heard "set" as "Sec." We use `verbatim` |
| 26 Dec | Aakash | Both AIs, letters | Both sometimes put Chinese or Russian letters inside a Malayalam word. The server refuses those lines |
| 26 Dec | Aakash | Bulbul | `bulbul:v4-flash` with `target_language_code`, `pace` and `output_audio_codec: mp3` works, and about 0.75 s per line. This is what the app sends |
| 26 Dec | Aakash | Sarvam 105B with a JSON shape | If a field may be blank, make it plain text. With an object there, 5 or 6 of 16 answers got stuck writing blank space. After the change, 1 of 32 |
