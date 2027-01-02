import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { WorkoutSession, createDefaultState, canUseSingleDirection, WORKOUT_MODIFIERS as M } from "../workout.js";

const catalog = JSON.parse(await readFile(new URL("../../StreetWorkout/Assets/exercises.json", import.meta.url), "utf8"));
const now = Date.UTC(2026, 9, 21);
function worker(state) {
  const session = new WorkoutSession(catalog, createDefaultState(), () => 0.4, () => now);
  session.state = structuredClone(state);
  return session;
}
function checkpoint(phase) {
  const session = new WorkoutSession(catalog, { ...createDefaultState(), scores: Object.fromEntries(
    catalog.filter(canUseSingleDirection).map(e => [e.id, 10000])) }, () => 0.4, () => now);
  session.initialize();
  session.startWorkout(10, M.None);
  const first = session.getNextGroup();
  session.beginRest(first, now + 15000);
  if (session.isIntermediateSequenceBlock(first)) session.advanceSequence(first);
  else session.recordOutcome(first, true);
  session.clearPendingRest();
  const current = session.getNextGroup();
  if (phase === "movement") {
    session.beginMovement(current, 27000, now + 27000);
    session.pauseMovement(current, 27000, true);
  }
  if (phase === "rest") session.beginRest(current, now + 15000);
  return session;
}
for (const phase of ["ready", "movement", "rest"]) {
  test(`independent End archives only recorded ${phase} work`, () => {
    const original = checkpoint(phase);
    const session = worker(original.state);
    const blocks = structuredClone(original.state.activeWorkoutSession.blocks);
    const feedback = structuredClone(original.state.exerciseScoreAdjustmentsByPhase);
    session.endActiveWorkout();
    assert.equal(session.state.activeWorkoutMinutes, 0);
    assert.equal(session.state.activeWorkoutSession, null);
    assert.deepEqual(session.state.workoutHistory[0].blocks, blocks);
    assert.deepEqual(session.state.exerciseScoreAdjustmentsByPhase, feedback);
    assert.equal(session.state.workoutHistory[0].status, "Interrupted");
    const saved = structuredClone(session.state);
    session.endActiveWorkout();
    assert.deepEqual(session.state, saved);
  });
  for (const minutes of [5, 15, 30]) test(`independent ${phase} settings apply ${minutes} minutes without changing recorded work`, () => {
    const original = checkpoint(phase);
    const before = original.getActiveGroups();
    const current = original.getNextGroup();
    const session = worker(original.state);
    assert.deepEqual(session.getActiveGroups(), before);
    session.reconfigureActiveWorkout(session.state.activeWorkoutModifiers, current.id);
    session.resizeActiveWorkout(minutes);
    assert.equal(session.getActiveGroups().length, minutes);
    assert.deepEqual(session.getActiveGroups().slice(0, current.order), before.slice(0, current.order));
    assert.deepEqual(session.state.activeWorkoutSession.blocks, original.state.activeWorkoutSession.blocks);
    assert.equal(session.state.activeWorkoutSession.durationChanges.length, 1);
    const restored = worker(session.state);
    restored.restoreAfterReopen();
    assert.deepEqual(restored.getActiveGroups(), session.getActiveGroups());
  });
}
test("Stop remains available when unfinished selections are missing", () => {
  const session = checkpoint("ready");
  const blocks = structuredClone(session.state.activeWorkoutSession.blocks);
  session.state.selectedExerciseIds = {};
  session.state.activeSetCountsBySelectionGroupId = {};
  session.endActiveWorkout();
  assert.equal(session.state.activeWorkoutMinutes, 0);
  assert.deepEqual(session.state.workoutHistory[0].blocks, blocks);
});

test("repeated rest start leaves completed work and pending feedback untouched", () => {
  const session = worker(createDefaultState());
  session.initialize();
  session.startWorkout(3, M.None);
  const group = session.getNextGroup();
  session.beginRest(group, now + 15_000);
  session.pauseRest(group, 7500);
  assert.ok(session.setPendingRestFeedback("hard"));
  session.state.pendingRestMediaPositionMilliseconds = 4200;
  const later = worker(session.state);
  later.nowProvider = () => now + 3 * 3_600_000;
  later.beginRest(group, later.nowProvider() + 15_000);
  assert.deepEqual(later.state, session.state);
});

