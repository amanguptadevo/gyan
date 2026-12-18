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

## Get an APK from GitHub (no Expo account needed)
1. Put the server online first (see the server README) and note its address, for example `https://gyan26.example.com`.
2. Create a GitHub repository and upload everything in this folder (the `.github` folder must be included).
3. In the repository open Settings > Secrets and variables > Actions > Variables > New repository variable.
   Name `SERVER_URL`, value your server address.
4. Push to `main` (or open the Actions tab > "Build Android APK" > Run workflow).
5. When the run is green, open it and download the artifact `gyan26-apk`. Unzip it and install the APK on the phone.

The APK is signed with a debug key, which is fine for testing and sharing directly.
For the Play Store you need your own release keystore and an AAB build.

## Notes
- `usesCleartextTraffic` is on so an `http://` test server works. Use `https://` for the real server.
- App id: `com.gyan26.app`. Change it in `app.json` before publishing.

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
