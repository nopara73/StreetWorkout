import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import test from "node:test";
import { beforeSurfaceReview } from "./catalog-review-history.js";
import { checkFixedPositionReviews, findPositionCoverageDeficiencies } from "../../tools/check-exercise-position-reviews.mjs";
import { frozenWorkoutProtocols } from "../workout-protocol-history.js";
import {
  DEFAULT_WORKOUT_MODIFIERS, WORKOUT_MODIFIERS as M, RESOLUTIONS, WorkoutSession, canUseSingleDirection,
  createDefaultState, getSequenceBlockCount, getWorkoutBlockAccent, getWorkoutCatalog, getSessionMovementId,
  isCompatibleWithWorkoutModifiers,
} from "../workout.js";

const catalog = JSON.parse(readFileSync(new URL("../../StreetWorkout/Assets/exercises.json", import.meta.url), "utf8"));
const cases = JSON.parse(readFileSync(new URL("./fixtures/catalog-position-cases.json", import.meta.url), "utf8"));

test("corrected training claims keep every valid slot and preserve movement feedback", () => {
  const byId = revision => new Map(getWorkoutCatalog(catalog, revision).map(e => [e.id, e]));
  const before = byId(115);
  const current = byId(0);
  const targets = exercise => [exercise.primaryCanonicalGroup, ...exercise.secondaryCanonicalGroups];
  assert.deepEqual([...current.keys()], [...before.keys()]);
  assert.deepEqual([...current.keys()].filter(id =>
    targets(before.get(id)).join() !== targets(current.get(id)).join()), [124, 636, 914, 1087, 1163, 1165]);
  assert.deepEqual(targets(current.get(124)), targets(current.get(636)));
  assert.equal(before.get(914).primaryCanonicalGroup, "AbdominalWall");
  assert.deepEqual(targets(current.get(914)), ["HipFlexors", "ShoulderAbductors"]);
  assert.deepEqual(targets(current.get(834)), targets(current.get(914)));
  assert.deepEqual(before.get(834).sequenceBlocks, current.get(834).sequenceBlocks);
  assert.deepEqual(current.get(834).sequenceBlocks.map(b => b.exerciseId), [834, 834, 914, 914]);
  assert.deepEqual(current.get(914).sequenceBlocks, []);
  assert.equal(before.get(1087).sideSequence, "Continuous");
  assert.equal(current.get(1087).sideSequence, "Alternating");
  assert.deepEqual(before.get(1087).sequenceBlocks, current.get(1087).sequenceBlocks);

  for (const [id, oldPrimary, newPrimary] of [
    [124, "MedialAndDeepKneeExtensors", "MedialAndDeepKneeExtensors"],
    [636, "GlutealExtensors", "MedialAndDeepKneeExtensors"],
    [1087, "ShoulderAdductorsAndExtensors", "CalfDeepPosteriorLegAndPlantarFoot"],
    [1163, "AbdominalWall", "GlutealExtensors"],
    [1165, "HipAbductors", "MajorHipAdductors"],
  ]) {
    assert.equal(before.get(id).primaryCanonicalGroup, oldPrimary);
    assert.equal(current.get(id).primaryCanonicalGroup, newPrimary);
    assert.equal(getSessionMovementId(before.get(id)), getSessionMovementId(current.get(id)));
    const slots = RESOLUTIONS.get(30).groups.filter(g =>
      targets(before.get(id)).includes(g.canonicalGroups[0]));
    const saved = createDefaultState();
    saved.catalogRevision = 115;
    saved.scores[id] = -4;
    saved.lastKeptExerciseIds = [id];
    saved.exerciseScoreAdjustmentsByPhase.PeakPerformance = { [id]: -3 };
    for (const slot of slots) {
      saved.selectedExerciseIds[slot.id] = id;
      saved.keptExerciseRootIdsBySelectionGroupId[slot.id] = [id];
      saved.exerciseScoreAdjustmentsBySelectionGroupId[slot.id] = { [id]: -2 };
    }
    const session = new WorkoutSession(catalog, saved);
    session.reconcileCatalog();
    const { state } = session;
    for (const slot of slots) {
      const valid = targets(current.get(id)).includes(slot.canonicalGroups[0]);
      assert.equal(state.selectedExerciseIds[slot.id], valid ? id : undefined);
      assert.deepEqual(state.keptExerciseRootIdsBySelectionGroupId[slot.id], valid ? [id] : undefined);
      assert.deepEqual(state.exerciseScoreAdjustmentsBySelectionGroupId[slot.id], valid ? { [id]: -2 } : undefined);
    }
    const stillKept = targets(before.get(id)).some(group => targets(current.get(id)).includes(group));
    assert.deepEqual(state.lastKeptExerciseIds, stillKept ? [id] : []);
    assert.equal(state.exerciseScoreAdjustmentsByPhase.PeakPerformance[id], -3);
    assert.equal(session.getScore(current.get(id)), -4);
    const once = structuredClone(state);
    session.reconcileCatalog();
    assert.deepEqual(session.state, once);
  }
});

