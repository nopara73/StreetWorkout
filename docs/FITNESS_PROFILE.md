# Homepage fitness profile

Android and web show ten abilities on a fixed three-ring radar. From the top,
clockwise, the axes are cardio, strength, muscle endurance, flexibility,
agility, balance, coordination, power, reaction and speed. The rings mark
levels 1, 2 and 3 at one third, two thirds and the full radius. Fractional
estimates sit between rings. A level of 1.5 is always halfway to the edge.

A green dot marks an estimated value. A dashed spoke and hollow outer marker
mean the ability is unknown. The internal zero for that axis places the shape
at the centre and never appears as an ability level.

Tap an axis or its label to inspect the estimate, best-fitting levels and
contributing movements. Each row shows the exercise rating, latest response
and levels that response supports. The details distinguish no evidence from
evidence that fits all three levels. Labels retain 48dp or 48 CSS pixel
targets, accessible names and keyboard focus. Inspection leaves workout
state and exercise selection alone.

## Moving from five levels to three

| Previous levels | Current level |
| --- | --- |
| 1 | 1 |
| 2, 3 | 2 |
| 4, 5 | 3 |

The [catalog](../tools/ExerciseFitnessCeilingScores.json) maps each explicitly
reviewed level independently and removes duplicates. For instance, `[2,3]`
becomes `[2]` and `[3,4,5]` becomes `[2,3]`. The mapping keeps minimum demand
separate from the next tier. It preserves training claims, movements, block
timing and physical restrictions. Reaction cue **timing** has an independent
five-step setting.

The [coverage check](catalog-audit/acsm-fitness-ceiling-gaps.md) requires at
least seven distinct selectable movements in each of the 30 combinations.
It uses the current workout catalog and the ratings for the cues the workout
can present. A complete sequence counts only when each member explicitly
trains the ability at the target level. Each `SessionMovementId` counts once
in a combination. The five-choice rule for individual workout slots remains
a separate requirement.

## Difficulty evidence

1. Read the latest love, too easy or too hard response for each movement from
   history and the active workout, including interrupted sessions. Ties use
   session ID and then recorded order. Only the atomic selection root votes.
   Meh, timeouts, pending gestures and Keeps alone add no evidence.
2. Only reviewed training claims contribute. Love and too hard use the
   strongest trained axes, including ties at the highest listed level.
   Too easy uses all trained axes. A newer response to an alias replaces the
   earlier response even if the alias supplies fewer claims.
3. Love supports the listed levels. Too easy supports levels above the maximum
   and saturates at 3. Too hard supports levels below the minimum and saturates
   at 1. For a movement rated `[1,2,3]`, love alone leaves the estimate unknown.
4. To find the training zone, test each of 1, 2 and 3. Each movement adds the
   squared distance to its nearest supported level. All levels with the least
   total loss belong to the zone. An empty or three-way tied result is unknown.
   A zone of `[1,3]` leaves a gap at 2.
5. To draw the chart, minimize the same loss over the continuous interval
   from 1 to 3. Omit full-range responses, which offer no preference. Average
   equal minima. Three loves at 2 and an easy at 2 produce a plotted 2.25
   while the selection zone remains `[2]`. Details show up to two decimals,
   adding an ellipsis when further digits remain.

These values estimate the challenge of the feedback a person has given.
They cannot measure the resistance a person applied or their performance.

## Saved workouts and completion

Evidence version 5 identifies three-level snapshots. At activation the app
captures a baseline. At final feedback it freezes the final estimates. The
completion screen compares only matching current-version snapshots, rounded
to one decimal. A session already in progress keeps its old baseline until
completion, when the app suppresses the comparison. This applies even if
every old number happens to be at most 3.

The homepage recomputes estimates from recorded decisions without rewriting
history. An upgrade leaves unfinished plans, current sets, elapsed work,
scores, Keeps and recovery intact.

## Exercise selection

A known trained axis matches when any explicitly rated level overlaps its
zone. Every member of a sequence must qualify. If all of a movement's trained
axes are unknown, selection can explore it. An unknown axis cannot override
a mismatch on all assessed trained axes. Work without training claims must
match every known zone. A completely unknown profile starts with ordinary
selection.

