// Безкоштовний калькулятор рентабельності культур (/calculator).
// Рахує все в браузері; дані на сервер ідуть лише коли людина сама просить порівняння.
(() => {
  // Орієнтовні значення для старту (грн/т, т/га, грн/га). Користувач замінює їх своїми.
  const CROPS = {
    wheat: { label: 'Пшениця', yield: 4.5, price: 9000, costs: [2500, 7000, 3500, 2500, 2500, 4000, 1200, 1500, 800] },
    corn: { label: 'Кукурудза', yield: 7, price: 8700, costs: [6500, 9000, 3500, 3500, 3000, 4000, 1300, 4500, 900] },
    sunflower: { label: 'Соняшник', yield: 2.5, price: 21000, costs: [5500, 5000, 4000, 2500, 2500, 4000, 1200, 1500, 800] },
    rapeseed: { label: 'Ріпак', yield: 3, price: 20000, costs: [3500, 9000, 5000, 2800, 2800, 4000, 1200, 1500, 900] },
    soy: { label: 'Соя', yield: 2.5, price: 16000, costs: [4500, 3000, 4000, 2300, 2300, 4000, 1100, 1500, 800] },
    barley: { label: 'Ячмінь', yield: 4, price: 8200, costs: [2200, 5500, 3000, 2300, 2300, 4000, 1100, 1400, 700] },
    other: { label: 'Інша культура', yield: 0, price: 0, costs: [0, 0, 0, 0, 0, 0, 0, 0, 0] },
  };
  const COSTS = [
    ['seed', 'Насіння'], ['fertilizer', 'Добрива'], ['protection', 'ЗЗР'], ['fuel', 'Пальне (ПММ)'],
    ['machinery', 'Техніка / послуги'], ['rent', 'Оренда землі (паї)'], ['labor', 'Оплата праці'],
    ['logistics', 'Сушіння, зберігання, логістика'], ['other', 'Інше'],
  ];
  const STATE_KEY = 'agroai-calc';
  const MAX = 6;

  const $ = (id) => document.getElementById(id);
  const fmt = (n) => Math.round(n).toLocaleString('uk-UA');
  const fmt1 = (n) => (Math.round(n * 100) / 100).toLocaleString('uk-UA');

  let crops = [];

  function newCrop(key) {
    const d = CROPS[key];
    const costs = {};
    COSTS.forEach(([k], i) => { costs[k] = d.costs[i]; });
    return { crop: key, area: 100, yield: d.yield, price: d.price, costs };
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
      if (saved && Array.isArray(saved.crops) && saved.crops.length) {
        crops = saved.crops.slice(0, MAX);
        if (saved.region) $('region').value = saved.region;
        return;
      }
    } catch (e) { /* без збереженого стану */ }
    crops = [newCrop('wheat'), newCrop('sunflower')];
  }

  function save() {
    try { localStorage.setItem(STATE_KEY, JSON.stringify({ crops, region: $('region').value })); } catch (e) {}
  }

  function metrics(c) {
    const costHa = COSTS.reduce((s, [k]) => s + (Number(c.costs[k]) || 0), 0);
    const revenueHa = c.yield * c.price;
    const profitHa = revenueHa - costHa;
    return {
      costHa, revenueHa, profitHa,
      margin: revenueHa > 0 ? (profitHa / revenueHa) * 100 : 0,
      breakEvenPrice: c.yield > 0 ? costHa / c.yield : 0,
      breakEvenYield: c.price > 0 ? costHa / c.price : 0,
      revenue: revenueHa * c.area,
      cost: costHa * c.area,
      profit: profitHa * c.area,
    };
  }

  const numInput = (value, onInput, attrs = {}) => {
    const input = el('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', ...attrs });
    input.value = value;
    input.addEventListener('input', () => { onInput(Number(input.value) || 0); update(); });
    return input;
  };

  function field(label, input) {
    return el('label', { class: 'field' }, el('span', {}, label), input);
  }

  function renderCrops() {
    const list = $('crops');
    list.replaceChildren(...crops.map((c, i) => {
      const select = el('select', { 'aria-label': 'Культура' },
        Object.entries(CROPS).map(([k, d]) => el('option', { value: k }, d.label)));
      select.value = c.crop;
      select.addEventListener('change', () => {
        const fresh = newCrop(select.value);
        crops[i] = { ...fresh, area: c.area };
        renderCrops();
        update();
      });
      const remove = el('button', { type: 'button', class: 'remove', title: 'Прибрати культуру', onclick: () => {
        if (crops.length > 1) { crops.splice(i, 1); renderCrops(); update(); }
      } }, '✕');

      const costGrid = el('div', { class: 'cost-grid' }, COSTS.map(([k, label]) =>
        field(label, numInput(c.costs[k], (v) => { c.costs[k] = v; }, { 'aria-label': label }))));

      return el('div', { class: 'card crop-card' },
        el('div', { class: 'crop-head' }, select, crops.length > 1 ? remove : null),
        el('div', { class: 'form-row form-row-3' },
          field('Площа, га', numInput(c.area, (v) => { c.area = v; })),
          field('Урожайність, т/га', numInput(c.yield, (v) => { c.yield = v; })),
          field('Ціна продажу, грн/т', numInput(c.price, (v) => { c.price = v; }))),
        el('details', { class: 'costs' },
          el('summary', {}, 'Витрати на 1 га — ', el('b', { 'data-cost': i }, '')),
          costGrid),
        el('div', { class: 'crop-result', 'data-result': i }));
    }));
    $('add-crop').hidden = crops.length >= MAX;
  }

  function update() {
    let total = { area: 0, revenue: 0, cost: 0, profit: 0 };
    const rows = crops.map((c) => {
      const m = metrics(c);
      total = { area: total.area + c.area, revenue: total.revenue + m.revenue, cost: total.cost + m.cost, profit: total.profit + m.profit };
      return { c, m };
    });

    rows.forEach(({ m }, i) => {
      const costEl = document.querySelector(`[data-cost="${i}"]`);
      if (costEl) costEl.textContent = `${fmt(m.costHa)} грн`;
      const res = document.querySelector(`[data-result="${i}"]`);
      if (res) {
        res.replaceChildren(
          el('div', {}, el('span', {}, 'Прибуток з 1 га'), el('b', { class: m.profitHa >= 0 ? 'pos' : 'neg' }, `${fmt(m.profitHa)} грн`)),
          el('div', {}, el('span', {}, 'Рентабельність продажів'), el('b', {}, `${fmt1(m.margin)} %`)),
          el('div', {}, el('span', {}, 'Беззбиткова ціна'), el('b', {}, `${fmt(m.breakEvenPrice)} грн/т`)),
          el('div', {}, el('span', {}, 'Беззбиткова урожайність'), el('b', {}, `${fmt1(m.breakEvenYield)} т/га`)));
      }
    });

    $('summary').replaceChildren(
      el('div', { class: 'stat' }, el('span', {}, 'Площа'), el('b', {}, `${fmt(total.area)} га`)),
      el('div', { class: 'stat' }, el('span', {}, 'Виручка'), el('b', {}, `${fmt(total.revenue)} грн`)),
      el('div', { class: 'stat' }, el('span', {}, 'Витрати'), el('b', {}, `${fmt(total.cost)} грн`)),
      el('div', { class: 'stat' }, el('span', {}, 'Прибуток'), el('b', { class: total.profit >= 0 ? 'pos' : 'neg' }, `${fmt(total.profit)} грн`)));

    const maxAbs = Math.max(1, ...rows.map(({ m }) => Math.abs(m.profitHa)));
    $('bars').replaceChildren(...rows.map(({ c, m }) => el('div', { class: 'bar-row' },
      el('span', { class: 'bar-label' }, CROPS[c.crop].label),
      el('span', { class: 'bar-track' }, el('span', {
        class: 'bar ' + (m.profitHa >= 0 ? 'pos' : 'neg'),
        style: `width:${(Math.abs(m.profitHa) / maxAbs) * 100}%`,
      })),
      el('b', { class: 'bar-value' }, `${fmt(m.profitHa)} грн/га`))));
    save();
  }

  // ---------- порівняння з господарствами області ----------

  const SCOPE = { region: 'у вашій області', country: 'по Україні' };

  function renderBenchmarks(data) {
    const box = $('bench-result');
    const blocks = crops.map((c) => {
      const b = data.benchmarks[c.crop];
      const mine = metrics(c);
      const title = CROPS[c.crop].label;
      if (!b || !b.scope) {
        return el('div', { class: 'bench' }, el('h4', {}, title),
          el('p', { class: 'muted' }, `Ви серед перших: у базі поки ${b ? b.n : 0} розрахунків. Порівняння з'явиться, щойно їх набереться ${data.minSample} — ми надішлемо його вам.`));
      }
      const line = (label, my, avg, unit, digits) => el('tr', {}, el('td', {}, label),
        el('td', {}, (digits ? fmt1(my) : fmt(my)) + unit), el('td', {}, (digits ? fmt1(avg) : fmt(avg)) + unit));
      return el('div', { class: 'bench' }, el('h4', {}, `${title} — середнє ${SCOPE[b.scope]} (${b.n} господарств)`),
        el('table', {},
          el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, 'Ви'), el('th', {}, 'Середнє'))),
          el('tbody', {},
            line('Урожайність', c.yield, b.yield, ' т/га', true),
            line('Ціна продажу', c.price, b.price, ' грн/т'),
            line('Витрати на 1 га', mine.costHa, b.costHa, ' грн'),
            line('Прибуток з 1 га', mine.profitHa, b.profitHa, ' грн'))));
    });
    box.replaceChildren(...blocks);
    box.hidden = false;
  }

  $('bench-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    const msg = form.querySelector('.form-msg');
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      const data = await postJSON('/api/calcs', {
        name: fd.get('name'),
        phone: fd.get('phone'),
        email: fd.get('email'),
        farm: fd.get('farm'),
        region: $('region').value,
        crops,
        wantsPro: fd.get('wantsPro') === 'on',
        marketing: fd.get('marketing') === 'on',
        consent: fd.get('consent') === 'on',
      });
      track('calc_benchmark', { crops: crops.length });
      showMsg(msg, 'Розрахунок збережено. Нижче — порівняння з іншими господарствами.', true);
      renderBenchmarks(data);
    } catch (err) {
      showMsg(msg, err.message, false);
    } finally {
      btn.disabled = false;
    }
  });

  $('waitlist-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    const msg = form.querySelector('.form-msg');
    try {
      await postJSON('/api/waitlist', {
        name: fd.get('name'),
        phone: fd.get('phone'),
        email: fd.get('email'),
        region: $('region').value,
        features: fd.getAll('features'),
        marketing: fd.get('marketing') === 'on',
        consent: fd.get('consent') === 'on',
      });
      track('pro_waitlist');
      form.reset();
      showMsg(msg, 'Дякуємо! Ви в списку раннього доступу — повідомимо першими.', true);
    } catch (err) {
      showMsg(msg, err.message, false);
    }
  });

  $('add-crop').addEventListener('click', () => {
    if (crops.length >= MAX) return;
    const used = new Set(crops.map((c) => c.crop));
    const next = Object.keys(CROPS).find((k) => !used.has(k)) || 'other';
    crops.push(newCrop(next));
    renderCrops();
    update();
  });
  $('region').addEventListener('change', save);
  $('print').addEventListener('click', () => { track('calc_print'); window.print(); });
  $('reset').addEventListener('click', () => {
    crops = [newCrop('wheat'), newCrop('sunflower')];
    renderCrops();
    update();
  });

  load();
  renderCrops();
  update();
})();
