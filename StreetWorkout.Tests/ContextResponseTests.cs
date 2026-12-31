using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using StreetWorkout.Models;
using StreetWorkout.Services;

namespace StreetWorkout.Tests;

public sealed class ContextResponseTests
{
    private static readonly JsonSerializerOptions Options = new()
    {
        PropertyNameCaseInsensitive = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Converters = { new JsonStringEnumConverter() },
    };
    private static string Asset(string name) => Path.Combine(AppContext.BaseDirectory,"Assets",name);
    private static Exercise[] Catalog() => JsonSerializer.Deserialize<Exercise[]>(File.ReadAllText(Asset("exercises.json")),Options)!;
    private static FitnessRatingCatalog Ratings()
    {
        using Stream stream=File.OpenRead(Asset("fitness_ratings.json"));
        return FitnessProfilePolicy.Load(stream);
    }

    [Fact]
    public void ThreeLevelRatingsAndWholeReactionDefinitionsMatchReviewedCatalog()
    {
        using var cases=JsonDocument.Parse(File.ReadAllText(Asset("context-response-cases.json")));
        // Check the same selection table a restored pre-admission workout uses.
        var ratings=Ratings().ForSelection(cases.RootElement.GetProperty("previousRevision").GetInt32());
        var rows=ratings.Where(entry=>entry.Key<1741).OrderBy(entry=>entry.Key)
            .Select(entry=>new object[]{entry.Key,entry.Value,ratings.GetTrainingCharacteristics(entry.Key)!}).ToArray();
        Assert.Equal(cases.RootElement.GetProperty("previousRecordCount").GetInt32(),rows.Length);
        string hash=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(rows)))).ToLowerInvariant();
        Assert.Equal(cases.RootElement.GetProperty("previousRatingsAndClaimsSha256").GetString(),hash);
        JsonNode frozen=JsonNode.Parse(File.ReadAllText(Asset("reaction-protocols-through106.json")))!;
        JsonNode current=JsonNode.Parse(File.ReadAllText(Asset("reaction_drills.json")))!;
        var names=frozen["families"]!.AsArray().Select(f=>f!["id"]!.GetValue<string>()).ToHashSet();
        var ids=frozen["plans"]!.AsArray().Select(p=>p!["exerciseId"]!.GetValue<int>()).ToHashSet();
        var previous=new JsonObject
        {
            ["version"]=current["version"]!.DeepClone(),
            ["families"]=new JsonArray(current["families"]!.AsArray().Where(f=>names.Contains(f!["id"]!.GetValue<string>())).Select(f=>f!.DeepClone()).ToArray()),
            ["plans"]=new JsonArray(current["plans"]!.AsArray().Where(p=>ids.Contains(p!["exerciseId"]!.GetValue<int>())).Select(p=>p!.DeepClone()).ToArray()),
        };
        Assert.True(JsonNode.DeepEquals(frozen,previous));
    }

    [Fact]
    public void EveryClosedProfileHasFiveFeasibleChoicesAtEverySetupDuration()
    {
        using var cases=JsonDocument.Parse(File.ReadAllText(Asset("context-response-cases.json")));
        Exercise[] catalog=Catalog();var ratings=Ratings();var byId=catalog.ToDictionary(e=>e.Id);
        var known=new[]{3,5,7,10,15,20,30}.SelectMany(m=>MassGroupingTaxonomy.GetResolution(m).Groups).ToDictionary(g=>g.Id);
        using var historical=JsonDocument.Parse(File.ReadAllText(Asset("context-response-coverage-2026-10-31.json")));
        var profiles=cases.RootElement.GetProperty("closedProfiles").EnumerateArray()
            .Select(profile=>(Profile:profile,Durations:cases.RootElement.GetProperty("durations")));
        profiles=profiles.Concat(historical.RootElement.GetProperty("remainingProfiles").EnumerateArray()
            .Select(profile=>(Profile:profile,Durations:profile.GetProperty("durations"))));
        foreach(var (profile,durations) in profiles)
        foreach(var duration in durations.EnumerateArray())
        {
            // The archived report's levels 4 and 5 are both in today's top band.
            int level = profile.GetProperty("level").GetInt32() switch
            {
                3 or 4 or 5 => 3,
                _ => throw new InvalidDataException("Expected a top-band profile."),
            };
            var state = WorkoutEligibilityPlanningTests.HighestLevelEvidence(catalog, ratings);
            var service=ExerciseSessionService.CreateForApplication(catalog,new Random(42),()=>DateTimeOffset.FromUnixTimeMilliseconds(1000000),fitnessRatings:ratings);
            int minutes=duration.GetInt32();var modifiers=(WorkoutModifiers)profile.GetProperty("modifiers").GetInt32();
            service.StartWorkout(state,minutes,modifiers);
            Assert.Equal(minutes,service.GetActiveGroups(state).Count);
            var zones=FitnessSelectionPolicy.Zones(FitnessProfilePolicy.Inspect(catalog,state,ratings));
            var selectionRatings=ratings.ForSelection(state.ActiveCatalogRevision);
            foreach(WorkoutGroup group in service.GetActiveGroups(state))
            {
                var members=WorkoutSequencePolicy.GetMembers(service.GetSelectedExercise(state,group),byId);
                Assert.True(FitnessSelectionPolicy.IsSequenceEligible(members.Select(e=>selectionRatings[e.Id]),zones,
                    members.Select(e=>selectionRatings.GetTrainingCharacteristics(e.Id))),
                    $"Level {level}, {modifiers}, {minutes} minutes: slot {group.Id} selected {string.Join(", ", members.Select(e=>e.Id))}.");
            }
            WorkoutGroup[] actual=state.ActiveDurationSelectionGroupIds is { } ids
                ? ids.Select(id=>known[id]).ToArray():MassGroupingTaxonomy.GetResolution(minutes).Groups.ToArray();
            service.EnsureSelectableWorkoutVariety(state,minutes,modifiers,actual);
        }
    }

    [Fact]
    public void Revision106PausedWorkRetainsItsPoolSelectionsAndCheckpoint()
    {
        Exercise[] catalog=Catalog();var ratings=Ratings();
        var state=new WorkoutState{CatalogRevision=107};
        var original=new ExerciseSessionService(WorkoutCatalogPolicy.ForWorkout(catalog,106),new Random(42),fitnessRatings:ratings);
        original.StartWorkout(state,3,WorkoutModifiers.None);
        state.CatalogRevision=106;state.ActiveCatalogRevision=106;
        original.PauseMovement(state,original.GetNextGroup(state)!,27000,pausedByUser:true);
        var selected=state.SelectedExerciseIds.OrderBy(e=>e.Key).ToArray();
        string log=JsonSerializer.Serialize(state.ActiveWorkoutSession);
        state=JsonSerializer.Deserialize<WorkoutState>(JsonSerializer.Serialize(state))!;
        var restored=ExerciseSessionService.CreateForApplication(catalog,new Random(99),fitnessRatings:ratings);
        restored.RestoreAfterReopen(state);
        Assert.Equal(selected,state.SelectedExerciseIds.OrderBy(e=>e.Key).ToArray());
        Assert.Equal(log,JsonSerializer.Serialize(state.ActiveWorkoutSession));
        Assert.Equal(27000,state.PendingMovementMillisecondsRemaining);
        Assert.Equal(930,WorkoutCatalogPolicy.ForWorkout(catalog,106).Count);
        Assert.DoesNotContain(WorkoutCatalogPolicy.ForWorkout(catalog,106),e=>e.Id>=1741);
    }
}
