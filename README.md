# Pantry Chef

A cooking companion for Android. Save recipes, scale them, check them against your pantry, build a shopping list, cook step by step with timers, and run standalone kitchen timers.

Built with [Tauri 2](https://tauri.app) as an Android app. It runs on **Android 9 (API 28) and newer**, including **ColorOS 7** (Oppo and Realme, based on Android 10).

- Recipes: search, tag filters, add, edit, duplicate, delete, scale servings, metric or US units
- Pantry check: every ingredient shows **Enough**, **Low** or **Missing**; add what's missing to the shopping list; items expiring within 3 days are flagged
- Shopping list: built from one or more recipes, identical ingredients added up, tap to tick, long-press to remove
- Cook mode: one large step per screen, screen kept on, step timers, several timers at once
- Timers: presets, custom timers, rename and colour, alerts in the app and as native notifications when the app is closed
- Light, dark and system themes, six accent colours or a custom hex, Reduce motion
- Import and export of all data as one JSON file

## Prerequisites

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 22 or newer | `node -v` |
| Rust | stable, via [rustup](https://rustup.rs) | `rustup target add aarch64-linux-android armv7-linux-androideabi` |
| Android SDK | platform 36 or newer, build-tools | Install with Android Studio's SDK Manager |
| Android NDK | r27 or newer | SDK Manager > SDK Tools > NDK (Side by side) |
| JDK | 17 | Android Studio's bundled JBR also works if it is 17 or 21 |
| GitHub CLI | any recent | Only needed to clone or publish: `gh repo clone <owner>/pantry-chef` |

Set these environment variables (PowerShell example, adjust the paths and the NDK version):

```powershell
$env:JAVA_HOME = "C:\Program Files\Java\jdk-17"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:NDK_HOME = "$env:ANDROID_HOME\ndk\30.0.16248370"
```

On macOS or Linux:

```sh
export JAVA_HOME=/path/to/jdk-17
export ANDROID_HOME=$HOME/Android/Sdk
export NDK_HOME=$ANDROID_HOME/ndk/<version>
```

See Tauri's [Android prerequisites](https://tauri.app/start/prerequisites/#android) for more detail.

## Build

```sh
npm install
npm test                 # unit tests (Node, no dependencies)
npm run check:compat     # Babel check: no syntax newer than Chrome 70
```

Debug APK, signed with the Android debug key so it installs straight away:

```sh
npm run tauri android build -- --apk --target aarch64 --target armv7 --debug
```

Output: `src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`

The debug APK is large (about 250 MB) because the Rust libraries keep their debug symbols. Use it for a quick test; the release APK is about 9 MB.

Release APK (signed if `keystore.properties` exists, see below):

```sh
npm run tauri android build -- --apk --target aarch64 --target armv7
```

Output: `src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk`
(named `app-universal-release-unsigned.apk` when no keystore is set up).

`aarch64` covers almost every phone from the last eight years. `armv7` covers older 32-bit phones. Both go into one universal APK.

To try the UI in a desktop browser without building, serve `src/` with any static server, for example `python -m http.server 5173 --directory src`, and open it at a phone-sized window. Native features (notifications, keep screen on, Save as) only work in the app.

### Release signing

The keystore and its passwords are never committed. `.gitignore` excludes `*.jks`, `*.keystore` and `keystore.properties`.

1. Create a keystore (keep it somewhere outside the repository, and back it up: you need the same key for every update):

   ```sh
   keytool -genkeypair -v -keystore C:\Users\you\keys\pantry-chef-release.jks -alias pantrychef -keyalg RSA -keysize 2048 -validity 10000
   ```

2. Copy `src-tauri/gen/android/keystore.properties.example` to `src-tauri/gen/android/keystore.properties` and fill in your values:

   ```properties
   storeFile=C:/Users/you/keys/pantry-chef-release.jks
   storePassword=...
   keyAlias=pantrychef
   keyPassword=...
   ```

3. Run the release build above. Gradle picks up `keystore.properties` and signs the APK. Check it with
   `apksigner verify --print-certs app-universal-release.apk` (apksigner is in `$ANDROID_HOME/build-tools/<version>/`).

## Install on a phone

### Android 9 to 14 (any brand)

1. Copy the APK to the phone (USB, cloud drive or email), or install over USB with `adb install -r app-universal-debug.apk`.
2. Open the APK from the Files app. When asked, allow your Files app to **install unknown apps**, then tap **Install**.
3. On Android 13 and newer, the app asks for notification permission the first time you start a timer. Allow it so timers alert when the app is closed.

### ColorOS 7 (Oppo, Realme; Android 10)

1. Settings > **Security** (or Privacy) > **Install unknown apps**, then allow the app you will open the APK with (File Manager or your browser).
2. Open the APK from **File Manager** and tap **Install**. ColorOS may run a security scan first: tap **Install anyway** if it says the app is unknown.
3. Turn off battery optimisation for Pantry Chef (next section). Without this, ColorOS may stop the app in the background and delay timer notifications.

## Timer alerts and why notifications matter

When a timer reaches zero, Pantry Chef plays a soft three-beep tone, vibrates and shows an alert with the timer's name and a **Done** button. That part runs inside the app's WebView.

**A WebView cannot alert on its own when the app is in the background.** Android pauses JavaScript timers in a WebView that is not visible (and kills the app process when memory is needed), so a countdown that lives only in the page would simply stop. Pantry Chef handles this in two ways:

1. **Every timer stores its absolute end time**, not a remaining duration. When the app comes back, it compares each end time with the clock and marks finished timers as done, even if it was closed the whole time.
2. **When a timer starts, a native notification is scheduled** for its end time with the Android alarm manager (through Tauri's notification plugin). The alarm fires even if the app is closed, and the notification plays the system notification sound. Pausing, cancelling, adding a minute or renaming a timer updates or cancels that notification. Tapping it opens the app on the Timers screen.

The notification is what makes the alert reliable. If notification permission is denied, Pantry Chef says so and timers will only alert while the app is open. The Settings screen shows the current permission and links to the system settings.

Exact timing uses `SCHEDULE_EXACT_ALARM` on Android 12 and `USE_EXACT_ALARM` on Android 13 and newer. If the system refuses exact alarms, the plugin falls back to an inexact alarm, which can be late while the phone is in deep sleep.

**Do Not Disturb.** Notifications follow the phone's Do Not Disturb rules. Inside the app, when Do Not Disturb is on, the tone and vibration are skipped but the visible alert is still shown.

**Sound file.** The alert tone and tap click are generated in code with the Web Audio API (`src/js/lib/tone.js`), so no audio file needs a licence. If Web Audio is not available, the app plays `src/assets/timer.wav`, a WAV rendered from the same tone by `npm run make:wav`. Chrome 70 blocks audio until the user taps, so the audio is unlocked on the first tap.

### Battery optimisation on ColorOS

ColorOS restricts background activity more than stock Android. The app shows a one-time hint about this when you first start a timer. To turn it off:

- **ColorOS 7**: Settings > **Battery** > **Power saving options** (or **App battery management**) > **Pantry Chef** > turn on **Allow background running**, and turn off **Optimise** / **Intelligent restrictions** if shown.
- Also: Settings > **App management** > **Pantry Chef** > **Power saver** (or **Battery usage**) > **Allow background activity**.
- In **Recent apps**, pull down on Pantry Chef's card (or tap the menu) and choose **Lock**, so clearing recent apps does not kill it.
- Newer ColorOS: Settings > Apps > App management > Pantry Chef > Battery usage > **Allow background activity**.

Settings > Timers and alerts > **Battery optimisation** opens the system list directly.

## Compatibility rules

The WebView on Android 9 can be as old as Chrome 69/70, so:

- JavaScript is ES2017 at most: no `?.`, `??`, top-level `await`, private class fields or BigInt. ES modules are fine (Chrome 61+).
- CSS: no flexbox `gap` (margins instead), no `inset`, `:focus-visible`, `dvh`/`svh` or `aspect-ratio`. Custom properties are fine.
- `env(safe-area-inset-*)` always has a fallback of `0px`. Old WebViews report 0, so `MainActivity.kt` also pads the page by the system bar insets natively.

`npm run check:compat` enforces this: it runs every script through `@babel/preset-env` targeting Chrome 70 and fails if Babel would change anything, and it scans the CSS for the rules above. The GitHub Actions workflow (`.github/workflows/test.yml`) runs the unit tests and this check on every push. It does not build the APK.

## Project layout

```
src/                     the app (plain HTML, CSS and ES modules, no bundler)
  index.html             splash, pre-paint theme script
  css/app.css            theme tokens and all styles
  js/app.js              routing, timer clock, alerts
  js/lib/                pure logic, unit tested (units, recipes, pantry, shopping, timers, colours, tone, data)
  js/views/              one file per screen
  js/ui/                 DOM helpers, components, sheets and dialogs
  js/native.js           notification plugin and Android bridge
  assets/timer.wav       Web Audio fallback
tests/                   node:test unit tests
scripts/                 compat check, icon and WAV generators
src-tauri/               Tauri (Rust) host and Android project
  gen/android/app/src/main/java/.../MainActivity.kt   native bridge
```

## Differences from the mockups

The app was compared screen by screen with the mockup artboards in a 390 x 844 browser viewport (light theme). It has **not yet been checked on a physical phone**; do that with the checklist below and add anything you find here.

- **All screens**: tap targets are at least 48px. Visible sizes follow the mockup; the extra area is invisible padding. The tab bar is 64px plus the system navigation bar, instead of 84px (the mockup includes iPhone home-indicator space).
- **Recipe library**: a Settings (gear) button sits next to **+**, because the mockup has no other way to reach Settings. Recipes are sorted by last change.
- **Recipe view**: a **⋯** button (top right) opens Edit, Duplicate, Add all to shopping list and Delete. A line under the title shows servings and times. A **Metric / US** toggle sits beside the Ingredients heading. A Steps list follows the ingredients. A "Use soon" notice appears when an ingredient's pantry item expires within 3 days. When nothing is missing, the button is replaced by "Everything for this recipe is in your pantry."
- **Cook mode**: a close (×) button sits left of the step counter. The timer caption reads "Potatoes · Tap to pause" (mockup: "Pause or resume"). A "Next to finish" line and an **All timers ›** link sit below the timers. The last step's button reads **Finish**.
- **Timers**: all seven presets are shown (the mockup shows four). Tapping a timer card opens Pause/Resume, +1 min, Edit and Cancel. Finished timers sit at the top with +1 min and Dismiss.
- **Pantry**: every item has the minus button (the mockup's Olive oil row has none). "low" means a saved recipe needs more than you have.
- **Settings**: a **Volume** slider appears under Timer sound when sound is on. A **Battery optimisation** row is added in the app. The notifications row is labelled "Background notifications", as in the mockup.
- **Shopping list** and **recipe editor** have no artboards; they use the Pantry screen's style.
- **Dark theme** has no artboard; it uses the tokens in `src/css/app.css` (background `#1c1917`, cards `#292524`, text `#faf7f4`).

## Known limitations

- `com.example.pantrychef` is a placeholder identifier. Change it (and the Kotlin package) before publishing to a store.
- The notification small icon is the launcher icon, which some Android versions show as a plain white shape.
- In the background, the alert uses the notification channel's sound, not the generated tone. Once the channel exists, Android lets the user change its sound in system settings.
- Pantry matching is by name with simple plural rules ("Tomatoes" matches "tomato"), or by the pantry item linked when the recipe was saved. Ingredients whose units cannot be converted (for example "2 pcs" against "500 g") show as **Low**, to be checked by eye.
- Import replaces the recipes, pantry and shopping list; it does not merge.
- The Screen Wake Lock API is missing in Android WebViews, so cook mode keeps the screen on with the native `FLAG_KEEP_SCREEN_ON` flag instead.
- When the app was fully closed and you tap a timer notification, the plugin's tap event fires before the page loads. The app still opens on the Timers screen, because a finished timer is waiting there.
- Timers run for up to 24 hours.
- Android only. The desktop build of Tauri works for development, but is not a target.

## Manual test checklist (real phone)

- [ ] Install the APK; on ColorOS, allow installs from unknown sources first
- [ ] Cold start: the orange splash with the chef's hat and "Pantry Chef" fades into the app in about 1.5 s
- [ ] Add a recipe with ingredients and a step timer
- [ ] Scale it with the servings stepper; amounts show fractions (1 1/2 cups) or decimals (1.2 kg); Metric / US toggles
- [ ] Pantry check: Enough, Low and Missing badges are right; "Add missing to shopping list" adds the shortfall
- [ ] Build a shopping list from two recipes; shared ingredients add up; tick, long-press to remove, clear checked
- [ ] Cook mode with two timers running; the second shows in the summary row
- [ ] Start "Leave in oven" or a 1-minute custom timer, put the app in the background: the notification fires on time
- [ ] Start a 1-minute timer, swipe the app away from recent apps: the notification still fires
- [ ] Reopen the app: the finished timer is marked done at the top of the Timers screen
- [ ] Sound and vibration play when a timer finishes with the app open; Done stops the sound
- [ ] Turn on Reduce motion: screen changes, list animations and the ring pulse are skipped
- [ ] The screen stays on in cook mode
- [ ] Export data, then import the file again
- [ ] Restart the phone or force-stop the app: recipes, pantry, shopping list and theme are kept

## Licence

No licence has been chosen yet. All rights reserved by the repository owner until one is added.
