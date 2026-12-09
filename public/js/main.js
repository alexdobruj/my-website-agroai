// Общие шапка/подвал, переключатель языка, словари и отправка форм.
// Язык страницы берётся из <html lang>: uk — корень сайта, en — раздел /en/.
// BRAND — название и контакты, меняются в одном месте.
// Почтовый ящик hello@agroconnecthub.com нужно создать до публикации.
const BRAND = { name: 'Agro Connect Hub', short: 'ACH', email: 'hello@agroconnecthub.com', domain: 'agroconnecthub.com' };

// Аналитика и рекламные пиксели. Пока ID пустые — ничего не грузится и баннер cookie не показывается.
// GA4: 'G-XXXXXXX', Meta Pixel: числовой ID из Events Manager.
const ANALYTICS = { ga4: '', metaPixel: '' };

// Страницы только на украинском (инструменты для аграриев): переключатель EN ведёт на /en/.
const UA_ONLY = ['/calculator'];

const LANG = document.documentElement.lang === 'en' ? 'en' : 'uk';
const PREFIX = LANG === 'en' ? '/en' : '';

const I18N = {
  uk: {
    nav: [['/', 'Головна'], ['/agro', 'Як це працює'], ['/join', 'Аграріям'], ['/market', 'Покупцям'], ['/calculator', 'Калькулятор', 'безкоштовно']],
    contact: "Зв'язатися",
    menu: 'Меню',
    tagline: 'Безкоштовний майданчик, що поєднує аграріїв і покупців з усього світу.',
    fDirections: 'Платформа', fPlatform: 'Документи', fContacts: 'Контакти',
    fLinks: [['/agro', 'Як це працює'], ['/join', 'Реєстрація аграріїв'], ['/farm', 'Кабінет аграрія'], ['/market', 'Каталог для покупців'], ['/calculator', 'Калькулятор рентабельності']],
    fPlatformLinks: [['/terms', 'Умови використання'], ['/privacy', 'Політика конфіденційності']],
    fIt: 'Для бізнесу: ІТ-послуги (SAP / ERP)',
    legal: 'ТОВ «Агро Консалтинговий Холдинг»',
    rights: 'Усі права захищено.',
    leadOk: "Дякуємо! Ми зв'яжемося з вами протягом одного робочого дня.",
    sendError: 'Помилка надсилання',
    cookie: 'Ми використовуємо cookie для аналітики та реклами, щоб покращувати сайт.',
    cookieOk: 'Погоджуюсь', cookieNo: 'Лише необхідні', cookieMore: 'Детальніше',
  },
  en: {
    nav: [['/', 'Home'], ['/agro', 'How it works'], ['/join', 'For growers'], ['/market', 'For buyers']],
    contact: 'Contact us',
    menu: 'Menu',
    tagline: 'A free platform connecting growers and buyers worldwide.',
    fDirections: 'Platform', fPlatform: 'Legal', fContacts: 'Contacts',
    fLinks: [['/agro', 'How it works'], ['/join', 'Grower registration'], ['/farm', 'Grower dashboard'], ['/market', 'Buyer catalogue']],
    fPlatformLinks: [['/terms', 'Terms of use'], ['/privacy', 'Privacy policy']],
    fIt: 'For business: IT services (SAP / ERP)',
    legal: 'Agro Consulting Holding LLC',
    rights: 'All rights reserved.',
    leadOk: 'Thank you! We will get back to you within one business day.',
    sendError: 'Could not send the form',
    cookie: 'We use cookies for analytics and advertising to improve the site.',
    cookieOk: 'Accept', cookieNo: 'Necessary only', cookieMore: 'Learn more',
  },
};
const T = I18N[LANG];

// Путь этой же страницы на другом языке: /it <-> /en/it
function altPath(target) {
  const clean = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/');
  const base = clean.replace(/^\/en(\/|$)/, '/') || '/';
  if (target === 'en' && UA_ONLY.includes(base)) return '/en/';
  return (target === 'en' ? '/en' + (base === '/' ? '/' : base) : base) + location.hash;
}

