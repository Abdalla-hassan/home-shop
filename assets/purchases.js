/* ===================================================================
   المشتريات: فاتورة مشتريات، قائمة الفواتير، تفاصيلها، ومرتجع منها
   =================================================================== */
const S_PUR = { cart: [], supplierId: null, meta: { discount: 0, payment: 'cash', notes: '' }, filter: 'all', range: 'all' };

function purchaseTotals() {
  const subtotal = S_PUR.cart.reduce((a, i) => a + i.qty * i.unit_cost, 0);
  const total = Math.max(0, subtotal - (Number(S_PUR.meta.discount) || 0));
  return { subtotal, total };
}

function viewPurchases() {
  const all = (DB.data.purchases || []).slice().sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  const f = S_PUR.filter;
  const range = S_PUR.range || 'all';
  const inRange = (p) => {
    if (range === 'all') return true;
    const d = new Date((p.purchase_date || '') + 'T00:00:00');
    const now = new Date();
    if (range === 'month') return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return d.getFullYear() === prev.getFullYear() && d.getMonth() === prev.getMonth();
  };
  const list = all.filter((p) => inRange(p) && (f === 'all' || p.supplier_id === f));
  const suppliers = DB.data.suppliers || [];
  const sum = list.reduce((a, p) => a + Number(p.total), 0);

  const html = `
    <div class="segmented">
      <button class="chip ${range === 'all' ? 'active' : ''}" data-act="pur-range" data-id="all">كل الفترات</button>
      <button class="chip ${range === 'month' ? 'active' : ''}" data-act="pur-range" data-id="month">الشهر الحالي</button>
      <button class="chip ${range === 'prev' ? 'active' : ''}" data-act="pur-range" data-id="prev">الشهر اللي فات</button>
    </div>
    <div class="segmented">
      <button class="chip ${f === 'all' ? 'active' : ''}" data-act="pur-filter" data-id="all">كل الموردين</button>
      ${suppliers.map((s) => `<button class="chip ${f === s.id ? 'active' : ''}" data-act="pur-filter" data-id="${s.id}">${esc(s.name)}</button>`).join('')}
    </div>
    <div class="tiny muted" style="margin:2px 2px 10px">${list.length} فاتورة مشتريات • إجمالي ${money(sum)}</div>
    ${list.length ? `<div class="list">${list.map((p) => `
      <button class="row" data-act="pur-open" data-id="${p.id}">
        <div class="thumb">${esc((p.supplier_name || '؟').slice(0, 1))}</div>
        <div class="main">
          <div class="t">${esc(p.supplier_name || 'مورد')} <span class="tiny muted">رقم ${p.purchase_no}</span></div>
          <div class="s">${fmtDate(p.purchase_date)} • ${p.payment_type === 'credit' ? 'آجل' : 'كاش'}</div>
        </div>
        <div class="end"><div class="amt num">${money0(p.total)}</div><div class="sub">${esc(BIZ.currency)}</div></div>
      </button>`).join('')}</div>`
      : `<div class="card"><div class="empty"><div class="ic">${ICON.box}</div><h3>مفيش فواتير مشتريات</h3><p>ابدأ بفاتورة جديدة من الزرار فوق.</p></div></div>`}
  `;
  return { title: 'المشتريات', html, action: { act: 'pur-new', icon: ICON.plus } };
}

