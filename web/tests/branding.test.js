import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../../", import.meta.url);
const source = (file) => readFile(new URL(file, root), "utf8");

test("Street Workout updates the installed Android app and preserves its workout data", async () => {
  const [project, activity, privacy, preferences, database, strings] = await Promise.all([
    source("StreetWorkout/StreetWorkout.csproj"),
    source("StreetWorkout/MainActivity.cs"),
    source("StreetWorkout/RecoveryPrivacyActivity.cs"),
    source("StreetWorkout/Data/SharedPreferencesWorkoutStateStore.cs"),
    source("StreetWorkout/Data/SqliteExerciseDatabase.cs"),
    source("StreetWorkout/Resources/values/strings.xml"),
  ]);
  assert.match(project, /<ApplicationId>com\.local\.nomadicmethod<\/ApplicationId>/);
  assert.match(project, /<ApplicationTitle>Street Workout<\/ApplicationTitle>/);
  assert.match(activity, /Name = "com\.local\.nomadicmethod\.MainActivity"/);
  assert.match(activity, /Label = "@string\/app_name"/);
  assert.match(privacy, /Name = "com\.local\.nomadicmethod\.RecoveryPrivacyActivity"/);
  assert.match(privacy, /GetString\(Resource.String.app_name\)/);
  assert.match(preferences, /PreferencesName = "nomadic_method_workout_state"/);
  assert.match(database, /DatabaseFileName = "nomadic_method_exercises\.db"/);
  assert.match(strings, /name="app_name">Street Workout<\/string>/);
});

test("instant controls and the loaded app both reopen the existing browser session", async () => {
  const [app, startup, html] = await Promise.all([
    source("web/app.js"), source("web/instant-controls.js"), source("web/index.html"),
  ]);
  assert.match(app, /STORAGE_KEY = "nomadic-method\.workout\.state\.v1"/);
  assert.match(startup, /storageKey = "nomadic-method\.workout\.state\.v1"/);
  assert.match(app, /window\.streetWorkoutStartupControls/);
  assert.match(startup, /window\.streetWorkoutStartupControls = controller/);
  assert.match(html, /<title>Street Workout<\/title>/);
  assert.match(html, /class="street-workout-icon"[^>]+alt="Street Workout"/);
  assert.ok(app.includes("Street Workout is unavailable."));
  assert.ok(app.includes("Reload Street Workout"));
  assert.doesNotMatch([html, app, startup].join("\n"), /Nomadic Method|\bFlux\b/i);
});

test("the setup badge, Android launcher variants and browser icon use the same SW paths", async () => {
  const resources = "StreetWorkout/Resources";
  const [manifest, setup, icon, badge, foreground, monochrome, share] = await Promise.all([
    source("StreetWorkout/AndroidManifest.xml"),
    source(`${resources}/layout/screen_duration.xml`),
    source("tools/branding/street-workout.svg"),
    source(`${resources}/drawable/street_workout_badge.xml`),
    source(`${resources}/drawable/street_workout_icon_foreground.xml`),
    source(`${resources}/drawable/street_workout_icon_monochrome.xml`),
    source("tools/branding/share.svg"),
  ]);
  assert.ok(manifest.includes('android:label="@string/app_name"'));
  assert.ok(setup.includes('android:src="@drawable/street_workout_badge"'));
  assert.ok(setup.includes('android:contentDescription="@string/app_name"'));
  const shapes = [...icon.matchAll(/<path fill="(#[A-F0-9]{6})" d="([^"]+)"/g)];
  assert.equal(shapes.length, 3);
  for (const [, color, path] of shapes) {
    assert.ok(badge.includes(`android:fillColor="${color}" android:pathData="${path}"`));
  }
  for (const [, color, path] of shapes.slice(1)) {
    assert.ok(foreground.includes(`android:fillColor="${color}" android:pathData="${path}"`));
    assert.ok(monochrome.includes(`android:fillColor="#FFFFFF" android:pathData="${path}"`));
    assert.ok(share.includes(`fill="${color}" d="${path}"`));
  }
  for (const name of ["street_workout_appicon", "street_workout_appicon_round"]) {
    assert.ok(manifest.includes(`"@mipmap/${name}"`));
    for (const api of [26, 33]) {
      const adaptive = await source(`${resources}/mipmap-anydpi-v${api}/${name}.xml`);
      assert.ok(adaptive.includes("@drawable/street_workout_icon_foreground"));
      if (api === 33) assert.ok(adaptive.includes("@drawable/street_workout_icon_monochrome"));
    }
    for (const [density, size] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
      await checkPng(`${resources}/mipmap-${density}/${name}.png`, size, size);
    }
  }
});

async function checkPng(file, width, height) {
  const data = await readFile(new URL(file, root));
  assert.equal(data.toString("hex", 0, 8), "89504e470d0a1a0a", file);
  assert.equal(data.readUInt32BE(16), width, file);
  assert.equal(data.readUInt32BE(20), height, file);
}

test("Street Workout has one canonical URL, share card and install name", async () => {
  const html = await source("web/index.html");
  const manifest = JSON.parse(await source("web/manifest.webmanifest"));
  const url = "https://nopara73.github.io/StreetWorkout/";
  assert.ok(html.includes(`rel="canonical" href="${url}"`));
  assert.ok(html.includes(`property="og:url" content="${url}"`));
  assert.ok(html.includes(`property="og:image" content="${url}assets/share.png"`));
  for (const name of ["application-name", "apple-mobile-web-app-title", "og:title"]) {
    assert.ok(html.includes(`"${name}" content="Street Workout"`));
  }
  for (const field of ["name", "short_name"]) assert.equal(manifest[field], "Street Workout");
  for (const field of ["id", "start_url", "scope"]) assert.equal(new URL(manifest[field], url).href, url);
  assert.ok(manifest.icons.some(icon => icon.purpose === "maskable"));
  await checkPng("tools/branding/share.png", 1200, 630);
  await checkPng("tools/branding/github.png", 1280, 640);
  await checkPng("tools/branding/apple-touch-icon.png", 180, 180);
  await checkPng("tools/branding/icon-512.png", 512, 512);
  await checkPng("tools/branding/maskable-512.png", 512, 512);
});
