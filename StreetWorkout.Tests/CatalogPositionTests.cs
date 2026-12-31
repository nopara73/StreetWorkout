using System.Text.Json;
using System.Text.Json.Serialization;
using StreetWorkout.Models;
using StreetWorkout.Services;

namespace StreetWorkout.Tests;

public sealed class CatalogPositionTests
{
    private static readonly JsonSerializerOptions Options = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() },
    };
    private static Exercise[] Catalog() => JsonSerializer.Deserialize<Exercise[]>(File.ReadAllText(
        Path.Combine(AppContext.BaseDirectory, "Assets", "exercises.json")), Options)!;

    [Fact]
    public void ExpandedMovementPracticePoolOnlyAppliesToNewWorkouts()
    {
        Exercise[] catalog = Catalog();
        IReadOnlyList<Exercise> prior = WorkoutCatalogPolicy.ForWorkout(catalog, 114);
        IReadOnlyList<Exercise> expanded = WorkoutCatalogPolicy.ForWorkout(catalog, 115);
        Assert.DoesNotContain(prior, e => e.Id is >= 1774 and <= 1942);
        Assert.Equal(Enumerable.Range(1774, 169), expanded.ExceptBy(prior.Select(e => e.Id), e => e.Id)
            .Select(e => e.Id).Order());
        Assert.Equal(Enumerable.Range(1774, 169), WorkoutCatalogPolicy.ForWorkout(catalog, 0)
            .Where(e => e.Id is >= 1774 and <= 1942).Select(e => e.Id).Order());

        var priorMovements = prior.Select(WorkoutModifierPolicy.GetSessionMovementId);
        var newMovements = expanded.Select(WorkoutModifierPolicy.GetSessionMovementId).Except(priorMovements);
        Assert.Equal(165, newMovements.Count());
    }

    [Fact]
    public void MovementPracticeRestrictionsFollowTheDemonstratedContactsAndClaps()
    {
        var exercises = Catalog().ToDictionary(e => e.Id);
        const WorkoutModifiers defaults = ExerciseSessionService.DefaultWorkoutModifiers;
        Assert.True(WorkoutModifierPolicy.IsCompatible(exercises[1833], defaults));
        Assert.False(WorkoutModifierPolicy.IsCompatible(exercises[1810], defaults));
        Assert.True(WorkoutModifierPolicy.IsCompatible(exercises[1810], defaults | WorkoutModifiers.Floor));
        Assert.False(WorkoutModifierPolicy.IsCompatible(exercises[1942], defaults));
        Assert.True(WorkoutModifierPolicy.IsCompatible(exercises[1942], defaults & ~WorkoutModifiers.Silence));
    }

    [Fact]
    public void MovementPracticeAdmissionsLeaveUnfinishedWorkoutsOnTheirOriginalCatalog()
    {
        Exercise[] catalog = Catalog();
        int[] added = Enumerable.Range(1759, 15).ToArray();
        int[] IdsFor(int revision) => WorkoutCatalogPolicy.ForWorkout(catalog, revision)
            .Where(e => added.Contains(e.Id)).Select(e => e.Id).Order().ToArray();

        Assert.Empty(IdsFor(113));
        Assert.Equal(added, IdsFor(114));
        Assert.Equal(added, IdsFor(0));

        const WorkoutModifiers defaults = ExerciseSessionService.DefaultWorkoutModifiers;
        Exercise walking = catalog.Single(e => e.Id == 1771);
        Assert.True(WorkoutModifierPolicy.IsCompatible(catalog.Single(e => e.Id == 1773), defaults));
        Assert.False(WorkoutModifierPolicy.IsCompatible(walking, defaults));
        Assert.True(WorkoutModifierPolicy.IsCompatible(walking, defaults | WorkoutModifiers.RoomLocomotion));

        foreach (int id in new[] { 1765, 1772, 1773 })
        {
            Exercise holdOrSweep = catalog.Single(e => e.Id == id);
            Assert.Equal(new[] { false, true }, holdOrSweep.SequenceBlocks.Select(b => b.MirrorMedia));
            Assert.Equal(2, WorkoutSequencePolicy.GetBlockCount(holdOrSweep, 3));
        }
    }

    [Fact]
    public void EveryReviewedFixedPositionSurvivesItsWholeOwningSequence()
    {
        Exercise[] catalog = Catalog();
        using JsonDocument cases = JsonDocument.Parse(File.ReadAllText(
            Path.Combine(AppContext.BaseDirectory, "Assets", "catalog-position-cases.json")));
        foreach (JsonElement c in cases.RootElement.EnumerateArray())
        {
            int id = c.GetProperty("id").GetInt32();
            Exercise exercise = catalog.Single(e => e.Id == id);
            Assert.Equal(c.GetProperty("sideSequence").GetString(), exercise.SideSequence.ToString());
            Assert.True(exercise.SideSequence.UsesTimedSides());
            foreach (Exercise owner in catalog.Where(e => e.SequenceBlocks.Any(b => b.ExerciseId == id)))
            {
                ExerciseSequenceBlock[] pair = owner.SequenceBlocks.Where(b => b.ExerciseId == id).ToArray();
                Assert.Equal(new[] { false, true }, pair.Select(b => b.MirrorMedia));
                Assert.Equal(new[] { WorkoutBlockAccent.Blue, WorkoutBlockAccent.Red }, pair.Select(b =>
                    WorkoutDisplayPolicy.GetAccent(MassGroupingTaxonomy.GetResolution(30).Groups[0] with { SequenceSideCue = b.SideCue })));
                Assert.False(WorkoutSequencePolicy.CanUseSingleDirection(owner));
                foreach (int minutes in new[] { 3, 5, 7, 10, 15, 20, 30, 60, 90 })
                    Assert.Equal(owner.SequenceBlocks.Length, WorkoutSequencePolicy.GetBlockCount(owner, minutes));
            }
        }
    }

    [Fact]
    public void Revision99PreservesAllOriginalProtocolsAndLinkedMembers()
    {
        Exercise[] catalog = Catalog();
        using Stream source = typeof(WorkoutProtocolHistory).Assembly.GetManifestResourceStream("StreetWorkout.WorkoutProtocolHistory")!;
        using JsonDocument history = JsonDocument.Parse(source);
        IReadOnlyList<Exercise> restored = WorkoutCatalogPolicy.ForWorkout(catalog, 99);
        foreach (JsonElement old in history.RootElement.GetProperty("exercises").EnumerateArray())
        {
            Exercise actual = restored.Single(e => e.Id == old.GetProperty("id").GetInt32());
            Assert.Equal(old.GetProperty("sideSequence").GetString(), actual.SideSequence.ToString());
            Assert.Equal(old.GetProperty("directionSequence").GetString(), actual.DirectionSequence.ToString());
            Assert.Equal(JsonSerializer.Deserialize<ExerciseSequenceBlock[]>(old.GetProperty("sequenceBlocks"), Options), actual.SequenceBlocks);
        }
        Assert.Equal(catalog.Where(exercise => !WorkoutCatalogPolicy.ArchivedReactionExerciseIds.Contains(exercise.Id)),
            WorkoutCatalogPolicy.ForWorkout(catalog, CatalogMigrationRules.CurrentCatalogRevision));
    }

    public static TheoryData<int, int, string> Checkpoints
    {
        get
        {
            var checkpoints = new TheoryData<int, int, string>();
            foreach (var (revision, id) in new[]
                     { (99, 103), (99, 1144), (99, 307), (115, 124), (115, 636), (115, 914), (115, 1087), (115, 1163), (115, 1165), (115, 1299) })
                foreach (string phase in new[] { "Ready", "Movement", "Rest" })
                    checkpoints.Add(revision, id, phase);
            return checkpoints;
        }
    }

    [Theory]
    [MemberData(nameof(Checkpoints))]
    public void RetainsOriginalPositionsClaimsAndCheckpointsBeforeInitialization(int revision, int id, string phase)
    {
        DateTimeOffset now = DateTimeOffset.Parse("2026-10-29T00:00:00Z");
        Exercise[] catalog = Catalog();
        var legacy = WorkoutCatalogPolicy.ForWorkout(catalog, revision).ToArray();
        // Selection scores belong to complete owning sequences, including
        // zero-block linked members; raise the whole sequence for this fixture.
        Exercise owner = legacy.Single(e => e.SequenceBlocks.Any(b => b.ExerciseId == id));
        HashSet<int> members = owner.SequenceBlocks.Select(b => b.ExerciseId).ToHashSet();
        foreach (Exercise exercise in legacy.Concat(catalog).Where(e => members.Contains(e.Id)))
            exercise.Score = 100000;
        var service = new ExerciseSessionService(legacy, new Random(1), () => now);
        var state = new WorkoutState();
        foreach (WorkoutExercisePhase scorePhase in new[] { WorkoutExercisePhase.Warmup, WorkoutExercisePhase.PeakPerformance, WorkoutExercisePhase.Fatigued })
            state.ExerciseScoreAdjustmentsByPhase[scorePhase] = new() { [owner.Id] = 100000 };
        service.Initialize(state);
        service.StartWorkout(state, 60, WorkoutModifiers.Floor | WorkoutModifiers.Elevation | WorkoutModifiers.UpperBodyClothing);
        WorkoutGroup current = service.GetActiveGroups(state).First(g => service.GetSelectedExercise(state, g).Id == id);
        while (service.GetNextGroup(state)!.Id != current.Id)
        {
            WorkoutGroup next = service.GetNextGroup(state)!;
            service.BeginRest(state, next, now.AddSeconds(15).ToUnixTimeMilliseconds());
            if (service.IsIntermediateSequenceBlock(state, next)) service.AdvanceSequence(state, next);
            else service.RecordOutcome(state, next, true);
            service.ClearPendingRest(state);
        }
        if (phase == "Movement") service.BeginMovement(state, current, 28000, now.AddSeconds(28).ToUnixTimeMilliseconds());
        if (phase == "Rest") service.BeginRest(state, current, now.AddSeconds(15).ToUnixTimeMilliseconds());
        state.CatalogRevision = revision;
        state.ActiveCatalogRevision = 0; // Legacy records infer the workout revision at every command boundary.
        state.KeptExerciseRootIdsBySelectionGroupId[current.SelectionKey] = [owner.Id];
        WorkoutGroup[] rounds = service.GetActiveGroups(state).ToArray();
        string prior = JsonSerializer.Serialize(state);
        string history = JsonSerializer.Serialize(state.ActiveWorkoutSession);
        string keeps = JsonSerializer.Serialize(state.KeptExerciseRootIdsBySelectionGroupId);
        string feedback = JsonSerializer.Serialize(state.ExerciseScoreAdjustmentsByPhase);
        service = new ExerciseSessionService(catalog, new Random(3), () => now.AddDays(1));
        Assert.Equal(rounds, service.GetActiveGroups(state));
        Assert.Equal(current.Id, service.GetNextGroup(state)!.Id);
        Assert.Equal(prior, JsonSerializer.Serialize(state));
        service.RestoreAfterReopen(state);
        Assert.Equal(revision, state.ActiveCatalogRevision);
        Assert.Equal(rounds, service.GetActiveGroups(state));
        Assert.Equal(history, JsonSerializer.Serialize(state.ActiveWorkoutSession));
        Assert.Equal(keeps, JsonSerializer.Serialize(state.KeptExerciseRootIdsBySelectionGroupId));
        Assert.Equal(feedback, JsonSerializer.Serialize(state.ExerciseScoreAdjustmentsByPhase));
        Exercise original = legacy.Single(e => e.Id == id);
        Exercise restored = service.GetSelectedExercise(state, current);
        Assert.Equal(original.SequenceBlocks, restored.SequenceBlocks);
        Assert.Equal(original.SideSequence, restored.SideSequence);
        Assert.Equal(original.DirectionSequence, restored.DirectionSequence);
        Assert.Equal(original.PrimaryCanonicalGroup, restored.PrimaryCanonicalGroup);
        Assert.Equal(original.SecondaryCanonicalGroups, restored.SecondaryCanonicalGroups);
        if (phase == "Movement")
        {
            Assert.True(state.PendingMovementPausedByUser);
            Assert.Equal(28000, state.PendingMovementMillisecondsRemaining);
        }
        if (phase == "Rest")
        {
            Assert.True(state.PendingRestPausedByUser);
            Assert.Equal(15000, state.PendingRestMillisecondsRemaining);
        }
        int minimum = service.GetMinimumActiveWorkoutMinutes(state);
        service.ResizeActiveWorkout(state, minimum);
        Assert.Equal(current.Id, service.GetNextGroup(state)!.Id);
        Assert.Equal(keeps, JsonSerializer.Serialize(state.KeptExerciseRootIdsBySelectionGroupId));
        Assert.Equal(minimum < 60 ? 1 : 0, state.ActiveWorkoutSession!.DurationChanges.Count);
    }
}
