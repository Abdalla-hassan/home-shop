/* ===================================================================
   كشف حساب تفصيلي — عميل / مورد
   =================================================================== */
const S_STMT = { from: '', to: '', type: 'all', mode: 'detail', quick: 'all', collapsed: {} };

const STMT_TYPES = [
  ['all', 'كل الحركات'], ['invoice', 'فواتير'], ['pay', 'مدفوعات'],
  ['return', 'مرتجعات'], ['discount', 'خصومات'], ['reserve', 'حجوزات']
];

const stmtTypeLabel = (t) => ({ invoice: 'فاتورة', pay: 'دفعة', return: 'مرتجع', discount: 'خصم', reserve: 'حجز' }[t] || t);

function stmtDay(ts) { return String(ts || '').slice(0, 10); }

/* ---------- تجميع حركات العميل ---------- */
function customerStmtLines(cid) {
  const d = DB.data;
  const orders = (d.orders || []).filter((o) => o.customer_id === cid && o.status !== 'canceled');
  const pays = (d.payments || []).filter((p) => p.party_type === 'customer' && p.party_id === cid);
  const rets = (d.returns || []).filter((r) => r.kind === 'sale' && orders.some((o) => o.id === r.order_id));
  const lines = [];

  orders.forEach((o) => {
    const day = o.order_date || stmtDay(o.created_at);
    if (o.status === 'reserved') {
      lines.push({ date: day, ts: day, seq: o.order_no, type: 'reserve', info: true, label: 'حجز #' + o.order_no, way: o.payment_type === 'credit' ? 'آجل' : 'كاش', charge: 0, pay: 0, note: 'مش محسوب في الرصيد' });
      return;
    }
    const oi = (d.order_items || []).filter((i) => i.order_id === o.id).map((i) => ({
      name: i.name, qty: Number(i.qty), price: Number(i.unit_price), total: Number(i.qty) * Number(i.unit_price)
    }));
    lines.push({ date: day, ts: day, seq: o.order_no, type: 'invoice', label: 'فاتورة بيع #' + o.order_no, way: o.payment_type === 'credit' ? 'آجل' : 'كاش', charge: Number(o.total), pay: 0, items: oi });
  });

  rets.forEach((r) => {
    const o = orders.find((x) => x.id === r.order_id);
    lines.push({ date: stmtDay(r.created_at), ts: stmtDay(r.created_at), seq: 950000, type: 'return', info: true, label: 'مرتجع بيع — طلب ' + (o ? o.order_no : ''), way: '—', charge: 0, pay: 0, note: 'مخصوم من إجمالي الفاتورة' });
  });

  const paidOnOrders = orders.filter((o) => o.status !== 'reserved').reduce((a, o) => a + Number(o.paid || 0), 0);
  if (pays.length) {
    pays.forEach((p, i) => lines.push({ date: stmtDay(p.created_at), ts: stmtDay(p.created_at), seq: 900000 + i, type: 'pay', payId: p.id, label: 'دفعة' + (p.note ? ' — ' + p.note : ''), way: 'كاش', charge: 0, pay: Number(p.amount) }));
    const rest = Math.round((paidOnOrders - pays.reduce((a, p) => a + Number(p.amount), 0)) * 100) / 100;
    if (rest > 0.01) {
      const first = orders.filter((o) => Number(o.paid || 0) > 0).map((o) => o.order_date).sort()[0] || stmtDay(new Date().toISOString());
      lines.push({ date: first, ts: first, seq: 900000, type: 'pay', label: 'مدفوع مع الفواتير', way: 'كاش', charge: 0, pay: rest });
    }
  } else {
    orders.filter((o) => o.status !== 'reserved' && Number(o.paid || 0) > 0).forEach((o) => {
      lines.push({ date: o.order_date, ts: o.order_date, seq: o.order_no + 0.5, type: 'pay', label: 'مدفوع — فاتورة #' + o.order_no, way: o.payment_type === 'credit' ? 'آجل' : 'كاش', charge: 0, pay: Number(o.paid) });
    });
  }

  const auth = orders.filter((o) => o.status !== 'reserved').reduce((a, o) => a + Number(o.total) - Number(o.paid || 0), 0);
  return { lines, auth: Math.round(auth * 100) / 100 };
}

