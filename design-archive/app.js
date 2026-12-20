// app.js: the Damn Denim storefront. Plain JS, no build step.
// All product data comes from /api (which reads the Damn Denim Square account).

const API = (window.DD_API_BASE || '') + '/api';
const PAGE_SIZE = 24;

// No illustrations. A piece shows its own photos; until it has one, a quiet tonal frame
// carries its size in large serif type, the way a lookbook labels a rail.
const TONES = { jeans: ['#DCDDE0', '#1E2B47'], jackets: ['#D9D5CC', '#2B2A27'], kids: ['#E4E0D6', '#2B2A27'], bags: ['#D6CFC4', '#3A2E24'], shoes: ['#D3D0CA', '#1E1E1E'], jewelry: ['#E2DCCD', '#4A3B1E'] };
// Site photos: put real campaign photos or a short video here before launch (https only).
// Defaults are the photos already on the live damndenim.us site; swap for new shoots any time.
const LIVE = 'https://damndenim.us/';
const SITE_MEDIA = window.DD_MEDIA || {
  heroLeft: ['products/levis-trio.jpg', 'products/indigo-tiers.jpg', 'products/folded-stack.jpg'].map(x => LIVE + x),
  heroRight: ['products/jackets.jpg', 'products/shorts.jpg', 'denim-fabric.jpg'].map(x => LIVE + x),
  texture: LIVE + 'denim-fabric.jpg',
  story: LIVE + 'products/folded-stack.jpg',
  rail: ['products/levis-trio.jpg', 'products/jackets.jpg', 'products/indigo-tiers.jpg', 'products/folded-stack.jpg', 'products/shorts.jpg', 'denim-fabric.jpg'].map(x => LIVE + x),
  cats: { jeans: LIVE + 'products/levis-trio.jpg', jackets: LIVE + 'products/jackets.jpg' }
};
// Words shown on the photo rail while a photo is missing or still loading.
const RAIL_WORDS = [['501', 'button fly', '#1E2B47', '#F2EFE8'], ['Trucker', 'type III jacket', '#E8E2D4', '#1E2B47'], ['Selvedge', 'red line id', '#B3361F', '#F6F0E6'], ['Rigid', 'never washed', '#121212', '#E9E6DF'], ['Indigo', 'rope dyed', '#3A5A8C', '#F2EFE8'], ['Ecru', 'undyed cotton', '#DCD3C0', '#2B2A27']];
const list = v => (Array.isArray(v) ? v : [v]).map(safeImg).filter(Boolean);
function hash(s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
function sizeLabel(p) {
  if (p.waist != null) return [p.inseam != null ? `${fmtNum(p.waist)} × ${fmtNum(p.inseam)}` : `W${fmtNum(p.waist)}`, 'waist × inseam'];
  if (p.size) return [p.size, 'tag size'];
  return ['1/1', 'one of one'];
}
const fmtNum = n => String(n).replace('.25', '¼').replace('.5', '½').replace('.75', '¾');
function frame(p, i = 0, cls = '') {
  const t = TONES[p.category] || TONES.jeans;
  const imgs = (p.images || []).map(safeImg).filter(Boolean);
  const style = `--tone:${t[0]};--tone-ink:${t[1]}`;
  if (imgs.length) return `<div class="frame ${cls}" style="${style}"><img src="${esc(imgs[0])}" alt="${esc(p.name)}" loading="lazy">${imgs[1] ? `<img class="alt" src="${esc(imgs[1])}" alt="" loading="lazy">` : ''}</div>`;
  const [big, small] = p.label ? [p.label, p.sub || ''] : sizeLabel(p);
  return `<div class="frame ${cls}" style="${style}" role="img" aria-label="${esc(p.name)}, photo coming soon"><div class="ph-type"><b>${esc(big)}</b><span>${esc(small)}</span></div></div>`;
}
const WAIST_RANGES = [['26 and under', 0, 26], ['27–28', 27, 28], ['29–30', 29, 30], ['31–32', 31, 32], ['33–34', 33, 34], ['35 and up', 35, 99]];
const PAGES = {
  fit: ['Size and fit guide', 'Vintage tag sizes run small, so we measure every piece flat. For jeans, compare the waist and inseam with a pair you already own, measured the same way: laid flat, waist measured straight across and doubled.'],
  shipping: ['Shipping and pickup', 'Shipping options and costs are shown on the Square checkout page before you pay. Local pickup in Los Angeles is free.'],
  returns: ['Returns', 'Our return policy will be published here before the shop opens.'],
  contact: ['Contact', 'Our contact details will be published here before the shop opens.'],
  privacy: ['Privacy policy', 'Our privacy policy will be published here before the shop opens. Card details are handled by Square and never reach us.'],
  terms: ['Terms of service', 'Our terms of service will be published here before the shop opens.']
};

const state = { catalog: null, loadedAt: 0 };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = c => '$' + (c / 100).toFixed(c % 100 ? 2 : 0);
// https photos, uploaded data URLs, or the shop's own files under media/ (no other paths).
const safeImg = u => (typeof u === 'string' && (/^https:\/\//.test(u) || /^data:image\/(jpeg|png|webp);base64,/.test(u) || /^media\/[\w-]+\.(jpe?g|png|webp)$/.test(u))) ? u : '';


function photo(p, i = 0) { return frame(p, i); }

async function getCatalog(force) {
  if (!force && state.catalog && Date.now() - state.loadedAt < 30000) return state.catalog;
  const r = await fetch(`${API}/catalog`);
  if (!r.ok) throw new Error('catalog');
  state.catalog = await r.json();
  state.loadedAt = Date.now();
  return state.catalog;
}

// ---------- bag ----------
const bag = {
  ids() { try { return JSON.parse(localStorage.getItem('dd-bag') || '[]'); } catch { return []; } },
  save(ids) { try { localStorage.setItem('dd-bag', JSON.stringify(ids)); } catch {} renderBagCount(); },
  add(id) { const ids = bag.ids(); if (!ids.includes(id)) ids.push(id); bag.save(ids); },
  remove(id) { bag.save(bag.ids().filter(x => x !== id)); },
  has(id) { return bag.ids().includes(id); }
};
function renderBagCount() { $('#bagCount').textContent = bag.ids().length; }

async function openBag(msg = '') {
  const c = await getCatalog(true);
  const ids = bag.ids();
  const items = ids.map(id => c.products.find(p => p.id === id)).filter(Boolean);
  const gone = ids.length - items.length;
  if (gone) bag.save(items.map(p => p.id));
  $('#bagLines').innerHTML = items.length ? items.map((p, i) => `
    <div class="line"><div class="th">${photo(p, i)}</div>
      <div><div class="brand">${esc(p.brand)}</div><div class="pname">${esc(p.name)}</div><div class="meta">${esc(p.size)} · <b>${money(p.priceCents)}</b></div></div>
      <button class="x" data-remove="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">Remove</button></div>`).join('')
    : '<p class="empty">Your bag is empty.</p>';
  $('#bagTotal').textContent = money(items.reduce((s, p) => s + p.priceCents, 0));
  $('#bagMsg').innerHTML = msg ? `<div class="alert">${esc(msg)}</div>` : gone ? `<div class="alert">${gone === 1 ? 'One piece in your bag just sold and was taken out.' : gone + ' pieces in your bag just sold and were taken out.'}</div>` : '';
  $('#checkoutBtn').disabled = !items.length;
  $('#drawer').classList.add('open');
  $('#drawer [data-close]').focus();
}
function closeBag() { $('#drawer').classList.remove('open'); $('#bagBtn').focus(); }

async function checkout() {
  const btn = $('#checkoutBtn');
  btn.disabled = true;
  btn.textContent = 'Opening Square checkout…';
  try {
    const r = await fetch(`${API}/checkout`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: bag.ids() }) });
    const d = await r.json();
    if (r.status === 409) { bag.save(bag.ids().filter(id => !d.sold.includes(id))); return openBag('Some pieces sold before you checked out. They were taken out of your bag.'); }
    if (!r.ok || !d.url) throw new Error(d.error || 'checkout');
    location.href = d.url;
  } catch (e) {
    $('#bagMsg').innerHTML = '<div class="alert">We could not open checkout. Please try again in a moment.</div>';
  } finally {
    btn.textContent = 'Check out';
    btn.disabled = !bag.ids().length;
  }
}

