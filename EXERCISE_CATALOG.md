# Street Workout exercise catalog

Revision 116 bundles 1,132 exercise records. New workouts use 1,106 of them.
The other 26 preserve reaction drills in unfinished workouts. The planner
chooses whole sequences, so the number of possible starting exercises is smaller.

| Number of 45-second blocks | Selectable sequences before filtering |
| ---: | ---: |
| 1 | 557 |
| 2 | 470 |
| 3 | 12 |
| 4 | 26 |
| **Total** | **1,065** |

Thirty-five sequences link more than one named exercise. Variants that share a
session movement ID count once for variety, leaving 965 distinct starting
movements. Actual availability depends on the workout duration, equipment,
environment and training profile.

## What changed in revision 116

- The [name review](docs/catalog-audit/exercise-name-review-2027-01-01.json)
  updates 115 titles. Established names such as Bird Dogs and Glute Bridges
  identify the movement quickly. Display names retain the original exercise IDs.
- The [demonstration review](docs/catalog-audit/demonstration-review-2027-01-01.json)
  covers 440 revised exercises. It records each observed action, both sets of
  source settings and media hashes, and the timed workout evidence.
- Backward Running now shows consecutive backward strides. Seated Trunk
  Rotations shows both turns and the return to center. Side Shuffle with Arm
  Swings retains both passes and cuts the part of the turn outside the camera frame.
- Standing Ankle Circles Both Ways starts counterclockwise on screen. The
  four direction cues now match the visible toe path on each side. The
  order of the clips and the working foot stay the same. Saved workouts keep
  their original block records. When the clip, side and mirror setting match,
  the screen reader uses the corrected direction, including after a pause.
- Six exercises have revised primary or secondary muscle assignments and five
  have [revised training levels](docs/ACSM_FITNESS_CEILING_SCORING.md).
  Saved workouts use the assignments and ratings in effect when they began.
  Only slot preferences made impossible by a change in anatomy need repair.
  Global and phase scores stay attached to the exercise.

## Coverage and selection

Each exercise has one primary training target and may have meaningful
secondary targets. The 30 canonical muscle groups roll up into seven
partitions of 3, 5, 7, 10, 15, 20 and 30 groups. Each partition covers each
canonical group exactly once. An exercise can fill a slot if it trains at
least one of the slot's groups. The complete sequence must also fit.

The [current ledger](docs/catalog-audit/modifier_coverage_deficits_current.json)
reports distinct selectable movements for all 90 slots. Each needs at least
ten globally. The minimum in this revision is 13 for Intrinsic hand.
At 3, 5, 7, 10 and 15 minutes each applicable slot needs five choices in
every audited modifier pair and state. The ledger records the exact
Insect omissions and reports demand levels separately. Wall availability
and travel space have their own supply checks.

At session construction, Keeps remain saved but are preferred contextually. A
soft rebalancer accounts for every unkept selection with primary/secondary
weights of 0.25/0.125 for demand `0`, 0.5/0.25 for demand `1`, and 1/0.5 for
demand `2`. Each distinct exercise identity counts once per sequence set, so
side or direction blocks of one identity do not double-count bilateral muscle
work. Different linked identities count separately, and an actual repeated set
counts again.

Canonical loads are summed independently into all seven existing muscle
resolutions. The soft goal at each resolution is a weakest bucket at least 25%
as loaded as its strongest. The planner compares bucket shares from weakest to
strongest. It accepts one replacement at a time when the first share that differs
improves, then recalculates every resolution. It stops when all resolutions meet
the goal, no improvement exists, a lineup repeats, or 30 passes complete.
Keeps stay frozen in their exact slots, candidates cannot lower the saved score
of any displaced slot, and all modifier, recovery, sequence, uniqueness,
duration, and set-allocation constraints remain in force. Balancing does not persist a new score.

## Editorial rules

- Start with a worthwhile, established movement and a clear demonstration
  at normal speed. A second name, side or tempo adds no movement to the count.
- Derive the name, timing, sides, directions, training claims and setup from
  the action shown. Some skills require prior strength, mobility or balance.
