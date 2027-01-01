/* ===================================================================
   الحسابات: دفعات العملاء ودفعات الموردين + كشف حساب
   =================================================================== */
const S_ACC = { tab: 'customers', expRange: 'month' };

function customersDue() {
  return DB.data.customers
    .filter((c) => !c.is_default)
    .map((c) => {
      const os = DB.data.orders.filter((o) => o.customer_id === c.id && isSale(o));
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
  const isSupplierScreen = location.hash.indexOf('#/suppliers') === 0;
  const cs = customersDue(), ss = suppliersDue();
  const dueC = cs.reduce((a, x) => a + Math.max(0, x.due), 0);
  const dueS = ss.reduce((a, x) => a + Math.max(0, x.due), 0);

  const html = `
    <div class="stats">
      <div class="stat"><div class="k">مستحق على العملاء</div><div class="v num" style="color:${dueC > 0 ? 'var(--red)' : 'inherit'}">${money0(dueC)}</div><div class="foot">${cs.filter((x) => x.due > 0).length} عميل</div></div>
      <div class="stat"><div class="k">مستحق للموردين</div><div class="v num" style="color:${dueS > 0 ? 'var(--red)' : 'inherit'}">${money0(dueS)}</div><div class="foot">${ss.filter((x) => x.due > 0).length} مورد</div></div>
    </div>

    ${isSupplierScreen
      ? `<div class="btn-row" style="margin-top:14px">
           <button class="btn btn-primary" data-act="pay-supplier-new">${ICON.wallet} دفعة مورد</button>
           <button class="btn" data-act="supplier-new">${ICON.plus} مورد جديد</button>
         </div>`
      : `<div class="btn-row" style="margin-top:14px">
           <button class="btn btn-primary" data-act="pay-customer-new">${ICON.wallet} دفعة عميل</button>
           <button class="btn" data-act="pay-supplier-new">${ICON.wallet} دفعة مورد</button>
         </div>
         <div class="btn-row" style="margin-top:10px">
           <div class="segmented" style="flex:1;padding-bottom:0">
             <button class="chip ${tab === 'customers' ? 'active' : ''}" data-act="acc-tab" data-id="customers">عملاء</button>
             <button class="chip ${tab === 'suppliers' ? 'active' : ''}" data-act="acc-tab" data-id="suppliers">موردين</button>
           </div>
         </div>`}

    <div class="btn-row" style="margin-top:10px">
      <button class="btn btn-block" data-act="payments-open">${ICON.wallet} كل الدفعات (تعديل / إلغاء)</button>
    </div>

    <div class="btn-row" style="margin-top:10px">
      <button class="btn btn-sm" data-act="${tab === 'customers' ? 'export-customers' : 'export-suppliers'}">${ICON.download} تصدير Excel</button>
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
      : `${ss.length ? `<div class="list">${ss.map(({ s, total, paid, due }) => `
          <button class="row" data-act="stmt-supplier" data-id="${s.id}">
            <div class="thumb">${esc(s.name.slice(0, 1))}</div>
            <div class="main">
              <div class="t">${esc(s.name)}</div>
              <div class="s">مشتريات ${nfmt(total)} • مدفوع ${nfmt(paid)}</div>
            </div>
            <div class="end">
              <div class="amt num" style="color:${due > 0 ? 'var(--red)' : 'var(--green)'}">${nfmt(Math.abs(due))}</div>
              <div class="sub">${due > 0 ? 'له عندنا' : (due < 0 ? 'رصيد لنا عنده' : 'مسدد')}</div>
            </div>
          </button>`).join('')}</div>`
        : `<div class="card"><div class="empty"><div class="ic">${ICON.wallet}</div><h3>مفيش موردين</h3><p>ابدأ بمورد جديد من الزرار فوق.</p></div></div>`}`}
  `;
  return { title: 'الحسابات', html };
}

function customerStatement(id) {
  const c = DB.data.customers.find((x) => x.id === id);
  if (!c) return;
  const os = DB.data.orders.filter((o) => o.customer_id === id).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  const pays = (DB.data.payments || []).filter((p) => p.party_type === 'customer' && p.party_id === id);
  const total = os.filter((o) => isSale(o)).reduce((a, o) => a + Number(o.total), 0);
  const paid = os.filter((o) => isSale(o)).reduce((a, o) => a + Number(o.paid || 0), 0);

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
      <div class="stat" style="grid-column:1/-1"><div class="k">${total - paid >= 0 ? 'المتبقي عليه' : 'رصيد له عندنا'}</div><div class="v num" style="color:${total - paid > 0 ? 'var(--red)' : 'var(--green)'}">${money0(Math.abs(total - paid))}</div></div>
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
    <div style="display:flex;gap:8px;margin-top:8px">
      <button class="btn" style="flex:1" data-act="purchase-return" data-id="${s.id}">مرتجع مشتريات</button>
      <button class="btn" style="flex:1" data-act="purchase-discount" data-id="${s.id}">خصم على المشتريات</button>
    </div>
    <button class="btn btn-block" style="margin-top:8px" data-act="supplier-edit" data-id="${s.id}">تعديل بيانات المورد</button>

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


/* ---------------- المصروفات ---------------- */
const EXP_TYPES = ['بضاعة', 'توصيل', 'إيجار', 'كهرباء ومياه', 'نت وتليفون', 'تغليف', 'تسويق', 'أخرى'];

function expInRange(e, range) {
  if (range === 'all') return true;
  const d = new Date(e.spent_at + 'T00:00:00');
  const now = new Date();
  if (range === 'month') return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return d.getFullYear() === prev.getFullYear() && d.getMonth() === prev.getMonth();
}

function viewExpenses() {
  const range = S_ACC.expRange || 'month';
  const all = (DB.data.expenses || []).slice().sort((a, b) => (b.spent_at || '').localeCompare(a.spent_at || ''));
  const list = all.filter((e) => expInRange(e, range));
  const total = list.reduce((a, e) => a + Number(e.amount), 0);
  const ranges = [['month', 'الشهر الحالي'], ['prev', 'الشهر اللي فات'], ['all', 'الكل']];

  const html = `
    <div class="segmented">${ranges.map(([k, l]) => `<button class="chip ${range === k ? 'active' : ''}" data-act="exp-range" data-id="${k}">${l}</button>`).join('')}</div>
    <div class="stat hero" style="margin-top:10px">
      <div class="k">إجمالي المصروفات</div>
      <div class="v num">${money0(total)} <small>${esc(BIZ.currency)}</small></div>
      <div class="foot">${list.length} مصروف</div>
    </div>
    <div class="section-head"><h2>المصروفات</h2><button class="link" data-act="expense-new">+ إضافة</button></div>
    ${list.length ? `<div class="list">${list.map((e) => `
      <button class="row" data-act="expense-del" data-id="${e.id}">
        <div class="thumb">${esc((e.type || 'ع').slice(0, 1))}</div>
        <div class="main"><div class="t">${esc(e.note || e.type)}</div><div class="s">${fmtDate(e.spent_at)} • ${esc(e.type)}</div></div>
        <div class="end"><div class="amt num" style="color:var(--amber)">${nfmt(e.amount)}</div><div class="sub">${e.method === 'cash' ? 'كاش' : 'تحويل'}</div></div>
      </button>`).join('')}</div>`
      : `<div class="card"><div class="empty"><div class="ic">${ICON.wallet}</div><h3>مفيش مصروفات في الفترة دي</h3></div></div>`}
    <p class="tiny muted" style="margin-top:10px">اضغط على أي مصروف عشان تحذفه.</p>
  `;
  return { title: 'المصروفات', html, action: { act: 'expense-new', icon: ICON.plus }, back: true };
}

function expenseSheet() {
  openSheet('مصروف جديد', `
    <form data-form="expense">
      <label class="field"><span>النوع</span>
        <select name="type">${EXP_TYPES.map((t) => `<option>${t}</option>`).join('')}</select>
      </label>
      <label class="field"><span>البيان</span><input name="note" placeholder="مثال: أكياس تغليف"></label>
      <div class="grid-2">
        <label class="field"><span>المبلغ</span><input name="amount" type="number" step="0.01" inputmode="decimal" required></label>
        <label class="field"><span>التاريخ</span><input name="spent_at" type="date" value="${new Date().toISOString().slice(0, 10)}"></label>
      </div>
      <label class="field"><span>طريقة الدفع</span>
        <select name="method"><option value="cash">كاش</option><option value="transfer">تحويل</option></select>
      </label>
      <button class="btn btn-primary btn-block" type="submit">حفظ المصروف</button>
    </form>
  `);
}

function purchaseDiscountSheet(supplierId) {
  const s = (DB.data.suppliers || []).find((x) => x.id === supplierId);
  if (!s) return;
  openSheet('خصم على مشتريات — ' + s.name, `
    <form data-form="purchase-discount">
      <input type="hidden" name="supplier_id" value="${s.id}">
      <input type="hidden" name="supplier_name" value="${esc(s.name)}">
      <div class="grid-2">
        <label class="field"><span>قيمة الخصم</span><input name="amount" type="number" step="0.01" inputmode="decimal" required></label>
        <label class="field"><span>السبب</span><input name="reason" placeholder="خصم مورد"></label>
      </div>
      <p class="tiny muted" style="margin-bottom:10px">الخصم بيقلل إجمالي المشتريات والمستحق للمورد، وبيظهر في كشف حسابه.</p>
      <button class="btn btn-primary btn-block" type="submit">تسجيل الخصم</button>
    </form>
  `);
}


/* ---------------- دفعة سريعة من شاشة الحسابات ---------------- */
function payPartyPicker(type) {
  const isC = type === 'customer';
  const rows = isC ? customersDue() : suppliersDue();
  const list = rows.map(({ c, s: sp, due, total }) => {
    const p = isC ? c : sp;
    const d = Number(due);
    return `<button class="row" data-act="pay-party" data-id="${type}:${p.id}">
      <div class="thumb">${esc((p.name || '?').slice(0, 1))}</div>
      <div class="main">
        <div class="t">${esc(p.name)}</div>
        <div class="s">${isC ? 'إجمالي ' + nfmt(total) : 'مشتريات ' + nfmt(total)}${d > 0 ? ' • مستحق ' + nfmt(d) : ' • مسدد'}</div>
      </div>
      <div class="end"><div class="amt num" style="color:${d > 0 ? 'var(--red)' : 'var(--green)'}">${nfmt(Math.abs(d))}</div><div class="sub">${d > 0 ? 'مستحق' : 'مسدد'}</div></div>
    </button>`;
  }).join('');
  openSheet(isC ? 'دفعة من عميل' : 'دفعة لمورد', `
    <p class="tiny muted" style="margin-bottom:10px">اختار ${isC ? 'العميل' : 'المورد'} اللي هتسجل عليه الدفعة.</p>
    <div class="list">${list || '<div class="row"><div class="main muted">مفيش بيانات</div></div>'}</div>
  `);
}

function quickPaySheet(type, id) {
  const isC = type === 'customer';
  const p = isC ? (DB.data.customers || []).find((x) => x.id === id) : (DB.data.suppliers || []).find((x) => x.id === id);
  if (!p) return;
  const due = isC ? customerStats(p).due : (Number(p.total_purchases || 0) - Number(p.paid || 0));
  openSheet((isC ? 'دفعة من ' : 'دفعة لـ') + p.name, `
    <div class="card" style="margin-bottom:12px;padding:12px;background:var(--surface-2);border:0">
      <div class="tiny muted">${isC ? 'المستحق عليه' : 'المستحق له'}</div>
      <div style="font-weight:700;font-size:18px">${money0(Math.max(0, due))} ${esc(BIZ.currency)}</div>
    </div>
    <form data-form="${isC ? 'pay-customer' : 'pay-supplier'}">
      <input type="hidden" name="party_id" value="${p.id}">
      <input type="hidden" name="party_name" value="${esc(p.name)}">
      <div class="grid-2">
        <label class="field"><span>المبلغ</span><input name="amount" type="number" step="0.01" inputmode="decimal" placeholder="0" required autofocus></label>
        <label class="field"><span>ملاحظة</span><input name="note" placeholder="${isC ? 'تحصيل نقدي' : 'دفعة للمورد'}"></label>
      </div>
      <button class="btn btn-primary btn-block" type="submit">تسجيل الدفعة</button>
    </form>
  `);
}

/* ---------- كل الدفعات: تعديل / إلغاء ---------- */
function payMethodLabel(m) { return ({ cash: 'كاش', bank: 'تحويل بنكي', wallet: 'محفظة إلكترونية' }[m] || 'كاش'); }

function viewPayments() {
  const pays = (DB.data.payments || []).slice().sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  const sumC = pays.filter((p) => p.party_type === 'customer').reduce((a, p) => a + Number(p.amount || 0), 0);
  const sumS = pays.filter((p) => p.party_type === 'supplier').reduce((a, p) => a + Number(p.amount || 0), 0);
  const row = (p) => {
    const isC = p.party_type === 'customer';
    return `<button class="row" data-act="pay-open" data-id="${p.id}">
      <div class="thumb" style="background:${isC ? 'var(--brand-soft, #F3E3D6)' : '#EAF1EA'}">${esc(String(p.party_name || '؟').slice(0, 1))}</div>
      <div class="main">
        <div class="t">${esc(p.party_name || '')} <span class="tiny muted">${isC ? 'دفعة من عميل' : 'دفعة لمورد'}</span></div>
        <div class="s">${fmtDate(String(p.created_at || '').slice(0, 10))} • ${payMethodLabel(p.method)}${p.note ? ' • ' + esc(p.note) : ''}</div>
      </div>
      <div class="end">
        <div class="amt num" style="color:var(--green)">${nfmt(p.amount)}</div>
        <div class="sub">تعديل</div>
      </div>
    </button>`;
  };
  return {
    title: 'الدفعات', back: true,
    html: `
      <div class="stats stats-two">
        <div class="stat"><div class="k">دفعات العملاء</div><div class="v num">${money0(sumC)}</div><div class="foot">${pays.filter((p) => p.party_type === 'customer').length} دفعة</div></div>
        <div class="stat"><div class="k">دفعات الموردين</div><div class="v num">${money0(sumS)}</div><div class="foot">${pays.filter((p) => p.party_type === 'supplier').length} دفعة</div></div>
      </div>
      <div class="section-head" style="margin-top:12px"><h2>كل الدفعات</h2><span class="tiny muted">${pays.length}</span></div>
      ${pays.length ? `<div class="list">${pays.map(row).join('')}</div>`
        : `<div class="card"><div class="empty"><div class="ic">${ICON.wallet}</div><h3>مفيش دفعات</h3><p>الدفعات اللي بتتسجل من كشف الحساب هتظهر هنا.</p></div></div>`}
      <p class="tiny muted" style="margin-top:10px">دوس على أي دفعة عشان تعدّلها أو تلغيها.</p>
    `
  };
}

function payEditSheet(id) {
  const p = (DB.data.payments || []).find((x) => x.id === id);
  if (!p) return;
  const isC = p.party_type === 'customer';
  const day = String(p.created_at || '').slice(0, 10);
  openSheet((isC ? 'دفعة من ' : 'دفعة لـ') + (p.party_name || ''), `
    <form data-form="pay-edit">
      <input type="hidden" name="id" value="${p.id}">
      <div class="grid-2">
        <label class="field"><span>المبلغ</span><input name="amount" type="number" step="0.01" inputmode="decimal" value="${Number(p.amount) || 0}" required></label>
        <label class="field"><span>التاريخ</span><input name="date" type="date" value="${esc(day)}"></label>
      </div>
      <label class="field"><span>طريقة الدفع</span>
        <select name="method">
          <option value="cash" ${p.method === 'cash' ? 'selected' : ''}>كاش</option>
          <option value="bank" ${p.method === 'bank' ? 'selected' : ''}>تحويل بنكي</option>
          <option value="wallet" ${p.method === 'wallet' ? 'selected' : ''}>محفظة إلكترونية</option>
        </select>
      </label>
      <label class="field"><span>ملاحظة</span><input name="note" value="${esc(p.note || '')}" placeholder="اختياري"></label>
      <button class="btn btn-primary btn-block" type="submit">حفظ التعديل</button>
    </form>
    <button class="btn btn-block" data-act="pay-delete" data-id="${p.id}" style="margin-top:8px;color:var(--red)">إلغاء الدفعة</button>
    <p class="tiny muted" style="margin-top:8px">إلغاء الدفعة بيرجّع الأرصدة زي ما كانت قبلها.</p>
  `);
}
