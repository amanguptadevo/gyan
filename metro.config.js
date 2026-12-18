// Sentry adds a debug ID to every bundle so crash reports can be matched with source maps.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');
module.exports = getSentryExpoConfig(__dirname);
