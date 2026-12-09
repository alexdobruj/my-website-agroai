// Каталог для покупателей (/market, /en/market): саморегистрация → личный код → каталог.
(() => {
  const TEXT = {
    uk: {
      allCats: 'Усі категорії', allCountries: 'Усі країни', request: 'Запитати', requestTitle: 'Запит',
      loadError: 'Помилка завантаження',
      sent: 'Запит надіслано. Ми передамо його постачальнику; якщо він погодиться — обміняємо контакти.',
      code: (c) => `Ваш код доступу: ${c} — збережіть його, щоб входити з інших пристроїв.`,
      levels: ['Дані від аграрія', 'Контакт підтверджено', 'Є в держреєстрі', 'Документи переглянуто'],
    },
    en: {
      allCats: 'All categories', allCountries: 'All countries', request: 'Request', requestTitle: 'Request',
      loadError: 'Could not load offers',
      sent: 'Request sent. We will pass it to the supplier; if they accept, we will exchange contacts.',
      code: (c) => `Your access code: ${c} — keep it to sign in from other devices.`,
      levels: ['Self-reported', 'Contact confirmed', 'In public registry', 'Documents reviewed'],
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
  }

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
