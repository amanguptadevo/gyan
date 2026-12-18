// Crash and error reporting. Does nothing unless SENTRY_DSN is set.
const env = require('./config/env');
let Sentry = null;
if (env.sentryDsn && !env.isTest) {
  Sentry = require('@sentry/node');
  Sentry.init({ dsn: env.sentryDsn, environment: process.env.NODE_ENV || 'development', tracesSampleRate: 0, sendDefaultPii: false });
  console.log('[info] Sentry crash reporting is enabled. This is a normal start-up message, not an error.');
}
const capture = (e, extra) => { try { Sentry && Sentry.captureException(e, extra ? { extra } : undefined); } catch { /* never throw from the reporter */ } };
const flush = () => (Sentry ? Sentry.flush(2000) : Promise.resolve());
module.exports = { capture, flush };
