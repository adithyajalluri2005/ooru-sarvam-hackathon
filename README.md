# DesiLingo

A web app that teaches spoken, everyday Malayalam: short tap-and-choose lessons, then voice calls with an AI local.
Built for the Sarvam Year-End Hackathon, December 2026.

**Status:** the app works locally and is being tested. The Malayalam is a draft until native speakers have checked it.

- What we're building: [docs/PRD.md](docs/PRD.md)
- What's next: [docs/TASKS.md](docs/TASKS.md)
- The course: [docs/CURRICULUM.md](docs/CURRICULUM.md)
- Rules for people and coding agents: [AGENTS.md](AGENTS.md)
- Look and flow: open `reference/index.html` in a browser
- The first prototype, for Chennai Tamil: `legacy/`

## Run it

1. Node 24, then `npm install`
2. Copy `.env.example` to `.env` and fill in the two keys by hand
3. `npm run dev`, then open http://localhost:3000

`npm run check` runs every check and needs no key. `npm run record` records new or changed course lines. `npm run try` tries the real AIs by hand.

## What it uses from Sarvam

- **Sarvam 105B** runs the conversation, judges each line and sets up your own situation
- **Saaras v4** hears the learner
- **Bulbul v4 Flash** speaks, in calls and in the lessons
