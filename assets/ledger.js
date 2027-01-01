/* ===================================================================
   الأصناف: جدول مفصّل + كارت الصنف بكل حركاته وفلاتر
   =================================================================== */
const S_PROD = { search: '', from: '', to: '', type: 'all', supplier: 'all', customer: 'all' };

const LEDGER_LABELS = {
  sale: 'بيع', reserve: 'حجز', purchase: 'مشتريات',
  'return-sale': 'مرتجع بيع', 'return-purchase': 'مرتجع مشتريات', adjust: 'تسوية مخزون'
};

function productStats(pid) {
  const d = DB.data;
  let purchaseQty = 0, purchaseValue = 0, saleQty = 0, saleValue = 0, reserveQty = 0, returnQty = 0;
  (d.orders || []).forEach((o) => {
    if (o.status === 'canceled') return;
    (d.order_items || []).filter((i) => i.order_id === o.id && i.product_id === pid).forEach((i) => {
      if (o.status === 'reserved') { reserveQty += Number(i.qty); return; }
      saleQty += Number(i.qty);
      saleValue += Number(i.qty) * Number(i.unit_price);
    });
  });
  (d.purchases || []).forEach((p) => {
    (d.purchase_items || []).filter((i) => i.purchase_id === p.id && i.product_id === pid).forEach((i) => {
      purchaseQty += Number(i.qty);
      purchaseValue += Number(i.qty) * Number(i.unit_cost);
    });
  });
  (d.movements || []).filter((m) => m.product_id === pid && m.kind === 'in' && /^شراء/.test(m.note || '')).forEach((m) => {
    purchaseQty += Number(m.qty);
    purchaseValue += Number(m.qty) * Number(m.unit_cost);
  });
  (d.returns || []).filter((r) => r.product_id === pid).forEach((r) => { returnQty += Number(r.qty); });
  return { purchaseQty, purchaseValue, saleQty, saleValue, reserveQty, returnQty };
}

