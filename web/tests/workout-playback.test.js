import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { getMovementDurationMs, getMovementPhaseState, getMovementPresentation } from "../workout.js";

const source = await readFile(new URL("../app.js", import.meta.url), "utf8");
function functionSource(name) {
  return source.match(new RegExp("function " + name + "\\([^)]*\\) \\{[\\s\\S]*?\\n\\}"))[0];
}
function invoke(name, context, ...dependencies) {
  const functions = [name, ...dependencies].map(functionSource);
  vm.runInNewContext(functions.join("\n") + "\n" + name + "()", context);
}

test("movement announcements keep the working side and direction without repeating the move cue", () => {
  const announce = vm.runInNewContext(functionSource("movementPosition") +
    "\n(" + functionSource("movementAnnouncement") + ")");
  const neutral = { sideCue: "None", directionCue: "None" };
  const ankle = { sideCue: "ScreenLeft", directionCue: "Counterclockwise" };
  assert.equal(announce(neutral, false), "Move, 45 seconds.");
  assert.equal(announce(ankle, false), "Left side, Counterclockwise, 45 seconds.");
  assert.equal(announce(neutral, true), "Move on green. Freeze on red. 45 seconds.");
  assert.equal(announce({ ...neutral, sideCue: "OppositeLeadStance" }, true),
    "Opposite lead stance. Move on green. Freeze on red. 45 seconds.");
});

test("manual resume identifies the working side and clip without restarting a 45-second cue", () => {
  const currentGroup = {
    exerciseOverrideId: 1299, sequenceBlockIndex: 2, sequenceMediaSegment: "FirstDirection",
    sequenceSideCue: "ScreenRight", sequenceDirectionCue: "Counterclockwise", mirrorSequenceMedia: true,
  };
  const exerciseCatalog = [{ id: 1299, sequenceBlocks: [null, null, {
    exerciseId: 1299, mediaSegment: "FirstDirection", sideCue: "ScreenRight",
    directionCue: "Clockwise", mirrorMedia: true,
  }] }];
  for (const phase of ["Preparation", "Continuous"]) {
    const context = {
      movementPauseReason: "user", mediaReady: true, lastMovementPhase: phase,
      currentGroup, exerciseCatalog, getMovementPresentation, elements: { status: {} },
      movementRunning: false,
      resumeMovement() { context.movementRunning = true; },
    };
    invoke("toggleMovementPlayback", context, "movementPosition");
    assert.equal(context.elements.status.textContent, phase === "Continuous"
      ? "Exercise resumed. Right side, Clockwise." : "Exercise resumed.");
  }
});

test("cold reopening renders the saved phase and mirror without entering or starting it", () => {
  for (const [remaining, surface, mirrored, label] of [
    [47891, "rest", false, "3"], [45000, "move", true, "45"], [23123, "move", true, "24"],
  ]) {
    const classes = {};
    const classList = { toggle(name, enabled) { classes[name] = enabled; } };
    const context = {
      currentGroup: { mirrorSequenceMedia: true }, exerciseCatalog: [], movementRemaining: remaining,
      session: { isSequenceContinuationBlock: () => false },
      getMovementPhaseState, getMovementPresentation, getMovementCountdownDurationMs: () => 50000,
      setFullPhaseSurface(value) { context.surface = value; },
      setMediaMirrored(value) { context.mirrored = value; },
      elements: { movePanel: { classList }, mediaCard: { classList },
        movementCountdown: {}, movementProgressFill: { style: {} } },
    };
    invoke("renderPersistedMovementCountdown", context, "renderMovementSurface", "renderCountdown");
    assert.deepEqual(classes, { change: surface === "rest", resting: surface === "rest" });
    assert.equal(context.surface, surface);
    assert.equal(context.mirrored, mirrored);
    assert.equal(context.elements.movementCountdown.textContent, label);
    assert.equal(context.movementRemaining, remaining);
  }
});

