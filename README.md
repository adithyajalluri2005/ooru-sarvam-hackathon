# DesiLingo

A web app that teaches Indian languages the way people really speak them: short tap-and-choose lessons, then voice calls with an AI local.
**Malayalam, Telugu, Tamil, Kannada and Hindi**, with 210 lessons and 560 everyday lines in each.
Built for the Sarvam Year-End Hackathon, December 2026.

**Status:** the app works locally and is being tested. The wording is a draft until native speakers have checked it. Languages and lines marked beta haven't been checked at all.

- What we're building: [docs/PRD.md](docs/PRD.md)
- What's next: [docs/TASKS.md](docs/TASKS.md)
- The course: [docs/CURRICULUM.md](docs/CURRICULUM.md) in Malayalam. The other languages follow the same plan, in [course/](course/)
- Rules for people and coding agents: [AGENTS.md](AGENTS.md)
- Look and flow: open `reference/index.html` in a browser
- The first prototype, for Chennai Tamil: `legacy/`

## Run it

1. Node 24, then `npm install`
2. Copy `.env.example` to `.env` and fill in the two keys by hand
3. `npm run dev`, then open http://localhost:3000

`npm run check` runs every check and needs no key. `npm run record` records new or changed course lines, in every language or only one (`npm run record te`). `npm run try` tries the real AIs by hand.

## What it uses from Sarvam

- **Sarvam 105B** runs the conversation, judges each line by its meaning, explains a line when you're lost, writes the report and sets up your own situation
- **Saaras v4** hears the learner, word for word, in all five languages
- **Bulbul v4 Flash** speaks, in calls and in the lessons, with a woman's and a man's voice made for each language
