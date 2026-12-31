# Only explicit review records can establish approval. Unchanged metadata and
# successful decoding do not establish visual or anatomical correctness.
. (Join-Path $PSScriptRoot 'ExerciseDisplayNames.ps1')
$catalogReviewDimensions = @(
    'Metadata', 'FullLoop', 'Crop', 'LoopSeam', 'PlaybackSpeed',
    'Mirroring', 'Travel', 'HoldFrame', 'Equipment', 'Workout')

function Get-CatalogMetadataHash {
    param([Parameter(Mandatory)]$Exercise)
    # Dated physical reviews keep their original identity wording. Only exact
    # reviewed display aliases normalize; other metadata and unknown names do not.
    $reviewed = $Exercise | ConvertTo-Json -Depth 100 | ConvertFrom-Json
    $reviewed.name = Get-ExerciseIdentityName -ExerciseId ([int]$reviewed.id) -Name ([string]$reviewed.name)
    $json = ConvertTo-Json -InputObject $reviewed -Depth 100 -Compress
    $bytes = [Text.Encoding]::UTF8.GetBytes($json)
    [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()
}

function Get-HistoricalReactionReviewText {
    param([string]$Text, [int]$ExerciseId)
    $reviewRevision = if ($ExerciseId -in 1741..1744) { 110 } else { 106 }
    $path = Join-Path $PSScriptRoot "../docs/catalog-audit/reaction-protocols-through$reviewRevision.json"
    $frozenText = [IO.File]::ReadAllText($path).Replace("`r`n", "`n")
    $frozen = $frozenText | ConvertFrom-Json
    if ($ExerciseId -notin $frozen.plans.exerciseId) { return $Text }
    $current = $Text | ConvertFrom-Json
    $families = @($current.families | Where-Object { $_.id -cin $frozen.families.id })
    $plans = @($current.plans | Where-Object { $_.exerciseId -in $frozen.plans.exerciseId })
    if ($current.version -ne $frozen.version -or
        (ConvertTo-Json -InputObject $families -Depth 100 -Compress) -cne
            (ConvertTo-Json -InputObject @($frozen.families) -Depth 100 -Compress) -or
        (ConvertTo-Json -InputObject $plans -Depth 100 -Compress) -cne
            (ConvertTo-Json -InputObject @($frozen.plans) -Depth 100 -Compress)) {
        throw 'An existing reaction family or protocol changed; historical review cannot be reused.'
    }
    # Bind dated evidence to its complete unchanged definition. Append-only
    # admissions do not rewrite old evidence or exempt changed old responses.
    return $frozenText
}

function Get-CatalogAssetHashes {
    param([Parameter(Mandatory)]$Exercise, [Parameter(Mandatory)][string]$AssetsRoot)
    $id = [int]$Exercise.id
    $expectedVideo = 'exercise_videos/exercise_{0:D4}.mp4' -f $id
    if ([string]$Exercise.video -cne $expectedVideo) {
        throw "Unexpected runtime video path for exercise $id."
    }
    $paths = @($expectedVideo)
    if ([string]$Exercise.mode -eq 'Hold') {
        $paths += 'exercise_hold_frames/exercise_{0:D4}.png' -f $id
    }
    if ([string]$Exercise.directionSequence -ne 'None') {
        $paths += 'exercise_direction_videos/exercise_{0:D4}.mp4' -f $id
    }
    if ([string]$Exercise.practice -eq 'Reaction training') {
        $definition = 'reaction_drills.json'
        $drills = Get-Content -LiteralPath (Join-Path $AssetsRoot $definition) -Raw | ConvertFrom-Json
        $plans = @($drills.plans | Where-Object { [int]$_.exerciseId -eq $id })
        if ($plans.Count -ne 1) { throw "Missing exact reaction plan for exercise $id." }
        $families = @($drills.families | Where-Object { $_.id -ceq $plans[0].familyId })
        $count = switch ([string]$plans[0].protocol) {
            'Initiation' { 1 }; 'StopOnly' { 1 }; 'TwoChoice' { 2 }; 'FourChoice' { 4 }; 'ContextChoice' { 4 }
            'DirectionalContext' { 2 }
            default { throw "Invalid reaction protocol for exercise $id." }
        }
        $familySize = if ($plans[0].protocol -ceq 'DirectionalContext') { 2 } else { 4 }
        if ($families.Count -ne 1 -or @($families[0].actions).Count -ne $familySize) {
            throw "Missing exact response family for exercise $id."
        }
        $paths += $definition
        foreach ($action in @($families[0].actions | Select-Object -First $count)) {
            $paths += [string]$action.video
            $paths += [string]$action.preview
        }
    }
    $hashes = [ordered]@{}
    foreach ($relative in $paths) {
        $path = Join-Path $AssetsRoot $relative
        if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
            throw "Missing runtime asset for exercise ${id}: $relative"
        }
        if ($relative -eq 'reaction_drills.json') {
            # Checkouts may change JSON newlines. Bind the exact UTF-8 text
            # after LF normalization; all binary movie/frame hashes stay raw.
            $text = [IO.File]::ReadAllText($path).Replace("`r`n", "`n")
            $text = Get-HistoricalReactionReviewText -Text $text -ExerciseId $id
            $text = Restore-ReviewedReactionLabels -Text $text
            $bytes = [Text.Encoding]::UTF8.GetBytes($text)
            $hashes[$relative] = [Convert]::ToHexString(
                [Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()
        } else {
            $hashes[$relative] = (Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash.ToLowerInvariant()
        }
    }
    return $hashes
}

function Get-CatalogReviewResult {
    param(
        [Parameter(Mandatory)]$Exercise,
        [Parameter(Mandatory)][string]$AssetsRoot,
        [System.Collections.IDictionary]$Review
    )
    $metadataHash = Get-CatalogMetadataHash -Exercise $Exercise
    $assetHashes = Get-CatalogAssetHashes -Exercise $Exercise -AssetsRoot $AssetsRoot
    # Exact, separately reviewed metadata amendments may retain earlier evidence.
    # Both fingerprints must match; unknown metadata or asset drift stays stale.
    if ($null -ne $Review -and $metadataHash -cne [string]$Review.metadataSha256) {
        foreach ($file in @('post-filter-variety-review-2026-10-31.json', 'context-response-review-2026-10-31.json')) {
          $amendmentPath = Join-Path $PSScriptRoot "../docs/catalog-audit/$file"
          if (Test-Path -LiteralPath $amendmentPath) {
            $amendments = (Get-Content -LiteralPath $amendmentPath -Raw | ConvertFrom-Json).metadataAmendments
            $matched = @($amendments | Where-Object {
                [int]$_.id -eq [int]$Exercise.id -and
                $_.metadataSha256 -ceq $metadataHash -and
                $_.previousMetadataSha256 -ceq [string]$Review.metadataSha256
            })
            if ($matched.Count -eq 1) { $metadataHash = [string]$matched[0].previousMetadataSha256 }
          }
        }
    }
    $dimensions = [ordered]@{}
    foreach ($name in $catalogReviewDimensions) { $dimensions[$name] = 'UNREVIEWED' }
    $result = [ordered]@{
        Status = 'UNREVIEWED'
        Reason = 'No explicit review is recorded for this exercise.'
        MetadataSha256 = $metadataHash
        AssetSha256 = $assetHashes
        ActualFinalDemonstration = 'Not established by this comparison.'
        Dimensions = $dimensions
    }
    if ($null -eq $Review) { return [pscustomobject]$result }

    if ([string]$Review.metadataSha256 -cne $metadataHash -or
        $Review.assets -isnot [System.Collections.IDictionary] -or
        @($Review.assets.Keys).Count -ne @($assetHashes.Keys).Count -or
        @($assetHashes.Keys | Where-Object {
            [string]$Review.assets[$_] -cne [string]$assetHashes[$_]
        }).Count -gt 0) {
        $result.Status = 'STALE'
        $result.Reason = 'The recorded review does not match the current metadata and every runtime asset.'
        return [pscustomobject]$result
    }

    $reviewedAt = [DateTimeOffset]::MinValue
    if (-not [DateTimeOffset]::TryParse([string]$Review.reviewedAt, [ref]$reviewedAt) -or
        [string]::IsNullOrWhiteSpace([string]$Review.method) -or
        [string]::IsNullOrWhiteSpace([string]$Review.observedAction) -or
        @($Review.evidence | Where-Object { -not [string]::IsNullOrWhiteSpace([string]$_) }).Count -eq 0 -or
        $Review.checks -isnot [System.Collections.IDictionary]) {
        $result.Reason = 'The review lacks its date, method, observed action, evidence, or explicit checks.'
        return [pscustomobject]$result
    }
    $result.ActualFinalDemonstration = [string]$Review.observedAction
    foreach ($name in $catalogReviewDimensions) {
        $check = $Review.checks[$name]
        if ($check -isnot [System.Collections.IDictionary] -or
            [string]::IsNullOrWhiteSpace([string]$check.reason)) { continue }
        $status = [string]$check.status
        if ($status -cin @('PASS', 'FAIL')) { $dimensions[$name] = $status }
        elseif ($status -ceq 'NOT_APPLICABLE' -and $name -eq 'HoldFrame' -and
            [string]$Exercise.mode -ne 'Hold') { $dimensions[$name] = $status }
    }
    if ('FAIL' -in @($dimensions.Values)) {
        $result.Status = 'FAIL'
        $result.Reason = 'The explicit review records one or more failed checks.'
    }
    elseif ('UNREVIEWED' -notin @($dimensions.Values)) {
        $result.Status = 'PASS'
        $result.Reason = 'Every required check has an explicit verdict bound to the current metadata and runtime assets.'
    }
    else {
        $result.Reason = 'One or more required review dimensions remain unreviewed.'
    }
    return [pscustomobject]$result
}

function Read-CatalogReviewEvidence {
    param([string]$Path)
    $byId = @{}
    if ([string]::IsNullOrWhiteSpace($Path)) { return $byId }
    $document = Get-Content -LiteralPath $Path -Raw | ConvertFrom-Json -AsHashtable
    if ($document.schemaVersion -ne 1 -or $document.entries -isnot [array]) {
        throw 'Catalog review evidence must use schemaVersion 1 and an entries array.'
    }
    foreach ($entry in $document.entries) {
        $id = [int]$entry.id
        if ($id -lt 1 -or $byId.ContainsKey($id)) {
            throw 'Catalog review evidence contains an invalid or repeated exercise ID.'
        }
        $byId[$id] = $entry
    }
    return $byId
}

# Resolve the media that Generate-ExerciseCatalog actually uses. A replacement
# can override the base source, then an execution review can narrow the clip.
function Get-DemonstrationSources {
    param([int[]]$Ids, [string]$ToolsRoot = $PSScriptRoot)
    $media = Import-PowerShellDataFile (Join-Path $ToolsRoot 'ExternalExerciseMedia.psd1') -SkipLimitCheck
    $replacements = Import-PowerShellDataFile (Join-Path $ToolsRoot 'CatalogExerciseReplacements.psd1') -SkipLimitCheck
    $timing = Import-PowerShellDataFile (Join-Path $ToolsRoot 'ExerciseExecutionCorrections.psd1')
    $directions = Import-PowerShellDataFile (Join-Path $ToolsRoot 'ExerciseDirectionMediaTransforms.psd1')
    $holds = Import-PowerShellDataFile (Join-Path $ToolsRoot 'HoldExerciseFrames.psd1') -SkipLimitCheck
    $transforms = Import-PowerShellDataFile (Join-Path $ToolsRoot 'ExactExerciseMediaTransforms.psd1')
    $sources = @{}
    foreach ($id in $Ids) {
        # Opposite wrist circles reverse the reviewed inward GIF. The legacy
        # replacement media for the outward ID never enters the generator.
        $transform = $transforms[$id]
        $sourceId = if ($transform) { [int]$transform.Source } else { $id }
        $replacement = $replacements[$sourceId]
        $source = if ($replacement) { $replacement.Media.Clone() } else { $media[$sourceId].Clone() }
        if ($transform) {
            foreach ($key in $transform.Keys) { $source["Transform$key"] = $transform[$key] }
        }
        $source.HoldFramePercent = if ($replacements[$id]) { [int]$replacements[$id].HoldFramePercent } else { [int]$holds[$id] }
        if ($timing[$sourceId] -and $timing[$sourceId].ContainsKey('StartSeconds')) {
            $source.StartSeconds = $timing[$sourceId].StartSeconds
            $source.DurationSeconds = $timing[$sourceId].DurationSeconds
        }
        if ($directions[$id]) {
            foreach ($key in $directions[$id].Keys) { $source["Direction$key"] = $directions[$id][$key] }
        }
        $sources[$id] = $source
    }
    return $sources
}

function Assert-DemonstrationSource {
    param([int]$Id, [System.Collections.IDictionary]$Source, [System.Collections.IDictionary]$Review)
    if (-not $Source -or -not $Review -or $Source.Count -ne $Review.Count -or
        $Source.Human -isnot [bool] -or -not $Source.Human -or
        $Source.Video -isnot [bool] -or -not $Source.Video -or
        $Source.PingPong -isnot [bool] -or $Source.PingPong -or
        $Source.MirrorForAlternation -isnot [bool] -or $Source.MirrorForAlternation -or
        $Source.LocalSourceSha256 -cnotmatch '^[a-f0-9]{64}$' -or
        $Source.LocalSourceFile -cnotmatch '^[a-zA-Z0-9_][a-zA-Z0-9_.-]*\.mp4$') {
        throw "Invalid demonstration source for exercise $Id."
    }
    foreach ($field in $Source.Keys) {
        # Compare scalar JSON values to distinguish numbers from strings and
        # booleans. PowerShell's ordinary comparison coerces the right operand.
        if ($field -cnotin $Review.Keys -or
            (ConvertTo-Json -InputObject $Source[$field] -Compress) -cne
            (ConvertTo-Json -InputObject $Review[$field] -Compress)) {
            throw "Reviewed demonstration $Id differs from the generator at $field."
        }
    }
}

function Read-DemonstrationReview {
    $reviews = Read-CatalogReviewEvidence -Path (Join-Path $PSScriptRoot '../docs/catalog-audit/demonstration-review-2027-01-01.json')
    $sources = Get-DemonstrationSources -Ids $reviews.Keys
    foreach ($id in $reviews.Keys) {
        Assert-DemonstrationSource -Id $id -Source $sources[$id] -Review $reviews[$id].source
    }
    return $reviews
}

function Resolve-DemonstrationReview {
    param(
        [Parameter(Mandatory)]$Exercise,
        [Parameter(Mandatory)][string]$AssetsRoot,
        [Parameter(Mandatory)][System.Collections.IDictionary]$Review,
        [System.Collections.IDictionary]$Amendment
    )
    if ($null -eq $Amendment) { return $Review }

    # Link both complete sets of runtime assets. Keep the earlier admission's
    # metadata, evidence and verdicts subject to their own checks as well.
    $id = [int]$Exercise.id
    if ($Review.id -ne $id -or $Amendment.id -ne $id -or
        $Review.assets -isnot [System.Collections.IDictionary] -or
        $Amendment.previousAssets -isnot [System.Collections.IDictionary] -or
        $Review.assets.Count -ne $Amendment.previousAssets.Count -or
        @($Review.assets.Keys | Where-Object {
            $Review.assets[$_] -cne $Amendment.previousAssets[$_]
        }).Count -gt 0) {
        throw "Exercise $id does not match the prior demonstration review."
    }
    $current = Get-CatalogReviewResult -Exercise $Exercise -AssetsRoot $AssetsRoot -Review $Amendment
    if ($current.Status -cne 'PASS' -or (Get-CatalogMetadataHash $Exercise) -cne $Amendment.metadataSha256) {
        throw "Exercise $id requires an exact current demonstration review. $($current.Reason)"
    }
    $linked = [ordered]@{}
    foreach ($key in $Review.Keys) { $linked[$key] = $Review[$key] }
    $linked.assets = $Amendment.assets
    return $linked
}
