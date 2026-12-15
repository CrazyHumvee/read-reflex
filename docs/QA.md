# Manual QA checklist

Run on each target phone after installing from the hosted URL.

## Install and offline

- [ ] App installs to the home screen and opens full-screen.
- [ ] With airplane mode on, the installed app opens and a full session runs.
- [ ] Rotating the phone mid-exercise does not lose progress.

## Onboarding

- [ ] New install goes to setup. Solo mode is shown as "Coming later" and cannot be picked.
- [ ] Skipping the starting check sets every level to band 1 and goes to Home.
- [ ] The starting check runs words (12), sentences (10, untimed), scenes (5 unseen), one-minute read, then shows starting levels.

## Session runner

- [ ] Pause stops both progress bars; Resume continues from the same item.
- [ ] Switching apps during a timed sentence pauses the session; the interrupted sentence is replaced, not scored.
- [ ] Switching apps during the one-minute read marks that passage used and offers a new one.
- [ ] "Save and continue later" returns Home with "Continue paused session"; continuing resumes the same block.
- [ ] "End session" keeps completed work and marks remaining blocks skipped.
- [ ] A session after a 14-day gap is labelled warm-up.

## Exercises

- [ ] Words: Needs review → correction step → item returns 3–8 items later, at most twice.
- [ ] Repeated reading: Start/Stop timer, error counter, "Stopped before the end" needs a last-word tap, a 3-second timing is rejected, read 2 shows practice gain.
- [ ] Sentences: sentence disappears after the shown time; "Couldn't finish" leads to an untimed reread that is not scored.
- [ ] Scenes: wrong tap shows "That didn't work"; hint 1 is generic, hint 2 highlights the instruction; "Show me the answer" outlines the right controls; hold controls show a fill bar on every control.
- [ ] Fresh read: beep and vibration at 60 s; tapping a word sets the last word; 120 attempted with 3 errors shows 117 words/min and 97.5%.

## Progress and settings

- [ ] One or two checks show dots only with the "trend appears after 3" note; three or more show a line.
- [ ] Coach override of a band shows "Coach override active"; Restore automatic clears it.
- [ ] Backup JSON opens the share sheet (or downloads); Restore on a fresh install brings back sessions and levels.
- [ ] Items CSV and Reading CSV open in a spreadsheet.
- [ ] Delete all data requires typing DELETE and returns to setup.
- [ ] Large text, high contrast, light theme and reduced motion all apply immediately.