function renderLayout() {
  const current = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/').replace(/^\/en(\/|$)/, '/') || '/';
  const link = (href) => PREFIX + (href === '/' && PREFIX ? '/' : href);
  const header = document.getElementById('site-header');
  if (header) {
    header.className = 'header';
    header.innerHTML = `
      <div class="container">
        <a class="logo" href="${link('/')}"><span class="logo-mark">${BRAND.short}</span>${BRAND.name}</a>
        <button class="nav-toggle" aria-label="${T.menu}" aria-expanded="false">☰</button>
        <nav class="nav">
          ${T.nav.map(([href, label, badge]) => `<a href="${link(href)}" class="${href === current ? 'active' : ''}">${label}${badge ? ` <span class="nav-badge">${badge}</span>` : ''}</a>`).join('')}
          <span class="lang-switch">
            <a href="${altPath('uk')}" class="${LANG === 'uk' ? 'active' : ''}" hreflang="uk" lang="uk">UA</a>
            <a href="${altPath('en')}" class="${LANG === 'en' ? 'active' : ''}" hreflang="en" lang="en">EN</a>
          </span>
          <a class="btn btn-primary btn-sm" href="${link('/')}#contact">${T.contact}</a>
        </nav>
      </div>`;
    const toggle = header.querySelector('.nav-toggle');
    const nav = header.querySelector('.nav');
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });
  }

  const footer = document.getElementById('site-footer');
  if (footer) {
    const list = (items) => items.map(([href, label]) => `<li><a href="${link(href)}">${label}</a></li>`).join('');
    footer.className = 'footer';
    footer.innerHTML = `
      <div class="container">
        <div class="grid">
          <div>
            <a class="logo" href="${link('/')}" style="color:#fff"><span class="logo-mark">${BRAND.short}</span>${BRAND.name}</a>
            <p style="margin-top:14px;max-width:340px">${T.tagline}</p>
          </div>
          <div><h4>${T.fDirections}</h4><ul>${list(T.fLinks)}</ul></div>
          <div><h4>${T.fPlatform}</h4><ul>${list(T.fPlatformLinks)}</ul></div>
          <div><h4>${T.fContacts}</h4><ul>
            <li><a href="mailto:${BRAND.email}">${BRAND.email}</a></li>
            <li><a href="#" data-todo="linkedin">LinkedIn</a></li>
          </ul></div>
        </div>
        <div class="footer-bottom">© ${new Date().getFullYear()} ${BRAND.name} · ${T.legal}. ${T.rights}
          <span style="float:right"><a href="${LANG === 'en' ? '/it/en/' : '/it/'}">${T.fIt}</a></span></div>
      </div>`;
  }

  document.querySelectorAll('[data-brand-email]').forEach((a) => {
    a.href = 'mailto:' + BRAND.email;
    a.textContent = BRAND.email;
  });
}

async function postJSON(url, data, headers = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Lang': LANG, ...headers },
    body: JSON.stringify(data && typeof data === 'object' ? { source: getSource(), ...data } : data),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || T.sendError);
  return body;
}

function showMsg(el, text, ok) {
  el.textContent = text;
  el.className = 'form-msg ' + (ok ? 'ok' : 'err');
}

// ---------- источник трафика (UTM), first-touch ----------
// Запоминаем, с какой рекламы/ссылки человек пришёл впервые, и отправляем это с каждой заявкой.
const SOURCE_KEY = 'agroai-source';
function captureSource() {
  try {
    const q = new URLSearchParams(location.search);
    const utm = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach((k) => { if (q.get(k)) utm[k] = q.get(k); });
    if (!localStorage.getItem(SOURCE_KEY) || Object.keys(utm).length) {
      const external = document.referrer && !document.referrer.startsWith(location.origin);
      localStorage.setItem(SOURCE_KEY, JSON.stringify({
        ...utm,
        referrer: external ? document.referrer : '',
        landing: location.pathname,
      }));
    }
  } catch (e) { /* storage недоступен — работаем без источника */ }
}
function getSource() {
  try { return JSON.parse(localStorage.getItem(SOURCE_KEY) || '{}'); } catch (e) { return {}; }
}

