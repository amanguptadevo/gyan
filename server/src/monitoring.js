// Crash and error reporting. Does nothing unless SENTRY_DSN is set.
const env = require('./config/env');
let Sentry = null;
if (env.sentryDsn && !env.isTest) {
  Sentry = require('@sentry/node');
  Sentry.init({ dsn: env.sentryDsn, environment: process.env.NODE_ENV || 'development', tracesSampleRate: 0, sendDefaultPii: false });
  console.log('[info] Sentry crash reporting is enabled. This is a normal start-up message, not an error.');
}
// The last 50 problems, shown in the admin panel (Health tab). Memory only: cleared on restart.
const recent = [];
const note = (message, where = '') => { recent.unshift({ time: new Date().toISOString(), message: String(message).slice(0, 400), where }); if (recent.length > 50) recent.pop(); };
const capture = (e, extra) => {
  note(e && e.message ? e.message : e, extra && (extra.path || extra.room) ? String(extra.path || extra.room) : '');
  try { Sentry && Sentry.captureException(e, extra ? { extra } : undefined); } catch { /* never throw from the reporter */ }
};
const recentErrors = () => recent.slice();
const flush = () => (Sentry ? Sentry.flush(2000) : Promise.resolve());
module.exports = { capture, flush, note, recentErrors, sentryOn: () => !!Sentry };
