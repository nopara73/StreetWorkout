using System.Text.Json.Serialization;
using StreetWorkout.Models;

namespace StreetWorkout.Data;

[JsonSourceGenerationOptions(
    PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase,
    UseStringEnumConverter = true)]
[JsonSerializable(typeof(Exercise[]))]
internal partial class ExerciseCatalogJsonContext : JsonSerializerContext;