/* ---------- تجميع حركات المورد ---------- */
function supplierStmtLines(sid) {
  const d = DB.data;
  const sup = (d.suppliers || []).find((x) => x.id === sid) || {};
  const name = (sup.name || '').trim();
  const purs = (d.purchases || []).filter((p) => p.supplier_id === sid);
  const pays = (d.payments || []).filter((p) => p.party_type === 'supplier' && p.party_id === sid);
  const rets = (d.returns || []).filter((r) => r.supplier_id === sid);
  const lines = [];

  if (purs.length) {
    purs.forEach((p) => {
      const pi = (d.purchase_items || []).filter((i) => i.purchase_id === p.id).map((i) => ({
        name: i.name, qty: Number(i.qty), price: Number(i.unit_cost), total: Number(i.qty) * Number(i.unit_cost)
      }));
      lines.push({ date: p.purchase_date || stmtDay(p.created_at), ts: p.purchase_date || stmtDay(p.created_at), seq: p.purchase_no, type: 'invoice', label: 'فاتورة مشتريات #' + p.purchase_no, way: p.payment_type === 'credit' ? 'آجل' : 'كاش', charge: Number(p.total), pay: 0, items: pi });
      if (Number(p.paid || 0) > 0) {
        lines.push({ date: p.purchase_date || stmtDay(p.created_at), ts: p.purchase_date || stmtDay(p.created_at), seq: p.purchase_no + 0.5, type: 'pay', label: 'مدفوع — فاتورة #' + p.purchase_no, way: 'كاش', charge: 0, pay: Number(p.paid) });
      }
    });
  } else if (name) {
    const groups = {};
    (d.movements || []).filter((m) => String(m.note || '').indexOf('شراء من ' + name) === 0).forEach((m) => {
      const day = stmtDay(m.created_at);
      const note = String(m.note || '');
      const num = (note.match(/ش-(\d+)/) || [])[1];
      const exp = (note.match(/صلاحية\s*(\S+)/) || [])[1];
      const key = day + '|' + note;
      if (!groups[key]) {
        groups[key] = {
          date: day, ts: day, seq: num ? 1000 + Number(num) : 800000 + Object.keys(groups).length,
          type: 'invoice',
          label: 'فاتورة مشتريات' + (num ? ' #' + num : '') + (exp ? ' — صلاحية ' + exp : ''),
          way: 'آجل', charge: 0, pay: 0
        };
      }
      groups[key].charge += Number(m.qty) * Number(m.unit_cost);
    });
    Object.values(groups).forEach((g) => { g.charge = Math.round(g.charge * 100) / 100; lines.push(g); });
  }

  rets.forEach((r) => {
    const day = stmtDay(r.created_at);
    if (r.kind === 'purchase_discount') {
      lines.push({ date: day, ts: day, seq: 950000, type: 'discount', label: 'خصم مشتريات' + (r.reason ? ' — ' + r.reason : ''), way: '—', charge: 0, pay: Number(r.amount) });
    } else {
      lines.push({ date: day, ts: day, seq: 950000, type: 'return', label: 'مرتجع مشتريات' + (r.product_name ? ' — ' + r.product_name : ''), way: '—', charge: 0, pay: Number(r.amount) });
    }
  });

  const paidOnSup = Number(sup.paid || 0);
  const r2 = (n) => Math.round(n * 100) / 100;
  const invTotal = r2(purs.reduce((a, p) => a + Number(p.total || 0), 0));
  const invPaid = r2(purs.reduce((a, p) => a + Number(p.paid || 0), 0));
  const paysSum = r2(pays.reduce((a, p) => a + Number(p.amount || 0), 0));
  const firstDay = () => (lines.length ? lines.map((l) => l.date).sort()[0] : stmtDay(new Date().toISOString()));

  pays.forEach((p) => lines.push({ date: stmtDay(p.created_at), ts: stmtDay(p.created_at), type: 'pay', payId: p.id, label: 'دفعة' + (p.note ? ' — ' + p.note : ''), way: 'كاش', charge: 0, pay: Number(p.amount) }));

  // المدفوع للمورد اللي مش مربوط بفاتورة مفصّلة (اللي اتدفع مع الفواتير الكاش متسجل جوه الفاتورة نفسها)
  const rest = r2(paidOnSup - invPaid - paysSum);
  if (rest > 0.01) {
    lines.push({ date: firstDay(), ts: firstDay(), seq: 900000, type: 'pay', label: 'مدفوع للمورد', way: 'كاش', charge: 0, pay: rest });
  }

  if (purs.length) {
    // مشتريات قديمة مسجلة في إجمالي المورد بس، من غير فاتورة مفصّلة
    const opening = r2(Number(sup.total_purchases || 0) - invTotal);
    if (opening > 0.01) {
      lines.push({ date: firstDay(), ts: firstDay(), seq: 890000, type: 'adjust', label: 'رصيد مرحّل', way: '—', charge: opening, pay: 0 });
    }
  } else {
    const auth0 = r2(Number(sup.total_purchases || 0) - paidOnSup);
    const computed0 = r2(lines.reduce((a, l) => a + (l.charge || 0) - (l.pay || 0), 0));
    const gap = r2(auth0 - computed0);
    if (Math.abs(gap) > 0.01) {
      lines.push({ date: firstDay(), ts: firstDay(), type: 'adjust', label: 'رصيد مرحّل / تسوية', way: '—', charge: gap > 0 ? gap : 0, pay: gap < 0 ? -gap : 0 });
    }
  }
  const auth = r2(Number(sup.total_purchases || 0) - paidOnSup);
  return { lines, auth };
}

