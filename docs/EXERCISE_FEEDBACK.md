# Exercise feedback

After the final block of an atomic exercise sequence, the whole feedback screen accepts swipes, including its header, footer and empty margins. Pause, settings and other controls retain their normal taps. The single actual exercise card follows the gesture and its last scene stays visible. Intermediate blocks retain their existing automatic continuation and next-block preview.

| Gesture | Visible response | Saved meaning |
|---|---|---|
| Left | 💩 | Meh, a rejection for the current workout phase |
| Right | ❤️ | Love, a Keep for this slot |
| Up | 🥱 | Too easy, a rejection for this phase and evidence for a higher level |
| Down | 💀 | Too hard, evidence for a lower level with no score penalty |

Both difficulty responses remove Keeps for the declined movement and inform the fitness profile. Opening settings pauses the rest and releases the feedback gesture, so swipes on the settings screen cannot rate an exercise.

The workout screen follows the pointer in both axes. A 12 dp/pixel centre dead zone and 20% axis hysteresis keep the preview stable near diagonals. Crossing back through the centre or directly to the opposite side changes the preview.

Releasing at or beyond 36% of the shorter window edge confirms once. A 390 × 844 window and its 844 × 390 rotation both need 140.4 dp/pixels of travel along the chosen axis. Short drags return without a response. The automatic timeout animation keeps its width-based horizontal path.

Direction hints appear during a deliberate drag. Every 4.2 seconds a 40 dp/pixel leftward pull, brief hold and spring back demonstrates the gesture. It reveals 💩 briefly without recording feedback. Grabbing it transfers the current position to the finger.

Touching and holding pauses the rest clock, including a stationary hold. Releasing resumes only if it was running and the user has not manually paused it. The separate pause control remains available. Backgrounding cancels direct manipulation and leaves the saved rest paused. Reduced-motion settings suppress instructional and confirmation movement without removing the feedback actions.

Reversing the drag shrinks the old choice and grows the new one. Confirming saves the response and freezes the clock before the [Stamp animation](FEEDBACK_MOTION.md). The last exercise frame stays underneath the transition. Unanswered rest displays “N seconds to meh”. Timeout pulls the card left and runs the same confirmation for Meh. A manually chosen response never also receives the default response.

Backgrounding interrupts the transition without advancing a hidden workout. The saved response, frozen frame and remaining time survive. On reopen, an accepted response resumes confirmation without starting another rest clock.

Pending feedback survives a cold reopen and workout-setting changes. Explicitly ending a session retains an already chosen response, but does not invent one when no response was given. Finalized decisions are recorded once for the whole sequence, alongside existing session history. The additive pending field falls back to the old `PendingRestKept` / `pendingRestKept` flag for existing saved workouts.

The four responses also have screen-reader actions. Web keyboard users can focus the card and use arrow keys, or use the accessible response buttons. Visible emoji labels have descriptive accessible names.

Android and web use `web/tests/fixtures/exercise-feedback-cases.json` to check gesture behavior. Tests cover reversals, diagonal hysteresis, thresholds, undo, restored pending feedback, exact outcome history and the different score effects of each response.

Native UI verification also requires repeated cold launches into a saved paused rest, real pause/settings taps, swipes from outside the media card, reversal, and a stationary hold. Check both the saved outcome and the visible screen. An ANR dialog or a crashing emulator system process invalidates the run: never dismiss it automatically and count the subsequent interaction as a pass. Use a stable isolated emulator and repeat the checks; emulator results do not imply a phone installation.

When moving from feedback to the next exercise, check the transition with two visually distinct videos. The new title must never appear above the previous demonstration. Android keeps the loading cover in place until the current player updates its texture, including on a paused seek. The web cover appears immediately and fades away once the new clip can play. Verify that a late event from an earlier video cannot uncover the new one.
