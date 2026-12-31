param(
    [string]$CatalogPath = (Join-Path $PSScriptRoot '..\StreetWorkout\Assets\exercises.json'),
    [string]$OutputPath = (Join-Path $PSScriptRoot '..\DEMONSTRATION_AUDIT.md')
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'ExerciseCatalogDefinitions.ps1')
$definedExerciseIds = @(Get-ExerciseCatalogDefinitions | ForEach-Object { [int]$_.Id })

$catalog = @(Get-Content -LiteralPath $CatalogPath -Raw | ConvertFrom-Json)
$review = Import-PowerShellDataFile -LiteralPath (
    Join-Path $PSScriptRoot 'VerifiedExerciseDemos.psd1') -SkipLimitCheck
$externalMedia = Import-PowerShellDataFile -LiteralPath (
    Join-Path $PSScriptRoot 'ExternalExerciseMedia.psd1') -SkipLimitCheck
$catalogExerciseReplacements = Import-PowerShellDataFile -LiteralPath (
    Join-Path $PSScriptRoot 'CatalogExerciseReplacements.psd1') -SkipLimitCheck
foreach ($entry in $catalogExerciseReplacements.GetEnumerator()) {
    $exerciseId = [int]$entry.Key
    $replacement = $entry.Value
    if ($replacement -isnot [System.Collections.IDictionary] -or
        -not $replacement.ContainsKey('Media') -or
        $replacement.Media -isnot [System.Collections.IDictionary]) {
        throw "Replacement $exerciseId has no valid reviewed media definition."
    }
    $externalMedia[$exerciseId] = $replacement.Media
}
$posecodeMedia = Import-PowerShellDataFile -LiteralPath (
    Join-Path $PSScriptRoot 'PosecodeExerciseMedia.psd1') -SkipLimitCheck
$exactMediaCopies = Import-PowerShellDataFile -LiteralPath (
    Join-Path $PSScriptRoot 'ExactExerciseMediaCopies.psd1') -SkipLimitCheck
$exactMediaTransforms = Import-PowerShellDataFile -LiteralPath (
    Join-Path $PSScriptRoot 'ExactExerciseMediaTransforms.psd1') -SkipLimitCheck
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

$externalIds = @($review.ReviewedExternal | ForEach-Object { [int]$_ })
$internalAnatomyIds = @(
    $review.ReviewedInternalAnatomy | ForEach-Object { [int]$_ })
$humanExternalIds = @(
    $externalIds | Where-Object {
        $externalMedia.ContainsKey($_) -and
        $externalMedia[$_].ContainsKey('Human') -and
        [bool]$externalMedia[$_].Human
    })
$otherExternalCount = $externalIds.Count - $humanExternalIds.Count
$posecodeIds = @($review.ReviewedPosecode | ForEach-Object { [int]$_ })
$svgIds = @($review.PurposeBuiltSvg | ForEach-Object { [int]$_ })
$copyIds = @($review.ReviewedExactCopies | ForEach-Object { [int]$_ })
$transformIds = @($review.ReviewedExactTransforms | ForEach-Object { [int]$_ })
$retainedIds = @(
    $externalIds + $internalAnatomyIds + $posecodeIds + $svgIds +
        $copyIds + $transformIds |
        Sort-Object -Unique)

$duplicateReviewedIds = @(
    $externalIds + $internalAnatomyIds + $posecodeIds + $svgIds +
        $copyIds + $transformIds |
        Group-Object |
        Where-Object Count -ne 1)
$catalogDifference = @(Compare-Object `
        ($retainedIds | Sort-Object) `
        (@($catalog.id | ForEach-Object { [int]$_ }) | Sort-Object))
if ($duplicateReviewedIds.Count -gt 0 -or $catalogDifference.Count -gt 0) {
    throw 'The bundled catalog must exactly match the retained reviewed inventory.'
}

$missingDirectMappings = @(
    @(($externalIds + $internalAnatomyIds) |
        Where-Object { -not $externalMedia.ContainsKey($_) }) +
        @($posecodeIds | Where-Object { -not $posecodeMedia.ContainsKey($_) }))
$copyMappingsMatch =
    (@($copyIds | Sort-Object) -join ',') -eq
    (@($exactMediaCopies.Keys |
            ForEach-Object { [int]$_ } |
            Sort-Object) -join ',')
$transformMappingsMatch =
    (@($transformIds | Sort-Object) -join ',') -eq
    (@($exactMediaTransforms.Keys |
            ForEach-Object { [int]$_ } |
            Sort-Object) -join ',')
if ($missingDirectMappings.Count -gt 0 -or
    -not $copyMappingsMatch -or
    -not $transformMappingsMatch) {
    throw 'The retained inventory does not match its reviewed media mappings.'
}

