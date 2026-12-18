import * as Sentry from '@sentry/react-native';

// Crash and error reports. This is its own Sentry project (React Native), separate from the server's.
// Without EXPO_PUBLIC_SENTRY_DSN nothing is sent, so local builds stay quiet.
const DSN = process.env.EXPO_PUBLIC_SENTRY_DSN || '';
export const sentryOn = !!DSN;

export function initMonitoring() {
  if (!DSN) return;
  Sentry.init({
    dsn: DSN,
    enabled: !__DEV__,
    sendDefaultPii: false,          // no emails or IP addresses
    tracesSampleRate: 0,            // errors only
    enableNativeFramesTracking: false,
  });
}

export const wrapApp = <T extends React.ComponentType<any>>(c: T): T => (DSN ? (Sentry.wrap(c) as unknown as T) : c);

// Report a handled problem (for example the server's game_crashed). Never throws.
export function report(e: unknown, context?: Record<string, unknown>) {
  if (!DSN) return;
  try { Sentry.captureException(e instanceof Error ? e : new Error(String(e)), context ? { extra: context } : undefined); } catch { /* ignore */ }
}
// Only the player id (not the name or email) is attached, so a crash can be matched to a report without personal data.
export function setMonitoringUser(id: string | null) {
  if (!DSN) return;
  try { Sentry.setUser(id ? { id } : null); } catch { /* ignore */ }
}