test("reopening a paused hold continues the approach or shows its target without a loop", () => {
  for (const [remaining, duration, expected] of [
    [47891, 3350, null], [45000, 3350, 0], [44250, 3350, 750],
    [41651, 3350, 3349], [41650, 3350, "target"], [41650, 4350, 3350],
    [23123, 1550, "target"], [1, 4350, "target"],
  ]) {
    const video = { duration: duration / 1000, currentTime: 0, loop: true };
    const calls = [];
    const context = {
      elements: { video }, restActive: false, movementPauseReason: "user", lastMovementPhase: null,
      mediaGeneration: 4, movementRemaining: remaining, getMovementDurationMs,
      loadHoldTarget(exercise, generation) { calls.push([exercise.id, generation]); },
    };
    const restore = vm.runInNewContext("(" + functionSource("restoreHoldPosition") + ")", context);
    assert.equal(restore({ id: 1243 }, 3), false);
    assert.equal(restore({ id: 1243 }, 4), expected !== null);
    assert.equal(video.loop, expected === null);
    assert.equal(context.lastMovementPhase, expected === null ? null : "Continuous");
    assert.deepEqual(calls, expected === "target" ? [[1243, 4]] : []);
    if (typeof expected === "number") assert.equal(Math.round(video.currentTime * 1000), expected);
    assert.equal(context.movementRemaining, remaining);
  }
});

test("a paused final rest restores the hold target even without a saved video position", () => {
  for (const upcoming of [false, true]) {
    const exercise = { id: 1735, mode: "Hold", presentation: "Motion" };
    const group = { id: "block" };
    const calls = [];
    const context = {
      session: { state: { pendingRestGroupId: group.id }, isIntermediateSequenceBlock: () => upcoming },
      mediaGeneration: 0, reactionDrillView: null, getActiveReactionPlan: () => null,
      elements: { video: { load: () => calls.push("clip") }, startMovement: {}, mediaError: {},
        mediaScrim: { classList: { remove() {} } }, holdFrame: { removeAttribute() {} } },
      clearMediaRecoveryTimer() {}, setPlaybackControlsEnabled() {}, resetVideoElement() {},
      setMediaMirrored() {}, handleVideoEnded() {}, assetUrl: path => path,
      getExerciseVideoPath: () => "example.mp4", loadHoldTarget: () => calls.push("target"),
    };
    const load = vm.runInNewContext("(" + functionSource("loadExerciseMedia") + ")", context);
    load(exercise, group, upcoming);
    assert.deepEqual(calls, [upcoming ? "clip" : "target"]);
  }
});

test("a work block starts with the entire demonstration even after a long preview", () => {
  for (const [mode, segment] of [
    ["Repetition", "Full"], ["Hold", "Full"],
    ["Repetition", "FirstDirection"], ["Repetition", "SecondDirection"],
  ]) {
    const video = { duration: 3.35, currentTime: 3.1, loop: true };
    const played = [];
    invoke("restartMediaForPhase", {
      mediaExercise: { mode, presentation: "Motion" },
      mediaGroup: { sequenceMediaSegment: segment },
      elements: { video, holdFrame: { hidden: false } },
      restActive: false, reactionDrillView: null,
      playVideo() { played.push(video.currentTime); }, startReactionCue() {},
    }, "prepareSequenceMediaSegment");
    assert.deepEqual(played, [0], mode + " " + segment);
    assert.equal(video.loop, mode !== "Hold");
  }
});

