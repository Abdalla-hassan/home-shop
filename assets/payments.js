/* ===================================================================
   الحسابات: دفعات العملاء ودفعات الموردين + كشف حساب
   =================================================================== */
const S_ACC = { tab: 'customers' };

function customersDue() {
  return DB.data.customers
    .filter((c) => !c.is_default)
    .map((c) => {
      const os = DB.data.orders.filter((o) => o.customer_id === c.id && o.status !== 'canceled');
      const total = os.reduce((a, o) => a + Number(o.total), 0);
      const paid = os.reduce((a, o) => a + Number(o.paid || 0), 0);
      return { c, total, paid, due: total - paid, count: os.length };
    })
    .sort((a, b) => b.due - a.due);
}

function suppliersDue() {
  return (DB.data.suppliers || []).map((s) => {
    const total = Number(s.total_purchases || 0);
    const paid = Number(s.paid || 0);
    return { s, total, paid, due: total - paid };
  }).sort((a, b) => b.due - a.due);
}

function viewAccounts() {
  const tab = S_ACC.tab;
  const cs = customersDue(), ss = suppliersDue();
  const dueC = cs.reduce((a, x) => a + Math.max(0, x.due), 0);
  const dueS = ss.reduce((a, x) => a + Math.max(0, x.due), 0);

  const html = `
    <div class="stats">
      <div class="stat"><div class="k">مستحق على العملاء</div><div class="v num" style="color:${dueC > 0 ? 'var(--red)' : 'inherit'}">${money0(dueC)}</div><div class="foot">${cs.filter((x) => x.due > 0).length} عميل</div></div>
      <div class="stat"><div class="k">مستحق للموردين</div><div class="v num" style="color:${dueS > 0 ? 'var(--red)' : 'inherit'}">${money0(dueS)}</div><div class="foot">${ss.filter((x) => x.due > 0).length} مورد</div></div>
    </div>

    <div class="segmented" style="margin-top:14px">
      <button class="chip ${tab === 'customers' ? 'active' : ''}" data-act="acc-tab" data-id="customers">عملاء</button>
      <button class="chip ${tab === 'suppliers' ? 'active' : ''}" data-act="acc-tab" data-id="suppliers">موردين</button>
    </div>

    ${tab === 'customers'
      ? (cs.length ? `<div class="list">${cs.map(({ c, total, paid, due, count }) => `
          <button class="row" data-act="stmt-customer" data-id="${c.id}">
            <div class="thumb">${esc(c.name.slice(0, 1))}</div>
            <div class="main">
              <div class="t">${esc(c.name)}</div>
              <div class="s">${count} طلب • مدفوع ${nfmt(paid)}</div>
            </div>
            <div class="end">
              <div class="amt num" style="color:${due > 0 ? 'var(--red)' : 'var(--green)'}">${nfmt(due)}</div>
              <div class="sub">${due > 0 ? 'مستحق' : 'مسدد'}</div>
            </div>
          </button>`).join('')}</div>`
        : `<div class="card"><div class="empty"><div class="ic">${ICON.users}</div><h3>مفيش عملاء</h3></div></div>`)
      : (ss.length ? `<div class="list">${ss.map(({ s, total, paid, due }) => `
          <button class="row" data-act="stmt-supplier" data-id="${s.id}">
            <div class="thumb">${esc(s.name.slice(0, 1))}</div>
            <div class="main">
              <div class="t">${esc(s.name)}</div>
              <div class="s">مشتريات ${nfmt(total)} • مدفوع ${nfmt(paid)}</div>
            </div>
            <div class="end">
              <div class="amt num" style="color:${due > 0 ? 'var(--red)' : 'var(--green)'}">${nfmt(due)}</div>
              <div class="sub">${due > 0 ? 'عليه' : 'مسدد'}</div>
            </div>
          </button>`).join('')}</div>`
        : `<div class="card"><div class="empty"><div class="ic">${ICON.wallet}</div><h3>مفيش موردين</h3></div></div>`)}
  `;
  return { title: 'الحسابات', html };
}

