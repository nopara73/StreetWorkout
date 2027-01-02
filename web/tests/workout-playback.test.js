import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { getMovementDurationMs, getMovementPhaseState, getMovementPresentation, isSequenceContinuationRound } from "../workout.js";

const source = await readFile(new URL("../app.js", import.meta.url), "utf8");
function functionSource(name) {
  return source.match(new RegExp("(?:async )?function " + name + "\\([^)]*\\) \\{[\\s\\S]*?\\n\\}"))[0];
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
      isSequenceContinuationRound,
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

test("pausing between timer updates displays the saved second and progress immediately", () => {
  for (const [remaining, continuation, expected, surface] of [
    [25731, false, "26", "move"], [37000.4, false, "37", "move"],
    [47891, false, "3", "rest"], [45000, false, "45", "move"],
    [43100, true, "44", "move"], [-10, true, "1", "move"],
  ]) {
    const saved = [], currentGroup = { mirrorSequenceMedia: true, isSequenceContinuation: continuation };
    const classList = { toggle() {} };
    const duration = continuation ? 45000 : 50000;
    const context = {
      currentGroup, exerciseCatalog: [], movementRunning: true,
      movementEndsAt: 100000 + remaining, performance: { now: () => 100000 },
      lastMovementPhase: "Preparation", movementTimer: 1, mediaReady: true,
      isSequenceContinuationRound, session: { pauseMovement: (...args) => saved.push(args) },
      getMovementPhaseState, getMovementPresentation, getMovementCountdownDurationMs: () => duration,
      clearInterval() {}, clearReactionCue() {}, setPlaybackControlsEnabled() {},
      setFullPhaseSurface(value) { context.surface = value; },
      setMediaMirrored(value) { context.mirrored = value; },
      persistState() {}, renderPlaybackToggle() {},
      elements: { video: { pause() {} }, movePanel: { classList }, mediaCard: { classList },
        movementCountdown: { textContent: "32" }, movementProgressFill: { style: {} } },
    };
    vm.runInNewContext(["pauseMovement", "renderPersistedMovementCountdown",
      "renderMovementSurface", "renderCountdown"].map(functionSource).join("\n") +
      '\npauseMovement("user"); pauseMovement("user");', context);
    const milliseconds = Math.max(1, Math.trunc(remaining));
    assert.deepEqual(saved, [[currentGroup, milliseconds, true]]);
    assert.equal(context.elements.movementCountdown.textContent, expected);
    assert.equal(context.elements.movementProgressFill.style.transform, `scaleX(${milliseconds / duration})`);
    assert.equal(context.surface, surface);
    assert.equal(context.mirrored, surface === "move");
    assert.equal(context.lastMovementPhase, "Preparation");
    assert.equal(context.movementRunning, false);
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
      restActive: false, reactionDrillView: null, localReplay: null,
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

function replayFixture() {
  const calls = [], downloads = [];
  const video = {
    duration: 1.45, currentTime: 0, style: { setProperty() {} },
    pause() { this.paused = true; }, load() {}, removeAttribute(key) { delete this[key]; },
  };
  const context = {
    localReplay: null, mediaGeneration: 0, reactionDrillView: null, getActiveReactionPlan: () => null,
    movementRunning: true, movementPauseReason: null, lastMovementPhase: "Continuous",
    restActive: false, reactionCueActive: false,
    AbortController, setTimeout, clearTimeout, MEDIA_RECOVERY_TIMEOUT_MS: 12000,
    performance: { now: () => context.now },
    elements: {
      video, readyPanel: { hidden: true }, movePanel: { hidden: false }, startMovement: {}, mediaError: {},
      mediaScrim: { classList: { remove() {} } }, holdFrame: { removeAttribute() {} },
    },
    clearMediaRecoveryTimer() {}, setPlaybackControlsEnabled() {}, cancelDecoderWait() {}, setMediaMirrored() {},
    getExerciseVideoPath: (_, segment) => segment + ".mp4", assetUrl: path => path + "?v=test",
    pauseMovement(reason) { calls.push(reason); context.movementRunning = false; },
    playVideo: () => calls.push("play"), showReviewedHoldFrame: () => calls.push("hold"),
    showMediaError: generation => calls.push(["error", generation]),
    fetch(url, { signal }) {
      return new Promise(resolve => downloads.push({ url, signal, resolve }));
    },
    URL: { createObjectURL: blob => "blob:" + blob, revokeObjectURL: url => calls.push(["release", url]) },
  };
  const methods = [
    "loadExerciseMedia", "resetVideoElement", "replayExerciseLocally", "loadLocalReplay", "handleVideoEnded",
  ];
  vm.runInNewContext(methods.map(functionSource).join("\n"), context);
  context.loadExerciseMedia({ mode: "Repetition" }, { sequenceMediaSegment: "SecondDirection" });
  video.paused = false;
  const seek = time => { context.now = time; video.onseeking(); };
  return { calls, context, downloads, video, seek };
}

test("old video callbacks cannot uncover a new exercise or enable its start button", () => {
  const { context, video } = replayFixture();
  const events = [];
  Object.assign(context, { activeWorkoutSetup: false, document: { hidden: false } });
  context.elements.mediaScrim.classList = {
    remove: () => events.push("cover"), add: () => events.push("reveal"),
  };
  vm.runInNewContext(functionSource("markMediaReady") + "\n" + functionSource("prepareSequenceMediaSegment"), context);
  const oldReady = video.oncanplay, oldPlayback = video.onplaying;
  video.oncanplay();
  assert.equal(context.elements.startMovement.disabled, false);
  context.loadExerciseMedia({ mode: "Repetition" }, { sequenceMediaSegment: "FirstDirection" });
  oldReady();
  oldPlayback();
  video.onloadedmetadata();
  assert.equal(context.elements.startMovement.disabled, true);
  assert.equal(context.mediaReady, false);
  assert.deepEqual(events, ["reveal", "cover"]);
  video.oncanplay();
  assert.equal(context.elements.startMovement.disabled, false);
  assert.equal(context.mediaReady, true);
  assert.deepEqual(events, ["reveal", "cover", "reveal"]);
});

test("a repeated rewind to zero switches the exact directional clip to local replay", async () => {
  const { calls, context, downloads, video, seek } = replayFixture();
  const previousSeek = video.onseeking;
  [0, 1450, 2900, 4350].forEach(seek);
  video.currentTime = 0.75;
  [4360, 4380, 4390].forEach(seek);
  video.currentTime = 0;
  video.paused = true;
  [4400, 4420, 4440].forEach(seek);
  video.paused = false;
  [6000, 6010].forEach(seek);
  assert.equal(downloads.length, 0);
  seek(6020);
  assert.deepEqual(calls, ["buffering"]);
  assert.equal(downloads[0].url, "SecondDirection.mp4?v=test");
  downloads[0].resolve({ ok: true, blob: async () => "same-clip" });
  await new Promise(setImmediate);
  assert.equal(video.src, "blob:same-clip");
  assert.equal(video.loop, false);
  context.movementRunning = true;
  video.paused = false;
  [6030, 6040, 6050].forEach(seek);
  video.loop = true;
  previousSeek();
  assert.equal(downloads.length, 1);
  context.resetVideoElement();
  assert.equal(context.localReplay, null);
  assert.deepEqual(calls.at(-1), ["release", "blob:same-clip"]);
});

test("a rewind that loses all ranges after decoding a frame recovers before it cuts a lap short", async () => {
  const { video, seek, calls, downloads } = replayFixture();
  video.readyState = 4;
  video.buffered = { length: 1 };
  seek(0);
  video.readyState = 1;
  video.buffered = { length: 0 };
  seek(1450);
  assert.equal(downloads.length, 0);
  video.readyState = 4;
  seek(2900);
  assert.deepEqual(calls, ["buffering"]);
  assert.equal(downloads.length, 1);
  downloads[0].resolve({ ok: true, blob: async () => "complete-clip" });
  await new Promise(setImmediate);
  assert.equal(video.src, "blob:complete-clip");
});

test("a late clip cannot replace the next exercise and a failed replay remains retryable", async () => {
  const { context, downloads, video, seek, calls } = replayFixture();
  context.movementRunning = false;
  [0, 10, 20].forEach(seek);
  const staleMetadata = video.onloadedmetadata;
  context.loadExerciseMedia({ mode: "Repetition" }, { sequenceMediaSegment: "FirstDirection" });
  assert.ok(downloads[0].signal.aborted);
  video.currentTime = 1.2;
  context.prepareSequenceMediaSegment = () => { video.currentTime = 0; };
  staleMetadata();
  assert.equal(video.currentTime, 1.2);
  downloads[0].resolve({ ok: true, blob: async () => "old" });
  await new Promise(setImmediate);
  assert.equal(video.src, "FirstDirection.mp4?v=test");
  assert.equal(context.localReplay, null);
  video.paused = false;
  video.currentTime = 0;
  [100, 110, 120].forEach(seek);
  downloads[1].resolve({ ok: false });
  await new Promise(setImmediate);
  assert.deepEqual(calls, [["error", context.mediaGeneration]]);
});

test("a decoder stuck rewinding during buffering recovers without overriding a user pause", async () => {
  const { context, video, downloads, seek, calls } = replayFixture();
  context.movementRunning = false;
  video.paused = true;
  context.movementPauseReason = "user";
  [0, 10, 20].forEach(seek);
  assert.equal(downloads.length, 0);
  context.movementPauseReason = "buffering";
  [30, 40, 50].forEach(seek);
  assert.equal(downloads.length, 1);
  context.movementPauseReason = "user";
  downloads[0].resolve({ ok: true, blob: async () => "paused" });
  await new Promise(setImmediate);
  assert.equal(video.src, "blob:paused");
  assert.equal(context.movementPauseReason, "user");
  assert.deepEqual(calls, []);
});

test("manual loops play only for previews and active motion, and entered holds settle once", () => {
  const { context, calls, video } = replayFixture();
  video.onended();
  assert.deepEqual(calls, []);
  context.localReplay = { url: "blob:clip" };
  video.onended();
  context.reactionCueActive = true;
  context.reactionCueMoving = false;
  video.onended();
  context.movementRunning = false;
  video.onended();
  context.restActive = true;
  video.onended();
  assert.deepEqual(calls, ["play"]);
  context.previewingUpcomingSequenceBlock = true;
  video.onended();
  context.restActive = false;
  context.elements.readyPanel.hidden = false;
  context.elements.movePanel.hidden = true;
  context.mediaExercise = { mode: "Hold" };
  video.onended();
  context.elements.readyPanel.hidden = true;
  context.elements.movePanel.hidden = false;
  video.onended();
  assert.deepEqual(calls, ["play", "play", "play", "hold"]);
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
    movementRunning: true, TIMER_INTERVAL_MS: 100, decoderWaitTimer: null, localReplay: null,
    elements: {
      video, startMovement: {}, mediaError: {},
      mediaScrim: { classList: { remove() { calls.push("cover"); } } },
    },
    setTimeout(fn, delay) { return timers.push({ fn, delay }); },
    clearTimeout(handle) { timers[handle - 1].cancelled = true; },
    setPlaybackControlsEnabled(value) { calls.push(value); },
    pauseMovement(reason) { calls.push(reason); },
    scheduleMediaRecoveryFailure(generation) { calls.push(generation); },
    replayExerciseLocally() { calls.push("local"); },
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

test("a rewind left on the current frame continues from the same point in the local clip", async () => {
  const { video, calls, timers } = waitDuringPlayback({ loop: true, readyState: 2 });
  video.seeking = false;
  video.currentTime = 0.19;
  timers[0].fn();
  assert.deepEqual(calls, ["local"]);
  const replay = replayFixture();
  replay.video.currentTime = 0.19;
  replay.context.replayExerciseLocally();
  replay.video.currentTime = 0;
  replay.downloads[0].resolve({ ok: true, blob: async () => "clip" });
  await new Promise(setImmediate);
  replay.video.onloadedmetadata();
  assert.equal(replay.video.currentTime, 0.19);
});

test("a fully loaded clip can advance without another playing event but a real stop still pauses", () => {
  const { video, calls, timers } = waitDuringPlayback({
    loop: true, readyState: 2, seeking: false, currentTime: 0.5,
  });
  video.currentTime = 0.66;
  timers[0].fn();
  assert.deepEqual(calls, []);
  video.currentTime = 0.76;
  timers[1].fn();
  assert.deepEqual(calls, []);
  timers[2].fn();
  assert.deepEqual(calls, [false, "cover", "buffering", 2]);
});

test("first-frame stalls can replay once without retrying missing ranges or mid-lap stalls", () => {
  for (const loop of [true, false]) {
    const result = waitDuringPlayback({ loop, readyState: 2 });
    result.timers[0].fn();
    assert.deepEqual(result.calls, ["local"]);
  }
  const noRangeAtSeek = waitDuringPlayback({ readyState: 2, buffered: { length: 0 } });
  assert.deepEqual(noRangeAtSeek.calls, ["local"]);
  const partial = waitDuringPlayback({
    readyState: 2, buffered: { length: 1, start: () => 0, end: () => 0.3 },
  });
  assert.deepEqual(partial.calls, [false, "cover", "buffering", 2]);
  const local = waitDuringPlayback({ readyState: 2 });
  local.context.localReplay = { url: "blob:clip" };
  local.timers[0].fn();
  assert.deepEqual(local.calls, [false, "cover", "buffering", 2]);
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

test("a hidden video cannot cover a hold target or pause the active exercise", () => {
  const hidden = waitDuringPlayback({ hidden: true, buffered: { length: 0 } });
  assert.deepEqual(hidden.calls, []);
  assert.deepEqual(hidden.timers, []);
  const justHidden = waitDuringPlayback({ loop: true, readyState: 2 });
  justHidden.video.hidden = true;
  justHidden.timers[0].fn();
  assert.deepEqual(justHidden.calls, []);
});

function movement() {
  const calls = [];
  const context = {
    document: { hidden: false }, activeWorkoutSetup: false, mediaReady: true,
    movementPauseReason: "user", movementRemaining: 26000, movementRunning: false,
    lastMovementPhase: "Continuous", reactionDrillView: null, reactionCueActive: false, localReplay: null,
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

test("pausing at the end of a local replay still lets the next lap resume", () => {
  for (const mode of ["Hold", "Repetition"]) {
    const { context, calls } = movement();
    context.mediaExercise = { mode };
    context.localReplay = { url: "blob:clip" };
    context.elements.video.ended = true;
    invoke("resumeMovement", context);
    assert.deepEqual(calls, mode === "Hold" ? [26000] : [26000, "play"]);
  }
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