function productLedger(pid) {
  const d = DB.data;
  const out = [];
  (d.orders || []).forEach((o) => {
    if (o.status === 'canceled') return;
    (d.order_items || []).filter((i) => i.order_id === o.id && i.product_id === pid).forEach((i) => {
      out.push({
        date: o.order_date, ts: o.created_at || o.order_date,
        type: o.status === 'reserved' ? 'reserve' : 'sale',
        qty: Number(i.qty), price: Number(i.unit_price),
        party: o.customer_name || 'نقدي', ref: 'طلب #' + o.order_no,
        sign: -1
      });
    });
  });
  (d.purchases || []).forEach((p) => {
    (d.purchase_items || []).filter((i) => i.purchase_id === p.id && i.product_id === pid).forEach((i) => {
      out.push({
        date: p.purchase_date, ts: p.created_at || p.purchase_date,
        type: 'purchase', qty: Number(i.qty), price: Number(i.unit_cost),
        party: p.supplier_name || 'مورد', ref: 'فاتورة مشتريات #' + p.purchase_no,
        sign: 1
      });
    });
  });
  (d.returns || []).filter((r) => r.product_id === pid).forEach((r) => {
    out.push({
      date: String(r.created_at || '').slice(0, 10), ts: r.created_at,
      type: r.kind === 'purchase' ? 'return-purchase' : 'return-sale',
      qty: Number(r.qty), price: Number(r.unit_price),
      party: r.kind === 'purchase' ? (r.supplier_name || 'مورد') : '',
      ref: 'مرتجع' + (r.reason ? ' — ' + r.reason : ''),
      sign: r.kind === 'purchase' ? -1 : 1
    });
  });
  (d.movements || []).filter((m) => m.product_id === pid).forEach((m) => {
    const note = m.note || '';
    if (/طلب #|فاتورة مشتريات|تحويل حجز|تعديل طلب|تعديل فاتورة/.test(note)) return;
    const isPurchase = m.kind === 'in' && /^شراء/.test(note);
    const supplier = isPurchase ? note.replace(/^شراء من\s*/, '').split('—')[0].trim() : '';
    out.push({
      date: String(m.created_at || '').slice(0, 10), ts: m.created_at,
      type: isPurchase ? 'purchase' : 'adjust',
      qty: Number(m.qty) * (m.kind === 'out' ? -1 : 1), price: Number(m.unit_cost),
      party: supplier, ref: note || 'حركة مخزون', sign: m.kind === 'out' ? -1 : 1
    });
  });
  return out.sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
}

function filterLedger(rows) {
  return rows.filter((r) => {
    if (S_PROD.type !== 'all' && r.type !== S_PROD.type) return false;
    if (S_PROD.from && String(r.date) < S_PROD.from) return false;
    if (S_PROD.to && String(r.date) > S_PROD.to) return false;
    if (S_PROD.supplier !== 'all' && !(r.type === 'purchase' || r.type === 'return-purchase') ) return false;
    if (S_PROD.supplier !== 'all' && r.party !== S_PROD.supplier) return false;
    if (S_PROD.customer !== 'all' && r.party !== S_PROD.customer) return false;
    return true;
  });
}

/* ---------------- جدول الأصناف ---------------- */
/* ---------- هل ينفع نمسح الصنف؟ ---------- */
function productDeleteCheck(p) {
  if (!p) return { ok: false, reasons: ['الصنف مش موجود.'], reason: 'الصنف مش موجود.' };
  const d = DB.data;
  const stock = Number(p.stock_qty) || 0;
  const mv = (d.movements || []).filter((m) => m.product_id === p.id).length;
  const oi = (d.order_items || []).filter((i) => i.product_id === p.id).length;
  const pi = (d.purchase_items || []).filter((i) => i.product_id === p.id).length;
  const rt = (d.returns || []).filter((r) => r.product_id === p.id).length;
  const reasons = [];
  if (stock !== 0) reasons.push('الرصيد مش صفر: ' + nfmt(stock) + (p.unit ? ' ' + p.unit : '') + ' — لازم يكون صفر');
  if (mv) reasons.push(nfmt(mv) + ' حركة مخزون');
  if (oi) reasons.push(nfmt(oi) + ' بند في طلبات (بيع أو حجز)');
  if (pi) reasons.push(nfmt(pi) + ' بند في فواتير مشتريات');
  if (rt) reasons.push(nfmt(rt) + ' مرتجع');
  return { ok: !reasons.length, reasons, reason: reasons.join(' • ') };
}

function viewProducts() {
  const q = (S_PROD.search || '').trim().toLowerCase();
  const list = DB.data.products.filter((p) => !q || (p.name + ' ' + (p.category || '')).toLowerCase().includes(q));
  const rows = list.map((p) => {
    const st = productStats(p.id);
    const stock = Number(p.stock_qty);
    const low = stock <= Number(p.low_stock_at || 0);
    return { p, st, stock, low, value: stock * Number(p.cost_price) };
  });
  const totals = rows.reduce((a, r) => ({
    purchase: a.purchase + r.st.purchaseQty, sale: a.sale + r.st.saleQty,
    stock: a.stock + r.stock, value: a.value + r.value
  }), { purchase: 0, sale: 0, stock: 0, value: 0 });

  const html = `
    <div class="search">${ICON.search}<input id="prod-search" placeholder="دوّر على صنف…" value="${esc(S_PROD.search)}"></div>
    <div class="btn-row" style="margin-bottom:10px">
      <button class="btn btn-sm" style="flex:0 0 auto;min-width:0" data-act="export-products">${ICON.download} تصدير Excel</button>
    </div>

    <div class="table-wrap">
      <table class="dtable">
        <thead>
          <tr>
            <th class="lbl">الصنف</th><th>الوحدة</th><th>مشتريات</th><th>مبيعات</th><th>محجوز</th>
            <th>الرصيد</th><th>التكلفة</th><th>سعر البيع</th><th>قيمة المخزون</th><th>أقل كمية</th><th>الصلاحية</th><th></th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(({ p, st, stock, low, value }) => `
            <tr data-act="product-open" data-id="${p.id}" style="cursor:pointer${p.is_active === false ? ';opacity:.6' : ''}">
              <td><b>${esc(p.name)}</b>${p.is_active === false ? ' <span class="pill" style="font-size:10px;background:#eee;color:#777">موقوف</span>' : ''}${low ? ' <span class="pill warn" style="font-size:10px">تحت الحد</span>' : ''}</td>
              <td class="tiny muted">${esc(p.unit || '—')}</td>
              <td class="num">${nfmt(st.purchaseQty)}</td>
              <td class="num">${nfmt(st.saleQty)}</td>
              <td class="num">${st.reserveQty ? nfmt(st.reserveQty) : '—'}</td>
              <td class="num"><b style="color:${stock === 0 ? 'var(--red)' : 'inherit'}">${nfmt(stock)}</b></td>
              <td class="num">${nfmt(p.cost_price)}</td>
              <td class="num">${nfmt(p.sale_price)}</td>
              <td class="num">${money0(value)}</td>
              <td class="num">${nfmt(p.low_stock_at)}</td>
              <td class="tiny muted">${p.expiry_date ? fmtDate(p.expiry_date) : '—'}</td>
              <td style="width:76px;white-space:nowrap">
                <button class="icon-btn" style="width:30px;height:30px" data-act="product-toggle" data-id="${p.id}" title="${p.is_active === false ? 'تشغيل الصنف' : 'إيقاف الصنف'}" aria-label="${p.is_active === false ? 'تشغيل الصنف' : 'إيقاف الصنف'}">${p.is_active === false ? ICON.play : ICON.pause}</button>
                <button class="icon-btn" style="width:30px;height:30px;color:var(--red)" data-act="product-del" data-id="${p.id}" title="حذف الصنف" aria-label="حذف الصنف">${ICON.trash}</button>
              </td>
            </tr>`).join('')}
        </tbody>
        <tfoot>
          <tr>
            <th>الإجمالي (${rows.length} صنف)</th><th></th>
            <th class="num">${nfmt(totals.purchase)}</th>
            <th class="num">${nfmt(totals.sale)}</th>
            <th></th>
            <th class="num">${nfmt(totals.stock)}</th>
            <th></th><th></th>
            <th class="num">${money0(totals.value)}</th>
            <th></th><th></th><th></th>
          </tr>
        </tfoot>
      </table>
    </div>
    ${rows.length ? '' : `<div class="card"><div class="empty"><div class="ic">${ICON.box}</div><h3>مفيش نتايج</h3><p>جرّب كلمة تانية أو ضيف صنف جديد.</p></div></div>`}
    <p class="tiny muted" style="margin-top:10px">دوس على أي صنف تشوف كل حركاته (بيع، مشتريات، مرتجع، حجز، تسويات) وتفلترها.</p>
  `;
  return {
    title: 'الأصناف', html,
    action: { act: 'product-new', icon: ICON.plus },
    after() {
      const inp = document.querySelector('#prod-search');
      if (inp) inp.addEventListener('input', (e) => {
        S_PROD.search = e.target.value;
        const caret = e.target.selectionStart;
        route();
        const again = document.querySelector('#prod-search');
        if (again) { again.focus(); again.setSelectionRange(caret, caret); }
      });
    }
  };
}

/* ---------------- كارت الصنف ---------------- */
function viewProduct(id) {
  const p = (DB.data.products || []).find((x) => x.id === id);
  if (!p) return { title: 'الصنف', html: `<div class="card"><div class="empty"><h3>الصنف مش موجود</h3></div></div>`, back: true };
  const st = productStats(id);
  const all = productLedger(id);
  const rows = filterLedger(all);
  const stock = Number(p.stock_qty);
  const suppliers = Array.from(new Set(all.filter((r) => r.type === 'purchase' || r.type === 'return-purchase').map((r) => r.party).filter(Boolean)));
  const customers = Array.from(new Set(all.filter((r) => r.type === 'sale' || r.type === 'reserve').map((r) => r.party).filter(Boolean)));
  const types = [['all', 'كل الحركات'], ['sale', 'بيع'], ['purchase', 'مشتريات'], ['reserve', 'حجز'], ['return-sale', 'مرتجع بيع'], ['return-purchase', 'مرتجع مشتريات'], ['adjust', 'تسوية مخزون']];
  const inQty = rows.filter((r) => r.sign > 0).reduce((a, r) => a + Math.abs(r.qty), 0);
  const outQty = rows.filter((r) => r.sign < 0).reduce((a, r) => a + Math.abs(r.qty), 0);

  const html = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
        <div>
          <h2 style="font-size:20px">${esc(p.name)}</h2>
          <div class="tiny muted">${esc(p.category || '')}${p.unit ? ' • ' + esc(p.unit) : ''}${p.supplier ? ' • من ' + esc(p.supplier) : ''}</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          ${p.is_active === false ? `<span class="pill" style="background:#eee;color:#777;font-size:11px">موقوف</span>` : ''}
          <button class="btn btn-sm" data-act="product-toggle" data-id="${p.id}">${p.is_active === false ? 'تشغيل الصنف' : 'إيقاف الصنف'}</button>
          <button class="btn btn-sm" data-act="product-edit" data-id="${p.id}">تعديل</button>
          <button class="icon-btn" style="width:34px;height:34px;color:var(--red)" data-act="product-del" data-id="${p.id}" title="حذف الصنف" aria-label="حذف الصنف">${ICON.trash}</button>
        </div>
      </div>
      <div class="stats" style="margin-top:12px">
        <div class="stat"><div class="k">الرصيد الحالي</div><div class="v num" style="color:${stock === 0 ? 'var(--red)' : 'inherit'}">${nfmt(stock)}</div><div class="foot">${esc(p.unit || '')}</div></div>
        <div class="stat"><div class="k">مشتريات</div><div class="v num">${nfmt(st.purchaseQty)}</div><div class="foot">${money0(st.purchaseValue)} ${esc(BIZ.currency)}</div></div>
        <div class="stat"><div class="k">مبيعات</div><div class="v num">${nfmt(st.saleQty)}</div><div class="foot">${money0(st.saleValue)} ${esc(BIZ.currency)}</div></div>
        <div class="stat"><div class="k">محجوز</div><div class="v num">${nfmt(st.reserveQty)}</div><div class="foot">مش محسوب مبيعات</div></div>
        <div class="stat"><div class="k">التكلفة</div><div class="v num">${nfmt(p.cost_price)}</div><div class="foot">قيمة المخزون ${money0(stock * Number(p.cost_price))}</div></div>
        <div class="stat"><div class="k">سعر البيع</div><div class="v num">${nfmt(p.sale_price)}</div><div class="foot">أقل كمية ${nfmt(p.low_stock_at)}</div></div>
      </div>
      ${p.expiry_date ? `<div class="tiny muted" style="margin-top:8px">الصلاحية: ${fmtDate(p.expiry_date)}</div>` : ''}
    </div>

    <div class="section-head"><h2>الحركات</h2><span class="tiny muted">${rows.length} حركة</span></div>
    <div class="card">
      <div class="grid-2">
        <label class="field"><span>من تاريخ</span><input id="led-from" type="date" value="${esc(S_PROD.from)}"></label>
        <label class="field"><span>إلى تاريخ</span><input id="led-to" type="date" value="${esc(S_PROD.to)}"></label>
      </div>
      <label class="field"><span>نوع الحركة</span>
        <select id="led-type">${types.map(([k, l]) => `<option value="${k}" ${S_PROD.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </label>
      <div class="grid-2">
        <label class="field"><span>المورد</span>
          <select id="led-supplier"><option value="all">كل الموردين</option>${suppliers.map((s) => `<option value="${esc(s)}" ${S_PROD.supplier === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        </label>
        <label class="field"><span>العميل</span>
          <select id="led-customer"><option value="all">كل العملاء</option>${customers.map((s) => `<option value="${esc(s)}" ${S_PROD.customer === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        </label>
      </div>
      <button class="btn btn-sm btn-block" data-act="led-reset">مسح الفلاتر</button>
    </div>

    <div class="card" style="margin-top:10px">
      <div class="totals">
        <div class="line"><span>داخل (مشتريات ومرتجع بيع)</span><b class="num" style="color:var(--green)">+ ${nfmt(inQty)}</b></div>
        <div class="line"><span>خارج (بيع ومرتجع مشتريات)</span><b class="num" style="color:var(--red)">− ${nfmt(outQty)}</b></div>
      </div>
    </div>

    ${rows.length ? `<div class="list">${rows.map((r) => `
      <div class="row">
        <div class="main">
          <div class="t">${LEDGER_LABELS[r.type] || r.type}${r.party ? ' • ' + esc(r.party) : ''}</div>
          <div class="s">${fmtDate(r.date)} • ${esc(r.ref)}</div>
        </div>
        <div class="end">
          <div class="amt num" style="color:${r.sign > 0 ? 'var(--green)' : 'var(--red)'}">${r.sign > 0 ? '+' : '−'} ${nfmt(Math.abs(r.qty))}</div>
          <div class="sub">${r.price ? nfmt(r.price) + ' ' + esc(BIZ.currency) : ''}</div>
        </div>
      </div>`).join('')}</div>`
      : `<div class="card"><div class="empty"><p>مفيش حركات بالفلاتر دي.</p></div></div>`}
  `;
  return {
    title: 'كارت الصنف', html, back: true,
    after() {
      const bind = (sel, key) => {
        const el = document.querySelector(sel);
        if (!el) return;
        el.addEventListener('change', () => { S_PROD[key] = el.value; route(); });
      };
      bind('#led-from', 'from');
      bind('#led-to', 'to');
      bind('#led-type', 'type');
      bind('#led-supplier', 'supplier');
      bind('#led-customer', 'customer');
    }
  };
}
