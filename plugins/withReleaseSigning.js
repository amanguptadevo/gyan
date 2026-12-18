// Small Expo config plugin: signs the release build with your own keystore.
// The keystore details come from environment variables (the GitHub workflow sets them from secrets):
//   GYAN_KEYSTORE_PATH, GYAN_KEYSTORE_PASSWORD, GYAN_KEY_ALIAS, GYAN_KEY_PASSWORD
// Without them the release build falls back to the debug key (fine for testing, NOT accepted by the Play Store).
const { withAppBuildGradle } = require('@expo/config-plugins');

const SIGNING = `
        release {
            def ksPath = System.getenv('GYAN_KEYSTORE_PATH')
            if (ksPath) {
                storeFile file(ksPath)
                storePassword System.getenv('GYAN_KEYSTORE_PASSWORD')
                keyAlias System.getenv('GYAN_KEY_ALIAS')
                keyPassword System.getenv('GYAN_KEY_PASSWORD')
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, cfg => {
    let g = cfg.modResults.contents;
    if (g.includes('GYAN_KEYSTORE_PATH')) return cfg;                         // already applied

    // 1) add signingConfigs.release next to the debug one
    if (!/signingConfigs\s*\{/.test(g)) throw new Error('withReleaseSigning: signingConfigs block not found in app/build.gradle');
    g = g.replace(/signingConfigs\s*\{/, m => m + SIGNING);

    // 2) the release build type uses it (when a keystore is given), otherwise keeps the debug key
    const i = g.search(/buildTypes\s*\{/);
    const j = i < 0 ? -1 : g.indexOf('release {', i);
    if (j < 0) throw new Error('withReleaseSigning: release build type not found in app/build.gradle');
    const head = g.slice(0, j), tail = g.slice(j);
    if (!/signingConfig\s+signingConfigs\.debug/.test(tail)) throw new Error('withReleaseSigning: release signingConfig line not found');
    g = head + tail.replace(/signingConfig\s+signingConfigs\.debug/, "signingConfig System.getenv('GYAN_KEYSTORE_PATH') ? signingConfigs.release : signingConfigs.debug");

    cfg.modResults.contents = g;
    return cfg;
  });
};