test("expanded movement practice pool only applies to new workouts", () => {
  const prior = getWorkoutCatalog(catalog, 114);
  const expanded = getWorkoutCatalog(catalog, 115);
  assert.ok(prior.every(e => e.id < 1774 || e.id > 1942));
  const priorIds = new Set(prior.map(e => e.id));
  assert.deepEqual(expanded.map(e => e.id).filter(id => !priorIds.has(id)),
    Array.from({ length: 169 }, (_, index) => 1774 + index));
  assert.deepEqual(getWorkoutCatalog(catalog, 0).map(e => e.id).filter(id => id >= 1774 && id <= 1942),
    Array.from({ length: 169 }, (_, index) => 1774 + index));

  const priorMovements = new Set(prior.map(getSessionMovementId));
  const newMovements = expanded.map(getSessionMovementId).filter(id => !priorMovements.has(id));
  assert.equal(new Set(newMovements).size, 165);
});

test("movement practice restrictions follow the demonstrated contacts and claps", () => {
  const eligible = (id, modifiers) =>
    isCompatibleWithWorkoutModifiers(catalog.find(e => e.id === id), modifiers);
  assert.ok(eligible(1833, DEFAULT_WORKOUT_MODIFIERS));
  assert.ok(!eligible(1810, DEFAULT_WORKOUT_MODIFIERS));
  assert.ok(eligible(1810, DEFAULT_WORKOUT_MODIFIERS | M.Floor));
  assert.ok(!eligible(1942, DEFAULT_WORKOUT_MODIFIERS));
  assert.ok(eligible(1942, DEFAULT_WORKOUT_MODIFIERS & ~M.Silence));
});

test("movement practice additions preserve older workouts and keep both sides together", () => {
  const added = Array.from({ length: 15 }, (_, index) => 1759 + index);
  const idsFor = revision => getWorkoutCatalog(catalog, revision).map(e => e.id).filter(id => added.includes(id));
  assert.deepEqual(idsFor(113), []);
  assert.deepEqual(idsFor(114), added);
  assert.deepEqual(idsFor(0), added);

  const walking = catalog.find(e => e.id === 1771);
  const hold = catalog.find(e => e.id === 1773);
  assert.ok(isCompatibleWithWorkoutModifiers(hold, DEFAULT_WORKOUT_MODIFIERS));
  assert.ok(!isCompatibleWithWorkoutModifiers(walking, DEFAULT_WORKOUT_MODIFIERS));
  assert.ok(isCompatibleWithWorkoutModifiers(walking, DEFAULT_WORKOUT_MODIFIERS | M.RoomLocomotion));

  for (const id of [1765, 1772, 1773]) {
    const exercise = catalog.find(e => e.id === id);
    assert.deepEqual(exercise.sequenceBlocks.map(block => block.mirrorMedia), [false, true]);
    assert.equal(getSequenceBlockCount(exercise, 3), 2);
  }
});

test("seated double-leg circles keep both filmed directions in short workouts", () => {
  const circles = getWorkoutCatalog(catalog, 112).find(row => row.id === 1753);
  assert.equal(circles.name, "Seated Double-Leg Circles");
  assert.equal(canUseSingleDirection(circles), false);
  assert.deepEqual(circles.sequenceBlocks.map(block => block.directionCue), ["Counterclockwise", "Clockwise"]);
  assert.deepEqual(circles.sequenceBlocks.map(block => block.mediaSegment), ["FirstDirection", "SecondDirection"]);
  assert.ok(circles.sequenceBlocks.every(block => !block.mirrorMedia));
  for (const minutes of [3, 5, 7, 10, 15]) assert.equal(getSequenceBlockCount(circles, minutes), 2);
});

