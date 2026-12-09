// GET /api/state — returns the whole site state (settings, offers, ad slots,
// clicks, conversions) plus `persisted` (true when backed by Vercel Blob).
// Signed-up users are NOT exposed here: this endpoint is public, so it
// returns only `usersCount`. The full users list is available to the owner
// in Admin via POST /api/admin { action: 'getUsers' }.
const { readState } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { state, persisted } = await readState();
    const { users, ...publicState } = state;
    return res.status(200).json({ persisted, usersCount: Array.isArray(users) ? users.length : 0, ...publicState });
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
};