test("buffering never rewinds a directional demonstration or resets its restored rest frame", () => {
  for (const restActive of [false, true]) {
    const video = { duration: 12.7, currentTime: 0, load() {} };
    const context = {
      restActive, session: { state: { pendingRestMediaPositionMilliseconds: 6100 } },
      currentExercise: { id: 1761 }, currentGroup: { sequenceMediaSegment: "SecondDirection" },
      mediaGeneration: 0, reactionDrillView: null, getActiveReactionPlan: () => null,
      elements: {
        video, startMovement: {}, mediaError: {}, mediaScrim: { classList: { remove() {} } },
        holdFrame: { removeAttribute() {} },
      },
      clearMediaRecoveryTimer() {}, setPlaybackControlsEnabled() {}, resetVideoElement() {},
      setMediaMirrored() {}, handleVideoEnded() {}, markMediaReady() {},
      assetUrl: path => path, getExerciseVideoPath: () => "exercise_direction_videos/exercise_1761.mp4",
    };
    invoke("loadExerciseMedia", context, "prepareSequenceMediaSegment");
    video.onloadedmetadata();
    assert.equal(video.currentTime, restActive ? 6.1 : 0);
    video.oncanplay();
    video.currentTime = 8.2;
    video.oncanplay();
    assert.equal(video.currentTime, 8.2);
  }
});

function waitDuringPlayback(overrides = {}) {
  const calls = [], timers = [];
  const video = {
    duration: 2.15, currentTime: 0, readyState: 1, seeking: true, paused: false,
    buffered: { length: 1, start: () => 0, end: () => 2.15 },
    ...overrides,
  };
  const context = {
    mediaGeneration: 2, mediaReady: true, mediaExercise: { presentation: "Motion" },
    movementRunning: true, TIMER_INTERVAL_MS: 100, decoderWaitTimer: null,
    elements: {
      video, startMovement: {}, mediaError: {},
      mediaScrim: { classList: { remove() { calls.push("cover"); } } },
    },
    setTimeout(fn, delay) { return timers.push({ fn, delay }); },
    clearTimeout(handle) { timers[handle - 1].cancelled = true; },
    setPlaybackControlsEnabled(value) { calls.push(value); },
    pauseMovement(reason) { calls.push(reason); },
    scheduleMediaRecoveryFailure(generation) { calls.push(generation); },
  };
  const functions = ["handleVideoWaiting", "cancelDecoderWait", "markMediaReady", "showMediaError", "resetVideoElement"];
  vm.runInNewContext(functions.map(functionSource).join("\n") + "\nhandleVideoWaiting(2)", context);
  return { context, video, calls, timers };
}

test("seeking to the start of a buffered loop never flashes a spinner or pauses the timer", () => {
  for (const change of [
    ({ video }) => { video.seeking = false; video.readyState = 4; },
    ({ video }) => { video.paused = true; },
    ({ context }) => { context.mediaGeneration++; },
    ({ context }) => { context.mediaReady = false; },
  ]) {
    const result = waitDuringPlayback();
    assert.deepEqual(result.calls, []);
    assert.equal(result.timers.length, 1);
    change(result);
    result.timers[0].fn();
    assert.deepEqual(result.calls, []);
  }
});

test("a cached loop can finish seeking after 118 ms without obscuring the exercise", () => {
  const { context, calls, timers, video } = waitDuringPlayback({ loop: true });
  assert.equal(timers[0].delay, 200);
  context.handleVideoWaiting(2);
  assert.equal(timers.length, 1);
  video.seeking = false;
  video.readyState = 4;
  Object.assign(context, { reactionDrillView: null, movementPauseReason: null,
    activeWorkoutSetup: false, document: { hidden: false }, clearMediaRecoveryTimer() {} });
  context.elements.mediaScrim.classList.add = () => {};
  context.markMediaReady(2, true);
  assert.equal(timers[0].cancelled, true);
  assert.deepEqual(calls, [true]);

  // A previous lap's callback cannot cut the grace period for a new wait short.
  video.seeking = true;
  video.readyState = 1;
  context.handleVideoWaiting(2);
  timers[0].fn();
  assert.deepEqual(calls, [true]);
  assert.equal(timers[1].delay, 200);
  timers[1].fn();
  assert.deepEqual(calls.slice(1), [false, "cover", "buffering", 2]);
  assert.equal(context.mediaReady, false);
});