function customerStatement(id) {
  const c = DB.data.customers.find((x) => x.id === id);
  if (!c) return;
  const os = DB.data.orders.filter((o) => o.customer_id === id).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  const pays = (DB.data.payments || []).filter((p) => p.party_type === 'customer' && p.party_id === id);
  const total = os.filter((o) => o.status !== 'canceled').reduce((a, o) => a + Number(o.total), 0);
  const paid = os.filter((o) => o.status !== 'canceled').reduce((a, o) => a + Number(o.paid || 0), 0);

  openSheet('كشف حساب — ' + c.name, `
    <div class="stats" style="margin-bottom:14px">
      <div class="stat"><div class="k">الإجمالي</div><div class="v num">${money0(total)}</div></div>
      <div class="stat"><div class="k">المدفوع</div><div class="v num" style="color:var(--green)">${money0(paid)}</div></div>
      <div class="stat" style="grid-column:1/-1"><div class="k">المتبقي</div><div class="v num" style="color:${total - paid > 0 ? 'var(--red)' : 'inherit'}">${money0(total - paid)}</div></div>
    </div>

    <form data-form="pay-customer">
      <input type="hidden" name="party_id" value="${c.id}">
      <input type="hidden" name="party_name" value="${esc(c.name)}">
      <div class="grid-2">
        <label class="field"><span>مبلغ الدفعة</span><input name="amount" type="number" step="0.01" inputmode="decimal" placeholder="0"></label>
        <label class="field"><span>ملاحظة</span><input name="note" placeholder="تحصيل نقدي"></label>
      </div>
      <button class="btn btn-primary btn-block" type="submit">تسجيل دفعة</button>
    </form>

    <div class="section-head"><h2>الفواتير</h2></div>
    <div class="list">
      ${os.map((o) => {
        const due = Number(o.total) - Number(o.paid || 0);
        return `<button class="row" data-act="order-open" data-id="${o.id}">
          <div class="main"><div class="t">طلب ${o.order_no} — ${money0(o.total)}</div><div class="s">${fmtDate(o.order_date)} • ${o.payment_type === 'credit' ? 'آجل' : 'كاش'}</div></div>
          <div class="end"><div class="amt num" style="color:${due > 0 ? 'var(--red)' : 'var(--green)'}">${due > 0 ? nfmt(due) : 'مسدد'}</div><div class="sub">${due > 0 ? 'متبقي' : ''}</div></div>
        </button>`;
      }).join('') || '<div class="row"><div class="main muted">مفيش فواتير</div></div>'}
    </div>

    ${pays.length ? `<div class="section-head"><h2>الدفعات</h2></div><div class="list">${pays.map((p) => `
      <div class="row"><div class="main"><div class="t">${money0(p.amount)}</div><div class="s">${fmtDate(p.created_at.slice(0, 10))}${p.note ? ' • ' + esc(p.note) : ''}</div></div></div>`).join('')}</div>` : ''}
  `);
}

function supplierStatement(id) {
  const s = (DB.data.suppliers || []).find((x) => x.id === id);
  if (!s) return;
  const pays = (DB.data.payments || []).filter((p) => p.party_type === 'supplier' && p.party_id === id);
  const moves = (DB.data.movements || []).filter((m) => (m.note || '').includes(s.name));
  const total = Number(s.total_purchases || 0);
  const paid = Number(s.paid || 0);

  openSheet('كشف حساب — ' + s.name, `
    <div class="stats" style="margin-bottom:14px">
      <div class="stat"><div class="k">إجمالي المشتريات</div><div class="v num">${money0(total)}</div></div>
      <div class="stat"><div class="k">المدفوع</div><div class="v num" style="color:var(--green)">${money0(paid)}</div></div>
      <div class="stat" style="grid-column:1/-1"><div class="k">المتبقي عليه</div><div class="v num" style="color:${total - paid > 0 ? 'var(--red)' : 'inherit'}">${money0(total - paid)}</div></div>
    </div>

    <form data-form="pay-supplier">
      <input type="hidden" name="party_id" value="${s.id}">
      <input type="hidden" name="party_name" value="${esc(s.name)}">
      <div class="grid-2">
        <label class="field"><span>مبلغ الدفعة</span><input name="amount" type="number" step="0.01" inputmode="decimal" placeholder="0"></label>
        <label class="field"><span>ملاحظة</span><input name="note" placeholder="دفعة للمورد"></label>
      </div>
      <button class="btn btn-primary btn-block" type="submit">تسجيل دفعة</button>
    </form>
    <button class="btn btn-block" style="margin-top:8px" data-act="purchase-return" data-id="${s.id}">مرتجع مشتريات</button>

    ${moves.length ? `<div class="section-head"><h2>المشتريات</h2></div><div class="list">${moves.map((m) => `
      <div class="row"><div class="main"><div class="t">${nfmt(m.qty)} × ${nfmt(m.unit_cost)}</div><div class="s">${fmtDate((m.created_at || '').slice(0, 10))}</div></div>
      <div class="end"><div class="amt num">${nfmt(Number(m.qty) * Number(m.unit_cost))}</div></div></div>`).join('')}</div>` : ''}

    ${pays.length ? `<div class="section-head"><h2>الدفعات</h2></div><div class="list">${pays.map((p) => `
      <div class="row"><div class="main"><div class="t">${money0(p.amount)}</div><div class="s">${fmtDate(p.created_at.slice(0, 10))}${p.note ? ' • ' + esc(p.note) : ''}</div></div></div>`).join('')}</div>` : ''}
  `);
}


function purchaseReturnSheet(supplierId) {
  const s = (DB.data.suppliers || []).find((x) => x.id === supplierId);
  if (!s) return;
  const prods = DB.data.products.filter((p) => Number(p.stock_qty) > 0);
  openSheet('مرتجع مشتريات — ' + s.name, `
    <form data-form="purchase-return">
      <input type="hidden" name="supplier_id" value="${s.id}">
      <input type="hidden" name="supplier_name" value="${esc(s.name)}">
      <label class="field"><span>الصنف</span>
        <select name="product_id">
          ${prods.map((p) => `<option value="${p.id}">${esc(p.name)} — متاح ${nfmt(p.stock_qty)} × ${nfmt(p.cost_price)}</option>`).join('')}
        </select>
      </label>
      <div class="grid-2">
        <label class="field"><span>الكمية المرتجعة</span><input name="qty" type="number" step="0.25" inputmode="decimal" required></label>
        <label class="field"><span>السبب</span><input name="reason" placeholder="بضاعة تالفة / غلط"></label>
      </div>
      <p class="tiny muted" style="margin-bottom:10px">المرتجع بيخصم الكمية من المخزون، وبيقلل المستحق للمورد بقيمة الشراء.</p>
      <button class="btn btn-primary btn-block" type="submit">تسجيل المرتجع</button>
    </form>
  `);
}
