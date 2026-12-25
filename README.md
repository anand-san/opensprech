# OpenSprech

**Say it wrong here. Get it right out there.**

OpenSprech is for people who live in Germany, or are about to, and know more German than they dare to speak. You call the landlord, the doctor or the Bürgeramt, out loud, and something goes wrong, as it does. Afterwards you see what to fix, and you keep practising it until it's fixed.

**[Try it](https://opensprech.sandilya.dev)**: the first conversation is free and needs no account.

![A live call about a cold heating: what the property manager says is on the screen, and what you said above it](docs/images/call.png)

- **Live calls with natural voices.** 114 scenes, from the landlord to the first date, your own upcoming appointment, or a surprise. People wait while you look for a word, you can interrupt them, and some stories go on in a second conversation.
- **A learning plan in a minute.** Say what's coming up, answer a few questions, and get three conversations picked for you. The next ones follow how it felt and what went wrong.
- **A few corrections worth remembering.** Each one quotes what you said, gives the reason in your language and lets you say it again, first with and then without looking. A second check throws out corrections of German that was fine.
- **Mistakes become practice.** They turn into cards that come back just before you'd forget them, and they decide what you drill next.
- **Better than last time.** When you get something right that you got wrong in an earlier conversation, the review shows both. A plain rule decides that, not a model, and in doubt it says nothing.
- **Exam tasks** in the format of Goethe A1 to B2, telc B1 and the DTZ, answered with an honest range instead of a flattering score.
- **A sheet for the real thing:** your own sentences, put right, and what to say when it gets difficult.

| Your review                                                 | Words that come back                                  | On a phone                                  |
| ----------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------- |
| ![Corrections after a conversation](docs/images/review.png) | ![Words and mistakes as cards](docs/images/words.png) | ![Today, on a phone](docs/images/phone.png) |

[PRODUCT.md](PRODUCT.md) says what it is for and what it will never do: no streaks, no guilt.

## Run it

You need Node 24.22 or newer and a free Cloudflare account, because the AI models run there, also in development. Nothing has to be configured.

```bash
npm ci
npx cf login
npm run dev
```

Sign in with any email address and read the code at `/api/dev/sign-in-code?email=…`. That's enough for conversations in turns with your device's voice, reviews, cards, drills and exams. Live calls need a [Vapi](https://vapi.ai) account and cost about 7 US cents a minute: see [Live calls](docs/setup.md#live-calls).

To see it without any account, with scripted answers instead of AI:

```bash
PW_TEST=1 npm run dev
```

## How it's built

One Cloudflare Worker serves a React app and a Hono API, with D1 as the database. Live calls run on Vapi. For everything else you pick any model with an OpenAI-compatible API, or leave it to Workers AI, which is free up to a daily limit. Drills are plain code, not AI, so they're instant and always right.

- [AGENTS.md](AGENTS.md): how the code is organised and how to change it, for people and for coding agents
- [docs/setup.md](docs/setup.md): how to put your own copy online
- [CONTRIBUTING.md](CONTRIBUTING.md): how to help, including without writing code

## Licence

[AGPL-3.0](LICENSE). You can use, change and host OpenSprech. If you offer a changed version to others, share its source too. Please give your version a name of its own.

OpenSprech isn't connected to the Goethe-Institut, telc or BAMF. All exam tasks are our own.
