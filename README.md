# <img src="tools/branding/street-workout.svg" alt="" width="46" height="46" align="center"> Street Workout

**A whole-body workout for exactly the time you have.**

Choose how much time you have. Street Workout builds a session around the
space and equipment you have, then shows one movement at a time. Keep your
favorites or swap an exercise. Your choices shape the next workout.

[**Start a workout**](https://nopara73.github.io/StreetWorkout/) ·
[Exercise catalog](EXERCISE_CATALOG.md) · [How it works](#how-it-works) · [Android setup](#build-and-verify)

No account or equipment is required. Progress stays on your device. The
Android app runs offline on Android 7.0 (API 24) and newer. The web app saves
your workouts in the current browser.

Existing users can keep their unfinished workouts, history, scores and Keeps.
See [how updates and old links work](docs/BRANDING.md).

Created by [Ádám Ficsór (nopara73)](https://adamficsor.com/).

## How it works

Street Workout varies the exercises within a consistent whole-body plan.

### Duration changes anatomical resolution

The catalog uses 30 canonical muscle groups. Street Workout explicitly rolls those leaves
up into seven complete anatomical partitions containing 3, 5, 7, 10, 15, 20,
or 30 workout groups. Every canonical leaf belongs to exactly one group at each
resolution.

Every one of these 90 groups and subgroups requires at least ten distinct approved
session movements globally, including historical fine slots. Count complete atomic
sequences that individually fit their duration and one supported physical setup,
before whole-lineup reservations or personal ranking. Sides, sets, directions and
aliases count once. The native tests, web tests and production build reject any
remaining shortage; existing contextual availability floors remain separate.

Application planning checks complete-workout feasibility after physical settings
and the personal training zone. For a partially assessed profile with reviewed
training claims, fewer than five alternatives must not block a complete eligible
workout: the planner proves a full atomic lineup without relaxing any rating.
Wholly unknown and fully assessed profiles retain the five-choice preflight.
The independent catalog and explicit variety audits still require five distinct
movement families; partial-profile shortages remain visible there. These checks
also cover added slots and explicit edits. Saved workouts retain their progress
on reopen. The [post-filter review](docs/catalog-audit/post-filter-variety-review-2026-10-31.json)
records the demonstrations and ratings used at the time. The
[training review](docs/ACSM_FITNESS_CEILING_SCORING.md#revision-116-demonstration-review)
explains the five changes for new workouts.

Choosing a shorter session therefore coarsens the body map instead of cutting
the end off a longer routine. The default 5-minute partition has five broad
targets; the 30-minute partition addresses all 30 leaves individually. Selected exercise
sequences are grouped by physical setup before muscular demand: finish work at a
station before moving to another, and group floor-contact work within each visit.
Wall, mirror, elevation, locomotion space and soft-surface requirements all count.
Each equipment combination forms a contiguous group, including equipment-free
work. Within each, locomotion stays together with separate Room and Field
subgroups; stationary work has its own section. Compatible surfaces can share a
station within the same equipment/travel group. Within equivalent setups, demand
`0`, then `2`, then `1` precedes the existing anatomical order. See
[`docs/SETUP_ORDER.md`](docs/SETUP_ORDER.md).

The supported workout durations are 3, 5, 7, 10, 15, 20, 30, 45, 60, and 90
minutes. Durations above 30 begin with the 30-group resolution and spend the
remaining time according to the expansion rules below.

Every new workout keeps the complete anatomical partition for its duration.
Rejecting exercises changes movement choices, not the muscle-group structure.
Below 30 minutes, a non-sided multidirectional movement may use its first reviewed
direction as one complete 45-second block. At 30 minutes and above, directional
movements retain both directions. Exercises that require separate side or stance
blocks can use up to 30% of a new workout's blocks, rounded down. All blocks in
the selected sequence and any repeated sets count toward the limit. A reviewed
movement may cover multiple anatomical slots when it qualifies for each, leaving
room for a full side sequence in a shorter workout. Saved unfinished workouts
keep their original plans. If shortening a workout leaves its completed and
current selections above the new limit, those selections stay intact and the
remaining time uses exercises without separate side blocks.

### An exercise must genuinely train its target

An exercise is eligible for a group when its reviewed primary or meaningful
secondary training includes a muscle in that group. The group offers alternative
targets: one exercise need not train half its anatomical subdivisions. Primary
ownership and wider genuine coverage remain ranking preferences after scores,
Light, recovery and the other priorities below. Anatomy is never broadened to
make an exercise eligible.

### The lineup is solved as one constrained assignment

Street Workout does not select each round independently. It solves the complete lineup as
a maximum-weight atomic assignment between workout groups and eligible exercise
sequences. Most sequences occupy one base group. A sequence whose consecutive
blocks genuinely have primary muscles in different workout groups may occupy all
of those groups together, provided its complete sequence meaningfully covers
each claimed group and fits the exact workout duration.
Catalog records that are merely repetition, hold, or naming variants of the
same demonstrated movement share an explicit `sessionMovementId`; only one of
those aliases may occupy the base lineup. Every block of a selected sequence
remains adjacent even when that shifts the otherwise mass-ordered muscle-group
schedule. Extra side or direction blocks with the same primary muscle consume
time but do not pretend to fill another muscle slot. The strict reviewed identity families
live in `tools/ExerciseSessionMovements.psd1`, and generation plus deployment
audits reject missing, overlapping, or anatomically inconsistent mappings.

The optimizer considers these priorities in order.

1. Preserve a valid in-progress lineup when restoring a workout.
2. In Light mode, maximize complete demand-`0` sequences.
3. Honor temporary family exclusions made by shuffling this workout.
4. Prefer families whose latest difficulty response is neither too easy nor too hard.
5. Minimize the sum of **phase downvotes × scheduled blocks** across movements.
6. Retain contextual Keeps unless their primary muscle is still recovering.
7. When the fitness zone restricts the pool, prefer work outside recovery.
8. Give a fresh hard Keep or suitable highest-scoring fresh hard exercise a
   hard-work opportunity.
9. Prefer better saved scores.
10. Apply the remaining recovery and fresh-hard rotation preferences, then
    prefer the longest-rested primary muscle.
11. Preserve a valid existing selection when the higher priorities tie.
12. Apply the soft available-equipment preference for Wall and Mirror.
13. Prefer primary ownership and then wider coverage of the target group.
14. Break ties in favor of movements rejected longer ago in this phase.
15. Randomize otherwise equivalent choices.

The priority weights are constructed so that all lower priorities combined
cannot outweigh a higher one. Global assignment also prevents an early greedy
choice from consuming the only exercise capable of filling a later group.

### Personalization stays inside anatomical guardrails

At the final rest, the card shows the exercise you just finished. Swipe
anywhere away from the controls to rate the whole sequence. On the web, the
arrow keys work when the card has focus.

| Swipe | Response | What changes |
| --- | --- | --- |
| Right | Love it | Saves a Keep for the sequence in this workout slot. |
| Left | Meh | Gives the movement one downvote in the current phase. |
| Up | Too easy | Records difficulty, removes the family's Keeps and gives one downvote in this phase. |
| Down | Too hard | Records difficulty and removes the family's Keeps without a downvote. |

If the timer runs out, the app records **Meh**. A downvote subtracts one point
in the phase where it happens. Blocks 1–15 are **warmup**, blocks 16–45 are
**peak performance**, and blocks 46 onward are **fatigued**. The other phases
and the individual exercises' catalog scores stay unchanged.
Every downvote counts equally from the first one. Votes on aliases of a
movement count together in the same phase. A two-block exercise with one
downvote has the same cost as a one-block exercise with two downvotes.
Extra sets count for the time they take. Covering several anatomical slots
with the same blocks does not multiply their cost. Shuffle and Next both
count. Intermediate rests carry no vote.

The [fitness profile](docs/FITNESS_PROFILE.md) shows ten abilities on three
rings. The chart keeps fractional estimates, so each new response can move an
axis. The planner uses the whole levels that best fit the feedback. Saved
responses are evaluated on the current scale when the profile is read.

Each exercise has ten explicit nonempty level sets from 1 through 3.
Every member of a complete sequence must meet the fitness-zone rules.
Reviewed training-characteristic flags keep an inactive minimum-1 demand rating
from qualifying a hard movement through an unrelated low user characteristic.
Work with no claimed fitness-training characteristic must match every known zone;
its minimum-1 ratings do not grant an exemption at higher user levels.
Missing user evidence is distinct from a mismatch: an exercise whose genuine
training characteristics are all unassessed is available for exploration. If
any trained characteristic is assessed, the existing known-axis overlap rule
applies; an unknown trained axis cannot bypass a known mismatch. Zero-claim work
retains the separate minimum-only rule. Exercise ratings and profile evidence
are never filled, changed or inferred merely to complete a workout.

Before a new preparation or explicit setup edit fails, the planner resolves
empty fine slots using existing broader anatomical groups. It first preserves
as much fine coverage as possible through complete sibling merges. Where
resolution boundaries cross, it repartitions unperformed coverage together
using an existing coarser resolution. Every required body area remains covered;
completed/current protected selections, sets and checkpoints stay fixed. The
normal solver verifies the entire atomic lineup and remaining time budget,
including when each original slot has candidates but they cannot fit together.
Cold reopening never runs this resolver. Truly incompatible assessed/physical
profiles still fail explicitly instead of changing ratings or physical settings.

Within the eligible pool, a movement's latest “too easy” or “too hard” response
deprioritizes its complete movement family. This reads existing history without
adding further score adjustments. Phase-local refusals also follow the physical
movement's aliases before any fitness profile exists. Light retains its dominant
demand-zero priority. Genuine post-filter catalogue shortages remain visible;
the planner does not admit easier or unrated work merely to fill a slot.

Shuffle, coverage consolidation, muscle balancing and extra-set allocation retain
movement-specific difficulty preferences. Extra sets use other available work
ahead of a mandatory difficulty mismatch whenever complete sequences can still
fill the selected duration. Personalization diagnostics must count the choices
remaining after both physical restrictions and the fitness-zone filter.

For new workouts and explicit duration edits, the planner checks feedback
against the complete schedule. For example, at seven minutes only one two-sided
pair fits. A saved calf exercise can give way to another choice to leave room
for both knee extensions. The calf exercise stays in the user's Keeps.
If the best schedule still includes a phase downvote or a difficulty mismatch,
the planner can merge complete sibling slots into an existing parent target.
The new plan must reduce difficulty-mismatched blocks or, at equal difficulty,
reduce the total downvote cost. Light coverage cannot decrease. Completed and
current selections stay fixed. Reopening never triggers this regrouping.

Modifier profiles share a logical slot, so a Keep made with Insect off remains
the Keep for that same slot with Insect on whenever the exercise is eligible.
When the duration changes anatomical resolution, Street Workout maps a Keep through the
kept sequence's primary canonical muscle into the corresponding slot at the new
resolution. A multi-block sequence still stores one preference at its anchor;
the other groups it covers cannot borrow that preference. Keeps survive Android
and web deployments while their exercise remains valid, but remain soft
preferences rather than locks. Downvotes do not follow anatomical slots or
duration resolutions at all: they follow the exercise sequence root and the
three execution phases.

At the start of every session, the global assignment evaluates anatomical Keeps
and the adjustment for the phase in which each candidate's final block is
actually scheduled after setup grouping and repeated-set allocation. Selection
and allocation are reconciled until that real phase assignment is stable; the
unrelated anatomical bucket order is never used as the final phase. A fresh hard
keep, or a fresh suitable hard exercise already in the highest available score
bucket for that phase, gets an opportunity ahead of a non-hard keep. During
recovery, an affected demand-`1` or demand-`2` keep loses only its current lineup
preference and remains saved. The planner can still use a
downvoted exercise when needed. Historical global scores
remain a read-only migration baseline because older releases did not record
truthful phase provenance. Version-22 slot-scoped downvotes are migrated from
their workout logs when possible and otherwise projected into the phase where
that slot would have executed.

Automatic Light follows accumulated completed regular work: one nominal minute
per completed block, summed across all sessions on each local date and capped
at 60 minutes per date. At 180 credited minutes across consecutive training
dates, the next workout requires Light. Thus 60-90 minutes daily means three
regular days; 30 minutes daily, including ten 3-minute sessions, means six.
Completed regular sessions with at least 85% of their planned blocks completed
receive their full planned duration as cadence credit. This applies retroactively:
53/60, 56/60, and 55/60 completed blocks count as three full hours, making Light
due. Below that threshold, and in interrupted or mixed-Light sessions, only
actual completed regular blocks count. Unstarted plans and all-skipped sessions
receive no credit. The daily 60-minute cap still applies. This tolerance changes
only cadence accounting, never the recorded work or muscle-recovery timestamps.
A completed Light workout resets the accumulation the following
local date, not immediately; a full no-training date also resets it. Required
Light is locked ON before and during the workout. On other days it remains
manually selectable. This is a scheduling heuristic, separate from the existing
18/36-hour muscle recovery, not a physiological fatigue measurement.

Tapping locked Light shows the animated message `rest, you must` without
changing the workout. This applies to both cadence and recovery-derived locks;
ordinary manual Light still toggles normally when neither lock applies.

Light is session-scoped: physical conditions and equipment remain remembered,
while yesterday's manual Light setting does not silently carry into the next
session. While OFF, the corner badge estimates remaining workouts at the
selected duration, updating after recorded work or duration changes. The badge
is hidden whenever Light is ON. Existing histories are reused without changing
scores, Keeps, or progress. See [the full cadence and legacy-data contract](docs/MUSCULAR_DEMAND_AUDIT.md).

Light is a selection priority, not a filter: it first maximizes all-demand-`0`
atomic sequences, then saved score, Keep, recovery, and equipment preference
arbitrate among those light choices. Harder work fills a slot only when the
compatible catalog cannot cover it with demand-`0` work. A selected light alternative does not erase a
saved non-demand-`0` Keep. Changing Light during a workout follows the same
atomic replanning contract as every other modifier: completed work stays fixed,
the unfinished current selection is reconsidered immediately, and turning
Light back off restores the independently retained regular-profile lineup when
it is still the best valid plan.

A separate soft within-session rebalancer audits the resulting lineup with the
complete workload table: demand-`0` contributes 0.25 for its primary muscle and
0.125 for each distinct secondary; demand-`1` contributes 0.5 and 0.25; and
demand-`2` contributes 1 and 0.5. Each distinct exercise identity counts once
per sequence set, so two side or direction blocks of one identity do not
double-count bilateral muscle work. Different linked identities count
separately, and an actual repeated set counts again.

The audit independently rolls those canonical loads into every existing 3-,
5-, 7-, 10-, 15-, 20-, and 30-minute muscle resolution. At each resolution the
weakest bucket is compared with the strongest; the soft goal is for every
weakest bucket to reach at least 25% of its strongest. Street Workout repeatedly applies
one legal replacement that improves the lexicographically sorted bucket shares
(weakest first), recalculating all seven resolutions after every change. It
stops when every resolution reaches the goal, no replacement improves the
lineup, the lineup repeats, or 30 passes have run. An undersupplied catalog may
therefore remain imbalanced rather than receiving a fabricated exercise.

Selected Keeps are frozen to their anatomical placements within the prepared
lineup, and a saved Keep cannot be moved elsewhere by balancing. A candidate
must be no lower-scored than every displaced selection in the execution phase
of each slot it covers. Modifiers, recovery and hard-work priority, Mirror
preference, light-day priority, global assignment, atomic sequences, unique session movements,
exact duration, and long-workout set allocation remain constraints. The
balancing state is temporary and never changes persisted user scores or adds a
numerical hardness score.

Android and web prepare this complete constrained plan in the background while
the duration screen is visible. Pressing Start only activates the prepared plan
and timestamps its workout log, so selection work cannot block the Start tap.
Changing duration or a modifier discards the stale plan and prepares the newly
selected profile instead. During an active workout, the setup control pauses the
current movement or rest and reuses this screen with duration locked. Modifier
changes preserve completed work. A compatible atomic selection currently on
screen is not automatically protected: the unfinished current slot is selected
again using the complete target modifier profile. If that profile independently
chooses the same exercise, its checkpoint and allocated sets survive. If it
chooses another exercise because of either a restriction or a newly enabled
equipment preference, the replacement appears immediately in Ready state with a
full timer. A block already completed and resting is not rewritten retroactively.
Remaining unstarted selections are rebuilt, and the workout itself is never
restarted.

The catalog also carries a separate reviewed `muscularDemand` value for every
exercise. `0` means muscular loading is incidental, `1` means meaningful but
not locally limiting work, and `2` means hard muscular work whose force or
fatigue is expected to limit a continuously performed 45-second round. This
metadata never overwrites or masquerades as the user's persisted preference
`score`.

Completing a `muscularDemand` `1` exercise records meaningful muscular work for
its primary canonical muscle. For the next rolling 18 hours, same-score
demand-`0` work is preferred to every demand-`1` exercise with that primary
muscle. Completing a demand-`2` exercise starts this 18-hour window as well as
the separate 36-hour hard-work window. During the latter, same-score non-hard
work is preferred to every demand-`2` exercise with that primary muscle.

Both windows are soft preferences, never exclusions or score changes. A
higher-score recovering exercise remains selectable. Once hard work is fresh,
a demand-`2` exercise whose primary muscle belongs to the current workout group
outranks a same-score non-hard keep and the soft Mirror preference. Recovering
keeps remain saved for later. Among otherwise equivalent fresh hard choices,
the primary muscle that has gone longest without completed hard work wins,
allowing short workouts to rotate hard opportunities across their canonical
muscles. Only a completed movement reaching rest records muscular work;
shuffle, skip, and repeat do not.

### Modifiers are not allowed to break the workout

Closing a completed or interrupted workout settles its outcomes and returns to
setup without selecting a future lineup. Rejected cached slot selections are
removed, but recorded phase downvotes, saved Keeps and the completed history
remain intact. A downvote is never a next-session compatibility ban: even a
slot with only one eligible movement must remain usable. The next preparation
performs normal global assignment using its chosen duration, modifiers, current
recovery and phase scores; no stale closing-time lineup overrides those choices.

Street Workout groups the setup controls by workout conditions, intensity,
movement and available equipment. New users can choose their duration and
use Light right away. Each completed workout unlocks the next setup icon in
screen order. Locked buttons keep their defaults and reveal their names
when unlocked. Ending a workout early leaves progress unchanged. Existing
profiles keep all their controls.

- **Upper-body clothing**, enabled by default and shown first, is a real
  two-state setup constraint. ON excludes movements that require visible bare
  upper-body musculature; OFF excludes movements whose demonstrated wall or
  floor contact requires clothing. Exercises marked agnostic remain available
  in both states;
- **Hard Floor**, enabled by default, means one combined
  surface condition: rigid **and slippery**. It admits only movements reviewed
  for both impact comfort and low-traction execution. Turning it off selects a
  stable soft floor and relaxes both restrictions;
- **Insect** favors demonstrations that keep most of the body visibly and
  continuously moving at a useful pace;
- **Silence**, enabled by default, admits only naturally quiet movements;
- **Shy**, disabled by default, removes movements reviewed as specifically
  awkward around uninvolved observers while retaining ordinary recognizable
  strength, cardio, mobility, stretching, balance, and compact boxing work;
- **Light mode**, shown alone as the intensity group, is automatically locked
  ON after 180 completed regular workout minutes, with at most 60 credited per
  local date. A completed Light workout resets the cadence on the next date;
  so does a full rest date. It is otherwise OFF by default and can be changed
  manually before or during a workout. It does not change catalog eligibility,
  scores, or saved Keeps: it prioritizes all-demand-`0` sequences, then applies
  normal preferences among those choices. Its corner badge estimates remaining
  workouts at the selected duration and is hidden while ON;
- **Wall**, disabled by default, cycles through no wall, wall available with
  sole contact allowed, and wall available with soles kept off. It admits
  established exercises that genuinely require the selected wall access and
  softly prefers them when all stronger selection priorities tie;
- **Locomotion**, off by default, cycles through no travel, room-length travel,
  and field-sized travel. Each state admits movements needing that much space
  or less. The travel audit finds 30 distinct room-length movements and nine
  field-length movements in its reference setup. The minimums are 25 and
  five, counting each session movement once. In-place running remains
  available without travel space. Silence and other filters still apply;
- **Mirror**, disabled by default, cycles through no mirror, tall mirror, and
  compact mirror. A compact mirror shows roughly the upper body; a tall mirror
  can show the full body. Mirror relevance breaks only otherwise remaining ties,
  after real scores, hard-work rotation, contextual keeps, and within-session
  muscle balance.

Wall and Mirror availability affect exercise eligibility and selection only.
Wall-required exercises remain unavailable while Wall is off, and exercises
whose demonstrated movement requires sole-to-wall contact remain unavailable
in the soles-stay-off state. Ordinary wall-agnostic exercises remain selectable
in every state. Mirror never
horizontally flips demonstration media; reviewed atomic side blocks remain a
separate exercise-sequence behavior.

Turning Hard Floor, Insect, Silence, or Shy off relaxes its requirement. Upper-body
clothing instead selects between two opposite physical states. Mirror
behavior is coverage-aware:

- upper-body `MirrorOnly` exercises accept compact or tall mirrors;
- full-body `MirrorOnly` exercises require a tall mirror;
- upper-body `BenefitsGreatly` exercises are preferred with either mirror;
- full-body `BenefitsGreatly` exercises remain selectable with a compact
  mirror but receive mirror preference only with a tall mirror;
- `Agnostic` exercises are unaffected.

Light is deliberately outside catalog pairwise and materiality checks as a
modifier axis because it changes ranking without excluding or admitting an
exercise. Demand-0 availability is audited independently below.
Wall is also outside the pairwise, per-muscle, and duration quota system. It
instead has two direct catalog invariants: at least 20 distinct
wall-required session movements that do not require sole contact, plus at least
five distinct sole-contact wall movements. Sides, directions, sequence blocks,
repeated sets, aliases, and names cannot multiply either count. The current
audited inventory contains 37 base-wall movements and 21 sole-wall movements.

For every existing non-Wall modifier pair and real UI state, each applicable
anatomical slot must offer at least five distinct approved selectable movements
at 3, 5, 7, 10 and 15 minutes. Longer unfinished sessions retain their
original progress and history. Settings preserve completed work and the whole
current sequence. The one-choice invariant still applies at historical
resolutions. Every supported duration must
admit a complete atomic lineup.
Distinct movements are preferred; a complete movement may repeat in separately
tracked slots when no distinct lineup fits. Sides, directions and atomic
sequences must remain complete, and the selected duration is preserved.

The owner accepted the remaining exact Insect-related coverage gaps on
12 September 2026. Those slots are omitted only in their declared conditions,
and remaining rounds fill the selected duration. The conditions are listed in
[`AGENTS.md`](AGENTS.md) and the
[current deficit ledger](docs/catalog-audit/modifier_coverage_deficits_current.json).
They do not require new exercises and do not block release. All other
availability and complete-lineup checks remain enforced.

Hard Floor requires compatible availability in applicable buckets; it does not
require an incompatible counterpart. Demand-0/demand-2 inventories, mirror
relationship populations are diagnostic results,
not admission quotas or release gates. Ratings, anatomy and relationship
criteria remain truthful and audited. The audit counts distinct session-movement
identities only, so aliases, sides, directions and repeated sets cannot inflate
the five-choice availability floor. It counts only whole sequences
that fit the selected duration, using the same reviewed training and physical
restrictions as the planner.
The [slot-variety audit](docs/SLOT_VARIETY_AUDIT.md) records the new requirement,
current shortfalls and catalog sourcing status; a nonzero deficit blocks release.
Upper-body clothing's exact catalog partition is recorded in
[`docs/UPPER_BODY_CLOTHING_AUDIT.md`](docs/UPPER_BODY_CLOTHING_AUDIT.md).
Shy's ordinary-observer review boundary and exhaustive catalog partition are
recorded in [`docs/SHY_MODE_AUDIT.md`](docs/SHY_MODE_AUDIT.md).
Hard-floor classifications and their review criteria are
recorded in [`docs/HARD_FLOOR_COMPATIBILITY_AUDIT.md`](docs/HARD_FLOOR_COMPATIBILITY_AUDIT.md).
The [Wall equipment audit](docs/WALL_EQUIPMENT_AUDIT.md) documents the
three states and separate minimums at the time Wall was introduced.

The 2026-08-29 full-loop integrity audit exposed real gaps after false inherited
anatomy was removed: 178 pairwise deficiencies, 112 hard-floor category
deficiencies, and one Silence materiality deficiency. That frozen baseline and
its exact historical deficits are retained in
[`docs/catalog-audit/modifier_coverage_deficits_2026-08-29.json`](docs/catalog-audit/modifier_coverage_deficits_2026-08-29.json);
no relationship or muscle assignment may be inflated to hide a gap. The
hierarchical policy makes the live contract both meaningful and achievable:
broad regions protect real variety, fine buckets protect reachability, and
demand checks report broad light/hard availability. Revision 116 has no pairwise, hard-floor, materiality or
complete-lineup deficits. The separate demand inventory reports ten gaps in
demand-2 choices across nine modifier profiles. They affect two regions,
“Head, neck and upper limbs” and “Torso and pelvic complex”. The
[current ledger](docs/catalog-audit/modifier_coverage_deficits_current.json)
records the profiles, slot inventories and previously accepted exceptions.

Updating the ledger never changes an exercise's eligibility or waives a gate.

The pairwise guarantees grow quadratically with the number of quota-bearing
modifiers. The two demand categories multiply the broad profile audit by a
fixed factor of two; they do not create new modifier combinations. Wall's two
direct floors remain constant-size and do not create new pairwise edges or
arbitrary all-modifier intersections.

### Atomic exercise sequences

Street Workout schedules one-block and multi-block exercise sequences as its only workout
unit. A block is always 45 seconds of the exact named exercise followed by 15
seconds of rest. Blocks in one sequence are adjacent, cannot be divided between
sessions, and share one Keep/reject decision after the final block.

New plans fill spare time with additional distinct, complete movements before
allocating repeat sets. They use the existing anatomical slots across duration
resolutions, preserve the required whole-body coverage, and keep the same
fitness, equipment, phase feedback and Light rules. Sides, directions and
aliases never count as additional movement identities.

When repeats are necessary, one-block sequences take priority over multi-block
sequences. Within that tier, the lowest set count takes priority over phase
score, projected muscle balance and Keeps. Thus a preferred exercise cannot
accumulate three or four sets while other eligible one-block exercises still
have only one. Multi-block repetitions remain a last resort, and always contain
the whole side/direction sequence. Exact duration remains mandatory. Saved
unfinished workouts retain their original planning version, selections and sets.

Sequence structure is derived from the demonstrated movement:

- A genuinely simultaneous bilateral or naturally alternating movement remains
  one block.
- Side-specific or fixed-lead work uses consecutive side/stance blocks.
- Direction-specific work uses consecutive direction blocks at 30 minutes and
  above. Shorter workouts may select the first complete non-sided direction.
  Seated Double-Leg Circles always use two consecutive blocks for both directions.
- A side-by-direction movement may therefore require four blocks.
- A worthwhile alternating integration may follow the two isolated sides;
  awkward or redundant variants are omitted.
- Distinct established exercises that are useful only together may be linked in
  one sequence.
- A repetition and an isometric hold remain separate selectable exercises;
  sharing a movement family does not make either one mandatory preparation for
  the other.

Scheduling never splits an atomic sequence to group setups. A sequence's setup
includes every member's requirements; its demand tie breaker is the highest
`muscularDemand` among its blocks. Repeated sets remain adjacent to that sequence. Once a
workout has started, its resolved sequence order is frozen so restoring or
continuing it cannot move completed and remaining work around. Explicit duration
and modifier edits preserve the protected prefix and group only the remaining work,
starting from the current setup. Existing workouts retain their saved order.

Every retained catalog record has an explicit scheduling verdict in
`tools/ExerciseSequences.psd1`: it is either a member of exactly one mandatory
sequence or is deliberately listed as standalone. Generation rejects implicit
standalone defaults, orphans, overlaps, and hidden members used as roots. The 1,106 records available to new workouts form 1,065 sequence roots.
Of these, 557 take one block, 470 take two, 12 take three and 26 take four.
Thirty-five sequences combine multiple named records. The
[catalog guide](EXERCISE_CATALOG.md) explains how variants share a session
movement ID and how the planner counts them for variety.

There is no duration-based sequence exclusion. The solver counts every block
against exact workout capacity. In a 30-minute-or-shorter workout, the number of
base groups equals the number of available blocks, so a two-block same-muscle
sequence naturally yields when it would leave another required group unfilled.
A two-block sequence with two genuinely distinct primary workout groups can fill
both slots and therefore can fit even a 3-minute workout. Larger sequences can
fit by the same rule when their real primary-muscle coverage accounts for their
blocks. Their blocks remain consecutive; only the surrounding muscle-group order
may move.

When the duration has additional capacity, remaining time is filled by repeating
complete sequences, prioritizing selected demand-2 work before kept work and
balancing set counts where an exact fit permits. The allocation is persisted when
the workout starts, so reopening the app cannot silently change the remaining
session. Recovery preferences apply between sessions, not when repeating a
selected sequence within the current one.

When several members of a sequence share the primary muscle for a workout slot,
selection and recovery priority use the hardest relevant member rather than
silently inheriting the root record's demand. Completion still records recovery
from the block actually performed.

## What a workout looks like

Long-press the exercise name to copy it. The first block of a sequence begins
with five seconds of quiet preparation.
Every continuation block starts automatically after its preceding 15-second rest
without another preparation phase or Start action. Every block then runs for the
full 45 seconds. Only the final rest shows the exercise feedback card. It
keeps the name and demonstration together so you can rate the sequence.

Red means movement and blue means rest. Every active work block keeps the full
red movement surface, including side-specific sequences; side identity stays in
the compact execution timeline instead of splitting the screen background. The
workout header uses one literal execution timeline for every exercise sequence:
each equal segment is one real 45-second work block. Side and direction
sequences use their actual blue/red/chartreuse cues. An uncued
three-block sequence made from three genuinely different exercises uses a
blue/chartreuse/red identity pattern, so it cannot be mistaken for repeated sets;
extra sets repeat that same pattern in their own outlined set group rather than
being flattened into one apparent giant sequence. An external playhead marks
the current block without changing the segment. The 15-second rests remain in
the separate rest timer and never appear as timeline segments. The main header counter
counts each selected sequence once, so it remains
unchanged across that sequence's sides, directions, linked exercises, and
repeated sets. The workout controls follow a media-player model: shuffle
rejects an unstarted sequence with the same phase-scoped `-1` vote as Next and
replaces it in place, play starts, pause/resume controls the active movement or rest timer,
repeat restarts the current block without scoring it, and next rejects the
sequence and advances.
Shuffle preserves the session profile and replaces the complete sequence. It is
unavailable after any earlier block from that sequence has begun. Repeated
shuffles draw without repetition from every remaining session
movement valid for that anatomical slot and modifier profile; an alias of the
rejected movement is not a replacement. They do not re-rank the pool toward the
normal automatic-selection winner. Completed timer allocations stay locked
while still-unstarted allocations are safely
recomputed around the replacement. The title identifies the demonstrated
movement. The planner tracks the anatomical slot separately.

Repetition demonstrations run at normal speed. For stop-and-go exercises
a green play symbol and a red pause symbol appear in the upper corner,
keeping the pose visible during a freeze. Continuous choice drills show
the next lead cue above the demonstration.

Most holds show the reviewed target from the start. Six show how to enter the
pose before settling on the target image. Reopening one of these holds picks
up at the saved point in the approach or shows the target if you already
reached it. The target stays visible during feedback. Whistles mark the start, side
change, rest and completion. Silence filters exercises by the sound of
performing them. It leaves the whistles enabled.

If movement media buffers or the app is backgrounded, movement time pauses. The
active round, exact remaining movement time, and user-pause state are committed
locally; reopening after process death returns to that movement instead of
discarding the workout. A live foreground deadline preserves elapsed time; if
that deadline expired while Street Workout was absent, restoration uses the last safe
checkpoint instead of crediting unseen exercise time. Running Rest uses an
absolute deadline and also restores after process death, advancing normally if
its deadline already passed. Tapping its pause control instead persists the
exact remaining Rest time with no deadline; reopening keeps it paused until the
user explicitly resumes it. During the 15-second transition inside an atomic
sequence, Rest previews the upcoming block's exact exercise, side, direction,
and media segment without advancing the saved workout; final decision Rest
continues to show the sequence that was just completed. Closing during Ready
still leaves the unreached exercise neutral.

## Exercise catalog

Street Workout includes reviewed movements spanning compound strength and
conditioning, mobility, dynamic balance, active range of motion,
rehabilitation-style movement, Pilates, yoga, tai chi, qigong, boxing, dance,
martial arts, breathing, and isometrics.

Each exercise has a clear name and a silent demonstration of the full movement.
Some exercises require prior skill, strength, mobility or balance. The planner
checks floor contact, elevation, wall and mirror requirements and travel space
against the selected setup. Movements work in ordinary shoes. Travel is allowed
only when it is intrinsic to the named exercise.

Each reviewed demonstration determines the exercise's timing, sides,
directions, hold points and muscle associations. Demonstrations show people
performing the movement. For an action that is invisible from the outside,
only a specifically approved medical visualization of that action qualifies.
The catalog's `silent` field describes the sound of doing the exercise. All
demonstration videos play without audio.

Catalog generation rejects missing or duplicate identities, unknown anatomical
assignments, fake variation suffixes, incomplete modifier reviews, impossible
lineups, constraint violations, unapproved media and movements without an
explicit side decision. See [EXERCISE_CATALOG.md](EXERCISE_CATALOG.md) and
[DEMONSTRATION_AUDIT.md](DEMONSTRATION_AUDIT.md). The
[revision 116 review](docs/catalog-audit/demonstration-review-2027-01-01.json)
links each revised demonstration to its source, previous version and
[workout captures](docs/catalog-audit/evidence/2027-01-01-demonstrations).
The [name review](docs/catalog-audit/exercise-name-review-2027-01-01.json)
records 115 display changes, preserving the original IDs for scores,
history and Keeps.

## Persistence and upgrades

Unfinished workouts never expire. Reopening Street Workout restores the same session at
Ready, movement, or rest, paused at its saved checkpoint even years later.
Elapsed time outside the app is never treated as performed work. Completed
history, preferences and the session's frozen automatic-Light decision survive.

Workout settings let you change total duration without starting over. Completed
selections and the whole current selection (all sides/directions and allocated
sets) stay intact. The normal planner rebuilds the remaining budget using the
new duration's anatomical resolution. Durations shorter than that preserved
prefix are unavailable. Stable slot/round IDs and duration-change plan snapshots
keep the workout resumable and its history reconstructable after repeated edits.

The stop icon appears only in workout settings and requires confirmation.
End session archives the session as interrupted, retains actual completed
work, Keeps and feedback, and returns to setup without starting another session.
Unfinished exercises are not downvoted. Repeated confirmation is harmless;
app lifecycle events must never call this explicit ending path.

Duration, modifier profile, lineups, keeps, scores, active progress, active
movement checkpoints, and pending rest are stored locally. Modifier combinations
retain separate stable lineups while sharing durable keeps. The active session
stores its explicit Light state and its own reversible lineup profile, while
the remembered next-session setup intentionally omits Light so the consecutive-
day policy can derive the next default afresh.

Every workout started after audit logging was introduced also has one durable,
append-only local session record. It snapshots the start/end time, duration,
modifiers, starting Light state, starting Keep set and lineup, every pre-start Shuffle, every actually
completed 45-second block, every mid-workout modifier transition and resulting
future plan, and every final Keep/reject decision. Block snapshots
include the exercise name, demand, primary and secondary canonical muscles,
side/direction/media cues, and sequence/set position; decisions include the
starting score and completed versus planned block count. Completed and
interrupted records are finalized idempotently and never mutate scores. Because
history stores snapshots as well as IDs, later catalog edits cannot rewrite what
happened. This makes exact hard-block and prior-session Keep-repeat comparisons
possible; sessions completed before this version cannot be reconstructed.
Light-day detection is derived from completed-session timestamps and their
recorded Light state. Legacy inferred dates bridge history from releases that
predate session logging, but a newer completed Light workout always resets the
active cadence. An unstarted lineup prepared by an older build is rebuilt during
that migration; a workout already in progress is never reclassified.
Movement start and resume checkpoints use Android's non-blocking preference
apply so the Play control responds without waiting for a disk flush; pausing,
finishing, and score-changing actions still commit synchronously.

The Android catalog uses a versioned SQLite schema. Exercise titles are display
labels and may repeat; stable IDs own scores, Keeps and session identity.
Catalog migrations distinguish
semantic exercise replacements from approved name, timing, and media repairs.
Unchanged identities retain their scores and valid keeps; changed identities
invalidate only affected workout state. Score changes use a small recovery
journal so an interruption between workout-state and SQLite writes cannot lose
or double-apply a rejection.
An older keep for only one member of a newly coupled sequence is discarded
rather than being promoted into a keep for work the user never chose; a complete
sequence keep preserves every member.

Packaged media is content-addressed with SHA-256 fingerprints. Android copies
videos atomically into a versioned cache, and the web build fingerprints both
runtime media and its JavaScript/CSS shell so a corrected demonstration cannot
be mistaken for an older cached file.

## Android and web parity

The Android implementation in `StreetWorkout/` is the canonical product contract. The web
build copies its catalog, exercise videos, hold frames, and audio directly from
the Android runtime assets.

Cross-platform contract tests compare duration choices, selection behavior,
keeps, migrations, timing, long-workout allocation, modifiers, media behavior,
and controls. A source hash additionally fails validation whenever relevant
Android code or resources change without a reviewed web parity update.

## Build and verify

`global.json` selects the validated .NET 10.0.3xx SDK feature band. Install that
SDK and its Android workload before building; a newer SDK feature band can have
a different set of installed workloads.

Build the Android solution:

```powershell
dotnet build .\StreetWorkout.slnx
```

Run the Android-independent test suite:

```powershell
dotnet test .\StreetWorkout.Tests\StreetWorkout.Tests.csproj
```

Run and build the web app:

```powershell
Set-Location .\web
npm test
npm run build
```

To update a connected Android device, first compare the signing certificate
of the installed APK with the newly built Debug APK. Use the serial from
`adb devices` and run the commands with the Android build tools on your path.

```powershell
adb devices
dotnet build .\StreetWorkout\StreetWorkout.csproj -c Debug -f net10.0-android
$serial = 'PHONE_SERIAL'
$package = 'com.local.nomadicmethod'
$apk = ".\StreetWorkout\bin\Debug\net10.0-android\$package-Signed.apk"
$installed = (adb -s $serial shell pm path $package | Select-Object -First 1) -replace '^package:', ''
$previous = Join-Path ([IO.Path]::GetTempPath()) "street-workout-$([guid]::NewGuid()).apk"
adb -s $serial pull $installed $previous
if ($LASTEXITCODE) { throw "Could not read the installed APK." }
$before = (apksigner verify --print-certs $previous | Select-String 'certificate SHA-256 digest').Line
if ($LASTEXITCODE -or !$before) { throw "Could not verify the installed APK." }
$after = (apksigner verify --print-certs $apk | Select-String 'certificate SHA-256 digest').Line
if ($LASTEXITCODE -or !$after -or $before -cne $after) { throw "Signing certificate mismatch." }
adb -s $serial install -r $apk
if ($LASTEXITCODE) { throw "Install failed." }
adb -s $serial shell run-as $package pwd
if ($LASTEXITCODE) { throw "Debug verification failed." }
Remove-Item -LiteralPath $previous
```

The connected development phone always receives the debuggable build.
Update it in place to preserve saved workouts. Never uninstall the app or
clear its data during deployment.

Verify usable startup on the phone, then inspect the saved screenshot:

```powershell
$version = ([xml](Get-Content .\StreetWorkout\StreetWorkout.csproj -Raw)).SelectSingleNode('//ApplicationDisplayVersion').InnerText
node tools/check-android-startup.mjs --serial $serial --expected-version $version
```

When verifying a restored workout, add `--expected-screen workout`. Startup
briefly shows setup while the app restores the saved session. The check requires
two consistent observations in the same process. It rejects unresponsive apps,
the unavailable screen, initialization exceptions and fatal crashes. It saves the actual
screen, accessibility hierarchy and startup log under `.artifacts/android-startup/`.
The domain tests also run the production startup catalog validator with the
production JSON context and test both fresh and upgraded SQLite schemas.

Create a release APK:

```powershell
dotnet publish .\StreetWorkout\StreetWorkout.csproj -c Release -f net10.0-android
```

The APK is written below `StreetWorkout/bin/Release/net10.0-android/publish/`.

## Catalog maintenance

Regenerate the catalog and runtime media from reviewed sources:

```powershell
.\tools\Generate-ExerciseCatalog.ps1 -OutputRoot .\StreetWorkout\Assets -Force
```

Verify assignments, media encoding, silence, duplicate renders, and hold targets:

```powershell
.\tools\Test-ExerciseSecondaryTrainingClaimAudit.ps1
.\tools\Test-ExerciseVideos.ps1
```

The training-claim audit pins every secondary association to meaningful work,
not incidental activation, and rejects a catalog that leaves any canonical
muscle group without genuine direct primary work.

Regenerate the demonstration and muscle-group audit with this command.

```powershell
.\tools\Write-DemonstrationAudit.ps1
```

## Scope

Street Workout is designed for broad, frequent, low-friction movement—not for maximizing
one specialized adaptation. It does not replace progressive resistance training
for maximal strength or hypertrophy, sport-specific practice, measured endurance
programming, diagnosis, rehabilitation, or individualized medical guidance.

Its narrower promise is concrete: for the exact time and constraints selected,
Street Workout constructs a varied workout while preserving anatomical targets, meaningful
exercise-to-target assignments, bilateral execution, and the user's durable
preferences.

### Complete fitness ratings

Each of the ten abilities has three training levels. The previous level 1
stays at 1, levels 2 and 3 become 2, and levels 4 and 5 become 3. Each
[ability and level](docs/catalog-audit/acsm-fitness-ceiling-gaps.md) must have
at least seven distinct selectable movements across the catalog. Only complete
sequences with a reviewed training claim at that level on every member count.
Android, web and catalog generation reject missing, empty or out-of-range ratings.

The reviewed training-characteristic flags separately record the actual training claims. They govern fitness evidence and characteristic-level coverage, so a minimum speed rating on a static hold does not count as speed training. They do not exempt an exercise from the fitness-selection rules. Android, web and the background web planner use ratings schema 3. Saved workout history, scores and selections keep their identities.
