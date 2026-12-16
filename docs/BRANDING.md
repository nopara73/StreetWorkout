# Street Workout identity

[Street Workout](https://nopara73.github.io/StreetWorkout/) is the name on
Android and the web. Use `StreetWorkout` for the
[repository](https://github.com/nopara73/StreetWorkout), solution, projects and
managed namespaces. Use `street-workout` for browser assets and
`street_workout` for Android resources.

## Artwork

Street Workout keeps the [original ribbon logo](../tools/branding/street-workout.svg)
in bone and chartreuse on graphite. Both the [source image](../tools/branding/street-workout-reference.png)
and the [round icon](../tools/branding/street-workout-round.svg) retain
the artwork that shipped before the rename. Android uses its original launcher
resources on the setup screen, including adaptive and themed variants.
The browser uses the original SVG for setup and the favicon, and the
192-pixel Android icon for installation.

Run `node tools/branding/render.mjs` with ImageMagick 7 to regenerate the
additional home-screen icons and [link preview](../tools/branding/share.svg).
The renderer leaves the original Android resources and web SVG intact.
The branding tests check the original SVG digest, the matching paths on
both platforms and the name used throughout the app.

The renderer exports two cards from the same SVG. The web build fingerprints
[the 1200 × 630 card](../tools/branding/share.png) for shared app links.
Upload [the 1280 × 640 card](../tools/branding/github.png) under **Settings →
General → Social preview** when the repository artwork changes. GitHub stores
that image separately from the files in the repository.

## Upgrading from Nomadic Method

Install the signed Debug build in place. Android recognizes an update by
the package and signer. Keeping the launcher and privacy component names
stable also protects shortcuts and the system health-permission entry point.
Android continues to own health-data consent.

The account [Pages site](https://github.com/nopara73/nopara73.github.io)
forwards both `/Flux/` and `/NomadicMethod/` to `/StreetWorkout/`, carrying
the query string and fragment. All three paths use the same HTTPS origin.
Both the instant controls and the fully loaded app open the same saved data
in the same browser profile. Changing the storage key would split the user's
workout history. Do not create repositories at the old names and break
GitHub's repository redirects.

| Surface | Identifier |
| --- | --- |
| Android package | `com.local.nomadicmethod` |
| Android launcher | `com.local.nomadicmethod.MainActivity` |
| Android health-permission activity | `com.local.nomadicmethod.RecoveryPrivacyActivity` |
| Android workout preferences | `nomadic_method_workout_state` |
| Android exercise database | `nomadic_method_exercises.db` |
| Browser workout storage | `nomadic-method.workout.state.v1` |
| Downloaded exercise-source cache | `StreetWorkoutExerciseSourceCache` |

## Exercise integrity

The rename preserves the catalog revision, exercise IDs, saved sessions,
demonstration video, sound and timing. The source GIFs carry Street Workout
in their comment blocks. Their checksums include those comments. The image
data, palettes, frame delays and loop blocks are unchanged. Historical logs,
recorded accessibility trees and file hashes retain the names actually
observed during those reviews.
