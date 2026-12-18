# Gyan 26 - Android app (Expo / React Native)

Screens: Login / Register / Guest, Home, Single Player setup, Multiplayer (live room list, join by room ID,
locked rooms), Create Room (level, players 2-10, rounds, time, optional room code), Lobby with START,
countdown 3-2-1-GO, spinning wheel (stops on the server's letter), word entry with live points,
round results, final ranking, certificate (view full screen, share / save), Leaderboard.

All game decisions (letter, numbers 1-26 for each round, scoring, word check) are made by the server.
The app only shows them.

## Run on your phone while developing
    npm install
    EXPO_PUBLIC_SERVER_URL=http://YOUR-PC-IP:3000 npx expo start
Open it with Expo Go, or press `a` for an Android emulator. (The emulator reaches your PC at http://10.0.2.2:3000,
which is the default.) The server address can also be changed on the login screen (tap "change" at the bottom).

## Build with GitHub (APK for testing, AAB for the Play Store)
1. Put the server online first (see the server README) and note its address, for example `https://gyan26.example.com`.
2. Create a GitHub repository and upload everything in this folder (the `.github` folder must be included).
3. Settings > Secrets and variables > Actions > **Variables**: add `SERVER_URL`. Optional: `SENTRY_ORG`, `SENTRY_PROJECT`.
4. Push to `main` (or Actions > "Build Android (APK + AAB)" > Run workflow).
5. Download the artifacts `gyan26-apk` (install on a phone) and `gyan26-aab` (upload to the Play Console).

`app.config.js` (replaces `app.json`) reads the build environment. Plain `http://` traffic is allowed **only** when
`SERVER_URL` starts with `http://`; with an `https://` server cleartext is off. Because of this, the "change server" box on
the login screen only works for `https://` servers (or `http://` ones when the app was built with an `http://` SERVER_URL).

## Release signing (you must do this once, and keep the keystore safe)
The Play Store only accepts apps signed with your own key. **If you lose this keystore or its passwords you can never update the app** (unless you use Play App Signing and Google's upload-key reset). Keep two private copies (for example a password manager and an offline drive). Never commit it to GitHub.

1. Create the keystore on your computer (needs Java):
   `keytool -genkeypair -v -storetype PKCS12 -keystore gyan26-release.keystore -alias gyan26 -keyalg RSA -keysize 2048 -validity 10000`
2. Turn it into text: `base64 -w0 gyan26-release.keystore` (on a Mac: `base64 -i gyan26-release.keystore`).
3. GitHub > Settings > Secrets and variables > Actions > **Secrets**, add:
   `ANDROID_KEYSTORE_BASE64` (the text from step 2), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`gyan26`), `ANDROID_KEY_PASSWORD`.
4. Run the workflow. The signing step lives in `plugins/withReleaseSigning.js` (a small Expo config plugin). It reads
   `GYAN_KEYSTORE_PATH`, `GYAN_KEYSTORE_PASSWORD`, `GYAN_KEY_ALIAS`, `GYAN_KEY_PASSWORD`. Without a keystore secret the build falls back to the
   debug key and prints a warning: fine for testing, rejected by the Play Store.
5. In the Play Console turn on Play App Signing when you upload the first AAB.
The version code is the GitHub run number, so every upload is higher than the last one.

## Crash reports (Sentry)
Create a **separate Sentry project of type React Native** (not the server's project) and copy its DSN into the secret
`EXPO_PUBLIC_SENTRY_DSN`. Without the DSN nothing is sent. Source maps are uploaded only when the secret `SENTRY_AUTH_TOKEN`
(and the variables `SENTRY_ORG`, `SENTRY_PROJECT`) are set; otherwise CI sets `SENTRY_DISABLE_AUTO_UPLOAD=true`. Only the player id is attached to reports, no name or email.

## Checks
`npx tsc --noEmit` and `npx expo export --platform android` (both pass).

## Notes
- App id: `com.gyan26.app`. Change it in `app.config.js` before publishing.
- Local run with a plain `http://` server: put `SERVER_URL=http://YOUR-PC-IP:3000` in the environment when you start Expo / build.

## New in this update
- Game keyboard: letters with their numbers for the round, no system keyboard, everything on one screen.
- Live messages while typing (letter, length, dictionary via `word:check`, duplicates). Drafts go to the server about 300 ms after each key.
- Round result shows the best possible word and marks auto-submitted words.
- How to play (3 slides + practice round) shows on first launch; written Rules screen; both open from Home.
- Rematch and Share result card on the final screen.
- Lobby shares `<server>/join/CODE` (never the room code). `gyan26://join/CODE` opens the room (scheme set in app.json).

## Sound, motion and look (second update)
- Sounds are generated tones: `node scripts/make-sounds.js` rewrites `assets/sounds/*.wav`. The speaker button on Home is the mute switch (saved on the phone; it also turns off vibration).
- Wheel: slows down along an ease-out curve, the pointer flicks on every slice edge, with a tick sound. Scores count up. Confetti and a win sound for places 1-3.
- Timer ring: green, orange under 10 s, red and pulsing in the last 5 s, with a beep each second.
- Design: Baloo 2 font (Latin + Hindi) through `components/Text.tsx`, Ionicons for every icon, same colour palette.
- Icons: `python3 scripts/make-icons.py` (needs Pillow) redraws `icon.png`, `adaptive-icon.png`, `adaptive-icon-mono.png` and `splash.png`.
- "Reconnecting…" banner whenever the socket is down; screen stays awake during a game; empty/error states with Retry on rooms, leaderboard, certificate, practice and room screens.

## Safety and settings
- Player rows (lobby, round results, final) have an options button: **Report player** (offensive name, offensive room, cheating, harassment, other, with an optional note) and **Mute player**.
- Muting is saved on the phone only (`src/blocked.ts`). A muted player shows as "Blocked player". Unblock in Settings.
- Settings (Home, gear icon): sound switch, privacy policy link (`<server>/privacy`), blocked players, Delete my account (asks for the password), app version.
- A suspended account (`banned`) is signed out with a message. `game:error` closes the game screen with a message and is reported to Sentry.

## Usability update
- **Word check** waits 250-800 ms depending on how fast the network is (about 1.2x the last round-trip) and stops asking after 32 checks, so the server's 40-try limit is never hit while typing.
- **"3 of 5 submitted"** counter above the player chips during a round.
- **Quick reactions** (Good game! / Nice word! / Oops! / So close! / Well played!) in the lobby, round results and final screen. Fixed list only, so there is no free chat to moderate. Muted players' reactions are hidden.
- **Play again** on the final screen opens a 20 second window with a countdown and shows who is in. The room goes back to the lobby when everybody has tapped or the time ends; players who did not tap leave.
- **Best word** now only shows common words (the 10,000 most used English words, `server/src/data/common-words.txt`). The card is hidden when there is none.
- **UI:** 44 px tap targets, lighter secondary text and placeholders, no text below 12 px, text size follows the phone (capped at 1.3x) plus a "Larger text" switch, Logout moved to Settings, screen transitions, skeleton loaders, English / Hindi labels (Settings > Language).
