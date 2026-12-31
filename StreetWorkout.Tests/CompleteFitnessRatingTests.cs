using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using StreetWorkout.Models;
using StreetWorkout.Services;

namespace StreetWorkout.Tests;

public sealed class CompleteFitnessRatingTests
{
    private static JsonDocument Fixture() => JsonDocument.Parse(File.ReadAllText(
        Path.Combine(AppContext.BaseDirectory, "Assets", "complete-fitness-ratings-cases.json")));

    private static FitnessRatingCatalog Load(string json)
    {
        using var source = new MemoryStream(Encoding.UTF8.GetBytes(json));
        return FitnessProfilePolicy.Load(source);
    }

    [Fact]
    public void EveryRuntimeExerciseHasTenNonemptyRatingsFromOneThroughThree()
    {
        using FileStream source = File.OpenRead(Path.Combine(AppContext.BaseDirectory, "Assets", "fitness_ratings.json"));
        FitnessRatingCatalog ratings = FitnessProfilePolicy.Load(source);
        using JsonDocument catalog = JsonDocument.Parse(File.ReadAllText(
            Path.Combine(AppContext.BaseDirectory, "Assets", "exercises.json")));
        Assert.Equal(catalog.RootElement.GetArrayLength(), ratings.Count);
        foreach (JsonElement exercise in catalog.RootElement.EnumerateArray())
        {
            int[][] levels = ratings[exercise.GetProperty("id").GetInt32()];
            Assert.Equal(10, levels.Length);
            Assert.All(levels, set =>
            {
                Assert.NotEmpty(set);
                Assert.All(set, level => Assert.InRange(level, 1, 3));
            });
        }
    }

    [Fact]
    public void EveryAbilityAndLevelHasSevenDistinctCompleteTrainingChoices()
    {
        using var stream = File.OpenRead(Path.Combine(AppContext.BaseDirectory, "Assets", "fitness_ratings.json"));
        const int revision = CatalogMigrationRules.CurrentCatalogRevision;
        FitnessRatingCatalog ratings = FitnessProfilePolicy.Load(stream).ForSelection(revision);
        Exercise[] catalog = JsonSerializer.Deserialize<Exercise[]>(File.ReadAllText(
            Path.Combine(AppContext.BaseDirectory, "Assets", "exercises.json")),
            new JsonSerializerOptions
            {
                PropertyNameCaseInsensitive = true,
                Converters = { new System.Text.Json.Serialization.JsonStringEnumConverter() },
            })!;
        var selectable = WorkoutCatalogPolicy.ForWorkout(catalog, revision).ToDictionary(e => e.Id);
        var choices = selectable.Values.Where(root => root.SequenceBlocks.Length > 0)
            .Select(root => (Movement: WorkoutModifierPolicy.GetSessionMovementId(root),
                Members: WorkoutSequencePolicy.GetMembers(root, selectable))).ToArray();
        Assert.Equal(3, FitnessProfilePolicy.MaximumLevel);
        Assert.Equal(10, FitnessProfilePolicy.Dimensions.Length);
        for (int axis = 0; axis < FitnessProfilePolicy.Dimensions.Length; axis++)
        for (int level = 1; level <= FitnessProfilePolicy.MaximumLevel; level++)
        {
            int count = choices.Where(choice => choice.Members.Length > 0 &&
                choice.Members.All(member => ratings.HasTrainingClaim(member.Id, axis) &&
                    ratings[member.Id][axis].Contains(level)))
                .Select(choice => choice.Movement).Distinct().Count();
            Assert.True(count >= 7, $"{FitnessProfilePolicy.Dimensions[axis]} level {level} has {count} choices.");
        }
    }

    [Fact]
    public void Revision116PreservesEarlierSelectionAndDifficultyEvidenceForTheFiveReassessments()
    {
        using JsonDocument fixture = Fixture();
        using var stream = File.OpenRead(Path.Combine(AppContext.BaseDirectory, "Assets", "fitness_ratings.json"));
        FitnessRatingCatalog ratings = FitnessProfilePolicy.Load(stream);
        var examples = fixture.RootElement.GetProperty("revision116").EnumerateArray().ToArray();
        FitnessRatingCatalog before = ratings.ForSelection(115), after = ratings.ForSelection(116);
        Assert.Equal(examples.Select(entry => entry.GetProperty("id").GetInt32()), after.Keys.Where(id =>
            !before.GetTrainingCharacteristics(id)!.SequenceEqual(after.GetTrainingCharacteristics(id)!) ||
            !before[id].Zip(after[id]).All(pair => pair.First.SequenceEqual(pair.Second))).Order());
        foreach (int revision in new[] { 111, 112, 115, 116, 0 })
        {
            var selection = ratings.ForSelection(revision);
            foreach (var entry in examples)
            {
                int id = entry.GetProperty("id").GetInt32();
                var claims = entry.GetProperty(revision is > 0 and < 116 ? "earlier" : "current")
                    .Deserialize<Dictionary<string, int[]>>()!;
                int strongest = claims.Values.SelectMany(set => set).Max();
                var state = StateFor(id);
                state.ActiveCatalogRevision = revision;
                state.WorkoutHistory[0].Decisions[0].Outcome = ExerciseOutcome.Tick;
                var profile = FitnessProfilePolicy.Inspect([Exercise(id)], state, ratings);
                for (int index = 0; index < profile.Length; index++)
                {
                    claims.TryGetValue(FitnessProfilePolicy.Dimensions[index], out var levels);
                    Assert.Equal(levels ?? [1], selection[id][index]);
                    Assert.Equal(levels != null, selection.HasTrainingClaim(id, index));
                    if (levels?.Contains(strongest) == true)
                        Assert.Equal(levels, Assert.Single(profile[index].Contributions).RatedLevels);
                    else
                        Assert.Empty(profile[index].Contributions);
                }
            }
        }
        var subset = Load(fixture.RootElement.GetProperty("ratings").GetRawText());
        Assert.Equal(subset.Keys, subset.ForSelection(115).Keys);
        before[1163][0][0] = 3;
        Assert.Equal(new[] { 2 }, ratings.ForSelection(115)[1163][0]);
        Assert.Equal(new[] { 1 }, ratings[1163][0]);
    }

