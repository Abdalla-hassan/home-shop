/* ===================================================================
   الطلبات: القائمة، التفاصيل، إنشاء طلب، الفاتورة
   =================================================================== */

function viewOrders() {
  const all = DB.data.orders.slice().sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  const f = S.orderFilter;
  const list = f === 'all' ? all : all.filter((o) => o.status === f);
  const tabs = [['all', 'الكل'], ['new', 'جديد'], ['confirmed', 'مؤكد'], ['reserved', 'المحجوز'], ['delivered', 'تم التسليم'], ['canceled', 'ملغي']];
  const sum = list.filter((o) => isSale(o)).reduce((a, o) => a + Number(o.total), 0);
  const resSum = list.filter((o) => o.status === 'reserved').reduce((a, o) => a + Number(o.total), 0);
  const bits = [`${list.length} ${list.length === 1 ? 'طلب' : 'طلبات'}`];
  if (list.some((o) => isSale(o))) bits.push(`مبيعات ${money(sum)}`);
  if (resSum) bits.push(`حجوزات ${money(resSum)} (مش محسوبة مبيعات)`);

  const html = `
    <div class="segmented">
      ${tabs.map(([k, l]) => `<button class="chip ${f === k ? 'active' : ''}" data-act="orders-filter" data-id="${k}">${l}</button>`).join('')}
    </div>
    <div class="tiny muted" style="margin:2px 2px 10px">${bits.join(' • ')}</div>
    ${list.length ? `<div class="list">${list.map(orderRow).join('')}</div>`
      : `<div class="card"><div class="empty"><div class="ic">${ICON.cart}</div><h3>مفيش طلبات هنا</h3><p>جرّب فلتر تاني أو ابدأ طلب جديد.</p></div></div>`}
  `;
  return { title: 'الطلبات', html, action: { act: 'order-new', icon: ICON.plus } };
}

