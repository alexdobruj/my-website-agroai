// Кабінет аграрія (/farm, /en/farm): тендери з мінімальною ціною та відповіді на заявки покупців.
(() => {
  const TX = {
    uk: {
      loadErr: 'Помилка завантаження', created: 'Тендер опубліковано. Покупці вже бачать його в каталозі.',
      noLots: 'У вас ще немає тендерів.', noRfqs: 'Зараз немає відкритих заявок покупців.',
      bids: 'Ставки', noBids: 'Ставок ще немає.', price: 'Ціна', qty: 'Обсяг', buyer: 'Покупець', status: 'Статус',
      below: 'нижче вашої мінімальної ціни', suggested: 'рекомендовано', selected: 'обрано',
      suggest: (s, cur) => `Рекомендований розподіл: ${s.total} з обсягу, середня ціна ${s.avgPrice} ${cur}${s.left ? `, не вистачає ${s.left}` : ''}.`,
      select: 'Обрати позначені ставки й обмінятися контактами', pick: 'Обрати ставку', pickSome: 'Позначте хоча б одну ставку.',
      confirm: 'Покупці позначених ставок побачать ваші контакти, а ви — їхні. Продовжити?', close: 'Закрити тендер', closed: 'закрито', until: 'до', ended: 'прийом ставок завершено — оберіть ставки або закрийте тендер',
      minPrice: 'ваша мінімальна ціна', contacts: 'Контакти покупця', changeMin: 'Змінити мінімальну ціну', save: 'Зберегти',
      allBelow: (max, cur) => `Усі ставки нижчі за ваш мінімум. Найвища — ${max} ${cur}. Можна знизити мінімальну ціну або закрити тендер.`, reply: 'Запропонувати', yourQuote: 'Ваша пропозиція',
      quoteSent: 'Пропозицію надіслано. Покупець побачить її разом з іншими.', bidsCount: (n) => `пропозицій: ${n}`,
      calcHint: 'З вашого розрахунку в калькуляторі (беззбиткова ціна + 10%):', use: 'Використати',
      types: { importer: 'імпортер', processor: 'переробник', trader: 'трейдер', retail: 'рітейл', brand: 'бренд', other: 'інше' },
      crops: { wheat: 'Пшениця', corn: 'Кукурудза', sunflower: 'Соняшник', rapeseed: 'Ріпак', soy: 'Соя', barley: 'Ячмінь', other: 'Інша культура' },
    },
    en: {
      loadErr: 'Could not load', created: 'Tender published. Buyers can already see it.',
      noLots: 'You have no tenders yet.', noRfqs: 'There are no open buyer requests right now.',
      bids: 'Bids', noBids: 'No bids yet.', price: 'Price', qty: 'Volume', buyer: 'Buyer', status: 'Status',
      below: 'below your minimum price', suggested: 'suggested', selected: 'selected',
      suggest: (s, cur) => `Suggested allocation: ${s.total} of the volume, average price ${s.avgPrice} ${cur}${s.left ? `, ${s.left} still open` : ''}.`,
      select: 'Select checked bids and exchange contacts', pick: 'Select bid', pickSome: 'Check at least one bid.',
      confirm: 'The buyers of the checked bids will see your contacts and you will see theirs. Continue?', close: 'Close tender', closed: 'closed', until: 'until', ended: 'bidding has ended — select bids or close the tender',
      minPrice: 'your minimum price', contacts: 'Buyer contacts', changeMin: 'Change minimum price', save: 'Save',
      allBelow: (max, cur) => `All bids are below your minimum. The highest is ${max} ${cur}. You can lower your minimum price or close the tender.`, reply: 'Make an offer', yourQuote: 'Your offer',
      quoteSent: 'Offer sent. The buyer will see it alongside others.', bidsCount: (n) => `offers: ${n}`,
      calcHint: 'From your calculator result (break-even price + 10%):', use: 'Use',
      types: { importer: 'importer', processor: 'processor', trader: 'trader', retail: 'retail', brand: 'brand', other: 'other' },
      crops: { wheat: 'Wheat', corn: 'Corn', sunflower: 'Sunflower', rapeseed: 'Rapeseed', soy: 'Soy', barley: 'Barley', other: 'Other crop' },
    },
  }[LANG];

  const KEY = 'ach-farmer';
  let code = '';
  try { code = localStorage.getItem(KEY) || ''; } catch (e) {}
  const $ = (id) => document.getElementById(id);
  const H = () => ({ 'X-Farmer-Code': code, 'X-Lang': LANG });
  async function get(url) {
    const res = await fetch(url, { headers: H() });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || TX.loadErr);
    return body;
  }
  const unit = (u) => LABELS.unit[u] || u;

  // срок тендера по умолчанию — через 7 дней
  const d = $('l-deadline');
  d.min = new Date().toISOString().slice(0, 10);
  d.max = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
  d.value = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);

  // подсказка минимальной цены из калькулятора (тот же браузер)
  try {
    const calc = JSON.parse(localStorage.getItem('agroai-calc') || 'null');
    if (calc && calc.crops && calc.crops.length) {
      const items = calc.crops.filter((c) => c.yield > 0).map((c) => {
        const cost = Object.values(c.costs || {}).reduce((s, v) => s + (Number(v) || 0), 0);
        return { crop: c.crop, price: Math.round((cost / c.yield) * 1.1) };
      });
      if (items.length) {
        $('calc-hint').replaceChildren(el('span', { class: 'muted' }, TX.calcHint, ' '),
          ...items.map((it) => el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => {
            $('l-reserve').value = it.price;
            $('l-currency').value = 'UAH';
          } }, `${TX.crops[it.crop] || it.crop}: ${it.price.toLocaleString(LANG)} UAH — ${TX.use}`)));
        $('calc-hint').hidden = false;
      }
    }
  } catch (e) { /* калькулятор не использовался */ }

  // Галочка стоит на рекомендованных ставках, но аграрий может выбрать любые не ниже своего минимума.
  function bidRow(lot, b, suggested) {
    const canPick = lot.status === 'open' && b.aboveReserve && b.status !== 'selected';
    const pick = canPick ? el('input', { type: 'checkbox', 'data-bid': b.id, 'aria-label': TX.pick }) : '';
    if (canPick && suggested.has(b.id)) pick.checked = true;
    const tag = !b.aboveReserve ? el('span', { class: 'level' }, TX.below)
      : b.status === 'selected' ? el('span', { class: 'level level-3' }, TX.selected)
        : suggested.has(b.id) ? el('span', { class: 'level level-1' }, `${TX.suggested}: ${suggested.get(b.id)} ${unit(lot.unit)}`) : '';
    return el('tr', {},
      el('td', {}, pick),
      el('td', {}, el('b', {}, `${b.price} ${lot.currency}`)),
      el('td', {}, `${b.quantity} ${unit(lot.unit)}`),
      el('td', {}, `${b.buyer.label} · ${countryName(b.buyer.country)} · ${TX.types[b.buyer.type] || ''}`, b.note ? el('div', { class: 'muted' }, b.note) : ''),
      el('td', {}, tag, b.contacts ? el('div', { class: 'contacts' }, `${b.contacts.company}, ${b.contacts.name}, ${b.contacts.email} ${b.contacts.phone || ''}`) : ''));
  }

  function reserveForm(lot) {
    const input = el('input', { type: 'number', min: '0', step: 'any', required: '', 'aria-label': TX.changeMin });
    input.value = lot.reservePrice;
    const form = el('form', { class: 'quote-form' }, input, el('span', { class: 'muted', style: 'align-self:center' }, lot.currency),
      el('button', { class: 'btn btn-ghost btn-sm', type: 'submit' }, TX.save));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      act(`/api/farm/lots/${lot.id}/reserve`, { reservePrice: input.value });
    });
    return el('details', { class: 'costs', style: 'margin-top:12px' }, el('summary', {}, TX.changeMin), form);
  }

  function renderLots(lots) {
    if (!lots.length) return $('lots').replaceChildren(el('p', { class: 'muted' }, TX.noLots));
    $('lots').replaceChildren(...lots.slice().reverse().map((lot) => {
      const suggested = new Map(lot.suggestion.rows.map((r) => [r.id, r.quantity]));
      const tbody = el('tbody', {}, lot.bids.map((b) => bidRow(lot, b, suggested)));
      const pickable = lot.status === 'open' && lot.bids.some((b) => b.aboveReserve && b.status !== 'selected');
      const choose = () => {
        const bidIds = [...tbody.querySelectorAll('input[data-bid]:checked')].map((i) => i.dataset.bid);
        if (!bidIds.length) return alert(TX.pickSome);
        // раскрытие контактов — только после явного подтверждения
        if (confirm(TX.confirm)) act(`/api/farm/lots/${lot.id}/select`, { bidIds });
      };
      const actions = lot.status === 'open' ? el('div', { class: 'btn-row' },
        pickable ? el('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: choose }, TX.select) : '',
        el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => act(`/api/farm/lots/${lot.id}/close`, {}) }, TX.close)) : '';
      return el('div', { class: 'card lot' },
        el('h3', {}, `${lot.product} · ${lot.quantity} ${unit(lot.unit)} · ${lot.basis}`),
        el('p', { class: 'muted' }, `${TX.minPrice}: ${lot.reservePrice} ${lot.currency} · ${lot.open ? `${TX.until} ${lot.deadline}` : lot.status === 'open' ? TX.ended : TX.closed}`),
        lot.bids.length ? el('div', { class: 'table-wrap' }, el('table', {},
          el('thead', {}, el('tr', {}, ['', TX.price, TX.qty, TX.buyer, TX.status].map((h) => el('th', {}, h)))),
          tbody)) : el('p', { class: 'muted' }, TX.noBids),
        lot.suggestion.rows.length ? el('p', {}, TX.suggest(lot.suggestion, lot.currency)) : '',
        lot.status === 'open' && lot.bids.length && !lot.bids.some((b) => b.aboveReserve)
          ? el('p', { class: 'form-msg err', style: 'display:block' }, TX.allBelow(Math.max(...lot.bids.map((b) => b.price)), lot.currency)) : '',
        actions,
        lot.status === 'open' ? reserveForm(lot) : '');
    }));
  }

  function renderRfqs(rfqs) {
    if (!rfqs.length) return $('rfqs').replaceChildren(el('p', { class: 'muted' }, TX.noRfqs));
    $('rfqs').replaceChildren(...rfqs.map((r) => {
      const form = el('form', { class: 'quote-form' },
        el('input', { name: 'price', type: 'number', min: '0', step: 'any', required: '', placeholder: `${TX.price}, ${r.currency}/${unit(r.unit)}` }),
        el('input', { name: 'quantity', type: 'number', min: String(r.minLot || 0), max: String(r.quantity), step: 'any', required: '', placeholder: `${TX.qty}, ${unit(r.unit)}` }),
        el('button', { class: 'btn btn-primary btn-sm', type: 'submit' }, r.myQuote ? TX.yourQuote + ' ✓' : TX.reply),
        el('div', { class: 'form-msg' }));
      if (r.myQuote) { form.price.value = r.myQuote.price; form.quantity.value = r.myQuote.quantity; }
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await postJSON(`/api/farm/rfqs/${r.id}/quotes`, { price: form.price.value, quantity: form.quantity.value }, H());
          showMsg(form.querySelector('.form-msg'), TX.quoteSent, true);
          track('farmer_quote');
        } catch (err) { showMsg(form.querySelector('.form-msg'), err.message, false); }
      });
      return el('div', { class: 'card lot' },
        el('h3', {}, `${r.product} · ${r.quantity} ${unit(r.unit)} · ${r.basis} → ${countryName(r.destination) || '—'}`),
        el('p', { class: 'muted' }, `${r.buyer.label} · ${countryName(r.buyer.country)} · ${TX.types[r.buyer.type] || ''} · ${TX.until} ${r.deadline} · ${TX.bidsCount(r.quotesCount)}`,
          r.minLot ? ` · min ${r.minLot} ${unit(r.unit)}` : ''),
        r.quality ? el('p', {}, r.quality) : '',
        r.contacts ? el('div', { class: 'contacts' }, `${TX.contacts}: ${r.contacts.company}, ${r.contacts.name}, ${r.contacts.email} ${r.contacts.phone || ''}`)
          : r.open ? form : el('p', { class: 'muted' }, `${TX.yourQuote}: ${r.myQuote.price} ${r.currency} × ${r.myQuote.quantity} ${unit(r.unit)} · ${TX.closed}`));
    }));
  }

  async function act(url, body) {
    try { await postJSON(url, body, H()); await load(); } catch (err) { alert(err.message); }
  }

  async function load() {
    const me = await get('/api/farm/me');
    const rf = await get('/api/farm/rfqs');
    $('who').textContent = `${me.farmer.company} · ${me.farmer.supplier} · ${countryName(me.farmer.country)}`;
    renderLots(me.lots);
    renderRfqs(rf.rfqs);
    $('login-box').hidden = true;
    $('cabinet').hidden = false;
  }

  $('login').addEventListener('submit', async (e) => {
    e.preventDefault();
    code = $('code').value.trim();
    try {
      await load();
      try { localStorage.setItem(KEY, code); } catch (err) {}
    } catch (err) { showMsg($('login').querySelector('.form-msg'), err.message, false); }
  });

  $('lot-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const msg = form.querySelector('.form-msg');
    try {
      await postJSON('/api/farm/lots', Object.fromEntries(new FormData(form)), H());
      track('farmer_tender');
      showMsg(msg, TX.created, true);
      form.reset();
      d.value = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
      await load();
    } catch (err) { showMsg(msg, err.message, false); }
  });

  $('logout').addEventListener('click', () => {
    try { localStorage.removeItem(KEY); } catch (err) {}
    location.reload();
  });

  // код из ссылки после регистрации: /farm#F-XXXX
  if (location.hash.startsWith('#F-')) {
    code = location.hash.slice(1);
    try { localStorage.setItem(KEY, code); } catch (e) {}
    history.replaceState(null, '', location.pathname);
  }
  if (code) load().catch(() => {});
})();
