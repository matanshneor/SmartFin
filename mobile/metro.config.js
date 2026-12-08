// Sentry's Metro config (9.12.2026): the same as Expo's default, plus a debug
// id in every bundle, so a crash report points at the line in our source once
// the source maps are uploaded (SENTRY_AUTH_TOKEN on EAS).
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);
