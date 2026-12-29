# DesiLingo: product requirements

This is the only PRD. Older copies, in Claude documents or zip files, are out of date. When a decision changes, change this file and `docs/DECISIONS.md` together.

DesiLingo is a web app that teaches people to speak an Indian language the way it's really spoken. You learn a small fixed course, then use it in voice calls with an AI local who talks differently every time. It teaches Malayalam, Telugu, Tamil, Kannada and Hindi.

## The problem

Books and apps teach the written language, and people don't talk that way. Ask a friend if he studied and the book says *nee padicho?* With just two of you there, people say *padicho?* The word for "you" is gone, because it's obvious.

So learners sound like a textbook, can't follow the short replies, and have nobody patient to practise with.

## Who it's for

| Person | Where they are | What they need |
| --- | --- | --- |
| Complete beginner | Moved to a new state, or about to. Doesn't know the language | A few useful words and a safe first conversation |
| Book learner | Studied from a book or app, freezes when speaking | To skip the basics, hear the real version and practise talking |

## Goals

- A beginner has a first spoken conversation within ten minutes of opening the app.
- It feels like ringing a friend, not like using an app.
- Everything taught is what people aged 18 to 25 say today.

**Not goals:** reading and writing the script, exams, certificates, perfect grammar.

## How it works

1. **Learn.** Short tap-and-choose lessons: hear a line, pick the meaning, match pairs, pick a reply that fits.
2. **Practice call.** Each stage ends with a call of about three minutes that uses its words. One module's lines are too few for a real chat.
3. **Assignments.** Fixed scenes such as an auto ride, a chai shop and a vegetable market. The scene stays the same, the talk is new every time.
4. **Your own situation.** Type what you need to say in real life. The AI plays the other person.

## The course

35 modules and 560 lines in each language, hard-coded in one file per language in `course/`. A line number means the same thing in all five, so the same code and the same AI instructions serve them all. It follows someone who has just moved for work: what they need on day 1, in week 1, in the first month, and once they have friends.

| Stage | Modules |
| --- | --- |
| Day 1: survive | 1 First words, 2 When you don't understand, 3 Numbers and money, 4 Take an auto, 5 Eat at a hotel, 6 Get help fast |
| Week 1: settle in | 7 Say who you are, 8 Find a room, 9 Buy things for the house, 10 Vegetables and fish, 11 Groceries and quantities, 12 Buses and directions, 13 Days and time |
| Month 1: run your life | 14 Cook for yourself, 15 Get something fixed, 16 Neighbours and house help, 17 Phone calls and deliveries, 18 Pharmacy and doctor, 19 At work, 20 Complain, and say no nicely |
| Months 2 and 3: make friends | 21 Small talk, 22 Ask back, 23 Tell them about your family, 24 Explain your family, 25 Make plans, 26 React like a local, 27 Films, food and opinions, 28 Meet the family, 29 Festivals and weddings |
| After that: go deeper | 30 Tell your own story, 31 Explain your story, 32 Ask for their story, and listen, 33 Talk about feelings, 34 Tease, joke and disagree, 35 Life, work and the future |

Each module has 8 new lines: 5 to say and 3 you'll hear back. It also has 3 situations, a fixed conversation and a practice call. The app opens the practice call of the last module in each stage. The others stay in the file, unused.

**The wording is a draft.** Young Malayalis will correct it. The app has a "Check the wording" list where they type how they'd say it and copy their changes. Only the JSON file changes.

## How a lesson works

It's tap and choose, like Duolingo. **It isn't a book, and the learner never types an answer.**

Each module has two halves, and each half has three lessons of about five minutes. The first two teach four lines each. The third uses them in three situations and a conversation. Six lessons, 16 lines and two conversations in all.

| Exercise | What the learner does |
| --- | --- |
| New line | Sees and hears it. Can say it aloud, for practice only |
| What does it mean? | Hears a line, taps the meaning |
| How do you say it? | Sees the meaning, taps the line |
| Tap the pairs | Matches four lines to their meanings |
| Friend or book? | Both are correct. Taps the one a friend would say |
| What would you say? | Reads a situation, taps a line that works |
| Which reply fits? | Plays through the module's conversation, tapping replies |

A wrong tap shows what fits, and the question comes back at the end of the lesson.

### Three rules for every exercise
1. **There's never one perfect sentence.** Everyone speaks their own way. If two options work, both are right, and the app says so.
2. **Speaking never blocks the learner in a lesson.** The app says what it heard and what that means. If it means something else, it says so, and the learner can try again or carry on. The AI judges the meaning, never the exact words.
3. **Always show both scripts.** Every line appears in English letters first (Manglish, for Malayalam), then in its own script. Most learners can't read the script. This includes calls, results, saved words and what the learner just said.

