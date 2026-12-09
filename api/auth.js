// POST /api/auth — record a visitor who has just signed up through real
// Firebase Auth on the public site (Google Sign-In or Phone OTP). The
// Firebase client SDK verifies the Google account / SMS code before it
// returns a user, so by the time this endpoint is called the method is
// verified. This endpoint stores only the verified identity (uid, method,
// email or phone, display name) — never a password or an OTP code.
// Body: { uid, method: 'google'|'phone', email, phone, displayName }.
// Returns { ok, usersCount, persisted }. A duplicate uid updates the
// existing record instead of creating a second one.
// NOTE: this endpoint does not verify the Firebase ID token server-side
// (that needs a Firebase Admin service account, which is not configured).
// Treat the stored record as "client-verified by Firebase Auth", not as a
// server-verified session. The sign-up gate itself is enforced in the
// browser by Firebase Auth state.
const { readState, writeState } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const body = req.body || {};
    const uid = String(body.uid || '').trim();
    const method = body.method === 'phone' ? 'phone' : body.method === 'google' ? 'google' : '';
    if (!uid || !method) return res.status(400).json({ ok: false, error: 'uid-and-method-required' });
    const email = String(body.email || '').trim();
    const phone = String(body.phone || '').trim();
    if (method === 'google' && !email) return res.status(400).json({ ok: false, error: 'google-signup-needs-email' });
    if (method === 'phone' && !phone) return res.status(400).json({ ok: false, error: 'phone-signup-needs-phone' });
    const { state } = await readState();
    if (!Array.isArray(state.users)) state.users = [];
    const now = Date.now();
    const existing = state.users.find((u) => u.id === uid);
    if (existing) {
      existing.method = method;
      existing.email = email || existing.email || '';
      existing.phone = phone || existing.phone || '';
      existing.displayName = String(body.displayName || existing.displayName || '').trim();
      existing.lastSeenAt = now;
    } else {
      state.users.unshift({
        id: uid,
        method,
        email,
        phone,
        displayName: String(body.displayName || '').trim(),
        createdAt: now,
        lastSeenAt: now,
      });
    }
    const persisted = await writeState(state);
    return res.status(200).json({ ok: true, usersCount: state.users.length, persisted });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String((e && e.message) || e) });
  }
};