if ($otherExternalCount -ne 0 -or $posecodeIds.Count -ne 0 -or
    $svgIds.Count -ne 0 -or
    @($internalAnatomyIds | Where-Object {
            -not $externalMedia[$_].AuthoritativeAnatomicalVisualization -or $externalMedia[$_].Human
        }).Count -ne 0) {
    throw 'Every retained direct demonstration must be reviewed human footage or an explicitly approved internal-anatomy exception.'
}

$unverifiedCopySources = @(
    $exactMediaCopies.Values |
        ForEach-Object { [int]$_ } |
        Where-Object { $_ -notin $humanExternalIds })
$unverifiedTransformSources = @(
    $exactMediaTransforms.Values |
        ForEach-Object { [int]$_.Source } |
        Where-Object { $_ -notin $humanExternalIds })
if ($unverifiedCopySources.Count -gt 0 -or
    $unverifiedTransformSources.Count -gt 0) {
    throw 'A retained copy or transform requires a reviewed human source.'
}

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
    throw 'The catalog contains an invalid canonical assignment or a legacy muscleGroups field.'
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

$lines = [System.Collections.Generic.List[string]]::new()
$lines.Add('# Street Workout demonstration quality audit')
$lines.Add('')
$humanCount = $humanExternalIds.Count + $copyIds.Count + $transformIds.Count
$stills = @($catalog | Where-Object presentation -eq 'Still').Count
$movingHolds = @($catalog | Where-Object { $_.mode -eq 'Hold' -and $_.presentation -eq 'Motion' }).Count
$directions = @($catalog | Where-Object directionSequence -ne 'None').Count
$lines.Add(('Of **{0}** bundled exercise records, **{1}** show a person performing the movement.' -f
        $catalog.Count, $humanCount))
foreach ($id in $internalAnatomyIds) {
    $exercise = $catalog | Where-Object id -eq $id
    $lines.Add(('[{0}]({1}) ({2}) uses a reviewed medical visualization' -f
            $exercise.name, $externalMedia[$id].SourcePage, $id))
    $lines.Add('because an exterior view cannot show the muscle contracting and releasing.')
}
$lines.Add('')
$lines.Add(('The package includes {0} hold images. For {1} holds the image is visible' -f
        ($stills + $movingHolds), $stills))
$lines.Add(('throughout. The other {0} show the entry before settling on the image.' -f $movingHolds))
$lines.Add(('{0} records include a second direction video.' -f $directions))
$lines.Add('')
$lines.Add('The table counts all bundled records, including those retained for older')
$lines.Add('workouts. A record can contribute to several groups, with one primary assignment.')
$lines.Add('For distinct selectable movements, see the [coverage ledger](docs/catalog-audit/modifier_coverage_deficits_current.json).')
$lines.Add('')
$lines.Add('| Canonical muscle group | Primary exercises | All meaningful assignments |')
$lines.Add('| --- | ---: | ---: |')
foreach ($canonicalGroup in $canonicalGroups) {
    $stableKey = [string]$canonicalGroup.StableKey
    $primaryCount = @($catalog | Where-Object {
            [string]$_.primaryCanonicalGroup -eq $stableKey
        }).Count
    $allAssignmentCount = @($catalog | Where-Object {
            [string]$_.primaryCanonicalGroup -eq $stableKey -or
            $stableKey -in @($_.secondaryCanonicalGroups)
        }).Count
    $lines.Add(('| {0} | {1} | {2} |' -f
            [string]$canonicalGroup.DisplayName,
            $primaryCount,
            $allAssignmentCount))
}

$lines.Add('')
$lines.Add('## Retained source quality')
$lines.Add('')
$lines.Add('| Source | Records |')
$lines.Add('| --- | ---: |')
$lines.Add(('| Direct human footage | {0} |' -f $humanExternalIds.Count))
$lines.Add(('| Exact copies of reviewed human footage | {0} |' -f $copyIds.Count))
$lines.Add(('| Exact transforms of reviewed human footage | {0} |' -f $transformIds.Count))
$lines.Add(('| Approved internal anatomy visualizations | {0} |' -f $internalAnatomyIds.Count))
$lines.Add('')
$lines.Add('The [source inventory](tools/VerifiedExerciseDemos.psd1) lists each exercise once.')
$lines.Add('Copies and transforms require a direct human source and a review of the final movement.')
$lines.Add('')
$lines.Add('## Review records')
$lines.Add('')
$lines.Add('- The [revision 116 review](docs/catalog-audit/demonstration-review-2027-01-01.json) links the previous and current media, generator settings and timed workout checks.')
$lines.Add('- [Workout captures](docs/catalog-audit/evidence/2027-01-01-demonstrations) show the setup, movement and transition for each revised exercise.')
$lines.Add('- [The August 2026 review](docs/CATALOG_DEMONSTRATION_INTEGRITY_AUDIT.md) documents the earlier inventory and corrections.')

$lines | Set-Content -LiteralPath $OutputPath -Encoding utf8
Write-Output "Audit: $([IO.Path]::GetFullPath($OutputPath))"
Write-Output "Retained and verified: $($catalog.Count)"
Write-Output 'Placeholders bundled: 0'