## Features

### Must have by 29 December

| ID | What it does |
| --- | --- |
| S1 | Landing page, then "complete beginner" or "I learnt it from books". No sign-up |
| S3 | "Try it now" on the landing page: type a situation, see who you'll meet and your goal, start |
| S4 | The same line from a book and from the street, side by side on the landing page |
| L1 | New line card in Manglish and Malayalam, with the book version in small, and a speaker at normal and slow speed |
| L2 | "Say it, if you like": optional mic practice. It says what it heard, and never blocks |
| L3 | The tap exercises in the table above. A missed one comes back at the end of the lesson |
| L4 | "What would you say?" and "Which reply fits?", where more than one answer can be right |
| L5 | A practice call at the end of each stage, after modules 6, 13, 20, 29 and 35 |
| T1 | A live voice call. The AI speaks first, you answer out loud, it hears when you've finished |
| T2 | Assignments with a fixed scene and a new talk each time |
| T3 | Your own situation: type it, see the scene the AI made, start. Changing the scene is optional |
| T5 | Help off: a patience meter. At zero the local switches to English and the call ends |
| R1 | Result page: goal reached or not, how long you lasted, up to three better lines |
| R4 | A short AI report after each call: what went well, what to practise, what to try next, and the full talk in Manglish, Malayalam and English |
| R3 | My words: missed and saved words as quiz cards, and used in the next call |
| E1 | "Skip to a conversation" button, so judges can reach a call in one click |

### If there's time

| ID | What it does |
| --- | --- |
| S2 | Six-question check for book learners, so they can skip ahead |
| T4 | Help on: meanings shown, no patience meter |
| R2 | Share card: "I lasted 1 min 42 s in Telugu" |
| E3 | "Check the wording" list, so friends who grew up with the language can send corrections |
| E2 | Progress page: words learnt, longest talk, goals reached |

### Languages

- The learner picks a language on the first page, and can switch it in the sidebar or on Me.
- Each language has its own course, voices, progress and My words. The browser downloads only the chosen course.
- **Beta** marks what nobody who grew up with the language has checked: all of Telugu, Tamil, Kannada and Hindi, and the second half of each Malayalam module.

**Later:** accounts.

## Screens

The app fills the browser window. A sidebar holds Learn, Talk, My words and Me. On a phone browser it becomes a bottom bar.

| Screen | What's on it |
| --- | --- |
| Landing | What DesiLingo is, language choice, "Try it now", start with lessons, skip to a conversation, book and street side by side |
| Level | Beginner or book learner |
| Learn | Modules grouped by stage, each with six lessons, and one call at the end of the stage. A band at the top continues where you left off. Days in a row and cards to practise show once there are any |
| Lesson | One exercise at a time, a progress bar, and a Continue button. Keys 1 to 4 pick, Enter continues |
| Lesson done | The lines just learnt, one to say out loud, what to try in real life today, and one speaking habit to keep |
| Talk | The assignments and "your own situation" |
| Call setup | Who you'll meet, your goal, who else is there, start, help on or off. With help off, the patience meter and what moves it |
| Call | The person's face, who is talking, patience, and five buttons: mute, say again, text, I'm stuck, end. "Done talking" shows while you speak |
| Result | Time, better lines, new words to save, try again, the report and the full talk |
| My words | Cards to practise |
| Me | Progress and settings |

Look: marigold yellow, plum and pink, big friendly type. `reference/index.html` is the visual guide.

## The call

- It feels like a phone call. **No chat window and no text box.**
- The AI speaks first. The learner just talks, and it hears when they stop. In a noisy place they can tap "Done talking".
- "Text" shows what the person just said. "I'm stuck" shows what the last line means, word by word, with "Slower", "I didn't understand" and three lines the learner could say.
- **Being lost stops the talk, and is never a mistake.** The learner asks in any language. The person steps into English, says what the whole line means and goes through its parts. The learner can ask about any word, or how to answer, as often as they like. Each explanation ends with "shall we go?" in the language alone, such as "പോവാം?" (povaam?). When the learner is ready ("sheri", "aa", "okay"), **the very same line is said again**, so they can answer it. The code holds that line, so the AI can't skip ahead. Answering the line straight away also works. Help costs no patience and doesn't count towards the three minutes.
- The person builds lines from words the lessons have taught, with about one new word at a time. In stage calls the server counts, and asks the AI once more when a line has too many. "Skip to a conversation" opens the scene of module 1.
- Corrections never interrupt the talk. With help on, a small note shows the better line. The report and the full talk wait on the result page.
- **Any wording that a local would understand counts.** The AI judges the meaning. Code never compares what was said with a stored line.
- If the mic doesn't work, the learner taps the line they'd say.
- **The five calls in Talk are guided.** Each has one errand and ends when it's done. The other person says lines from the course, and brings back as many earlier learned phrases as fit. The auto ride goes on after the fare: directions, stopping and, when learned, payment. A short English cue says where things stand.
- **Each auto ride has one friendly surprise:** the driver says no to the first bargain, has no change, meets traffic, talks about the rain, or asks where you're from. He still says only lines from the course. The cue shows his mood.
- **A good line at the wrong moment,** such as asking an auto driver for a toilet, earns nothing and costs nothing. The other person asks again.
- **All other calls are open chats:** the end of a stage, "Skip to a conversation" and the learner's own situation. They run for at least three minutes, then get up to two more turns and a goodbye.
- **In your own situation the other person holds back.** They never offer what you came for, and they don't say yes the first time. Their news comes on your second turn. Beginner calls stay easy.