// ---------- аналитика и пиксели (только после согласия) ----------
const CONSENT_KEY = 'agroai-consent';
function loadAnalytics() {
  if (ANALYTICS.ga4) {
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ANALYTICS.ga4);
    document.head.append(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer.push(arguments); };
    // Consent Mode v2 (обязателен для рекламы Google в ЕЭЗ): скрипт грузится только после согласия.
    window.gtag('consent', 'default', {
      ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted',
    });
    window.gtag('js', new Date());
    window.gtag('config', ANALYTICS.ga4);
  }
  if (ANALYTICS.metaPixel) {
    /* eslint-disable */
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq('init', ANALYTICS.metaPixel);
    window.fbq('track', 'PageView');
  }
}
function initConsent() {
  if (!ANALYTICS.ga4 && !ANALYTICS.metaPixel) return;
  let consent = null;
  try { consent = localStorage.getItem(CONSENT_KEY); } catch (e) {}
  if (consent === 'yes') return loadAnalytics();
  if (consent === 'no') return;
  const bar = el('div', { class: 'cookie-bar', role: 'dialog' },
    el('span', {}, T.cookie, ' ', el('a', { href: PREFIX + '/privacy' }, T.cookieMore)),
    el('span', { class: 'btn-row' },
      el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => decide('no') }, T.cookieNo),
      el('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => decide('yes') }, T.cookieOk)));
  function decide(v) {
    try { localStorage.setItem(CONSENT_KEY, v); } catch (e) {}
    bar.remove();
    if (v === 'yes') loadAnalytics();
  }
  document.body.append(bar);
}

// События конверсий для рекламных кабинетов (Lead, CompleteRegistration и т. п.).
function track(event, params = {}) {
  try {
    if (window.gtag) window.gtag('event', event, params);
    if (window.fbq) window.fbq('trackCustom', event, params);
  } catch (e) {}
}

// Формы с атрибутом data-lead-form → POST /api/leads
function bindLeadForms() {
  document.querySelectorAll('form[data-lead-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = form.querySelector('.form-msg');
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      try {
        await postJSON('/api/leads', { ...Object.fromEntries(new FormData(form)), lang: LANG });
        track('lead_submit', { form: 'lead' });
        form.reset();
        showMsg(msg, T.leadOk, true);
      } catch (err) {
        showMsg(msg, err.message, false);
      } finally {
        btn.disabled = false;
      }
    });
  });
}

// Подписи для справочников (маркетплейс, админка). Админка внутренняя — берёт uk.
const LABELS_ALL = {
  uk: {
    category: {
      grain: 'Зернові', oilseeds: 'Олійні', fruits: 'Фрукти, ягоди', vegetables: 'Овочі', nuts: 'Горіхи',
      dried: 'Сухофрукти', honey: 'Мед', oil: 'Олія', wine: 'Вино', processed: 'Переробка', other: 'Інше',
    },
    unit: { t: 'т', kg: 'кг', l: 'л', pcs: 'шт' },
    exportExperience: { none: 'без експорту', some: 'разовий експорт', regular: 'регулярний експорт' },
  },
  en: {
    category: {
      grain: 'Grain', oilseeds: 'Oilseeds', fruits: 'Fruits & berries', vegetables: 'Vegetables', nuts: 'Nuts',
      dried: 'Dried fruits', honey: 'Honey', oil: 'Oils', wine: 'Wine', processed: 'Processed food', other: 'Other',
    },
    unit: { t: 't', kg: 'kg', l: 'l', pcs: 'pcs' },
    exportExperience: { none: 'no export yet', some: 'occasional export', regular: 'regular exporter' },
  },
};
const LABELS = {
  ...LABELS_ALL[LANG],
  cert: {
    globalgap: 'GlobalG.A.P.', organic: 'Organic (EU)', haccp: 'HACCP', iso22000: 'ISO 22000', brc: 'BRC',
    ifs: 'IFS', halal: 'Halal', kosher: 'Kosher', fda: 'FDA',
  },
};

// Безопасное построение DOM: строки всегда идут через textContent.
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  });
  children.flat().forEach((c) => {
    if (c == null || c === false) return;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  });
  return node;
}

