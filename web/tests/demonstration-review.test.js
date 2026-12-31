import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getWorkoutCatalog } from "../workout.js";
import { beforeNameReview, reviewedAssetHash } from "./catalog-review-history.js";

const read = path => readFileSync(new URL("../../" + path, import.meta.url));
const hash = data => createHash("sha256").update(data).digest("hex");
const document = JSON.parse(read("docs/catalog-audit/demonstration-review-2027-01-01.json"));
const catalog = JSON.parse(read("StreetWorkout/Assets/exercises.json"));
const drills = JSON.parse(read("StreetWorkout/Assets/reaction_drills.json"));
const continuous = new Map(drills.continuousPlans.map(p => [p.exerciseId, p]));
const byId = new Map(catalog.map(e => [e.id, e]));
const previous = new Map(getWorkoutCatalog(catalog, 115).map(e => [e.id, e]));
const metadataHash = exercise => hash(JSON.stringify(beforeNameReview(exercise)));
const dimensions = ["Metadata", "FullLoop", "Crop", "LoopSeam", "PlaybackSpeed",
  "Mirroring", "Travel", "HoldFrame", "Equipment", "Workout"];

test("demonstration amendments preserve the complete revision 115 record and require explicit review", () => {
  assert.equal(document.schemaVersion, 1);
  assert.equal(document.catalogRevision, 116);
  assert.equal(document.status, "PASS");
  assert.equal(document.entries.length, 440);
  assert.equal(new Set(document.entries.map(entry => entry.id)).size, document.entries.length);
  // Fingerprint the old generator inputs and complete runtime sets independently
  // of the replacements, including exercises predating the individual audits.
  const baseline = document.entries.map(({ id, previousMetadataSha256, previousAssets, previousSource }) =>
    [id, previousMetadataSha256, previousAssets, previousSource]);
  assert.equal(hash(JSON.stringify(baseline)), "08bbd57d63abaece44ab5ee38a68008751fe6e7215ebb7d9730ac9ca90f58bf4");
  const changedHolds = [];
  for (const entry of document.entries) {
    const { id, previousSource, source } = entry;
    const exercise = byId.get(id);
    const before = { ...previous.get(id), holdFramePercent: previousSource.HoldFramePercent };
    assert.equal(entry.previousMetadataSha256, metadataHash(before), String(id));
    assert.equal(entry.metadataSha256, metadataHash(exercise), String(id));
    assert.equal(entry.name, exercise.name);
    assert.equal(source.HoldFramePercent, exercise.holdFramePercent);
    if (source.HoldFramePercent !== before.holdFramePercent) changedHolds.push(id);
    assert.equal(source.Human, true);
    assert.equal(source.Video, true);
    assert.equal(source.PingPong, false);
    assert.equal(source.MirrorForAlternation, false);
    assert.ok(entry.observedAction.trim() && entry.method.trim() && Number.isFinite(Date.parse(entry.reviewedAt)));
    assert.deepEqual(Object.keys(entry.checks).sort(), [...dimensions].sort());
    for (const [key, check] of Object.entries(entry.checks)) {
      assert.ok(check.reason.trim(), String(id));
      assert.equal(check.status, key === "HoldFrame" && exercise.mode !== "Hold" ? "NOT_APPLICABLE" : "PASS");
    }
    const card = "docs/catalog-audit/evidence/2027-01-01-demonstrations/" + String(id).padStart(4, "0") + ".webp";
    assert.deepEqual(entry.evidence, [card]);
    assert.equal(hash(read(card)), entry.evidenceSha256, card);
    assert.deepEqual(Object.keys(entry.assets), Object.keys(entry.previousAssets));
    for (const [path, beforeHash] of Object.entries(entry.previousAssets)) {
      const afterHash = reviewedAssetHash(id, path, beforeHash);
      assert.notEqual(afterHash, beforeHash, path);
      assert.equal(hash(read("StreetWorkout/Assets/" + path)), afterHash, path);
    }
  }
  assert.deepEqual(changedHolds, [1123, 1173, 1204]);
});

test("unrelated historical footage cannot inherit a demonstration review", () => {
  for (const id of [1087, 1173, 1753]) {
    const { previousAssets } = document.entries.find(entry => entry.id === id);
    for (const path of Object.keys(previousAssets)) {
      assert.throws(() => reviewedAssetHash(id, path, "0".repeat(64)), /Missing earlier review/);
    }
  }
});