// ---------- views ----------
function card(p, i) {
  const href = `#/p/${encodeURIComponent(p.id)}`;
  return `<div class="card rv" style="transition-delay:${(i % 4) * 90}ms" data-id="${esc(p.id)}">
    <div class="ph" style="position:relative"><a href="${href}" aria-label="${esc(p.name)}">${frame(p, i)}</a>
      ${bag.has(p.id) ? '' : `<button class="quick" data-quick="${esc(p.id)}">Add to bag</button>`}</div>
    <a class="txt" href="${href}"><span class="pname">${esc(p.name)}</span>
    <span class="meta"><span>${esc(p.brand)} · ${esc(p.size)}</span><b>${money(p.priceCents)}</b></span></a></div>`;
}

function renderNav(c, current) {
  const used = new Set(c.products.map(p => p.category));
  const cats = c.categories.filter(x => used.has(x.id));
  $('#nav').innerHTML = `<a class="u" href="#/new" ${current === 'new' ? 'aria-current="page"' : ''}>New in</a>` +
    cats.map(x => `<a class="u" href="#/c/${x.id}" ${current === x.id ? 'aria-current="page"' : ''}>${esc(x.name)}</a>`).join('');
}

function waistMatch(p, r) { return p.waist != null && p.waist >= r[1] && p.waist <= r[2]; }

