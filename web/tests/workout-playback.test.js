import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source = await readFile(new URL("../app.js", import.meta.url), "utf8");
function invoke(name, context, ...dependencies) {
  const functions = [name, ...dependencies].map(fn =>
    source.match(new RegExp("function " + fn + "\\([^)]*\\) \\{[\\s\\S]*?\\n\\}"))[0]);
  vm.runInNewContext(functions.join("\n") + "\n" + name + "()", context);
}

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
