// mock-square.js: a stand-in for Square used in tests and in the preview page.
// Same methods as square.js. Keeps data in memory, or in a store the caller passes
// (the preview page passes localStorage). It takes no real money and calls no server.

const SEED = [
  ['Levi\'s 501 straight leg', 'Levi\'s', 'jeans', 'women', 'W30 L32', 6800, { waist: 30, inseam: 32, rise: 11, leg: 8 }, 'Very good', 'Mid wash, button fly, light whiskering.'],
  ['Lee high-rise mom jean', 'Lee', 'jeans', 'women', 'W28 L29', 5400, { waist: 28, inseam: 29, rise: 12, leg: 7 }, 'Excellent', 'Light wash, tapered leg.'],
  ['Levi\'s 550 relaxed fit', 'Levi\'s', 'jeans', 'men', 'W34 L30', 5800, { waist: 34, inseam: 30, rise: 12, leg: 9 }, 'Good', 'Dark rinse, roomy through the seat.'],
  ['Girbaud carpenter jean', 'Marithé + François Girbaud', 'jeans', 'men', 'W32 L32', 7200, { waist: 32, inseam: 32, rise: 12.5, leg: 10 }, 'Very good', 'Classic 90s carpenter cut.'],
  ['Citizens of Humanity flare', 'Citizens of Humanity', 'jeans', 'women', 'W27 L31', 6400, { waist: 27, inseam: 31, rise: 9, leg: 10 }, 'Excellent', 'Dark rinse flare.'],
  ['Wrangler trucker jacket', 'Wrangler', 'jackets', 'unisex', 'M', 8500, { chest: 21, length: 24 }, 'Very good', 'Mid wash, corduroy collar.'],
  ['Levi\'s Type III trucker', 'Levi\'s', 'jackets', 'men', 'L', 9500, { chest: 23, length: 25 }, 'Good', 'Faded indigo, light wear at cuffs.'],
  ['Kids denim overall', 'OshKosh', 'kids', 'kids', '4T', 3200, { length: 26 }, 'Excellent', 'Adjustable straps.'],
  ['Leather crossbody bag', 'Vintage', 'bags', 'unisex', 'One size', 4600, {}, 'Very good', 'Brown leather, adjustable strap.']
];

export function createMockSquare(store) {
  const mem = {};
  const st = store || { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  const KEY = 'dd-mock-square-v1';

  function load() {
    const raw = st.getItem(KEY);
    if (raw) return JSON.parse(raw);
    return { seq: 1, products: [], orders: {} };
  }
  function save(db) { st.setItem(KEY, JSON.stringify(db)); }
  function nextId(db, prefix) { return `${prefix}_${String(db.seq++).padStart(5, '0')}`; }

  const api = {
    mode: 'mock',
    info: () => ({ mode: 'mock', locationId: 'MOCK_LOCATION', ready: true }),
    async ensureSetup() { return { cats: {}, defs: {} }; },

    seed() {
      const db = load();
      if (db.products.length) return;
      const t = Date.parse('2026-12-01T18:00:00Z');
      SEED.forEach(([name, brand, category, gender, size, priceCents, m, condition, description], i) => {
        db.products.push({
          id: nextId(db, 'ITEM'), variationId: nextId(db, 'VAR'), name, brand, category, gender, size,
          priceCents, condition, era: 'vintage', description, images: [], stock: 1, visible: true,
          waist: null, inseam: null, rise: null, leg: null, chest: null, length: null, ...m,
          createdAt: new Date(t + i * 3600e3).toISOString()
        });
      });
      save(db);
    },

    async listProducts() { return load().products.map(p => ({ ...p })); },
    async getProduct(id) { const p = load().products.find(x => x.id === id); return p ? { ...p } : null; },

    async createProduct(p) {
      const db = load();
      const id = nextId(db, 'ITEM');
      db.products.push({ ...p, id, variationId: nextId(db, 'VAR'), images: [], createdAt: new Date().toISOString() });
      save(db);
      return id;
    },
    async updateProduct(id, p) {
      const db = load();
      const old = db.products.find(x => x.id === id);
      if (!old) throw Object.assign(new Error('not found'), { status: 404 });
      Object.assign(old, p, { id: old.id, variationId: old.variationId, images: old.images, createdAt: old.createdAt });
      save(db);
      return id;
    },
    async setStock(id, qty) {
      const db = load();
      const p = db.products.find(x => x.id === id);
      if (!p) throw Object.assign(new Error('not found'), { status: 404 });
      p.stock = qty;
      save(db);
    },
    async addImage(id, { dataUrl }) {
      const db = load();
      const p = db.products.find(x => x.id === id);
      if (!p) throw Object.assign(new Error('not found'), { status: 404 });
      p.images.push(dataUrl);
      save(db);
      return dataUrl;
    },
    async createCheckout(items, { redirectUrl, shippingCents }) {
      const db = load();
      const orderId = nextId(db, 'ORDER');
      const total = items.reduce((s, p) => s + p.priceCents, 0) + (shippingCents || 0);
      db.orders[orderId] = { id: orderId, items: items.map(p => p.id), totalCents: total, state: 'OPEN', redirectUrl };
      save(db);
      return { url: `mock-checkout.html?order=${orderId}`, orderId };
    },

    // Only in the mock: what Square's own checkout page does when the buyer pays.
    async getOrder(orderId) { return load().orders[orderId] || null; },
    async payOrder(orderId) {
      const db = load();
      const o = db.orders[orderId];
      if (!o || o.state !== 'OPEN') throw Object.assign(new Error('order is not open'), { status: 409 });
      const prods = o.items.map(id => db.products.find(p => p.id === id));
      if (prods.some(p => !p || p.stock < 1)) {
        o.state = 'CANCELED';
        save(db);
        throw Object.assign(new Error('an item in this order already sold'), { status: 409 });
      }
      prods.forEach(p => { p.stock -= 1; });
      o.state = 'COMPLETED';
      save(db);
      return o;
    },
    reset() { save({ seq: 1, products: [], orders: {} }); }
  };
  return api;
}
