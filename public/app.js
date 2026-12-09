(function(){
  var state = null;
  var activeFilter = 'all';
  var toastEl = document.getElementById('toast');
  var toastTimer = null;
  var vals = {};
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* Smooth-scroll helpers: Lenis (when loaded) owns scrolling; fall back to native. */
  function scrollToTop(){
    if (window.__beastLenis) { try { window.__beastLenis.scrollTo(0, {immediate: true}); return; } catch (e) {} }
    window.scrollTo(0, 0);
  }
  function scrollToTopSmooth(){
    if (window.__beastLenis) { try { window.__beastLenis.scrollTo(0); return; } catch (e) {} }
    window.scrollTo({top: 0, behavior: reduceMotion ? 'auto' : 'smooth'});
  }
  var VIEWS = ['home','marketplace','how','faq','dashboard','profile','privacy','terms'];

  /* ---------- Local device records: my clicks + saved offers ---------- */
  var MY_KEY = 'beastcode_myclinks_v1';
  var SAVE_KEY = 'beastcode_saved_v1';
  function loadList(key){ try { var v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function saveList(key, arr){ try { localStorage.setItem(key, JSON.stringify(arr)); } catch (e) {} }
  function myClicks(){ return loadList(MY_KEY); }
  function savedOffers(){ return loadList(SAVE_KEY); }
  function isSaved(id){ return savedOffers().indexOf(id) > -1; }
  function toggleSaved(id){
    var s = savedOffers();
    var i = s.indexOf(id);
    if (i > -1) s.splice(i, 1); else s.push(id);
    saveList(SAVE_KEY, s);
    renderDashboard(); renderProfile();
  }
  function recordMyClick(offer){
    var list = myClicks();
    list.unshift({offerId: offer.id, title: offer.title || offer.id, value: vals[offer.id] || '$25', time: new Date().toISOString()});
    saveList(MY_KEY, list.slice(0, 50));
    renderDashboard(); renderProfile();
  }

  /* ---------- Hash routing: single-page views ---------- */
  function currentViewName(){
    var h = (location.hash || '#home').replace('#','').split('?')[0];
    return VIEWS.indexOf(h) > -1 ? h : 'home';
  }
  function route(){
    if (!currentUser) { showGate(); return; }
    document.getElementById('authGate').hidden = true;
    document.getElementById('siteContent').hidden = false;
    var name = currentViewName();
    var prev = document.querySelector('.view.active');
    var prevId = prev ? prev.id : null;
    VIEWS.forEach(function(v){
      var el = document.getElementById(v);
      if (el) el.classList.toggle('active', v === name);
    });
    /* View transition (additive only): the incoming view fades/slides in
       from its natural visible state; the outgoing view fades out fast.
       No content is hidden by default — if the animation never runs, the
       view is simply already visible. Timeouts clear the classes. */
    if (!reduceMotion && prev && prevId !== name) {
      prev.classList.add('active', 'view-exit');
      setTimeout(function(){
        prev.classList.remove('view-exit');
        if (currentViewName() !== prevId) prev.classList.remove('active');
      }, 200);
      var incoming = document.getElementById(name);
      if (incoming) {
        incoming.classList.add('view-enter');
        setTimeout(function(){ incoming.classList.remove('view-enter'); }, 550);
      }
    }
    document.querySelectorAll('[data-view-link]').forEach(function(a){
      if (a.getAttribute('data-view-link') === name) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    if (name === 'dashboard') renderDashboard();
    if (name === 'profile') renderProfile();
    scrollToTop();
    /* Views switch from display:none to block; observers created while a
       view was hidden may not re-fire, so re-check reveals explicitly. */
    if (window.__beastRevealCheck) window.__beastRevealCheck();
    var nav = document.getElementById('mainNav');
    nav.classList.remove('open');
    document.getElementById('menuBtn').setAttribute('aria-expanded','false');
  }
  window.addEventListener('hashchange', route);

  /* ---------- Mobile menu ---------- */
  document.getElementById('menuBtn').addEventListener('click', function(){
    var nav = document.getElementById('mainNav');
    var open = nav.classList.toggle('open');
    this.setAttribute('aria-expanded', open ? 'true' : 'false');
    this.textContent = open ? '✕ Close' : '☰ Menu';
  });
  document.querySelectorAll('#mainNav a').forEach(function(a){
    a.addEventListener('click', function(){
      document.getElementById('mainNav').classList.remove('open');
      var b = document.getElementById('menuBtn');
      b.setAttribute('aria-expanded','false'); b.textContent = '☰ Menu';
    });
  });

  /* ---------- Sign-up gate (real Firebase Auth: Google sign-in only) ---------- */
  var USER_KEY = 'beastcode_user_v1';
  var currentUser = null;           // { uid, method, email, displayName, createdAt }
  var firebaseApp = null, firebaseAuth = null, firebaseConfigured = false;
  function storedUser(){ try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch (e) { return null; } }
  function saveUser(u){ currentUser = u; try { localStorage.setItem(USER_KEY, JSON.stringify(u)); } catch (e) {} updateAccountUI(); }
  function clearUser(){ currentUser = null; try { localStorage.removeItem(USER_KEY); } catch (e) {} updateAccountUI(); }
  function authError(msg){ var el = document.getElementById('authError'); el.textContent = msg; el.classList.add('show'); }
  function clearAuthError(){ var el = document.getElementById('authError'); el.textContent = ''; el.classList.remove('show'); }
  function cleanSiteName(n){
    if (!n) return 'Beast Code';
    var s = String(n);
    if (/mr\s*beast/i.test(s)) return 'Beast Code';
    return s;
  }
  function updateAccountUI(){
    var label = currentUser ? (currentUser.email || 'Signed in') : '';
    var chip = document.getElementById('accountChip');
    chip.textContent = label; chip.hidden = !currentUser;
    document.getElementById('signInBtn').hidden = !!currentUser;
    document.getElementById('signOutBtn').hidden = !currentUser;
    var bar = document.getElementById('accountBar');
    bar.classList.toggle('show', !!currentUser);
    document.getElementById('accountBarName').textContent = label;
    renderDashboard(); renderProfile();
  }
  function showGate(){
    document.getElementById('authGate').hidden = false;
    document.getElementById('siteContent').hidden = true;
  }
  function showSite(){ route(); }
  function loadScript(src){
    return new Promise(function(resolve, reject){
      var s = document.createElement('script'); s.src = src; s.onload = resolve; s.onerror = function(){ reject(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }
  async function recordSignedUpUser(user, method){
    try {
      await api('/api/auth', {uid: user.uid, method: method, email: user.email || '', displayName: user.displayName || ''});
    } catch (e) { /* recording is best-effort; sign-in itself already succeeded */ }
  }
  function userFromFirebase(firebaseUser, method, cached){
    var createdAt = '';
    try { createdAt = (firebaseUser.metadata && firebaseUser.metadata.creationTime) || ''; } catch (e) {}
    if (!createdAt && cached && cached.createdAt) createdAt = cached.createdAt;
    return {uid: firebaseUser.uid, method: method, email: firebaseUser.email || '', displayName: firebaseUser.displayName || '', createdAt: createdAt};
  }
  async function finishSignIn(firebaseUser, method){
    var u = userFromFirebase(firebaseUser, method, storedUser());
    await recordSignedUpUser(firebaseUser, method);
    saveUser(u);
    route();
    toast('Signed up — welcome' + (u.displayName ? ', ' + u.displayName : '') + '!');
  }
  async function initAuth(){
    updateAccountUI();
    var cfg;
    try { cfg = await api('/api/config'); } catch (e) { cfg = {firebaseConfigured: false}; }
    firebaseConfigured = !!(cfg && cfg.firebaseConfigured && cfg.firebase);
    if (!firebaseConfigured) {
      document.getElementById('authNotConfigured').classList.add('show');
      document.getElementById('googleBtn').disabled = true;
      showGate();
      return;
    }
    try {
      await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
      await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js');
      if (!window.firebase.apps.length) firebaseApp = window.firebase.initializeApp(cfg.firebase);
      firebaseAuth = window.firebase.auth();
      await firebaseAuth.setPersistence(window.firebase.auth.Auth.Persistence.LOCAL);
      firebaseAuth.onAuthStateChanged(function(user){
        if (user) {
          var cached = storedUser();
          if (cached && cached.uid === user.uid) {
            var merged = userFromFirebase(user, 'google', cached);
            currentUser = merged;
            try { localStorage.setItem(USER_KEY, JSON.stringify(merged)); } catch (e) {}
            updateAccountUI();
          } else { saveUser(userFromFirebase(user, 'google', cached)); }
          route();
        } else { clearUser(); showGate(); }
      });
    } catch (e) {
      authError('Sign-up could not start: ' + e.message);
      showGate();
    }
  }
  function requireFirebase(){
    if (!firebaseConfigured || !firebaseAuth) { authError('Sign-up isn’t connected yet — the owner still needs to add Firebase.'); return false; }
    return true;
  }
  document.getElementById('googleBtn').addEventListener('click', async function(){
    clearAuthError();
    if (!requireFirebase()) return;
    var btn = document.getElementById('googleBtn'); btn.disabled = true; btn.textContent = 'Opening Google…';
    try {
      var provider = new window.firebase.auth.GoogleAuthProvider();
      var result = await firebaseAuth.signInWithPopup(provider);
      await finishSignIn(result.user, 'google');
    } catch (e) {
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/popup-closed-by-user')) {
        try { await firebaseAuth.signInWithRedirect(new window.firebase.auth.GoogleAuthProvider()); return; }
        catch (e2) { authError('Google sign-in failed: ' + (e2.message || e2.code || e2)); }
      } else authError('Google sign-in failed: ' + (e.message || e.code || e));
    }
    btn.disabled = false; btn.innerHTML = '<img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google logo"> Continue with Gmail / Google';
  });
  async function signOut(){
    try { if (firebaseAuth) await firebaseAuth.signOut(); } catch (e) {}
    clearUser(); showGate(); toast('Signed out.');
  }
  document.getElementById('signOutBtn').addEventListener('click', signOut);
  document.getElementById('signOutBtn2').addEventListener('click', signOut);
  document.getElementById('signOutBtn3').addEventListener('click', signOut);
  document.getElementById('signInBtn').addEventListener('click', function(){
    showGate(); scrollToTopSmooth();
  });

  var BRAND = {
    'google-play': {name:'Google Play', img:'/images/google-play.jpg', tint:'#e8f5e9', grad:'linear-gradient(135deg,#01875f,#00c853)'},
    'amazon': {name:'Amazon', img:'/images/amazon.jpg', tint:'#fff7ed', grad:'linear-gradient(135deg,#ff9900,#ff5e00)'},
    'xbox': {name:'Xbox', img:'/images/xbox.jpg', tint:'#f0fdf4', grad:'linear-gradient(135deg,#52d273,#107c10)'},
    'apple': {name:'Apple', img:'/images/apple.jpg', tint:'#f8fafc', grad:'linear-gradient(135deg,#334155,#000000)'},
    'paypal': {name:'PayPal', img:'/images/paypal.jpg', tint:'#eff6ff', grad:'linear-gradient(135deg,#009cde,#003087)'}
  };
  function brandOf(o){ return BRAND[o.id] || {name:o.network || 'Gift Card', img:'/images/logo.svg', tint:'#eef2ff', grad:'linear-gradient(135deg,#6246EA,#8B5CF6)'}; }
  function toast(msg){ toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(function(){ toastEl.classList.remove('show'); }, 3400); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function fmtTime(iso){
    try { return new Date(iso).toLocaleString(); } catch (e) { return iso || ''; }
  }
  async function api(path, body){
    var res = await fetch(path, body ? {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)} : undefined);
    var data = await res.json().catch(function(){ return {}; });
    if (!res.ok) throw new Error(data.error || ('Request failed: ' + res.status));
    return data;
  }
  async function loadState(){
    var errBox = document.getElementById('loadError');
    errBox.classList.remove('show');
    var data = await api('/api/state');
    state = data;
    var note = document.getElementById('backendNote');
    note.textContent = data.persisted ? 'Backend: connected (Vercel Blob)' : 'Backend: NOT saving — Blob token missing';
    var siteName = cleanSiteName(data.settings && data.settings.siteName);
    document.getElementById('logoName').textContent = siteName;
    document.getElementById('footName').textContent = siteName;
    renderAll();
  }
  function clickCountFor(id){ return state.clicks.filter(function(c){ return c.offerId === id || c.slotId === id; }).length; }
  function activeOffers(){ return state.offers.filter(function(o){ return o.status === 'active'; }); }
  function renderSlots(){
    var top = state.adSlots.filter(function(s){ return s.status === 'active' && s.position === 'top'; })[0];
    var side = state.adSlots.filter(function(s){ return s.status === 'active' && s.position === 'sidebar'; })[0];
    document.getElementById('slotTopWrap').innerHTML = top
      ? '<div class="adslot wide" role="complementary"><b>Advertisement</b><span>' + esc(top.label) + (top.link ? ' — <a href="#" data-slot-click="' + top.id + '">Visit advertiser →</a>' : ' — no link set yet') + '</span></div>' : '';
    document.getElementById('slotSideWrap').innerHTML = side
      ? '<div class="adslot box" role="complementary"><b>Advertisement</b><span>' + esc(side.label) + (side.link ? '<br><a href="#" data-slot-click="' + side.id + '">Visit advertiser →</a>' : '<br>No link set yet') + '</span></div>' : '';
  }
  function cardHTML(o, featured){
    var clicks = clickCountFor(o.id);
    var b = brandOf(o);
    var v = vals[o.id] || '$25';
    var applePay = o.id === 'apple' ? '<span>Apple Pay ✓</span>' : '';
    var saved = isSaved(o.id);
    return '<article class="card' + (featured ? ' featured' : '') + '">' + (featured ? '<span class="featured-badge">★ Featured</span>' : '')
      + '<div class="card-top"><span class="brand-logo' + (o.id === 'amazon' ? ' amazon' : '') + '"><img src="' + b.img + '" alt="' + esc(b.name) + ' logo" loading="lazy"></span><span><span class="brand-name">' + esc(b.name) + '</span><br><span class="net">' + esc(o.network) + '</span></span><span class="sponsored">Sponsored</span></div>'
      + '<div class="gift-visual' + (o.id === 'amazon' ? ' amazon' : '') + '" style="background:' + b.grad + '"><img src="' + b.img + '" alt="' + esc(b.name) + ' logo" loading="lazy"><span><b>' + esc(b.name) + ' Gift Card</b><span>Tap to claim on the advertiser\'s page</span></span><span class="amt">' + esc(v) + '</span></div>'
      + '<div class="card-body"><h3>' + esc(o.title) + '</h3><p class="desc">' + esc(o.desc) + '</p>'
      + '<div class="vals"><span>Choose a value:</span>' + ['$10','$25','$50'].map(function(x){ return '<button class="val-btn" type="button" data-val="' + o.id + ':' + x + '" aria-pressed="' + (v === x) + '">' + x + '</button>'; }).join('') + '</div>'
      + '<div class="meta"><span>Action <b>' + esc(o.action) + '</b></span><span>Time <b>~' + o.minutes + ' min</b></span><span>Device <b>' + esc(o.device) + '</b></span>' + (o.payout ? '<span>Payout <b>' + esc(o.payout) + '</b></span>' : '') + '<span>Clicks <b>' + clicks + '</b></span>' + applePay + '</div>'
      + '<div class="card-actions"><button class="btn ' + (o.link ? 'btn-primary' : 'btn-amber') + ' offer-cta" type="button" data-offer-click="' + o.id + '">Claim ' + esc(v) + ' gift card →</button><button class="btn btn-white" type="button" data-details="' + o.id + '">Details</button><button class="btn btn-ghost save-btn" type="button" data-save="' + o.id + '" aria-pressed="' + saved + '">' + (saved ? '★ Saved' : '☆ Save') + '</button></div>'
      + (o.link ? '' : '<p class="link-note">⚠ Link not set yet — check back soon.</p>') + '</div></article>';
  }
  function renderFeatured(){
    var wrap = document.getElementById('featuredOffer');
    if (!wrap || !state) return;
    var first = activeOffers()[0];
    if (!first) { wrap.innerHTML = '<p style="color:var(--muted)">No active gift cards right now — check back soon.</p>'; return; }
    wrap.innerHTML = '<div class="grid" style="grid-template-columns:minmax(0,1fr)">' + cardHTML(first, true) + '</div>';
    observeCards();
  }
  function renderOffers(){
    if (!state) return;
    var q = document.getElementById('search').value.trim().toLowerCase();
    var net = document.getElementById('networkFilter').value;
    var cat = document.getElementById('categoryFilter').value;
    var sort = document.getElementById('sort').value;
    var list = activeOffers().filter(function(o){
      var hay = (o.title + ' ' + o.desc + ' ' + o.category + ' ' + o.network + ' ' + brandOf(o).name).toLowerCase();
      var catOk = cat === 'all' || (o.category || '').toLowerCase().indexOf('gift') > -1 || !(o.category || '').trim();
      return (activeFilter === 'all' || o.id === activeFilter) && (!q || hay.indexOf(q) > -1) && (net === 'all' || o.network === net) && catOk;
    });
    if (sort === 'quick') list.sort(function(a,b){ return a.minutes - b.minutes; });
    if (sort === 'az') list.sort(function(a,b){ return a.title.localeCompare(b.title); });
    if (sort === 'clicks') list.sort(function(a,b){ return clickCountFor(b.id) - clickCountFor(a.id); });
    var featuredId = activeOffers()[0] ? activeOffers()[0].id : null;
    var grid = document.getElementById('grid');
    grid.innerHTML = list.map(function(o){ return cardHTML(o, o.id === featuredId); }).join('');
    document.getElementById('count').textContent = list.length + (list.length === 1 ? ' gift card' : ' gift cards') + (activeFilter === 'all' ? '' : ' · ' + esc((BRAND[activeFilter] || {}).name || activeFilter));
    document.getElementById('empty').style.display = list.length ? 'none' : 'block';
    grid.style.display = list.length ? '' : 'none';
    renderSlots();
    renderFeatured();
    observeCards();
  }
  function setFilter(cat){
    activeFilter = cat;
    document.querySelectorAll('.chip').forEach(function(c){ c.setAttribute('aria-pressed', c.getAttribute('data-filter') === cat ? 'true' : 'false'); });
    renderOffers();
  }
  document.querySelectorAll('.chip').forEach(function(c){ c.addEventListener('click', function(){ setFilter(c.getAttribute('data-filter')); }); });
  document.getElementById('search').addEventListener('input', renderOffers);
  document.getElementById('sort').addEventListener('change', renderOffers);
  document.getElementById('networkFilter').addEventListener('change', renderOffers);
  document.getElementById('categoryFilter').addEventListener('change', renderOffers);
  document.getElementById('reset').addEventListener('click', function(){ document.getElementById('search').value=''; setFilter('all'); });
  document.getElementById('retryLoad').addEventListener('click', function(){
    document.getElementById('count').textContent = 'Loading gift cards…';
    document.getElementById('grid').innerHTML = '<div class="skeleton" aria-hidden="true"></div><div class="skeleton" aria-hidden="true"></div><div class="skeleton" aria-hidden="true"></div>';
    loadState().catch(function(e){
      document.getElementById('loadErrorMsg').textContent = 'Could not load offers: ' + e.message;
      document.getElementById('loadError').classList.add('show');
      document.getElementById('count').textContent = 'Could not load offers: ' + e.message;
    });
  });
  async function handleOfferClick(id, btn){
    if (!currentUser) { showGate(); scrollToTopSmooth(); toast('Sign up first to claim a gift card.'); return; }
    var offer = state ? state.offers.find(function(x){ return x.id === id; }) : null;
    /* Claim-button loading state: "Claiming…" while the click is recorded,
       "Opening…" briefly on success, restored on any no-link/error. */
    var origLabel = null;
    if (btn) { origLabel = btn.textContent; btn.disabled = true; btn.textContent = 'Claiming…'; }
    function restoreBtn(){ if (btn) { btn.disabled = false; btn.textContent = origLabel; } }
    try {
      var r = await api('/api/click', {offerId: id});
      if (r.ok && r.url) {
        if (offer) recordMyClick(offer);
        if (state) state.clicks.push({offerId: id});
        if (btn) btn.textContent = 'Opening…';
        setTimeout(function(){ window.open(r.url, '_blank', 'noopener'); renderOffers(); }, 300);
      }
      else if (r.error === 'no-link') { restoreBtn(); toast('This gift card has no link yet — the owner still needs to add one. Check back soon.'); }
      else if (r.error === 'paused') { restoreBtn(); toast('This offer is paused.'); }
      else { restoreBtn(); toast('Could not open this offer right now.'); }
    } catch (e) { restoreBtn(); toast('Click could not be recorded: ' + e.message); }
  }
  async function handleSlotClick(id){
    try {
      var r = await api('/api/click', {slotId: id});
      if (r.ok && r.url) window.open(r.url, '_blank', 'noopener');
      else toast('This ad slot has no link yet.');
    } catch (e) { toast('Click could not be recorded: ' + e.message); }
  }
  document.addEventListener('click', function(e){
    var vb = e.target.closest ? e.target.closest('[data-val]') : null;
    if (vb) { var parts = vb.getAttribute('data-val').split(':'); vals[parts[0]] = parts[1]; renderOffers(); refreshModalVals(); return; }
    var sv = e.target.closest ? e.target.closest('[data-save]') : null;
    if (sv) { toggleSaved(sv.getAttribute('data-save')); renderOffers(); toast(isSaved(sv.getAttribute('data-save')) ? 'Offer saved.' : 'Offer removed from saved.'); return; }
    var us = e.target.closest ? e.target.closest('[data-unsave]') : null;
    if (us) { toggleSaved(us.getAttribute('data-unsave')); renderOffers(); return; }
    var oc = e.target.closest ? e.target.closest('[data-offer-click]') : null;
    if (oc) { handleOfferClick(oc.getAttribute('data-offer-click'), oc); return; }
    var sc = e.target.closest ? e.target.closest('[data-slot-click]') : null;
    if (sc) { e.preventDefault(); handleSlotClick(sc.getAttribute('data-slot-click')); return; }
    var d = e.target.closest ? e.target.closest('[data-details]') : null;
    if (d) openDetails(d.getAttribute('data-details'));
  });
  var detailsOverlay = document.getElementById('detailsOverlay');
  var currentDetailId = null;
  function refreshModalVals(){
    if (!currentDetailId || !detailsOverlay.classList.contains('open') || !state) return;
    var o = state.offers.find(function(x){ return x.id === currentDetailId; });
    if (!o) return;
    var v = vals[o.id] || '$25';
    document.getElementById('dVals').innerHTML = '<span>Choose a value:</span>' + ['$10','$25','$50'].map(function(x){ return '<button class="val-btn" type="button" data-val="' + o.id + ':' + x + '" aria-pressed="' + (v === x) + '">' + x + '</button>'; }).join('');
    document.getElementById('dCta').textContent = 'Claim ' + v + ' gift card →';
    var amt = document.querySelector('#dBanner .amt');
    if (amt) amt.textContent = v;
  }
  function openDetails(id){
    if (!state) return;
    var o = state.offers.find(function(x){ return x.id === id; });
    if (!o) return;
    currentDetailId = id;
    var b = brandOf(o);
    var v = vals[o.id] || '$25';
    document.getElementById('dLogo').innerHTML = '<img src="' + b.img + '" alt="' + esc(b.name) + ' logo" loading="lazy">';
    document.getElementById('dTitle').textContent = o.title;
    document.getElementById('dMeta').textContent = b.name + ' · ' + o.network + ' · Sponsored offer';
    document.getElementById('dBanner').style.background = b.grad;
    document.getElementById('dBanner').innerHTML = '<img src="' + b.img + '" alt="' + esc(b.name) + ' logo" loading="lazy"><span><b>' + esc(b.name) + ' Gift Card</b><span>' + (o.link ? 'Tap Claim to go to the advertiser\'s page.' : 'Link not set yet — check back soon.') + '</span></span><span class="amt">' + esc(v) + '</span>';
    document.getElementById('dDesc').textContent = o.desc;
    document.getElementById('dDevice').textContent = o.device || '—';
    document.getElementById('dTime').textContent = o.minutes ? ('~' + o.minutes + ' min') : '—';
    document.getElementById('dSteps').innerHTML = (o.steps || []).map(function(s){ return '<li><span aria-hidden="true">✓</span><span>' + esc(s) + '</span></li>'; }).join('') || '<li><span>Follow the instructions on the advertiser\'s page.</span></li>';
    document.getElementById('dMoreBody').textContent = 'Network: ' + (o.network || '—') + '. Action: ' + (o.action || '—') + '. Clicks so far: ' + clickCountFor(o.id) + '.' + (o.payout ? ' Payout shown on the card: ' + o.payout + '.' : '') + ' Eligibility, deadlines and reward details are set by the advertiser — see their page for the full terms.';
    document.getElementById('dCta').disabled = false; /* reset any Claim loading state */
    refreshModalVals();
    detailsOverlay.classList.add('open');
    var closeBtn = detailsOverlay.querySelector('.x');
    if (closeBtn) closeBtn.focus();
  }
  /* Purple wipe on close: quick fade-out, then remove .open (timeout is the
     fallback so the overlay can never get stuck open). */
  function closeDetails(){
    if (!detailsOverlay.classList.contains('open')) return;
    if (reduceMotion) { detailsOverlay.classList.remove('open'); return; }
    detailsOverlay.classList.add('closing');
    setTimeout(function(){ detailsOverlay.classList.remove('open', 'closing'); }, 200);
  }
  document.getElementById('dCta').addEventListener('click', function(){
    closeDetails();
    if (currentDetailId) handleOfferClick(currentDetailId, this);
  });
  document.querySelectorAll('[data-close]').forEach(function(b){ b.addEventListener('click', closeDetails); });
  detailsOverlay.addEventListener('click', function(e){ if (e.target === detailsOverlay) closeDetails(); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape') closeDetails(); });

  /* ---------- Dashboard + Profile (real records only) ---------- */
  function renderDashboard(){
    if (!currentUser) return;
    var email = currentUser.email || '—';
    var name = currentUser.displayName || email;
    var el = document.getElementById('dashUserEmail'); if (el) el.textContent = email;
    if (state) {
      var u = document.getElementById('dashUsers'); if (u) u.textContent = (typeof state.usersCount === 'number') ? String(state.usersCount) : '—';
      var c = document.getElementById('dashClicks'); if (c) c.textContent = String((state.clicks || []).length);
      var conv = document.getElementById('dashConversions');
      if (conv) {
        var n = 0;
        if (Array.isArray(state.conversions)) n = state.conversions.length;
        else if (typeof state.conversions === 'number') n = state.conversions;
        conv.textContent = n > 0 ? (n + (n === 1 ? ' verified claim recorded by the owner.' : ' verified claims recorded by the owner.')) : 'No verified claims recorded yet.';
      }
    }
    var mine = myClicks();
    var mc = document.getElementById('dashMyClicks'); if (mc) mc.textContent = String(mine.length);
    var sv = savedOffers();
    var ds = document.getElementById('dashSaved'); if (ds) ds.textContent = String(sv.length);
    var list = document.getElementById('myClicksList');
    if (list) {
      list.innerHTML = mine.map(function(m){
        return '<li><div class="grow"><b>' + esc(m.title) + '</b><small>' + esc(m.value || '') + ' · ' + esc(fmtTime(m.time)) + '</small></div><a class="btn btn-white btn-sm" href="#marketplace">View offer</a></li>';
      }).join('');
    }
    var me = document.getElementById('myClicksEmpty');
    if (me) me.style.display = mine.length ? 'none' : 'block';
    var slist = document.getElementById('savedList');
    if (slist) {
      slist.innerHTML = sv.map(function(id){
        var o = state ? state.offers.find(function(x){ return x.id === id; }) : null;
        var title = o ? o.title : id;
        return '<li><div class="grow"><b>' + esc(title) + '</b><small>Saved on this device</small></div><button class="btn btn-white btn-sm" type="button" data-details="' + esc(id) + '">Details</button><button class="btn btn-ghost btn-sm" type="button" data-unsave="' + esc(id) + '">Remove</button></li>';
      }).join('');
    }
    var se = document.getElementById('savedEmpty');
    if (se) se.style.display = sv.length ? 'none' : 'block';
  }
  function renderProfile(){
    if (!currentUser) return;
    var email = currentUser.email || '—';
    var name = currentUser.displayName || email;
    var set = function(id, v){ var el = document.getElementById(id); if (el) el.textContent = v; };
    set('profName', name); set('profEmail', email); set('profEmail2', email); set('profName2', currentUser.displayName || '—');
    set('profCreated', currentUser.createdAt ? fmtTime(currentUser.createdAt) : '—');
    set('profSavedCount', String(savedOffers().length));
    set('profClicksCount', String(myClicks().length));
    var av = document.getElementById('profAvatar');
    if (av) av.textContent = (name || 'B').trim().charAt(0).toUpperCase();
  }

  /* ---------- Scroll reveal (fail-safe: content is visible by default) ----------
     Root cause of the mobile bug: benefit / step / preview cards were hidden
     TWICE — once by this IntersectionObserver (.reveal, opacity:0) and once
     by a GSAP from-animation (inline opacity:0, driven by its scroll trigger). GSAP
     loads lazily (~600ms after first paint); if the visitor had already
     scrolled past a card — or the in-app WebView's viewport/scroll position
     changed after GSAP initialised — its scroll trigger never fired, the
     inline opacity:0 overrode .reveal.in, and the card stayed invisible
     forever, leaving a huge empty area under "Why Beast Code". GSAP hiding
     is therefore removed entirely (see loadGsap below). This reveal now
     has three independent safety nets so it can never strand content:
       1. IntersectionObserver adds .in when a card enters the viewport.
       2. A bounding-rect check on scroll / view change does the same
          without any observer (covers WebViews where the observer never
          re-fires after a display:none view becomes visible).
       3. A 1.5s timer force-reveals everything, no matter what. */
  var revealObserver = null;
  function forceReveal(){
    document.querySelectorAll('.reveal:not(.in)').forEach(function(el){
      el.classList.add('in');
      el.style.opacity = ''; el.style.transform = ''; /* clear any stale inline hiding */
      clearRevealDelay(el);
    });
  }
  function revealCheck(){
    document.querySelectorAll('.reveal:not(.in)').forEach(function(el){
      var r = el.getBoundingClientRect();
      if (r.top < (window.innerHeight || 800) * 0.92 && r.bottom > 0) {
        el.classList.add('in'); el.style.opacity = ''; el.style.transform = '';
        clearRevealDelay(el);
      }
    });
  }
  window.__beastRevealCheck = function(){ revealCheck(); setTimeout(forceReveal, 350); };
  /* Card stagger uses transitionDelay; clear it once the reveal finishes so
     later hover/press transitions are not delayed. */
  function clearRevealDelay(el){
    setTimeout(function(){ el.style.transitionDelay = ''; }, 750);
  }
  if (!reduceMotion && 'IntersectionObserver' in window) {
    revealObserver = new IntersectionObserver(function(entries){
      entries.forEach(function(en){ if (en.isIntersecting) { en.target.classList.add('in'); clearRevealDelay(en.target); revealObserver.unobserve(en.target); } });
    }, {threshold: 0.12});
    document.querySelectorAll('.benefit, .preview-card, .step').forEach(function(el){ el.classList.add('reveal'); revealObserver.observe(el); });
  } else {
    document.querySelectorAll('.reveal').forEach(function(el){ el.classList.add('in'); });
  }
  window.addEventListener('scroll', revealCheck, {passive: true});
  /* ---------- Scroll-linked glow + marquee speed (transform/opacity only) ----------
     One rAF-throttled passive scroll listener: --scrollGlow (0-1 scroll
     progress) drifts the body's radial glows; the marquee speeds up while
     scrolling and eases back to 26s after 400ms idle. Reduced motion skips it. */
  var scrollFxTicking = false, marqueeIdleTimer = null;
  function onScrollFx(){
    if (reduceMotion) return;
    if (scrollFxTicking) return;
    scrollFxTicking = true;
    requestAnimationFrame(function(){
      scrollFxTicking = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(Math.max(window.scrollY / max, 0), 1) : 0;
      document.documentElement.style.setProperty('--scrollGlow', p.toFixed(3));
      document.documentElement.style.setProperty('--marqueeDur', '12s');
      clearTimeout(marqueeIdleTimer);
      marqueeIdleTimer = setTimeout(function(){ document.documentElement.style.setProperty('--marqueeDur', '26s'); }, 400);
    });
  }
  window.addEventListener('scroll', onScrollFx, {passive: true});

  /* Premium scroll progress + tactile ripple feedback. Delegated listeners
     also cover dynamically rendered offer buttons. */
  var progressFill = document.querySelector('#bcScrollProgress span');
  var progressTicking = false;
  function updateProgress(){
    if (progressTicking) return;
    progressTicking = true;
    requestAnimationFrame(function(){
      progressTicking = false;
      var root = document.documentElement;
      var maxScroll = Math.max(1, root.scrollHeight - window.innerHeight);
      var progress = Math.min(1, Math.max(0, (window.scrollY || window.pageYOffset || 0) / maxScroll));
      if (progressFill) progressFill.style.transform = 'scaleX(' + progress.toFixed(4) + ')';
    });
  }
  window.addEventListener('scroll', updateProgress, {passive:true});
  window.addEventListener('resize', updateProgress);
  updateProgress();
  document.addEventListener('pointerdown', function(e){
    var target = e.target && e.target.closest ? e.target.closest('.btn, .chip, .save-btn, button') : null;
    if (!target || reduceMotion || target.disabled) return;
    var rect = target.getBoundingClientRect();
    var size = Math.max(rect.width, rect.height) * 1.65;
    var ripple = document.createElement('span');
    ripple.className = 'bc-ripple';
    ripple.style.width = size + 'px'; ripple.style.height = size + 'px';
    ripple.style.left = (e.clientX - rect.left - size/2) + 'px';
    ripple.style.top = (e.clientY - rect.top - size/2) + 'px';
    target.appendChild(ripple);
    setTimeout(function(){ if (ripple.parentNode) ripple.parentNode.removeChild(ripple); }, 700);
  }, {passive:true});
  window.addEventListener('resize', revealCheck);
  setTimeout(forceReveal, 1500); /* safety net: never leave content hidden */
  function observeCards(){
    if (!revealObserver) { revealCheck(); return; }
    document.querySelectorAll('#grid .card, #featuredOffer .card').forEach(function(el, i){
      if (el.classList.contains('in')) return;
      el.classList.add('reveal'); el.style.transitionDelay = (i * 70) + 'ms'; revealObserver.observe(el);
    });
    revealCheck();
  }
  function renderAll(){ if (!state) return; renderOffers(); renderDashboard(); renderProfile(); }

  /* ---------- 3D tilt on gift cards (event delegation, dynamic cards included) ----------
     Skipped entirely when reduced-motion is on, or on coarse pointers with no
     hover (touch devices keep the tap press instead). Tilt max ~6deg toward the
     pointer; the brand logo lifts via translateZ (.tilting). Reset on leave. */
  var tiltOK = !reduceMotion && !(window.matchMedia('(pointer:coarse)').matches && !window.matchMedia('(hover:hover)').matches);
  var tiltedCard = null;
  function resetTilt(){
    if (!tiltedCard) return;
    tiltedCard.style.transform = '';
    tiltedCard.classList.remove('tilting');
    tiltedCard = null;
  }
  if (tiltOK) {
    document.addEventListener('pointermove', function(e){
      var card = (e.target && e.target.closest) ? e.target.closest('.card') : null;
      if (!card) { resetTilt(); return; }
      var r = card.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5;
      var py = (e.clientY - r.top) / r.height - 0.5;
      if (card !== tiltedCard) { resetTilt(); tiltedCard = card; card.classList.add('tilting'); }
      card.style.transform = 'perspective(800px) rotateX(' + (-py * 6).toFixed(2) + 'deg) rotateY(' + (px * 6).toFixed(2) + 'deg) translateY(-2px)';
    }, {passive: true});
    document.addEventListener('pointerout', function(e){
      if (tiltedCard && e.target && e.target.closest && e.target.closest('.card') === tiltedCard) {
        var rel = e.relatedTarget;
        if (!rel || !rel.closest || rel.closest('.card') !== tiltedCard) resetTilt();
      }
    });
    document.addEventListener('pointercancel', resetTilt);
    /* Let the CSS :active press scale show instead of the tilt while tapping. */
    document.addEventListener('pointerdown', function(e){
      if (tiltedCard && e.target && e.target.closest && e.target.closest('.card') === tiltedCard) resetTilt();
    });
  }

  /* ---------- GSAP scroll reveals: REMOVED ----------
     Previously this loaded GSAP and ran a from-animation on every
     .gs-reveal element (opacity:0, y:26, once:true). That hid content in
     in-app WebViews (e.g. WhatsApp): GSAP initialises lazily, and
     if the visitor had already scrolled past a section its scroll trigger
     never fired, leaving the element at inline opacity:0 forever — the
     "Why Beast Code" cards were invisible with a huge empty gap below the
     heading. The .gs-reveal class is left in the HTML as a harmless hook,
     but nothing now hides those elements; the IntersectionObserver reveal
     above (with its timer + scroll safety nets) is the only reveal, and
     content is visible by default. Do NOT re-add GSAP hiding here. */
  function loadGsap(){ /* intentionally empty: see note above */ }

  /* ---------- Three.js floating gift box: lazy, hero-visible only, WebGL-gated ---------- */
  var threeStarted = false;
  function webglAvailable(){
    try { var c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); }
    catch (e) { return false; }
  }
  function initThree(){
    if (threeStarted || reduceMotion || !webglAvailable() || !window.THREE) return;
    threeStarted = true;
    var stage = document.getElementById('heroStage');
    try {
      var THREE = window.THREE;
      var scene = new THREE.Scene();
      var camera = new THREE.PerspectiveCamera(42, stage.clientWidth / stage.clientHeight, 0.1, 100);
      camera.position.set(0, 0.4, 6);
      var renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(stage.clientWidth, stage.clientHeight);
      stage.appendChild(renderer.domElement);
      stage.classList.add('has-3d');
      scene.add(new THREE.AmbientLight(0x8B5CF6, 1.1));
      var p1 = new THREE.PointLight(0xA78BFA, 60, 30); p1.position.set(3, 4, 4); scene.add(p1);
      var p2 = new THREE.PointLight(0x6246EA, 40, 30); p2.position.set(-4, -2, 3); scene.add(p2);
      var dir = new THREE.DirectionalLight(0xffffff, 1.2); dir.position.set(2, 4, 5); scene.add(dir);
      var group = new THREE.Group();
      var boxMat = new THREE.MeshStandardMaterial({color: 0x6246EA, roughness: 0.35, metalness: 0.25});
      var lidMat = new THREE.MeshStandardMaterial({color: 0x8B5CF6, roughness: 0.3, metalness: 0.3});
      var ribbonMat = new THREE.MeshStandardMaterial({color: 0xF8FAFC, roughness: 0.25, metalness: 0.4, emissive: 0xA78BFA, emissiveIntensity: 0.25});
      var goldMat = new THREE.MeshStandardMaterial({color: 0xFBBF24, roughness: 0.3, metalness: 0.6});
      var box = new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, 2), boxMat); group.add(box);
      var lid = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 2.2), lidMat); lid.position.y = 0.92; group.add(lid);
      var r1 = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.55, 2.05), ribbonMat); group.add(r1);
      var r2 = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.55, 0.35), ribbonMat); group.add(r2);
      var r3 = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.4, 2.25), ribbonMat); r3.position.y = 0.92; group.add(r3);
      var r4 = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.4, 0.37), ribbonMat); r4.position.y = 0.92; group.add(r4);
      var bow = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.11, 12, 24), goldMat);
      bow.position.y = 1.25; bow.rotation.x = Math.PI / 2.4; group.add(bow);
      scene.add(group);
      var count = 140, pos = new Float32Array(count * 3);
      for (var i = 0; i < count; i++) {
        pos[i*3] = (Math.random() - 0.5) * 8;
        pos[i*3+1] = (Math.random() - 0.5) * 5;
        pos[i*3+2] = (Math.random() - 0.5) * 4 - 1;
      }
      var pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      var points = new THREE.Points(pGeo, new THREE.PointsMaterial({color: 0xA78BFA, size: 0.06, transparent: true, opacity: 0.85}));
      scene.add(points);
      var visible = true, clock = new THREE.Clock();
      var visObs = new IntersectionObserver(function(en){ visible = en[0].isIntersecting; }, {threshold: 0.05});
      visObs.observe(stage);
      window.addEventListener('resize', function(){
        camera.aspect = stage.clientWidth / stage.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(stage.clientWidth, stage.clientHeight);
      });
      (function animate(){
        requestAnimationFrame(animate);
        /* Shared rAF: when Lenis is loaded, this loop drives it (the
           standalone Lenis loop stops itself once the driver flips). */
        if (window.__beastLenis) {
          window.__beastLenisDriver = 'three';
          try { window.__beastLenis.raf(performance.now()); } catch (e) {}
        }
        if (!visible) return;
        var t = clock.getElapsedTime();
        /* Scroll-linked rotation/tilt: as the hero scrolls away the box
           turns a little further, leans and sinks slightly, then settles
           (progress clamped 0-1). The base float is kept. Reduced motion
           never reaches here (initThree returns early). */
        var scrollP = Math.min(Math.max((window.scrollY || 0) / (window.innerHeight || 800), 0), 1);
        group.rotation.y = t * 0.45 + scrollP * 0.9;
        group.rotation.x = Math.sin(t * 0.5) * 0.08 + scrollP * 0.18;
        group.position.y = Math.sin(t * 1.1) * 0.18 - scrollP * 0.35;
        points.rotation.y = t * 0.05;
        renderer.render(scene, camera);
      })();
    } catch (e) { /* 3D failed: static brand tiles stay as the fallback */ }
  }
  function setupThreeLazy(){
    if (reduceMotion || !webglAvailable()) return;
    var stage = document.getElementById('heroStage');
    if (!('IntersectionObserver' in window)) { loadScript('https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js').then(initThree).catch(function(){}); return; }
    var obs = new IntersectionObserver(function(entries){
      if (entries[0].isIntersecting) {
        obs.disconnect();
        loadScript('https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js').then(initThree).catch(function(){});
      }
    }, {threshold: 0.1});
    obs.observe(stage);
  }

  /* ---------- Lenis smooth scrolling (CDN, guarded: failure = normal scroll) ----------
     Loads only when reduced motion is off. Any load/init failure leaves
     native scrolling untouched. If the Three.js hero loop is running it
     drives Lenis from its own rAF (see initThree); otherwise Lenis runs a
     standalone loop that stops itself once Three takes over. */
  function initLenis(){
    if (reduceMotion || typeof Lenis === 'undefined') return;
    try {
      var lenis = new Lenis({duration: 1.15, smoothWheel: true});
      window.__beastLenis = lenis;
      window.__beastLenisDriver = 'standalone';
      (function raf(time){
        if (window.__beastLenisDriver !== 'standalone') return; /* Three.js took over */
        lenis.raf(time);
        requestAnimationFrame(raf);
      })(0);
    } catch (e) { window.__beastLenis = null; }
  }
  function loadLenis(){
    if (reduceMotion) return;
    loadScript('https://unpkg.com/lenis@1/dist/lenis.min.js').catch(function(){
      return loadScript('https://cdn.jsdelivr.net/npm/lenis@1/dist/lenis.min.js');
    }).then(initLenis).catch(function(){ /* Lenis unavailable: native scroll stays */ });
  }

  // Sign-up gate first: offers stay hidden until Firebase Auth signs the
  // visitor in (or the gate explains that Firebase isn't connected yet).
  initAuth();
  loadState().catch(function(e){
    document.getElementById('loadErrorMsg').textContent = 'Could not load offers: ' + e.message;
    document.getElementById('loadError').classList.add('show');
    document.getElementById('count').textContent = 'Could not load offers: ' + e.message;
    document.getElementById('grid').innerHTML = '';
    toast('Backend error: ' + e.message);
  });
  loadGsap();
  loadLenis();
  setupThreeLazy();
})();
