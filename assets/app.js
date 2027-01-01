/* ===================================================================
   COCO CRUSH — قلب التطبيق: أدوات مساعدة، الراوتر، الرئيسية، الأصناف
   =================================================================== */
const CFG = window.APP_CONFIG || { business: {} };
const BIZ = Object.assign({ name: 'COCO CRUSH', tagline: '', currency: 'ج.م', owner: 'عبدالله', phone: '', address: '' }, CFG.business || {});

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nfmt = (n) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(Number(n) || 0);
const nfmtMoney = (n) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(n) || 0);
const money = (n) => nfmtMoney(n) + ' ' + BIZ.currency;
const money0 = (n) => nfmtMoney(n);
// الكميات بتتباع بالوزن كمان: ربع ونص وتلات أرباع
const WEIGHT_UNIT = /كيلو|كجم|جم|جرام|لتر|كجم/i;
const qtyStep = (unit) => (WEIGHT_UNIT.test(String(unit || '')) ? 0.25 : 1);
const qtyStepAttr = (unit) => (WEIGHT_UNIT.test(String(unit || '')) ? 0.125 : 1);
const roundQty = (n) => Math.round((Number(n) || 0) * 1000) / 1000;
const roundMoney = (n) => Math.round((Number(n) || 0) * 100) / 100;
const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const DAYS = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso + (iso.length === 10 ? 'T00:00:00' : ''));
  return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
}
function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso + (iso.length === 10 ? 'T00:00:00' : ''));
  return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
}
const STATUS = {
  new: { label: 'جديد', cls: 'new' },
  confirmed: { label: 'مؤكد', cls: 'confirmed' },
  delivered: { label: 'تم التسليم', cls: 'delivered' },
  reserved: { label: 'محجوز', cls: 'confirmed' },
  canceled: { label: 'ملغي', cls: 'canceled' }
};
const isReserved = (o) => !!o && o.status === 'reserved';
const isSale = (o) => !!o && o.status !== 'canceled' && o.status !== 'reserved';
function reservedQty(productId) {
  return (DB.data.orders || []).filter((o) => o.status === 'reserved')
    .reduce((a, o) => a + (DB.data.order_items || []).filter((i) => i.order_id === o.id && i.product_id === productId)
      .reduce((b, i) => b + Number(i.qty), 0), 0);
}

const ICON = {
  home: '<svg viewBox="0 0 24 24"><path d="M4 10.5L12 4l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path d="M3.5 8.2L12 4l8.5 4.2v7.6L12 20l-8.5-4.2z"/><path d="M3.5 8.2L12 12l8.5-3.8M12 12v8"/></svg>',
  cart: '<svg viewBox="0 0 24 24"><path d="M4 5h2l2.2 9.2a1.6 1.6 0 0 0 1.6 1.2h7.3a1.6 1.6 0 0 0 1.6-1.2L20 8H7"/><circle cx="10" cy="19.5" r="1.2"/><circle cx="17" cy="19.5" r="1.2"/></svg>',
  users: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c0-3.2 2.5-5.2 5.5-5.2s5.5 2 5.5 5.2"/><path d="M16 5.2a3 3 0 0 1 0 5.6M17.5 14.6c2 .6 3.2 2.4 3.2 5.4"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 15v-4M12 15V7M16 15v-6"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  print: '<svg viewBox="0 0 24 24"><path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="1.5"/><path d="M7 16h10v4H7z"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  wallet: '<svg viewBox="0 0 24 24"><rect x="3.5" y="6.5" width="17" height="12" rx="2.5"/><path d="M3.5 10.5h17M16 15h1.5"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  empty: '<svg viewBox="0 0 24 24"><path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3.5l7 2.5v6c0 4.2-3 7.4-7 8.5-4-1.1-7-4.3-7-8.5V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>',
  out: '<svg viewBox="0 0 24 24"><path d="M14 5h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-4"/><path d="M11 8l-4 4 4 4M7 12h9"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="7" y="5" width="3.6" height="14" rx="1.2"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.2"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7.5 5.2v13.6L19 12z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4.5 7h15"/><path d="M9.5 7V5h5v2"/><path d="M6.5 7l1 12.5a1 1 0 0 0 1 .9h7a1 1 0 0 0 1-.9L17.5 7"/><path d="M10.5 11v6M13.5 11v6"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14 6.5l3.5 3.5"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="M4.5 17l4.8-4.4 3.4 3.1 2.6-2.3 4.2 3.6"/></svg>'
};

