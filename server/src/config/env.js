// Loads .env and exposes every setting in one place. No secrets are hard-coded here.
require('dotenv').config();
const e = process.env;
const isTest = e.NODE_ENV === 'test' || e.GYAN_FAST === '1';
const list = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);

module.exports = {
  isTest,
  isProd: e.NODE_ENV === 'production',
  port: Number(e.PORT) || 3000,
  mongoUri: isTest ? '' : (e.MONGODB_URI || ''),          // empty => in-memory store (tests / quick local run)
  mongoDb: e.MONGODB_DB || 'gyan2',                        // database name inside the cluster. Always set, so Gyan 26 never lands in the shared "test" database
  corsOrigins: list(e.CORS_ORIGIN),                        // empty or "*" => allow all (the mobile app has no origin)
  frontendUrl: e.FRONTEND_URL || '',
  jwt: {
    accessSecret: e.JWT_ACCESS_SECRET || 'dev-access-secret-change-me',
    refreshSecret: e.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-me',
    accessExpires: e.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpires: e.JWT_REFRESH_EXPIRES_IN || '30d',
  },
  emailjs: {
    serviceId: e.EMAILJS_SERVICE_ID, templateId: e.EMAILJS_TEMPLATE_ID,
    publicKey: e.EMAILJS_PUBLIC_KEY, privateKey: e.EMAILJS_PRIVATE_KEY,
    fromName: e.EMAIL_FROM_NAME || 'Gyan 26',
  },
  cloudinary: { cloudName: e.CLOUDINARY_CLOUD_NAME, apiKey: e.CLOUDINARY_API_KEY, apiSecret: e.CLOUDINARY_API_SECRET,
    folder: (e.CLOUDINARY_FOLDER || 'gyan2').replace(/^\/+|\/+$/g, '') },   // everything Gyan 26 uploads goes under this folder
  sentryDsn: e.SENTRY_DSN || '',
  contactEmail: e.SUPPORT_EMAIL || '',                      // shown on the privacy and delete-account pages
  appName: 'Gyan 26',
  seedAdmin: { email: e.SEED_ADMIN_EMAIL, password: e.SEED_ADMIN_PASSWORD },
};
