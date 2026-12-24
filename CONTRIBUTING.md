# Helping with OpenSprech

**You speak German?** The most useful thing you can report is a bad correction: something OpenSprech called wrong that is right, or a mistake it missed. Use the "German mistake" form. No code needed.

**You're learning German?** Tell us about a conversation in Germany that went wrong because nobody had prepared you for it. The best scenes come from those.

**You write code?**

1. For anything bigger than a small fix, open an issue first, so nobody works on something that won't fit.
2. [AGENTS.md](AGENTS.md) says how things are done here.
3. Before you open a pull request, run `npm run check && npm test && npm run build && npm run e2e` (once before: `npx playwright install chromium`). None of it needs an account or costs anything.
4. New German forms need a test. If you change a prompt, run `npm run quality` before and after and put both results in the pull request.

What doesn't fit: streaks, points, ads, and scores that sound more certain than they are.

Leave out personal data when you report something, above all real letters and other people's names. Be kind. People here are learning a language in public.

Contributions are under the project's licence, AGPL-3.0.
