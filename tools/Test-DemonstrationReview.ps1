param([switch]$ListMediaPaths)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'CatalogReviewEvidence.ps1')
$root = Split-Path $PSScriptRoot -Parent
$assets = Join-Path $root 'StreetWorkout/Assets'
$reviews = Read-DemonstrationReview
if ($reviews.Count -ne 440) { throw 'The revision 116 demonstration review must contain 440 exercises.' }

# Pages checks out only the reviewed inputs and GIFs it needs. Derive the
# paths from the generator definitions after matching the review exactly.
if ($ListMediaPaths) {
    foreach ($id in $reviews.Keys) {
        '/tools/ReviewedSourceMedia/' + $reviews[$id].source.LocalSourceFile
        '/StreetWorkout/Assets/exercise_gifs/exercise_{0:D4}.gif' -f $id
    }
    return
}

$byId = @{}
Get-Content -LiteralPath (Join-Path $assets 'exercises.json') -Raw | ConvertFrom-Json | ForEach-Object {
    $byId[[int]$_.id] = $_
}
$verified = Import-PowerShellDataFile (Join-Path $PSScriptRoot 'VerifiedExerciseDemos.psd1') -SkipLimitCheck
foreach ($id in $reviews.Keys) {
    $review = $reviews[$id]
    $exercise = $byId[$id]
    $direct = $id -in $verified.ReviewedExternal -and -not $review.source.ContainsKey('TransformSource')
    $wristReversal = $id -in $verified.ReviewedExactTransforms -and
        $review.source.TransformSource -in $verified.ReviewedExternal -and
        $reviews.ContainsKey([int]$review.source.TransformSource) -and
        $review.source.TransformReverseFrames -is [bool] -and $review.source.TransformReverseFrames
    if (-not $exercise -or (-not $direct -and -not $wristReversal) -or
        $review.name -cne $exercise.name -or $review.source.HoldFramePercent -ne $exercise.holdFramePercent) {
        throw "Missing or mismatched reviewed exercise $id."
    }
    $result = Get-CatalogReviewResult -Exercise $exercise -AssetsRoot $assets -Review $review
    if ($result.Status -cne 'PASS' -or $review.metadataSha256 -cne (Get-CatalogMetadataHash $exercise)) {
        throw "Exercise $id requires renewed demonstration review. $($result.Reason)"
    }

    $source = Join-Path $PSScriptRoot ('ReviewedSourceMedia/' + $review.source.LocalSourceFile)
    $gif = Join-Path $assets ('exercise_gifs/exercise_{0:D4}.gif' -f $id)
    if ((Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant() -cne $review.source.LocalSourceSha256 -or
        (Get-FileHash -LiteralPath $gif -Algorithm SHA256).Hash.ToLowerInvariant() -cne $review.gifSha256) {
        throw "Source or generated GIF changed for exercise $id."
    }

    $card = 'docs/catalog-audit/evidence/2027-01-01-demonstrations/{0:D4}.webp' -f $id
    if ($review.evidence.Count -ne 1 -or $review.evidence[0] -cne $card -or
        (Get-FileHash -LiteralPath (Join-Path $root $card) -Algorithm SHA256).Hash.ToLowerInvariant() -cne $review.evidenceSha256) {
        throw "Workout evidence changed for exercise $id."
    }
}
Write-Output "Verified sources, generator settings, runtime assets, GIFs and workout evidence for $($reviews.Count) exercises."