function viewPurchaseNew() {
  if (typeof draftRestore === 'function') draftRestore('purchase');
  const sup = (DB.data.suppliers || []).find((x) => x.id === S_PUR.supplierId);
  const prods = DB.data.products.filter((p) => p.is_active !== false);
  const t = purchaseTotals();
  const editPur = S_PUR.editId ? (DB.data.purchases || []).find((p) => p.id === S_PUR.editId) : null;

  const html = `
    ${typeof draftBannerHtml === 'function' ? draftBannerHtml('purchase') : ''}
    <div class="card">
      <div class="tiny muted" style="margin-bottom:6px">المورد</div>
      <button class="row" style="border:0;padding:0" data-act="pick-supplier">
        <div class="thumb">${esc(sup ? sup.name.slice(0, 1) : '؟')}</div>
        <div class="main">
          <div class="t">${sup ? esc(sup.name) : 'اختر المورد'}</div>
          <div class="s">${sup ? esc(sup.items || 'مورد') : 'اضغط للاختيار'}</div>
        </div>
        <div class="end"><span class="pill plain">تغيير</span></div>
      </button>
    </div>

    <div class="section-head"><h2>أضف أصناف</h2><button class="link" data-act="product-new">${ICON.plus} صنف جديد</button></div>
    <div class="list" id="pur-picker">
      ${prods.map((p) => {
        const inCart = S_PUR.cart.find((c) => c.product_id === p.id);
        const draft = (S_PUR.draft && S_PUR.draft[p.id]) || {};
        const pCost = draft.price != null ? draft.price : (inCart ? inCart.unit_cost : Number(p.cost_price) || 0);
        const pQty = draft.qty != null ? draft.qty : (inCart ? inCart.qty : 1);
        return `<div class="row" style="display:block">
          <div style="display:flex;gap:10px;align-items:center">
            <div class="thumb">${esc(p.name.slice(0, 1))}</div>
            <div class="main">
              <div class="t">${esc(p.name)}</div>
              <div class="s">متاح ${nfmt(p.stock_qty)}${p.unit ? ' ' + esc(p.unit) : ''}${inCart ? ' • في الفاتورة' : ''}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;margin-top:8px;flex-wrap:wrap">
            <span class="tiny muted">سعر الشراء</span>
            <input class="pick-price" data-id="${p.id}" type="number" step="0.01" inputmode="decimal" value="${roundMoney(pCost)}"
                   style="width:74px;height:32px;text-align:center;border:1px solid var(--line);border-radius:8px">
            <span class="tiny muted" style="margin-inline-start:4px">الكمية</span>
            <input class="pick-qty" data-id="${p.id}" type="number" step="${qtyStepAttr(p.unit)}" min="0.001" inputmode="decimal" value="${roundQty(pQty)}"
                   style="width:70px;height:32px;text-align:center;border:1px solid var(--line);border-radius:8px">
            <button class="btn btn-sm" style="margin-inline-start:auto" data-act="pur-add" data-id="${p.id}">${inCart ? 'تحديث' : ICON.plus + ' ضيف'}</button>
            <button class="icon-btn" style="width:32px;height:32px" data-act="product-edit" data-id="${p.id}" title="تعديل الصنف" aria-label="تعديل الصنف">${ICON.edit}</button>
          </div>
        </div>`;
      }).join('')}
    </div>

    <div class="section-head"><h2>الفاتورة</h2><span class="tiny muted">${S_PUR.cart.length} صنف</span></div>
    <div class="card" id="pur-cart">${purCartHtml()}</div>

    <div class="card" style="margin-top:14px">
      <label class="field"><span>خصم على الفاتورة</span><input id="p-discount" type="number" inputmode="decimal" value="${esc(S_PUR.meta.discount)}"></label>
      <label class="field"><span>ملاحظات</span><input id="p-notes" value="${esc(S_PUR.meta.notes)}" placeholder="رقم فاتورة المورد، تفاصيل…"></label>
      <div class="field" style="margin-bottom:0"><span>طريقة الدفع</span>
        <div class="segmented" style="padding-bottom:0">
          <button type="button" class="chip ${S_PUR.meta.payment === 'cash' ? 'active' : ''}" data-act="pur-pay" data-id="cash">كاش</button>
          <button type="button" class="chip ${S_PUR.meta.payment === 'credit' ? 'active' : ''}" data-act="pur-pay" data-id="credit">آجل</button>
        </div>
      </div>
    </div>

    <div class="sticky-cta no-print" style="margin-top:14px">
      <div class="sum"><div class="k">إجمالي الفاتورة</div><div class="v num" id="p-total">${money(t.total)}</div></div>
      <button class="btn" data-act="pur-cancel" style="min-width:74px">إلغاء</button>
      <button class="btn btn-primary" data-act="pur-save" ${S_PUR.cart.length ? '' : 'disabled'}>${editPur ? 'حفظ التعديل' : 'حفظ الفاتورة'}</button>
    </div>
  `;
  return {
    title: editPur ? ('تعديل فاتورة مشتريات رقم ' + editPur.purchase_no) : 'فاتورة مشتريات', html, back: true,
    after() {
      const d = $('#p-discount'), n = $('#p-notes');
      if (!window.__purCartDelegated) {
        window.__purCartDelegated = true;
        document.addEventListener('input', (e) => {
          const el = e.target;
          if (el.classList && (el.classList.contains('pick-qty') || el.classList.contains('pick-price'))) {
            S_PUR.draft = S_PUR.draft || {};
            const d = S_PUR.draft[el.dataset.id] || {};
            if (el.classList.contains('pick-qty')) d.qty = roundQty(el.value);
            else d.price = roundMoney(el.value);
            S_PUR.draft[el.dataset.id] = d;
            return;
          }
          const isQty = el.classList && el.classList.contains('pur-qty');
          const isPrice = el.classList && el.classList.contains('pur-price');
          if (!isQty && !isPrice) return;
          const c = S_PUR.cart.find((x) => x.product_id === el.dataset.id);
          if (!c) return;
          if (isQty) c.qty = roundQty(el.value);
          else c.unit_cost = Math.round((Number(el.value) || 0) * 100) / 100;
          const sum = document.querySelector('#psum-' + el.dataset.id);
          if (sum) sum.textContent = `${nfmt(c.qty)}${c.unit ? ' ' + c.unit : ''} × ${money(c.unit_cost)}`;
          const amt = document.querySelector('#pamt-' + el.dataset.id);
          if (amt) amt.textContent = money(c.qty * c.unit_cost);
          const tot = document.querySelector('#p-total');
          if (tot) tot.textContent = money(purchaseTotals().total);
          const tot2 = document.querySelector('#p-total2');
          if (tot2) tot2.textContent = money(purchaseTotals().total);
          const sub = document.querySelector('#p-sub');
          if (sub) sub.textContent = money(purchaseTotals().subtotal);
        });
      }
      if (d) d.addEventListener('input', () => { S_PUR.meta.discount = Number(d.value) || 0; $('#p-total').textContent = money(purchaseTotals().total); const box = $('#pur-cart'); if (box) box.innerHTML = purCartHtml(); });
      if (n) n.addEventListener('input', () => { S_PUR.meta.notes = n.value; });
    }
  };
}

