param(
    [string]$AssetsRoot = (Join-Path $PSScriptRoot '..\StreetWorkout\Assets'),
    [int[]]$ExerciseIds = @()
)

$ErrorActionPreference = 'Stop'
$catalog = Get-Content -LiteralPath (Join-Path $AssetsRoot 'exercises.json') -Raw | ConvertFrom-Json
$field = @($catalog | Where-Object {
    $_.locomotionSpace -eq 'Field' -and (-not $ExerciseIds.Count -or $_.id -in $ExerciseIds)
})

# An animated title over a still runner can pass a whole-frame freeze check.
# Look for changes of at least 16 luma levels in the lower middle of these
# 256px films, away from titles and padding. A binary mask mean of 1 means
# about 0.4% of this strip changed. This only detects suspect footage.
# The workout review checks stride pattern, direction and speed visually.
$filters = "crop=224:64:16:128,tblend=all_mode=difference,lut=y='if(gte(val,16),255,0)'," +
    'signalstats,metadata=mode=print:key=lavfi.signalstats.YAVG'
foreach ($exercise in $field) {
    $path = Join-Path $AssetsRoot $exercise.video
    $output = & ffmpeg -hide_banner -nostats -threads 1 -i $path -vf $filters -an -f null - 2>&1
    if ($LASTEXITCODE -ne 0) { throw "Cannot decode field exercise $($exercise.id)." }
    $pairs = [regex]::Matches(($output -join "`n"), 'lavfi\.signalstats\.YAVG=([0-9.]+)')
    $moving = 0
    foreach ($pair in $pairs) {
        $mean = [double]::Parse($pair.Groups[1].Value, [Globalization.CultureInfo]::InvariantCulture)
        if ($mean -ge 1) { $moving++ }
    }
    if (-not $pairs.Count -or 4 * $moving -lt $pairs.Count) {
        throw "Check $($exercise.id) ($($exercise.name)) for a still subject. Lower-frame motion in $moving of $($pairs.Count) frame pairs."
    }
}
if ($field.Count) { Write-Output "Checked lower-frame motion in $($field.Count) field demonstrations." }
