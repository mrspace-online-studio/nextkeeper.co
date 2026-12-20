// model.js: the shop's product shape, shared by the API, the Square adapters and the pages.
// Square is the only source of truth. Nothing here stores products itself.

export const CATEGORIES = [
  { id: 'jeans', name: 'Jeans' },
  { id: 'jackets', name: 'Jackets' },
  { id: 'kids', name: 'Kids' },
  { id: 'bags', name: 'Bags' },
  { id: 'shoes', name: 'Shoes' },
  { id: 'jewelry', name: 'Jewelry' }
];

export const GENDERS = ['women', 'men', 'unisex', 'kids'];
export const CONDITIONS = ['Excellent', 'Very good', 'Good', 'Fair'];
export const ERAS = ['vintage', 'original'];

// Extra product facts kept on the Square item as custom attributes.
// key = custom attribute key in Square, type = STRING or NUMBER.
export const ATTRS = [
  { key: 'dd_brand', field: 'brand', type: 'STRING', name: 'Brand' },
  { key: 'dd_size', field: 'size', type: 'STRING', name: 'Size label' },
  { key: 'dd_gender', field: 'gender', type: 'STRING', name: 'Fit (women, men, unisex, kids)' },
  { key: 'dd_condition', field: 'condition', type: 'STRING', name: 'Condition' },
  { key: 'dd_era', field: 'era', type: 'STRING', name: 'Vintage or original' },
  { key: 'dd_waist', field: 'waist', type: 'NUMBER', name: 'Waist (in)' },
  { key: 'dd_inseam', field: 'inseam', type: 'NUMBER', name: 'Inseam (in)' },
  { key: 'dd_rise', field: 'rise', type: 'NUMBER', name: 'Rise (in)' },
  { key: 'dd_leg', field: 'leg', type: 'NUMBER', name: 'Leg opening (in)' },
  { key: 'dd_chest', field: 'chest', type: 'NUMBER', name: 'Chest, pit to pit (in)' },
  { key: 'dd_length', field: 'length', type: 'NUMBER', name: 'Length (in)' }
];

const NUM_FIELDS = ATTRS.filter(a => a.type === 'NUMBER').map(a => a.field);

function str(v, max = 200) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function num(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n < 1000 ? Math.round(n * 4) / 4 : NaN;
}

// Checks what the admin panel sends. Returns { product } or { errors }.
export function validateProduct(input) {
  const errors = [];
  const p = {
    name: str(input.name, 120),
    brand: str(input.brand, 60),
    category: str(input.category, 20),
    gender: str(input.gender, 10) || 'unisex',
    size: str(input.size, 30),
    condition: str(input.condition, 20) || 'Very good',
    era: str(input.era, 10) || 'vintage',
    description: str(input.description, 2000),
    priceCents: Math.round(Number(input.priceCents)),
    stock: input.stock === 0 || input.stock === '0' ? 0 : 1,
    visible: input.visible !== false
  };
  for (const f of NUM_FIELDS) {
    p[f] = num(input[f]);
    if (Number.isNaN(p[f])) errors.push(`${f} must be a number`);
  }
  if (!p.name) errors.push('name is required');
  if (!CATEGORIES.some(c => c.id === p.category)) errors.push('category is not one of the shop categories');
  if (!GENDERS.includes(p.gender)) errors.push('gender is not valid');
  if (!CONDITIONS.includes(p.condition)) errors.push('condition is not valid');
  if (!ERAS.includes(p.era)) errors.push('era must be vintage or original');
  if (!Number.isInteger(p.priceCents) || p.priceCents < 100 || p.priceCents > 1000000) errors.push('price must be between $1 and $10,000');
  if (p.category === 'jeans' && p.waist === null) errors.push('jeans need a waist measurement');
  return errors.length ? { errors } : { product: p };
}

// What the storefront may see. Hidden or sold items never leave the server.
export function publicProduct(p) {
  const out = {
    id: p.id, name: p.name, brand: p.brand, category: p.category, gender: p.gender,
    size: p.size, condition: p.condition, era: p.era, description: p.description,
    priceCents: p.priceCents, images: p.images || [], createdAt: p.createdAt
  };
  for (const f of NUM_FIELDS) out[f] = p[f] ?? null;
  return out;
}

export function isForSale(p) {
  return p.visible && p.stock > 0;
}
