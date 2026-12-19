# Gyan 26 server

## Folders
```
src/
  config/       env.js (all settings), db.js (MongoDB connection)
  models/       User, Otp, Match  (Mongoose)
  repos/        users, otps, matches  (all database calls; MongoDB, or memory if MONGODB_URI is empty)
  services/     email (EmailJS), otp, token (JWT), cloudinary, seed
  routes/       auth, user (/api/me), game (leaderboard, certificate, config)
  middleware/   auth, rate limits
  app.js        Express + Socket.IO wiring      index.js  starts DB, seeds admin, listens
  engine.js rooms.js certificate.js             game logic (unchanged rules)
```

## Run
`cp .env.example .env`, fill it, `npm install`, `npm start`. `npm test` needs no outside services.
Gyan 26 always uses its own database inside your cluster (default name `gyan2`, change it with `MONGODB_DB`). It is created automatically on the first write, so you do not make it by hand. Uploads go to the Cloudinary folder `gyan2` (`CLOUDINARY_FOLDER`). This keeps it apart from any other app that uses the same cluster or Cloudinary account.

Without MONGODB_URI the server uses memory (data lost on restart). Without EmailJS keys the OTP is printed in the server log.

## API
| | |
|---|---|
| POST /api/auth/register | username, email, password -> emails a 6-digit code |
| POST /api/auth/verify-email | email, otp -> token + refreshToken |
| POST /api/auth/resend-otp | email |
| POST /api/auth/login | identifier (email or name), password |
| POST /api/auth/refresh, /logout | refreshToken (one-time use, rotates) |
| POST /api/auth/forgot-password, /reset-password | email / email, otp, password |
| POST /api/auth/guest | name (no database record) |
| GET /api/me, GET /api/me/matches, POST /api/me/avatar | Bearer token; avatar = multipart field "avatar", max 2 MB, stored in Cloudinary |
| GET /api/leaderboard, /api/certificate/:matchId/:playerId.png, /api/config | public |

Security: passwords bcrypt (12), OTP stored as a hash, 10 min expiry, 5 tries, 60 s resend wait, rate limits, helmet, refresh tokens stored hashed (max 5 devices), password reset logs out all devices.

## EmailJS template
The server sends these variables, so use any of them in your template: `{{to_email}}` `{{to_name}}` `{{passcode}}` (same as `{{otp}}` / `{{code}}`) `{{subject}}` `{{message}}` `{{time}}` `{{from_name}}`. Set the template's "To Email" field to `{{to_email}}`.

## New in this version
- Cleaned dictionary (offensive words removed: src/data/blocked-words.js), name filter (src/profanity.js) for player, guest and room names.
- Socket events: `word:check` (validate without sending), `round:draft` (typed-so-far, auto-submitted when time ends or the phone drops), `round:submit` (a rejected word does not lock the round; a valid one is final), `room:rematch`, `player:report`.
- Round result now includes `best` (highest-scoring word possible) and `auto` per player.
- Host passes to the next connected player when the host leaves or drops.
- Ban a player: set `banned: true` on the user in MongoDB Atlas. Reports are in the `reports` collection.
- `POST /api/auth/delete-account` (identifier, password). Web pages: `/privacy`, `/delete-account`, `/join/GYAN1234`.
- `GET /api/practice/round`, `POST /api/practice/check`, `GET /api/scorecard/:matchId/:playerId.png`.
- Sentry: set SENTRY_DSN. The privacy page is a DRAFT: set SUPPORT_EMAIL and have it reviewed before publishing.
- Rules: two players may play the same word and both score; a player cannot repeat a word in one match; ties share a rank.

## Sharing a cluster / Cloudinary with another app
- Database: set `MONGODB_DB` (default `gyan2`). Never use the default `test` database: the collection names `users` and `otps` would clash with the other app and break logins.
- The Atlas database user needs read/write access to the `gyan2` database (built-in role `readWriteAnyDatabase`, or add `gyan2` to its privileges).
- Cloudinary: set `CLOUDINARY_FOLDER` (default `gyan2`). Account deletion only removes files inside that folder.
