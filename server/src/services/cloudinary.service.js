const { v2: cloudinary } = require('cloudinary');
const env = require('../config/env');
const c = env.cloudinary;
const AV = `${c.folder}/avatars`, CERT = `${c.folder}/certificates`;
const enabled = () => !env.isTest && !!(c.cloudName && c.apiKey && c.apiSecret);
if (enabled()) cloudinary.config({ cloud_name: c.cloudName, api_key: c.apiKey, api_secret: c.apiSecret, secure: true });

function uploadBuffer(buffer, options) {
  return new Promise((resolve, reject) => cloudinary.uploader.upload_stream({ resource_type: 'image', overwrite: true, ...options },
    (e, r) => (e ? reject(e) : resolve(r))).end(buffer));
}
// Profile picture: square 256px, face-centred. One file per user (re-upload replaces it).
const uploadAvatar = async (buf, userId) => (await uploadBuffer(buf, { folder: AV, public_id: userId, invalidate: true,
  transformation: [{ width: 256, height: 256, crop: 'fill', gravity: 'face' }, { quality: 'auto', fetch_format: 'auto' }] })).secure_url;
const uploadCertificate = async (buf, matchId, playerId) => (await uploadBuffer(buf, { folder: CERT, public_id: `${matchId}_${playerId}` })).secure_url;

const destroy = id => cloudinary.uploader.destroy(id, { resource_type: 'image', invalidate: true }).catch(() => {});
// Account deletion: remove the avatar and every certificate stored for this player.
async function deleteUserAssets(userId, matchIds = []) {
  if (!enabled()) return;
  await destroy(`${AV}/${userId}`);
  for (const id of matchIds) await destroy(`${CERT}/${id}_${userId}`);
}
module.exports = { enabled, uploadAvatar, uploadCertificate, deleteUserAssets };
