// preview.js: runs the real shop code in this page with the Square stand-in.
// Sample products only, no real Square account, no real payment.
import { handleApi } from './src/api.js';
import { createMockSquare } from './src/mock-square.js';

let store = null;
try { localStorage.setItem('dd-probe', '1'); store = localStorage; } catch (e) { store = null; }
const square = createMockSquare(store);
square.seed();
const env = { ADMIN_TOKEN: 'preview' };
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
  const u = new URL(typeof input === 'string' ? input : input.url, location.href);
  const at = u.pathname.indexOf('/api/');
  if (at === -1) return realFetch(input, init);
  const req = new Request('https://preview.local' + u.pathname.slice(at) + u.search, { method: init.method || 'GET', headers: init.headers, body: init.body });
  return handleApi(req, { square, env });
};
window.ddResetPreview = () => {
  square.reset();
  square.seed();
  seedPhotos();
  try { localStorage.removeItem('dd-bag'); } catch (e) {}
  location.reload();
};


// Preview only: photos the owner sent, used as placeholders until the real shoot.
// They sit in media/ inside this preview and are not Damn Denim's final photos.
const M = n => `media/p${String(n).padStart(2, '0')}.jpg`;
window.DD_MEDIA = {
  panels: [['Jackets', '#/c/jackets', 'Shop jackets'], ['New in', '#/new', 'Shop new in']],
  heroLeft: [1, 2, 3, 5].map(M),
  heroRight: [9, 8, 13, 10].map(M),
  story: M(6),
  texture: M(4),
  rail: [7, 11, 12, 14, 9, 13, 8, 10].map(M),
  cats: { jackets: M(2) }
};
function seedPhotos() {
  if (!store) return;
  const KEY = 'dd-mock-square-v1';
  const db = JSON.parse(store.getItem(KEY) || 'null');
  if (!db || db.products.some(p => (p.images || []).some(x => String(x).startsWith('media/')))) return;
  const items = [
    ['Black leather bomber jacket', 'M', 14800, { chest: 22, length: 24 }, 'Soft leather, zip front, elastic hem.', 1],
    ['Houndstooth moto jacket', 'S', 9800, { chest: 18.5, length: 20 }, 'Asymmetric zip, cropped length.', 2],
    ['Red leather zip vest', 'M', 8600, { chest: 20, length: 23 }, 'Bright red leather, stand collar.', 3],
    ['Grey field jacket', 'L', 7800, { chest: 23, length: 26 }, 'Four flap pockets, stand collar.', 4],
    ['Orange puffer vest', 'S', 6400, { chest: 19, length: 24 }, 'Hooded, light and warm.', 5],
    ['Shearling collar vest', 'M', 9200, { chest: 20.5, length: 25 }, 'Cream, plush collar and trim.', 6],
    ['Faux fur collar jacket', 'S', 8800, { chest: 19, length: 23 }, 'Quilted front, knit sleeves.', 7]
  ];
  const t = Date.now();
  items.forEach(([name, size, priceCents, m, description, img], i) => {
    db.products.push({
      id: `ITEM_P${i + 1}`, variationId: `VAR_P${i + 1}`, name, brand: 'Vintage', category: 'jackets', gender: 'women', size,
      priceCents, condition: 'Very good', era: 'vintage', description, images: [M(img)], stock: 1, visible: true,
      waist: null, inseam: null, rise: null, leg: null, ...m, createdAt: new Date(t + i * 1000).toISOString()
    });
  });
  store.setItem(KEY, JSON.stringify(db));
}
seedPhotos();