function ticker(words) {
  const run = words.map(w => `<span>${esc(w)}</span>`).join('');
  return `<div class="ticker" aria-hidden="true"><div class="track">${run}${run}</div></div>`;
}
function heroPanel(urls, fallback, title, href, link, n) {
  const imgs = list(urls);
  const media = `<div class="frame slides" style="--tone:#1E2B47"><div class="field" style="${fallback}"></div>${imgs.map((u, i) => `<img class="slide${i ? '' : ' on'}" src="${esc(u)}" alt="" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}>`).join('')}</div>`;
  return `<div class="panel">${media}<div class="cap"><span class="small">0${n} / Shop</span><h2>${title}</h2><a class="u" href="${href}">${link}</a></div></div>`;
}
function words(s, base = 0) { return s.split(' ').map((w, i) => `<span class="w"><span style="animation-delay:${base + i * 120}ms">${w}</span></span>`).join(' '); }

function home(c) {
  const used = c.categories.filter(x => c.products.some(p => p.category === x.id));
  const withPhoto = c.products.filter(p => safeImg(p.images?.[0]));
  const ranges = WAIST_RANGES.filter(r => c.products.some(p => waistMatch(p, r)));
  const count = id => c.products.filter(p => p.category === id).length;
  const brands = [...new Set(c.products.map(p => p.brand).filter(Boolean))];
  const left = list(SITE_MEDIA.heroLeft).concat(withPhoto.filter(p => p.category === 'jeans').map(p => p.images[0]));
  const right = list(SITE_MEDIA.heroRight).concat(withPhoto.filter(p => p.category !== 'jeans').map(p => p.images[0]));
  const tex = list(SITE_MEDIA.texture)[0];
  const story = list(SITE_MEDIA.story)[0];
  const rail = list(SITE_MEDIA.rail);
  return `
  <section class="hero" aria-label="Damn Denim">
    ${heroPanel(left.slice(0, 4), '--f1:#2E4166;--f2:#1E2B47;--f3:#0F1524', ...(SITE_MEDIA.panels?.[0] || ['Jeans', '#/c/jeans', 'Shop jeans']), 1)}
    ${heroPanel(right.slice(0, 4), '--f1:#4A4F5C;--f2:#2B2E36;--f3:#14161B', ...(SITE_MEDIA.panels?.[1] || ['Jackets', '#/c/jackets', 'Shop jackets']), 2)}
    <div class="title"><h1>${words('Good denim.')} <em>${words('Worth passing on.', 300)}</em></h1><p>New · Pre-loved · All denim — ${c.products.length} pieces, each one of one</p></div>
    <a class="scrollcue small" href="#newin" aria-label="Scroll to new pieces">Scroll</a>
  </section>
  ${ticker(['New. Pre-loved. All denim.', 'Measured flat', 'One of one', 'Checked by hand', 'California · United States', 'Checkout by Square'])}
  <section class="block wrap" id="newin">
    <div class="sec-head rv"><h2>New <em>this week</em></h2><a class="small u" href="#/new">View all ${c.products.length}</a></div>
    <div class="grid">${c.products.slice(0, 8).map(card).join('')}</div>
  </section>
  <div class="bigline" aria-hidden="true"><div class="move" data-drift="-0.35">One of one <em>·</em> Measured flat <em>·</em> Worth passing on <em>·</em> One of one <em>·</em> Measured flat <em>·</em></div></div>
  <div class="rail" aria-hidden="true"><div class="track">${RAIL_WORDS.concat(RAIL_WORDS).map(([w, s, bg, ink], i) => { const u = rail[i % (rail.length || 1)]; return `<div class="frame" style="--tone:${bg};--tone-ink:${ink}"><div class="ph-type"><b>${w}</b><span>${s}</span></div>${u ? `<img src="${esc(u)}" alt="" loading="lazy">` : ''}</div>`; }).join('')}</div></div>
  <section class="block wrap"><div class="sec-head rv"><h2>Discover</h2><span class="small">${used.length} departments</span></div>
    <div class="cats">${used.map((x, i) => {
      const own = c.products.find(q => q.category === x.id && safeImg(q.images?.[0]));
      const site = safeImg(SITE_MEDIA.cats?.[x.id]);
      const p = own || { category: x.id, name: x.name, images: site ? [site] : [], label: String(count(x.id)).padStart(2, '0'), sub: 'pieces in stock' };
      return `<a class="cat rv" style="transition-delay:${(i % 3) * 110}ms" href="#/c/${x.id}">${frame(p, i)}<div class="lbl"><span>${esc(x.name)}</span><small>${count(x.id)} pieces</small></div></a>`;
    }).join('')}</div>
  </section>
  <section class="band"${tex ? ` style="--tex:url('${esc(tex)}')"` : ''}>
    <div class="tex" data-par="0.12"></div>
    <div class="wrap">
      <span class="small">Damn Denim · California</span>
      <h2 class="rv">Buy. Sell. <em>Wear again.</em></h2>
      <div class="stats">
        <div class="rv"><b data-count="${c.products.length}">${c.products.length}</b><span>pieces in the shop</span></div>
        <div class="rv" style="transition-delay:120ms"><b data-count="${brands.length}">${brands.length}</b><span>labels on the rail</span></div>
        <div class="rv" style="transition-delay:240ms"><b>1/1</b><span>every piece, one of one</span></div>
      </div>
      <a class="btn light" href="#/new">Shop everything</a>
    </div>
  </section>
  <div class="split">
    ${story ? `<div class="frame" data-par-wrap><img src="${esc(story)}" alt="" loading="lazy" data-par="-0.06"></div>` : `<div class="frame" style="--tone:#1E2B47;--tone-ink:#F6F5F1"><div class="ph-type"><b>W · L · R</b><span>waist, inseam, rise</span></div></div>`}
    <div class="txt rv"><span class="small">The measure</span><h2>Sized by the <em>tape</em>, not the tag.</h2>
      <p>Vintage tags shrink, stretch and lie. Every pair is laid flat and measured by hand before it goes in the shop, so you can match it to the jeans you already love.</p>
      <dl><dt>Waist</dt><dd>30</dd><dt>Inseam</dt><dd>32</dd><dt>Rise</dt><dd>11½</dd><dt>Leg</dt><dd>8</dd></dl>
      <a class="btn ghost" href="#/page/fit" style="align-self:flex-start">How we measure</a></div>
  </div>
  ${ranges.length ? `<section class="block wrap"><div class="sec-head rv"><h2>Jeans by <em>waist</em></h2><span class="small">inches, measured flat</span></div>
    <div class="waists">${ranges.map((r, i) => `<a class="waist rv" style="transition-delay:${i * 80}ms" href="#/c/jeans?w=${encodeURIComponent(r[0])}"><b>${esc(r[0].replace(' and under', '−').replace(' and up', '+'))}</b><span>${c.products.filter(p => waistMatch(p, r)).length} pairs</span></a>`).join('')}</div></section>` : ''}
  ${brands.length > 2 ? `<div class="ticker brands" aria-hidden="true" style="margin-top:clamp(64px,9vw,140px);border-top:1px solid var(--rule)"><div class="track">${brands.concat(brands).map(b => `<span>${esc(b)}</span>`).join('')}</div></div>` : ''}`;
}

