# DesiLingo

**Learn to talk like you're from the ooru.** Short tap-and-choose lessons in spoken Malayalam, Telugu, Tamil, Kannada and Hindi, then real voice calls with an AI local.

**Try it: https://desilingo-opal.vercel.app/** No sign-up. It works on a phone or a laptop, with or without a mic.

![The first page: type what you need to say, and to whom](docs/images/first-page.png)

To say "I need to go to the station", a book teaches *enikku stationilekku pokanam* (എനിക്ക് സ്റ്റേഷനിലേക്ക് പോകണം). Kochi says *stationil ponam* (സ്റ്റേഷനിൽ പോണം). People who move for work learn the first one, and then freeze when the auto driver answers. DesiLingo teaches the second one, and lets you practise it out loud before you need it.

| Who you'll meet | The call | The report |
| --- | --- | --- |
| ![Biju, a chatty auto driver, and your goal](docs/images/call-setup.png) | ![The driver talks about the rain](docs/images/auto-ride.png) | ![Goal reached, with a report](docs/images/result.png) |

## For judges

**One minute:** open the link, pick a language, type a situation under "Try it now", then start the call and talk. Or open Talk and take the auto ride.

| Question | Answer |
| --- | --- |
| Does it work? | Yes, in all five languages: 210 lessons and 560 everyday lines in each, a stage call after every few modules, five set conversations, and any situation you type |
| How deep does Sarvam go? | Four Sarvam models work together in every turn of a call. See the table below |
| Who is it for? | People who moved to another state for work and need the auto, the vegetables and the medicine shop today |
| What's new? | It judges what you meant, never your exact words. It tells you when you sound like a book. When you're lost, the talk stops, the person explains, and then says the very same line again |
| What isn't ready? | The wording is a draft until native speakers have checked it. Everything marked beta hasn't been checked at all. In open calls it still misses more than half of the bookish lines |

**Things to try in a call**
- Say something bookish to the auto driver, and it shows the everyday way.
- Say you don't understand, in any language. It costs nothing.
- Switch help off, then answer in English. They lose patience and switch to English too.
- Take the auto ride twice. The driver has a different surprise.

## What it uses from Sarvam

| Sarvam product | What it does here |
| --- | --- |
| **Saaras v4** | Hears you word for word, so bookish words aren't tidied away |
| **Sarvam 105B** | Plays the other person, judges what you meant, explains a line when you're lost, writes the report, and turns your typed situation into a scene |
| **Sarvam Prism** | Listens beside it for one thing: does this sound like a book? It answers in 0.1 to 0.3 s |
| **Bulbul v4 Flash** | Speaks in every call and lesson, with a woman's and a man's voice made for each language |

If Sarvam 105B is slow or down, Gemini 3.5 Flash-Lite answers instead, so a call never just stops.

## What we measured

On 29 December, with the real AI, in all five languages. The lines were typed, not spoken. Everything, including what failed, is in [docs/API.md](docs/API.md).

| What | Result |
| --- | --- |
| Everyday lines accepted | 64 of 65 |
| English lines noticed in the auto ride | 5 of 5 |
| Bookish lines noticed in the auto ride | 17 of 25, up from 1 |
| Bookish lines noticed in open calls | 17 of 42, up from 9 |
| Auto rides that reached the station, with a surprise in each | 25 of 25 |

## Run it

1. Node 24, then `npm install`
2. Copy `.env.example` to `.env` and fill in the two keys by hand
3. `npm run dev`, then open http://localhost:3000

`npm run check` runs every check and needs no key. `npm run record` records new or changed course lines, in every language or only one (`npm run record te`). `npm run try` tries the real AIs by hand.

## Find your way around

- What we're building: [docs/PRD.md](docs/PRD.md), and what's next: [docs/TASKS.md](docs/TASKS.md)
- The course: [docs/CURRICULUM.md](docs/CURRICULUM.md) in Malayalam. The other languages follow the same plan, in [course/](course/)
- Everything the AI is told: [prompts/ooru-prompt.md](prompts/ooru-prompt.md)
- Rules for people and coding agents: [AGENTS.md](AGENTS.md)
- The first prototype, for Chennai Tamil: `legacy/`. The design we started from: `reference/index.html`

Built for the Sarvam Year-End Hackathon, December 2026.
