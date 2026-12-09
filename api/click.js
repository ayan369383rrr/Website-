// POST /api/click — records a click BEFORE the visitor is sent to the
// advertiser. Body: { offerId } or { slotId }.
// Returns { ok, url, clicks } where `url` is the stored tracking link and
// `clicks` is the total recorded clicks for that offer/slot.
// If the offer/slot has no tracking link yet, returns { ok:false, error:'no-link' }
// and records nothing.
const { readState, writeState, newId } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const body = req.body || {};
    const { state, persisted } = await readState();
    let target = null;
    let kind = '';
    if (body.offerId) {
      target = state.offers.find((o) => o.id === body.offerId);
      kind = 'offer';
    } else if (body.slotId) {
      target = state.adSlots.find((s) => s.id === body.slotId);
      kind = 'slot';
    }
    if (!target) return res.status(404).json({ ok: false, error: 'not-found' });
    if (!target.link) return res.status(200).json({ ok: false, error: 'no-link' });
    if (target.status && target.status !== 'active') {
      return res.status(200).json({ ok: false, error: 'paused' });
    }
    state.clicks.unshift({
      id: newId('click'),
      offerId: kind === 'offer' ? target.id : null,
      slotId: kind === 'slot' ? target.id : null,
      label: target.title || target.label,
      network: target.network || 'Adsterra',
      ts: Date.now(),
    });
    await writeState(state);
    const clicks = state.clicks.filter((c) =>
      kind === 'offer' ? c.offerId === target.id : c.slotId === target.id,
    ).length;
    return res.status(200).json({ ok: true, url: target.link, clicks, persisted });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String((e && e.message) || e) });
  }
};
