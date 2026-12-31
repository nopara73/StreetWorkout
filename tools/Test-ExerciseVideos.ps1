param(
    [string]$AssetsRoot = (Join-Path $PSScriptRoot '..\StreetWorkout\Assets'),
    [int[]]$ExerciseIds = @()
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'ExerciseCatalogDefinitions.ps1')
$definedExerciseIds = @(Get-ExerciseCatalogDefinitions | ForEach-Object { [int]$_.Id })

$resolvedAssetsRoot = [IO.Path]::GetFullPath($AssetsRoot)
$catalogPath = Join-Path $resolvedAssetsRoot 'exercises.json'
$catalog = @(Get-Content -LiteralPath $catalogPath -Raw | ConvertFrom-Json)
$unknownRequestedIds = @($ExerciseIds | Where-Object { $_ -notin $catalog.id })
if ($unknownRequestedIds.Count) {
    throw "Unknown media-audit exercise IDs: $($unknownRequestedIds -join ', ')."
}
$mediaAuditCount = if ($ExerciseIds.Count) { @($ExerciseIds | Sort-Object -Unique).Count } else { $catalog.Count }
$failures = [System.Collections.Generic.List[string]]::new()
$motionFreezeFilter = 'freezedetect=n=-60dB:d=2'
$maximumMotionFreezeSeconds = 2.0
# Native cadence approved in review-evidence-2026-09-06.json, including the
# replacement source loops. These ranges must follow an explicit media review.
$reviewedWorkoutCadenceDurationRanges = @{
    251 = @{ Minimum = 3.9; Maximum = 4.1 }
    231 = @{ Minimum = 2.4; Maximum = 2.5 }
    681 = @{ Minimum = 1.95; Maximum = 2.05 }
    684 = @{ Minimum = 3.1; Maximum = 3.2 }
    685 = @{ Minimum = 1.4; Maximum = 1.5 }
    687 = @{ Minimum = 0.8; Maximum = 0.9 }
}

if ($catalog.Count -lt 30) {
    throw "Expected at least 30 catalog records, found $($catalog.Count)."
}

$canonicalTaxonomy = Import-PowerShellDataFile -LiteralPath (
    Join-Path $PSScriptRoot 'CanonicalMuscleGroups.psd1') -SkipLimitCheck
$canonicalGroups = @($canonicalTaxonomy.Groups | Sort-Object { [int]$_.Id })
$canonicalGroupKeys = @(
    $canonicalGroups | ForEach-Object { [string]$_.StableKey })
if ($canonicalGroups.Count -ne 30 -or
    @(Compare-Object @($canonicalGroups.Id) @(1..30)).Count -gt 0 -or
    @($canonicalGroupKeys | Sort-Object -Unique).Count -ne 30) {
    throw 'The canonical muscle-group taxonomy is incomplete or invalid.'
}
$canonicalAssignmentSource = Import-PowerShellDataFile -LiteralPath (
    Join-Path $PSScriptRoot 'ExerciseCanonicalGroups.psd1') -SkipLimitCheck

$invalidAssignments = @($catalog | Where-Object {
        'muscleGroups' -in @($_.PSObject.Properties.Name) -or
        'primaryCanonicalGroup' -notin @($_.PSObject.Properties.Name) -or
        'secondaryCanonicalGroups' -notin @($_.PSObject.Properties.Name) -or
        [string]::IsNullOrWhiteSpace([string]$_.primaryCanonicalGroup) -or
        [string]$_.primaryCanonicalGroup -notin $canonicalGroupKeys -or
        @($_.secondaryCanonicalGroups | Sort-Object -Unique).Count -ne
            @($_.secondaryCanonicalGroups).Count -or
        [string]$_.primaryCanonicalGroup -in @($_.secondaryCanonicalGroups) -or
        @($_.secondaryCanonicalGroups | Where-Object {
                [string]$_ -notin $canonicalGroupKeys
            }).Count -gt 0
    })
if ($invalidAssignments.Count -gt 0) {
    throw 'Every exercise must have exactly one recognized primary canonical group, unique recognized secondaries, and no legacy muscleGroups field.'
}

$catalogIds = @($catalog.id | ForEach-Object { [int]$_ })
if (@($catalogIds | Where-Object { $_ -notin $definedExerciseIds }).Count -gt 0 -or
    @($catalogIds | Sort-Object -Unique).Count -ne $catalog.Count) {
    throw 'Catalog exercise IDs must be unique declared stable IDs.'
}

$sourceAssignmentIds = @(
    $canonicalAssignmentSource.Keys | ForEach-Object { [int]$_ } | Sort-Object)
