using StreetWorkout.Models;

namespace StreetWorkout.Services;

public readonly record struct MovementPhasePresentation(
    ExerciseSequenceSideCue SideCue,
    ExerciseSequenceDirectionCue DirectionCue,
    bool MirrorMedia);

public static class MovementPhasePresentationPolicy
{
    // The approach to a hold plays once. The end of the clip represents
    // the reviewed still, even if the player was destroyed in the meantime.
    public static int GetHoldPositionMilliseconds(long remainingMilliseconds, int clipMilliseconds)
    {
        long elapsed = MovementPhaseSchedule.TotalDurationSeconds * 1_000L - remainingMilliseconds;
        return (int)Math.Clamp(elapsed, 0L, Math.Max(0, clipMilliseconds));
    }

    public static MovementPhasePresentation GetPresentation(
        WorkoutGroup group,
        MovementPhase phase,
        IReadOnlyList<Exercise> packagedCatalog)
    {
        // Keep the saved plan intact. A corrected cue (e.g. ankle circles)
        // describes the clip on screen only when this is the same block.
        var direction = group.SequenceDirectionCue;
        if (phase != MovementPhase.Complete && direction != ExerciseSequenceDirectionCue.None &&
            group.SequenceMediaSegment != ExerciseSequenceMediaSegment.Full &&
            group.ExerciseOverrideId > 0)
        {
            ExerciseSequenceBlock? clip = packagedCatalog
                .FirstOrDefault(e => e.Id == group.ExerciseOverrideId)
                ?.SequenceBlocks.ElementAtOrDefault(group.SequenceBlockIndex);
            if (clip is not null && clip.ExerciseId == group.ExerciseOverrideId &&
                clip.MediaSegment == group.SequenceMediaSegment &&
                clip.SideCue == group.SequenceSideCue &&
                clip.MirrorMedia == group.MirrorSequenceMedia &&
                clip.DirectionCue != ExerciseSequenceDirectionCue.None)
            {
                direction = clip.DirectionCue;
            }
        }
        return GetPresentation(group.SequenceSideCue, direction, group.MirrorSequenceMedia, phase);
    }

    public static MovementPhasePresentation GetPresentation(
        ExerciseSequenceSideCue sideCue,
        ExerciseSequenceDirectionCue directionCue,
        bool mirrorMedia,
        MovementPhase phase)
    {
        if (phase == MovementPhase.Complete)
        {
            return new MovementPhasePresentation(
                ExerciseSequenceSideCue.None,
                ExerciseSequenceDirectionCue.None,
                MirrorMedia: false);
        }

        return new MovementPhasePresentation(
            sideCue,
            directionCue,
            mirrorMedia);
    }
}
