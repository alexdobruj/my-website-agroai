// ИТ-сайт (/it/, /it/en/) — отдельный от агро-маркетплейса: свои шапка, подвал и меню,
// без ссылок на агро-часть.
(() => {
  const LANG = document.documentElement.lang === 'en' ? 'en' : 'uk';
  const HOME = LANG === 'en' ? '/it/en/' : '/it/';
  const T = {
    uk: {
      nav: [['#services', 'Послуги'], ['#team', 'Команда'], ['#models', 'Формати'], ['#process', 'Як починаємо']],
      cta: 'Аудит системи',
      legal: 'ТОВ «Агро Консалтинговий Холдинг», Київ',
      privacy: 'Політика конфіденційності',
      ok: "Дякуємо! Ми зв'яжемося з вами протягом одного робочого дня.",
      err: 'Помилка надсилання',
    },
    en: {
      nav: [['#services', 'Services'], ['#team', 'Team'], ['#models', 'Engagement'], ['#process', 'Getting started']],
      cta: 'System audit',
      legal: 'Agro Consulting Holding LLC, Kyiv, Ukraine',
      privacy: 'Privacy policy',
      ok: 'Thank you! We will get back to you within one business day.',
      err: 'Could not send the form',
    },
  }[LANG];
  const EMAIL = 'it@agroconnecthub.com';
  const onHome = location.pathname === HOME || location.pathname === HOME.replace(/\/$/, '');
  const anchor = (h) => (onHome ? h : HOME + h);
  const alt = (lang) => {
    const tail = location.pathname.replace(/^\/it\/(en\/)?/, '');
    return (lang === 'en' ? '/it/en/' : '/it/') + tail;
  };

  const header = document.getElementById('site-header');
  header.className = 'header';
  header.innerHTML = `
    <div class="container">
      <a class="logo" href="${HOME}"><span class="logo-mark">IT</span>ACH IT Services</a>
      <button class="nav-toggle" aria-label="Menu" aria-expanded="false">☰</button>
      <nav class="nav">
        ${T.nav.map(([h, l]) => `<a href="${anchor(h)}">${l}</a>`).join('')}
        <span class="lang-switch">
          <a href="${alt('uk')}" class="${LANG === 'uk' ? 'active' : ''}" hreflang="uk">UA</a>
          <a href="${alt('en')}" class="${LANG === 'en' ? 'active' : ''}" hreflang="en">EN</a>
        </span>
        <a class="btn btn-primary btn-sm" href="${anchor('#contact')}">${T.cta}</a>
      </nav>
    </div>`;
  const toggle = header.querySelector('.nav-toggle');
  const nav = header.querySelector('.nav');
  toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(nav.classList.toggle('open'))));

  const footer = document.getElementById('site-footer');
  footer.className = 'footer';
  footer.innerHTML = `
    <div class="container">
      <div class="footer-bottom" style="border:0;margin:0;padding:0">
        © ${new Date().getFullYear()} ACH IT Services · ${T.legal} ·
        <a href="mailto:${EMAIL}">${EMAIL}</a> ·
        <a href="${HOME}privacy">${T.privacy}</a>
      </div>
    </div>`;

  document.querySelectorAll('form[data-lead-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = form.querySelector('.form-msg');
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      try {
        const res = await fetch('/api/leads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Lang': LANG },
          body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), lang: LANG, source: { landing: location.pathname } }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || T.err);
        form.reset();
        msg.textContent = T.ok;
        msg.className = 'form-msg ok';
      } catch (err) {
        msg.textContent = err.message;
        msg.className = 'form-msg err';
      } finally {
        btn.disabled = false;
      }
    });
  });
})();
