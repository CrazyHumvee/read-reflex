import { Screen } from '../components/Screen';

export function HelpScreen() {
  return (
    <Screen title="Coach guide" back={{ name: 'home' }}>
      <article className="stack prose">
        <details className="card" open>
          <summary>What this app is for</summary>
          <p>
            Read Reflex trains reading to be <strong>accurate first, then automatic</strong>: words recognised without sounding out, sentences understood in one
            pass, and on-screen instructions noticed and used. Speed comes from accuracy and practice — the app never pushes speed at the cost of
            understanding.
          </p>
          <p>Aim for about 30 minutes, 3–5 times a week. Short, regular sessions beat long, rare ones. Missing days is fine; there are no streaks.</p>
        </details>

        <details className="card">
          <summary>Your role as coach</summary>
          <ul>
            <li>Sit beside the reader and listen. Keep feedback brief and specific: “That was smooth” beats “Great job!!”.</li>
            <li>Mark honestly. The levels adjust from your marks, so generous marking makes things too hard.</li>
            <li>Correct errors by saying the word, then have the reader reread it accurately. No lectures.</li>
            <li>If the reader is tired or frustrated, pause or end the session. Everything done so far is saved.</li>
          </ul>
        </details>

        <details className="card">
          <summary>Words and phrases: how to mark</summary>
          <ul>
            <li>
              <strong>Smooth</strong>: correct and easy, no visible effort.
            </li>
            <li>
              <strong>Hesitant</strong>: correct, but slow, sounded out, or self-corrected.
            </li>
            <li>
              <strong>Needs review</strong>: wrong, skipped, or you had to help. Say it correctly, they reread it, and it comes back later.
            </li>
          </ul>
        </details>

        <details className="card">
          <summary>Counting errors when reading aloud</summary>
          <p>Count as an error:</p>
          <ul>
            <li>A word read wrong and not fixed within about 3 seconds</li>
            <li>A skipped word</li>
            <li>A word you had to say (wait about 3 seconds before helping)</li>
          </ul>
          <p>Not errors: self-corrections, repeating a word, accent or dialect, small hesitations. Count inserted extra words separately in your head — they are not scored.</p>
          <p>
            On the one-minute fresh read, tap Start on the first spoken word. When it beeps, tap the last word read. The app works out correct words per
            minute and accuracy. Checks are always on passages never seen before, so they show real reading, not memory.
          </p>
        </details>

        <details className="card">
          <summary>Reading the numbers</summary>
          <ul>
            <li>Accuracy matters most. Around 95% or higher on fresh text means reading is generally accurate at that level.</li>
            <li>One check can swing 10–15 words per minute from day to day. Look at the trend over several weeks, which appears after three checks.</li>
            <li>Practice-read gains on a repeated passage are expected and show the practice is working; they are not the same as fresh reading.</li>
            <li>“New-scene checks” use game-style screens the reader has never seen, to show whether the habit of reading on-screen text carries over.</li>
          </ul>
        </details>

        <details className="card">
          <summary>When to seek more support</summary>
          <p>This app is practice, not a test, and it does not diagnose anything. Talk to the school, a teacher, or a reading specialist if:</p>
          <ul>
            <li>Accuracy on fresh passages stays below about 90% after several weeks of regular practice.</li>
            <li>Many common short words are still read incorrectly or sounded out letter by letter.</li>
            <li>Reading causes headaches, eye strain, losing the line, or strong avoidance or distress.</li>
            <li>Understanding is much weaker than you would expect from how well the words are read, or the opposite.</li>
            <li>There is no improvement after 6–8 weeks of consistent sessions.</li>
          </ul>
          <p>Bring the CSV export (Settings → Your data) to show what has been practised.</p>
        </details>

        <details className="card">
          <summary>Privacy</summary>
          <p>
            Everything is stored on this device only. There are no accounts, ads, analytics or tracking, and the app works offline. Clearing browser data or
            uninstalling deletes the data, so make a backup from Settings first. A backup file can be restored on another phone.
          </p>
        </details>
      </article>
    </Screen>
  );
}
