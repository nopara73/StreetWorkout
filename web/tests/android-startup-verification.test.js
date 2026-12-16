import assert from "node:assert/strict";
import test from "node:test";
import { inspectAndroidStartup } from "../../tools/check-android-startup.mjs";

const setup = `<hierarchy><node package="com.local.nomadicmethod" resource-id="com.local.nomadicmethod:id/duration_minutes_value" text="3"/><node package="com.local.nomadicmethod" resource-id="com.local.nomadicmethod:id/begin_workout_button" enabled="true"/></hierarchy>`;
const exception = `E StreetWorkout: System.InvalidOperationException: The bundled exercise catalog does not satisfy its required invariants.\nE StreetWorkout: at StreetWorkout.MainActivity.InitializeApplicationAsync()`;

test("a live process on the unavailable screen fails startup verification", () => {
  const xml = setup.replace('enabled="true"', 'enabled="false"').replace("</hierarchy>", '<node text="Street Workout is unavailable."/></hierarchy>');
  const result = inspectAndroidStartup({ xml, log: exception, processRunning: true });
  assert.equal(result.ok, false);
  assert.ok(result.issues.includes("the visible UI reports unavailable"));
  assert.ok(result.issues.includes("caught application startup exception"));
});

test("caught startup errors fail even when an enabled control is present", () => {
  assert.equal(inspectAndroidStartup({ xml: setup, log: exception, processRunning: true }).ok, false);
});

test("usable setup controls and a clean startup log pass", () => {
  assert.deepEqual(inspectAndroidStartup({ xml: setup, log: "I StreetWorkout: ready", processRunning: true }),
    { ok: true, screen: "setup", issues: [] });
});

test("a loading screen or absent process cannot count as a successful startup", () => {
  assert.equal(inspectAndroidStartup({ xml: "<hierarchy/>", log: "", processRunning: true }).ok, false);
  assert.equal(inspectAndroidStartup({ xml: setup, log: "", processRunning: false }).ok, false);
});

test("instant setup cannot pass the check for a restored workout", () => {
  const args = { log: "", processRunning: true, expectedScreen: "workout" };
  assert.equal(inspectAndroidStartup({ ...args, xml: setup }).ok, false);
  const xml = setup.replace("duration_minutes_value", "exercise_name").replace("begin_workout_button", "start_button");
  assert.equal(inspectAndroidStartup({ ...args, xml }).ok, true);
  const done = setup.replace("duration_minutes_value", "completion_mark").replace("begin_workout_button", "done_button");
  assert.equal(inspectAndroidStartup({ ...args, xml: done, expectedScreen: "completion" }).ok, true);
});

test("enabled controls cannot hide an Android stall in the current process", () => {
  const args = { xml: setup, log: "", processRunning: true, pid: "35" };
  const anrEvents = "I/am_anr: [0,35,com.local.nomadicmethod,123,Input dispatching timed out]";
  assert.equal(inspectAndroidStartup({ ...args, anrEvents }).ok, false);
  assert.equal(inspectAndroidStartup({ ...args, anrEvents, pid: "36" }).ok, true);
  assert.equal(inspectAndroidStartup({ ...args, anrEvents: anrEvents.replace("com.local.nomadicmethod", "other") }).ok, true);
  const xml = setup.replace("</hierarchy>", '<node resource-id="android:id/aerr_wait"/></hierarchy>');
  assert.equal(inspectAndroidStartup({ ...args, xml }).ok, false);
});