    [Fact]
    public void EmptyAndInvalidRatingsFailOnEveryCharacteristicWithoutDefaults()
    {
        using JsonDocument fixture = Fixture();
        string valid = fixture.RootElement.GetProperty("ratings").GetRawText();
        for (int dimension = 0; dimension < 10; dimension++)
        {
            foreach (JsonElement invalid in fixture.RootElement.GetProperty("invalidLevelSets").EnumerateArray())
            {
                JsonNode changed = JsonNode.Parse(valid)!;
                changed["ratings"]!["2"]![dimension] = JsonNode.Parse(invalid.GetRawText());
                Assert.Throws<InvalidDataException>(() => Load(changed.ToJsonString()));
            }
        }
        JsonNode legacy = JsonNode.Parse(valid)!;
        legacy["schemaVersion"] = 2;
        Assert.Throws<InvalidDataException>(() => Load(legacy.ToJsonString()));
        legacy["schemaVersion"] = 1;
        Assert.Throws<InvalidDataException>(() => Load(legacy.ToJsonString()));
        JsonNode missingClaims = JsonNode.Parse(valid)!;
        missingClaims["trainingCharacteristics"]!.AsObject().Remove("2");
        Assert.Throws<InvalidDataException>(() => Load(missingClaims.ToJsonString()));
    }

    [Fact]
    public void MinimumRatingsDoNotInventTrainingEvidenceOrChangeHistory()
    {
        using JsonDocument fixture = Fixture();
        FitnessRatingCatalog ratings = Load(fixture.RootElement.GetProperty("ratings").GetRawText());
        Exercise[] exercises = [Exercise(1), Exercise(2)];
        Assert.All(ratings[1], set => Assert.Equal(new[] { 1 }, set));
        Assert.All(Enumerable.Range(0, 10), dimension => Assert.False(ratings.HasTrainingClaim(1, dimension)));
        WorkoutState state = StateFor(1);
        string before = JsonSerializer.Serialize(state);
        Assert.All(FitnessProfilePolicy.Inspect(exercises, state, ratings), axis =>
        {
            Assert.Equal(0, axis.Mean);
            Assert.Empty(axis.Contributions);
        });
        Assert.Equal(new double[10], FitnessProfilePolicy.CalculateFavourites(exercises,
            new WorkoutState { LastKeptExerciseIds = [1] }, ratings));
        Assert.Equal(before, JsonSerializer.Serialize(state));
        Assert.True(FitnessSelectionPolicy.IsEligible(ratings[1], Enumerable.Range(0, 10).Select(_ => new[] { 1 }).ToArray()));
        Assert.False(FitnessSelectionPolicy.IsEligible(ratings[1], Enumerable.Range(0, 10).Select(_ => new[] { 2 }).ToArray()));

        state = StateFor(2);
        before = JsonSerializer.Serialize(state);
        double[] expected = fixture.RootElement.GetProperty("expectedEasyProfile").EnumerateArray()
            .Select(value => value.GetDouble()).ToArray();
        Assert.Equal(expected, FitnessProfilePolicy.Calculate(exercises, state, ratings));
        Assert.Equal(before, JsonSerializer.Serialize(state));
    }

    private static WorkoutState StateFor(int id) => new()
    {
        WorkoutHistory = [new WorkoutSessionLog { SessionId = 1, Decisions = [new WorkoutDecisionLog
        {
            RootExerciseId = id, Outcome = ExerciseOutcome.TooEasy, DecidedAtUnixMilliseconds = 1000,
        }] }],
    };

    [Fact]
    public void IncidentalMinimumRatingsCannotQualifyAdvancedOrExemptMinimumOnlyWork()
    {
        using JsonDocument fixture = Fixture();
        FitnessRatingCatalog ratings = Load(fixture.RootElement.GetProperty("ratings").GetRawText());
        int[][] minimum = Enumerable.Range(0, 10).Select(_ => new[] { 1 }).ToArray();
        IReadOnlyList<bool>? advancedClaims = ratings.GetTrainingCharacteristics(2);
        IReadOnlyList<bool>? minimumClaims = ratings.GetTrainingCharacteristics(1);
        Assert.False(FitnessSelectionPolicy.IsEligible(ratings[2], minimum, advancedClaims));
        int[][] mixed = minimum.Select(set => set.ToArray()).ToArray();
        mixed[1] = [2];
        Assert.False(FitnessSelectionPolicy.IsEligible(ratings[1], mixed, minimumClaims));
        Assert.True(FitnessSelectionPolicy.IsEligible(ratings[1], minimum, minimumClaims));
        Assert.False(FitnessSelectionPolicy.IsSequenceEligible([ratings[1], ratings[2]], minimum,
            [minimumClaims, advancedClaims]));
    }

    private static Exercise Exercise(int id) => new()
    {
        Id = id, SessionMovementId = id, Name = "movement " + id, Video = "",
        PrimaryCanonicalGroup = default, SecondaryCanonicalGroups = [], Practice = "", MotionProfile = "",
        Mode = default, Presentation = default, HoldFramePercent = 0, SideSequence = default,
        OnlyFeetTouchGround = true, ShoeAgnostic = true, MaxSpaceMeters = 2, Equipment = "", Silent = true,
    };
}
