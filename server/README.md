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