function purCartHtml() {
  if (!S_PUR.cart.length) return `<div class="empty" style="padding:20px"><p>لسه مضفتش أصناف.</p></div>`;
  const t = purchaseTotals();
  return `
    ${S_PUR.cart.map((c) => `
      <div style="padding:10px 0;border-bottom:1px solid var(--line)">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline">
          <div class="t">${esc(c.name)} <button class="icon-btn" style="width:26px;height:26px;vertical-align:middle" data-act="product-edit" data-id="${c.product_id}" title="تعديل الصنف" aria-label="تعديل الصنف">${ICON.edit}</button></div>
          <div class="amt num" id="pamt-${c.product_id}">${money(c.qty * c.unit_cost)}</div>
        </div>
        <div class="s tiny muted" id="psum-${c.product_id}">${nfmt(c.qty)}${c.unit ? ' ' + esc(c.unit) : ''} × ${money(c.unit_cost)}</div>
        <div style="display:flex;gap:6px;align-items:center;margin-top:8px">
          <span class="tiny muted">سعر الشراء</span>
          <input class="pur-price" data-id="${c.product_id}" type="number" step="0.01" inputmode="decimal" value="${Math.round(Number(c.unit_cost) * 100) / 100}"
                 style="width:76px;height:34px;text-align:center;border:1px solid var(--line);border-radius:8px">
          <span class="tiny muted" style="margin-inline-start:6px">الكمية</span>
          <button class="icon-btn" style="width:32px;height:32px" data-act="pur-dec" data-id="${c.product_id}">−</button>
          <input class="pur-qty" data-id="${c.product_id}" type="number" step="${qtyStepAttr(c.unit)}" min="0.001" inputmode="decimal" value="${roundQty(c.qty)}"
                 style="width:68px;height:34px;text-align:center;border:1px solid var(--line);border-radius:8px">
          <button class="icon-btn" style="width:32px;height:32px" data-act="pur-inc" data-id="${c.product_id}">+</button>
        </div>
      </div>`).join('')}
    <div class="totals" style="margin-top:8px">
      <div class="line"><span>المجموع</span><b class="num" id="p-sub">${money(t.subtotal)}</b></div>
      ${Number(S_PUR.meta.discount) ? `<div class="line"><span>خصم</span><b class="num">− ${money(S_PUR.meta.discount)}</b></div>` : ''}
      <div class="line grand"><span>الإجمالي</span><b class="num" id="p-total2">${money(t.total)}</b></div>
    </div>`;
}

function supplierPicker() {
  const list = DB.data.suppliers || [];
  openSheet('اختر المورد', `
    <button class="btn btn-block" style="margin-bottom:12px" data-act="supplier-new">${ICON.plus} مورد جديد</button>
    <div class="list">
      ${list.map((s) => `<button class="row" data-act="pick-sup" data-id="${s.id}">
        <div class="thumb">${esc(s.name.slice(0, 1))}</div>
        <div class="main"><div class="t">${esc(s.name)}</div><div class="s">${esc(s.phone || s.items || 'مورد')}</div></div>
      </button>`).join('') || '<div class="row"><div class="main muted">مفيش موردين — ضيف مورد جديد</div></div>'}
    </div>
  `);
}