for (const automatic of [true, false]) {
  test(`automatic Light = ${automatic} survives a full rest date and settings edits`, () => {
    const start = new Date(2026, 9, 21, 12).getTime();
    const day = 86_400_000;
    const state = createDefaultState();
    if (automatic) state.workoutHistory = [1, 2, 3].map(sessionId => ({
      sessionId, startedAtUnixMilliseconds: start + (sessionId - 4) * day,
      endedAtUnixMilliseconds: start + (sessionId - 4) * day + 3_600_000,
      workoutMinutes: 60, status: "Completed",
    }));
    const session = new WorkoutSession(catalog, state, () => .4, () => start);
    session.initialize();
    session.startWorkout(3, automatic ? M.None : M.Light);
    assert.equal(session.state.activeWorkoutSession.automaticLightRequiredAtStart, automatic);
    const restored = new WorkoutSession(catalog, JSON.parse(JSON.stringify(session.state)), () => .4, () => start + 3 * day);
    restored.restoreAfterReopen();
    assert.equal(restored.isAutomaticLightDayDue(), automatic);
    assert.equal(!!(restored.getDefaultWorkoutModifiers() & M.Light), automatic);
    restored.reconfigureActiveWorkout(M.None, restored.getNextGroup().id);
    assert.equal(!!(restored.state.activeWorkoutModifiers & M.Light), automatic);
    restored.endActiveWorkout();
    assert.equal(restored.isAutomaticLightDayDue(), false);
    assert.equal(restored.getDefaultWorkoutModifiers() & M.Light, 0);
  });
}

test("End honors recorded hearts even without the unfinished lineup", () => {
  const session = worker(createDefaultState());
  session.initialize();
  session.startWorkout(3, M.None);
  const group = session.getNextGroup();
  session.beginRest(group, now + 15_000);
  session.recordOutcome(group, "tick");
  session.clearPendingRest();
  const [decision] = session.state.activeWorkoutSession.decisions;
  assert.deepEqual(session.state.keptExerciseRootIdsBySelectionGroupId, {});
  session.state.selectedExerciseIds = {};
  session.state.activeSetCountsBySelectionGroupId = {};
  session.endActiveWorkout();
  const restored = worker(session.state);
  restored.restoreAfterReopen();
  assert.deepEqual(restored.state.keptExerciseRootIdsBySelectionGroupId,
    { [decision.selectionGroupId]: [decision.rootExerciseId] });
  assert.ok(restored.state.lastKeptExerciseIds.includes(decision.rootExerciseId));
  assert.deepEqual(restored.state.workoutHistory[0].decisions, [decision]);
  assert.equal(restored.state.workoutHistory[0].status, "Interrupted");
});

for (const response of ["tick", "x", "easy", "hard", null]) {
  test(`End during final rest preserves previous hearts and ${response} exactly once as interrupted`, () => {
    const session = worker(createDefaultState());
    session.initialize();
    session.startWorkout(3, M.None);
    for (let index = 0; index < 3; index++) {
      const group = session.getNextGroup();
      session.beginRest(group, now + 15_000);
      if (index === 2) {
        session.pauseRest(group, 8200);
        if (response) assert.ok(session.setPendingRestFeedback(response));
      } else {
        session.recordOutcome(group, "tick");
        session.clearPendingRest();
      }
    }
    const log = structuredClone(session.state.activeWorkoutSession);
    const ending = worker(session.state);
    ending.endActiveWorkout();
    const restored = new WorkoutSession(catalog, JSON.parse(JSON.stringify(ending.state)), () => .4, () => now);
    restored.restoreAfterReopen();
    restored.endActiveWorkout();
    const state = restored.state;
    assert.equal(state.workoutHistory.length, 1);
    const [archived] = state.workoutHistory;
    assert.equal(archived.status, "Interrupted");
    assert.deepEqual(archived.blocks, log.blocks);
    assert.deepEqual(archived.decisions.map(d => d.outcome), ["tick", "tick", ...(response ? [response] : [])]);
    assert.deepEqual(state.keptExerciseRootIdsBySelectionGroupId, Object.fromEntries(archived.decisions
      .filter(d => d.outcome === "tick").map(d => [d.selectionGroupId, [d.rootExerciseId]])));
    assert.deepEqual(Object.values(state.exerciseScoreAdjustmentsByPhase).flatMap(Object.values),
      response === "x" || response === "easy" ? [-1] : []);
    assert.equal(state.activeWorkoutMinutes, 0);
    assert.equal(state.completionFitnessProfileSnapshot, null);
  });
}

test("Ready checks only until the first feasible replacement and Shuffle still ranks all choices", () => {
  const session = new WorkoutSession(catalog, createDefaultState(), () => 0.4, () => now);
  session.initialize();
  session.startWorkout(3);
  const current = session.getNextGroup();
  const before = structuredClone(session.state);
  const tryCandidate = session.tryGetShuffleCandidate.bind(session);
  let valid = 0;
  session.tryGetShuffleCandidate = (...args) => {
    const result = tryCandidate(...args);
    if (result) valid++;
    return result;
  };
  assert.equal(session.canShuffleNextExercise(current), true);
  assert.equal(valid, 1);
  assert.deepEqual(session.state, before);
  valid = 0;
  assert.ok(session.shuffleNextExercise(current));
  assert.ok(valid > 1);
});
