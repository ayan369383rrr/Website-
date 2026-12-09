// Shared data layer for the TopOffers Vercel app.
//
// Persistence: versioned JSON documents in the Vercel Blob store
// "topoffers-data" (store_B8vr4ahGCKRl9pfq, region iad1, public access).
// The store is connected to the Vercel project "topoffers" and its
// read/write token is injected as the BLOB_READ_WRITE_TOKEN env var
// (production + preview + development). No other database is used.
//
// Why versioned pathnames: the first build overwrote a single fixed
// pathname (topoffers-data.json). Writes then succeeded, but reads kept
// returning the older cached copy of that URL, so a recorded click never
// showed up in a later state read. Every write now creates a NEW blob
// (topoffers-data-<ms>.json) and reads pick the newest by uploadedAt, so
// a read can never be served a stale cached copy of an old URL. Old
// versions are pruned, keeping the newest two.
// If the token is missing (e.g. local dev without env), state lives only in
// process memory and `persisted` is false so the UI can warn the owner.
const { put, list, del } = require('@vercel/blob');

const PREFIX = 'topoffers-data-';
let memoryState = null;

function seed() {
  return {
    version: 1,
    settings: {
      siteName: 'Beast Code',
      headline: 'Gift cards from the brands you love, all in one place.',
      subheadline:
        "Tap a gift card, sign up or log in on the advertiser's page, and follow the instructions there. Every offer is sponsored — rewards, eligibility and terms are set by each advertiser.",
    },
    offers: [
      { id: 'google-play', title: 'Google Play Redeem Code', category: 'gift-cards', network: 'My Link', desc: 'See Google Play redeem-code offers on the advertiser\'s page. Sign-up may be required; the code value, eligibility and terms are set by the advertiser.', action: 'Claim gift card', minutes: 3, device: 'Any', payout: '', link: '', status: 'active', steps: ['Tap this offer.', 'Sign up or log in on the advertiser\'s page.', 'Follow the instructions there to qualify.'] },
      { id: 'amazon', title: 'Amazon Gift Card', category: 'gift-cards', network: 'My Link', desc: 'See Amazon gift-card offers on the advertiser\'s page. Sign-up may be required; the card value, eligibility and terms are set by the advertiser.', action: 'Claim gift card', minutes: 3, device: 'Any', payout: '', link: '', status: 'active', steps: ['Tap this offer.', 'Sign up or log in on the advertiser\'s page.', 'Follow the instructions there to qualify.'] },
      { id: 'xbox', title: 'Xbox Gift Card', category: 'gift-cards', network: 'My Link', desc: 'See Xbox gift-card offers on the advertiser\'s page. Sign-up may be required; the card value, eligibility and terms are set by the advertiser.', action: 'Claim gift card', minutes: 4, device: 'Any', payout: '', link: '', status: 'active', steps: ['Tap this offer.', 'Sign up or log in on the advertiser\'s page.', 'Follow the instructions there to qualify.'] },
      { id: 'apple', title: 'Apple Gift Card', category: 'gift-cards', network: 'My Link', desc: 'See Apple gift-card offers on the advertiser\'s page. Sign-up may be required; the card value, eligibility and terms are set by the advertiser.', action: 'Claim gift card', minutes: 3, device: 'Any', payout: '', link: '', status: 'active', steps: ['Tap this offer.', 'Sign up or log in on the advertiser\'s page.', 'Follow the instructions there to qualify.'] },
      { id: 'paypal', title: 'PayPal Gift Card', category: 'gift-cards', network: 'My Link', desc: 'See PayPal gift-card offers on the advertiser\'s page. Sign-up may be required; the card value, eligibility and terms are set by the advertiser.', action: 'Claim gift card', minutes: 5, device: 'Any', payout: '', link: '', status: 'active', steps: ['Tap this offer.', 'Sign up or log in on the advertiser\'s page.', 'Follow the instructions there to qualify.'] },
    ],
    adSlots: [
      { id: 'slot-1', label: 'Adsterra banner · 728 × 90', size: '728 × 90', position: 'top', link: '', status: 'active' },
      { id: 'slot-2', label: 'Adsterra slot · 300 × 250', size: '300 × 250', position: 'sidebar', link: '', status: 'active' },
    ],
    clicks: [],
    conversions: [],
    // Signed-up visitors (recorded after real Firebase Auth verification —
    // Google Sign-In or Phone OTP). No passwords and no OTP codes are stored.
    // Each entry: { id (Firebase uid), method: 'google'|'phone',
    //   email, phone, displayName, createdAt }.
    users: [],
  };
}

function token() {
  return process.env.BLOB_READ_WRITE_TOKEN || '';
}

async function readState() {
  const t = token();
  if (!t) {
    if (!memoryState) memoryState = seed();
    return { state: memoryState, persisted: false };
  }
  const { blobs } = await list({ prefix: PREFIX, token: t });
  const versions = blobs
    .filter((b) => b.pathname.startsWith(PREFIX))
    .sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
  const hit = versions[0];
  if (!hit) {
    const s = seed();
    await writeState(s);
    return { state: s, persisted: true };
  }
  // Each version has a unique URL that has never been served before, so
  // the edge cache cannot return a stale copy. `Cache-Control: no-cache`
  // is sent as well for good measure.
  const res = await fetch(hit.url, {
    cache: 'no-store',
    headers: { 'Cache-Control': 'no-cache' },
  });
  if (!res.ok) throw new Error('Blob read failed: HTTP ' + res.status);
  const state = await res.json();
  if (!state || !Array.isArray(state.offers)) throw new Error('Blob data is not a valid TopOffers state document');
  if (!Array.isArray(state.users)) state.users = [];
  if (!Array.isArray(state.clicks)) state.clicks = [];
  if (!Array.isArray(state.conversions)) state.conversions = [];
  return { state, persisted: true };
}

async function writeState(state) {
  const t = token();
  if (!t) {
    memoryState = state;
    return false;
  }
  const pathname = PREFIX + Date.now() + '.json';
  await put(pathname, JSON.stringify(state), {
    access: 'public',
    addRandomSuffix: false,
    contentType: 'application/json',
    token: t,
  });
  // Prune older versions, keeping the newest two.
  try {
    const { blobs } = await list({ prefix: PREFIX, token: t });
    const old = blobs
      .filter((b) => b.pathname.startsWith(PREFIX) && b.pathname !== pathname)
      .sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))
      .slice(1)
      .map((b) => b.url);
    if (old.length) await del(old, { token: t });
  } catch (e) {
    // Pruning is best-effort; a failed prune must not fail the save.
    console.error('Blob prune failed:', e && e.message);
  }
  return true;
}

function newId(prefix) {
  return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

module.exports = { seed, readState, writeState, newId };
