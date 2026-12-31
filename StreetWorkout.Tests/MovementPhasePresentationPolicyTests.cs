using StreetWorkout.Models;
using StreetWorkout.Services;

namespace StreetWorkout.Tests;

public sealed class MovementPhasePresentationPolicyTests
{
    [Theory]
    [InlineData(47_891, 3_350, 0)]
    [InlineData(45_000, 3_350, 0)]
    [InlineData(44_250, 3_350, 750)]
    [InlineData(41_651, 3_350, 3_349)]
    [InlineData(41_650, 3_350, 3_350)]
    [InlineData(41_650, 4_350, 3_350)]
    [InlineData(23_123, 1_550, 1_550)]
    [InlineData(1, 4_350, 4_350)]
    public void RestoredHoldUsesOnlyTheCompletedWorkTime(int remaining, int duration, int expected)
    {
        Assert.Equal(expected,
            MovementPhasePresentationPolicy.GetHoldPositionMilliseconds(remaining, duration));
    }

    [Fact]
    public void Side_and_direction_cues_remain_independent()
    {
        MovementPhasePresentation presentation =
            MovementPhasePresentationPolicy.GetPresentation(
                ExerciseSequenceSideCue.ScreenLeft,
                ExerciseSequenceDirectionCue.Inward,
                mirrorMedia: true,
                MovementPhase.Continuous);

        Assert.Equal(ExerciseSequenceSideCue.ScreenLeft, presentation.SideCue);
        Assert.Equal(
            ExerciseSequenceDirectionCue.Inward,
            presentation.DirectionCue);
        Assert.True(presentation.MirrorMedia);
    }

    [Fact]
    public void Complete_phase_has_no_cues_or_mirroring()
    {
        MovementPhasePresentation presentation =
            MovementPhasePresentationPolicy.GetPresentation(
                ExerciseSequenceSideCue.ScreenRight,
                ExerciseSequenceDirectionCue.Backward,
                mirrorMedia: true,
                MovementPhase.Complete);

        Assert.Equal(ExerciseSequenceSideCue.None, presentation.SideCue);
        Assert.Equal(
            ExerciseSequenceDirectionCue.None,
            presentation.DirectionCue);
        Assert.False(presentation.MirrorMedia);
    }
}
