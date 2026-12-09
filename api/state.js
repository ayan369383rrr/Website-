// GET /api/state — returns the whole site state (settings, offers, ad slots,
// clicks, conversions) plus `persisted` (true when backed by Vercel Blob).
const { readState } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { state, persisted } = await readState();
    return res.status(200).json({ persisted, ...state });
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
};
