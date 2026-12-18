const bcrypt = require('bcryptjs');
const env = require('../config/env');
const users = require('../repos/users');
async function seedAdmin() {
  const { email, password } = env.seedAdmin;
  if (env.isTest || !email || !password) return;
  if (await users.findByEmail(email)) return;
  let username = 'admin'; if (await users.findByUsername(username)) username = 'admin_' + Date.now().toString(36);
  await users.create({ username, email, passwordHash: await bcrypt.hash(password, 12), role: 'admin', emailVerified: true });
  console.log('[seed] admin account created for', email);
}
module.exports = { seedAdmin };