function listView(c, title, base, products, params) {
  const sel = k => (params.get(k) || '').split('|').filter(Boolean);
  const f = { w: sel('w'), s: sel('s'), g: sel('g'), b: sel('b') };
  const sort = params.get('sort') || 'new';
  const shown = Number(params.get('n') || PAGE_SIZE);
  const isJeans = products.some(p => p.category === 'jeans');
  const ranges = WAIST_RANGES.filter(r => products.some(p => waistMatch(p, r)));
  const sizes = [...new Set(products.filter(p => p.category !== 'jeans').map(p => p.size).filter(Boolean))].sort();
  const genders = [...new Set(products.map(p => p.gender))];
  const brands = [...new Set(products.map(p => p.brand).filter(Boolean))].sort();
  let list = products.filter(p =>
    (!f.w.length || f.w.some(l => waistMatch(p, WAIST_RANGES.find(r => r[0] === l) || []))) &&
    (!f.s.length || f.s.includes(p.size)) &&
    (!f.g.length || f.g.includes(p.gender)) &&
    (!f.b.length || f.b.includes(p.brand)));
  if (sort === 'low') list = [...list].sort((a, b) => a.priceCents - b.priceCents);
  if (sort === 'high') list = [...list].sort((a, b) => b.priceCents - a.priceCents);
  const box = (key, val, label) => `<label><input type="checkbox" data-f="${key}" value="${esc(val)}" ${f[key].includes(val) ? 'checked' : ''}> ${esc(label)}</label>`;
  const group = (t, html) => html ? `<div><h3>${t}</h3>${html}</div>` : '';
  return `<div class="wrap">
    <div class="row page-head"><h1>${esc(title)}</h1>
      <label class="count">Sort <select id="sort"><option value="new">Newest</option><option value="low" ${sort === 'low' ? 'selected' : ''}>Price, low to high</option><option value="high" ${sort === 'high' ? 'selected' : ''}>Price, high to low</option></select></label></div>
    <div class="layout" data-base="${esc(base)}">
      <aside class="filters" aria-label="Filters">
        ${group(isJeans ? 'Waist (inches)' : '', isJeans ? ranges.map(r => box('w', r[0], r[0])).join('') : '')}
        ${group('Size', sizes.map(s => box('s', s, s)).join(''))}
        ${group('Fit', genders.length > 1 ? genders.map(g => box('g', g, g[0].toUpperCase() + g.slice(1))).join('') : '')}
        ${group('Brand', brands.length > 1 ? brands.map(b => box('b', b, b)).join('') : '')}
        ${Object.values(f).some(a => a.length) ? `<a href="${esc(base)}" style="text-decoration:underline">Clear filters</a>` : ''}
      </aside>
      <div class="results">
        <p class="count" id="count">${list.length} ${list.length === 1 ? 'piece' : 'pieces'}</p>
        ${list.length ? `<div class="grid">${list.slice(0, shown).map(card).join('')}</div>` : '<p class="empty">Nothing matches these filters right now. New pieces come in every week.</p>'}
        ${list.length > shown ? `<div class="more"><button class="btn ghost" id="moreBtn" data-n="${shown + PAGE_SIZE}">Show more (${list.length - shown} left)</button></div>` : ''}
        ${list.length ? `<p class="count">${Math.min(shown, list.length)} of ${list.length} shown</p>` : ''}
      </div>
    </div></div>`;
}