test("losing buffered data takes priority over an outstanding loop seek", () => {
  const { context, calls, timers, video } = waitDuringPlayback({ loop: true });
  video.buffered = { length: 0 };
  context.handleVideoWaiting(2);
  assert.equal(timers[0].cancelled, true);
  timers[0].fn();
  assert.deepEqual(calls, [false, "cover", "buffering", 2]);
});

test("replacing a clip or showing an error cancels an outstanding decoder check", () => {
  for (const action of ["resetVideoElement", "showMediaError"]) {
    const { context, calls, timers, video } = waitDuringPlayback({ loop: true });
    Object.assign(video, { pause() {}, load() {}, removeAttribute() {}, style: { setProperty() {} } });
    context.clearMediaRecoveryTimer = () => {};
    context.elements.status = {};
    context.movementPauseReason = null;
    context[action]();
    assert.equal(timers[0].cancelled, true);
    const count = calls.length;
    timers[0].fn();
    assert.equal(calls.length, count);
  }
});

test("a fully buffered clip can also recover from a brief mid-lap decoder delay", () => {
  const result = waitDuringPlayback({ loop: true, seeking: false, currentTime: 1.5 });
  assert.equal(result.timers[0].delay, 100);
  assert.deepEqual(result.calls, []);
  result.video.readyState = 3;
  result.timers[0].fn();
  assert.deepEqual(result.calls, []);
  assert.equal(result.context.mediaReady, true);
});

test("a network stall pauses immediately and a stuck decoder pauses within one tick", () => {
  const paused = [false, "cover", "buffering", 2];
  for (const overrides of [
    { buffered: { length: 0 } }, { buffered: { length: 2 } },
    { buffered: { length: 1, start: () => 0.7, end: () => 2.15 } },
    { buffered: { length: 1, start: () => 0, end: () => 0.2 } },
  ]) {
    const result = waitDuringPlayback(overrides);
    assert.deepEqual(result.calls, paused);
    assert.equal(result.context.mediaReady, false);
    assert.equal(result.timers.length, 0);
  }
  const result = waitDuringPlayback();
  assert.equal(result.timers[0].delay, result.context.TIMER_INTERVAL_MS);
  result.timers[0].fn();
  assert.deepEqual(result.calls, paused);
  assert.equal(result.context.mediaReady, false);
  assert.equal(result.timers.length, 1);
});

function movement() {
  const calls = [];
  const context = {
    document: { hidden: false }, activeWorkoutSetup: false, mediaReady: true,
    movementPauseReason: "user", movementRemaining: 26000, movementRunning: false,
    lastMovementPhase: "Continuous", reactionDrillView: null, reactionCueActive: false,
    elements: { video: { paused: true, ended: false }, holdFrame: { hidden: true } },
    setMovementDeadline(ms) { calls.push(ms); context.movementRunning = true; },
    playVideo() { calls.push("play"); },
  };
  return { context, calls };
}

test("Resume continues the current video alongside the timer without restarting the phase", () => {
  const { context, calls } = movement();
  invoke("resumeMovement", context);
  assert.deepEqual(calls, [26000, "play"]);
});

test("Resume respects preparation, holds, reaction drills, freezes and an already playing video", () => {
  for (const change of [
    c => c.lastMovementPhase = "Preparation", c => c.elements.holdFrame.hidden = false,
    c => c.elements.video.ended = true, c => c.reactionDrillView = {},
    c => { c.reactionCueActive = true; c.reactionCueMoving = false; },
    c => c.elements.video.paused = false,
  ]) {
    const { context, calls } = movement();
    change(context);
    invoke("resumeMovement", context);
    assert.deepEqual(calls, [26000]);
  }
});

test("Media callbacks cannot resume a workout behind settings or in a hidden tab", () => {
  for (const change of [c => c.document.hidden = true, c => c.activeWorkoutSetup = true, c => c.mediaReady = false]) {
    const { context, calls } = movement();
    change(context);
    invoke("resumeMovement", context);
    assert.deepEqual(calls, []);
  }
});

