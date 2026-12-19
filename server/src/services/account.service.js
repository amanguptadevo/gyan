const users = require('../repos/users');
const matches = require('../repos/matches');
const otps = require('../repos/otps');
const cloud = require('./cloudinary.service');
// Removes the account, its sessions, codes, avatar and certificate copies. Old matches keep their place for other players,
// with this player's name replaced by "Deleted player".
async function deleteAccount(u) {
  const mine = await matches.forPlayer(u.id, 1000);
  await cloud.deleteUserAssets(u.id, mine.filter(m => m.certificateUrl).map(m => m.matchId));
  await matches.anonymize(u.id);
  await otps.removeAllFor(u.email);
  await users.remove(u.id);
}
module.exports = { deleteAccount };
