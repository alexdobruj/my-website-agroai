const express = require('express');
const path = require('path');
const crypto = require('crypto');
const store = require('./lib/store');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const INVITE_CODES = (process.env.BUYER_INVITE_CODES || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.disable('x-powered-by');
// Превью-стенд (NOINDEX=1): закрываем от поисковиков, чтобы временный адрес не попал в выдачу.
if (process.env.NOINDEX) {
  app.use((req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });
  app.get('/robots.txt', (req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /\n'));
}
app.set('trust proxy', 1); // за Traefik/nginx: реальный IP клиента для rate-limit
app.use(express.json({ limit: '50kb' }));
// Ответы API не кэшируем: ставки, заявки и контакты меняются в реальном времени.
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
// ИТ-сайт переехал в /it/ (UA) и /it/en/ (EN) — старые адреса ведут туда.
app.get(['/en/it', '/en/it.html', '/it.html'], (req, res) => res.redirect(301, req.path.startsWith('/en') ? '/it/en/' : '/it/'));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

// ---------- helpers ----------

function safeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

function str(v, max = 200) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function oneOf(v, allowed, fallback) {
  return allowed.includes(v) ? v : fallback;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const country = (v) => (typeof v === 'string' && /^[A-Z]{2}$/.test(v) ? v : '');

// Источник трафика (first-touch UTM из браузера) — для оценки рекламы.
const SOURCE_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'referrer', 'landing'];
function source(v) {
  const out = {};
  if (v && typeof v === 'object') SOURCE_KEYS.forEach((k) => { if (v[k]) out[k] = str(v[k], 200); });
  return out;
}

// Сообщения об ошибках на языке страницы (заголовок X-Lang: uk | en).
const MESSAGES = {
  uk: {
    tooMany: 'Забагато запитів, спробуйте пізніше',
    noAccess: 'Немає доступу',
    badInvite: 'Невірний інвайт-код',
    needName: "Вкажіть ім'я",
    needContact: 'Вкажіть email або телефон',
    needFarm: 'Вкажіть господарство та контактну особу',
    badEmail: 'Вкажіть коректний email',
    needCountry: 'Вкажіть країну',
    needConsent: 'Потрібна згода на обробку персональних даних',
    needProduct: 'Додайте хоча б один продукт',
    noOffer: 'Пропозицію не знайдено',
    needBuyer: "Вкажіть ім'я та компанію",
    badStatus: 'Недопустимий статус',
    needPhone: 'Вкажіть телефон або email',
    needCrop: 'Додайте хоча б одну культуру',
    badFarmer: 'Невірний код аграрія',
    needLot: 'Вкажіть продукт, обсяг, мінімальну ціну та термін тендеру',
    lotClosed: 'Тендер закрито або не знайдено',
    badBid: 'Вкажіть ціну та обсяг (не менше мінімальної партії)',
    needBuyerAccount: 'Ставки можуть робити лише зареєстровані покупці',
  },
  en: {
    tooMany: 'Too many requests, please try again later',
    noAccess: 'Access denied',
    badInvite: 'Invalid invite code',
    needName: 'Please enter your name',
    needContact: 'Please enter an email or phone number',
    needFarm: 'Please enter the farm name and contact person',
    badEmail: 'Please enter a valid email',
    needCountry: 'Please enter the country',
    needConsent: 'Consent to personal data processing is required',
    needProduct: 'Please add at least one product',
    noOffer: 'Offer not found',
    needBuyer: 'Please enter your name and company',
    badStatus: 'Invalid status',
    needPhone: 'Please enter a phone number or email',
    needCrop: 'Please add at least one crop',
    badFarmer: 'Invalid grower code',
    needLot: 'Please enter product, volume, minimum price and tender deadline',
    lotClosed: 'The tender is closed or not found',
    badBid: 'Please enter a price and volume (at least the minimum lot)',
    needBuyerAccount: 'Only registered buyers can place bids',
  },
};

function t(req, key) {
  const lang = req.get('x-lang') === 'en' ? 'en' : 'uk';
  return MESSAGES[lang][key];
}

function bad(req, res, key) {
  return res.status(400).json({ error: t(req, key) });
}

// Примитивный rate-limit на POST-запросы: 20 запросов в 10 минут с одного IP.
const hits = new Map();
function rateLimit(req, res, next) {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const list = (hits.get(req.ip) || []).filter((t) => now - t < windowMs);
  if (list.length >= 20) return res.status(429).json({ error: t(req, 'tooMany') });
  list.push(now);
  hits.set(req.ip, list);
  next();
}

function requireAdmin(req, res, next) {
  if (!ADMIN_TOKEN || !safeEqual(req.get('x-admin-token') || '', ADMIN_TOKEN)) {
    return res.status(401).json({ error: t(req, 'noAccess') });
  }
  next();
}

// Доступ к каталогу: личный код покупателя (саморегистрация) или общий инвайт-код из env.
function findBuyer(code) {
  if (!code) return null;
  return store.all('buyers').find((b) => b.status === 'active' && safeEqual(code, b.accessCode)) || null;
}

function requireBuyer(req, res, next) {
  const code = req.get('x-invite-code') || '';
  const buyer = findBuyer(code);
  if (!buyer && !INVITE_CODES.some((c) => safeEqual(code, c))) {
    return res.status(401).json({ error: t(req, 'badInvite') });
  }
  req.inviteCode = buyer ? null : code;
  req.buyer = buyer;
  next();
}

// Публичный код поставщика вместо названия: покупатель не видит контакты,
// пока аграрий не согласится на конкретный запрос.
function supplierCode(farmer) {
  return 'AG-' + farmer.id.replace(/-/g, '').slice(0, 6).toUpperCase();
}

// ---------- public: заявки на консультацию ----------

app.post('/api/leads', rateLimit, (req, res) => {
  const b = req.body || {};
  const lead = {
    name: str(b.name, 100),
    email: str(b.email, 150),
    phone: str(b.phone, 40),
    company: str(b.company, 150),
    direction: oneOf(b.direction, ['erp', 'agro', 'market', 'other'], 'other'),
    message: str(b.message, 2000),
    lang: oneOf(b.lang, ['uk', 'en'], 'uk'),
    source: source(b.source),
    consent: b.consent === true || b.consent === 'on',
    consentAt: new Date().toISOString(),
    status: 'new',
  };
  if (!lead.name) return bad(req, res, 'needName');
  if (!EMAIL_RE.test(lead.email) && !lead.phone) return bad(req, res, 'needContact');
  if (!lead.consent) return bad(req, res, 'needConsent');
  store.insert('leads', lead);
  res.status(201).json({ ok: true });
});

// ---------- public: регистрация аграрного производителя ----------

const CATEGORIES = ['grain', 'oilseeds', 'fruits', 'vegetables', 'nuts', 'dried', 'honey', 'oil', 'wine', 'processed', 'other'];
const CERTS = ['globalgap', 'organic', 'haccp', 'iso22000', 'brc', 'ifs', 'halal', 'kosher', 'fda'];

app.post('/api/farmers', rateLimit, (req, res) => {
  const b = req.body || {};
  const farmer = {
    company: str(b.company, 150),
    contactName: str(b.contactName, 100),
    email: str(b.email, 150),
    phone: str(b.phone, 40),
    country: country(b.country),
    region: str(b.region, 100),
    hectares: Number(b.hectares) > 0 ? Math.round(Number(b.hectares)) : null,
    certifications: Array.isArray(b.certifications) ? b.certifications.filter((c) => CERTS.includes(c)) : [],
    exportExperience: oneOf(b.exportExperience, ['none', 'some', 'regular'], 'none'),
    hasErp: oneOf(b.hasErp, ['none', 'excel', 'erp'], 'none'),
    goals: Array.isArray(b.goals)
      ? b.goals.filter((g) => ['export', 'marketplaces', 'b2b', 'erp', 'certification', 'financing'].includes(g))
      : [],
    comment: str(b.comment, 2000),
    consent: b.consent === true,
    lang: oneOf(b.lang, ['uk', 'en'], 'uk'),
    source: source(b.source),
    status: 'active',
    accessCode: 'F-' + crypto.randomBytes(5).toString('hex').toUpperCase(),
    level: 0, // 0 — дані від аграрія; 1 — контакт; 2 — реєстр; 3 — документи
  };
  if (!farmer.company || !farmer.contactName) return bad(req, res, 'needFarm');
  if (!EMAIL_RE.test(farmer.email)) return bad(req, res, 'badEmail');
  if (!farmer.country) return bad(req, res, 'needCountry');
  if (!farmer.consent) return bad(req, res, 'needConsent');

  const products = (Array.isArray(b.products) ? b.products : []).slice(0, 10).map((p) => ({
    product: str(p && p.product, 100),
    category: oneOf(p && p.category, CATEGORIES, 'other'),
    volume: Number(p && p.volume) > 0 ? Number(p.volume) : null,
    unit: oneOf(p && p.unit, ['t', 'kg', 'l', 'pcs'], 't'),
    season: str(p && p.season, 60),
    packaged: Boolean(p && p.packaged),
  })).filter((p) => p.product);
  if (!products.length) return bad(req, res, 'needProduct');

  const saved = store.insert('farmers', farmer);
  products.forEach((p) => store.insert('offers', { farmerId: saved.id, ...p }));
  res.status(201).json({ ok: true, accessCode: saved.accessCode });
});

// ---------- free tool: калькулятор рентабельності ----------

const CROPS = ['wheat', 'corn', 'sunflower', 'rapeseed', 'soy', 'barley', 'other'];
const COST_KEYS = ['seed', 'fertilizer', 'protection', 'fuel', 'machinery', 'rent', 'labor', 'logistics', 'other'];
const PRO_FEATURES = ['prices', 'buyers', 'accounting', 'export', 'alerts'];
// Бенчмарк показываем только по выборке не меньше MIN_SAMPLE, чтобы нельзя было вычислить конкретное хозяйство.
const MIN_SAMPLE = 5;

function num(v, max = 1e9) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : 0;
}

function cleanCrop(c) {
  const costs = {};
  COST_KEYS.forEach((k) => { costs[k] = num(c && c.costs && c.costs[k], 1e6); });
  return {
    crop: oneOf(c && c.crop, CROPS, 'other'),
    area: num(c && c.area, 1e6),
    yield: num(c && c.yield, 100),
    price: num(c && c.price, 1e6),
    costs,
  };
}

function cropMetrics(c) {
  const costHa = COST_KEYS.reduce((sum, k) => sum + c.costs[k], 0);
  const revenueHa = c.yield * c.price;
  return { costHa, revenueHa, profitHa: revenueHa - costHa };
}

const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const round = (x) => Math.round(x);

function benchmark(crop, region) {
  const rows = [];
  store.all('calcs').forEach((calc) => {
    calc.crops.forEach((c) => {
      if (c.crop === crop && c.yield > 0 && c.price > 0) rows.push({ region: calc.region, ...c, ...cropMetrics(c) });
    });
  });
  const pick = (list, scope) => (list.length >= MIN_SAMPLE ? {
    scope,
    n: list.length,
    yield: Math.round(avg(list.map((r) => r.yield)) * 100) / 100,
    price: round(avg(list.map((r) => r.price))),
    costHa: round(avg(list.map((r) => r.costHa))),
    profitHa: round(avg(list.map((r) => r.profitHa))),
  } : null);
  const local = region ? rows.filter((r) => r.region === region) : [];
  return pick(local, 'region') || pick(rows, 'country') || { scope: null, n: local.length || rows.length };
}

app.post('/api/calcs', rateLimit, (req, res) => {
  const b = req.body || {};
  const calc = {
    name: str(b.name, 100),
    phone: str(b.phone, 40),
    email: str(b.email, 150),
    farm: str(b.farm, 150),
    region: str(b.region, 60),
    crops: (Array.isArray(b.crops) ? b.crops : []).slice(0, 6).map(cleanCrop).filter((c) => c.area > 0 || c.yield > 0),
    wantsPro: b.wantsPro === true,
    // Согласие на маркетинг — отдельно от согласия на обработку (GDPR: раздельные, не предотмеченные).
    marketing: b.marketing === true,
    consent: b.consent === true,
    consentAt: new Date().toISOString(),
    source: source(b.source),
    status: 'new',
  };
  if (!calc.name) return bad(req, res, 'needName');
  if (!calc.phone && !EMAIL_RE.test(calc.email)) return bad(req, res, 'needPhone');
  if (!calc.crops.length) return bad(req, res, 'needCrop');
  if (!calc.consent) return bad(req, res, 'needConsent');
  store.insert('calcs', calc);
  const benchmarks = {};
  calc.crops.forEach((c) => { benchmarks[c.crop] = benchmark(c.crop, calc.region); });
  res.status(201).json({ ok: true, benchmarks, minSample: MIN_SAMPLE });
});

app.post('/api/waitlist', rateLimit, (req, res) => {
  const b = req.body || {};
  const entry = {
    name: str(b.name, 100),
    phone: str(b.phone, 40),
    email: str(b.email, 150),
    region: str(b.region, 60),
    features: Array.isArray(b.features) ? b.features.filter((f) => PRO_FEATURES.includes(f)) : [],
    marketing: b.marketing === true,
    consent: b.consent === true,
    consentAt: new Date().toISOString(),
    source: source(b.source),
    status: 'new',
  };
  if (!entry.phone && !EMAIL_RE.test(entry.email)) return bad(req, res, 'needPhone');
  if (!entry.consent) return bad(req, res, 'needConsent');
  store.insert('waitlist', entry);
  res.status(201).json({ ok: true });
});

// ---------- тендеры: мінімальна ціна аграрія + закриті цінові пропозиції покупців ----------
// Ставка — необов'язкова цінова пропозиція (запрошення до переговорів), а не договір.
// Мінімальну ціну бачить лише аграрій. Ми не приймаємо гроші й не укладаємо угод.

const CURRENCIES = ['UAH', 'USD', 'EUR'];
const BASES = ['EXW', 'FCA', 'CPT', 'DAP', 'FOB', 'CIF'];

function findFarmer(code) {
  if (!code) return null;
  return store.all('farmers').find((f) => f.status === 'active' && f.accessCode && safeEqual(code, f.accessCode)) || null;
}

function requireFarmer(req, res, next) {
  const farmer = findFarmer(req.get('x-farmer-code') || '');
  if (!farmer) return res.status(401).json({ error: t(req, 'badFarmer') });
  req.farmer = farmer;
  next();
}

const lotOpen = (lot) => lot.status === 'open' && new Date(lot.deadline + 'T23:59:59Z') >= new Date();
const buyerLabel = (b) => (b ? 'BR-' + b.id.replace(/-/g, '').slice(0, 6).toUpperCase() : 'BR-INVITE');

// Подсказка распределения: ставки не ниже минимальной цены, от дорогих к дешёвым, пока не набран объём.
function allocate(lot, bids, { buyerSide = false } = {}) {
  let left = lot.quantity;
  const rows = [];
  const fits = (b) => (buyerSide ? b.price <= lot.maxPrice : b.price >= lot.reservePrice);
  bids.filter((b) => b.status !== 'withdrawn' && fits(b))
    .sort((a, b) => (buyerSide ? a.price - b.price : b.price - a.price) || a.createdAt.localeCompare(b.createdAt))
    .forEach((b) => {
      if (left <= 0) return;
      const qty = Math.min(b.quantity, left);
      if (qty < (lot.minLot || 0) && qty < b.quantity) return;
      rows.push({ id: b.id, quantity: qty, price: b.price });
      left -= qty;
    });
  const total = rows.reduce((s, r) => s + r.quantity, 0);
  const value = rows.reduce((s, r) => s + r.quantity * r.price, 0);
  return { rows, total, left: Math.max(0, left), avgPrice: total ? Math.round((value / total) * 100) / 100 : 0 };
}

app.post('/api/farm/lots', rateLimit, requireFarmer, (req, res) => {
  const b = req.body || {};
  const deadline = /^\d{4}-\d{2}-\d{2}$/.test(b.deadline || '') ? b.deadline : '';
  const lot = {
    farmerId: req.farmer.id,
    product: str(b.product, 100),
    category: oneOf(b.category, CATEGORIES, 'other'),
    quantity: num(b.quantity, 1e7),
    unit: oneOf(b.unit, ['t', 'kg', 'l', 'pcs'], 't'),
    minLot: num(b.minLot, 1e7),
    currency: oneOf(b.currency, CURRENCIES, 'UAH'),
    reservePrice: num(b.reservePrice, 1e9),
    basis: oneOf(b.basis, BASES, 'EXW'),
    location: str(b.location, 150),
    quality: str(b.quality, 1000),
    deadline,
    status: 'open',
  };
  const maxDeadline = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
  if (!lot.product || !lot.quantity || !lot.reservePrice || !deadline || deadline < new Date().toISOString().slice(0, 10) || deadline > maxDeadline) {
    return bad(req, res, 'needLot');
  }
  if (lot.minLot > lot.quantity) lot.minLot = lot.quantity;
  res.status(201).json(store.insert('lots', lot));
});

app.get('/api/farm/me', requireFarmer, (req, res) => {
  const f = req.farmer;
  const buyers = new Map(store.all('buyers').map((b) => [b.id, b]));
  const lots = store.all('lots').filter((l) => l.farmerId === f.id).map((lot) => {
    const bids = store.all('bids').filter((b) => b.lotId === lot.id);
    return {
      ...lot,
      open: lotOpen(lot),
      bids: bids.sort((a, b) => b.price - a.price).map((b) => {
        const buyer = buyers.get(b.buyerId);
        return {
          id: b.id, price: b.price, quantity: b.quantity, note: b.note, status: b.status, createdAt: b.createdAt,
          aboveReserve: b.price >= lot.reservePrice,
          buyer: { label: buyerLabel(buyer), country: buyer ? buyer.country : '', type: buyer ? buyer.buyerType : '' },
          // контакты покупателя — только после выбора аграрием
          contacts: b.status === 'selected' && buyer ? { company: buyer.company, name: buyer.name, email: buyer.email, phone: buyer.phone } : null,
        };
      }),
      suggestion: allocate(lot, bids),
    };
  });
  res.json({ farmer: { company: f.company, country: f.country, region: f.region, supplier: supplierCode(f) }, lots });
});

app.post('/api/farm/lots/:id/select', rateLimit, requireFarmer, (req, res) => {
  const lot = store.find('lots', req.params.id);
  if (!lot || lot.farmerId !== req.farmer.id) return bad(req, res, 'lotClosed');
  const ids = Array.isArray((req.body || {}).bidIds) ? req.body.bidIds : [];
  store.all('bids').filter((b) => b.lotId === lot.id && ids.includes(b.id) && b.price >= lot.reservePrice)
    .forEach((b) => store.update('bids', b.id, { status: 'selected' }));
  res.json({ ok: true });
});

// Аграрий может поменять свою минимальную цену, пока тендер не закрыт:
// например, если все ставки оказались ниже минимума, посчитанного от себестоимости.
app.post('/api/farm/lots/:id/reserve', rateLimit, requireFarmer, (req, res) => {
  const lot = store.find('lots', req.params.id);
  if (!lot || lot.farmerId !== req.farmer.id || lot.status !== 'open') return bad(req, res, 'lotClosed');
  const reservePrice = num((req.body || {}).reservePrice, 1e9);
  if (!reservePrice) return bad(req, res, 'needLot');
  store.update('lots', lot.id, { reservePrice });
  res.json({ ok: true, reservePrice });
});

app.post('/api/farm/lots/:id/close', rateLimit, requireFarmer, (req, res) => {
  const lot = store.find('lots', req.params.id);
  if (!lot || lot.farmerId !== req.farmer.id) return bad(req, res, 'lotClosed');
  res.json(store.update('lots', lot.id, { status: 'closed' }));
});

app.get('/api/market/lots', requireBuyer, (req, res) => {
  const farmers = new Map(store.all('farmers').filter((f) => f.status === 'active').map((f) => [f.id, f]));
  const bids = store.all('bids');
  const lots = store.all('lots').filter((l) => lotOpen(l) && farmers.has(l.farmerId)).map((l) => {
    const f = farmers.get(l.farmerId);
    const mine = req.buyer ? bids.find((b) => b.lotId === l.id && b.buyerId === req.buyer.id) : null;
    return {
      id: l.id, product: l.product, category: l.category, quantity: l.quantity, unit: l.unit, minLot: l.minLot,
      currency: l.currency, basis: l.basis, location: l.location, quality: l.quality, deadline: l.deadline,
      supplier: supplierCode(f), country: f.country, region: f.region, level: f.level || 0,
      bidsCount: bids.filter((b) => b.lotId === l.id).length,
      myBid: mine ? { price: mine.price, quantity: mine.quantity, status: mine.status } : null,
      // мінімальну ціну не показуємо
    };
  });
  res.json({ lots });
});

app.post('/api/market/lots/:id/bids', rateLimit, requireBuyer, (req, res) => {
  if (!req.buyer) return res.status(403).json({ error: t(req, 'needBuyerAccount') });
  const lot = store.find('lots', req.params.id);
  if (!lot || !lotOpen(lot)) return bad(req, res, 'lotClosed');
  const b = req.body || {};
  const price = num(b.price, 1e9);
  const quantity = Math.min(num(b.quantity, 1e7), lot.quantity);
  if (!price || !quantity || quantity < Math.min(lot.minLot || 0, lot.quantity)) return bad(req, res, 'badBid');
  const existing = store.all('bids').find((x) => x.lotId === lot.id && x.buyerId === req.buyer.id);
  const data = { price, quantity, note: str(b.note, 500), status: 'active' };
  const bid = existing && existing.status !== 'selected'
    ? store.update('bids', existing.id, data)
    : existing || store.insert('bids', { lotId: lot.id, buyerId: req.buyer.id, ...data });
  res.status(201).json({ ok: true, bid: { price: bid.price, quantity: bid.quantity, status: bid.status } });
});

app.get('/api/market/my-bids', requireBuyer, (req, res) => {
  if (!req.buyer) return res.json({ bids: [] });
  const farmers = new Map(store.all('farmers').map((f) => [f.id, f]));
  const bids = store.all('bids').filter((b) => b.buyerId === req.buyer.id).map((b) => {
    const lot = store.find('lots', b.lotId);
    const f = lot ? farmers.get(lot.farmerId) : null;
    return {
      price: b.price, quantity: b.quantity, status: b.status,
      lot: lot ? { product: lot.product, quantity: lot.quantity, unit: lot.unit, currency: lot.currency, basis: lot.basis, deadline: lot.deadline, open: lotOpen(lot), supplier: f ? supplierCode(f) : '' } : null,
      // контакты аграрія — только если он выбрал эту ставку
      contacts: b.status === 'selected' && f ? { company: f.company, name: f.contactName, email: f.email, phone: f.phone } : null,
    };
  });
  res.json({ bids });
});

// ---------- заявки покупців (зворотний тендер): максимальна ціна покупця + пропозиції аграріїв ----------
// Максимальну ціну бачить лише покупець. Кілька господарств можуть разом закрити одну заявку.

const farmerLabel = (f) => (f ? supplierCode(f) : '');

app.post('/api/market/rfqs', rateLimit, requireBuyer, (req, res) => {
  if (!req.buyer) return res.status(403).json({ error: t(req, 'needBuyerAccount') });
  const b = req.body || {};
  const deadline = /^\d{4}-\d{2}-\d{2}$/.test(b.deadline || '') ? b.deadline : '';
  const rfq = {
    buyerId: req.buyer.id,
    product: str(b.product, 100),
    category: oneOf(b.category, CATEGORIES, 'other'),
    quantity: num(b.quantity, 1e7),
    unit: oneOf(b.unit, ['t', 'kg', 'l', 'pcs'], 't'),
    minLot: num(b.minLot, 1e7),
    currency: oneOf(b.currency, CURRENCIES, 'USD'),
    maxPrice: num(b.maxPrice, 1e9),
    basis: oneOf(b.basis, BASES, 'FCA'),
    destination: country(b.destination),
    quality: str(b.quality, 1000),
    deadline,
    status: 'open',
  };
  const today = new Date().toISOString().slice(0, 10);
  const maxDeadline = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
  if (!rfq.product || !rfq.quantity || !rfq.maxPrice || !deadline || deadline < today || deadline > maxDeadline) return bad(req, res, 'needLot');
  if (rfq.minLot > rfq.quantity) rfq.minLot = rfq.quantity;
  res.status(201).json(store.insert('rfqs', rfq));
});

app.get('/api/market/my-rfqs', requireBuyer, (req, res) => {
  if (!req.buyer) return res.json({ rfqs: [] });
  const farmers = new Map(store.all('farmers').map((f) => [f.id, f]));
  const rfqs = store.all('rfqs').filter((r) => r.buyerId === req.buyer.id).map((r) => {
    const quotes = store.all('quotes').filter((q) => q.rfqId === r.id);
    return {
      ...r,
      open: lotOpen(r),
      quotes: quotes.sort((a, b) => a.price - b.price).map((q) => {
        const f = farmers.get(q.farmerId);
        return {
          id: q.id, price: q.price, quantity: q.quantity, note: q.note, status: q.status,
          withinMax: q.price <= r.maxPrice,
          farmer: { label: farmerLabel(f), country: f ? f.country : '', region: f ? f.region : '', level: f ? f.level || 0 : 0 },
          contacts: q.status === 'selected' && f ? { company: f.company, name: f.contactName, email: f.email, phone: f.phone } : null,
        };
      }),
      suggestion: allocate(r, quotes, { buyerSide: true }),
    };
  });
  res.json({ rfqs });
});

app.post('/api/market/rfqs/:id/select', rateLimit, requireBuyer, (req, res) => {
  const r = store.find('rfqs', req.params.id);
  if (!r || !req.buyer || r.buyerId !== req.buyer.id) return bad(req, res, 'lotClosed');
  const ids = Array.isArray((req.body || {}).quoteIds) ? req.body.quoteIds : [];
  store.all('quotes').filter((q) => q.rfqId === r.id && ids.includes(q.id) && q.price <= r.maxPrice)
    .forEach((q) => store.update('quotes', q.id, { status: 'selected' }));
  res.json({ ok: true });
});

app.post('/api/market/rfqs/:id/close', rateLimit, requireBuyer, (req, res) => {
  const r = store.find('rfqs', req.params.id);
  if (!r || !req.buyer || r.buyerId !== req.buyer.id) return bad(req, res, 'lotClosed');
  res.json(store.update('rfqs', r.id, { status: 'closed' }));
});

app.get('/api/farm/rfqs', requireFarmer, (req, res) => {
  const buyers = new Map(store.all('buyers').filter((b) => b.status === 'active').map((b) => [b.id, b]));
  const quotes = store.all('quotes');
  const mineOf = (r) => quotes.find((q) => q.rfqId === r.id && q.farmerId === req.farmer.id);
  const rfqs = store.all('rfqs').filter((r) => buyers.has(r.buyerId) && (lotOpen(r) || mineOf(r))).map((r) => {
    const buyer = buyers.get(r.buyerId);
    const mine = mineOf(r);
    return {
      open: lotOpen(r),
      id: r.id, product: r.product, category: r.category, quantity: r.quantity, unit: r.unit, minLot: r.minLot,
      currency: r.currency, basis: r.basis, destination: r.destination, quality: r.quality, deadline: r.deadline,
      buyer: { label: buyerLabel(buyer), country: buyer.country, type: buyer.buyerType },
      quotesCount: quotes.filter((q) => q.rfqId === r.id).length,
      myQuote: mine ? { price: mine.price, quantity: mine.quantity, status: mine.status } : null,
      contacts: mine && mine.status === 'selected' ? { company: buyer.company, name: buyer.name, email: buyer.email, phone: buyer.phone } : null,
      // максимальну ціну не показуємо
    };
  });
  res.json({ rfqs });
});

app.post('/api/farm/rfqs/:id/quotes', rateLimit, requireFarmer, (req, res) => {
  const r = store.find('rfqs', req.params.id);
  if (!r || !lotOpen(r)) return bad(req, res, 'lotClosed');
  const b = req.body || {};
  const price = num(b.price, 1e9);
  const quantity = Math.min(num(b.quantity, 1e7), r.quantity);
  if (!price || !quantity || quantity < Math.min(r.minLot || 0, r.quantity)) return bad(req, res, 'badBid');
  const existing = store.all('quotes').find((q) => q.rfqId === r.id && q.farmerId === req.farmer.id);
  const data = { price, quantity, note: str(b.note, 500), status: 'active' };
  const q = existing && existing.status !== 'selected'
    ? store.update('quotes', existing.id, data)
    : existing || store.insert('quotes', { rfqId: r.id, farmerId: req.farmer.id, ...data });
  res.status(201).json({ ok: true, quote: { price: q.price, quantity: q.quantity, status: q.status } });
});

// ---------- регистрация покупателя: доступ к каталогу сразу ----------

app.post('/api/buyers', rateLimit, (req, res) => {
  const b = req.body || {};
  const buyer = {
    company: str(b.company, 150),
    name: str(b.name, 100),
    email: str(b.email, 150),
    phone: str(b.phone, 40),
    country: country(b.country),
    buyerType: oneOf(b.buyerType, ['importer', 'processor', 'trader', 'retail', 'brand', 'other'], 'other'),
    interests: str(b.interests, 500),
    lang: oneOf(b.lang, ['uk', 'en'], 'uk'),
    source: source(b.source),
    consent: b.consent === true,
    consentAt: new Date().toISOString(),
    accessCode: 'B-' + crypto.randomBytes(5).toString('hex').toUpperCase(),
    status: 'active',
  };
  if (!buyer.company || !buyer.name) return bad(req, res, 'needBuyer');
  if (!EMAIL_RE.test(buyer.email)) return bad(req, res, 'badEmail');
  if (!buyer.country) return bad(req, res, 'needCountry');
  if (!buyer.consent) return bad(req, res, 'needConsent');
  store.insert('buyers', buyer);
  res.status(201).json({ ok: true, accessCode: buyer.accessCode });
});

// ---------- closed marketplace (по коду доступа) ----------

app.get('/api/market/offers', requireBuyer, (req, res) => {
  const verified = new Map(
    store.all('farmers').filter((f) => f.status === 'active').map((f) => [f.id, f]),
  );
  const offers = store.all('offers')
    .filter((o) => verified.has(o.farmerId))
    .map((o) => {
      const f = verified.get(o.farmerId);
      return {
        id: o.id,
        product: o.product,
        category: o.category,
        volume: o.volume,
        unit: o.unit,
        season: o.season,
        packaged: o.packaged,
        supplier: supplierCode(f),
        country: f.country,
        region: f.region,
        certifications: f.certifications,
        exportExperience: f.exportExperience,
        level: f.level || 0,
      };
    });
  res.json({ offers });
});

app.post('/api/market/requests', rateLimit, requireBuyer, (req, res) => {
  const b = req.body || {};
  const offer = store.find('offers', str(b.offerId, 60));
  if (!offer) return bad(req, res, 'noOffer');
  const request = {
    offerId: offer.id,
    farmerId: offer.farmerId,
    buyerName: str(b.buyerName, 100),
    buyerCompany: str(b.buyerCompany, 150),
    buyerEmail: str(b.buyerEmail, 150),
    quantity: str(b.quantity, 60),
    destination: str(b.destination, 100),
    message: str(b.message, 2000),
    inviteCode: req.inviteCode,
    buyerId: req.buyer ? req.buyer.id : null,
    status: 'new',
  };
  if (!request.buyerName || !request.buyerCompany) return bad(req, res, 'needBuyer');
  if (!EMAIL_RE.test(request.buyerEmail)) return bad(req, res, 'badEmail');
  store.insert('requests', request);
  res.status(201).json({ ok: true });
});

// ---------- admin ----------

app.get('/api/admin/overview', requireAdmin, (req, res) => {
  res.json({
    leads: store.all('leads'),
    farmers: store.all('farmers').map((f) => ({ ...f, supplierCode: supplierCode(f) })),
    offers: store.all('offers'),
    requests: store.all('requests'),
    calcs: store.all('calcs'),
    waitlist: store.all('waitlist'),
    buyers: store.all('buyers'),
    lots: store.all('lots'),
    bids: store.all('bids'),
    rfqs: store.all('rfqs'),
    quotes: store.all('quotes'),
  });
});

app.patch('/api/admin/:collection/:id', requireAdmin, (req, res) => {
  const statuses = {
    farmers: ['active', 'hidden'],
    buyers: ['active', 'blocked'],
    lots: ['open', 'closed', 'cancelled'],
    rfqs: ['open', 'closed', 'cancelled'],
    leads: ['new', 'in_progress', 'won', 'lost'],
    requests: ['new', 'in_progress', 'deal', 'lost'],
    calcs: ['new', 'contacted', 'client', 'lost'],
    waitlist: ['new', 'contacted', 'client', 'lost'],
  };
  const allowed = statuses[req.params.collection];
  if (!allowed) return res.status(404).json({ error: 'Not found' });
  const body = req.body || {};
  const patch = {};
  if (body.status !== undefined) {
    if (!allowed.includes(body.status)) return bad(req, res, 'badStatus');
    patch.status = body.status;
  }
  // уровень проверки аграрія (0–3)
  if (req.params.collection === 'farmers' && body.level !== undefined) {
    const lvl = Number(body.level);
    if (![0, 1, 2, 3].includes(lvl)) return bad(req, res, 'badStatus');
    patch.level = lvl;
  }
  if (!Object.keys(patch).length) return bad(req, res, 'badStatus');
  const row = store.update(req.params.collection, req.params.id, patch);
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json(row);
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  if (!ADMIN_TOKEN) console.warn('ADMIN_TOKEN не задан — админка отключена');
  if (!INVITE_CODES.length) console.warn('BUYER_INVITE_CODES не заданы — закрытый маркетплейс недоступен');
});
