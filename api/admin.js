// POST /api/admin — every owner write action. Body: { action, ...fields }.
// Actions: createOffer, updateOffer, deleteOffer, toggleOffer,
// createAdSlot, updateAdSlot, deleteAdSlot,
// recordConversion, deleteConversion, saveSettings, loadStarter, resetClicks,
// getUsers, deleteUser.
// Returns { ok, state, persisted }.
const { readState, writeState, seed, newId } = require('./_lib');

const CATEGORIES = ['gift-cards', 'surveys', 'apps', 'gaming', 'finance', 'shopping', 'sweepstakes'];
const NETWORKS = ['My Link', 'AdBlueMedia', 'CPAGrip', 'Adsterra'];

function cleanOffer(o, existing) {
  const title = String(o.title || '').trim();
  if (!title) throw new Error('Offer title is required');
  const link = String(o.link || '').trim();
  if (link && !/^https?:\/\//i.test(link)) throw new Error('Tracking link must start with http:// or https://');
  return {
    id: o.id || newId('offer'),
    title,
    category: CATEGORIES.includes(o.category) ? o.category : 'gift-cards',
    network: NETWORKS.includes(o.network) ? o.network : 'CPAGrip',
    desc: String(o.desc || '').trim(),
    action: String(o.action || 'View offer').trim(),
    minutes: Math.max(1, parseInt(o.minutes, 10) || 5),
    device: String(o.device || 'Any').trim(),
    payout: String(o.payout || '').trim(),
    link,
    status: o.status === 'paused' ? 'paused' : 'active',
    steps: Array.isArray(o.steps)
      ? o.steps.map((s) => String(s).trim()).filter(Boolean)
      : String(o.steps || '').split('\n').map((s) => s.trim()).filter(Boolean),
  };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const body = req.body || {};
    const { state } = await readState();
    if (!Array.isArray(state.users)) state.users = [];
    const action = body.action;

    if (action === 'getUsers') {
      // Read-only for the Admin dashboard. The public /api/state endpoint
      // deliberately does not expose users; this one is only called by
      // the (unlisted) admin page. No passwords or OTP codes are stored.
      return res.status(200).json({ ok: true, users: state.users });
    } else if (action === 'deleteUser') {
      state.users = state.users.filter((u) => u.id !== body.userId);
    } else if (action === 'createOffer') {
      state.offers.unshift(cleanOffer(body.offer || body));
    } else if (action === 'updateOffer') {
      const i = state.offers.findIndex((o) => o.id === body.offer.id);
      if (i < 0) return res.status(404).json({ ok: false, error: 'offer-not-found' });
      state.offers[i] = cleanOffer({ ...state.offers[i], ...body.offer });
    } else if (action === 'deleteOffer') {
      state.offers = state.offers.filter((o) => o.id !== body.offerId);
    } else if (action === 'toggleOffer') {
      const o = state.offers.find((x) => x.id === body.offerId);
      if (!o) return res.status(404).json({ ok: false, error: 'offer-not-found' });
      o.status = o.status === 'paused' ? 'active' : 'paused';
    } else if (action === 'createAdSlot') {
      const label = String(body.slot.label || '').trim();
      if (!label) throw new Error('Ad slot label is required');
      state.adSlots.push({
        id: newId('slot'),
        label,
        size: String(body.slot.size || '').trim(),
        position: String(body.slot.position || 'top').trim(),
        link: String(body.slot.link || '').trim(),
        status: 'active',
      });
    } else if (action === 'updateAdSlot') {
      const i = state.adSlots.findIndex((s) => s.id === body.slot.id);
      if (i < 0) return res.status(404).json({ ok: false, error: 'slot-not-found' });
      state.adSlots[i] = { ...state.adSlots[i], ...body.slot };
    } else if (action === 'deleteAdSlot') {
      state.adSlots = state.adSlots.filter((s) => s.id !== body.slotId);
    } else if (action === 'recordConversion') {
      const amount = parseFloat(body.conversion.amount);
      if (!body.conversion.offerId || Number.isNaN(amount)) {
        throw new Error('Conversion needs an offer and a payout amount');
      }
      const offer = state.offers.find((o) => o.id === body.conversion.offerId);
      state.conversions.unshift({
        id: newId('conv'),
        offerId: body.conversion.offerId,
        label: offer ? offer.title : body.conversion.offerId,
        amount,
        note: String(body.conversion.note || '').trim(),
        ts: Date.now(),
      });
    } else if (action === 'deleteConversion') {
      state.conversions = state.conversions.filter((c) => c.id !== body.conversionId);
    } else if (action === 'saveSettings') {
      state.settings = {
        siteName: String(body.settings.siteName || 'TopOffers').trim(),
        headline: String(body.settings.headline || '').trim(),
        subheadline: String(body.settings.subheadline || '').trim(),
      };
    } else if (action === 'loadStarter') {
      const fresh = seed();
      state.offers = fresh.offers;
      state.adSlots = fresh.adSlots;
    } else if (action === 'resetClicks') {
      state.clicks = [];
    } else {
      return res.status(400).json({ ok: false, error: 'unknown-action' });
    }

    const persisted = await writeState(state);
    return res.status(200).json({ ok: true, state, persisted });
  } catch (e) {
    return res.status(400).json({ ok: false, error: String((e && e.message) || e) });
  }
};