- Record ground contacts, wall and sole contact, elevation or a jump platform,
  and the space needed. Allow travel only when it is intrinsic to the named
  movement. Apply the selected Floor, Hard Floor, clothing, Silence, Shy,
  Insect, Mirror and equipment settings to the entire sequence.
- Assign a nonempty set of levels from 1 to 3 on all ten fitness dimensions.
  Explicit training claims indicate which ratings contribute to selection.
  Each of the 30 level and characteristic combinations needs seven distinct
  movements globally.
- Review the packaged demonstration through preparation, movement, changes
  of side or direction, and rest or feedback. Check all directions, full
  cycles, camera framing, the loop boundary and the exact still for a hold.

## Timing and sequence identity

Each entry is explicitly a repetition or hold and belongs to exactly one atomic
sequence root. A genuinely simultaneous bilateral movement or a natural
alternating loop remains one 45-second block. Fixed-side or fixed-stance work
uses two complete consecutive side blocks. Cyclic work that is incomplete in
only one direction uses consecutive direction blocks. Combining those
requirements can produce four blocks. A linked sequence may also include a
different exercise or an alternating integration that trains coordination.
Most holds use the target image throughout. Six show the entry into the pose
before settling on the selected image.

Every block is 45 seconds with a 15-second rest. Sequence blocks stay together
and share one [feedback decision](README.md#personalization-stays-inside-anatomical-guardrails)
after the final block of the final set.
The first block has a five-second preparation. Later blocks follow the rest
directly. The solver counts each block against the available time. Additional
same-muscle blocks consume time without claiming another slot. Different
primary groups can let a linked sequence fill more than one slot.

`tools/ExerciseSequences.psd1` assigns each record to a sequence or explicitly
marks it as standalone. Generation rejects overlaps, orphans and attempts to
schedule an internal member on its own.

`tools/ExerciseCanonicalGroups.psd1` is the stable primary/secondary assignment
source, and `tools/CanonicalMuscleGroups.psd1` defines the canonical identities.
Replacement definitions repeat those fields for reviewability, and generation
fails if the two manifests drift. The runtime catalog emits the canonical map
directly.

## Mirror and movement direction

[The mirror review](tools/ExerciseMirrorRelationships.psd1) classifies each
record as `Agnostic`, `BenefitsGreatly` or `MirrorOnly`. In the current workout
pool 1,000 records are agnostic and 106 benefit greatly. None require a
mirror. These counts are diagnostics. Each benefit needs a specific reviewed
reason beyond ordinary optional form checking.

A compact mirror gives a preference for upper-body coverage. A tall mirror
also covers the full body. The equipment setting never flips a video.
A sequence can flip the demonstration for a particular side or use a separate
reviewed file for the second direction.

## Media quality

Each record has a silent 256 × 256 H.264 video. The `silent` field describes
the sound of performing the movement. The [source audit](DEMONSTRATION_AUDIT.md)
lists the direct human recordings, exact copies and reviewed transforms.
The single internal-action exception uses an authoritative medical view of
pelvic-floor contraction and release.

The Android assets also contain 227 hold images and 25 second-direction
videos. The web build takes its catalog and runtime assets from Android.
The [workout captures](docs/catalog-audit/evidence/2027-01-01-demonstrations)
sample each revised demonstration. The review records all 659 timed blocks,
including both sides and all required directions. Stop-and-go cues appear in
the upper corner. Continuous choice drills reserve space above the movement
for the next lead cue.

Run the following checks from the repository root.

```powershell
./tools/Test-ExerciseVideos.ps1
./tools/Test-DemonstrationReview.ps1
node tools/check-exercise-position-reviews.mjs
node tools/generate-reaction-drill-media.mjs --check
```

The demonstration check binds source files, crops, timing, generated GIFs,
runtime assets, exercise metadata and workout captures. The reaction check
also verifies the original inputs for archived response clips in
`tools/ReviewedReactionSources`. External source acknowledgments identify
the material used in this personal build and do not establish commercial rights.

Practice provenance and the deliberately constrained gaps in the supplementary
movement-practices DAG are reported in
[docs/PRACTICE_COVERAGE_AUDIT.md](docs/PRACTICE_COVERAGE_AUDIT.md).
