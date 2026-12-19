# Prompt for setting up Read Reflex on another machine

Paste everything below the line into a Claude Code session on the new machine.

---

Set up my project "Read Reflex" on this machine so I can keep developing it.

- Repo (public): https://github.com/CrazyHumvee/read-reflex
- Live app: https://crazyhumvee.github.io/read-reflex/
- It is an offline reading trainer PWA: Vite + React 19 + TypeScript, IndexedDB via `idb`, vitest tests. Every push to `main` runs tests, builds and deploys to GitHub Pages through `.github/workflows/deploy.yml`.

Do this:

1. Check that `git` and Node.js 24 (or at least 22) with npm are installed. If one is missing, tell me the install command for this OS and wait.
2. Clone the repo into a sensible projects folder (ask me if there is no obvious one) and `cd` into it.
3. Run `npm ci`.
4. Run `npm test` (expect 63 passing) and `npm run build` (content pack, typecheck, production build). Report any failure with the first error line.
5. Start the dev server with `npm run dev` and give me the local URL.
6. Check `gh auth status`. If the GitHub CLI is missing or not logged in, tell me to run `gh auth login --web --git-protocol https` myself, so I can push changes later.
7. Read `README.md` and `docs/QA.md`, then give me a short summary of how the project is laid out and how to edit content.

Rules for this project:

- No code comments of any kind. Names, types and tests carry the meaning.
- Keep it teen-appropriate, accuracy first, no streaks, leaderboards or combined scores, fully offline with no analytics. All content original, no real game names.
- Run `npm run content:check` after editing anything in `content/`.
- Don't push to `main` unless I ask: a push publishes the live app.
