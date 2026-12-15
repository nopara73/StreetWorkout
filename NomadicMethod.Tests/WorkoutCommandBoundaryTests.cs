using System.Text.Json;
using System.Text.Json.Serialization;
using NomadicMethod.Models;
using NomadicMethod.Services;

namespace NomadicMethod.Tests;

public sealed class WorkoutCommandBoundaryTests
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() },
    };
    private static readonly DateTimeOffset Now = new(2026, 10, 21, 0, 0, 0, TimeSpan.Zero);
    private static Exercise[] Catalog() => JsonSerializer.Deserialize<Exercise[]>(File.ReadAllText(
        Path.Combine(AppContext.BaseDirectory, "Assets", "exercises.json")), JsonOptions)!;
    private static WorkoutState Copy(WorkoutState state) => JsonSerializer.Deserialize<WorkoutState>(JsonSerializer.Serialize(state))!;
    private static ExerciseSessionService Service(Exercise[] catalog) => new(catalog, new Random(4), () => Now);
    private static (Exercise[], ExerciseSessionService, WorkoutState) Checkpoint(string phase)
    {
        Exercise[] catalog = Catalog();
        foreach (Exercise exercise in catalog.Where(WorkoutSequencePolicy.CanUseSingleDirection)) exercise.Score = 10000;
        var service = Service(catalog);
        var state = new WorkoutState();
        service.Initialize(state);
        service.StartWorkout(state, 10, WorkoutModifiers.None);
        WorkoutGroup first = service.GetNextGroup(state)!;
        service.BeginRest(state, first, Now.AddSeconds(15).ToUnixTimeMilliseconds());
        if (first.IsFinalSequenceRound) service.RecordOutcome(state, first, keep: true);
        else service.AdvanceSequence(state, first);
        service.ClearPendingRest(state);
        WorkoutGroup current = service.GetNextGroup(state)!;
        if (phase == "movement")
        {
            service.BeginMovement(state, current, 27000, Now.AddSeconds(27).ToUnixTimeMilliseconds());
            service.PauseMovement(state, current, 27000, true);
        }
        if (phase == "rest") service.BeginRest(state, current, Now.AddSeconds(15).ToUnixTimeMilliseconds());
        return (catalog, service, state);
    }

    [Fact]
    public void RepeatedRestStartLeavesTheCompletedWorkAndPendingFeedbackUntouched()
    {
        var catalog = Catalog();
        var service = Service(catalog);
        var state = new WorkoutState();
        service.Initialize(state);
        service.StartWorkout(state, 3, WorkoutModifiers.None);
        var group = service.GetNextGroup(state)!;
        service.BeginRest(state, group, Now.AddSeconds(15).ToUnixTimeMilliseconds());
        service.PauseRest(state, group, 7500);
        Assert.True(service.SetPendingRestFeedback(state, ExerciseOutcome.TooHard));
        state.PendingRestMediaPositionMilliseconds = 4200;
        string checkpoint = JsonSerializer.Serialize(state);
        var later = new ExerciseSessionService(catalog, new Random(4), () => Now.AddHours(3));
        later.BeginRest(state, group, Now.AddHours(3).AddSeconds(15).ToUnixTimeMilliseconds());
        Assert.Equal(checkpoint, JsonSerializer.Serialize(state));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void AutomaticLightDecisionSurvivesAFullRestDateAndSettingsEdits(bool automatic)
    {
        var catalog = Catalog();
        var state = new WorkoutState();
        if (automatic)
            state.WorkoutHistory = Enumerable.Range(1, 3).Select(i => new WorkoutSessionLog
            {
                SessionId = i,
                StartedAtUnixMilliseconds = Now.AddDays(i - 4).ToUnixTimeMilliseconds(),
                EndedAtUnixMilliseconds = Now.AddDays(i - 4).AddHours(1).ToUnixTimeMilliseconds(),
                WorkoutMinutes = 60, Status = WorkoutSessionStatus.Completed,
            }).ToList();
        var service = new ExerciseSessionService(catalog, new Random(4), () => Now, TimeZoneInfo.Utc);
        service.Initialize(state);
        service.StartWorkout(state, 3, automatic ? WorkoutModifiers.None : WorkoutModifiers.Light);
        Assert.Equal(automatic, state.ActiveWorkoutSession!.AutomaticLightRequiredAtStart);
        state = Copy(state);
        var restored = new ExerciseSessionService(catalog, new Random(4), () => Now.AddDays(3), TimeZoneInfo.Utc);
        restored.RestoreAfterReopen(state);
        Assert.Equal(automatic, restored.IsAutomaticLightDayDue(state));
        Assert.Equal(automatic, restored.GetDefaultWorkoutModifiers(state).HasFlag(WorkoutModifiers.Light));
        restored.ReconfigureActiveWorkout(state, WorkoutModifiers.None, restored.GetNextGroup(state)!.Id);
        Assert.Equal(automatic, state.ActiveWorkoutModifiers.HasFlag(WorkoutModifiers.Light));
        restored.EndActiveWorkout(state);
        Assert.False(restored.IsAutomaticLightDayDue(state));
        Assert.False(restored.GetDefaultWorkoutModifiers(state).HasFlag(WorkoutModifiers.Light));
    }

    [Fact]
    public void EndKeepsLoggedHeartsEvenWithoutTheUnfinishedLineup()
    {
        var catalog = Catalog();
        var service = Service(catalog);
        var state = new WorkoutState();
        service.Initialize(state);
        service.StartWorkout(state, 3, WorkoutModifiers.None);
        var group = service.GetNextGroup(state)!;
        service.BeginRest(state, group, Now.AddSeconds(15).ToUnixTimeMilliseconds());
        service.RecordOutcome(state, group, keep: true);
        service.ClearPendingRest(state);
        var decision = Assert.Single(state.ActiveWorkoutSession!.Decisions);
        Assert.Empty(state.KeptExerciseRootIdsBySelectionGroupId);
        state.SelectedExerciseIds.Clear();
        state.ActiveSetCountsBySelectionGroupId.Clear();
        service.EndActiveWorkout(state);
        state = Copy(state);
        Service(catalog).RestoreAfterReopen(state);
        var keep = Assert.Single(state.KeptExerciseRootIdsBySelectionGroupId);
        Assert.Equal(decision.SelectionGroupId, keep.Key);
        Assert.Equal(decision.RootExerciseId, Assert.Single(keep.Value));
        Assert.Contains(decision.RootExerciseId, state.LastKeptExerciseIds);
        var archived = Assert.Single(state.WorkoutHistory);
        Assert.Equal(WorkoutSessionStatus.Interrupted, archived.Status);
        Assert.Equal(JsonSerializer.Serialize(decision), JsonSerializer.Serialize(Assert.Single(archived.Decisions)));
    }

    [Theory]
    [InlineData(ExerciseOutcome.Tick)]
    [InlineData(ExerciseOutcome.X)]
    [InlineData(ExerciseOutcome.TooEasy)]
    [InlineData(ExerciseOutcome.TooHard)]
    [InlineData(null)]
    public void EndingDuringFinalRestPreservesHeartsAndOnePendingResponseAsInterrupted(ExerciseOutcome? feedback)
    {
        var catalog = Catalog();
        var service = Service(catalog);
        var state = new WorkoutState();
        service.Initialize(state);
        service.StartWorkout(state, 3, WorkoutModifiers.None);
        for (int index = 0; index < 3; index++)
        {
            var group = service.GetNextGroup(state)!;
            service.BeginRest(state, group, Now.AddSeconds(15).ToUnixTimeMilliseconds());
            if (index == 2)
            {
                service.PauseRest(state, group, 8200);
                if (feedback.HasValue) Assert.True(service.SetPendingRestFeedback(state, feedback));
            }
            else
            {
                service.RecordOutcome(state, group, keep: true);
                service.ClearPendingRest(state);
            }
        }
        string blocks = JsonSerializer.Serialize(state.ActiveWorkoutSession!.Blocks);
        state = Copy(state);
        Service(catalog).EndActiveWorkout(state);
        state = Copy(state);
        Service(catalog).RestoreAfterReopen(state);
        service.EndActiveWorkout(state);
        var archived = Assert.Single(state.WorkoutHistory);
        Assert.Equal(WorkoutSessionStatus.Interrupted, archived.Status);
        Assert.Equal(blocks, JsonSerializer.Serialize(archived.Blocks));
        var expected = new List<ExerciseOutcome> { ExerciseOutcome.Tick, ExerciseOutcome.Tick };
        if (feedback.HasValue) expected.Add(feedback.Value);
        Assert.Equal(expected, archived.Decisions.Select(d => d.Outcome));
        var hearts = archived.Decisions.Where(d => d.Outcome == ExerciseOutcome.Tick).ToArray();
        Assert.Equal(hearts.Length, state.KeptExerciseRootIdsBySelectionGroupId.Count);
        foreach (var heart in hearts)
            Assert.Equal(heart.RootExerciseId, Assert.Single(state.KeptExerciseRootIdsBySelectionGroupId[heart.SelectionGroupId]));
        Assert.Equal(feedback is ExerciseOutcome.X or ExerciseOutcome.TooEasy ? new[] { -1 } : [],
            state.ExerciseScoreAdjustmentsByPhase.Values.SelectMany(scores => scores.Values));
        Assert.Equal(0, state.ActiveWorkoutMinutes);
        Assert.Null(state.CompletionFitnessProfileSnapshot);
    }

    [Fact]
    public void ExplicitEndDoesNotDependOnAnIntactUnfinishedPlan()
    {
        var (catalog, _, state) = Checkpoint("ready");
        string work = JsonSerializer.Serialize(state.ActiveWorkoutSession!.Blocks);
        state.SelectedExerciseIds.Clear();
        state.ActiveSetCountsBySelectionGroupId.Clear();
        Service(catalog).EndActiveWorkout(state);
        Assert.Equal(0, state.ActiveWorkoutMinutes);
        Assert.Equal(work, JsonSerializer.Serialize(Assert.Single(state.WorkoutHistory).Blocks));
    }

    [Fact]
    public void DiscardingAnUncommittedCommandCannotPoisonTheOriginalSession()
    {
        var (catalog, _, original) = Checkpoint("ready");
        var service = Service(catalog);
        WorkoutGroup[] before = service.GetActiveGroups(original).ToArray();
        WorkoutState copy = Copy(original);
        service.EndActiveWorkout(copy);
        Assert.Equal(before, service.GetActiveGroups(original));
        Assert.Equal(10, original.ActiveWorkoutMinutes);
        Assert.Empty(original.WorkoutHistory);
    }

    [Theory]
    [InlineData(3)]
    [InlineData(10)]
    [InlineData(30)]
    public void EveryCommandCanCrossAWorkerAndPersistenceBoundary(int minutes)
    {
        Exercise[] catalog = Catalog();
        var state = new WorkoutState();
        Service(catalog).Initialize(state);
        Service(catalog).StartWorkout(state, minutes, WorkoutModifiers.None);
        var store = new FakeWorkoutStateStore();
        void Persist()
        {
            var directions = state.ActiveSingleDirectionExerciseIds.ToHashSet();
            int revision = state.ActiveCatalogRevision;
            store.Save(state);
            state = store.Load();
            Assert.Equal(revision, state.ActiveCatalogRevision);
            Assert.True(directions.SetEquals(state.ActiveSingleDirectionExerciseIds));
        }
        Persist();
        WorkoutGroup initial = Service(catalog).GetNextGroup(state)!;
        Assert.True(Service(catalog).CanShuffleNextExercise(state, initial));
        Service(catalog).ShuffleNextExercise(state, initial);
        Persist();
        int completed = 0;
        while (!state.WorkoutCompleted)
        {
            WorkoutGroup group = Service(catalog).GetNextGroup(state)!;
            Assert.NotNull(Service(catalog).GetSelectedExercise(state, group));
            Service(catalog).BeginMovement(state, group, 45000, Now.AddSeconds(45).ToUnixTimeMilliseconds());
            Persist();
            Service(catalog).PauseMovement(state, group, 27000, true);
            Persist();
            Service(catalog).RestoreAfterReopen(state);
            Assert.Equal(27000, Service(catalog).GetPendingMovementMillisecondsRemaining(state, Now.ToUnixTimeMilliseconds()));
            Service(catalog).BeginRest(state, group, Now.AddSeconds(15).ToUnixTimeMilliseconds());
            Persist();
            Service(catalog).PauseRest(state, group, 15000);
            Persist();
            Service(catalog).ResumeRest(state, group, Now.AddSeconds(15).ToUnixTimeMilliseconds());
            Assert.Equal(group.IsFinalSequenceRound, Service(catalog).KeepPendingRest(state));
            if (group.IsFinalSequenceRound) Service(catalog).RecordOutcome(state, group, true);
            else Service(catalog).AdvanceSequence(state, group);
            Service(catalog).ClearPendingRest(state);
            completed++;
            Persist();
        }
        Assert.Equal(minutes, completed);
        WorkoutSessionLog log = Assert.Single(state.WorkoutHistory);
        Assert.Equal(minutes, log.Blocks.Count);
        Assert.Single(log.SelectionChanges);
        Assert.Equal(WorkoutSessionStatus.Completed, log.Status);
        Service(catalog).AcknowledgeCompletion(state);
        Persist();
        Assert.Equal(0, state.ActiveWorkoutMinutes);
        Assert.Single(state.WorkoutHistory);
    }

    [Theory]
    [InlineData("ready")]
    [InlineData("movement")]
    [InlineData("rest")]
    public void FreshWorkerCanEndEveryCheckpointWithoutReconstructingOrInventingWork(string phase)
    {
        var (catalog, _, original) = Checkpoint(phase);
        WorkoutState state = Copy(original);
        string blocks = JsonSerializer.Serialize(state.ActiveWorkoutSession!.Blocks);
        string feedback = JsonSerializer.Serialize(state.ExerciseScoreAdjustmentsByPhase);
        var keeps = original.KeptExerciseRootIdsBySelectionGroupId;
        foreach (var decision in original.ActiveWorkoutSession!.Decisions.Where(d => d.Outcome == ExerciseOutcome.Tick))
        {
            if (!keeps.TryGetValue(decision.SelectionGroupId, out var roots))
                keeps[decision.SelectionGroupId] = roots = [];
            roots.Add(decision.RootExerciseId);
        }
        long id = state.ActiveWorkoutSession.SessionId;
        Service(catalog).EndActiveWorkout(state);
        Assert.Equal(0, state.ActiveWorkoutMinutes);
        Assert.Null(state.ActiveWorkoutSession);
        WorkoutSessionLog ended = Assert.Single(state.WorkoutHistory);
        Assert.Equal(id, ended.SessionId);
        Assert.Equal(WorkoutSessionStatus.Interrupted, ended.Status);
        Assert.Equal(blocks, JsonSerializer.Serialize(ended.Blocks));
        Assert.Equal(feedback, JsonSerializer.Serialize(state.ExerciseScoreAdjustmentsByPhase));
        Assert.Equal(JsonSerializer.Serialize(keeps), JsonSerializer.Serialize(state.KeptExerciseRootIdsBySelectionGroupId));
        string saved = JsonSerializer.Serialize(state);
        Service(catalog).EndActiveWorkout(state);
        Assert.Equal(saved, JsonSerializer.Serialize(state));
    }

    [Theory]
    [InlineData("ready", 5)]
    [InlineData("movement", 5)]
    [InlineData("rest", 5)]
    [InlineData("ready", 15)]
    [InlineData("movement", 30)]
    [InlineData("rest", 30)]
    public void FreshWorkerCanReadReconfigureResizeAndRestoreFrozenWork(string phase, int minutes)
    {
        var (catalog, service, original) = Checkpoint(phase);
        WorkoutGroup[] before = service.GetActiveGroups(original).ToArray();
        WorkoutGroup current = service.GetNextGroup(original)!;
        WorkoutState state = Copy(original);
        var worker = Service(catalog);
        Assert.Equal(before, worker.GetActiveGroups(state));
        Assert.Equal(current.Id, worker.GetNextGroup(state)!.Id);
        worker.ReconfigureActiveWorkout(state, state.ActiveWorkoutModifiers, current.Id);
        worker.ResizeActiveWorkout(state, minutes);
        Assert.Equal(minutes, worker.GetActiveGroups(state).Count);
        Assert.Equal(before.Take(current.Order), worker.GetActiveGroups(state).Take(current.Order));
        Assert.Equal(original.ActiveWorkoutSession!.SessionId, state.ActiveWorkoutSession!.SessionId);
        Assert.Equal(JsonSerializer.Serialize(original.ActiveWorkoutSession.Blocks), JsonSerializer.Serialize(state.ActiveWorkoutSession.Blocks));
        Assert.Single(state.ActiveWorkoutSession.DurationChanges);
        WorkoutState reopened = Copy(state);
        Service(catalog).RestoreAfterReopen(reopened);
        Assert.Equal(worker.GetActiveGroups(state), Service(catalog).GetActiveGroups(reopened));
        if (phase == "movement") Assert.Equal(27000, reopened.PendingMovementMillisecondsRemaining);
    }
}