The rule applies to new plans, shuffles, balancing replacements and unperformed
parts of explicit edits. Existing settings, coverage, Light and recovery rules
still apply. A later too-easy or too-hard response removes the family's Keeps.
A later love can earn a Keep again. If no eligible complete lineup fits,
preparation leaves the saved state intact and explains the shortage.

## Historical catalog diagnostics

The following admission notes retain their original five-level scores for
traceability. The ratings above and the generated report use the current scale.

Revision 90 contains 906 records. It adds 11 reviewed physical movements and
five stop-only reaction protocols; all 890 previous records and assessments are
unchanged. Every reviewed training cell on these additions is a singleton.
Other characteristics carry an explicit minimum rating of 1 with their
training-characteristic verdict set to false; no exercise rating is empty.

| New exercise | Precise strongest profile contributions |
| --- | --- |
| Straight-leg cartwheels | coordination 3 |
| One-arm cartwheels | coordination 4 |
| Side aerials | coordination 5 |
| Straight-leg firefly hold | flexibility 3; balance 3; coordination 3 |
| Eight-angle hold | strength 3; balance 3; coordination 3 |
| Freestanding forearm stand hold | balance 4 |
| Floor 90-degree handstand push-ups | strength 5 |
| Kneeling full pigeon hold | flexibility 4 |
| Feet-to-head handstand scorpion hold | flexibility 5 |
| Aztec push-ups | power 5 |
| Superman push-ups | power 4 |
| Straight punch, knee lift, arm raise, front kick and crouching reach stops | reaction 2, five distinct existing physical families |

Full ten-characteristic assessments, original sources, exact media hashes,
observed mechanics and rejected footage are in the
[admission audit](catalog-audit/precise-admissions-2026-10-23.json).
The [workout gallery](catalog-audit/evidence/2026-10-23/precise-admissions/gallery.html)
distinguishes actual workout stills from separately played supporting movies.
Its isolated synthetic fixtures never touch phone data.

These remain provisional NM task categories, not physiological measurements or
proof that a hearted movement was performed successfully. Physical additions
prescribe quality attempts, brief holds or fresh explosive efforts with recovery
inside 45 seconds. They do not infer a duration-dependent endurance grade.
Previously assessed ranges remain intact.

Stop-only trials prepare one known action at the end of a predictable 3, 2, 1.
An occasional unpredictable STOP cancels it. This separates inhibition from
unpredictable initiation and response choice; it claims reaction 2 only.
The [anticipated-response inhibition research](https://pmc.ncbi.nlm.nih.gov/articles/PMC9170665/)
supports that task distinction, not the validity of NM's whole-body adaptation
or its numeric tier. No latency or accuracy is measured. Each protocol retains
its source's movement identity and complete side requirements.

Revision 91 adds the straight-arm straddle press to handstand while retaining
all 906 previous exercises and assessments unchanged. It contributes strength 4,
balance 4 and coordination 4, increasing each of these sparse contributor sets
from two to three movements. It requires floor access and excludes Hard Floor.
The [admission audit](catalog-audit/ability-admissions-2026-10-23.json)
records all ten characteristic claims, original footage, equipment and anatomy.
The [workout review](catalog-audit/evidence/2026-10-23/ability-admissions/gallery.html)
covers the final packaged media and timer phases. Unfinished older workouts
retain their original catalog; the press becomes available to new workouts.
An elevated one-arm flag candidate was deferred: its complete mirrored pair
needs two blocks in one primary slot and cannot fit a new 15-minute whole-body
lineup. Secondary muscle claims cannot turn it into a two-primary-slot sequence.
No side, anatomy or scheduling rule was weakened to admit it.

The historical single-level contributor diagnostic is retained in the
[report](catalog-audit/acsm-fitness-ceiling-gaps.md). The current chart also
uses ranges and difficulty responses.

## Candidate ordering

Within the eligible pool, the existing planner compares Light, contextual Keep preference, refusals, recovery, saved score, equipment and muscle coverage. Fitness determines eligibility. The solver breaks ties with one draw per movement family and a draw per variant within that family. The same rating dependency reaches Android, web and the web preparation worker.