$assignmentDrift = @(
    Compare-Object ($catalogIds | Sort-Object) $sourceAssignmentIds)
$assignmentDrift += @(
    $catalog | Where-Object {
        $assignment = $canonicalAssignmentSource[[int]$_.id]
        $assignment -isnot [System.Collections.IDictionary] -or
        [string]$_.primaryCanonicalGroup -ne [string]$assignment.Primary -or
        (@($_.secondaryCanonicalGroups | Sort-Object) -join "`n") -ne
            (@($assignment.Secondary | ForEach-Object { [string]$_ } |
                    Sort-Object) -join "`n")
    })
if ($assignmentDrift.Count -gt 0) {
    throw 'The generated canonical assignments have drifted from ExerciseCanonicalGroups.psd1.'
}

$videoPaths = @($catalog.video)
if (@($videoPaths | Where-Object { $_ -notmatch '^exercise_videos/exercise_\d{4,}\.mp4$' }).Count -gt 0 -or
    @($videoPaths | Sort-Object -Unique).Count -ne $catalog.Count -or
    @($catalog | Where-Object {
            [string]$_.video -ne
                ('exercise_videos/exercise_{0:D4}.mp4' -f [int]$_.id)
        }).Count -gt 0) {
    throw 'Catalog video paths are missing, malformed, or duplicated.'
}

$expectedVideoNames = @($videoPaths | ForEach-Object { Split-Path -Leaf $_ })
$actualVideoNames = @(Get-ChildItem -LiteralPath (
        Join-Path $resolvedAssetsRoot 'exercise_videos') -File -Filter '*.mp4' |
        Select-Object -ExpandProperty Name)
$expectedGifNames = @($catalog | ForEach-Object {
        'exercise_{0:D4}.gif' -f [int]$_.id
    })
$actualGifNames = @(Get-ChildItem -LiteralPath (
        Join-Path $resolvedAssetsRoot 'exercise_gifs') -File -Filter '*.gif' |
        Select-Object -ExpandProperty Name)
$expectedHoldNames = @($catalog |
    Where-Object mode -eq 'Hold' |
    ForEach-Object { 'exercise_{0:D4}.png' -f [int]$_.id })
$actualHoldNames = @(Get-ChildItem -LiteralPath (
        Join-Path $resolvedAssetsRoot 'exercise_hold_frames') -File -Filter '*.png' |
        Select-Object -ExpandProperty Name)
$directionExercises = @($catalog | Where-Object directionSequence -ne 'None')
$invalidDirectionExercises = @($directionExercises | Where-Object {
        [string]$_.sideSequence -notin @('Continuous', 'Alternating',
            'ScreenLeftThenRight', 'ScreenRightThenLeft',
            'ScreenLeftLeadThenRightLead', 'ScreenRightLeadThenLeftLead',
            'ShownHandPositionThenOpposite', 'ShownHandAndFootPositionThenOpposite', 'ShownFootPositionThenOpposite') -or
        [string]$_.mode -ne 'Repetition' -or
        [string]$_.presentation -ne 'Motion' -or
        [string]$_.directionSequence -notin @(
            'ForwardThenBackward',
            'BackwardThenForward',
            'ClockwiseThenCounterclockwise',
            'CounterclockwiseThenClockwise',
            'InwardThenOutward',
            'OutwardThenInward')
    })
$expectedDirectionNames = @($directionExercises | ForEach-Object {
        'exercise_{0:D4}.mp4' -f [int]$_.id
    })
$directionVideoRoot = Join-Path $resolvedAssetsRoot 'exercise_direction_videos'
$actualDirectionNames = if (Test-Path -LiteralPath $directionVideoRoot) {
    @(Get-ChildItem -LiteralPath $directionVideoRoot -File -Filter '*.mp4' |
        Select-Object -ExpandProperty Name)
}
else {
    @()
}
$directionAssetsDiffer = if ($expectedDirectionNames.Count -eq 0 -and
    $actualDirectionNames.Count -eq 0) {
    $false
}
else {
    @(Compare-Object ($expectedDirectionNames | Sort-Object) `
            ($actualDirectionNames | Sort-Object)).Count -gt 0
}

if (@(Compare-Object ($expectedVideoNames | Sort-Object) `
            ($actualVideoNames | Sort-Object)).Count -gt 0 -or
    @(Compare-Object ($expectedGifNames | Sort-Object) `
            ($actualGifNames | Sort-Object)).Count -gt 0 -or
    @(Compare-Object ($expectedHoldNames | Sort-Object) `
            ($actualHoldNames | Sort-Object)).Count -gt 0 -or
    $directionAssetsDiffer -or
    $invalidDirectionExercises.Count -gt 0) {
    throw 'The media directories contain missing or orphaned exercise assets.'
}