// Області України: код зберігається в базі, підпис — мовою сторінки.
const REGIONS = {
  uk: {
    'vinnytsia': 'Вінницька обл.',
    'volyn': 'Волинська обл.',
    'dnipropetrovsk': 'Дніпропетровська обл.',
    'donetsk': 'Донецька обл.',
    'zhytomyr': 'Житомирська обл.',
    'zakarpattia': 'Закарпатська обл.',
    'zaporizhzhia': 'Запорізька обл.',
    'ivano-frankivsk': 'Івано-Франківська обл.',
    'kyiv': 'Київська обл.',
    'kirovohrad': 'Кіровоградська обл.',
    'luhansk': 'Луганська обл.',
    'lviv': 'Львівська обл.',
    'mykolaiv': 'Миколаївська обл.',
    'odesa': 'Одеська обл.',
    'poltava': 'Полтавська обл.',
    'rivne': 'Рівненська обл.',
    'sumy': 'Сумська обл.',
    'ternopil': 'Тернопільська обл.',
    'kharkiv': 'Харківська обл.',
    'kherson': 'Херсонська обл.',
    'khmelnytskyi': 'Хмельницька обл.',
    'cherkasy': 'Черкаська обл.',
    'chernivtsi': 'Чернівецька обл.',
    'chernihiv': 'Чернігівська обл.',
    'crimea': 'АР Крим',
  },
  en: {
    'vinnytsia': 'Vinnytsia Oblast',
    'volyn': 'Volyn Oblast',
    'dnipropetrovsk': 'Dnipropetrovsk Oblast',
    'donetsk': 'Donetsk Oblast',
    'zhytomyr': 'Zhytomyr Oblast',
    'zakarpattia': 'Zakarpattia Oblast',
    'zaporizhzhia': 'Zaporizhzhia Oblast',
    'ivano-frankivsk': 'Ivano-Frankivsk Oblast',
    'kyiv': 'Kyiv Oblast',
    'kirovohrad': 'Kirovohrad Oblast',
    'luhansk': 'Luhansk Oblast',
    'lviv': 'Lviv Oblast',
    'mykolaiv': 'Mykolaiv Oblast',
    'odesa': 'Odesa Oblast',
    'poltava': 'Poltava Oblast',
    'rivne': 'Rivne Oblast',
    'sumy': 'Sumy Oblast',
    'ternopil': 'Ternopil Oblast',
    'kharkiv': 'Kharkiv Oblast',
    'kherson': 'Kherson Oblast',
    'khmelnytskyi': 'Khmelnytskyi Oblast',
    'cherkasy': 'Cherkasy Oblast',
    'chernivtsi': 'Chernivtsi Oblast',
    'chernihiv': 'Chernihiv Oblast',
    'crimea': 'Autonomous Republic of Crimea',
  },
}[LANG];
LABELS.region = REGIONS;

// <select data-regions> заповнюється списком областей
document.querySelectorAll('select[data-regions]').forEach((sel) => {
  Object.entries(REGIONS).forEach(([value, label]) => sel.append(el('option', { value }, label)));
});

// Страны: храним ISO-код, название — на языке страницы через Intl.DisplayNames.
// Россию и Беларусь не включаем: санкционные ограничения на торговлю.
const COUNTRY_CODES = 'AF AX AL DZ AS AD AO AI AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BA BW BR BN BG BF BI CV KH CM CA KY CF TD CL CN CO KM CG CD CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GF PF GA GM GE DE GH GR GL GD GP GU GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU MX FM MD MC MN ME MA MZ MM NA NP NL NC NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT PR QA RE RO RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM UG UA AE GB US UY UZ VU VE VN YE ZM ZW'.split(' ').filter((c) => c !== 'BY');
const countryName = (() => {
  let dn = null;
  try { dn = new Intl.DisplayNames([LANG === 'en' ? 'en' : 'uk'], { type: 'region' }); } catch (e) {}
  return (code) => (code && dn ? dn.of(code) : code || '');
})();
// <select data-countries> — список стран по алфавиту, Украина первой
document.querySelectorAll('select[data-countries]').forEach((sel) => {
  const sorted = COUNTRY_CODES.filter((c) => c !== 'UA')
    .map((c) => [c, countryName(c)]).sort((a, b) => a[1].localeCompare(b[1], LANG));
  sel.append(el('option', { value: 'UA' }, countryName('UA')));
  sorted.forEach(([value, label]) => sel.append(el('option', { value }, label)));
  if (sel.dataset.default) sel.value = sel.dataset.default;
});

captureSource();
renderLayout();
bindLeadForms();
initConsent();