async function productView(id) {
  const r = await fetch(`${API}/products/${encodeURIComponent(id)}`);
  if (r.status === 404) return `<div class="wrap empty"><h1 style="font-size:28px">This piece is not in the shop</h1><p><a href="#/new" style="text-decoration:underline">See what's new</a></p></div>`;
  const d = await r.json();
  const p = d.product;
  const imgs = (p.images || []).map(safeImg).filter(Boolean);
  const rows = [['Waist', p.waist], ['Inseam', p.inseam], ['Rise', p.rise], ['Leg opening', p.leg], ['Chest, pit to pit', p.chest], ['Length', p.length]]
    .filter(x => x[1] != null).map(([k, v]) => `<tr><td>${k}</td><td>${v} in</td></tr>`).join('');
  const c = await getCatalog();
  const similar = c.products.filter(q => q.id !== p.id && q.category === p.category && (p.waist == null || (q.waist != null && Math.abs(q.waist - p.waist) <= 1))).slice(0, 4);
  return `<div class="wrap"><div class="pdp">
    <div class="gallery">
      <div class="main" id="mainImg">${frame({ ...p, images: imgs.slice(0, 1) })}</div>
      ${imgs.slice(1).map(u => `<div class="more-img">${frame({ ...p, images: [u] })}</div>`).join('')}
    </div>
    <div class="info">
      <div class="brand">${esc(p.brand)} · ${p.era === 'original' ? 'Damn Denim original' : 'Vintage'}</div>
      <h1>${esc(p.name)}</h1>
      <div class="price">${money(p.priceCents)}</div>
      <div class="meta"><span>Tag size: <b>${esc(p.size || '—')}</b></span><span>Condition: <b>${esc(p.condition)}</b></span></div>
      ${d.sold ? '<div class="alert">This piece has sold.</div>'
        : `<button class="btn red" id="addBtn" data-id="${esc(p.id)}" ${bag.has(p.id) ? 'disabled' : ''}>${bag.has(p.id) ? 'In your bag' : 'Add to bag'}</button>
           <p class="note">One of one. It stays available until someone checks out.</p>`}
      ${rows ? `<h3 class="small" style="font-family:var(--sans)">Measured flat</h3><table class="meas"><tbody>${rows}</tbody></table>` : ''}
      ${p.description ? `<details open><summary>Details</summary><p style="white-space:pre-line">${esc(p.description)}</p></details>` : ''}
      <details><summary>Shipping and pickup</summary><p>${esc(PAGES.shipping[1])}</p></details>
      <details><summary>Returns</summary><p>${esc(PAGES.returns[1])}</p></details>
    </div></div>
    ${similar.length ? `<section class="block" style="padding-top:0"><div class="sec-head"><h2>${p.waist != null ? 'Same size, <em>more picks</em>' : 'More <em>like this</em>'}</h2></div><div class="grid">${similar.map(card).join('')}</div></section>` : ''}
  </div>`;
}