### Patience

It starts at 100, never goes above 100, and applies only when help is off.

| Verdict | What the learner did | Change |
| --- | --- | --- |
| `natural` | Said it like a local | +15 |
| `off_topic` | A fine line for another moment (code decides this, in the auto ride and the tea stall) | 0 |
| `too_long` | Kept words people drop, such as *nee* | −10 |
| `too_short` | Nobody can tell who they mean | −10 |
| `silent` | Said nothing for 8 seconds (code decides this, not the AI) | −15 |
| `textbook` | Right, but formal | −25 |
| `unclear` | Not understood | −30 |
| `english` | The whole line was English | −40 |

English words locals use, such as "station" or "left", cost nothing.

A line counts as `textbook` only when there's a more everyday way to show. "Another way" always says what the learner meant, never what the other person said.

### Unlocking and learning

- A module is done when its six lessons are finished. Lessons and practice calls are never locked.
- Each other assignment opens after the first three lessons of the module in its `opensAfterModule`. That is what a whole module used to be, so nothing that was open has closed.
- "Your own situation" and the auto ride are always open, so a new visitor can try both (`openToEveryone` in `lib/settings.ts`).
- A missed word goes into My words, and leaves after two right answers in a row.

## How DesiLingo sounds: young, not uncle

A line can be casual and still sound like the 90s.

| You mean | Sounds like an uncle | Sounds like now |
| --- | --- | --- |
| I'm heading out | njaan purathu povaa | iranguvaa |
| Where are you going? | nee evide pokunnu? | engottaa? |
| Okay, done | sheri, angane aavatte | sheri |
| That's great | valare nannaayi | poli |

- **Match the person.** Full Gen Z with friends. Casual but polite with a driver, a shopkeeper or a friend's mother.
- **Mix English the way they do.** Bro, set and scene are never mistakes.
- **One slang word per line at most.** More sounds like an advert trying to be young.

## What it's built with

| Job | Tool |
| --- | --- |
| Web app and server | Next.js on Vercel |
| Runs the conversation | Sarvam 105B, using `prompts/ooru-prompt.md`. Gemini is the backup. One setting in `lib/settings.ts` swaps them |
| Hears the learner | Sarvam Saaras |
| Speaks | Sarvam Bulbul |
| Progress | Saved in the browser |

The hackathon needs at least one Sarvam product, and this uses two. Judges also score how deeply Sarvam is used, so the model sits behind one function and can be switched to Sarvam 105B later.

## Quality

| Area | Requirement |
| --- | --- |
| Speed | The reply starts within 2 to 3 seconds of the learner stopping. Measure it |
| AI fails | Show "Try again". The call isn't lost and patience doesn't drop |
| Privacy | Ask before using the mic. Don't store recordings. Say that speech goes to Sarvam and the words to Google |
| Security | Keys on the server, a limit on calls per visitor, short limits on input length |
| Safety | No sexual, violent or hateful scenes, and no real named people |
| Access | Works on a laptop and a phone browser, by keyboard, in light and dark |

## Risks

| Risk | What we do |
| --- | --- |
| The AI marks a good answer wrong because it isn't the line in the course | The prompt says there's never one correct sentence. When unsure, it picks `natural` |
| One-word answers are hard to recognise | Test ten of them in task 2, before building on it |
| Saaras tidies street speech into textbook speech | Use verbatim mode. If it still happens, stop marking lines "textbook" |
| The voice sounds wrong in Malayalam | Compare voices in task 2 and pick by ear |
| Hands-free listening isn't reliable | Add a "tap to talk" button |
| Running out of time | Tasks 1 to 7 already make a demo. Drop from the end of `docs/TASKS.md` |