$directionTransforms = Import-PowerShellDataFile -LiteralPath (
    Join-Path $PSScriptRoot 'ExerciseDirectionMediaTransforms.psd1')

$externalMedia = Import-PowerShellDataFile -LiteralPath (
    Join-Path $PSScriptRoot 'ExternalExerciseMedia.psd1') -SkipLimitCheck

function Get-PlaybackProbe {
    param([string]$VideoPath, [string]$Filters)
    $output = @(& ffmpeg -hide_banner -nostats -threads 1 -i $VideoPath `
        -vf $Filters -an -f null - 2>&1)
    if ($LASTEXITCODE -ne 0) { throw "Could not decode $VideoPath." }
    return $output -join "`n"
}

function Test-PlaybackFrames {
    param(
        [string]$Label,
        [string]$VideoPath,
        [double]$Duration,
        [bool]$CheckMotion,
        [string]$Crop
    )

    # A single black frame can flash on every loop. Look inside the picture
    # so light padding around a dark frame cannot hide it from blackframe.
    $filters = 'crop=144:128,blackframe=amount=99:threshold=22'
    if ($CheckMotion) { $filters = "$motionFreezeFilter,$filters" }
    $probeText = Get-PlaybackProbe -VideoPath $VideoPath -Filters $filters
    $blackFrames = [regex]::Matches($probeText, 'frame:(\d+) pblack:')
    if ($blackFrames.Count) {
        $failures.Add((
            '{0}: {1} black frames, first at frame {2}' -f
            $Label, $blackFrames.Count, $blackFrames[0].Groups[1].Value))
    }
    if (-not $CheckMotion -or $probeText -notmatch 'freeze_start:') { return }

    # Confirm a potential freeze inside the picture. White padding dilutes
    # the mean pixel change in slow floor exercises. Remove only the rows
    # added by a known centered pad, keeping the same threshold and duration.
    if ($Crop -match '^crop=(?<w>\d+):(?<h>\d+):\d+:\d+,pad=\k<w>:\k<w>:0:(?<y>\d+):white$' -and
        [int]$Matches.h + 2 * [int]$Matches.y -eq [int]$Matches.w) {
        # Round padding down to even rows, retaining the entire source.
        $padding = 2 * [int][Math]::Floor(128 * [int]$Matches.y / [int]$Matches.w)
        $height = 256 - 2 * $padding
        $probeText = Get-PlaybackProbe -VideoPath $VideoPath `
            -Filters "crop=256:$height,$motionFreezeFilter"
    }

    $culture = [Globalization.CultureInfo]::InvariantCulture
    $maximumFreeze = 0.0
    foreach ($match in [regex]::Matches($probeText, 'freeze_duration: ([0-9.]+)')) {
        $maximumFreeze = [Math]::Max($maximumFreeze,
            [double]::Parse($match.Groups[1].Value, $culture))
    }
    # A freeze at the end has no freeze_end or freeze_duration event.
    $starts = [regex]::Matches($probeText, 'freeze_start: ([0-9.]+)')
    $ends = [regex]::Matches($probeText, 'freeze_end: ([0-9.]+)')
    if ($starts.Count -gt $ends.Count) {
        $lastStart = [double]::Parse($starts[-1].Groups[1].Value, $culture)
        $maximumFreeze = [Math]::Max($maximumFreeze, $Duration - $lastStart)
    }
    if ($maximumFreeze -ge $maximumMotionFreezeSeconds) {
        $failures.Add((
            '{0}: motion presentation contains a {1:0.###}-second freeze' -f
            $Label, $maximumFreeze))
    }
}

foreach ($exercise in $directionExercises) {
    if ($ExerciseIds.Count -gt 0 -and [int]$exercise.id -notin $ExerciseIds) { continue }
    $directionVideoPath = Join-Path $resolvedAssetsRoot (
        'exercise_direction_videos/exercise_{0:D4}.mp4' -f [int]$exercise.id)
    $directionProbeJson = & ffprobe `
        -v error `
        -show_entries 'stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate:format=duration' `
        -of json `
        $directionVideoPath
    if ($LASTEXITCODE -ne 0) {
        $failures.Add("$($exercise.id): directional ffprobe failed")
        continue
    }
    $directionProbe = $directionProbeJson | ConvertFrom-Json
    $directionVideoStreams = @(
        $directionProbe.streams | Where-Object codec_type -eq 'video')
    $directionAudioStreams = @(
        $directionProbe.streams | Where-Object codec_type -eq 'audio')
    $directionDuration = [double]::Parse(
        [string]$directionProbe.format.duration,
        [Globalization.CultureInfo]::InvariantCulture)
    $transform = $directionTransforms[[int]$exercise.id]
    $sourceId = if ($transform.Mode -eq 'ExactExercise') {
        [int]$transform.SecondExerciseId
    } else { [int]$exercise.id }
    $sourceDurationText = & ffprobe -v error -show_entries format=duration `
        -of default=noprint_wrappers=1:nokey=1 (Join-Path $resolvedAssetsRoot (
            'exercise_videos/exercise_{0:D4}.mp4' -f $sourceId))
    if ($LASTEXITCODE -ne 0) {
        $failures.Add("$($exercise.id): directional source duration probe failed")
        continue
    }
    $sourceDuration = [double]::Parse([string]$sourceDurationText,
        [Globalization.CultureInfo]::InvariantCulture)
    if ($transform.Mode -eq 'ReviewedSourceSegment') {
        $sourceDuration = [double]$transform.DurationSeconds
    }
    if ($directionVideoStreams.Count -ne 1 -or
        $directionVideoStreams[0].codec_name -ne 'h264' -or
        $directionVideoStreams[0].width -ne 256 -or
        $directionVideoStreams[0].height -ne 256 -or
        $directionVideoStreams[0].pix_fmt -ne 'yuv420p' -or
        $directionAudioStreams.Count -ne 0 -or
        $directionVideoStreams[0].r_frame_rate -ne '20/1' -or
        -not [double]::IsFinite($directionDuration) -or
        $directionDuration -le 0 -or
        [Math]::Abs($directionDuration - $sourceDuration) -gt 0.051) {
        $failures.Add(
            "$($exercise.id): invalid directional codec, dimensions, audio, or duration")
    }

    Test-PlaybackFrames -Label "$($exercise.id) opposite direction" `
        -VideoPath $directionVideoPath -Duration $directionDuration -CheckMotion $true

    $directionKeyframeJson = & ffprobe `
        -v error `
        -select_streams 'v:0' `
        -skip_frame nokey `
        -show_frames `
        -show_entries 'frame=best_effort_timestamp_time' `
        -of json `
        $directionVideoPath
    if ($LASTEXITCODE -ne 0) {
        $failures.Add("$($exercise.id): directional keyframe probe failed")
        continue
    }
    $directionKeyframes = @(
        ($directionKeyframeJson | ConvertFrom-Json).frames |
            ForEach-Object {
                [double]::Parse(
                    [string]$_.best_effort_timestamp_time,
                    [Globalization.CultureInfo]::InvariantCulture)
            })
    if (@($directionKeyframes | Where-Object {
                [Math]::Abs($_) -le 0.025
            }).Count -eq 0) {
        $failures.Add(
            "$($exercise.id): no keyframe at the start of the opposite-direction clip")
    }
}

$tempRoot = Join-Path ([IO.Path]::GetTempPath()) (
    'StreetWorkoutVideoVerification-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tempRoot | Out-Null
$checkedCount = 0
$renderedVideoHashes = [System.Collections.Generic.List[object]]::new(
    $catalog.Count)

try {
    foreach ($exercise in $catalog) {
        $videoPath = Join-Path $resolvedAssetsRoot ([string]$exercise.video)
        if (-not (Test-Path -LiteralPath $videoPath)) {
            $failures.Add("$($exercise.id): missing $videoPath")
            continue
        }

        $renderedVideoHashes.Add([pscustomobject]@{
                Hash = (Get-FileHash `
                        -LiteralPath $videoPath `
                        -Algorithm SHA256).Hash
                Id = [int]$exercise.id
                Name = [string]$exercise.name
            })

        # All catalog identities, inventories, source assignments and duplicate
        # hashes remain audited. An explicit batch limits only media decoding.
        if ($ExerciseIds.Count -gt 0 -and [int]$exercise.id -notin $ExerciseIds) { continue }
        $checkedCount++

        $probeJson = & ffprobe `
            -v error `
            -show_entries 'stream=codec_type,codec_name,width,height,pix_fmt:format=duration' `
            -of json `
            $videoPath
        if ($LASTEXITCODE -ne 0) {
            $failures.Add("$($exercise.id): ffprobe failed")
            continue
        }

        $probe = $probeJson | ConvertFrom-Json
        $videoStreams = @($probe.streams | Where-Object codec_type -eq 'video')
        $audioStreams = @($probe.streams | Where-Object codec_type -eq 'audio')
        $duration = [double]::Parse(
            [string]$probe.format.duration,
            [Globalization.CultureInfo]::InvariantCulture)

        if ($videoStreams.Count -ne 1 -or
            $videoStreams[0].codec_name -ne 'h264' -or
            $videoStreams[0].width -ne 256 -or
            $videoStreams[0].height -ne 256 -or
            $videoStreams[0].pix_fmt -ne 'yuv420p' -or
            $audioStreams.Count -ne 0 -or
            $duration -lt 0.4 -or
            $duration -gt 60) {
            $failures.Add("$($exercise.id): invalid codec, dimensions, audio, or duration")
        }

        $cadenceRange = $reviewedWorkoutCadenceDurationRanges[[int]$exercise.id]
        if ($null -ne $cadenceRange -and
            ($duration -lt [double]$cadenceRange.Minimum -or
                $duration -gt [double]$cadenceRange.Maximum)) {
            $failures.Add(
                "$($exercise.id): reviewed workout-cadence duration regressed")
        }

        $checkMotion = [string]$exercise.mode -eq 'Repetition' -and
            [string]$exercise.presentation -eq 'Motion'
        Test-PlaybackFrames -Label $exercise.id -VideoPath $videoPath `
            -Duration $duration -CheckMotion $checkMotion `
            -Crop $externalMedia[[int]$exercise.id].Crop

        if ([string]$exercise.mode -eq 'Hold') {
            $lastFramePath = Join-Path $tempRoot ('exercise_{0:D4}.png' -f [int]$exercise.id)
            & ffmpeg `
                -hide_banner `
                -loglevel error `
                -y `
                -sseof -0.05 `
                -i $videoPath `
                -frames:v 1 `
                $lastFramePath
            if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $lastFramePath)) {
                $failures.Add("$($exercise.id): cannot decode final hold frame")
                continue
            }

            $targetFramePath = Join-Path $resolvedAssetsRoot (
                'exercise_hold_frames/exercise_{0:D4}.png' -f [int]$exercise.id)
            $metricOutput = @(& magick compare `
                    -metric RMSE `
                    $targetFramePath `
                    $lastFramePath `
                    'null:' 2>&1)
            if ($LASTEXITCODE -notin @(0, 1)) {
                $failures.Add("$($exercise.id): hold-frame comparison failed")
                continue
            }

            $metricText = $metricOutput -join ' '
            $normalizedMatch = [regex]::Match($metricText, '\((?<value>[0-9.]+)\)')
            if (-not $normalizedMatch.Success -or
                [double]::Parse(
                    $normalizedMatch.Groups['value'].Value,
                    [Globalization.CultureInfo]::InvariantCulture) -gt 0.08) {
                $failures.Add("$($exercise.id): final frame does not match reviewed hold target")
            }
        }

        if ($checkedCount % 25 -eq 0) {
            Write-Output "Verified $checkedCount / $mediaAuditCount MP4 files"
        }
    }
}
finally {
    $resolvedTempRoot = [IO.Path]::GetFullPath($tempRoot)
    $systemTempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
    if ($resolvedTempRoot.StartsWith(
            $systemTempRoot,
            [StringComparison]::OrdinalIgnoreCase)) {
        Remove-Item -LiteralPath $resolvedTempRoot -Recurse -Force
    }
}

$duplicateRenderedVideoGroups = @(
    $renderedVideoHashes |
        Group-Object Hash |
        Where-Object Count -gt 1 |
        Sort-Object Count -Descending)
if ($duplicateRenderedVideoGroups.Count -eq 0) {
    Write-Output 'Duplicate rendered-video SHA256 groups: none'
}
else {
    Write-Output (
        'Duplicate rendered-video SHA256 groups: {0}' -f
        $duplicateRenderedVideoGroups.Count)
    foreach ($duplicateGroup in $duplicateRenderedVideoGroups) {
        $movementLabels = @(
            $duplicateGroup.Group |
                Sort-Object Id |
                ForEach-Object { '{0}: {1}' -f $_.Id, $_.Name })
        Write-Output (
            '  {0} ({1} files): {2}' -f
            $duplicateGroup.Name,
            $duplicateGroup.Count,
            ($movementLabels -join '; '))
    }
}

if ($failures.Count -gt 0) {
    throw ("$($failures.Count) exercise MP4 verification checks failed:`n" + ($failures -join "`n"))
}

& (Join-Path $PSScriptRoot 'Test-FieldExerciseMotion.ps1') -AssetsRoot $resolvedAssetsRoot -ExerciseIds $ExerciseIds

Write-Output "Verified: $checkedCount / $mediaAuditCount MP4 assets; full catalog inventory: $($catalog.Count)"
Write-Output 'Checked hold videos match their reviewed static targets'
