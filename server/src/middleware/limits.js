const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');
const make = (windowMin, max) => rateLimit({ windowMs: windowMin * 60 * 1000, limit: max, standardHeaders: true, legacyHeaders: false,
  skip: () => env.isTest, message: { error: 'too_many_requests' } });
module.exports = { authLimiter: make(15, 100), otpLimiter: make(15, 20) };
