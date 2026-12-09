// Анкета аграрія (/join, /en/join) → POST /api/farmers
(() => {
  const TEXT = {
    uk: { cabinet: 'Відкрити кабінет аграрія', code: (c) => `Ваш код аграрія: ${c} — збережіть його.`, ok: 'Готово! Ваші пропозиції вже в каталозі для зареєстрованих покупців. Позначка перевірки з\'явиться, коли ми підтвердимо дані.' },
    en: { cabinet: 'Open grower dashboard', code: (c) => `Your grower code: ${c} — keep it safe.`, ok: 'Done! Your offers are now in the catalogue for registered buyers. A verification badge will appear once we confirm your data.' },
  }[LANG];

  const productsEl = document.getElementById('products');
  const tpl = document.getElementById('product-tpl');
  function addProduct() {
    const node = tpl.content.firstElementChild.cloneNode(true);
    node.querySelector('.remove').addEventListener('click', () => {
      if (productsEl.children.length > 1) node.remove();
    });
    productsEl.appendChild(node);
  }
  document.getElementById('add-product').addEventListener('click', () => {
    if (productsEl.children.length < 10) addProduct();
  });
  addProduct();

  // Украина — список областей, другие страны — свободное поле региона
  const countrySel = document.getElementById('f-country');
  function syncRegion() {
    const ua = countrySel.value === 'UA';
    document.getElementById('region-ua').hidden = !ua;
    document.getElementById('f-region').disabled = !ua;
    document.getElementById('region-other').hidden = ua;
    document.getElementById('f-region-other').disabled = ua;
  }
  countrySel.addEventListener('change', syncRegion);
  syncRegion();

  const form = document.getElementById('farmer-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const data = {
      company: fd.get('company'),
      contactName: fd.get('contactName'),
      email: fd.get('email'),
      phone: fd.get('phone'),
      country: fd.get('country'),
      region: fd.get('region'),
      hectares: fd.get('hectares'),
      exportExperience: fd.get('exportExperience'),
      hasErp: fd.get('hasErp'),
      certifications: fd.getAll('certifications'),
      goals: fd.getAll('goals'),
      comment: fd.get('comment'),
      consent: fd.get('consent') === 'on',
      lang: LANG,
      products: [...productsEl.children].map((row) => ({
        product: row.querySelector('[name=product]').value,
        category: row.querySelector('[name=category]').value,
        volume: row.querySelector('[name=volume]').value,
        unit: row.querySelector('[name=unit]').value,
        season: row.querySelector('[name=season]').value,
      })),
    };
    const msg = form.querySelector('.form-msg');
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      const res = await postJSON('/api/farmers', data);
      form.reset();
      syncRegion();
      productsEl.innerHTML = '';
      addProduct();
      showMsg(msg, TEXT.ok, true);
      // личный код агрария → кабинет (тендеры и заявки покупателей)
      const href = (LANG === 'en' ? '/en/farm#' : '/farm#') + res.accessCode;
      msg.append(el('div', { style: 'margin-top:8px' }, TEXT.code(res.accessCode), ' ',
        el('a', { href, class: 'btn btn-primary btn-sm' }, TEXT.cabinet)));
      track('farmer_register');
    } catch (err) {
      showMsg(msg, err.message, false);
    } finally {
      btn.disabled = false;
    }
  });
})();