/* ---------------- الحالة ---------------- */
const S = {
  cart: [],          // {product_id, name, unit, qty, unit_price, cost_price}
  customerId: null,
  orderFilter: 'all',
  prodSearch: '',
  reportRange: 'month',
  reportFrom: '',
  reportTo: ''
};

/* ---------------- الراوتر ---------------- */
const NAV = [
  { key: 'home', label: 'الرئيسية', icon: ICON.home, href: '#/', group: 'sell' },
  { key: 'new-order', label: 'طلب جديد', icon: ICON.plus, href: '#/order/new', group: 'sell' },
  { key: 'products', label: 'الأصناف', icon: ICON.box, href: '#/products', group: 'sell' },
  { key: 'orders', label: 'الطلبات', icon: ICON.cart, href: '#/orders', group: 'sell' },
  { key: 'customers', label: 'العملاء', icon: ICON.users, href: '#/customers', group: 'money' },
  { key: 'suppliers', label: 'الموردين', icon: ICON.users, href: '#/suppliers', group: 'money' },
  { key: 'purchases', label: 'المشتريات', icon: ICON.box, href: '#/purchases', group: 'money' },
  { key: 'accounts', label: 'الحسابات', icon: ICON.wallet, href: '#/accounts', group: 'money' },
  { key: 'expenses', label: 'المصروفات', icon: ICON.chart, href: '#/expenses', group: 'money' },
  { key: 'reports', label: 'التقارير', icon: ICON.chart, href: '#/reports', group: 'money' }
];
const NAV_GROUPS = [
  { key: 'sell', label: 'البيع' },
  { key: 'money', label: 'الحسابات' },
  { key: 'settings', label: 'إعدادات' }
];
const TAB_KEYS = ['home', 'products', 'orders', 'customers', 'accounts'];

const NAV_OPEN = {};
function navGroupOpen(gkey, activeKey) {
  if (NAV_OPEN[gkey] !== undefined) return NAV_OPEN[gkey];
  return true; // كل المجموعات مفتوحة افتراضياً
}
function navGroupHtml(gkey, activeKey) {
  const label = (NAV_GROUPS.find((g) => g.key === gkey) || {}).label || '';
  const open = navGroupOpen(gkey, activeKey);
  const link = (n) => `<button class="side-link ${n.key === activeKey ? 'active' : ''}" data-act="go" data-href="${n.href}">${n.icon}<span>${n.label}</span></button>`;
  let body = '';
  if (gkey === 'settings') {
    body =
      `<button class="side-link ${/^#\/backup/.test(location.hash) ? 'active' : ''}" data-act="go" data-href="#/backup">${ICON.shield}<span>نسخة احتياطية</span></button>` +
      `<button class="side-link ${/^#\/password/.test(location.hash) ? 'active' : ''}" data-act="go" data-href="#/password">${ICON.lock}<span>تغيير كلمة السر</span></button>` +
      `<button class="side-link" data-act="signout">${ICON.out}<span>${DB.mode === 'cloud' ? 'خروج' : 'تصفير البيانات التجريبية'}</span></button>` +
      `<div class="tiny muted" style="margin:6px 12px 2px">${DB.mode === 'cloud' ? 'متصل بـ Supabase' : 'نسخة تجريبية — البيانات على الجهاز'}</div>`;
  } else {
    body = NAV.filter((n) => n.key !== 'home' && (n.group || 'sell') === gkey).map(link).join('');
  }
  return `<div class="nav-group ${open ? '' : 'collapsed'}">
    <button class="nav-group-head" data-act="nav-toggle" data-id="${gkey}">
      <span>${label}</span>
      <svg class="chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>
    </button>
    <div class="nav-group-body">${body}</div>
  </div>`;
}
function syncAppbarHeight() {
  const bar = document.querySelector('.appbar');
  const shell = document.querySelector('.shell');
  if (bar && shell) shell.style.setProperty('--appbar-h', bar.offsetHeight + 'px');
}
if (typeof window !== 'undefined' && !window.__appbarHooked) {
  window.__appbarHooked = true;
  window.addEventListener('resize', syncAppbarHeight);
  window.addEventListener('orientationchange', () => setTimeout(syncAppbarHeight, 200));
}