function viewOrder(id) {
  const o = DB.data.orders.find((x) => x.id === id);
  if (!o) return { title: 'الطلب', html: `<div class="card"><div class="empty"><h3>الطلب مش موجود</h3></div></div>`, back: true };
  const its = items(id);
  const st = STATUS[o.status] || STATUS.new;
  const profit = orderProfit(o);
  const remaining = Number(o.total) - Number(o.paid || 0);

  const html = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
        <div>
          <div class="tiny muted">طلب رقم</div>
          <h2 style="font-size:20px">#${o.order_no}</h2>
        </div>
        <span class="pill ${st.cls}" style="margin-top:4px">${st.label}</span>
      </div>
      <div style="display:flex;gap:14px;margin-top:12px;font-size:13px" class="muted">
        <span>${fmtDate(o.order_date)}</span>
        <span>•</span>
        <span>${esc(o.customer_name || 'عميل')}</span>
      </div>
      ${o.updated_at ? `<div class="tiny muted" style="margin-top:8px;border-top:1px solid var(--line);padding-top:8px">اتعدلت ${fmtDate(String(o.updated_at).slice(0, 10))}</div>` : ''}
    </div>

    <div class="section-head"><h2>الأصناف</h2></div>
    <div class="list">
      ${its.map((i) => `
        <div class="row">
          <div class="main"><div class="t">${esc(i.name)}</div><div class="s">${nfmt(i.qty)} × ${money(i.unit_price)}</div>
            ${Number(i.unit_price) < Number(i.cost_price) ? `<div class="tiny" style="color:var(--red)">تحت التكلفة — التكلفة ${money(i.cost_price)}</div>` : ''}</div>
          <div class="end"><div class="amt num">${money0(Number(i.qty) * Number(i.unit_price))}</div></div>
        </div>`).join('') || '<div class="row"><div class="main muted">مفيش أصناف</div></div>'}
    </div>

    <div class="card" style="margin-top:14px">
      <div class="totals">
        <div class="line"><span>الإجمالي قبل الخصم</span><b class="num">${money(o.subtotal)}</b></div>
        ${Number(o.discount) ? `<div class="line"><span>خصم</span><b class="num">− ${money(o.discount)}</b></div>` : ''}
        ${Number(o.delivery_fee) ? `<div class="line"><span>توصيل</span><b class="num">${money(o.delivery_fee)}</b></div>` : ''}
        <div class="line grand"><span>المطلوب</span><b class="num">${money(o.total)}</b></div>
        <div class="line"><span>طريقة الدفع</span><b>${o.payment_type === 'reserve' ? 'حجز — مش محسوب مبيعات' : (o.payment_type === 'credit' ? 'آجل' : 'كاش')}</b></div>
        ${Number(o.paid) ? `<div class="line"><span>مدفوع</span><b class="num">${money(o.paid)}</b></div>` : ''}
        ${remaining > 0 && Number(o.paid) ? `<div class="line"><span>الباقي</span><b class="num" style="color:var(--red)">${money(remaining)}</b></div>` : ''}
        ${isSale(o) ? `<div class="line"><span>ربح الطلب</span><b class="num" style="color:var(--green)">${money(profit)}</b></div>` : ''}
      </div>
      ${o.notes ? `<p class="tiny muted" style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px">${esc(o.notes)}</p>` : ''}
    </div>

    ${isReserved(o) ? `
    <div class="card" style="margin-top:14px;border-color:var(--amber)">
      <div class="tiny" style="color:var(--amber)">حجز — الكمية محفوظة للعميل ومش محسوبة مبيعات ولا ربح</div>
      <div style="display:flex;gap:8px;margin-top:10px">
        <button class="btn btn-primary" style="flex:1" data-act="reserve-convert" data-id="${o.id}">تحويل لمبيعات</button>
        <button class="btn" data-act="reserve-cancel" data-id="${o.id}" style="color:var(--red)">إلغاء الحجز</button>
      </div>
    </div>` : `
    <div class="section-head"><h2>تغيير الحالة</h2></div>
    <div class="segmented">
      ${Object.entries(STATUS).filter(([k]) => k !== 'reserved').map(([k, v]) => `<button class="chip ${o.status === k ? 'active' : ''}" data-act="set-status" data-id="${o.id}" data-status="${k}">${v.label}</button>`).join('')}
    </div>`}

    <div style="display:flex;gap:8px;margin-top:16px">
      <button class="btn btn-primary" style="flex:1" data-act="invoice" data-id="${o.id}">${ICON.print} الفاتورة</button>
      ${o.status !== 'canceled' ? `<button class="btn" data-act="order-edit" data-id="${o.id}">تعديل</button>` : ''}
      ${isReserved(o) ? '' : `<button class="btn" data-act="sale-return" data-id="${o.id}">مرتجع</button>`}
      ${Number(o.paid) < Number(o.total) && isSale(o) ? `<button class="btn" data-act="mark-paid" data-id="${o.id}">${ICON.wallet} تم التحصيل</button>` : ''}
    </div>
    <button class="btn btn-ghost btn-block" style="margin-top:8px;color:var(--red)" data-act="order-del" data-id="${o.id}">حذف الطلب</button>
  `;
  return { title: 'تفاصيل الطلب', html, back: true };
}

/* ---------------- طلب جديد ---------------- */
function cartTotals() {
  const subtotal = S.cart.reduce((a, i) => a + i.qty * i.unit_price, 0);
  const total = subtotal - (Number(S.meta.discount) || 0) + (Number(S.meta.delivery) || 0);
  return { subtotal, total: Math.max(0, total) };
}

function viewNewOrder() {
  if (typeof draftRestore === 'function') draftRestore('order');
  S.meta = S.meta || { delivery: 0, discount: 0, notes: '', payment: 'cash' };
  if (!S.meta.payment) S.meta.payment = 'cash';
  if (!S.customerId) { const d = DB.data.customers.find((c) => c.is_default); if (d) S.customerId = d.id; }
  const cust = DB.data.customers.find((c) => c.id === S.customerId);
  const prods = DB.data.products.filter((p) => p.is_active !== false);
  const t = cartTotals();
  const editOrder = S.editOrderId ? DB.data.orders.find((o) => o.id === S.editOrderId) : null;

  const html = `
    ${typeof draftBannerHtml === 'function' ? draftBannerHtml('order') : ''}
    <div class="card">
      <div class="tiny muted" style="margin-bottom:6px">العميل</div>
      <button class="row" style="border:0;padding:0" data-act="pick-customer">
        <div class="thumb">${esc(cust ? cust.name.slice(0, 1) : '؟')}</div>
        <div class="main">
          <div class="t">${cust ? esc(cust.name) : 'اختر عميل'}</div>
          <div class="s">${cust && cust.phone ? esc(cust.phone) : 'اضغط للاختيار أو الإضافة'}</div>
        </div>
        <div class="end"><span class="pill plain">تغيير</span></div>
      </button>
    </div>

    <div class="section-head"><h2>أضف أصناف</h2><button class="link" data-act="product-new">${ICON.plus} صنف جديد</button></div>
    <div class="search">${ICON.search}<input id="add-search" placeholder="دوّر على صنف تضيفه…" value="${esc(S.addSearch || '')}"></div>
    <div class="list" id="prod-picker">
      ${prods.filter((p) => !S.addSearch || p.name.includes(S.addSearch)).slice(0, 40).map((p) => {
        const inCart = S.cart.find((c) => c.product_id === p.id);
        const draft = (S.draft && S.draft[p.id]) || {};
        const pPrice = draft.price != null ? draft.price : (inCart ? inCart.unit_price : Number(p.sale_price));
        const pQty = draft.qty != null ? draft.qty : (inCart ? inCart.qty : 1);
        return `<div class="row" style="display:block">
          <div style="display:flex;gap:10px;align-items:center">
            <div class="thumb">${esc(p.name.slice(0, 1))}</div>
            <div class="main">
              <div class="t">${esc(p.name)}</div>
              <div class="s">متاح ${nfmt(Math.max(0, Number(p.stock_qty) - reservedQty(p.id)))}${p.unit ? ' ' + esc(p.unit) : ''}${reservedQty(p.id) ? ' • محجوز ' + nfmt(reservedQty(p.id)) : ''}${inCart ? ' • في الفاتورة' : ''}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;margin-top:8px;flex-wrap:wrap">
            <span class="tiny muted">السعر</span>
            <input class="pick-price" data-id="${p.id}" type="number" step="0.01" inputmode="decimal" value="${roundMoney(pPrice)}"
                   style="width:74px;height:32px;text-align:center;border:1px solid var(--line);border-radius:8px">
            <span class="tiny muted" style="margin-inline-start:4px">الكمية</span>
            <input class="pick-qty" data-id="${p.id}" type="number" step="${qtyStepAttr(p.unit)}" min="0.001" inputmode="decimal" value="${roundQty(pQty)}"
                   style="width:70px;height:32px;text-align:center;border:1px solid var(--line);border-radius:8px">
            <button class="btn btn-sm" style="margin-inline-start:auto" data-act="cart-add" data-id="${p.id}">${inCart ? 'تحديث' : ICON.plus + ' ضيف'}</button>
            <button class="icon-btn" style="width:32px;height:32px" data-act="product-edit" data-id="${p.id}" title="تعديل الصنف" aria-label="تعديل الصنف">${ICON.edit}</button>
          </div>
          <div class="tiny" id="pwarn-${p.id}" style="color:var(--red);margin-top:4px;${Number(pPrice) < Number(p.cost_price) ? '' : 'display:none'}">تحت التكلفة — التكلفة ${money(p.cost_price)} والسعر ${money(pPrice)}</div>
        </div>`;
      }).join('')}
    </div>

    <div class="section-head"><h2>الطلب</h2><span class="tiny muted">${S.cart.length} صنف</span></div>
    <div class="card" id="cart-box">${cartHtml()}</div>

    <div class="card" style="margin-top:14px">
      <div class="grid-2">
        <label class="field"><span>توصيل</span><input id="f-delivery" type="number" inputmode="decimal" value="${esc(S.meta.delivery)}"></label>
        <label class="field"><span>خصم</span><input id="f-discount" type="number" inputmode="decimal" value="${esc(S.meta.discount)}"></label>
      </div>
      <label class="field"><span>ملاحظات</span><input id="f-notes" value="${esc(S.meta.notes)}" placeholder="ميعاد التوصيل، تفاصيل…"></label>
      ${S.meta.payment === 'reserve' ? `<p class="tiny" style="color:var(--amber);margin-bottom:8px">الحجز مش بيتحسب مبيعات ولا ربح، والكمية بتتحفظ للعميل لحد ما تحوّله لمبيعات أو تلغيه.</p>` : ''}
      <div class="field" style="margin-bottom:0"><span>طريقة الدفع</span>
        <div class="segmented" style="padding-bottom:0">
          <button type="button" class="chip ${S.meta.payment === 'cash' ? 'active' : ''}" data-act="pay-type" data-id="cash">كاش</button>
          <button type="button" class="chip ${S.meta.payment === 'credit' ? 'active' : ''}" data-act="pay-type" data-id="credit">آجل</button>
          <button type="button" class="chip ${S.meta.payment === 'reserve' ? 'active' : ''}" data-act="pay-type" data-id="reserve">حجز</button>
        </div>
      </div>
    </div>

    <div class="sticky-cta no-print" style="margin-top:14px">
      <div class="sum"><div class="k">الإجمالي</div><div class="v num" id="cta-total">${money(t.total)}</div></div>
      <button class="btn" data-act="order-cancel" style="min-width:74px">إلغاء</button>
      <button class="btn btn-primary" data-act="save-order" ${S.cart.length ? '' : 'disabled'}>${editOrder ? 'حفظ التعديل' : 'حفظ الطلب'}</button>
    </div>
  `;
  return {
    title: editOrder ? ('تعديل طلب #' + editOrder.order_no) : 'طلب جديد', html, back: true,
    after() {
      const inp = $('#add-search');
      if (inp) inp.addEventListener('input', (e) => {
        S.addSearch = e.target.value;
        const caret = e.target.selectionStart;
        route();
        const again = $('#add-search');
        if (again) { again.focus(); again.setSelectionRange(caret, caret); }
      });
      if (!window.__cartDelegated) {
        window.__cartDelegated = true;
        document.addEventListener('input', (e) => {
          const el = e.target;
          if (el.classList && (el.classList.contains('pick-qty') || el.classList.contains('pick-price'))) {
            S.draft = S.draft || {};
            const d = S.draft[el.dataset.id] || {};
            if (el.classList.contains('pick-qty')) d.qty = roundQty(el.value);
            else d.price = roundMoney(el.value);
            S.draft[el.dataset.id] = d;
            const pr = DB.data.products.find((x) => x.id === el.dataset.id);
            const w = document.querySelector('#pwarn-' + el.dataset.id);
            if (pr && w) {
              const price = d.price != null ? d.price : Number(pr.sale_price);
              const under = Number(price) < Number(pr.cost_price);
              w.style.display = under ? '' : 'none';
              if (under) w.textContent = `تحت التكلفة — التكلفة ${money(pr.cost_price)} والسعر ${money(price)}`;
            }
            return;
          }
          if (el.classList && el.classList.contains('qty-in')) {
            const c = S.cart.find((x) => x.product_id === el.dataset.id);
            if (!c) return;
            c.qty = roundQty(el.value);
            refreshCartLine(el.dataset.id);
          } else if (el.classList && el.classList.contains('sale-price')) {
            const c = S.cart.find((x) => x.product_id === el.dataset.id);
            if (!c) return;
            c.unit_price = Math.round((Number(el.value) || 0) * 100) / 100;
            refreshCartLine(el.dataset.id);
          }
        });
      }
      ['delivery', 'discount', 'notes'].forEach((k) => {
        const el = $('#f-' + k);
        if (!el) return;
        el.addEventListener('input', () => {
          S.meta[k] = k === 'notes' ? el.value : Number(el.value) || 0;
          $('#cta-total').textContent = money(cartTotals().total);
          const box = $('#cart-box');
          if (box) box.innerHTML = cartHtml();
        });
      });
    }
  };
}

function cartHtml() {
  if (!S.cart.length) return `<div class="empty" style="padding:20px"><p>لسه مضفتش أصناف. اختار من القائمة فوق.</p></div>`;
  const t = cartTotals();
  return `
    ${S.cart.map((c) => `
      <div style="padding:10px 0;border-bottom:1px solid var(--line)">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline">
          <div class="t">${esc(c.name)} <button class="icon-btn" style="width:26px;height:26px;vertical-align:middle" data-act="product-edit" data-id="${c.product_id}" title="تعديل الصنف" aria-label="تعديل الصنف">${ICON.edit}</button></div>
          <div class="amt num" id="amt-${c.product_id}">${money(c.unit_price * c.qty)}</div>
        </div>
        <div class="s tiny muted" id="sum-${c.product_id}">${money(c.unit_price)} × ${nfmt(c.qty)}${c.unit ? ' ' + esc(c.unit) : ''}</div>
        ${Number(c.unit_price) < Number(c.cost_price) ? `<div class="tiny" id="warn-${c.product_id}" style="color:var(--red);margin-top:2px">تحت التكلفة — التكلفة ${money(c.cost_price)} والسعر ${money(c.unit_price)}</div>` : ''}
        <div style="display:flex;gap:6px;align-items:center;margin-top:8px">
          <span class="tiny muted">السعر</span>
          <input class="sale-price" data-id="${c.product_id}" type="number" step="0.01" inputmode="decimal" value="${roundQty(c.unit_price)}"
                 style="width:76px;height:34px;text-align:center;border:1px solid var(--line);border-radius:8px">
          <span class="tiny muted" style="margin-inline-start:6px">الكمية</span>
          <button class="icon-btn" style="width:32px;height:32px" data-act="cart-dec" data-id="${c.product_id}">−</button>
          <input class="qty-in" data-id="${c.product_id}" type="number" step="${qtyStepAttr(c.unit)}" min="0.001" inputmode="decimal" value="${roundQty(c.qty)}"
                 style="width:68px;height:34px;text-align:center;border:1px solid var(--line);border-radius:8px">
          <button class="icon-btn" style="width:32px;height:32px" data-act="cart-inc" data-id="${c.product_id}">+</button>
        </div>
      </div>`).join('')}
    <div class="totals" style="margin-top:8px">
      <div class="line"><span>المجموع</span><b class="num" id="t-sub">${money(t.subtotal)}</b></div>
      ${Number(S.meta.discount) ? `<div class="line"><span>خصم</span><b class="num">− ${money(S.meta.discount)}</b></div>` : ''}
      ${Number(S.meta.delivery) ? `<div class="line"><span>توصيل</span><b class="num">${money(S.meta.delivery)}</b></div>` : ''}
      <div class="line grand"><span>الإجمالي</span><b class="num">${money(t.total)}</b></div>
    </div>`;
}

function refreshCartLine(pid) {
  const c = S.cart.find((x) => x.product_id === pid);
  if (!c) return;
  const sum = document.querySelector('#sum-' + pid);
  if (sum) sum.textContent = `${money(c.unit_price)} × ${nfmt(c.qty)}${c.unit ? ' ' + c.unit : ''}`;
  const amt = document.querySelector('#amt-' + pid);
  if (amt) amt.textContent = money(c.unit_price * c.qty);
  const warn = document.querySelector('#warn-' + pid);
  const under = Number(c.unit_price) < Number(c.cost_price);
  if (warn && !under) warn.remove();
  if (!warn && under) {
    const row = amt && amt.closest('div[style*="border-bottom"]');
    if (row) row.insertAdjacentHTML('beforeend', `<div class="tiny" id="warn-${pid}" style="color:var(--red);margin-top:2px">تحت التكلفة — التكلفة ${money(c.cost_price)} والسعر ${money(c.unit_price)}</div>`);
  } else if (warn && under) {
    warn.textContent = `تحت التكلفة — التكلفة ${money(c.cost_price)} والسعر ${money(c.unit_price)}`;
  }
  const sub = document.querySelector('#t-sub');
  if (sub) sub.textContent = money(cartTotals().subtotal);
  const box = document.querySelector('#cart-box');
  if (box) {
    const totals = box.querySelector('.totals');
    if (totals) {
      const t = cartTotals();
      const vals = totals.querySelectorAll('.line b');
      const last = vals[vals.length - 1];
      if (last) last.textContent = money(t.total);
    }
  }
  const cta = document.querySelector('#cta-total');
  if (cta) cta.textContent = money(cartTotals().total);
}

function customerPicker() {
  const list = DB.data.customers;
  openSheet('اختر عميل', `
    <button class="btn btn-block" style="margin-bottom:12px" data-act="customer-new">${ICON.plus} عميل جديد</button>
    <div class="list">
      ${list.map((c) => `<button class="row" data-act="pick-cust" data-id="${c.id}">
        <div class="thumb">${esc(c.name.slice(0, 1))}</div>
        <div class="main"><div class="t">${esc(c.name)}</div><div class="s">${esc(c.phone || 'بدون رقم')}</div></div>
      </button>`).join('')}
    </div>
  `);
}

/* ---------------- الفاتورة ---------------- */
/* ---------- مشاركة الفاتورة بلينك شغال (صفحة view.html) ---------- */
function invoicePayload(o) {
  const its = items(o.id);
  return {
    v: 1,
    no: o.order_no,
    d: o.order_date || String(o.created_at || '').slice(0, 10),
    c: o.customer_name || 'عميل',
    pt: o.payment_type === 'credit' ? 'credit' : 'cash',
    sub: Number(o.subtotal) || 0,
    disc: Number(o.discount) || 0,
    del: Number(o.delivery_fee) || 0,
    tot: Number(o.total) || 0,
    notes: o.notes || '',
    items: its.map((i) => ({ n: i.name, q: Number(i.qty) || 0, p: Number(i.unit_price) || 0 }))
  };
}

function b64url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function invoiceShareUrl(o) {
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  return base + 'view.html#' + b64url(JSON.stringify(invoicePayload(o)));
}

async function shareInvoice(id) {
  const o = DB.data.orders.find((x) => x.id === id);
  if (!o) return;
  const url = invoiceShareUrl(o);
  if (navigator.share) {
    try {
      await navigator.share({ title: 'فاتورة #' + o.order_no + ' — ' + BIZ.name, text: 'فاتورة #' + o.order_no, url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('لينك الفاتورة اتنسخ — ابعته على واتساب');
  } catch (e) {
    openSheet('لينك الفاتورة', '<p class="tiny muted" style="margin-bottom:8px">انسخ اللينك وابعته للعميل:</p>'
      + '<textarea class="input" rows="4" readonly style="direction:ltr;font-size:11px" onclick="this.select()">' + esc(url) + '</textarea>');
  }
}

function viewInvoice(id) {
  const o = DB.data.orders.find((x) => x.id === id);
  if (!o) return { title: 'الفاتورة', html: `<div class="card"><div class="empty"><h3>الفاتورة مش موجودة</h3></div></div>`, back: true };
  const its = items(id);
  const cust = DB.data.customers.find((c) => c.id === o.customer_id);
  const st = STATUS[o.status] || STATUS.new;

  const html = `
    <div class="invoice-wrap">
      <div class="invoice-sheet">
        <div class="inv-head">
          <div>
            <img class="inv-logo" src="assets/logo.png" alt="${esc(BIZ.name)}">
            <div class="name">${esc(BIZ.name)}</div>
            <div class="tag">${esc(BIZ.tagline)}</div>
            ${BIZ.phone ? `<div class="tag">${esc(BIZ.phone)}</div>` : ''}
          </div>
          <div class="inv-meta">
            <div><b>فاتورة رقم ${o.order_no}</b></div>
            <div>${fmtDate(o.order_date)}</div>
            <div style="margin-top:4px"><span class="pill ${st.cls}">${st.label}</span></div>
          </div>
        </div>
        <div class="inv-to">
          <div>
            <div class="lbl">العميل</div>
            <div style="font-weight:600">${esc(o.customer_name || 'عميل')}</div>
            ${cust && cust.phone ? `<div class="lbl">${esc(cust.phone)}</div>` : ''}
          </div>
          <div style="text-align:end">
            <div class="lbl">طريقة الدفع</div>
            <div>${o.payment_type === 'credit' ? 'آجل — على الحساب' : 'كاش / مدفوع'}</div>
          </div>
        </div>
        <table class="inv-table">
          <thead><tr><th>الصنف</th><th class="c">كمية</th><th class="e">سعر</th><th class="e">إجمالي</th></tr></thead>
          <tbody>
            ${its.map((i) => `<tr>
              <td>${esc(i.name)}</td>
              <td class="c num">${nfmt(i.qty)}</td>
              <td class="e num">${nfmt(i.unit_price)}</td>
              <td class="e num">${nfmt(Number(i.qty) * Number(i.unit_price))}</td>
            </tr>`).join('')}
          </tbody>
        </table>
        <div class="inv-foot">
          <div class="inv-note">${o.notes ? esc(o.notes) : 'شكراً لطلبك'}</div>
          <div class="inv-totals">
            <div class="line"><span>المجموع</span><b class="num">${money(o.subtotal)}</b></div>
            ${Number(o.discount) ? `<div class="line"><span>خصم</span><b class="num">− ${money(o.discount)}</b></div>` : ''}
            ${Number(o.delivery_fee) ? `<div class="line"><span>توصيل</span><b class="num">${money(o.delivery_fee)}</b></div>` : ''}
            <div class="line grand"><span>الإجمالي</span><b class="num">${money(o.total)}</b></div>
          </div>
        </div>
        <div class="inv-thanks">${esc(BIZ.name)} — ${esc(BIZ.tagline)}${BIZ.phone ? ' • ' + esc(BIZ.phone) : ''}</div>
        <div class="inv-qr">
          <img src="assets/whatsapp-qr.png" alt="QR جروب واتساب">
          <div>انضم لجروب COCO CRUSH على واتساب</div>
        </div>
      </div>
    </div>
    <div class="no-print" style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">
      <button class="btn btn-primary" style="flex:1;min-width:170px" data-act="invoice-image" data-kind="sale" data-id="${o.id}">${ICON.image} مشاركة كصورة</button>
      <button class="btn" style="flex:1;min-width:150px" data-act="print" data-target=".invoice-sheet" data-title="فاتورة ${esc(String(o.order_no))}">${ICON.print} طباعة / حفظ PDF</button>
      <button class="btn" style="flex:1;min-width:130px" data-act="invoice-share" data-id="${o.id}">${ICON.share || ''} مشاركة كلينك</button>
      <button class="btn" style="flex:1;min-width:130px" data-act="order-open" data-id="${o.id}">تفاصيل الطلب</button>
    </div>
  `;
  return {
    title: 'الفاتورة', html, back: true,
    after() { if (typeof warmInvoiceImages === 'function') warmInvoiceImages(); }
  };
}

async function saveOrder() {
  // منع الحفظ مرتين من دوسة مزدوجة
  if (S.saving) return;
  S.saving = true;
  const btn = document.querySelector('[data-act="save-order"]');
  if (btn) btn.disabled = true;
  try {
    await saveOrderNow();
  } finally {
    S.saving = false;
    const b2 = document.querySelector('[data-act="save-order"]');
    if (b2 && S.cart.length) b2.disabled = false;
  }
}

async function saveOrderNow() {
  S.cart = S.cart.filter((c) => Number(c.qty) > 0);
  if (!S.cart.length) return toast('ضيف صنف واحد على الأقل');
  const t = cartTotals();
  const cust = DB.data.customers.find((c) => c.id === S.customerId);
  const editId = S.editOrderId;
  const oldOrder = editId ? DB.data.orders.find((o) => o.id === editId) : null;
  try {
    if (editId && oldOrder) {
      const paid = (S.meta.payment === 'credit') ? Math.min(Number(oldOrder.paid || 0), t.total) : t.total;
      const rec = await DB.updateOrder(editId, {
        customer_id: S.customerId || null,
        customer_name: cust ? cust.name : 'نقدي',
        subtotal: t.subtotal,
        discount: Number(S.meta.discount) || 0,
        delivery_fee: Number(S.meta.delivery) || 0,
        total: t.total,
        payment_type: S.meta.payment || 'cash',
        paid,
        notes: S.meta.notes || ''
      }, S.cart.map((c) => ({
        product_id: c.product_id, name: c.name, unit: c.unit,
        qty: c.qty, unit_price: c.unit_price, cost_price: c.cost_price
      })));
      S.cart = [];
      S.meta = { delivery: 0, discount: 0, notes: '', payment: 'cash' };
      S.customerId = null;
      S.addSearch = '';
      S.editOrderId = null;
      if (typeof draftClear === 'function') draftClear('order');
      toast('التعديل اتحفظ ✓');
      go('#/order/' + (rec && rec.id ? rec.id : editId));
      return;
    }
    const isRes = S.meta.payment === 'reserve';
    const order = await DB.createOrder({
      customer_id: S.customerId || null,
      customer_name: cust ? cust.name : 'نقدي',
      subtotal: t.subtotal,
      discount: Number(S.meta.discount) || 0,
      delivery_fee: Number(S.meta.delivery) || 0,
      total: t.total,
      payment_type: isRes ? 'reserve' : (S.meta.payment || 'cash'),
      paid: (S.meta.payment === 'cash') ? t.total : 0,
      status: isRes ? 'reserved' : 'new',
      notes: S.meta.notes || ''
    }, S.cart.map((c) => ({
      product_id: c.product_id, name: c.name, unit: c.unit,
      qty: c.qty, unit_price: c.unit_price, cost_price: c.cost_price
    })));
    S.cart = [];
    S.meta = { delivery: 0, discount: 0, notes: '', payment: 'cash' };
    S.customerId = null;
    S.addSearch = '';
    if (typeof draftClear === 'function') draftClear('order');
    toast('الطلب اتحفظ ✓');
    go('#/order/' + order.id);
  } catch (e) {
    console.error(e);
    toast('مشكلة في الحفظ: ' + (e.message || '').slice(0, 40));
  }
}


function reserveCancelSheet(orderId) {
  const o = DB.data.orders.find((x) => x.id === orderId);
  if (!o) return;
  openSheet('إلغاء حجز — طلب #' + o.order_no, `
    <div class="card" style="margin-bottom:12px">
      <p class="tiny muted">هيتلغى الحجز والكمية المحجوزة هتتحرر. الحجز مش محسوب مبيعات فمفيش أثر على الأرقام.</p>
      <div class="totals" style="margin-top:8px"><div class="line grand"><span>إجمالي الحجز</span><b class="num">${money(o.total)}</b></div></div>
    </div>
    <button class="btn btn-primary btn-block" data-act="reserve-cancel-do" data-id="${o.id}" style="background:var(--red);border-color:var(--red)">إلغاء الحجز</button>
  `);
}

function reserveConvertSheet(orderId) {
  const o = DB.data.orders.find((x) => x.id === orderId);
  if (!o) return;
  openSheet('تحويل حجز لمبيعات — طلب #' + o.order_no, `
    <div class="card" style="margin-bottom:12px">
      <p class="tiny muted">هيتحول الحجز لمبيعات، والمخزون هيتخصم، والطلب هيبدأ يتحسب في المبيعات والربح.</p>
      <div class="totals" style="margin-top:8px"><div class="line grand"><span>إجمالي الطلب</span><b class="num">${money(o.total)}</b></div></div>
    </div>
    <button class="btn btn-primary btn-block" data-act="reserve-do" data-id="${o.id}" data-pay="cash">تحويل — كاش (مدفوع)</button>
    <button class="btn btn-block" style="margin-top:8px" data-act="reserve-do" data-id="${o.id}" data-pay="credit">تحويل — آجل (على الحساب)</button>
  `);
}

function saleReturnSheet(orderId) {
  const o = DB.data.orders.find((x) => x.id === orderId);
  if (!o) return;
  const its = items(orderId).filter((i) => Number(i.qty) > 0);
  openSheet('مرتجع مبيعات — طلب ' + o.order_no, `
    <form data-form="sale-return">
      <input type="hidden" name="order_id" value="${o.id}">
      <label class="field"><span>الصنف</span>
        <select name="item_id">
          ${its.map((i) => `<option value="${i.id}">${esc(i.name)} — متاح ${nfmt(i.qty)} × ${nfmt(i.unit_price)}</option>`).join('')}
        </select>
      </label>
      <div class="grid-2">
        <label class="field"><span>الكمية المرتجعة</span><input name="qty" type="number" step="0.25" inputmode="decimal" required></label>
        <label class="field"><span>السبب</span><input name="reason" placeholder="تالف / العميل رجّع"></label>
      </div>
      <p class="tiny muted" style="margin-bottom:10px">المرتجع بيرجّع الكمية للمخزون، وبيقلل إجمالي الفاتورة والربح بنفس القيمة.</p>
      <button class="btn btn-primary btn-block" type="submit">تسجيل المرتجع</button>
    </form>
  `);
}