test("Leaving during buffering or automatic continuation saves a manual pause exactly once", () => {
  for (const reason of ["buffering", "restore"]) {
    const { context, calls } = movement();
    const currentGroup = { id: "second" };
    Object.assign(context, {
      currentGroup, movementPauseReason: reason, automaticSequenceStartPending: true,
      session: { pauseMovement: (...args) => calls.push(args) },
      feedbackView: { interrupt() {} }, restActive: false, restTimer: null,
      clearInterval() {}, persistState: () => calls.push("saved"),
      setPlaybackControlsEnabled() {}, renderPlaybackToggle() {},
    });
    context.elements.video.pause = () => {};
    invoke("pauseActiveWorkoutForBackground", context);
    invoke("pauseActiveWorkoutForBackground", context);
    assert.equal(context.movementPauseReason, "user");
    assert.equal(context.automaticSequenceStartPending, false);
    assert.deepEqual(calls, [[currentGroup, 26000, true], "saved"]);
  }
});

test("Opening settings releases document feedback before showing controls and respects confirmation", () => {
  const calls = [];
  const context = {
    activeWorkoutSetup: false, feedbackExpiring: false, currentGroup: { id: "first" },
    restActive: true, restTimer: null, clearInterval() {},
    session: { state: { activeWorkoutMinutes: 7, activeWorkoutModifiers: 0, pendingRestPausedByUser: true },
      getMinimumActiveWorkoutMinutes: () => 3 },
    feedbackView: { busy: true, stop: () => calls.push("stop") },
    reactionDrillView: { setPreviewEnabled: enabled => calls.push(enabled) },
    elements: { video: { pause() {} }, durationScreen: { classList: { add() {} } }, beginWorkout: {} },
    releaseWakeLock() {}, renderDuration() {}, renderWorkoutModifiers() {},
    startupControls: { setActiveWorkoutSetup() {}, setSelection() {}, markReady() {} },
    showScreen: screen => calls.push(screen), queueWorkoutPreparation() {},
  };
  invoke("showActiveWorkoutSetup", context);
  assert.deepEqual(calls, []);
  context.feedbackView.busy = false;
  invoke("showActiveWorkoutSetup", context);
  assert.deepEqual(calls, ["stop", false, "duration"]);
  assert.equal(context.workoutSetupReturnPhase, "rest");
  assert.equal(context.workoutSetupShouldResume, false);
});

test("Stopping the UI timer cannot clear or persist an intermediate Ready checkpoint", () => {
  const { context, calls } = movement();
  Object.assign(context, {
    session: { state: { pendingMovementGroupId: "first" }, clearPendingMovement: () => calls.push("clear") },
    persistState: () => calls.push("save"), movementTimer: 7, clearInterval() {},
    clearReactionCue() {}, setPlaybackControlsEnabled() {}, renderPlaybackToggle() {},
  });
  invoke("stopMovementTimer", context);
  assert.deepEqual(calls, []);
});

test("Android guards the same feedback, paused media and automatic transition boundaries", async () => {
  const android = await readFile(new URL("../../StreetWorkout/MainActivity.cs", import.meta.url), "utf8");
  assert.match(android, /CancelExerciseFeedback\(\);\s*_reactionDrillView\?\.SetPreviewEnabled\(false\);\s*_exerciseVideo\.Pause\(\);\s*_editingActiveWorkoutSetup = true;/);
  assert.match(android, /void ResumeCountdown\(\)\s*\{\s*if \(!_activityResumed \|\| _editingActiveWorkoutSetup/);
  assert.match(android, /if \(!_countdownActive\) return;\s*if \(previousPhase is null or MovementPhase\.Preparation\)/);
  assert.match(android, /if \(_mediaReady && !_countdownPausedByUser\) ResumeCountdown\(\);/);
  assert.match(android, /_countdownPausedForMediaError = _automaticSequenceStartPending = false;\s*_sessionService\.PauseMovement/);
});