test("saved response inputs remain exact and continuous drills change only the reviewed video", () => {
  const reviews = new Map(document.entries.map(entry => [entry.id, entry]));
  const archived = new Set();
  for (const action of drills.families.flatMap(family => family.actions)) {
    const review = reviews.get(action.sourceId);
    if (!review) continue;
    const { video } = byId.get(action.sourceId);
    const path = "tools/ReviewedReactionSources/" + video.split("/").at(-1);
    assert.equal(hash(read(path)), action.sourceVideoSha256);
    assert.equal(review.previousAssets[video], action.sourceVideoSha256);
    assert.notEqual(review.assets[video], action.sourceVideoSha256);
    assert.deepEqual(review.source, { ...review.previousSource, Crop: review.source.Crop });
    archived.add(action.sourceId);
  }
  assert.deepEqual([...archived].sort((a, b) => a - b),
    [31, 173, 174, 178, 182, 193, 251, 268, 279, 280, 804, 954, 1754, 1755]);

  // Restore just the six hashes to verify the entire previous definition,
  // including every prompt, source segment, starting side and loop duration.
  const original = structuredClone(drills);
  const updated = [];
  for (const plan of original.continuousPlans) {
    const review = reviews.get(plan.exerciseId);
    if (!review) continue;
    const { video } = byId.get(plan.exerciseId);
    assert.equal(plan.videoSha256, review.assets[video]);
    plan.videoSha256 = review.previousAssets[video];
    updated.push(plan.exerciseId);
  }
  assert.deepEqual(updated, [248, 341, 647, 831, 954, 960]);
  assert.equal(hash(JSON.stringify(original)), "1353da8a7fe97b9ed126ebe6c19f25542e907b92da109de554c10224c3902f96");
});

test("timed workout evidence covers every revised side, direction, hold and freeze cue", () => {
  let blockCount = 0;
  for (const { id, assets, source, workoutReplay: replay } of document.entries) {
    const exercise = byId.get(id);
    const sequence = byId.get(replay.ownerId).sequenceBlocks;
    const indices = sequence.flatMap((b, i) => b.exerciseId === id ? [i] : []);
    assert.ok(indices.length > 0);
    assert.deepEqual(replay.blocks.map(b => b.index), indices);
    assert.equal(replay.ready, true);
    assert.equal(replay.prepareSeconds, indices[0] === 0 ? 5 : 0);
    assert.equal(replay.realTimePlayback, true);
    assert.deepEqual(replay.errors, []);
    const elapsed = Date.parse(replay.endedAt) - Date.parse(replay.startedAt);
    assert.ok(elapsed >= 60_000 * indices.length + replay.prepareSeconds * 1000, String(id));
    const still = exercise.presentation === "Still";
    const expected = Object.keys(assets).filter(path => path.endsWith(still ? ".png" : ".mp4"));
    assert.deepEqual(replay.displayedAssets, expected);
    for (const b of replay.blocks) {
      blockCount++;
      const authored = sequence[b.index];
      assert.deepEqual([b.mirror, b.side, b.direction, b.segment],
        [authored.mirrorMedia, authored.sideCue, authored.directionCue, authored.mediaSegment]);
      assert.equal(b.seconds, 45);
      assert.ok(b.announcement.trim());
      if (authored.directionCue !== "None") {
        assert.ok(b.announcement.split(", ").includes(authored.directionCue), String(id));
      }
      if (authored.sideCue.startsWith("Screen")) {
        const side = authored.sideCue === "ScreenLeft" ? "Left side" : "Right side";
        assert.ok(b.announcement.startsWith(side), String(id));
      }
      assert.equal(b.countdown, true);
      assert.equal(b.restSeconds, 15);
      assert.equal(b.restPhase, b.index + 1 === sequence.length ? "feedback" : "rest");
      assert.ok(Math.abs(b.elapsedMilliseconds - 45_000) < 500 && b.samples >= 45);
      assert.equal(b.view[0], b.view[1]);
      assert.ok(b.view[0] >= 256 && b.view[0] <= Math.min(...replay.viewport));
      if (still) {
        assert.equal(b.wraps, undefined);
        continue;
      }
      const seconds = b.segment === "SecondDirection" && source.DirectionDurationSeconds != null
        ? source.DirectionDurationSeconds : source.DurationSeconds;
      assert.ok(Math.abs(b.durationMs - 1000 * seconds) <= 100, String(id));
      assert.equal(b.rate, 1);
      assert.equal(b.muted, true);
      assert.ok(b.startingMs >= 0 && b.wraps > 0);
      const lead = continuous.get(id);
      if (lead) {
        assert.equal(b.announcement, "Keep moving. Green chooses the first side of the next pair.");
        // Continuous plans keep playing through preparation on the same decoder.
        assert.ok(b.startingMs < b.durationMs);
        assert.equal(b.blobSha256, lead.videoSha256);
        assert.ok(Math.abs(b.durationMs - 1000 * lead.durationSeconds) < 50);
        assert.equal(b.firstSide, lead.firstSide);
        assert.deepEqual(new Set(b.sideChoices), new Set(["Left", "Right"]));
        assert.equal(b.cueTrackHeight, 56);
        assert.deepEqual(b.stage, [b.view[0] + b.cueTrackHeight, b.view[1]]);
      } else {
        assert.ok(b.startingMs <= 315);
        assert.equal(b.sideChoices, undefined);
      }
      assert.equal((b.reactionFreezes ?? 0) > 0, exercise.reactionCueLevel > 0);
      if (exercise.reactionCueLevel > 0) {
        const size = Math.min(72, Math.max(40, Math.round(b.view[0] * 0.17)));
        assert.deepEqual(b.cueBox, [8, 8, size, size]);
        assert.ok(b.announcement.endsWith("Move on green. Freeze on red. 45 seconds."));
        assert.ok(!b.announcement.startsWith("Move."));
      }
    }
  }
  assert.equal(blockCount, 659);
});
