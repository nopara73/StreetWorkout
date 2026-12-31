using System.Text.Json;
using StreetWorkout.Models;

namespace StreetWorkout.Services;

// Keep the catalog metadata that shaped a saved workout. Repairs apply
// to new workouts while a reopened workout retains its original plan.
public static class WorkoutProtocolHistory
{
    private sealed record Protocol(int Id, ExerciseSideSequence SideSequence,
        ExerciseDirectionSequence DirectionSequence, ExerciseSequenceBlock[] SequenceBlocks);
    private sealed record TrainingClaims(CanonicalMuscleGroup Primary, CanonicalMuscleGroup[] Secondary);
    private sealed record Snapshot(int BeforeRevision, Protocol[] Exercises,
        IReadOnlyDictionary<int, ExerciseHardFloorCompatibility> HardFloorCompatibility,
        IReadOnlyDictionary<int, TrainingClaims> Claims, FitnessRatingCatalog? FitnessRatings);

    private static readonly Snapshot[] Frozen = Load();

    private static Snapshot[] Load()
    {
        using Stream source = typeof(WorkoutProtocolHistory).Assembly
            .GetManifestResourceStream("StreetWorkout.WorkoutProtocolHistory")
            ?? throw new InvalidOperationException("Workout protocol history is missing.");
        using JsonDocument document = JsonDocument.Parse(source);
        JsonElement root = document.RootElement;
        var snapshots = new List<Snapshot> { Parse(root) };
        if (root.TryGetProperty("laterSnapshots", out JsonElement later))
            snapshots.AddRange(later.EnumerateArray().Select(Parse));
        return snapshots.OrderByDescending(snapshot => snapshot.BeforeRevision).ToArray();
    }

    private static Snapshot Parse(JsonElement snapshot) =>
        new(snapshot.GetProperty("beforeRevision").GetInt32(),
            snapshot.GetProperty("exercises").EnumerateArray().Select(exercise => new Protocol(
                exercise.GetProperty("id").GetInt32(),
                Enum.Parse<ExerciseSideSequence>(exercise.GetProperty("sideSequence").GetString()!),
                Enum.Parse<ExerciseDirectionSequence>(exercise.GetProperty("directionSequence").GetString()!),
                exercise.GetProperty("sequenceBlocks").EnumerateArray().Select(block => new ExerciseSequenceBlock
                {
                    ExerciseId = block.GetProperty("exerciseId").GetInt32(),
                    SideCue = Enum.Parse<ExerciseSequenceSideCue>(block.GetProperty("sideCue").GetString()!),
                    DirectionCue = Enum.Parse<ExerciseSequenceDirectionCue>(block.GetProperty("directionCue").GetString()!),
                    MirrorMedia = block.GetProperty("mirrorMedia").GetBoolean(),
                    MediaSegment = Enum.Parse<ExerciseSequenceMediaSegment>(block.GetProperty("mediaSegment").GetString()!),
                }).ToArray())).ToArray(),
            snapshot.TryGetProperty("hardFloorCompatibility", out JsonElement hardFloor)
                ? hardFloor.EnumerateObject().ToDictionary(entry => int.Parse(entry.Name),
                    entry => Enum.Parse<ExerciseHardFloorCompatibility>(entry.Value.GetString()!))
                : new Dictionary<int, ExerciseHardFloorCompatibility>(),
            snapshot.TryGetProperty("trainingClaims", out JsonElement claims)
                ? claims.EnumerateObject().ToDictionary(entry => int.Parse(entry.Name),
                    entry => new TrainingClaims(
                        Enum.Parse<CanonicalMuscleGroup>(entry.Value.GetProperty("primaryCanonicalGroup").GetString()!),
                        entry.Value.GetProperty("secondaryCanonicalGroups").EnumerateArray()
                            .Select(group => Enum.Parse<CanonicalMuscleGroup>(group.GetString()!)).ToArray()))
                : new Dictionary<int, TrainingClaims>(),
            snapshot.TryGetProperty("fitnessRatings", out JsonElement ratings)
                ? FitnessProfilePolicy.Parse(ratings) : null);

    // Use the same assessment for a saved workout's selection, difficulty
    // evidence and completion comparison. New workouts use current ratings.
    internal static FitnessRatingCatalog ForFitness(FitnessRatingCatalog ratings, int revision)
    {
        if (revision <= 0) return ratings;
        foreach (Snapshot snapshot in Frozen)
            if (revision < snapshot.BeforeRevision && snapshot.FitnessRatings is { } earlier)
                ratings = ratings.WithEarlierRatings(earlier);
        return ratings;
    }

    public static IReadOnlyList<Exercise> ForWorkout(IReadOnlyList<Exercise> catalog, int revision)
    {
        if (revision <= 0) return catalog;
        // Rewind newest corrections first, then the older snapshots. A later
        // repair of the same exercise must never overwrite an earlier protocol.
        foreach (Snapshot snapshot in Frozen.Where(s => revision < s.BeforeRevision))
        {
            catalog = catalog.Select(exercise =>
            {
                Protocol? protocol = snapshot.Exercises.FirstOrDefault(p => p.Id == exercise.Id);
                bool hasSurfaceCorrection = snapshot.HardFloorCompatibility.TryGetValue(
                    exercise.Id, out ExerciseHardFloorCompatibility hardFloorCompatibility);
                snapshot.Claims.TryGetValue(exercise.Id, out TrainingClaims? claims);
                if (protocol is null && !hasSurfaceCorrection && claims is null) return exercise;
                return exercise.WithWorkoutMetadata(
                    protocol?.SideSequence ?? exercise.SideSequence,
                    protocol?.SequenceBlocks.ToArray() ?? exercise.SequenceBlocks,
                    exercise.ShyCompatibility, directions: protocol?.DirectionSequence,
                    hardFloorCompatibility: hasSurfaceCorrection ? hardFloorCompatibility : null,
                    primaryGroup: claims?.Primary, secondaryGroups: claims?.Secondary.ToArray());
            }).ToArray();
        }
        return catalog;
    }
}
