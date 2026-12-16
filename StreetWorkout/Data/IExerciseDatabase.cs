using StreetWorkout.Models;

namespace StreetWorkout.Data;

public interface IExerciseDatabase : IDisposable
{
    IReadOnlyList<Exercise> Exercises { get; }

    void UpdateScore(Exercise exercise);
}