function buildNav() {
  const active = currentNavKey();
  syncAppbarHeight();
  $('#tabbar').innerHTML = NAV.filter((n) => TAB_KEYS.includes(n.key)).map((n) =>
    `<button class="tab ${n.key === active ? 'active' : ''}" data-act="go" data-href="${n.href}">${n.icon}<span>${n.label}</span></button>`
  ).join('');
  const chip = (n) => `<button class="nav-chip ${n.key === active ? 'active' : ''}" data-act="go" data-href="${n.href}">${n.icon}<span>${n.label}</span></button>`;
  const top = $('#topnav');
  if (top) {
    top.innerHTML =
      NAV.filter((n) => n.key === 'home').map(chip).join('') +
      `<span class="nav-sep"></span>` +
      NAV.filter((n) => n.key !== 'home').map(chip).join('') +
      `<span class="nav-sep"></span>` +
      `<button class="nav-chip ${/^#\/backup/.test(location.hash) ? 'active' : ''}" data-act="go" data-href="#/backup">${ICON.shield}<span>نسخة احتياطية</span></button>` +
      `<button class="nav-chip ${/^#\/password/.test(location.hash) ? 'active' : ''}" data-act="go" data-href="#/password">${ICON.lock}<span>كلمة السر</span></button>` +
      `<button class="nav-chip" data-act="signout">${ICON.out}<span>${DB.mode === 'cloud' ? 'خروج' : 'تصفير'}</span></button>`;
    const act = top.querySelector('.nav-chip.active');
    if (act && act.scrollIntoView) { try { act.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) {} }
  }
  const groups = NAV_GROUPS.map((g) => navGroupHtml(g.key, active)).join('');
  const drawer = $('#drawer-links');
  if (drawer) {
    const homeLink = NAV.filter((n) => n.key === 'home').map(chip).join('');
    drawer.innerHTML = `<div class="nav-standalone">${homeLink}</div><div class="nav-standalone-sep"></div>` + groups;
  }
  const side = $('#sidebar');
  if (side) side.innerHTML = `<div class="brand-mark" style="padding:6px 12px 10px;font-size:12px">${esc(BIZ.name)}</div>` + groups;
}

if (typeof document !== 'undefined' && !window.__navToggleHooked) {
  window.__navToggleHooked = true;
  document.addEventListener('click', function (e) {
    const head = e.target.closest('[data-act="nav-toggle"]');
    if (!head) return;
    e.preventDefault();
    e.stopPropagation();
    const g = head.dataset.id;
    NAV_OPEN[g] = !navGroupOpen(g, currentNavKey());
    buildNav();
  }, true);
}

function openDrawer() {
  $('#drawer').hidden = false;
  $('#drawer-backdrop').hidden = false;
}
function closeDrawer() {
  const d = $('#drawer'); if (d) d.hidden = true;
  const b = $('#drawer-backdrop'); if (b) b.hidden = true;
}

