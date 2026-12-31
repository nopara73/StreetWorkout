using System.Text.Json;
using StreetWorkout.Models;
using StreetWorkout.Services;

namespace StreetWorkout.Tests;

public sealed class ExerciseFeedbackPolicyTests
{
    [Fact]
    public void Feedback_hints_and_stamp_share_the_reviewed_symbol_size()
    {
        using var fixture = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory,
            "Assets", "exercise-feedback-cases.json")));
        var size = fixture.RootElement.GetProperty("symbolSize");
        Assert.Equal(ExerciseFeedbackPolicy.SymbolBoxDp, size.GetProperty("box").GetInt32());
        Assert.Equal(ExerciseFeedbackPolicy.SymbolSizeDp, size.GetProperty("font").GetInt32());
        Assert.Equal(1.04 * ExerciseFeedbackPolicy.SymbolSizeDp,
            ExerciseFeedbackPolicy.Visual(1, 360).Size, 8);
    }

    [Theory]
    [InlineData(335, 184, 151, 168, true)]
    [InlineData(210, 187, 94, 100, true)]
    [InlineData(280, 189, 126, 138, true)]
    [InlineData(440, 230, 198, 204, true)]
    [InlineData(320, 237, 149, 149, false)]
    [InlineData(350, 600, 334, 334, false)]
    public void Feedback_card_keeps_the_square_and_full_caption_in_the_available_space(
        int width, int height, int square, int captionWidth, bool beside)
    {
        var card = ExerciseFeedbackPolicy.MeasureCard(width, height, 1);
        Assert.Equal(beside, card.Beside);
        Assert.Equal(square, card.DemoSize);
        Assert.Equal(captionWidth, card.CaptionWidth);
        Assert.Equal(beside ? Math.Max(square, 120) : 72, card.CaptionHeight);
        Assert.Equal(beside ? square + captionWidth : square, card.Width);
        Assert.Equal(beside ? card.CaptionHeight : square + 72, card.Height);
        Assert.InRange(card.Width, 1, width - 16);
        Assert.InRange(card.Height, 1, height - 16);
    }

    [Fact]
    public void Feedback_card_uses_available_dp_after_rotation_and_during_relayout()
    {
        Assert.Equal(default, ExerciseFeedbackPolicy.MeasureCard(0, 0, 2.625f));
        foreach (float density in new[] { 1f, 1.5f, 2f, 2.625f, 3.5f })
        {
            int Px(int dp) => (int)Math.Round(dp * density);
            foreach (int width in new[] { 200, 210, 232, 240, 280, 320, 375, 440, 720 })
            foreach (int height in new[] { 144, 184, 189, 220, 236, 237, 320, 640 })
            {
                var card = ExerciseFeedbackPolicy.MeasureCard(Px(width), Px(height), density);
                Assert.Equal(height <= 236, card.Beside);
                Assert.InRange(card.Width, 1, Px(width) - Px(16));
                Assert.InRange(card.Height, 1, Px(height) - Px(16));
                Assert.InRange(card.DemoSize, Px(89), card.Height);
                Assert.True(card.CaptionWidth >= Px(93));
                Assert.True(card.CaptionHeight >= Px(72));
            }
        }
    }

    [Fact]
    public void StampMatchesApprovedPreviewIncludingTimeoutAndConfirmationHold()
    {
        using var fixture = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory,
            "Assets", "exercise-feedback-cases.json")));
        var timing = fixture.RootElement.GetProperty("stampTiming");
        Assert.Equal(ExerciseFeedbackPolicy.AutomaticMilliseconds, timing.GetProperty("automatic").GetInt32());
        Assert.Equal(ExerciseFeedbackPolicy.StampMilliseconds, timing.GetProperty("stamp").GetInt32());
        Assert.Equal(ExerciseFeedbackPolicy.RevealMilliseconds, timing.GetProperty("reveal").GetInt32());
        Assert.Equal(ExerciseFeedbackPolicy.ReducedMilliseconds, timing.GetProperty("reduced").GetInt32());
        Assert.Equal(ExerciseFeedbackPolicy.ReducedRevealMilliseconds, timing.GetProperty("reducedReveal").GetInt32());
        foreach (var row in fixture.RootElement.GetProperty("stamp").EnumerateArray())
        {
            var actual = ExerciseFeedbackPolicy.Stamp(row.GetProperty("t").GetDouble(), 360, 20, 30, .2);
            foreach (var property in row.EnumerateObject().Where(p => p.Name != "t"))
            {
                string name = char.ToUpperInvariant(property.Name[0]) + property.Name[1..];
                double value = (double)typeof(ExerciseFeedbackPolicy.StampPose).GetProperty(name)!.GetValue(actual)!;
                Assert.Equal(property.Value.GetDouble(), value, 8);
            }
        }
        foreach (var row in fixture.RootElement.GetProperty("automatic").EnumerateArray())
            Assert.Equal(row[1].GetDouble(), ExerciseFeedbackPolicy.AutomaticMehX(row[0].GetDouble(), 360), 8);
    }

    [Fact]
    public void SharedGestureTracesPermitChangingDirectionWithoutFlicker()
    {
        using var fixture = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory,
            "Assets", "exercise-feedback-cases.json")));
        foreach (var trace in fixture.RootElement.GetProperty("traces").EnumerateArray())
        {
            ExerciseOutcome? direction = null;
            foreach (var point in trace.GetProperty("points").EnumerateArray())
            {
                direction = ExerciseFeedbackPolicy.Direction(point[0].GetDouble(), point[1].GetDouble(), direction);
                var expected = point[2].GetString() switch {
                    "x" => ExerciseOutcome.X, "tick" => ExerciseOutcome.Tick,
                    "easy" => ExerciseOutcome.TooEasy, "hard" => ExerciseOutcome.TooHard,
                    _ => (ExerciseOutcome?)null,
                };
                Assert.Equal(expected, direction);
            }
        }
        foreach (var pair in fixture.RootElement.GetProperty("thresholds").EnumerateArray())
            Assert.Equal(pair[1].GetDouble(), ExerciseFeedbackPolicy.Threshold(pair[0].GetDouble()), 8);
        foreach (var row in fixture.RootElement.GetProperty("gestureThresholds").EnumerateArray())
        {
            double width = row[0].GetDouble(), height = row[1].GetDouble();
            double threshold = ExerciseFeedbackPolicy.Threshold(width, height);
            Assert.Equal(row[2].GetDouble(), threshold, 8);
            Assert.True(threshold < Math.Min(width, height) / 2);
        }
        foreach (var row in fixture.RootElement.GetProperty("visuals").EnumerateArray())
        {
            var visual = ExerciseFeedbackPolicy.Visual(row[0].GetDouble(), row[1].GetDouble());
            Assert.Equal(row[2].GetDouble(), visual.Travel, 8);
            Assert.Equal(row[3].GetDouble(), visual.Size, 8);
            Assert.Equal(row[4].GetDouble(), visual.Others, 8);
        }
        Assert.False(ExerciseFeedbackPolicy.IsResponse(ExerciseOutcome.Neutral));
        foreach (var (key, response) in new[] { ("x", ExerciseOutcome.X), ("tick", ExerciseOutcome.Tick),
                     ("easy", ExerciseOutcome.TooEasy), ("hard", ExerciseOutcome.TooHard) })
            Assert.Equal(fixture.RootElement.GetProperty("symbols").GetProperty(key).GetString(),
                ExerciseFeedbackPolicy.Symbol(response));
    }
}
