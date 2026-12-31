@{
    # These deterministic transforms preserve the exact mechanics while
    # supplying the opposite half of each two-direction demonstration.
    406 = @{ Mode = 'HorizontalMirror' }
    409 = @{ Mode = 'HorizontalMirror' }
    561 = @{ Mode = 'HorizontalMirror' }
    608 = @{ Mode = 'HorizontalMirror' }
    611 = @{ Mode = 'HorizontalMirror' }
    1018 = @{ Mode = 'HorizontalMirror' }
    # Simple closed mobility loops retain their demonstrated cadence when
    # reversed. No locomotion, impacts, holds, or compound choreography use this.
    236 = @{ Mode = 'TemporalReverse' }
    275 = @{ Mode = 'TemporalReverse' }
    516 = @{ Mode = 'TemporalReverse' }
    588 = @{ Mode = 'TemporalReverse' }
    743 = @{ Mode = 'TemporalReverse' }
    1109 = @{ Mode = 'TemporalReverse' }
    1180 = @{ Mode = 'ReviewedSourceSegment'; StartSeconds = 14.5; DurationSeconds = 11.6 }
    1225 = @{ Mode = 'TemporalReverse' }
    1230 = @{ Mode = 'TemporalReverse' }
    1299 = @{
        Mode = 'ReviewedSourceSegment'
        StartSeconds = 3.9
        DurationSeconds = 2.55
        # The camera slows down during the second set of circles.
        Crop = 'crop=400:400:280-0.29*n+0.003*n*n:224-0.255*(n-28+abs(n-28))'
    }
    1303 = @{ Mode = 'TemporalReverse' }

    # Fitness coverage admissions, 21 October 2026.
    1508 = @{ Mode = 'HorizontalMirror' }
    1533 = @{ Mode = 'HorizontalMirror' }
    1535 = @{ Mode = 'HorizontalMirror' }

    1753 = @{ Mode = 'ReviewedSourceSegment'; StartSeconds = 9.533333; DurationSeconds = 1.666667; Crop = 'crop=616:368:12:98,eq=gamma=1.12,pad=616:616:0:124:white' }
    1761 = @{ Mode = 'HorizontalMirror' }
    1763 = @{ Mode = 'ReviewedSourceSegment'; StartSeconds = 87.45; DurationSeconds = 5.45 }
    1824 = @{ Mode = 'HorizontalMirror' }
    1907 = @{ Mode = 'HorizontalMirror' }
}
