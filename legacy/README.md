# Ooru

Local reviewer prototype for Chennai Tamil. Run from the repo root with Node 22.9+ using `npm start`. Open http://127.0.0.1:4173 in a modern browser. Run `npm test` for offline checks. No install required.

Choose Practice, Auto ride, Use typed practice. Enter each line separately.

1. Central poganum
2. Konjam kurainga
3. Seri, polaam

Use Example for the next phrase in any mission. Try 220 instead of 180 to see a free clarification. Undo reverses the last turn. My progress lists finished attempts. Erasing progress removes this browser's server record. Use one local server process. Device progress is stored in .ooru using an opaque cookie.

## Voice

Set SARVAM_API_KEY in the private root .env and restart. With SARVAM_SPEAKER set to a supported Tamil Bulbul v4 Flash persona, the server uses v4 Flash. Otherwise it uses Bulbul v3 with Shubh. Spoken turns use Saaras v4 and Sarvam 105B Conversations. Typed turns use local phrase patterns and can miss variants. Clips stay in memory and spoken turns are sent to Sarvam. Only use fictional details. Run the microphone check before Challenge.

## Release work

Prototype contains 12 draft character lines, with no native approvals recorded. Before sharing with learners, expand to 15 entries per scene and require two native approvals per wording and audio version. Add cross-scene review scheduling, 24-hour abandoned-session cleanup and HTTPS hosting. Check each scene with real speech and log release-to-playback latency for 30 successful turns, failures separately. Run the five-learner pilot with consent.