/* ---------- الشاشة ---------- */
function viewStatement(kind, id) {
  const isCustomer = kind === 'customer';
  const party = isCustomer
    ? (DB.data.customers || []).find((x) => x.id === id)
    : (DB.data.suppliers || []).find((x) => x.id === id);
  if (!party) return { title: 'كشف حساب', html: `<div class="card"><div class="empty"><h3>مش موجود</h3></div></div>`, back: true };

  const built = isCustomer ? customerStmtLines(id) : supplierStmtLines(id);
  const sk = (l) => String(l.date) + '|' + String(Number(l.seq || 0)).padStart(10, '0');
  const all = built.lines.slice().sort((a, b) => sk(a).localeCompare(sk(b)));
  const pass = (l) => {
    if (S_STMT.type !== 'all' && l.type !== S_STMT.type) return false;
    if (S_STMT.from && l.date < S_STMT.from) return false;
    if (S_STMT.to && l.date > S_STMT.to) return false;
    return true;
  };
  const opening = S_STMT.from ? all.filter((l) => !l.info && l.date < S_STMT.from).reduce((a, l) => a + (l.charge || 0) - (l.pay || 0), 0) : 0;
  const rows = all.filter(pass);
  let run = opening;
  const view = rows.map((l) => {
    if (!l.info) run += (l.charge || 0) - (l.pay || 0);
    return Object.assign({}, l, { bal: Math.round(run * 100) / 100 });
  });
  const sumCharge = rows.reduce((a, l) => a + (l.charge || 0), 0);
  const sumPay = rows.reduce((a, l) => a + (l.pay || 0), 0);
  const closing = Math.round(run * 100) / 100;
  const cur = Math.round(Number(built.auth) * 100) / 100;
  const curLabel = isCustomer ? (cur > 0 ? 'مستحق عليه' : 'مسدد') : (cur > 0 ? 'له عندنا' : (cur < 0 ? 'رصيد لنا عنده' : 'مسدد'));

  /* ---------- تجميع شهري + أرقام المجاميع ---------- */
  const mode = S_STMT.mode === 'summary' ? 'summary' : 'detail';
  const monthly = {};
  rows.forEach((l) => {
    const key = String(l.date || '').slice(0, 7);
    if (!key) return;
    monthly[key] = monthly[key] || { m: key, charge: 0, pay: 0, n: 0 };
    monthly[key].charge += (l.charge || 0);
    monthly[key].pay += (l.pay || 0);
    monthly[key].n += 1;
  });
  const months = Object.values(monthly).sort((a, b) => a.m.localeCompare(b.m));
  let mrun = opening;
  months.forEach((x) => { mrun += x.charge - x.pay; x.bal = Math.round(mrun * 100) / 100; });
  const monthLabel = (m) => (MONTHS[Number(String(m).slice(5, 7)) - 1] || '') + ' ' + String(m).slice(0, 4);
  const invoiceCount = rows.filter((l) => l.type === 'invoice').length;
  const payCount = rows.filter((l) => l.type === 'pay').length;
  const retTotal = rows.filter((l) => l.type === 'return').reduce((a, l) => a + (l.pay || 0), 0);
  const discTotal = rows.filter((l) => l.type === 'discount').reduce((a, l) => a + (l.pay || 0), 0);
  const resCount = rows.filter((l) => l.type === 'reserve').length;

  const rangeChips = [
    ['all', 'كل الفترة'], ['month', 'الشهر الحالي'], ['prev', 'الشهر اللي فات']
  ];
  const period = S_STMT.from || S_STMT.to
    ? (S_STMT.from ? fmtDate(S_STMT.from) : 'البداية') + ' — ' + (S_STMT.to ? fmtDate(S_STMT.to) : 'النهاردة')
    : 'كل الفترة';

  const printedAt = new Date().toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
  const html = `
    <div class="print-only print-head">
      <div class="brand-line">${esc(BIZ.name)}</div>
      <div class="doc-line">كشف حساب ${isCustomer ? 'عميل' : 'مورد'}</div>
      <div class="meta-line">${esc(party.name)}${party.phone ? ' • ' + esc(party.phone) : ''}</div>
      <div class="meta-line">الفترة: ${period} • تاريخ الطباعة: ${printedAt}</div>
      <div class="meta-line"><b>${curLabel}: ${money0(Math.abs(cur))} ${esc(BIZ.currency)}</b></div>
    </div>
    <div class="card stmt-head">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
        <div>
          <div class="tiny muted">كشف حساب ${isCustomer ? 'عميل' : 'مورد'}</div>
          <h2 style="font-size:20px;margin:2px 0">${esc(party.name)}</h2>
          <div class="tiny muted">${esc(party.phone || (isCustomer ? 'بدون رقم' : (party.items || 'مورد')))}</div>
        </div>
        <div style="text-align:end">
          <div class="tiny muted">${curLabel}</div>
          <div class="num" style="font-size:20px;font-weight:800;color:${cur > 0 ? 'var(--red)' : 'var(--green)'}">${money0(Math.abs(cur))}</div>
        </div>
      </div>
      <div class="tiny muted" style="margin-top:8px">الفترة: ${period} • ${view.length} حركة</div>
    </div>

    <div class="card no-print" style="margin-top:10px">
      <div class="segmented" style="margin-bottom:8px">
        <button type="button" class="chip ${mode === 'detail' ? 'active' : ''}" data-act="stmt-mode" data-id="detail">تفصيلي</button>
        <button type="button" class="chip ${mode === 'summary' ? 'active' : ''}" data-act="stmt-mode" data-id="summary">بالمجاميع</button>
      </div>
      <div class="segmented" style="margin-bottom:10px">
        ${rangeChips.map(([k, l]) => `<button type="button" class="chip ${S_STMT.quick === k ? 'active' : ''}" data-act="stmt-quick" data-id="${k}">${l}</button>`).join('')}
      </div>
      <div class="grid-2">
        <label class="field"><span>من تاريخ</span><input id="st-from" type="date" value="${esc(S_STMT.from)}"></label>
        <label class="field"><span>إلى تاريخ</span><input id="st-to" type="date" value="${esc(S_STMT.to)}"></label>
      </div>
      <label class="field"><span>نوع الحركة</span>
        <select id="st-type">${STMT_TYPES.map(([k, l]) => `<option value="${k}" ${S_STMT.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </label>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm" data-act="stmt-reset" style="flex:1">مسح الفلاتر</button>
        <button class="btn btn-sm btn-primary" data-act="stmt-image" style="flex:1">${ICON.image} مشاركة كصورة</button>
        <button class="btn btn-sm" data-act="stmt-print" style="flex:1">${ICON.print} طباعة / PDF</button>
      </div>
    </div>

    <div class="stats stats-two" style="margin-top:10px">
      <div class="stat"><div class="k">${isCustomer ? 'إجمالي عليه' : 'إجمالي المشتريات (له)'}</div><div class="v num">${money0(sumCharge)}</div><div class="foot">في الفترة</div></div>
      <div class="stat"><div class="k">${isCustomer ? 'إجمالي مدفوع' : 'إجمالي دفعنا'}</div><div class="v num" style="color:var(--green)">${money0(sumPay)}</div><div class="foot">في الفترة</div></div>
    </div>
    ${mode === 'summary' ? `<div class="stats stats-two" style="margin-top:10px">
      <div class="stat"><div class="k">عدد الفواتير</div><div class="v num">${nfmt(invoiceCount)}</div><div class="foot">في الفترة</div></div>
      <div class="stat"><div class="k">عدد الدفعات</div><div class="v num">${nfmt(payCount)}</div><div class="foot">${retTotal ? 'مرتجعات ' + money0(retTotal) : (discTotal ? 'خصومات ' + money0(discTotal) : 'في الفترة')}</div></div>
    </div>` : ''}
    <div class="stmt-balance">
      <span class="k">الرصيد آخر الفترة${S_STMT.from ? ' — رصيد افتتاحي ' + money0(opening) : ''}</span>
      <b class="num" style="color:${closing > 0 ? 'var(--red)' : 'var(--green)'}">${money0(Math.abs(closing))} <span class="tiny muted">${closing > 0 ? (isCustomer ? 'عليه' : 'له') : (closing < 0 ? (isCustomer ? 'له' : 'له عندنا') : '')}</span></b>
    </div>

    ${mode === 'summary' ? `
    <div class="section-head"><h2>المجاميع</h2><span class="tiny muted">${months.length} شهر</span></div>
    <div class="table-wrap">
      <table class="dtable stmt-table">
        <thead>
          <tr><th>الشهر</th><th>حركات</th><th class="col-charge">${isCustomer ? 'عليه' : 'له'}</th><th class="col-pay">${isCustomer ? 'دفع' : 'دفعنا'}</th><th class="col-bal">الرصيد</th></tr>
        </thead>
        <tbody>
          ${S_STMT.from ? `<tr><td class="tiny">${fmtDate(S_STMT.from)}</td><td class="num">—</td><td></td><td></td><td class="num">${money0(opening)}</td></tr>` : ''}
          ${months.map((m) => `
            <tr>
              <td>${esc(monthLabel(m.m))}</td>
              <td class="num">${nfmt(m.n)}</td>
              <td class="num">${m.charge ? money0(m.charge) : ''}</td>
              <td class="num" style="color:var(--green)">${m.pay ? money0(m.pay) : ''}</td>
              <td class="num"><b>${money0(m.bal)}</b></td>
            </tr>`).join('')}
        </tbody>
        <tfoot>
          <tr><th>الإجمالي</th><th class="num">${nfmt(rows.length)}</th><th class="num">${money0(sumCharge)}</th><th class="num">${money0(sumPay)}</th><th class="num">${money0(closing)}</th></tr>
        </tfoot>
      </table>
    </div>
    ${months.length ? '' : `<div class="card"><div class="empty"><p>مفيش حركات في الفترة دي.</p></div></div>`}
    ` : `
    <div class="section-head"><h2>الحركات</h2><span class="tiny muted">${view.length} حركة</span></div>
    <div class="table-wrap">
      <table class="dtable stmt-table">
        <thead>
          <tr><th>التاريخ</th><th class="lbl">البيان</th><th class="col-charge">${isCustomer ? 'عليه' : 'له'}</th><th class="col-pay">${isCustomer ? 'دفع' : 'دفعنا'}</th><th class="col-bal">الرصيد</th></tr>
        </thead>
        <tbody>
          ${S_STMT.from ? `<tr><td class="tiny">${fmtDate(S_STMT.from)}</td><td class="lbl"><b>رصيد افتتاحي</b></td><td></td><td></td><td class="num">${money0(opening)}</td></tr>` : ''}
          ${view.map((l) => {
            const key = String(l.date) + '|' + String(l.seq) + '|' + l.type;
            const open = !(S_STMT.collapsed || {})[key];
            const hasItems = !!(l.items && l.items.length);
            return `
            <tr style="${l.info ? 'opacity:.65' : ''}">
              <td class="tiny">${fmtDate(l.date)}</td>
              <td class="lbl">${esc(l.label || stmtTypeLabel(l.type))}<div class="tiny muted">${esc(l.way || '—')}${l.note ? ' • ' + esc(l.note) : ''}</div>
                ${hasItems ? `<button class="link no-print" data-act="stmt-items-toggle" data-key="${esc(key)}" style="padding:0;font-size:11px">${open ? 'إخفاء الأصناف (' + l.items.length + ')' : 'عرض الأصناف (' + l.items.length + ')'}</button>` : ''}
                ${l.payId ? `<button class="link no-print" data-act="pay-open" data-id="${l.payId}" style="padding:0;font-size:11px">تعديل / إلغاء</button>` : ''}</td>
              <td class="num">${l.charge ? money0(l.charge) : ''}</td>
              <td class="num" style="color:var(--green)">${l.pay ? money0(l.pay) : ''}</td>
              <td class="num"><b>${money0(l.bal)}</b></td>
            </tr>
            ${hasItems && open ? `<tr class="stmt-items-tr"><td></td><td colspan="4">
              <table class="stmt-items">
                <thead><tr><th>الصنف</th><th>كمية</th><th>سعر</th><th>إجمالي</th></tr></thead>
                <tbody>${l.items.map((i) => `<tr><td>${esc(i.name)}</td><td class="num">${nfmt(i.qty)}</td><td class="num">${nfmt(i.price)}</td><td class="num">${nfmt(i.total)}</td></tr>`).join('')}</tbody>
              </table>
            </td></tr>` : ''}`;
          }).join('')}
        </tbody>
        <tfoot>
          <tr><th>الإجمالي</th><th></th><th class="num">${money0(sumCharge)}</th><th class="num">${money0(sumPay)}</th><th class="num">${money0(closing)}</th></tr>
        </tfoot>
      </table>
    </div>
    ${view.length ? '' : `<div class="card"><div class="empty"><p>مفيش حركات في الفترة دي.</p></div></div>`}
    `}

    <div class="no-print" style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
      <button class="btn" style="flex:1" data-act="${isCustomer ? 'stmt-customer-pay' : 'stmt-supplier-pay'}" data-id="${party.id}">تسجيل دفعة</button>
      <button class="btn" style="flex:1" data-act="${isCustomer ? 'customer-open' : 'supplier-edit'}" data-id="${party.id}">بيانات ${isCustomer ? 'العميل' : 'المورد'}</button>
    </div>
    <p class="tiny muted no-print" style="margin-top:10px">من «طباعة / حفظ PDF» تقدر تحفظ الكشف PDF أو تطبعه على A5.</p>
  `;

  S_STMT.last = {
    isCustomer, partyName: party.name, partyPhone: party.phone || '', period, printedAt,
    rows: view, opening, sumCharge, sumPay, closing, cur, curLabel, mode,
    months, invoiceCount, payCount, retTotal, discTotal, resCount, monthLabel,
    hasFrom: !!S_STMT.from, fromLabel: S_STMT.from ? fmtDate(S_STMT.from) : ''
  };

  return {
    title: 'كشف حساب', html, back: true,
    after() {
      const bind = (sel, key) => {
        const el = document.querySelector(sel);
        if (!el) return;
        el.addEventListener('change', () => { S_STMT[key] = el.value; S_STMT.quick = ''; route(); });
      };
      bind('#st-from', 'from');
      bind('#st-to', 'to');
      bind('#st-type', 'type');
    }
  };
}


/* ---------- نسخة الطباعة ---------- */
function buildStmtPrint(d) {
  const isC = d.isCustomer;
  const row = (r) => {
    const key = String(r.date) + '|' + String(r.seq) + '|' + r.type;
    const open = !(S_STMT.collapsed || {})[key];
    const items = (r.items && r.items.length && open)
      ? `<tr class="p-items"><td></td><td colspan="4">${r.items.map((i) => `<div class="p-item">${esc(i.name)} — ${nfmt(i.qty)} × ${nfmt(i.price)} = ${nfmt(i.total)}</div>`).join('')}</td></tr>`
      : '';
    return `<tr>
      <td class="p-date">${fmtDate(r.date)}</td>
      <td class="p-lbl">${esc(r.label || '')}${r.note ? ' — ' + esc(r.note) : ''}</td>
      <td>${r.charge ? money0(r.charge) : ''}</td>
      <td>${r.pay ? money0(r.pay) : ''}</td>
      <td class="p-bal">${money0(r.bal)}</td>
    </tr>` + items;
  };
  return `
    <div class="p-sheet">
      <div class="p-head">
        <div class="p-brand">${esc(BIZ.name)}</div>
        <div class="p-title">كشف حساب ${isC ? 'عميل' : 'مورد'}</div>
        <div class="p-meta">${esc(d.partyName)}${d.partyPhone ? ' — ' + esc(d.partyPhone) : ''}</div>
        <div class="p-meta">الفترة: ${esc(d.period)} &nbsp;•&nbsp; تاريخ الطباعة: ${esc(d.printedAt)}</div>
      </div>
      <div class="p-sum">
        <div><span>${isC ? 'إجمالي عليه' : 'إجمالي المشتريات (له)'}:</span> <b>${money0(d.sumCharge)}</b></div>
        <div><span>${isC ? 'إجمالي مدفوع' : 'إجمالي دفعنا'}:</span> <b>${money0(d.sumPay)}</b></div>
        <div><span>${d.curLabel}:</span> <b>${money0(Math.abs(d.cur))}</b></div>
      </div>
      ${d.mode === 'summary' ? `<table class="p-table">
        <thead>
          <tr><th>الشهر</th><th>حركات</th><th>${isC ? 'عليه' : 'له'}</th><th>${isC ? 'دفع' : 'دفعنا'}</th><th>الرصيد</th></tr>
        </thead>
        <tbody>
          ${d.hasFrom ? `<tr><td>${d.fromLabel}</td><td>—</td><td></td><td></td><td class="p-bal">${money0(d.opening)}</td></tr>` : ''}
          ${(d.months || []).map((m) => `<tr>
            <td>${esc(d.monthLabel(m.m))}</td>
            <td>${nfmt(m.n)}</td>
            <td>${m.charge ? money0(m.charge) : ''}</td>
            <td>${m.pay ? money0(m.pay) : ''}</td>
            <td class="p-bal">${money0(m.bal)}</td>
          </tr>`).join('')}
        </tbody>
        <tfoot>
          <tr><th>الإجمالي</th><th>${nfmt(d.rows.length)}</th><th>${money0(d.sumCharge)}</th><th>${money0(d.sumPay)}</th><th>${money0(d.closing)}</th></tr>
        </tfoot>
      </table>` : `<table class="p-table">
        <thead>
          <tr><th>التاريخ</th><th>البيان</th><th>${isC ? 'عليه' : 'له'}</th><th>${isC ? 'دفع' : 'دفعنا'}</th><th>الرصيد</th></tr>
        </thead>
        <tbody>
          ${d.hasFrom ? `<tr><td>${d.fromLabel}</td><td class="p-lbl"><b>رصيد افتتاحي</b></td><td></td><td></td><td class="p-bal">${money0(d.opening)}</td></tr>` : ''}
          ${d.rows.map(row).join('')}
        </tbody>
        <tfoot>
          <tr><th>الإجمالي</th><th></th><th>${money0(d.sumCharge)}</th><th>${money0(d.sumPay)}</th><th>${money0(d.closing)}</th></tr>
        </tfoot>
      </table>`}
      <div class="p-foot">${esc(BIZ.name)} — ${esc(d.printedAt)}</div>
    </div>`;
}

function printStatement() {
  const d = S_STMT.last;
  if (!d || location.hash.indexOf('#/statement') !== 0) { window.print(); return; }
  const root = document.getElementById('print-root');
  root.innerHTML = '<button class="btn btn-sm print-close no-print" data-act="stmt-print-close">إغلاق المعاينة</button>' + buildStmtPrint(d);
  document.body.classList.add('printing-stmt');
  const done = () => { document.body.classList.remove('printing-stmt'); root.innerHTML = ''; };
  window.addEventListener('afterprint', done, { once: true });
  setTimeout(() => window.print(), 80);
}

function closePrintPreview() {
  document.body.classList.remove('printing-stmt');
  const root = document.getElementById('print-root');
  if (root) root.innerHTML = '';
}
