// admin.js: manage Damn Denim products. Every save goes to Square through /api/admin.

const API = (window.DD_API_BASE || '') + '/api/admin';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = c => '$' + (c / 100).toFixed(c % 100 ? 2 : 0);
// Same rule as the shop; the shop's own media/ files sit one folder up from admin/.
const safeImg = u => (typeof u === 'string' && (/^https:\/\//.test(u) || /^data:image\/(jpeg|png|webp);base64,/.test(u))) ? u : (typeof u === 'string' && /^media\/[\w-]+\.(jpe?g|png|webp)$/.test(u)) ? '../' + u : '';
const st = { token: '', products: [], categories: [], show: 'all', editing: null, newPhotos: [] };

function getToken() { try { return sessionStorage.getItem('dd-admin') || ''; } catch { return ''; } }
function setToken(t) { try { t ? sessionStorage.setItem('dd-admin', t) : sessionStorage.removeItem('dd-admin'); } catch {} st.token = t; }

async function call(method, path, data) {
  const r = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${st.token}`, ...(data ? { 'Content-Type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(out.error || 'request failed'), { status: r.status, details: out.errors });
  return out;
}

function say(el, text, ok) { $(el).innerHTML = text ? `<div class="${ok ? 'ok' : 'alert'}">${esc(text)}</div>` : ''; }

async function load() {
  const [s, p] = await Promise.all([call('GET', '/status'), call('GET', '/products')]);
  st.products = p.products;
  st.categories = p.categories;
  const sq = s.square;
  $('#squareInfo').textContent = sq.mode === 'mock'
    ? 'Test mode: no real Square account is connected. Products are kept in a stand-in for Square.'
    : `Connected to Square (${sq.mode}), location ${sq.locationId || 'not set'}.`;
  $('#stats').innerHTML = [['For sale', s.counts.forSale], ['Sold', s.counts.sold], ['Hidden', s.counts.hidden], ['All products', s.counts.total]]
    .map(([k, v]) => `<div class="stat"><b>${v}</b>${k}</div>`).join('');
  $('select[name=category]').innerHTML = st.categories.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  renderList();
}

function renderList() {
  const f = { all: () => true, sale: p => p.visible && p.stock > 0, sold: p => p.stock < 1, hidden: p => !p.visible }[st.show];
  const list = st.products.filter(f);
  $('#items').innerHTML = list.length ? list.map(p => {
    const img = safeImg(p.images?.[0]);
    return `<div class="item" data-id="${esc(p.id)}">
      <div class="th">${img ? `<img src="${esc(img)}" alt="">` : ''}</div>
      <div class="who"><div class="pname">${esc(p.name)}${p.stock < 1 ? '<span class="badge sold">Sold</span>' : ''}${!p.visible ? '<span class="badge hidden">Hidden</span>' : ''}</div>
        <div class="meta" style="justify-content:flex-start;gap:14px"><span>${esc(p.brand)}</span><span>${esc(p.size)}</span><b>${money(p.priceCents)}</b></div></div>
      <div class="acts">
        <button class="btn ghost" data-act="edit">Edit</button>
        ${p.stock > 0 ? '<button class="btn ghost" data-act="sold">Mark sold</button>' : '<button class="btn ghost" data-act="restock">Back in stock</button>'}
        <button class="btn ghost" data-act="toggle">${p.visible ? 'Hide' : 'Show'}</button>
      </div></div>`;
  }).join('') : '<p class="empty">Nothing here.</p>';
}

function showMeasures() {
  const cat = $('select[name=category]').value;
  document.querySelectorAll('[data-m]').forEach(el => {
    const on = el.dataset.m === 'jeans' ? cat === 'jeans' : ['jackets', 'kids'].includes(cat);
    el.classList.toggle('hide', !on);
  });
}

function openForm(p) {
  st.editing = p || null;
  st.newPhotos = [];
  const f = $('#editForm');
  f.reset();
  $('#formTitle').textContent = p ? `Edit ${p.name}` : 'Add a product';
  if (p) {
    for (const k of ['name', 'brand', 'category', 'gender', 'size', 'condition', 'era', 'waist', 'inseam', 'rise', 'leg', 'chest', 'length', 'description']) {
      if (f.elements[k]) f.elements[k].value = p[k] ?? '';
    }
    f.elements.price.value = (p.priceCents / 100).toString();
    f.elements.visible.checked = p.visible;
  }
  $('#pics').innerHTML = (p?.images || []).map(u => safeImg(u) ? `<img src="${esc(u)}" alt="">` : '').join('');
  say('#formMsg', '');
  showMeasures();
  f.classList.remove('hide');
  f.elements.name.focus();
}

function shrink(file) {
  // Resizes a photo to at most 1600 px on its long side and saves it as JPEG.
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This photo could not be read.')); };
    img.src = url;
  });
}

async function save(e) {
  e.preventDefault();
  const f = $('#editForm');
  const v = k => f.elements[k].value;
  const data = {
    name: v('name'), brand: v('brand'), category: v('category'), gender: v('gender'), size: v('size'),
    condition: v('condition'), era: v('era'), description: v('description'),
    priceCents: Math.round(parseFloat(String(v('price')).replace(/[$,]/g, '')) * 100),
    waist: v('waist'), inseam: v('inseam'), rise: v('rise'), leg: v('leg'), chest: v('chest'), length: v('length'),
    visible: f.elements.visible.checked,
    stock: st.editing ? st.editing.stock : 1
  };
  const btn = $('#saveBtn');
  btn.disabled = true;
  say('#formMsg', 'Saving to Square…', true);
  try {
    const out = st.editing ? await call('PUT', `/products/${encodeURIComponent(st.editing.id)}`, data) : await call('POST', '/products', data);
    for (const dataUrl of st.newPhotos) await call('POST', `/products/${encodeURIComponent(out.id)}/images`, { dataUrl });
    f.classList.add('hide');
    await load();
    say('#msg', st.editing ? 'Saved. The website shows the change within a minute.' : 'Added. It is now for sale on the website.', true);
  } catch (err) {
    say('#formMsg', err.details ? `${err.message}: ${err.details.join(', ')}` : err.message);
  } finally {
    btn.disabled = false;
  }
}

document.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'newBtn') return openForm(null);
  if (b.id === 'cancelBtn') return $('#editForm').classList.add('hide');
  if (b.id === 'logout') { setToken(''); location.reload(); return; }
  if (b.dataset.show) {
    st.show = b.dataset.show;
    document.querySelectorAll('[data-show]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    return renderList();
  }
  const row = b.closest('.item');
  if (!row || !b.dataset.act) return;
  const p = st.products.find(x => x.id === row.dataset.id);
  try {
    if (b.dataset.act === 'edit') return openForm(p);
    b.disabled = true;
    if (b.dataset.act === 'sold') await call('POST', `/products/${encodeURIComponent(p.id)}/stock`, { stock: 0 });
    if (b.dataset.act === 'restock') await call('POST', `/products/${encodeURIComponent(p.id)}/stock`, { stock: 1 });
    if (b.dataset.act === 'toggle') await call('PUT', `/products/${encodeURIComponent(p.id)}`, { ...p, visible: !p.visible });
    await load();
    say('#msg', 'Saved to Square.', true);
  } catch (err) {
    say('#msg', err.message);
    b.disabled = false;
  }
});

document.addEventListener('change', async e => {
  if (e.target.name === 'category') showMeasures();
  if (e.target.name === 'photos') {
    try {
      for (const file of e.target.files) {
        const d = await shrink(file);
        st.newPhotos.push(d);
        $('#pics').insertAdjacentHTML('beforeend', `<img src="${esc(d)}" alt="">`);
      }
    } catch (err) { say('#formMsg', err.message); }
  }
});

$('#editForm').addEventListener('submit', save);
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  setToken($('#token').value);
  await start();
});

async function start() {
  st.token = st.token || getToken();
  if (!st.token) return;
  try {
    await load();
    $('#login').classList.add('hide');
    $('#app').classList.remove('hide');
  } catch (err) {
    setToken('');
    say('#loginMsg', err.status === 401 ? 'That password is not right.' : err.message);
  }
}
start();
