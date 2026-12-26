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
  "verdict": "natural | too_long | too_short | textbook | unclear | english | none",
  "better":   { "ml": "", "ro": "", "en": "" },
  "reply":    { "ml": "", "ro": "", "en": "" },
  "new_word": { "ml": "", "ro": "", "en": "" },
  "suggestions": [{ "ml": "", "ro": "", "en": "" }],
  "done": false,
  "blocked": false
}
```

`ml` is Malayalam script, `ro` is how it sounds in English letters, `en` is the meaning.

**Filling the blanks in `prompts/ooru-prompt.md`.** A call sends the VOICE and CALL parts. A typed situation sends only SCENE. `reference/prompt.js` does all of this already.

| Blank | Where it comes from |
| --- | --- |
| `{person}` `{place}` `{goal}` `{others}` | The scene, or the module's `practiceCall`, in the JSON |
| `{twist}` | One of the scene's twists, picked at random. "nothing special" if it has none |
| `{practice}` | In practice calls: "- This is a one-minute call for a beginner. Stay inside the words they've learnt, and let them get there in three or four turns." Otherwise empty |
| `{tone}` | From the scene's `tone`, see below |
| `{style_lines}` | Up to ten lines (`ml`) from the related modules |
| `{stiff_lines}` | Up to five `textbook` lines from the same modules |
| `{known_words}` | Lines the learner has finished (`ro`) |
| `{missed_words}` | Up to three from My words |
| `{already_said}` | What the AI has said in this call, up to twelve lines |
| `{last_openings}` | The AI's first line in the last three calls |
| `{turns_left}` | Turns allowed minus turns used |
| `{stage}` | `opening` before the first line, `closing` when 2 turns or fewer are left, otherwise `middle` |
| `{level}` | Starts at `normal`. Two weak lines in a row make it `easy`, three natural lines in a row make it `quick` |

| Tone | Text |
| --- | --- |
| `friend` | You and the learner are close friends in your early twenties. Full Gen Z: set, scene, poli, bro, chill. |
| `shop` | You are a grown-up at work. Quick, casual and friendly, no slang show. The learner may call you chetta or chechi. Don't call them sir or madam. |
| `elder` | You are older than the learner, like a friend's mother. Warm, casual, a bit nosy. No bro and no Gen Z slang from you. The learner calls you aunty or uncle. |

Put the learner's words inside `<learner>` tags, and remove any `<` or `>` from them first.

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
{ "text": "കഴിച്ചോ?", "language_code": "ml-IN", "model": "bulbul:v4-flash", "speaker": "ritu_hi_customer", "pace": 1, "output_audio_codec": "mp3" }
```

- The sound is in `audios`, a list of base64 strings. Decode and join them.
- Send Malayalam script, not English letters.
- Use `pace` 0.75 for the slow speaker.
- **Watch out:** v4 has no voices made for Malayalam. One Sarvam page says any v4 voice can speak it, another says to use `bulbul:v3`. Try both in task 2. For v3, try `shubh`, `priya` and `ishita`.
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
