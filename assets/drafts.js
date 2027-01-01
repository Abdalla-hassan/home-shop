/* ===================================================================
   مسودات الفواتير — حفظ تلقائي على الجهاز
   -------------------------------------------------------------------
   أي فاتورة مبيعات أو مشتريات بتتحفظ لوحدها (بنود، كميات، أسعار،
   العميل/المورد، طريقة الدفع، الخصم، التوصيل، الملاحظات) أول ما تبدأ،
   فلو خرجت لأي شاشة تانية أو الصفحة اتقفلت، هتلاقيها زي ما هي لما ترجع.
   =================================================================== */

const DRAFT_KEY = { order: 'coco:draft:order:v1', purchase: 'coco:draft:purchase:v1' };

function draftState(kind) {
  return kind === 'purchase' ? (typeof S_PUR !== 'undefined' ? S_PUR : null) : (typeof S !== 'undefined' ? S : null);
}

function draftScreen(kind) {
  return kind === 'purchase' ? '#/purchase/new' : '#/order/new';
}

function currentDraftKind() {
  if (location.hash === '#/order/new') return 'order';
  if (location.hash === '#/purchase/new') return 'purchase';
  return null;
}

function draftPayload(kind) {
  const st = draftState(kind);
  if (!st || !st.cart || !st.cart.length) return null;
  return {
    ts: Date.now(),
    cart: st.cart,
    meta: st.meta || {},
    partyId: kind === 'purchase' ? (st.supplierId || null) : (st.customerId || null),
    editId: kind === 'purchase' ? (st.editId || null) : (st.editOrderId || null)
  };
}

let __draftTimer = null;
function draftTouch(kind, immediate) {
  const write = () => {
    try {
      const p = draftPayload(kind);
      if (p) localStorage.setItem(DRAFT_KEY[kind], JSON.stringify(p));
      else localStorage.removeItem(DRAFT_KEY[kind]);
    } catch (e) {}
  };
  clearTimeout(__draftTimer);
  if (immediate) write();
  else __draftTimer = setTimeout(write, 400);
}

function draftRead(kind) {
  try {
    const raw = localStorage.getItem(DRAFT_KEY[kind]);
    if (!raw) return null;
    const p = JSON.parse(raw);
    return (p && Array.isArray(p.cart) && p.cart.length) ? p : null;
  } catch (e) { return null; }
}

function draftClear(kind) {
  try { localStorage.removeItem(DRAFT_KEY[kind]); } catch (e) {}
  const st = draftState(kind);
  if (st) st.draftInfo = null;
}

/* بيرجّع المسودة للفاتورة لو مفيش شغل حالي */
function draftRestore(kind) {
  const st = draftState(kind);
  if (!st) return;
  if (st.cart && st.cart.length) return;
  const p = draftRead(kind);
  if (!p) return;
  st.cart = p.cart.map((x) => Object.assign({}, x));
  st.meta = Object.assign({ delivery: 0, discount: 0, notes: '', payment: 'cash' }, p.meta || {});
  if (kind === 'purchase') {
    st.supplierId = p.partyId || null;
    st.editId = p.editId || null;
  } else {
    st.customerId = p.partyId || st.customerId || null;
    st.editOrderId = p.editId || null;
  }
  st.draftInfo = { ts: p.ts || Date.now(), n: p.cart.length };
}

function draftQtyLabel(n) {
  if (n === 1) return 'صنف واحد';
  if (n === 2) return 'صنفين';
  return nfmt(n) + ' أصناف';
}

function draftWhen(ts) {
  try {
    return new Date(ts).toLocaleString('ar-EG', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  } catch (e) { return ''; }
}

function draftBannerHtml(kind) {
  const st = draftState(kind);
  if (!st || !st.draftInfo) return '';
  const info = st.draftInfo;
  let total = 0;
  try { total = kind === 'purchase' ? purchaseTotals().total : cartTotals().total; } catch (e) {}
  return `<div class="card" id="draft-banner" style="border-color:#E7D3B8;background:#FFF8EE">
    <div style="font-weight:700;font-size:14px">مسودة محفوظة — كمّل من حيث ما وقفت</div>
    <div class="tiny muted" style="margin-top:3px">${esc(draftWhen(info.ts))} • ${draftQtyLabel(info.n)} • ${money(total)}</div>
    <div class="btn-row" style="margin-top:10px">
      <button class="btn btn-sm btn-primary" style="flex:0 0 auto;min-width:0" data-act="draft-keep">كمّل الفاتورة</button>
      <button class="btn btn-sm" style="flex:0 0 auto;min-width:0" data-act="draft-new">ابدأ جديدة</button>
    </div>
  </div>`;
}

function draftReset(kind) {
  const st = draftState(kind);
  if (!st) return;
  st.cart = [];
  st.meta = kind === 'purchase' ? { discount: 0, payment: 'cash', notes: '' } : { delivery: 0, discount: 0, notes: '', payment: 'cash' };
  st.draftInfo = null;
  if (kind === 'purchase') { st.supplierId = null; st.editId = null; st.draft = {}; }
  else { st.editOrderId = null; st.draft = {}; }
  draftClear(kind);
}

/* ---------------- حارس الخروج من فاتورة فيها بنود ---------------- */
function draftGuard() {
  if (window.__leaveOk) return null;
  const k = currentDraftKind();
  if (!k) return null;
  const st = draftState(k);
  if (!st || !st.cart || !st.cart.length) return null;
  return { kind: k, n: st.cart.length };
}

function askLeave(href) {
  const g = draftGuard();
  if (!g) return false;
  const label = g.kind === 'purchase' ? 'فاتورة المشتريات' : 'الفاتورة';
  openSheet('تسيب ' + label + '؟', `
    <p class="tiny muted" style="margin-bottom:12px">فيها ${draftQtyLabel(g.n)} لسه ما اتحفظتش. عملتلك مسودة محفوظة على الجهاز — هتلاقيها زي ما هي لما ترجع للشاشة.</p>
    <button class="btn btn-primary btn-block" data-act="draft-stay">أكمل الفاتورة</button>
    <button class="btn btn-block" style="margin-top:8px" data-act="draft-leave" data-href="${esc(href || '')}">اخرج (المسودة محفوظة)</button>
  `);
  return true;
}

/* ---------------- ربط الأحداث ---------------- */
document.addEventListener('input', () => {
  const k = currentDraftKind();
  if (k) draftTouch(k);
});

window.addEventListener('hashchange', () => {
  const k = currentDraftKind();
  if (!k) return;
  const st = draftState(k);
  if (st && st.cart && st.cart.length) draftTouch(k, true);
});

window.addEventListener('beforeunload', (e) => {
  if (draftGuard()) { e.preventDefault(); e.returnValue = ''; return ''; }
});

document.addEventListener('visibilitychange', () => {
  const k = currentDraftKind();
  if (k) draftTouch(k, true);
});