test("the pose review changes only execution geometry and retains the historical review chain", () => {
  const review = JSON.parse(readFileSync(new URL("../../docs/catalog-audit/fixed-position-review-2026-10-29.json", import.meta.url), "utf8"));
  const previousCatalog = getWorkoutCatalog(catalog, 99);
  const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
  assert.equal(review.entries.length, 71);
  assert.deepEqual(review.entries.filter(e => e.kind === "FixedPositionCorrection").map(e => e.id), cases.map(e => e.id));
  for (const entry of review.entries) {
    const current = catalog.find(e => e.id === entry.id);
    const previous = previousCatalog.find(e => e.id === entry.id);
    assert.equal(hash(beforeSurfaceReview(previous, review.catalogRevision)), entry.previousMetadataSha256, String(entry.id));
    assert.equal(hash(beforeSurfaceReview(current, review.catalogRevision)), entry.metadataSha256, String(entry.id));
    const geometry = ["sideSequence", "directionSequence", "sequenceBlocks"];
    const withoutGeometry = e => Object.fromEntries(Object.entries(e).filter(([key]) => !geometry.includes(key)));
    assert.deepEqual(withoutGeometry(beforeSurfaceReview(current, review.catalogRevision)),
      withoutGeometry(beforeSurfaceReview(previous, review.catalogRevision)), String(entry.id));
  }
});

test("all catalog poses and runtime media have current independent reviews", async () => {
  assert.deepEqual(await checkFixedPositionReviews(), {
    exercises: 1132, oppositeBlocks: 514, holdFrames: 227, reactionClips: 50,
  });
});

test("the pose gate rejects alternating motion with a missing opposite linked/direction position", () => {
  const make = (mirrorMedia, mediaSegment) => ({ exerciseId: 2, mirrorMedia, mediaSegment,
    sideCue: mirrorMedia ? "ScreenLeft" : "ScreenRight" });
  const reviews = [{ id: 2, coverage: "OppositeBlocks" }];
  const owner = { id: 1, sideSequence: "Alternating", sequenceBlocks: [make(false,"FirstDirection"), make(true,"FirstDirection"), make(false,"SecondDirection")] };
  assert.deepEqual(findPositionCoverageDeficiencies([owner], reviews), [{ id: 2, ownerId: 1, segment: "SecondDirection", reason: "Missing opposite position" }]);
  owner.sequenceBlocks.push(make(true,"SecondDirection"));
  assert.deepEqual(findPositionCoverageDeficiencies([owner], reviews), []);
  owner.sequenceBlocks[1].sideCue = "None";
  assert.deepEqual(findPositionCoverageDeficiencies([owner], reviews),
    [{ id: 2, ownerId: 1, segment: "FirstDirection", reason: "Missing timed side cues" }]);
});

for (const c of cases) test(`${c.id} retains every fixed position in its owning atomic sequence`, () => {
  const exercise = catalog.find(e => e.id === c.id);
  assert.equal(exercise.sideSequence, c.sideSequence);
  for (const owner of catalog.filter(e => e.sequenceBlocks.some(b => b.exerciseId === c.id))) {
    const pair = owner.sequenceBlocks.filter(b => b.exerciseId === c.id);
    assert.deepEqual(pair.map(b => b.mirrorMedia), [false, true]);
    assert.deepEqual(pair.map(b => getWorkoutBlockAccent({sequenceSideCue:b.sideCue})), ["blue", "red"]);
    assert.equal(canUseSingleDirection(owner), false);
    for (const minutes of [3,5,7,10,15,20,30,60,90])
      assert.equal(getSequenceBlockCount(owner, minutes), owner.sequenceBlocks.length);
  }
});