async function route() {
  const hash = location.hash.slice(1) || '/';
  const [pathPart, query = ''] = hash.split('?');
  const params = new URLSearchParams(query);
  const parts = pathPart.split('/').filter(Boolean);
  const view = $('#view');
  let c;
  try { c = await getCatalog(); } catch {
    view.innerHTML = '<div class="wrap empty"><p>The shop could not load. Please refresh in a moment.</p></div>';
    return;
  }
  let html;
  let current = '';
  if (!parts.length) html = home(c);
  else if (parts[0] === 'new') { current = 'new'; html = listView(c, 'New in', '#/new', c.products, params); }
  else if (parts[0] === 'c') {
    current = parts[1];
    const cat = c.categories.find(x => x.id === parts[1]);
    html = cat ? listView(c, cat.name, `#/c/${cat.id}`, c.products.filter(p => p.category === cat.id), params) : '<div class="wrap empty">No such category.</div>';
  } else if (parts[0] === 'search') {
    const q = decodeURIComponent(parts[1] || '').toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const hits = c.products.filter(p => words.every(w => `${p.name} ${p.brand} ${p.size} ${p.category} ${p.description}`.toLowerCase().includes(w)));
    html = listView(c, `Search: ${q}`, `#/search/${encodeURIComponent(q)}`, hits, params);
  } else if (parts[0] === 'p') html = await productView(decodeURIComponent(parts[1] || ''));
  else if (parts[0] === 'page' && PAGES[parts[1]]) html = `<div class="wrap" style="padding:72px clamp(16px,3vw,40px) 40px;max-width:820px"><h1 style="font-size:clamp(40px,5vw,72px);margin-bottom:24px">${esc(PAGES[parts[1]][0])}</h1><p>${esc(PAGES[parts[1]][1])}</p></div>`;
  else html = '<div class="wrap empty">Page not found.</div>';
  renderNav(c, current);
  view.innerHTML = html;
  window.scrollTo(0, 0);
  reveal();
  motion();
}