function supplierSheet(id) {
  const s = id ? (DB.data.suppliers || []).find((x) => x.id === id) : null;
  openSheet(s ? ('تعديل مورد — ' + s.name) : 'مورد جديد', `
    <form data-form="supplier">
      <input type="hidden" name="id" value="${s ? s.id : ''}">
      <label class="field"><span>اسم المورد</span><input name="name" value="${s ? esc(s.name) : ''}" required autofocus></label>
      <div class="grid-2">
        <label class="field"><span>التليفون</span><input name="phone" inputmode="tel" value="${s ? esc(s.phone || '') : ''}"></label>
        <label class="field"><span>بيتعامل في</span><input name="items" value="${s ? esc(s.items || '') : ''}" placeholder="شيكولاتة / مستلزمات"></label>
      </div>
      <label class="field"><span>ملاحظات</span><input name="notes" value="${s ? esc(s.notes || '') : ''}"></label>
      <button class="btn btn-primary btn-block" type="submit">${s ? 'حفظ التعديل' : 'إضافة المورد'}</button>
    </form>
  `);
}

function viewPurchase(id) {
  const p = (DB.data.purchases || []).find((x) => x.id === id);
  if (!p) return { title: 'فاتورة مشتريات', html: `<div class="card"><div class="empty"><h3>الفاتورة مش موجودة</h3></div></div>`, back: true };
  const its = (DB.data.purchase_items || []).filter((i) => i.purchase_id === id);
  const rets = (DB.data.returns || []).filter((r) => r.purchase_id === id);
  const retTotal = rets.reduce((a, r) => a + Number(r.amount || 0), 0);
  const retQtyOf = (productId) => rets.filter((r) => r.product_id === productId).reduce((a, r) => a + Number(r.qty || 0), 0);
  return {
    title: 'فاتورة مشتريات', back: true,
    html: `
    <div data-print>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
        <div><div class="tiny muted">فاتورة مشتريات</div><h2 style="font-size:20px">رقم ${p.purchase_no}</h2></div>
        <span class="pill ${p.payment_type === 'credit' ? 'new' : 'delivered'}" style="margin-top:4px">${p.payment_type === 'credit' ? 'آجل' : 'كاش'}</span>
      </div>
      <div style="display:flex;gap:14px;margin-top:12px;font-size:13px" class="muted">
        <span>${fmtDate(p.purchase_date)}</span><span>•</span><span>${esc(p.supplier_name || 'مورد')}</span>
      </div>
      ${p.updated_at ? `<div class="tiny muted" style="margin-top:8px;border-top:1px solid var(--line);padding-top:8px">اتعدلت ${fmtDate(String(p.updated_at).slice(0, 10))}</div>` : ''}
    </div>

    <div class="section-head"><h2>الأصناف</h2></div>
    <div class="list">
      ${its.map((i) => {
        const rq = retQtyOf(i.product_id);
        const orig = Number(i.qty) + rq;
        return `<div class="row">
        <div class="main"><div class="t">${esc(i.name)}</div><div class="s">${nfmt(orig)} × ${money(i.unit_cost)}${rq ? ` • مرتجع ${nfmt(rq)}` : ''}</div></div>
        <div class="end"><div class="amt num">${money0(orig * Number(i.unit_cost))}</div></div>
      </div>`; }).join('') || '<div class="row"><div class="main muted">مفيش أصناف</div></div>'}
    </div>

    <div class="card" style="margin-top:14px">
      <div class="totals">
        <div class="line"><span>المجموع</span><b class="num">${money(p.subtotal)}</b></div>
        ${Number(p.discount) ? `<div class="line"><span>خصم</span><b class="num">− ${money(p.discount)}</b></div>` : ''}
        <div class="line grand"><span>إجمالي الفاتورة</span><b class="num">${money(p.total)}</b></div>
        <div class="line"><span>طريقة الدفع</span><b>${p.payment_type === 'credit' ? 'آجل — على حساب المورد' : 'كاش — مدفوعة'}</b></div>
      </div>
      ${p.notes ? `<p class="tiny muted" style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px">${esc(p.notes)}</p>` : ''}
    </div>

    ${rets.length ? `
    <div class="section-head"><h2>المرتجعات</h2></div>
    <div class="list">
      ${rets.map((r) => `<div class="row">
        <div class="main"><div class="t">${esc(r.product_name || '')} • ${nfmt(r.qty)}</div><div class="s">${fmtDate((r.created_at || '').slice(0, 10))}${r.reason ? ' • ' + esc(r.reason) : ''}</div></div>
        <div class="end"><div class="amt num" style="color:#9A3A3A">− ${money0(r.amount)}</div></div>
      </div>`).join('')}
    </div>
    <div class="card" style="margin-top:10px"><div class="totals">
      <div class="line"><span>إجمالي المرتجع</span><b class="num" style="color:#9A3A3A">− ${money(retTotal)}</b></div>
      <div class="line grand"><span>الصافي بعد المرتجع</span><b class="num">${money(Number(p.total) - retTotal)}</b></div>
    </div></div>` : ''}

    </div>

    <div class="invoice-sheet doc-only" data-print-doc>
      <div class="inv-head">
        <div>
          <img class="inv-logo" src="assets/logo.png" alt="${esc(BIZ.name)}">
          <div class="name">${esc(BIZ.name)}</div>
          <div class="tag">${esc(BIZ.tagline || '')}</div>
          ${BIZ.phone ? `<div class="tag">${esc(BIZ.phone)}</div>` : ''}
        </div>
        <div class="inv-meta">
          <div><b>فاتورة مشتريات رقم ${p.purchase_no}</b></div>
          <div>${fmtDate(p.purchase_date)}</div>
          <div style="margin-top:4px"><span class="pill ${p.payment_type === 'credit' ? 'new' : 'delivered'}">${p.payment_type === 'credit' ? 'آجل' : 'كاش'}</span></div>
        </div>
      </div>
      <div class="inv-to">
        <div>
          <div class="lbl">المورد</div>
          <div style="font-weight:600">${esc(p.supplier_name || 'مورد')}</div>
        </div>
        <div style="text-align:end">
          <div class="lbl">طريقة الدفع</div>
          <div>${p.payment_type === 'credit' ? 'آجل — على حساب المورد' : 'كاش — مدفوعة'}</div>
        </div>
      </div>
      <table class="inv-table">
        <thead><tr><th>الصنف</th><th class="c">كمية</th><th class="e">سعر الشراء</th><th class="e">إجمالي</th></tr></thead>
        <tbody>
          ${its.map((i) => `<tr>
            <td>${esc(i.name)}</td>
            <td class="c num">${nfmt(i.qty)}</td>
            <td class="e num">${nfmt(i.unit_cost)}</td>
            <td class="e num">${nfmt(Number(i.qty) * Number(i.unit_cost))}</td>
          </tr>`).join('')}
        </tbody>
      </table>
      <div class="inv-foot">
        <div class="inv-note">${p.notes ? esc(p.notes) : (rets.length ? 'في مرتجعات على الفاتورة دي: ' + money(retTotal) : '')}</div>
        <div class="inv-totals">
          <div class="line"><span>المجموع</span><b class="num">${money(p.subtotal)}</b></div>
          ${Number(p.discount) ? `<div class="line"><span>خصم</span><b class="num">− ${money(p.discount)}</b></div>` : ''}
          <div class="line grand"><span>الإجمالي</span><b class="num">${money(p.total)}</b></div>
        </div>
      </div>
      <div class="inv-thanks">${esc(BIZ.name)} — ${esc(BIZ.tagline || '')}${BIZ.phone ? ' • ' + esc(BIZ.phone) : ''}</div>
    </div>

    <div class="no-print" style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
      <button class="btn btn-primary" style="flex:1;min-width:170px" data-act="invoice-image" data-kind="purchase" data-id="${p.id}">${ICON.image} مشاركة كصورة</button>
      <button class="btn" style="flex:1;min-width:150px" data-act="print" data-target="[data-print-doc]" data-title="فاتورة مشتريات ${esc(String(p.purchase_no))}">${ICON.print} طباعة / حفظ PDF</button>
      <button class="btn" style="flex:1;min-width:130px" data-act="pur-edit" data-id="${p.id}">تعديل الفاتورة</button>
      <button class="btn" style="flex:1;min-width:130px" data-act="pur-return" data-id="${p.id}" ${its.some((i) => Number(i.qty) > 0) ? '' : 'disabled'}>مرتجع من الفاتورة</button>
    </div>
  `,
    after() { if (typeof warmInvoiceImages === 'function') warmInvoiceImages(); }
  };
}

function purchaseInvoiceReturnSheet(purchaseId) {
  const p = (DB.data.purchases || []).find((x) => x.id === purchaseId);
  if (!p) return;
  const its = (DB.data.purchase_items || []).filter((i) => i.purchase_id === purchaseId && Number(i.qty) > 0);
  openSheet('مرتجع مشتريات — فاتورة ' + p.purchase_no, `
    <form data-form="purchase-invoice-return">
      <input type="hidden" name="purchase_id" value="${p.id}">
      <label class="field"><span>الصنف</span>
        <select name="item_id">
          ${its.map((i) => `<option value="${i.id}">${esc(i.name)} — متاح ${nfmt(i.qty)} × ${nfmt(i.unit_cost)}</option>`).join('')}
        </select>
      </label>
      <div class="grid-2">
        <label class="field"><span>الكمية المرتجعة</span><input name="qty" type="number" step="0.25" inputmode="decimal" required></label>
        <label class="field"><span>السبب</span><input name="reason" placeholder="بضاعة تالفة / غلط"></label>
      </div>
      <p class="tiny muted" style="margin-bottom:10px">بيرجّع الكمية من المخزون ويقلل المستحق للمورد بقيمة الشراء.</p>
      <button class="btn btn-primary btn-block" type="submit">تسجيل المرتجع</button>
    </form>
  `);
}

async function savePurchase() {
  // منع الحفظ مرتين من دوسة مزدوجة (ده كان بيعمل فاتورة مكررة)
  if (S_PUR.saving) return;
  S_PUR.saving = true;
  const btn = document.querySelector('[data-act="pur-save"]');
  if (btn) { btn.disabled = true; btn.dataset.wasDisabled = '0'; }
  try {
    await savePurchaseNow();
  } finally {
    S_PUR.saving = false;
    const b2 = document.querySelector('[data-act="pur-save"]');
    if (b2 && S_PUR.cart.length) b2.disabled = false;
  }
}

async function savePurchaseNow() {
  S_PUR.cart = S_PUR.cart.filter((c) => Number(c.qty) > 0);
  if (!S_PUR.cart.length) return toast('ضيف صنف واحد على الأقل');
  const t = purchaseTotals();
  const sup = (DB.data.suppliers || []).find((x) => x.id === S_PUR.supplierId);
  const editId = S_PUR.editId;
  try {
    if (editId) {
      const rec = await DB.updatePurchase(editId, {
        supplier_id: S_PUR.supplierId || null,
        supplier_name: sup ? sup.name : 'مورد',
        subtotal: t.subtotal,
        discount: Number(S_PUR.meta.discount) || 0,
        total: t.total,
        payment_type: S_PUR.meta.payment || 'cash',
        paid: (S_PUR.meta.payment === 'credit') ? 0 : t.total,
        notes: S_PUR.meta.notes || ''
      }, S_PUR.cart.map((c) => ({ product_id: c.product_id, name: c.name, qty: c.qty, unit_cost: c.unit_cost })));
      S_PUR.cart = []; S_PUR.supplierId = null; S_PUR.meta = { discount: 0, payment: 'cash', notes: '' }; S_PUR.editId = null;
      if (typeof draftClear === 'function') draftClear('purchase');
      toast('التعديل اتحفظ ✓');
      location.hash = '#/purchase/' + (rec && rec.id ? rec.id : editId);
      setTimeout(route, 80);
      return;
    }
    const rec = await DB.savePurchase({
      supplier_id: S_PUR.supplierId || null,
      supplier_name: sup ? sup.name : 'مورد',
      subtotal: t.subtotal,
      discount: Number(S_PUR.meta.discount) || 0,
      total: t.total,
      payment_type: S_PUR.meta.payment || 'cash',
      paid: (S_PUR.meta.payment === 'credit') ? 0 : t.total,
      notes: S_PUR.meta.notes || ''
    }, S_PUR.cart.map((c) => ({ product_id: c.product_id, name: c.name, qty: c.qty, unit_cost: c.unit_cost })));
    S_PUR.cart = []; S_PUR.supplierId = null; S_PUR.meta = { discount: 0, payment: 'cash', notes: '' };
    if (typeof draftClear === 'function') draftClear('purchase');
    toast('الفاتورة اتحفظت ✓');
    location.hash = '#/purchase/' + rec.id;
    setTimeout(route, 80);
  } catch (e) {
    console.error(e);
    toast('مشكلة في الحفظ: ' + (e.message || '').slice(0, 40));
  }
}
