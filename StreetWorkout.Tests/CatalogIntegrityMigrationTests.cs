using System.Text.Json;
using System.Text.Json.Serialization;
using StreetWorkout.Models;
using StreetWorkout.Services;

namespace StreetWorkout.Tests;

public sealed class CatalogIntegrityMigrationTests
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Converters = { new JsonStringEnumConverter() },
    };

    private static string Asset(string name) =>
        File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Assets", name));

    [Fact]
    public void CatalogIntegrityNamesPreserveCorrectionsButDiscardDifferentActions()
    {
        Exercise[] catalog = JsonSerializer.Deserialize<Exercise[]>(
            Asset("exercises.json"), JsonOptions)!;
        using JsonDocument manifest = JsonDocument.Parse(
            Asset("migration-2026-09-05.json"));
        Dictionary<int, StoredExerciseSnapshot> stored = catalog.ToDictionary(
            e => e.Id,
            e => new StoredExerciseSnapshot(e.Name, e.Video, -e.Id));
        foreach (JsonElement correction in manifest.RootElement
                     .GetProperty("nameCorrections").EnumerateArray()
                     .Concat(manifest.RootElement.GetProperty("identityReplacements").EnumerateArray()))
        {
            int id = correction.GetProperty("id").GetInt32();
            stored[id] = stored[id] with
            {
                Name = correction.GetProperty("previousName").GetString()!,
            };
        }

        int[] replacedIds = manifest.RootElement.GetProperty("identityReplacements")
            .EnumerateArray().Select(entry => entry.GetProperty("id").GetInt32()).ToArray();
        Assert.Equal(17, replacedIds.Length);
        Assert.Equal(stored.Keys.Except(replacedIds).Order(),
            CatalogMigrationRules.ValidatePreservedCatalog(catalog, stored).Order());
        Assert.All(stored, pair => Assert.Equal(-pair.Key, pair.Value.Score));
        stored[138] = stored[138] with { Name = "Unreviewed invented movement" };
        Assert.Throws<InvalidOperationException>(() =>
            CatalogMigrationRules.ValidatePreservedCatalog(catalog, stored));
    }

    [Fact]
    public void DifferentActionReplacementsClearEvenAnatomicallyValidOldPreferences()
    {
        Exercise[] catalog = JsonSerializer.Deserialize<Exercise[]>(Asset("exercises.json"), JsonOptions)!;
        Dictionary<int, Exercise> byId = catalog.ToDictionary(e => e.Id);
        foreach (int id in CatalogMigrationRules.ScoreInvalidationsByRevision[73])
        {
            string slot = MassGroupingTaxonomy.GetResolution(30).Groups.Single(
                group => group.CanonicalGroups.Contains(byId[id].PrimaryCanonicalGroup)).Id;
            var state = new WorkoutState
            {
                CatalogRevision = 72,
                ActiveWorkoutMinutes = 30,
                SelectedExerciseIds = new() { [slot] = id },
                KeptExerciseRootIdsBySelectionGroupId = new() { [slot] = [id] },
                ExerciseScoreAdjustmentsBySelectionGroupId = new() { [slot] = new() { [id] = -2 } },
                ExerciseScoreAdjustmentsByPhase = new()
                {
                    [WorkoutExercisePhase.PeakPerformance] = new() { [id] = -3 },
                },
                LastKeptExerciseIds = [id],
                PendingScoreExerciseId = id,
                PendingScoreValue = -4,
            };
            Assert.True(CatalogMigrationRules.ReconcileWorkoutState(state, byId));
            Assert.Empty(state.SelectedExerciseIds);
            Assert.Empty(state.KeptExerciseRootIdsBySelectionGroupId);
            Assert.Empty(state.ExerciseScoreAdjustmentsBySelectionGroupId);
            Assert.Empty(state.ExerciseScoreAdjustmentsByPhase);
            Assert.Empty(state.LastKeptExerciseIds);
            Assert.Equal(0, state.PendingScoreExerciseId);
            Assert.False(CatalogMigrationRules.ReconcileWorkoutState(state, byId));
        }
    }

    [Fact]
    public void DemonstrationCorrectionsRevalidateOnlyTheAffectedTrainingSlots()
    {
        Exercise[] catalog = JsonSerializer.Deserialize<Exercise[]>(
            Asset("exercises.json"), JsonOptions)!;
        var before = WorkoutCatalogPolicy.ForWorkout(catalog, 115).ToDictionary(e => e.Id);
        var current = WorkoutCatalogPolicy.ForWorkout(catalog, 0).ToDictionary(e => e.Id);
        Assert.Equal(before.Keys.Order(), current.Keys.Order());
        Assert.Equal([124, 636, 914, 1087, 1163, 1165], current.Keys.Where(id =>
            before[id].PrimaryCanonicalGroup != current[id].PrimaryCanonicalGroup ||
            !before[id].SecondaryCanonicalGroups.SequenceEqual(current[id].SecondaryCanonicalGroups)).Order());
        Assert.Equal(current[124].PrimaryCanonicalGroup, current[636].PrimaryCanonicalGroup);
        Assert.Equal(current[124].SecondaryCanonicalGroups, current[636].SecondaryCanonicalGroups);
        Assert.Equal(CanonicalMuscleGroup.AbdominalWall, before[914].PrimaryCanonicalGroup);
        Assert.Equal(CanonicalMuscleGroup.HipFlexors, current[914].PrimaryCanonicalGroup);
        Assert.Equal([CanonicalMuscleGroup.ShoulderAbductors], current[914].SecondaryCanonicalGroups);
        Assert.Equal(current[834].PrimaryCanonicalGroup, current[914].PrimaryCanonicalGroup);
        Assert.Equal(current[834].SecondaryCanonicalGroups, current[914].SecondaryCanonicalGroups);
        Assert.Equal(before[834].SequenceBlocks, current[834].SequenceBlocks);
        Assert.Equal([834, 834, 914, 914], current[834].SequenceBlocks.Select(b => b.ExerciseId));
        Assert.Empty(current[914].SequenceBlocks);
        Assert.Equal(ExerciseSideSequence.Continuous, before[1087].SideSequence);
        Assert.Equal(ExerciseSideSequence.Alternating, current[1087].SideSequence);
        Assert.Equal(before[1087].SequenceBlocks, current[1087].SequenceBlocks);

        foreach (var (id, oldPrimary, newPrimary) in new[]
        {
            (124, CanonicalMuscleGroup.MedialAndDeepKneeExtensors, CanonicalMuscleGroup.MedialAndDeepKneeExtensors),
            (636, CanonicalMuscleGroup.GlutealExtensors, CanonicalMuscleGroup.MedialAndDeepKneeExtensors),
            (1087, CanonicalMuscleGroup.ShoulderAdductorsAndExtensors, CanonicalMuscleGroup.CalfDeepPosteriorLegAndPlantarFoot),
            (1163, CanonicalMuscleGroup.AbdominalWall, CanonicalMuscleGroup.GlutealExtensors),
            (1165, CanonicalMuscleGroup.HipAbductors, CanonicalMuscleGroup.MajorHipAdductors),
        })
        {
            Assert.Equal(oldPrimary, before[id].PrimaryCanonicalGroup);
            Assert.Equal(newPrimary, current[id].PrimaryCanonicalGroup);
            Assert.Equal(before[id].SessionMovementId, current[id].SessionMovementId);
            var previous = before[id].SecondaryCanonicalGroups.Append(oldPrimary).ToHashSet();
            var trained = current[id].SecondaryCanonicalGroups.Append(newPrimary).ToHashSet();
            var slots = MassGroupingTaxonomy.GetResolution(30).Groups
                .Where(group => previous.Contains(Assert.Single(group.CanonicalGroups))).ToArray();
            var state = new WorkoutState
            {
                CatalogRevision = 115,
                SelectedExerciseIds = slots.ToDictionary(g => g.Id, _ => id),
                KeptExerciseRootIdsBySelectionGroupId = slots.ToDictionary(g => g.Id, _ => new HashSet<int> { id }),
                ExerciseScoreAdjustmentsBySelectionGroupId = slots.ToDictionary(g => g.Id,
                    _ => new Dictionary<int, int> { [id] = -2 }),
                ExerciseScoreAdjustmentsByPhase = new()
                {
                    [WorkoutExercisePhase.PeakPerformance] = new() { [id] = -3 },
                },
                LastKeptExerciseIds = [id],
                PendingScoreExerciseId = id,
                PendingScoreValue = -4,
            };

            Assert.True(CatalogMigrationRules.ReconcileWorkoutState(state, current));
            foreach (WorkoutGroup group in slots)
            {
                bool valid = trained.Contains(Assert.Single(group.CanonicalGroups));
                Assert.Equal(valid, state.SelectedExerciseIds.ContainsKey(group.Id));
                Assert.Equal(valid, state.KeptExerciseRootIdsBySelectionGroupId.ContainsKey(group.Id));
                Assert.Equal(valid, state.ExerciseScoreAdjustmentsBySelectionGroupId.ContainsKey(group.Id));
            }
            Assert.Equal(previous.Overlaps(trained), state.LastKeptExerciseIds.Contains(id));
            Assert.Equal(-3, state.ExerciseScoreAdjustmentsByPhase[WorkoutExercisePhase.PeakPerformance][id]);
            Assert.Equal(id, state.PendingScoreExerciseId);
            Assert.Equal(-4, state.PendingScoreValue);
            Assert.False(CatalogMigrationRules.ReconcileWorkoutState(state, current));
        }
    }

    [Fact]
    public void EveryChangedStandaloneTrainingClaimRevalidatesOnlyImpossibleFineSlots()
    {
        Exercise[] catalog = JsonSerializer.Deserialize<Exercise[]>(
            Asset("exercises.json"), JsonOptions)!;
        Dictionary<int, Exercise> byId = catalog.ToDictionary(e => e.Id);
        Dictionary<CanonicalMuscleGroup, string> slotByMuscle =
            MassGroupingTaxonomy.GetResolution(30).Groups.ToDictionary(
                group => Assert.Single(group.CanonicalGroups), group => group.Id);
        using JsonDocument review = JsonDocument.Parse(
            Asset("training-claim-corrections-2026-09-05.json"));
        IReadOnlySet<int> placementChanges =
            CatalogMigrationRules.WorkoutStateInvalidationsByRevision[73];
        int reviewedRoots = 0;
        IReadOnlySet<int> replacedIds = CatalogMigrationRules.ScoreInvalidationsByRevision[73];

        foreach (JsonElement entry in review.RootElement.GetProperty("entries").EnumerateArray())
        {
            // Newly admitted IDs have no historical fine-slot preference.
            if (entry.GetProperty("previousPrimary").ValueKind == JsonValueKind.Null)
            {
                continue;
            }
            int id = entry.GetProperty("id").GetInt32();
            if (replacedIds.Contains(id) || CatalogMigrationRules.PermanentlyRetiredExerciseIds.Contains(id))
            {
                continue;
            }
            Exercise exercise = byId[id];
            if (exercise.SequenceBlocks.Length == 0 ||
                exercise.SequenceBlocks.Any(block => block.ExerciseId != id))
            {
                continue;
            }
            HashSet<CanonicalMuscleGroup> previous = entry
                .GetProperty("previousSecondary").EnumerateArray()
                .Select(value => Enum.Parse<CanonicalMuscleGroup>(value.GetString()!))
                .Append(Enum.Parse<CanonicalMuscleGroup>(entry
                    .GetProperty("previousPrimary").GetString()!)).ToHashSet();
            HashSet<CanonicalMuscleGroup> current = exercise.SecondaryCanonicalGroups
                .Append(exercise.PrimaryCanonicalGroup).ToHashSet();
            if (previous.SetEquals(current))
            {
                continue;
            }
            reviewedRoots++;
            string[] possibleSlots = previous.Union(current)
                .Select(muscle => slotByMuscle[muscle]).ToArray();
            var state = new WorkoutState
            {
                CatalogRevision = 72,
                ActiveWorkoutMinutes = 30,
                SelectedExerciseIds = possibleSlots.ToDictionary(slot => slot, _ => id),
                KeptExerciseRootIdsBySelectionGroupId = possibleSlots
                    .ToDictionary(slot => slot, _ => new HashSet<int> { id }),
                ExerciseScoreAdjustmentsBySelectionGroupId = possibleSlots
                    .ToDictionary(slot => slot, _ => new Dictionary<int, int> { [id] = -2 }),
                ExerciseScoreAdjustmentsByPhase = new()
                {
                    [WorkoutExercisePhase.PeakPerformance] = new() { [id] = -3 },
                },
                LastKeptExerciseIds = [id],
                PendingScoreExerciseId = id,
                PendingScoreValue = -4,
            };

            Assert.True(CatalogMigrationRules.ReconcileWorkoutState(state, byId));
            foreach (CanonicalMuscleGroup muscle in previous.Union(current))
            {
                string slot = slotByMuscle[muscle];
                bool stillTrained = current.Contains(muscle);
                Assert.True(stillTrained ==
                    state.KeptExerciseRootIdsBySelectionGroupId.ContainsKey(slot),
                    $"Keep changed incorrectly for exercise {id}, slot {slot}.");
                Assert.True(stillTrained ==
                    state.ExerciseScoreAdjustmentsBySelectionGroupId.ContainsKey(slot),
                    $"Slot score changed incorrectly for exercise {id}, slot {slot}.");
                Assert.True((stillTrained && !placementChanges.Contains(id)) ==
                    state.SelectedExerciseIds.ContainsKey(slot),
                    $"Selection changed incorrectly for exercise {id}, slot {slot}.");
            }
            Assert.Equal([id], state.LastKeptExerciseIds);
            Assert.Equal(-3, state.ExerciseScoreAdjustmentsByPhase[
                WorkoutExercisePhase.PeakPerformance][id]);
            Assert.Equal(id, state.PendingScoreExerciseId);
            Assert.Equal(-4, state.PendingScoreValue);
            Assert.False(CatalogMigrationRules.ReconcileWorkoutState(state, byId));
        }
        // Revision 95 restores lateral plantarflexor claims on seven roots
        // whose previous/current target sets had otherwise become identical.
        Assert.Equal(374, reviewedRoots);
    }
}
