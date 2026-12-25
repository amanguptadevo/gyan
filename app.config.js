// Replaces app.json. Reads the build environment, so one file works for local runs and CI.
//   SERVER_URL (or EXPO_PUBLIC_SERVER_URL)  the game server. Cleartext (http://) traffic is allowed only when it starts with http://
//   SENTRY_ORG, SENTRY_PROJECT, SENTRY_AUTH_TOKEN  only needed to upload source maps to Sentry (the upload is skipped without a token)
const serverUrl = (process.env.SERVER_URL || process.env.EXPO_PUBLIC_SERVER_URL || '').trim();
const cleartext = /^http:\/\//i.test(serverUrl);

const sentry = ['@sentry/react-native/expo', {
  ...(process.env.SENTRY_ORG ? { organization: process.env.SENTRY_ORG } : {}),
  ...(process.env.SENTRY_PROJECT ? { project: process.env.SENTRY_PROJECT } : {}),
}];

module.exports = {
  expo: {
    name: 'Gyan 26',
    slug: 'gyan26',
    version: '1.0.0',
    orientation: 'portrait',
    scheme: 'gyan26',
    icon: './assets/icon.png',
    userInterfaceStyle: 'dark',
    backgroundColor: '#0b1437',
    extra: { serverUrl },
    android: {
      package: 'com.gyan26.app',
      blockedPermissions: ['android.permission.SYSTEM_ALERT_WINDOW', 'android.permission.RECORD_AUDIO'],
      versionCode: Number(process.env.VERSION_CODE || 1),       // Play Store needs a higher number for every upload
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#0b1437',
        monochromeImage: './assets/adaptive-icon-mono.png',
      },
      softwareKeyboardLayoutMode: 'resize',
      // room links: https://<server>/join/CODE opens the app when the server is https
      intentFilters: /^https:\/\//i.test(serverUrl) ? [{
        action: 'VIEW',
        autoVerify: false,
        data: [{ scheme: 'https', host: serverUrl.replace(/^https:\/\//i, '').replace(/\/.*$/, ''), pathPrefix: '/join' }],
        category: ['BROWSABLE', 'DEFAULT'],
      }] : undefined,
    },
    plugins: [
      ['expo-build-properties', { android: { usesCleartextTraffic: cleartext } }],
      ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 240, backgroundColor: '#0b1437', resizeMode: 'contain' }],
      // the app only plays sounds: no microphone, no background playback service
      ['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }],
      'expo-font',
      sentry,
      './plugins/withReleaseSigning',
    ],
  },
};