test("revision99 retains all changed protocols, including zero-block linked members", () => {
  const restored = getWorkoutCatalog(catalog, 99);
  for (const old of frozenWorkoutProtocols.exercises) {
    const actual = restored.find(e => e.id === old.id);
    for (const field of ["sideSequence", "directionSequence", "sequenceBlocks"])
      assert.deepEqual(actual[field], old[field], `${old.id} ${field}`);
  }
  const beforeSurfaceCorrection = getWorkoutCatalog(catalog, 108);
  assert.deepEqual(getWorkoutCatalog(catalog, 102), beforeSurfaceCorrection.filter(e => e.id < 1741));
  assert.deepEqual(getWorkoutCatalog(catalog, 107), beforeSurfaceCorrection);
});

for (const [revision, id] of [[99, 103], [99, 1144], [99, 307], [115, 124], [115, 636], [115, 914], [115, 1087], [115, 1163], [115, 1165], [115, 1299]])
  for (const phase of ["Ready", "Movement", "Rest"])
  test(`revision ${revision} preserves ${id} at the ${phase} command boundary`, () => {
    const now = Date.parse("2026-10-29T00:00:00Z");
    const legacy = getWorkoutCatalog(catalog, revision);
    const state = createDefaultState();
    const owner = legacy.find(e => e.sequenceBlocks.some(b => b.exerciseId === id));
    for (const block of owner.sequenceBlocks) state.scores[block.exerciseId] = 100000;
    for (const scorePhase of ['Warmup','PeakPerformance','Fatigued'])
      state.exerciseScoreAdjustmentsByPhase[scorePhase] = { [owner.id]: 100000 };
    const old = new WorkoutSession(legacy, state, () => 0.4, () => now);
    old.initialize();
    old.startWorkout(60, M.Floor | M.Elevation | M.UpperBodyClothing);
    const current = old.getActiveGroups().find(g => old.getSelectedExercise(g).id === id);
    assert.ok(current);
    while (old.getNextGroup().id !== current.id) {
      const next = old.getNextGroup();
      old.beginRest(next, now + 15000);
      if (old.isIntermediateSequenceBlock(next)) old.advanceSequence(next);
      else old.recordOutcome(next, true);
      old.clearPendingRest();
    }
    if (phase === "Movement") old.beginMovement(current, 28000, now + 28000);
    if (phase === "Rest") old.beginRest(current, now + 15000);
    old.state.catalogRevision = revision;
    old.state.activeCatalogRevision = 0;
    old.state.keptExerciseRootIdsBySelectionGroupId[current.selectionGroupId ?? current.id] = [owner.id];
    const rounds = old.getActiveGroups();
    const saved = structuredClone(old.state);
    const restored = new WorkoutSession(catalog, saved, () => 0.8, () => now + 86400000);
    restored.state.activeCatalogRevision = 0;
    const beforeRead = structuredClone(restored.state);
    assert.deepEqual(restored.getActiveGroups(), rounds);
    assert.equal(restored.getNextGroup().id, current.id);
    assert.deepEqual(restored.state, beforeRead);
    restored.restoreAfterReopen();
    assert.equal(restored.state.activeCatalogRevision, revision);
    assert.deepEqual(restored.getActiveGroups(), rounds);
    for (const key of ["activeWorkoutSession", "workoutHistory", "scores", "keptExerciseRootIdsBySelectionGroupId", "outcomes"])
      assert.deepEqual(restored.state[key], saved[key], key);
    const original = legacy.find(e => e.id === id);
    for (const key of ["sequenceBlocks", "sideSequence", "directionSequence", "primaryCanonicalGroup", "secondaryCanonicalGroups"])
      assert.deepEqual(restored.exercisesById.get(id)[key], original[key], key);
    if (phase === "Movement") {
      assert.equal(restored.state.pendingMovementPausedByUser, true);
      assert.equal(restored.state.pendingMovementMillisecondsRemaining, 28000);
    }
    if (phase === "Rest") {
      assert.equal(restored.state.pendingRestPausedByUser, true);
      assert.equal(restored.state.pendingRestMillisecondsRemaining, 15000);
    }
    const minimum = restored.getMinimumActiveWorkoutMinutes();
    restored.resizeActiveWorkout(minimum);
    assert.equal(restored.getNextGroup().id, current.id);
    assert.deepEqual(restored.state.keptExerciseRootIdsBySelectionGroupId,
      saved.keptExerciseRootIdsBySelectionGroupId);
    assert.equal(restored.state.activeWorkoutSession.durationChanges.length, minimum < 60 ? 1 : 0);
  });
