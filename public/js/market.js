// Каталог для покупателей (/market, /en/market): саморегистрация → личный код → каталог.
(() => {
  const TEXT = {
    uk: {
      allCats: 'Усі категорії', allCountries: 'Усі країни', request: 'Запитати', requestTitle: 'Запит',
      loadError: 'Помилка завантаження',
      sent: 'Запит надіслано. Ми передамо його постачальнику; якщо він погодиться — обміняємо контакти.',
      code: (c) => `Ваш код доступу: ${c} — збережіть його, щоб входити з інших пристроїв.`,
      levels: ['Дані від аграрія', 'Контакт підтверджено', 'Є в держреєстрі', 'Документи переглянуто'],
      noLots: 'Зараз немає відкритих тендерів.', noRfqs: 'У вас ще немає заявок.', noBids: 'Ви ще не робили ставок.',
      price: 'Ціна', qty: 'Обсяг', farm: 'Господарство', status: 'Статус', until: 'до', bid: 'Зробити ставку', yourBid: 'Ваша ставка',
      bidSent: 'Ставку надіслано. Аграрій побачить її разом з іншими.', bidsCount: (n) => `ставок: ${n}`,
      rfqCreated: 'Заявку опубліковано. Аграрії вже бачать її.', noQuotes: 'Пропозицій ще немає.',
      ended: 'прийом пропозицій завершено — оберіть пропозиції або закрийте заявку', above: 'вище вашої максимальної ціни', suggested: 'рекомендовано', selected: 'обрано', active: 'на розгляді', closed: 'закрито',
      suggest: (s, cur) => `Рекомендований розподіл: ${s.total} з обсягу, середня ціна ${s.avgPrice} ${cur}${s.left ? `, не вистачає ${s.left}` : ''}.`,
      select: 'Обрати позначені пропозиції й обмінятися контактами', close: 'Закрити заявку', pick: 'Обрати пропозицію', pickSome: 'Позначте хоча б одну пропозицію.',
      confirm: 'Господарства позначених пропозицій побачать ваші контакти, а ви — їхні. Продовжити?', maxPrice: 'ваша максимальна ціна',
      contacts: 'Контакти', minLot: 'мін. партія',
    },
    en: {
      allCats: 'All categories', allCountries: 'All countries', request: 'Request', requestTitle: 'Request',
      loadError: 'Could not load offers',
      sent: 'Request sent. We will pass it to the supplier; if they accept, we will exchange contacts.',
      code: (c) => `Your access code: ${c} — keep it to sign in from other devices.`,
      levels: ['Self-reported', 'Contact confirmed', 'In public registry', 'Documents reviewed'],
      noLots: 'There are no open tenders right now.', noRfqs: 'You have no requests yet.', noBids: 'You have not placed any bids yet.',
      price: 'Price', qty: 'Volume', farm: 'Farm', status: 'Status', until: 'until', bid: 'Place bid', yourBid: 'Your bid',
      bidSent: 'Bid sent. The grower will see it alongside others.', bidsCount: (n) => `bids: ${n}`,
      rfqCreated: 'Request published. Growers can already see it.', noQuotes: 'No offers yet.',
      ended: 'offers are no longer accepted — select offers or close the request', above: 'above your maximum price', suggested: 'suggested', selected: 'selected', active: 'pending', closed: 'closed',
      suggest: (s, cur) => `Suggested allocation: ${s.total} of the volume, average price ${s.avgPrice} ${cur}${s.left ? `, ${s.left} still open` : ''}.`,
      select: 'Select checked offers and exchange contacts', close: 'Close request', pick: 'Select offer', pickSome: 'Check at least one offer.',
      confirm: 'The farms of the checked offers will see your contacts and you will see theirs. Continue?', maxPrice: 'your maximum price',
      contacts: 'Contacts', minLot: 'min lot',
    },
  }[LANG];

  const KEY = 'ach-buyer';
  let session = {};
  try { session = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  let offers = [];
  let currentOffer = null;
  const $ = (id) => document.getElementById(id);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(session)); } catch (e) {} };

  async function loadOffers() {
    const res = await fetch('/api/market/offers', { headers: { 'X-Invite-Code': session.code || '', 'X-Lang': LANG } });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || TEXT.loadError);
    offers = body.offers;
    fillFilters();
    render();
    $('access').hidden = true;
    $('catalog').hidden = false;
    loadMarket().catch(() => {});
  }

  // ---------- тендери аграріїв, мої заявки, мої ставки ----------
  const H = () => ({ 'X-Invite-Code': session.code || '', 'X-Lang': LANG });
  const getJ = (url) => fetch(url, { headers: H() }).then((r) => r.json());
  const u = (x) => LABELS.unit[x] || x;
  const contactsBox = (c) => el('div', { class: 'contacts' }, `${TEXT.contacts}: ${c.company}, ${c.name}, ${c.email} ${c.phone || ''}`);

  function renderLots(lots) {
    if (!lots.length) return $('lots').replaceChildren(el('p', { class: 'muted' }, TEXT.noLots));
    $('lots').replaceChildren(...lots.map((l) => {
      const form = el('form', { class: 'quote-form' },
        el('input', { name: 'price', type: 'number', min: '0', step: 'any', required: '', placeholder: `${TEXT.price}, ${l.currency}/${u(l.unit)}` }),
        el('input', { name: 'quantity', type: 'number', min: String(l.minLot || 0), max: String(l.quantity), step: 'any', required: '', placeholder: `${TEXT.qty}, ${u(l.unit)}` }),
        el('button', { class: 'btn btn-primary btn-sm', type: 'submit' }, l.myBid ? TEXT.yourBid + ' ✓' : TEXT.bid),
        el('div', { class: 'form-msg' }));
      if (l.myBid) { form.price.value = l.myBid.price; form.quantity.value = l.myBid.quantity; }
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await postJSON(`/api/market/lots/${l.id}/bids`, { price: form.price.value, quantity: form.quantity.value }, H());
          track('buyer_bid');
          showMsg(form.querySelector('.form-msg'), TEXT.bidSent, true);
        } catch (err) { showMsg(form.querySelector('.form-msg'), err.message, false); }
      });
      return el('div', { class: 'card lot' },
        el('h3', {}, `${l.product} · ${l.quantity} ${u(l.unit)} · ${l.basis}`),
        el('p', { class: 'muted' }, `${l.supplier} · ${place(l)} · ${TEXT.until} ${l.deadline} · ${TEXT.bidsCount(l.bidsCount)}`,
          l.minLot ? ` · ${TEXT.minLot} ${l.minLot} ${u(l.unit)}` : ''),
        el('span', { class: 'level level-' + l.level }, l.level ? `L${l.level} · ${TEXT.levels[l.level]}` : TEXT.levels[0]),
        l.location ? el('p', {}, l.location) : '', l.quality ? el('p', {}, l.quality) : '',
        l.myBid && l.myBid.status === 'selected' ? el('p', {}, el('b', {}, TEXT.selected)) : form);
    }));
  }

  function renderRfqs(rfqs) {
    if (!rfqs.length) return $('my-rfqs').replaceChildren(el('p', { class: 'muted' }, TEXT.noRfqs));
    $('my-rfqs').replaceChildren(...rfqs.slice().reverse().map((r) => {
      const suggested = new Map(r.suggestion.rows.map((x) => [x.id, x.quantity]));
      const canPick = (q) => r.status === 'open' && q.withinMax && q.status !== 'selected';
      const tag = (q) => (!q.withinMax ? el('span', { class: 'level' }, TEXT.above)
        : q.status === 'selected' ? el('span', { class: 'level level-3' }, TEXT.selected)
          : suggested.has(q.id) ? el('span', { class: 'level level-1' }, `${TEXT.suggested}: ${suggested.get(q.id)} ${u(r.unit)}`) : '');
      const tbody = el('tbody', {}, r.quotes.map((q) => {
        const pick = canPick(q) ? el('input', { type: 'checkbox', 'data-quote': q.id, 'aria-label': TEXT.pick }) : '';
        if (pick && suggested.has(q.id)) pick.checked = true;
        return el('tr', {},
          el('td', {}, pick),
          el('td', {}, el('b', {}, `${q.price} ${r.currency}`)),
          el('td', {}, `${q.quantity} ${u(r.unit)}`),
          el('td', {}, `${q.farmer.label} · ${countryName(q.farmer.country)}`, el('div', {}, el('span', { class: 'level level-' + q.farmer.level }, q.farmer.level ? `L${q.farmer.level}` : TEXT.levels[0]))),
          el('td', {}, tag(q), q.contacts ? contactsBox(q.contacts) : ''));
      }));
      const choose = () => {
        const quoteIds = [...tbody.querySelectorAll('input[data-quote]:checked')].map((i) => i.dataset.quote);
        if (!quoteIds.length) return alert(TEXT.pickSome);
        if (confirm(TEXT.confirm)) act(`/api/market/rfqs/${r.id}/select`, { quoteIds });
      };
      return el('div', { class: 'card lot' },
        el('h3', {}, `${r.product} · ${r.quantity} ${u(r.unit)} · ${r.basis} → ${countryName(r.destination) || '—'}`),
        el('p', { class: 'muted' }, `${TEXT.maxPrice}: ${r.maxPrice} ${r.currency} · ${r.open ? `${TEXT.until} ${r.deadline}` : r.status === 'open' ? TEXT.ended : TEXT.closed}`),
        r.quotes.length ? el('div', { class: 'table-wrap' }, el('table', {},
          el('thead', {}, el('tr', {}, ['', TEXT.price, TEXT.qty, TEXT.farm, TEXT.status].map((h) => el('th', {}, h)))),
          tbody)) : el('p', { class: 'muted' }, TEXT.noQuotes),
        r.suggestion.rows.length ? el('p', {}, TEXT.suggest(r.suggestion, r.currency)) : '',
        r.status === 'open' ? el('div', { class: 'btn-row' },
          r.quotes.some(canPick) ? el('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: choose }, TEXT.select) : '',
          el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => act(`/api/market/rfqs/${r.id}/close`, {}) }, TEXT.close)) : '');
    }));
  }

  function renderBids(bids) {
    if (!bids.length) return $('my-bids').replaceChildren(el('p', { class: 'muted' }, TEXT.noBids));
    $('my-bids').replaceChildren(...bids.filter((b) => b.lot).map((b) => el('div', { class: 'card lot' },
      el('h3', {}, `${b.lot.product} · ${b.lot.supplier}`),
      el('p', {}, `${TEXT.yourBid}: ${b.price} ${b.lot.currency} × ${b.quantity} ${u(b.lot.unit)} · ${b.lot.basis}`),
      el('span', { class: 'level' + (b.status === 'selected' ? ' level-3' : '') }, b.status === 'selected' ? TEXT.selected : b.lot.open ? TEXT.active : TEXT.closed),
      b.contacts ? contactsBox(b.contacts) : '')));
  }

  async function act(url, body) {
    try { await postJSON(url, body, H()); await loadMarket(); } catch (err) { alert(err.message); }
  }

  async function loadMarket() {
    const [lots, rfqs, bids] = await Promise.all([getJ('/api/market/lots'), getJ('/api/market/my-rfqs'), getJ('/api/market/my-bids')]);
    renderLots(lots.lots || []);
    renderRfqs(rfqs.rfqs || []);
    renderBids(bids.bids || []);
  }

  document.querySelectorAll('#mtabs button').forEach((btn) => btn.addEventListener('click', () => {
    document.querySelectorAll('#mtabs button').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== btn.dataset.tab; });
  }));

  const qd = $('q-deadline');
  qd.min = new Date().toISOString().slice(0, 10);
  qd.max = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
  qd.value = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  $('rfq-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const msg = form.querySelector('.form-msg');
    try {
      await postJSON('/api/market/rfqs', Object.fromEntries(new FormData(form)), H());
      track('buyer_rfq');
      showMsg(msg, TEXT.rfqCreated, true);
      form.reset();
      qd.value = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
      await loadMarket();
    } catch (err) { showMsg(msg, err.message, false); }
  });

  function fillFilters() {
    const cats = [...new Set(offers.map((o) => o.category))];
    const countries = [...new Set(offers.map((o) => o.country).filter(Boolean))]
      .sort((a, b) => countryName(a).localeCompare(countryName(b), LANG));
    $('cat').replaceChildren(el('option', { value: '' }, TEXT.allCats),
      ...cats.map((c) => el('option', { value: c }, LABELS.category[c] || c)));
    $('country').replaceChildren(el('option', { value: '' }, TEXT.allCountries),
      ...countries.map((c) => el('option', { value: c }, countryName(c))));
  }

  const place = (o) => [countryName(o.country), o.country === 'UA' ? LABELS.region[o.region] : o.region].filter(Boolean).join(', ');

  function render() {
    const q = $('q').value.trim().toLowerCase();
    const cat = $('cat').value;
    const country = $('country').value;
    const list = offers.filter((o) =>
      (!q || o.product.toLowerCase().includes(q)) && (!cat || o.category === cat) && (!country || o.country === country));
    $('rows').replaceChildren(...list.map((o) => el('tr', {},
      el('td', {}, el('b', {}, o.product)),
      el('td', {}, LABELS.category[o.category] || o.category),
      el('td', {}, o.volume ? `${o.volume} ${LABELS.unit[o.unit] || o.unit}` : '—'),
      el('td', {}, o.season || '—'),
      el('td', {}, el('span', { class: 'tag' }, o.supplier), el('div', { class: 'muted' }, LABELS.exportExperience[o.exportExperience] || '')),
      el('td', {}, place(o) || '—'),
      el('td', {}, o.certifications.length ? o.certifications.map((c) => el('span', { class: 'tag tag--wheat' }, LABELS.cert[c] || c)) : '—'),
      el('td', {}, el('span', { class: 'level level-' + o.level }, o.level ? `L${o.level} · ${TEXT.levels[o.level]}` : TEXT.levels[0])),
      el('td', {}, el('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => openRequest(o) }, TEXT.request)),
    )));
    $('empty').hidden = list.length > 0;
  }

  function openRequest(o) {
    currentOffer = o;
    $('req-title').textContent = `${TEXT.requestTitle}: ${o.product} (${o.supplier})`;
    const form = $('request-form');
    form.querySelector('.form-msg').className = 'form-msg';
    // подставляем данные из профиля покупателя
    if (session.profile) {
      form.buyerName.value ||= session.profile.name || '';
      form.buyerCompany.value ||= session.profile.company || '';
      form.buyerEmail.value ||= session.profile.email || '';
    }
    $('modal').classList.add('open');
  }

  function showCode() {
    if (!session.code || !session.fresh) return;
    $('code-note').textContent = TEXT.code(session.code);
    $('code-note').hidden = false;
    session.fresh = false;
    save();
  }

  $('register').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    const msg = form.querySelector('.form-msg');
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      const profile = {
        company: fd.get('company'), name: fd.get('name'), email: fd.get('email'), phone: fd.get('phone'),
        country: fd.get('country'), buyerType: fd.get('buyerType'), interests: fd.get('interests'),
      };
      const data = await postJSON('/api/buyers', { ...profile, consent: fd.get('consent') === 'on', lang: LANG });
      session = { code: data.accessCode, profile, fresh: true };
      save();
      track('buyer_register');
      await loadOffers();
      showCode();
    } catch (err) {
      showMsg(msg, err.message, false);
    } finally {
      btn.disabled = false;
    }
  });

  $('login').addEventListener('submit', async (e) => {
    e.preventDefault();
    session = { code: $('invite').value.trim() };
    try {
      await loadOffers();
      save();
    } catch (err) {
      showMsg($('login').querySelector('.form-msg'), err.message, false);
    }
  });

  $('close-modal').addEventListener('click', () => $('modal').classList.remove('open'));
  ['q', 'cat', 'country'].forEach((id) => $(id).addEventListener('input', render));
  $('logout').addEventListener('click', () => {
    try { localStorage.removeItem(KEY); } catch (err) {}
    location.reload();
  });

  $('request-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const msg = form.querySelector('.form-msg');
    try {
      await postJSON('/api/market/requests',
        { offerId: currentOffer.id, ...Object.fromEntries(new FormData(form)) },
        { 'X-Invite-Code': session.code || '' });
      track('buyer_request');
      form.reset();
      showMsg(msg, TEXT.sent, true);
    } catch (err) {
      showMsg(msg, err.message, false);
    }
  });

  if (session.code) loadOffers().then(showCode).catch(() => {});
})();
