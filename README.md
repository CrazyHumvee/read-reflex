# Read Reflex

An offline reading trainer for a teen reader and a coach. It builds accurate, automatic reading of words, sentences and on-screen game instructions. It is an installable web app (PWA). Everything stays on the device.

## Run it

```
npm install
npm run dev        # http://localhost:5173
npm test           # unit + storage tests
npm run build      # content pack + typecheck + production build in dist/
npm run preview    # serve the production build
```

`npm run build` regenerates `src/content/packs/core.json` from the files in `content/`.

## Put it on a phone

The phone needs to load the app once over HTTPS. After that it works offline.

1. Host `dist/` on any static host (GitHub Pages, Netlify, Cloudflare Pages). The build uses relative paths, so a sub-folder URL works.
2. Open the URL on the phone.
3. Android Chrome: menu → **Add to Home screen** / **Install app**. iPhone Safari: Share → **Add to Home Screen**.

Data lives in that phone's browser storage. Use **Settings → Back up** before switching phones or clearing browser data, then **Restore from backup** on the new phone.

## What is in it

| Exercise | What happens | What is scored |
|---|---|---|
| Words and phrases | Learner reads aloud; coach marks Smooth / Hesitant / Needs review | First-attempt correct and smooth, new vs review items |
| Repeated reading | Timed read, coach feedback, up to 3 reads, questions, coach comfort rating | First-read accuracy, practice gain (labelled as such), questions |
| Quick sentences | Sentence shown for a computed time, then a meaning question; "Couldn't finish" and untimed reread | Timed accuracy, unfinished count |
| Spot the instruction | Game-style screens across 15 task families; tap or hold controls to reach a goal | Solved first try without hints; median time; held-out scenes separately |
| Fresh read check | 60-second oral read of an unseen passage, questions, optional coach notes, one unseen scene | Correct words per minute, accuracy, questions |

Routines: Standard (5/10/5/5/5 min), Text-awareness (3/7/5/10/5), Quick (3/3/4), single drills, and a 12-minute starting check that sets initial levels.

## Content

| | Count |
|---|---|
| Words and phrases | 402 |
| Practice passages | 50 |
| Sentences | 300 |
| Practice scenes | 127 |
| Fresh-read passages (held out) | 40 (10 per band) |
| Held-out scenes | 42 |

All content is original. Topics follow the reader's interests (hockey, football, skiing, e-bikes, sandbox building, battle royale, creature collecting, racing, VR, outdoors) without real game names or art.

### Editing content

Source files are in `content/`:

- `recognition.txt`: `## band N`, `@topic name`, one item per line.
- `sentences.txt`: `sentence | question | correct | wrong | wrong | wrong | type | optional explanation`.
- `passages-practice*.txt` and `passages-assessment*.txt`: `=== band N | topic | Title`, paragraphs separated by blank lines, questions as `? prompt | correct | wrong | wrong | wrong | type`.
- `functional/*.ts`: game scenes written with the `task({...})` helper in `src/content/authoring/functional-dsl.ts`.

Always write the correct answer first. The app shuffles choices.

Run `npm run content:check` after editing. It fails on schema errors, duplicates, fresh-read passages with numerals or under 170 words, fresh-read passages too similar to practice text, and held-out scenes that repeat practice instructions. It warns when the correct answer is too often the longest choice.

Fresh-read passages are never shown in practice, and each one is used once per reader. When a band runs out, the app says so instead of reusing one.

## Code map

- `src/domain/`: pure logic with tests (timing, scoring, adaptation, scheduling, session engine, scene evaluation).
- `src/content/`: schemas, validator, authoring parsers, generated pack.
- `src/storage/`: IndexedDB repository with atomic, idempotent trial writes.
- `src/ui/`: React screens, exercises and the scene renderer.
- `scripts/`: content build and icon generator.

## Design rules

- Accuracy before speed. No speed-reading claims and no diagnosis.
- No streaks, penalties, leaderboards or combined scores. Finishing a session never depends on score.
- Only scored first attempts count. Hints, retries, untimed rereads and warm-ups are kept but excluded.
- Raw counts are shown next to percentages. A trend line needs three comparable checks.
- Offline and local-only. No accounts, analytics or network calls.

## Deviations from the original spec

- Built as a PWA (React + Vite + IndexedDB) instead of React Native/Expo, so it installs on any phone from one URL with no app-store step.
- Coach mode only for now. Solo mode (self-rated reading, no oral checks) is a later step.
- Block runs are stored inside the session record rather than in a separate table.
- Sentence exposure uses `requestAnimationFrame` timestamps. A trial whose measured exposure misses the plan by more than max(250 ms, 10%) is saved but marked invalid.
- Timed reads faster than 400 correct words per minute are rejected as a timing mistake.

See `docs/QA.md` for the manual test checklist.