let slideTimer = null;
function motion() {
  clearInterval(slideTimer);
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) slideTimer = setInterval(() => document.querySelectorAll('.slides').forEach((box, k) => {
    const s = [...box.querySelectorAll('img.slide')];
    if (s.length < 2) return;
    const i = s.findIndex(x => x.classList.contains('on'));
    s[i]?.classList.remove('on');
    s[(i + 1) % s.length].classList.add('on');
  }), 5200);
  onScroll();
}
function countUp(el) {
  const end = Number(el.dataset.count); const t0 = performance.now();
  const step = now => { const k = Math.min(1, (now - t0) / 1400); el.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
let ticking = false;
function onScroll() {
  if (ticking) return; ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    const vh = window.innerHeight || 800;
    const hd = document.querySelector('header.top');
    hd?.classList.toggle('scrolled', window.scrollY > 40);
    const max = (document.documentElement.scrollHeight - vh) || 1;
    hd?.style.setProperty('--sp', Math.min(100, Math.max(0, window.scrollY / max * 100)).toFixed(1) + '%');
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    document.querySelectorAll('[data-par]').forEach(el => { const r = el.parentElement.getBoundingClientRect(); el.style.transform = `translate3d(0,${((r.top + r.height / 2) - vh / 2) * Number(el.dataset.par)}px,0) scale(1.15)`; });
    document.querySelectorAll('[data-drift]').forEach(el => { const r = el.parentElement.getBoundingClientRect(); el.style.transform = `translate3d(${(r.top - vh) * Number(el.dataset.drift)}px,0,0)`; });
  });
}
document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.frame')) e.target.remove(); }, true);

let io = null;
function reveal() {
  const els = document.querySelectorAll('.rv:not(.in)');
  if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
  io = io || new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); e.target.querySelectorAll('[data-count]').forEach(countUp); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach(e => io.observe(e));
}

function setParam(key, values) {
  const [p, q = ''] = location.hash.slice(1).split('?');
  const params = new URLSearchParams(q);
  if (values.length) params.set(key, values.join('|')); else params.delete(key);
  if (key !== 'n') params.delete('n');
  const s = params.toString();
  location.hash = p + (s ? '?' + s : '');
}

document.addEventListener('click', e => {
  const t = e.target.closest('button, a');
  if (!t) return;
  if (t.id === 'bagBtn') openBag();
  else if (t.matches('[data-close]')) closeBag();
  else if (t.dataset.remove) { bag.remove(t.dataset.remove); openBag(); }
  else if (t.id === 'checkoutBtn') checkout();
  else if (t.dataset.quick) { bag.add(t.dataset.quick); t.remove(); openBag(); }
  else if (t.id === 'addBtn') { bag.add(t.dataset.id); t.disabled = true; t.textContent = 'In your bag'; openBag(); }
  else if (t.id === 'moreBtn') setParam('n', [t.dataset.n]);
  else if (t.dataset.img) {
    $('#mainImg').innerHTML = `<img src="${esc(t.dataset.img)}" alt="">`;
    document.querySelectorAll('.thumbs button').forEach(b => b.setAttribute('aria-current', String(b === t)));
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'sort') return setParam('sort', e.target.value === 'new' ? [] : [e.target.value]);
  const k = e.target.dataset.f;
  if (!k) return;
  const vals = [...document.querySelectorAll(`[data-f="${k}"]:checked`)].map(x => x.value);
  setParam(k, vals);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#drawer').classList.contains('open')) closeBag(); });
$('#searchForm').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('#q').value.trim();
  if (q) location.hash = '#/search/' + encodeURIComponent(q);
});
window.addEventListener('hashchange', route);
window.addEventListener('scroll', onScroll, { passive: true });
renderBagCount();
route();