function currentNavKey() {
  const p = location.hash.replace(/^#/, '') || '/';
  if (p.startsWith('/order')) return 'orders';
  if (p.startsWith('/product')) return 'products';
  if (p.startsWith('/customers')) return 'customers';
  if (p.startsWith('/reports')) return 'reports';
  if (p.startsWith('/accounts')) return 'accounts';
  if (p.startsWith('/suppliers')) return 'suppliers';
  if (p.startsWith('/purchase')) return 'purchases';
  if (p.startsWith('/expenses')) return 'expenses';
  if (p.startsWith('/order/new')) return 'new-order';
  if (p.startsWith('/expenses')) return 'accounts';
  if (p.startsWith('/purchase')) return 'accounts';
  if (p.startsWith('/invoice')) return 'orders';
  if (p.startsWith('/backup')) return 'backup';
  if (p.startsWith('/password')) return 'password';
  if (p.startsWith('/statement')) return 'accounts';
  if (p.startsWith('/payments')) return 'accounts';
  if (p.startsWith('/reports')) return 'home';
  return 'home';
}

window.addEventListener('error', (e) => {
  const box = document.getElementById('view');
  if (box && !box.innerHTML.trim()) box.innerHTML = '<div class="card"><h3 style="color:#9A3A3A">خطأ في التشغيل</h3><p class="tiny muted" dir="ltr">' + esc(e.message || 'unknown') + '</p></div>';
});

function route() {
  try { return routeInner(); } catch (err) {
    $('#view').innerHTML = '<div class="card"><h3 style="color:#9A3A3A">خطأ في الشاشة</h3><p class="tiny muted" dir="ltr">' + esc(err && err.message || String(err)) + '</p></div>';
  }
}

function routeInner() {
  const path = location.hash.replace(/^#/, '') || '/';
  const parts = path.split('/').filter(Boolean);
  let out;
  if (!parts.length) out = viewHome();
  else if (parts[0] === 'products') out = viewProducts();
  else if (parts[0] === 'product') out = viewProduct(parts[1]);
  else if (parts[0] === 'orders') out = viewOrders();
  else if (parts[0] === 'order' && parts[1] === 'new') out = viewNewOrder();
  else if (parts[0] === 'order') out = viewOrder(parts[1]);
  else if (parts[0] === 'invoice') out = viewInvoice(parts[1]);
  else if (parts[0] === 'customers') out = viewCustomers();
  else if (parts[0] === 'reports') out = viewReports();
  else if (parts[0] === 'accounts') out = viewAccounts();
  else if (parts[0] === 'expenses') out = viewExpenses();
  else if (parts[0] === 'purchases') out = viewPurchases();
  else if (parts[0] === 'backup') out = viewBackup();
  else if (parts[0] === 'suppliers') { S_ACC.tab = 'suppliers'; out = viewAccounts(); out.title = 'الموردين'; }
  else if (parts[0] === 'statement') out = viewStatement(parts[1], parts[2]);
  else if (parts[0] === 'payments') out = viewPayments();
  else if (parts[0] === 'password') out = viewPassword();
  else if (parts[0] === 'purchase' && parts[1] === 'new') out = viewPurchaseNew();
  else if (parts[0] === 'purchase') out = viewPurchase(parts[1]);
  else out = viewHome();

  $('#page-title').textContent = out.title || '';
  const back = $('#back-btn');
  back.hidden = !out.back;
  back.innerHTML = ICON.back;
  const top = $('#top-action');
  if (out.action) {
    top.hidden = false;
    top.className = 'icon-btn brand';
    top.innerHTML = out.action.icon || ICON.plus;
    top.dataset.act = out.action.act;
    top.dataset.id = out.action.id || '';
  } else { top.hidden = true; top.dataset.act = ''; }
  const keepScroll = window.__lastPath === path;
  window.__lastPath = path;
  $('#view').innerHTML = out.html;
  buildNav();
  syncCta();
  if (!keepScroll) window.scrollTo(0, 0);
  if (out.after) out.after();
  if (typeof draftTouch === 'function') {
    if (parts[0] === 'order' && parts[1] === 'new') draftTouch('order');
    if (parts[0] === 'purchase' && parts[1] === 'new') draftTouch('purchase');
  }
}

/* الشريط السفلي الثابت: نقيس ارتفاعه ونسيب مساحة تحته عشان ميغطيش أي زراير */
function syncCta() {
  const cta = document.querySelector('#view .sticky-cta');
  document.body.classList.toggle('has-cta', !!cta);
  const h = cta ? Math.ceil(cta.getBoundingClientRect().height) : 0;
  if (h) document.documentElement.style.setProperty('--cta-h', h + 'px');
}
window.addEventListener('resize', syncCta);
window.addEventListener('orientationchange', () => setTimeout(syncCta, 250));

/* الكيبورد مفتوح: نخفي الشريط الثابت مؤقتًا عشان ميغطيش الحقول */
document.addEventListener('focusin', (e) => {
  const t = e.target;
  if (t && t.matches && t.matches('input, textarea, select')) document.body.classList.add('kb-open');
});
document.addEventListener('focusout', () => {
  setTimeout(() => {
    const a = document.activeElement;
    if (!a || !a.matches || !a.matches('input, textarea, select')) document.body.classList.remove('kb-open');
  }, 150);
});

window.__showLogin = function () {
  try {
    const login = document.getElementById('login');
    const shell = document.getElementById('shell');
    if (login) login.hidden = false;
    if (shell) shell.hidden = true;
    const err = document.getElementById('login-err');
    if (err) { err.textContent = 'انتهت الجلسة — سجّل دخول تاني بنفس الحساب.'; err.hidden = false; }
    const em = document.querySelector('input[name=email]');
    if (em) setTimeout(() => em.focus(), 120);
  } catch (e) {}
};

window.__sessionExpired = function () {
  try {
    const login = document.getElementById('login');
    const shell = document.getElementById('shell');
    if (login) login.hidden = false;
    if (shell) shell.hidden = true;
    const err = document.getElementById('login-err');
    if (err) { err.textContent = 'انتهت الجلسة — سجّل دخول تاني بنفس الحساب.'; err.hidden = false; }
  } catch (e) {}
};

const go = (href) => {
  if (href !== location.hash && typeof draftGuard === 'function' && draftGuard()) { askLeave(href); return; }
  if (location.hash === href) route(); else location.hash = href;
};

/* ---------------- الشيت والتوست ---------------- */
function openSheet(title, html) {
  $('#sheet-title').textContent = title;
  $('#sheet-body').innerHTML = html;
  $('#sheet').hidden = false;
  $('#sheet-backdrop').hidden = false;
}
function closeSheet() {
  $('#sheet').hidden = true;
  $('#sheet-backdrop').hidden = true;
  $('#sheet-body').innerHTML = '';
}
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

/* ---------------- حسابات ---------------- */
const items = (orderId) => DB.data.order_items.filter((i) => i.order_id === orderId);
function orderProfit(o) {
  if (o.status === 'canceled') return 0;
  // الربح = (إجمالي الفاتورة قبل الخصم) − تكلفة البضاعة − الخصم
  return Number(o.subtotal || 0) - orderCost(o) - Number(o.discount || 0);
}
function orderCost(o) {
  if (o.status === 'canceled') return 0;
  return items(o.id).reduce((a, i) => a + Number(i.cost_price) * Number(i.qty), 0);
}
function expensesIn(range) {
  return (DB.data.expenses || []).filter((e) => inRange(e.spent_at, range)).reduce((a, e) => a + Number(e.amount), 0);
}
function discountsIn(range) {
  return DB.data.orders.filter((o) => isSale(o) && inRange(o.order_date, range)).reduce((a, o) => a + Number(o.discount || 0), 0);
}
function inRange(iso, range) {
  if (!iso) return false;
  const d = new Date(iso + 'T00:00:00');
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (range && typeof range === 'object') {
    const day = String(iso).slice(0, 10);
    if (range.from && day < range.from) return false;
    if (range.to && day > range.to) return false;
    return true;
  }
  if (range === 'today') return d >= start;
  if (range === 'week') { const s = new Date(start); s.setDate(s.getDate() - 6); return d >= s; }
  if (range === 'month') return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  if (range === 'prev') {
    const s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const e = new Date(now.getFullYear(), now.getMonth(), 1);
    return d >= s && d < e;
  }
  return true;
}
function statsFor(range) {
  const live = DB.data.orders.filter((o) => isSale(o) && inRange(o.order_date, range));
  const sales = live.reduce((a, o) => a + Number(o.total), 0);
  const gross = live.reduce((a, o) => a + orderProfit(o), 0);
  const cogs = live.reduce((a, o) => a + orderCost(o), 0);
  const exp = expensesIn(range);
  const disc = discountsIn(range);
  const count = live.length;
  const items_count = live.reduce((a, o) => a + items(o.id).reduce((b, i) => b + Number(i.qty), 0), 0);
  return { sales, gross, cogs, expenses: exp, discounts: disc, profit: gross - exp, count, items_count, avg: count ? sales / count : 0 };
}
const lowStock = () => DB.data.products.filter((p) => p.is_active !== false && Number(p.stock_qty) <= Number(p.low_stock_at || 0));

/* ---------------- الرئيسية ---------------- */
function viewHome() {
  const t = statsFor('today');
  const m = statsFor('month');
  const open = DB.data.orders.filter((o) => o.status === 'new' || o.status === 'confirmed');
  const low = lowStock();
  const due = DB.data.orders.filter((o) => isSale(o)).reduce((a, o) => a + (Number(o.total) - Number(o.paid || 0)), 0);
  const dueSup = (DB.data.suppliers || []).reduce((a, x) => a + Math.max(0, Number(x.total_purchases || 0) - Number(x.paid || 0)), 0);
  const recent = DB.data.orders.slice().sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')).slice(0, 5);
  const now = new Date();
  // إجمالي من البداية (مش مرتبط بفترة)
  const salesAll = DB.data.orders.filter(isSale).reduce((a, o) => a + Number(o.total || 0), 0);
  const salesCount = DB.data.orders.filter(isSale).length;
  const purAll = (DB.data.purchases || []).reduce((a, x) => a + Number(x.total || 0), 0);
  const purCount = (DB.data.purchases || []).length;
  const gap = salesAll - purAll;

  const html = `
    <div style="margin:2px 2px 14px">
      <div class="tiny muted">${DAYS[now.getDay()]} ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}</div>
      <h2 style="font-size:20px;margin-top:2px">أهلاً يا ${esc(BIZ.owner)}</h2>
      <div class="tiny" style="margin-top:4px;color:var(--ink-3)">${DB.mode === 'cloud' ? 'متصل بقاعدة البيانات' : 'وضع تجريبي (بيانات المتصفح)'} • ${DB.data.products.length} صنف • ${DB.data.customers.length} عميل • ${DB.data.orders.length} طلب</div>
    </div>

    <div class="stats">
      <div class="stat hero">
        <div class="k">مبيعات النهاردة</div>
        <div class="v num">${money0(t.sales)} <small>${esc(BIZ.currency)}</small></div>
        <div class="foot">${t.count} ${t.count === 1 ? 'طلب' : 'طلبات'} • صافي ربح ${money0(t.profit)} ${esc(BIZ.currency)}</div>
      </div>
      <div class="stat">
        <div class="k">مبيعات الشهر</div>
        <div class="v num">${money0(m.sales)}</div>
        <div class="foot">صافي ربح ${money0(m.profit)} ${esc(BIZ.currency)}</div>
      </div>
      <div class="stat">
        <div class="k">طلبات مفتوحة</div>
        <div class="v num">${open.length}</div>
        <div class="foot">${open.filter((o) => o.status === 'new').length} جديد • ${open.filter((o) => o.status === 'confirmed').length} مؤكد</div>
      </div>
      <div class="stat">
        <div class="k">مستحق على العملاء</div>
        <div class="v num" style="color:${due > 0 ? 'var(--red)' : 'inherit'}">${money0(due)}</div>
        <div class="foot">${DB.data.orders.filter((o) => isSale(o) && Number(o.total) > Number(o.paid || 0)).length} طلب آجل</div>
      </div>
      <div class="stat">
        <div class="k">مستحق للموردين</div>
        <div class="v num" style="color:${dueSup > 0 ? 'var(--red)' : 'inherit'}">${money0(dueSup)}</div>
        <div class="foot">اللي ليهم علينا</div>
      </div>
      <div class="stat">
        <div class="k">حجوزات</div>
        <div class="v num">${DB.data.orders.filter((o) => o.status === 'reserved').length}</div>
        <div class="foot">${money0(DB.data.orders.filter((o) => o.status === 'reserved').reduce((a, o) => a + Number(o.total), 0))} ${esc(BIZ.currency)} محجوزة • <button class="link" data-act="orders-reserved">عرض</button></div>
      </div>
      <div class="stat">
        <div class="k">أصناف محتاجة طلب</div>
        <div class="v num">${low.length}</div>
        <div class="foot">${low.length ? low.slice(0, 3).map((p) => esc(p.name)).join(' • ') : 'كل الأصناف موجودة'}</div>
      </div>
    </div>


    <div class="section-head" style="margin-top:16px"><h2>الإجمالي من البداية</h2><span class="tiny muted">كل الفترة</span></div>
    <div class="stats">
      <div class="stat">
        <div class="k">إجمالي المبيعات</div>
        <div class="v num">${money0(salesAll)} <small>${esc(BIZ.currency)}</small></div>
        <div class="foot">${salesCount} فاتورة بيع</div>
      </div>
      <div class="stat">
        <div class="k">إجمالي المشتريات</div>
        <div class="v num">${money0(purAll)} <small>${esc(BIZ.currency)}</small></div>
        <div class="foot">${purCount} فاتورة مشتريات</div>
      </div>
      <div class="stat">
        <div class="k">صافي الفرق (مبيعات − مشتريات)</div>
        <div class="v num" style="color:${gap >= 0 ? 'var(--green)' : 'var(--red)'}">${money0(gap)} <small>${esc(BIZ.currency)}</small></div>
        <div class="foot">${gap >= 0 ? 'المبيعات أعلى' : 'المشتريات أعلى'}</div>
      </div>
    </div>

    <div class="section-head"><h2>أصناف محتاجة طلب</h2><button class="link" data-act="go" data-href="#/products">كل الأصناف</button></div>
    ${low.length ? `<div class="list">${low.slice(0, 4).map((p) => `
      <button class="row" data-act="product-edit" data-id="${p.id}">
        <div class="thumb">${esc(p.name.slice(0, 1))}</div>
        <div class="main"><div class="t">${esc(p.name)}</div><div class="s">${esc(p.unit || '')} • الحد الأدنى ${nfmt(p.low_stock_at)}</div></div>
        <div class="end">${Number(p.stock_qty) === 0 ? '<span class="pill danger">خلص</span>' : `<span class="pill warn">${nfmt(p.stock_qty)} متبقي</span>`}</div>
      </button>`).join('')}</div>`
      : `<div class="card"><div class="empty"><div class="ic">${ICON.check}</div><h3>تمام، مفيش حاجة ناقصة</h3><p>كل الأصناف فوق الحد الأدنى.</p></div></div>`}

    <div class="section-head"><h2>آخر الطلبات</h2><button class="link" data-act="go" data-href="#/orders">كل الطلبات</button></div>
    ${recent.length ? `<div class="list">${recent.map(orderRow).join('')}</div>`
      : `<div class="card"><div class="empty"><div class="ic">${ICON.cart}</div><h3>لسه مفيش طلبات</h3><p>ابدأ بأول طلب من «طلب جديد» في القائمة.</p></div></div>`}
  `;
  return { title: 'الرئيسية', html };
}

function orderRow(o) {
  const st = STATUS[o.status] || STATUS.new;
  const n = items(o.id).length;
  return `<button class="row" data-act="order-open" data-id="${o.id}">
    <div class="thumb">${esc((o.customer_name || '؟').slice(0, 1))}</div>
    <div class="main">
      <div class="t">${esc(o.customer_name || 'عميل')} <span class="tiny muted">رقم ${o.order_no}</span></div>
      <div class="s">${fmtDate(o.order_date)} • ${n} ${n === 1 ? 'صنف' : 'أصناف'}</div>
    </div>
    <div class="end">
      <div class="amt num">${money0(o.total)}</div>
      <span class="pill ${st.cls}">${st.label}</span>
    </div>
  </button>`;
}

/* ---------------- الأصناف ---------------- */
function productSheet(id) {
  const p = id ? DB.data.products.find((x) => x.id === id) : {};
  const v = (k, d) => (p[k] != null ? p[k] : (d == null ? '' : d));
  openSheet(id ? 'تعديل صنف' : 'صنف جديد', `
    <form data-form="product">
      <input type="hidden" name="id" value="${esc(p.id || '')}">
      <label class="field"><span>اسم الصنف</span><input name="name" value="${esc(v('name'))}" required placeholder="مثال: شيكولاتة بلجيكي ٧٠٪"></label>
      <div class="grid-2">
        <label class="field"><span>القسم</span><input name="category" value="${esc(v('category'))}" placeholder="شيكولاتة"></label>
        <label class="field"><span>الوحدة</span><input name="unit" value="${esc(v('unit'))}" placeholder="قطعة ١٠٠ جم"></label>
        <label class="field"><span>سعر الشراء</span><input name="cost_price" type="number" step="0.01" inputmode="decimal" value="${esc(v('cost_price'))}" required></label>
        <label class="field"><span>سعر البيع</span><input name="sale_price" type="number" step="0.01" inputmode="decimal" value="${esc(v('sale_price'))}" required></label>
        <label class="field"><span>المخزون الحالي</span><input name="stock_qty" type="number" step="1" inputmode="numeric" value="${esc(v('stock_qty', 0))}"></label>
        <label class="field"><span>الحد الأدنى</span><input name="low_stock_at" type="number" step="1" inputmode="numeric" value="${esc(v('low_stock_at', 3))}"></label>
      </div>
      <label class="field"><span>تاريخ الصلاحية</span><input name="expiry_date" type="date" value="${esc(v('expiry_date'))}"></label>
      <button class="btn btn-primary btn-block" type="submit">${id ? 'حفظ التعديلات' : 'إضافة الصنف'}</button>
      ${id ? `<button class="btn btn-danger btn-block" type="button" style="margin-top:8px" data-act="product-del" data-id="${p.id}">حذف الصنف</button>` : ''}
    </form>
  `);
}

function printMenu(sel, title) {
  openSheet('طباعة', `
    <p class="tiny muted" style="margin-bottom:12px">اختار: تطبع على الطابعة، ولا تحفظ نسخة PDF على الجهاز.</p>
    <button class="btn btn-primary btn-block" data-act="print-now" data-target="${esc(sel)}" data-title="${esc(title || '')}" style="margin-bottom:8px">${ICON.print} طباعة على الطابعة</button>
    <button class="btn btn-block" data-act="print-pdf" data-target="${esc(sel)}" data-title="${esc(title || '')}">حفظ PDF</button>
    <button class="btn btn-block" data-act="print-share" data-target="${esc(sel)}" data-title="${esc(title || '')}" style="margin-top:8px">نسخة للطباعة في تاب جديد</button>
  `);
}

function printDoc(sel) {
  const node = document.querySelector(sel);
  const root = document.getElementById('print-root');
  if (!node || !root) { window.print(); return; }
  const clone = node.cloneNode(true);
  clone.querySelectorAll('.no-print, button').forEach((b) => b.remove());
  root.innerHTML = '<div class="p-doc">' + clone.outerHTML + '</div>';
  document.body.classList.add('printing-doc');
  const done = () => { document.body.classList.remove('printing-doc'); root.innerHTML = ''; };
  window.addEventListener('afterprint', done, { once: true });
  setTimeout(() => {
    try { window.print(); } catch (e) { done(); toast('المتصفح مش بيدعم الطباعة — استخدم «نسخة للطباعة»'); }
  }, 120);
}

async function openPrintPage(sel, title) {
  const node = document.querySelector(sel);
  if (!node) return;
  const clone = node.cloneNode(true);
  clone.querySelectorAll('.no-print, button').forEach((b) => b.remove());
  // الصفحة بتتفتح من blob: — لازم مسارات الصور تبقى مطلقة
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  clone.querySelectorAll('img[src]').forEach((img) => {
    const s = img.getAttribute('src') || '';
    if (s && !/^(https?:|data:|blob:)/i.test(s)) img.setAttribute('src', new URL(s, base).href);
  });
  let css = '';
  try { css = await fetch('assets/styles.css').then((r) => r.text()); } catch (e) {}
  const html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title || 'فاتورة') + '</title>'
    + '<style>' + css + '\nhtml,body{max-width:100%;overflow-x:hidden;margin:0}'
    + 'body{background:#fff;padding:8px}.invoice-sheet{box-shadow:none;border:1px solid #ddd;width:100%;max-width:100%;padding:12px}'
    + '.p-doc{padding:0}@media print{@page{size:A5;margin:8mm}}</style></head><body>'
    + '<div class="p-doc">' + clone.outerHTML + '</div>'
    + '<p style="font-family:Cairo,sans-serif;font-size:13px;text-align:center;color:#666;margin-top:14px">من قائمة المتصفح اختار «مشاركة» أو «طباعة» لتحفظها PDF أو تبعتـها.</p>'
    + '</body></html>';
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const w = window.open(url, '_blank');
  if (!w) toast('المتصفح منع فتح النافذة — اسمح بالنوافذ المنبثقة');
}

function highlightNewProduct(pid) {
  if (!pid) return;
  const el = document.querySelector('#prod-picker [data-id="' + pid + '"], #pur-picker [data-id="' + pid + '"]');
  if (!el) return;
  const row = el.closest('.row') || el;
  row.classList.add('flash');
  try { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { row.scrollIntoView(); }
  setTimeout(() => row.classList.remove('flash'), 2600);
}

function stockSheet(id) {
  const p = DB.data.products.find((x) => x.id === id);
  if (!p) return;
  openSheet('إضافة مخزون — ' + p.name, `
    <form data-form="stock">
      <input type="hidden" name="product_id" value="${p.id}">
      <div class="card" style="margin-bottom:12px;padding:12px;background:var(--surface-2);border:0">
        <div class="tiny muted">المخزون الحالي</div>
        <div style="font-weight:700;font-size:18px">${nfmt(p.stock_qty)} ${esc(p.unit || '')}</div>
      </div>
      <div class="grid-2">
        <label class="field"><span>الكمية الداخلة</span><input name="qty" type="number" step="${qtyStepAttr(p.unit)}" min="0" inputmode="decimal" required autofocus></label>
        <label class="field"><span>سعر الشراء للوحدة</span><input name="unit_cost" type="number" step="0.01" inputmode="decimal" value="${esc(p.cost_price)}"></label>
      </div>
      <label class="field"><span>ملاحظة (اختياري)</span><input name="note" placeholder="رقم فاتورة الشراء أو المورد"></label>
      <button class="btn btn-primary btn-block" type="submit">إضافة للمخزون</button>
    </form>
  `);
}
