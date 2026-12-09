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
      siteName: 'TopOffers',
      headline: "Today's top offers, all in one place.",
      subheadline:
        "Browse surveys, app installs, games, finance quotes, shopping deals and sweepstakes entries. Pick an offer, follow the steps on the advertiser's page, and complete the action to qualify.",
    },
    offers: [
      { id: 'survey-1', title: 'Share your opinion, earn rewards', category: 'surveys', network: 'CPAGrip', desc: 'Answer a short questionnaire about products and services you use. Complete it in full to qualify for the reward shown on the offer page.', action: 'Complete survey', minutes: 10, device: 'Any', payout: '', link: '', status: 'active', steps: ['Open the offer and answer the screening questions honestly.', "Complete the full questionnaire — partial surveys usually don't qualify.", 'Keep the confirmation screen until the reward shows as pending.'] },
      { id: 'app-1', title: 'Install a free app', category: 'apps', network: 'AdBlueMedia', desc: 'Download the featured app from your app store and open it once. New installs only — check the offer page for device requirements.', action: 'Install & open', minutes: 2, device: 'Mobile', payout: '', link: '', status: 'active', steps: ['Open the offer on the phone you will install on.', 'Install the app from the official store link provided.', 'Open the app once and finish any first-run setup.'] },
      { id: 'game-1', title: 'Play a game, reach the target level', category: 'gaming', network: 'CPAGrip', desc: 'Install the featured game and reach the level stated on the offer page within the time limit to qualify.', action: 'Reach level', minutes: 30, device: 'Mobile', payout: '', link: '', status: 'active', steps: ['Install the game through the offer link (new players only).', 'Reach the target level within the stated time limit.', "Don't delete and reinstall — it can break tracking."] },
      { id: 'sweep-1', title: 'Enter a prize draw', category: 'sweepstakes', network: 'AdBlueMedia', desc: "Submit your entry on the advertiser's page for a chance to win the prize described there. No purchase is needed unless the official rules say otherwise.", action: 'Submit entry', minutes: 3, device: 'Any', payout: '', link: '', status: 'active', steps: ['Open the entry page and read the official rules.', 'Submit your entry with accurate contact details.', 'Watch your inbox — winners are usually notified by email.'] },
      { id: 'finance-1', title: 'Get a free finance quote', category: 'finance', network: 'AdBlueMedia', desc: 'Answer a few questions to compare quotes from providers. Submitting a quote request is free; any product you choose is between you and the provider.', action: 'Request quote', minutes: 5, device: 'Any', payout: '', link: '', status: 'active', steps: ['Answer the quote questions accurately.', 'Compare the quotes returned; submitting is free.', 'Any product you take is agreed directly with the provider.'] },
      { id: 'shop-1', title: 'Shopping deals & cashback', category: 'shopping', network: 'CPAGrip', desc: "Browse current deals from featured stores. Discounts and cashback rates are shown on the retailer's page and can change at any time.", action: 'Shop deal', minutes: 4, device: 'Any', payout: '', link: '', status: 'active', steps: ['Open the deal and check the final price at the retailer.', 'Apply any code exactly as shown before checkout.', "Cashback, if offered, follows the retailer's own timeline."] },
      { id: 'survey-2', title: 'Join a survey panel', category: 'surveys', network: 'CPAGrip', desc: 'Create a free account with a survey panel and confirm your email to start receiving paid survey invitations.', action: 'Sign up', minutes: 5, device: 'Any', payout: '', link: '', status: 'active', steps: ['Register with a valid email address.', 'Confirm your email to activate the account.', 'Complete your profile so surveys match you correctly.'] },
      { id: 'app-2', title: 'Try a featured app or service', category: 'apps', network: 'AdBlueMedia', desc: 'Register for the featured service and complete the first step described on the offer page. Check trial and billing terms before you continue.', action: 'Register', minutes: 6, device: 'Any', payout: '', link: '', status: 'active', steps: ['Register through the offer link.', 'Complete the first step described on the offer page.', 'Check trial end dates and billing terms in your account.'] },
      { id: 'game-2', title: 'New-player game offers', category: 'gaming', network: 'Adsterra', desc: "See current welcome offers from featured game sites. Age and location restrictions apply — read the site's terms before registering.", action: 'Register', minutes: 5, device: 'Any', payout: '', link: '', status: 'active', steps: ['Check age and location eligibility on the site.', 'Register as a new player through the offer link.', 'Read bonus terms — wagering requirements usually apply.'] },
    ],
    adSlots: [
      { id: 'slot-1', label: 'Adsterra banner · 728 × 90', size: '728 × 90', position: 'top', link: '', status: 'active' },
      { id: 'slot-2', label: 'Adsterra slot · 300 × 250', size: '300 × 250', position: 'sidebar', link: '', status: 'active' },
    ],
    clicks: [],
    conversions: [],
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
