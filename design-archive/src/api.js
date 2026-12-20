// api.js: every /api route of the shop. Runtime-agnostic (Request in, Response out),
// so the same code runs in the Cloudflare Worker, the Node dev server, the tests and the preview.

import { CATEGORIES, validateProduct, publicProduct, isForSale } from './model.js';

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });

const err = (status, message, extra = {}) => json({ error: message, ...extra }, status);

function sameText(a, b) {
  // Compares the admin token without leaking its length through timing.
  const x = new TextEncoder().encode(String(a));
  const y = new TextEncoder().encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

function isAdmin(request, env) {
  const h = request.headers.get('Authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  return Boolean(env.ADMIN_TOKEN) && token.length > 0 && sameText(token, env.ADMIN_TOKEN);
}

async function body(request) {
  try { return await request.json(); } catch { return null; }
}

function decodeDataUrl(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!m) return null;
  const bin = atob(m[2]);
  if (bin.length > 5 * 1024 * 1024) return null;
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { contentType: m[1], bytes };
}

export async function handleApi(request, { square, env }) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!path.startsWith('/api/')) return null;
  const method = request.method;

  try {
    // Storefront
    if (path === '/api/catalog' && method === 'GET') {
      const all = await square.listProducts();
      const products = all.filter(isForSale).map(publicProduct)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return json({ categories: CATEGORIES, products, updatedAt: new Date().toISOString() }, 200, { 'Cache-Control': 'public, max-age=20' });
    }

    let m = /^\/api\/products\/([A-Za-z0-9_#-]+)$/.exec(path);
    if (m && method === 'GET') {
      const p = await square.getProduct(m[1]);
      if (!p || !p.visible) return err(404, 'not found');
      if (p.stock < 1) return json({ sold: true, product: publicProduct(p) }, 410);
      return json({ product: publicProduct(p) });
    }

    if (path === '/api/checkout' && method === 'POST') {
      const b = await body(request);
      const ids = Array.isArray(b?.ids) ? [...new Set(b.ids.map(String))] : [];
      if (ids.length < 1 || ids.length > 10) return err(400, 'the bag must hold between 1 and 10 items');
      const all = await square.listProducts();
      const items = ids.map(id => all.find(p => p.id === id));
      const sold = ids.filter((id, i) => !items[i] || !isForSale(items[i]));
      if (sold.length) return err(409, 'some items are no longer available', { sold });
      const shippingCents = Number(env.SHIPPING_CENTS || 0) || 0;
      const redirectUrl = `${env.PUBLIC_URL || url.origin}/thanks.html`;
      const out = await square.createCheckout(items, { redirectUrl, shippingCents });
      if (!out.url) return err(502, 'Square did not return a checkout link');
      return json({ url: out.url, orderId: out.orderId });
    }

    // Mock checkout, only when no real Square is connected
    if (square.mode === 'mock') {
      m = /^\/api\/mock\/orders\/([A-Za-z0-9_]+)$/.exec(path);
      if (m && method === 'GET') {
        const o = await square.getOrder(m[1]);
        if (!o) return err(404, 'not found');
        const all = await square.listProducts();
        return json({ order: o, items: o.items.map(id => publicProduct(all.find(p => p.id === id) || { id })) });
      }
      m = /^\/api\/mock\/orders\/([A-Za-z0-9_]+)\/pay$/.exec(path);
      if (m && method === 'POST') return json({ order: await square.payOrder(m[1]) });
    }

    // Admin
    if (path.startsWith('/api/admin/')) {
      if (!env.ADMIN_TOKEN) return err(503, 'admin is turned off until ADMIN_TOKEN is set');
      if (!isAdmin(request, env)) return err(401, 'wrong or missing admin token');

      if (path === '/api/admin/status' && method === 'GET') {
        const all = await square.listProducts();
        return json({
          square: square.info(),
          counts: {
            total: all.length,
            forSale: all.filter(isForSale).length,
            sold: all.filter(p => p.stock < 1).length,
            hidden: all.filter(p => !p.visible).length
          }
        });
      }
      if (path === '/api/admin/products' && method === 'GET') {
        const all = await square.listProducts();
        return json({ categories: CATEGORIES, products: all.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))) });
      }
      if (path === '/api/admin/products' && method === 'POST') {
        const v = validateProduct((await body(request)) || {});
        if (v.errors) return err(400, 'check the form', { errors: v.errors });
        const id = await square.createProduct(v.product);
        return json({ id }, 201);
      }
      m = /^\/api\/admin\/products\/([A-Za-z0-9_#-]+)$/.exec(path);
      if (m && method === 'PUT') {
        const v = validateProduct((await body(request)) || {});
        if (v.errors) return err(400, 'check the form', { errors: v.errors });
        await square.updateProduct(m[1], v.product);
        return json({ id: m[1] });
      }
      m = /^\/api\/admin\/products\/([A-Za-z0-9_#-]+)\/stock$/.exec(path);
      if (m && method === 'POST') {
        const b = await body(request);
        const qty = b?.stock === 0 ? 0 : 1;
        await square.setStock(m[1], qty);
        return json({ id: m[1], stock: qty });
      }
      m = /^\/api\/admin\/products\/([A-Za-z0-9_#-]+)\/images$/.exec(path);
      if (m && method === 'POST') {
        const b = await body(request);
        const img = decodeDataUrl(b?.dataUrl);
        if (!img) return err(400, 'send one JPEG, PNG or WebP photo under 5 MB');
        const imageUrl = await square.addImage(m[1], { ...img, dataUrl: b.dataUrl, filename: `${m[1]}.${img.contentType.split('/')[1]}` });
        return json({ url: imageUrl }, 201);
      }
    }
    return err(404, 'no such route');
  } catch (e) {
    const shown = (e.status && e.status < 500) || e.expose;
    if (!shown) console.error('api error', path, e && e.message);
    return err(shown ? e.status : 502, shown ? e.message : 'the shop could not reach Square, try again');
  }
}
