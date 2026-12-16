import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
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

test("retired names are absent from product files except for update and storage identifiers", async () => {
  const retired = /nomad(?:ic)?[ _.-]*method|\bflux\b/i;
  const stable = new Map([
    ["StreetWorkout/StreetWorkout.csproj", "com.local.nomadicmethod"],
    ["StreetWorkout/MainActivity.cs", "com.local.nomadicmethod.MainActivity"],
    ["StreetWorkout/RecoveryPrivacyActivity.cs", "com.local.nomadicmethod.RecoveryPrivacyActivity"],
    ["StreetWorkout/Data/SharedPreferencesWorkoutStateStore.cs", "nomadic_method_workout_state"],
    ["StreetWorkout/Data/SqliteExerciseDatabase.cs", "nomadic_method_exercises.db"],
    ["web/app.js", "nomadic-method.workout.state.v1"],
    ["web/instant-controls.js", "nomadic-method.workout.state.v1"],
  ]);
  async function check(folder) {
    for (const entry of await readdir(new URL(folder + "/", root), { withFileTypes: true })) {
      const file = folder + "/" + entry.name;
      if (entry.isDirectory() && ["bin", "obj", "dist", "node_modules", "tests"].includes(entry.name)) continue;
      assert.ok(!retired.test(entry.name), file);
      if (entry.isDirectory()) await check(file);
      else if (/\.(?:cs|csproj|xml|html|css|m?js|webmanifest|json|svg)$/i.test(file)) {
        let contents = await source(file);
        if (stable.has(file)) contents = contents.replace(stable.get(file), "");
        assert.ok(!retired.test(contents), file);
      }
    }
  }
  for (const folder of ["StreetWorkout", "web", "tools/branding"]) await check(folder);
});

test("the setup screen, Android launcher, browser and cards retain the original ribbon logo", async () => {
  const resources = "StreetWorkout/Resources";
  const [manifest, setup, icon, foreground, monochrome, share, colors] = await Promise.all([
    source("StreetWorkout/AndroidManifest.xml"),
    source(`${resources}/layout/screen_duration.xml`),
    source("tools/branding/street-workout.svg"),
    source(`${resources}/drawable/street_workout_icon_foreground.xml`),
    source(`${resources}/drawable/street_workout_icon_monochrome.xml`),
    source("tools/branding/share.svg"),
    source(`${resources}/values/colors.xml`),
  ]);
  assert.ok(manifest.includes('android:label="@string/app_name"'));
  assert.ok(setup.includes('android:src="@mipmap/street_workout_appicon"'));
  assert.ok(setup.includes('android:contentDescription="@string/app_name"'));
  // The pre-rename SVG is the reference. Normalize text checkouts on Windows.
  const svg = icon.replaceAll("\r\n", "\n");
  assert.equal(createHash("sha256").update(svg).digest("hex"),
    "06c67c4bc8a6bbfda21f5c666dc423f9655a1a0184031522ac76fc7dbc077137");
  const emblem = svg.match(/<g transform="[^"]+">[\s\S]*?<\/g>/)[0];
  const round = await source("tools/branding/street-workout-round.svg");
  assert.ok(round.replaceAll("\r\n", "\n").includes(emblem));
  assert.ok(share.replaceAll("\r\n", "\n").includes(emblem));
  const shapes = [...emblem.matchAll(/<path d="([^"]+)" fill="(#[A-F0-9]{6})"/g)];
  assert.equal(shapes.length, 4);
  const androidPaths = xml => [...xml.matchAll(/android:fillColor="([^"]+)"\s+android:pathData="([^"]+)"/g)]
    .map(([, fill, path]) => ({ fill, path }));
  const expected = shapes.map(([, path, color]) => {
    const resource = color === "#F5EFE7" ? "brand_bone" : "brand_chartreuse";
    assert.ok(colors.includes(`name="${resource}">${color}</color>`));
    return { fill: `@color/${resource}`, path };
  });
  assert.deepEqual(androidPaths(foreground), expected);
  assert.deepEqual(androidPaths(monochrome), expected.map(({ path }) => ({ fill: "#FFFFFFFF", path })));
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
