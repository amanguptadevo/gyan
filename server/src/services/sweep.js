// Every minute: close the connection of anyone who was banned (for example by editing the user in MongoDB Atlas) or deleted
// while they were online. Bans made in the admin panel already do this at once; this covers every other way.
const users = require('../repos/users');
async function sweep(io) {
  const sockets = [...io.sockets.sockets.values()].filter(s => s.data.user && !s.data.user.guest);
  const bad = await users.invalidAmong([...new Set(sockets.map(s => s.data.user.id))]);
  let n = 0;
  for (const s of sockets) if (bad.has(s.data.user.id)) { s.emit('admin:warning', { message: 'Your account has been suspended.' }); s.disconnect(true); n++; }
  return n;
}
function start(io) { const t = setInterval(() => sweep(io).catch(e => console.error('[sweep]', e.message)), 60 * 1000); t.unref(); return t; }
module.exports = { sweep, start };
