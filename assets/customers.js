/* ===================================================================
   العملاء + التقرير + ربط الأحداث + التشغيل
   =================================================================== */

function customerStats(c) {
  const os = DB.data.orders.filter((o) => o.customer_id === c.id && isSale(o));
  const total = os.reduce((a, o) => a + Number(o.total), 0);
  const due = os.reduce((a, o) => a + (Number(o.total) - Number(o.paid || 0)), 0);
  return { count: os.length, total, due };
}

function viewCustomers() {
  const list = DB.data.customers.slice().sort((a, b) => customerStats(b).total - customerStats(a).total);
  const html = `
    <div class="btn-row">
      <button class="btn btn-primary" data-act="pay-customer-new">${ICON.wallet} دفعة عميل</button>
      <button class="btn btn-sm" style="flex:0 0 auto;min-width:0" data-act="export-customers">${ICON.download} تصدير Excel</button>
    </div>
    ${list.length ? `<div class="list">${list.map((c) => {
      const s = customerStats(c);
      return `<button class="row" data-act="stmt-customer" data-id="${c.id}">
        <div class="thumb">${esc(c.name.slice(0, 1))}</div>
        <div class="main"><div class="t">${esc(c.name)} ${s.due > 0 ? `<span class="pill danger">مستحق ${nfmt(s.due)}</span>` : ''}</div><div class="s">${esc(c.phone || 'بدون رقم')} • ${s.count} طلب</div></div>
        <div class="end"><div class="amt num">${money0(s.total)}</div><div class="sub">إجمالي المشتريات</div></div>
      </button>`;
    }).join('')}</div>`
      : `<div class="card"><div class="empty"><div class="ic">${ICON.users}</div><h3>مفيش عملاء لسه</h3><p>ضيف أول عميل من الزرار اللي فوق.</p></div></div>`}
  `;
  return { title: 'العملاء', html, action: { act: 'customer-new', icon: ICON.plus } };
}

function customerSheet(id) {
  const c = id ? DB.data.customers.find((x) => x.id === id) : {};
  const s = id ? customerStats(c) : null;
  const os = id ? DB.data.orders.filter((o) => o.customer_id === id).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')).slice(0, 5) : [];
  openSheet(id ? c.name : 'عميل جديد', `
    ${s ? `<div class="stats" style="margin-bottom:14px">
      <div class="stat"><div class="k">عدد الطلبات</div><div class="v num">${s.count}</div></div>
      <div class="stat"><div class="k">إجمالي المشتريات</div><div class="v num">${money0(s.total)}</div></div>
      <div class="stat" style="grid-column:1/-1"><div class="k">المستحق عليه</div><div class="v num" style="color:${s.due > 0 ? 'var(--red)' : 'inherit'}">${money0(s.due)}</div></div>
    </div>` : ''}
    <form data-form="customer">
      <input type="hidden" name="id" value="${esc(c.id || '')}">
      <label class="field"><span>الاسم</span><input name="name" value="${esc(c.name || '')}" required></label>
      <label class="field"><span>الرقم</span><input name="phone" value="${esc(c.phone || '')}" inputmode="tel" dir="ltr"></label>
      <label class="field"><span>العنوان</span><input name="address" value="${esc(c.address || '')}"></label>
      <label class="field"><span>ملاحظات</span><textarea name="notes">${esc(c.notes || '')}</textarea></label>
      <button class="btn btn-primary btn-block" type="submit">${id ? 'حفظ' : 'إضافة العميل'}</button>
    </form>
    ${os.length ? `<div class="section-head"><h2>آخر الطلبات</h2></div><div class="list">${os.map(orderRow).join('')}</div>` : ''}
  `);
}

/* ---------------- التقرير ---------------- */
function viewPassword() {
  const email = (DB.user && DB.user.email) || '';
  const html = `
    <div class="card">
      <div class="tiny muted">الحساب الحالي</div>
      <div style="font-weight:700;direction:ltr;text-align:end">${esc(email)}</div>
    </div>
    <form data-form="password">
      <div class="card" style="margin-top:14px">
        <label class="field"><span>كلمة السر الحالية</span><input name="current" type="password" dir="ltr" required autocomplete="current-password"></label>
        <label class="field"><span>كلمة السر الجديدة</span><input name="next" type="password" dir="ltr" required minlength="6" autocomplete="new-password"></label>
        <label class="field" style="margin-bottom:0"><span>تأكيد كلمة السر الجديدة</span><input name="confirm" type="password" dir="ltr" required minlength="6" autocomplete="new-password"></label>
      </div>
      <p class="tiny muted" style="margin:10px 2px">6 حروف على الأقل. بعد الحفظ هتفضل داخل عادي بكلمة السر الجديدة.</p>
      <button class="btn btn-primary btn-block" type="submit">تغيير كلمة السر</button>
    </form>
  `;
  return { title: 'تغيير كلمة السر', html, back: true };
}

function reportRangeObj() {
  if (S.reportRange === 'custom') return { from: S.reportFrom || '', to: S.reportTo || '' };
  return S.reportRange;
}

function reportRangeLabel() {
  const r = S.reportRange;
  if (r === 'today') return 'النهاردة';
  if (r === 'week') return 'آخر ٧ أيام';
  if (r === 'month') return 'الشهر الحالي';
  if (r === 'prev') return 'الشهر اللي فات';
  if (r === 'custom') {
    const f = S.reportFrom ? fmtDate(S.reportFrom) : 'البداية';
    const t = S.reportTo ? fmtDate(S.reportTo) : 'النهاردة';
    return f + ' — ' + t;
  }
  return 'كل الفترة';
}

function viewReports() {
  const range = reportRangeObj();
  const st = statsFor(range);
  const day = (x) => x.purchase_date || String(x.created_at || '').slice(0, 10);
  const live = DB.data.orders.filter((o) => isSale(o) && inRange(o.order_date, range));
  const reserved = DB.data.orders.filter((o) => o.status === 'reserved' && inRange(o.order_date, range));
  const purs = (DB.data.purchases || []).filter((p) => inRange(day(p), range));
  const purTotal = purs.reduce((a, p) => a + Number(p.total || 0), 0);
  const cashOrders = live.filter((o) => o.payment_type !== 'credit');
  const creditOrders = live.filter((o) => o.payment_type === 'credit');
  const cashSales = cashOrders.reduce((a, o) => a + Number(o.total), 0);
  const creditSales = creditOrders.reduce((a, o) => a + Number(o.total), 0);
  const gap = st.sales - purTotal;

  // أعلى ٥ أصناف
  const byProd = {};
  live.forEach((o) => items(o.id).forEach((i) => {
    const k = i.product_id || i.name;
    byProd[k] = byProd[k] || { name: i.name, qty: 0, sales: 0, profit: 0 };
    byProd[k].qty += Number(i.qty);
    byProd[k].sales += Number(i.qty) * Number(i.unit_price);
    byProd[k].profit += Number(i.qty) * (Number(i.unit_price) - Number(i.cost_price));
  }));
  const top = Object.values(byProd).sort((a, b) => b.sales - a.sales).slice(0, 5);
  const maxSale = top.length ? top[0].sales : 1;

  // آخر ٧ أيام
  const days = [];
  for (let k = 6; k >= 0; k--) {
    const d = new Date(); d.setDate(d.getDate() - k);
    const iso = new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    const total = DB.data.orders.filter((o) => isSale(o) && o.order_date === iso).reduce((a, o) => a + Number(o.total), 0);
    days.push({ iso, label: DAYS[d.getDay()].replace('ال', '').slice(0, 3), total });
  }
  const maxDay = Math.max(1, ...days.map((d) => d.total));

  const ranges = [['today', 'النهاردة'], ['week', '٧ أيام'], ['month', 'الشهر الحالي'], ['prev', 'الشهر اللي فات'], ['all', 'كل الفترة']];
  const rlabel = reportRangeLabel();
  const printedAt = new Date().toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
  const html = `
    <div class="print-only print-head">
      <div class="brand-line">${esc(BIZ.name)}</div>
      <div class="doc-line">تقرير المبيعات والمشتريات</div>
      <div class="meta-line">الفترة: ${esc(rlabel)} • تاريخ الطباعة: ${printedAt}</div>
      <div class="meta-line"><b>إجمالي المبيعات: ${money0(st.sales)} ${esc(BIZ.currency)} • إجمالي المشتريات: ${money0(purTotal)} ${esc(BIZ.currency)}</b></div>
    </div>

    <div class="segmented no-print">${ranges.map(([k, l]) => `<button class="chip ${S.reportRange === k ? 'active' : ''}" data-act="report-range" data-id="${k}">${l}</button>`).join('')}</div>
    <div class="card no-print" style="margin-top:10px">
      <div class="grid-2">
        <label class="field"><span>من تاريخ</span><input id="rep-from" type="date" value="${esc(S.reportFrom || '')}"></label>
        <label class="field"><span>إلى تاريخ</span><input id="rep-to" type="date" value="${esc(S.reportTo || '')}"></label>
      </div>
      <div class="tiny muted">الفترة الحالية: ${esc(rlabel)}</div>
    </div>

    <div class="stats" style="margin-top:12px">
      <div class="stat hero">
        <div class="k">إجمالي المبيعات</div>
        <div class="v num">${money0(st.sales)} <small>${esc(BIZ.currency)}</small></div>
        <div class="foot">${st.count} فاتورة بيع • ${nfmt(st.items_count)} كمية</div>
      </div>
      <div class="stat">
        <div class="k">إجمالي المشتريات</div>
        <div class="v num">${money0(purTotal)} <small>${esc(BIZ.currency)}</small></div>
        <div class="foot">${purs.length} فاتورة مشتريات</div>
      </div>
      <div class="stat">
        <div class="k">صافي الفرق (مبيعات − مشتريات)</div>
        <div class="v num" style="color:${gap >= 0 ? 'var(--green)' : 'var(--red)'}">${money0(gap)} <small>${esc(BIZ.currency)}</small></div>
        <div class="foot">${gap >= 0 ? 'المبيعات أعلى' : 'المشتريات أعلى'}</div>
      </div>
      <div class="stat">
        <div class="k">الربح التقديري</div>
        <div class="v num" style="color:${st.profit >= 0 ? 'var(--green)' : 'var(--red)'}">${money0(st.profit)} <small>${esc(BIZ.currency)}</small></div>
        <div class="foot">بعد تكلفة البضاعة والمصروفات</div>
      </div>
      <div class="stat">
        <div class="k">المصروفات</div>
        <div class="v num" style="color:var(--amber)">${money0(st.expenses)}</div>
        <div class="foot">في الفترة</div>
      </div>
      <div class="stat">
        <div class="k">عدد الفواتير</div>
        <div class="v num">${st.count + purs.length}</div>
        <div class="foot">${st.count} بيع • ${purs.length} مشتريات</div>
      </div>
    </div>

    <div class="stats stats-two" style="margin-top:10px">
      <div class="stat">
        <div class="k">مبيعات كاش</div>
        <div class="v num">${money0(cashSales)}</div>
        <div class="foot">${cashOrders.length} فاتورة</div>
      </div>
      <div class="stat">
        <div class="k">مبيعات آجل</div>
        <div class="v num" style="color:${creditSales > 0 ? 'var(--red)' : 'inherit'}">${money0(creditSales)}</div>
        <div class="foot">${creditOrders.length} فاتورة • مستحق ${money0(creditOrders.reduce((a, o) => a + (Number(o.total) - Number(o.paid || 0)), 0))}</div>
      </div>
    </div>

    <div class="stats stats-two" style="margin-top:10px">
      <div class="stat">
        <div class="k">الحجوزات</div>
        <div class="v num">${reserved.length}</div>
        <div class="foot">${money0(reserved.reduce((a, o) => a + Number(o.total), 0))} ${esc(BIZ.currency)} محجوزة (مش محسوبة مبيعات)</div>
      </div>
      <div class="stat">
        <div class="k">تكلفة المبيعات</div>
        <div class="v num">${money0(st.cogs)}</div>
        <div class="foot">متوسط الفاتورة ${money0(st.avg)} ${esc(BIZ.currency)}</div>
      </div>
    </div>

    ${reserved.length ? `<div class="card" style="margin-top:14px">
      <h3 style="font-size:14px;margin-bottom:8px">حجوزات الفترة <span class="tiny muted">— مش محسوبة في المبيعات</span></h3>
      <div class="list">
        ${reserved.map((o) => `<button class="row" data-act="order-open" data-id="${o.id}">
          <div class="main"><div class="t">${esc(o.customer_name || 'عميل')} <span class="tiny muted">رقم ${o.order_no}</span></div><div class="s">${fmtDate(o.order_date)} • ${items(o.id).length} أصناف</div></div>
          <div class="end"><div class="amt num">${money0(o.total)}</div><div class="sub">محجوز</div></div>
        </button>`).join('')}
      </div>
    </div>` : ''}

    <div class="card" style="margin-top:14px">
      <div style="display:flex;justify-content:space-between;align-items:baseline">
        <h3 style="font-size:14px">آخر ٧ أيام</h3>
        <span class="tiny muted">الأعلى ${money0(maxDay)} ${esc(BIZ.currency)}</span>
      </div>
      <div class="bars">
        ${days.map((d) => `<div class="b">
          <i class="${d.total === maxDay && d.total > 0 ? 'hi' : ''}" style="height:${Math.max(3, Math.round(d.total / maxDay * 96))}%"></i>
          <span>${esc(d.label)}</span>
        </div>`).join('')}
      </div>
    </div>

    <div class="card">
      <h3 style="font-size:14px;margin-bottom:8px">أعلى ٥ أصناف مبيعًا</h3>
      ${top.length ? top.map((p, i) => `
        <div class="rank">
          <span class="n">${i + 1}</span>
          <span class="t">${esc(p.name)}</span>
          <span class="bar"><i style="width:${Math.round(p.sales / maxSale * 100)}%"></i></span>
          <span class="num tiny" style="font-weight:700">${money0(p.sales)}</span>
        </div>`).join('')
        : '<p class="tiny muted">مفيش مبيعات في الفترة دي.</p>'}
    </div>

    <div class="card">
      <h3 style="font-size:14px;margin-bottom:6px">ملخص</h3>
      <div class="totals">
        <div class="line"><span>إجمالي المبيعات</span><b class="num">${money(st.sales)}</b></div>
        <div class="line"><span>إجمالي المشتريات</span><b class="num">${money(purTotal)}</b></div>
        <div class="line"><span>صافي الفرق</span><b class="num" style="color:${gap >= 0 ? 'var(--green)' : 'var(--red)'}">${money(gap)}</b></div>
        <div class="line"><span>− تكلفة المبيعات</span><b class="num">${money(st.cogs)}</b></div>
        <div class="line"><span>− المصروفات</span><b class="num">${money(st.expenses)}</b></div>
        <div class="line grand"><span>الربح التقديري</span><b class="num" style="color:${st.profit >= 0 ? 'var(--green)' : 'var(--red)'}">${money(st.profit)}</b></div>
        <div class="line"><span>طلبات اتسلمت</span><b class="num">${live.filter((o) => o.status === 'delivered').length}</b></div>
        <div class="line"><span>طلبات مفتوحة</span><b class="num">${live.filter((o) => o.status !== 'delivered').length}</b></div>
        <div class="line"><span>حجوزات في الفترة</span><b class="num">${reserved.length} • ${money(reserved.reduce((a, o) => a + Number(o.total), 0))}</b></div>
        <div class="line"><span>إجمالي التحصيل</span><b class="num">${money(live.reduce((a, o) => a + Number(o.paid || 0), 0))}</b></div>
        <div class="line"><span>مستحق على العملاء (آجل)</span><b class="num" style="color:var(--red)">${money(live.reduce((a, o) => a + (Number(o.total) - Number(o.paid || 0)), 0))}</b></div>
        <div class="line"><span>مرتجعات في الفترة</span><b class="num" style="color:var(--amber)">${money((DB.data.returns || []).filter((x) => inRange(String(x.created_at || '').slice(0, 10), range)).reduce((a, x) => a + Number(x.amount), 0))}</b></div>
      </div>
    </div>
    <p class="tiny muted no-print" style="margin-top:10px">الربح التقديري = المبيعات − تكلفة البضاعة المبيعة − المصروفات. الحجوزات مش محسوبة في المبيعات.</p>
    <div class="sticky-cta no-print wrap">
      <button class="btn btn-primary" data-act="report-print">${ICON.print} طباعة / PDF</button>
      <button class="btn" data-act="report-image">${ICON.image} مشاركة كصورة</button>
      <button class="btn" data-act="export-report">${ICON.download} تصدير Excel</button>
    </div>
  `;
  return {
    title: 'التقارير', html,
    after() {
      const bind = (sel, key) => {
        const el = document.querySelector(sel);
        if (!el) return;
        el.addEventListener('change', () => {
          S[key] = el.value;
          if (S.reportFrom || S.reportTo) S.reportRange = 'custom';
          route();
        });
      };
      bind('#rep-from', 'reportFrom');
      bind('#rep-to', 'reportTo');
    }
  };
}

/* ---------------- الأحداث ---------------- */
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const id = el.dataset.id;

  switch (act) {
    case 'go': closeDrawer(); go(el.dataset.href); break;
    case 'product-new': productSheet(null); break;
    case 'product-edit': productSheet(id); break;
    case 'product-open': go('#/product/' + id); break;
    case 'led-reset': S_PROD.from = ''; S_PROD.to = ''; S_PROD.type = 'all'; S_PROD.supplier = 'all'; S_PROD.customer = 'all'; route(); break;
    case 'sheet-close': closeSheet(); break;
    case 'product-toggle': {
      const pr = (DB.data.products || []).find((x) => x.id === id);
      if (!pr) { toast('الصنف مش موجود'); break; }
      const wasOff = pr.is_active === false;
      try {
        await DB.saveProduct({ id: pr.id, is_active: wasOff });
        closeSheet();
        route();
        toast(wasOff ? 'الصنف رجع شغال ✓' : 'اتوقف الصنف — مش هيظهر في البيع ولا الشراء ✓');
      } catch (err) {
        toast('مش قدر: ' + String((err && err.message) || err).slice(0, 60));
      }
      break;
    }
    case 'product-del': {
      const prod = (DB.data.products || []).find((x) => x.id === id);
      if (!prod) { toast('الصنف مش موجود'); break; }
      const chk = productDeleteCheck(prod);
      if (!chk.ok) {
        openSheet('مش ممكن يتمسح', `
          <div class="card" style="padding:12px;background:var(--surface-2);border:0;margin-bottom:10px">
            <div style="font-weight:700;margin-bottom:6px">${esc(prod.name)}</div>
            <div class="tiny muted">عليه حركات، فمسحه هيضيّع تاريخه وأرصدته.</div>
          </div>
          <p class="tiny" style="margin-bottom:8px">المسح معمول للصنف اللي اتسجل بالغلط ولسه من غير أي حركة. لو الصنف ده مش عايزه يظهر في البيع والشراء، أوقفه بدل ما تمسحه — تاريخه هيفضل زي ما هو.</p>
          <ul style="margin:0 0 12px 0;padding-inline-start:18px">
            ${chk.reasons.map((r) => `<li class="tiny muted">${esc(r)}</li>`).join('')}
          </ul>
          <button class="btn btn-primary btn-block" data-act="product-toggle" data-id="${prod.id}">إيقاف الصنف</button>
          <button class="btn btn-block" data-act="sheet-close" style="margin-top:8px">تمام</button>
        `);
        break;
      }
      if (!confirm('تحذف الصنف «' + prod.name + '» نهائي؟')) break;
      try {
        await DB.deleteProduct(id);
        closeSheet();
        route();
        toast('اتحذف الصنف ✓');
      } catch (err) {
        openSheet('مش ممكن يتمسح', `<p class="tiny">${esc(String((err && err.message) || err))}</p>
          <button class="btn btn-block" data-act="sheet-close">تمام</button>`);
      }
      break;
    }
    case 'add-stock': stockSheet(id); break;
    case 'customer-new': customerSheet(null); break;
    case 'customer-open': customerSheet(id); break;
    case 'pick-customer': customerPicker(); break;
    case 'pick-cust': S.customerId = id; closeSheet(); route(); break;
    case 'orders-filter': S.orderFilter = id; route(); break;
    case 'orders-reserved': closeDrawer(); S.orderFilter = 'reserved'; go('#/orders'); break;
    case 'draft-keep': {
      const k = currentDraftKind();
      if (k) { const st = draftState(k); if (st) st.draftInfo = null; }
      route(); toast('كمّل الفاتورة ✓');
      break;
    }
    case 'draft-new': {
      const k = currentDraftKind();
      if (k) draftReset(k);
      route(); toast('فاتورة جديدة');
      break;
    }
    case 'draft-stay': closeSheet(); break;
    case 'draft-leave': {
      const k = currentDraftKind();
      if (k) draftTouch(k, true);
      window.__leaveOk = true;
      const href = el.dataset.href;
      closeSheet();
      if (href) go(href); else if (history.length > 1) history.back(); else go('#/');
      setTimeout(() => { window.__leaveOk = false; }, 300);
      break;
    }
    case 'pay-type': S.meta.payment = id; route(); break;
    case 'acc-tab': S_ACC.tab = id; route(); break;
    case 'stmt-customer': go('#/statement/customer/' + id); break;
    case 'stmt-supplier': go('#/statement/supplier/' + id); break;
    case 'stmt-customer-pay': customerStatement(id); break;
    case 'stmt-supplier-pay': supplierStatement(id); break;
    case 'stmt-print': printStatement(); break;
    case 'stmt-image': await shareStatementImage(); break;
    case 'stmt-mode': S_STMT.mode = id === 'summary' ? 'summary' : 'detail'; route(); break;
    case 'stmt-items-toggle': {
      S_STMT.collapsed = S_STMT.collapsed || {};
      const k = el.dataset.key;
      if (S_STMT.collapsed[k]) delete S_STMT.collapsed[k]; else S_STMT.collapsed[k] = true;
      route();
      break;
    }
    case 'pay-customer-new': payPartyPicker('customer'); break;
    case 'pay-supplier-new': payPartyPicker('supplier'); break;
    case 'pay-party': { const [t, pid] = String(id).split(':'); quickPaySheet(t, pid); break; }
    case 'pay-open': payEditSheet(id); break;
    case 'pay-delete': {
      if (!confirm('تلغي الدفعة؟ الأرصدة هترجع زي ما كانت قبلها.')) break;
      try {
        await DB.deletePayment(id);
        closeSheet();
        route();
        toast('اتلغت الدفعة ورجعت الأرصدة ✓');
      } catch (err) {
        toast('مش قدر يلغي: ' + String((err && err.message) || err).slice(0, 60));
      }
      break;
    }
    case 'payments-open': go('#/payments'); break;
    case 'stmt-print-close': closePrintPreview(); break;
    case 'stmt-reset': S_STMT.from = ''; S_STMT.to = ''; S_STMT.type = 'all'; S_STMT.quick = 'all'; route(); break;
    case 'stmt-quick': {
      const now = new Date();
      const iso = (d) => localISO(d);
      if (id === 'all') { S_STMT.from = ''; S_STMT.to = ''; }
      else if (id === 'month') { S_STMT.from = iso(new Date(now.getFullYear(), now.getMonth(), 1)); S_STMT.to = iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)); }
      else { S_STMT.from = iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)); S_STMT.to = iso(new Date(now.getFullYear(), now.getMonth(), 0)); }
      S_STMT.quick = id;
      route(); break;
    }
    case 'sale-return': saleReturnSheet(id); break;
    case 'reserve-convert': reserveConvertSheet(id); break;
    case 'reserve-do': {
      const pay = el.dataset.pay || 'cash';
      await DB.convertReservation(id, pay);
      closeSheet(); route(); toast('اتحول لمبيعات ✓');
      break;
    }
    case 'reserve-cancel': reserveCancelSheet(id); break;
    case 'reserve-cancel-do': {
      await DB.cancelReservation(id);
      closeSheet(); route(); toast('اتلغى الحجز');
      break;
    }
    case 'purchase-return': purchaseReturnSheet(id); break;
    case 'expense-new': expenseSheet(); break;
    case 'backup-json': downloadBackupJson(); break;
    case 'pick-backup-file': { const f = document.querySelector('#restore-file'); if (f) f.click(); break; }
    case 'backup-do-restore': await doRestore(); break;
    case 'backup-csv': downloadBackupCsv(); break;
    case 'backup-server': await makeServerBackup(); break;
    case 'backup-load': await restoreServerBackup(id); break;
    case 'pur-new': S_PUR.cart = []; S_PUR.supplierId = null; S_PUR.editId = null; S_PUR.meta = { discount: 0, payment: 'cash', notes: '' }; go('#/purchase/new'); break;
    case 'pick-supplier': supplierPicker(); break;
    case 'supplier-new': supplierSheet(null); break;
    case 'supplier-edit': supplierSheet(id); break;
    case 'pick-sup': S_PUR.supplierId = id; closeSheet(); route(); break;
    case 'pur-filter': S_PUR.filter = id; route(); break;
    case 'pur-range': S_PUR.range = id; route(); break;
    case 'pur-open': go('#/purchase/' + id); break;
    case 'pur-pay': S_PUR.meta.payment = id; route(); break;
    case 'pur-add': {
      const pr = DB.data.products.find((x) => x.id === id);
      if (!pr) { route(); break; }
      const d = (S_PUR.draft && S_PUR.draft[id]) || {};
      const qty = Number(d.qty) > 0 ? roundQty(d.qty) : 1;
      const cost = d.price != null && d.price !== '' ? roundMoney(d.price) : (Number(pr.cost_price) || 0);
      const ex = S_PUR.cart.find((x) => x.product_id === id);
      if (ex) { ex.qty = qty; ex.unit_cost = cost; }
      else S_PUR.cart.push({ product_id: pr.id, name: pr.name, unit: pr.unit, qty, unit_cost: cost });
      if (S_PUR.draft) delete S_PUR.draft[id];
      route(); break;
    }
    case 'pur-inc': { const c = S_PUR.cart.find((x) => x.product_id === id); if (c) c.qty = roundQty(c.qty + qtyStep(c.unit)); route(); break; }
    case 'pur-dec': { const i = S_PUR.cart.findIndex((x) => x.product_id === id); if (i >= 0) { S_PUR.cart[i].qty = roundQty(S_PUR.cart[i].qty - qtyStep(S_PUR.cart[i].unit)); if (S_PUR.cart[i].qty <= 0) S_PUR.cart.splice(i, 1); } route(); break; }
    case 'pur-save': savePurchase(); break;
    case 'pur-return': purchaseInvoiceReturnSheet(id); break;
    case 'pur-edit': {
      const p = (DB.data.purchases || []).find((x) => x.id === id);
      if (!p) break;
      const its = (DB.data.purchase_items || []).filter((i) => i.purchase_id === id);
      S_PUR.editId = id;
      S_PUR.supplierId = p.supplier_id;
      S_PUR.cart = its.map((i) => {
        const pr = DB.data.products.find((x) => x.id === i.product_id);
        return { product_id: i.product_id, name: i.name, unit: pr ? pr.unit : '', qty: Number(i.qty), unit_cost: Number(i.unit_cost) };
      });
      S_PUR.meta = { discount: Number(p.discount || 0), payment: p.payment_type === 'credit' ? 'credit' : 'cash', notes: p.notes || '' };
      go('#/purchase/new');
      break;
    }
    case 'expense-del': if (confirm('تحذف المصروف؟')) { await DB.deleteExpense(id); route(); toast('اتحذف'); } break;
    case 'exp-range': S_ACC.expRange = id; route(); break;
    case 'purchase-discount': purchaseDiscountSheet(id); break;
    case 'report-range': S.reportRange = id; S.reportFrom = ''; S.reportTo = ''; route(); break;
    case 'report-print': window.print(); break;
    case 'invoice-image': await shareInvoiceImage(el.dataset.kind || 'sale', id); break;
    case 'invoice-image-preview': await previewInvoiceImage(el.dataset.kind || 'sale', id); break;
    case 'export-products': exportProducts(); break;
    case 'export-customers': exportCustomers(); break;
    case 'export-suppliers': exportSuppliers(); break;
    case 'export-report': exportReport(); break;
    case 'report-image': await shareReportImage(); break;
    case 'order-open': go('#/order/' + id); break;
    case 'order-cancel': {
      const backTo = S.editOrderId ? ('#/order/' + S.editOrderId) : '#/orders';
      S.cart = []; S.customerId = null; S.addSearch = ''; S.draft = {}; S.editOrderId = null;
      if (typeof draftClear === 'function') draftClear('order');
      S.meta = { delivery: 0, discount: 0, notes: '', payment: 'cash' };
      go(backTo); toast('اتلغى — مفيش حاجة اتحفظت');
      break;
    }
    case 'pur-cancel': {
      const backTo = S_PUR.editId ? ('#/purchase/' + S_PUR.editId) : '#/purchases';
      S_PUR.cart = []; S_PUR.supplierId = null; S_PUR.draft = {}; S_PUR.editId = null;
      if (typeof draftClear === 'function') draftClear('purchase');
      S_PUR.meta = { discount: 0, payment: 'cash', notes: '' };
      go(backTo); toast('اتلغى — مفيش حاجة اتحفظت');
      break;
    }
    case 'order-new': S.cart = []; S.customerId = null; S.editOrderId = null; S.meta = { delivery: 0, discount: 0, notes: '', payment: 'cash' }; S.addSearch = ''; go('#/order/new'); break;
    case 'order-edit': {
      const o = DB.data.orders.find((x) => x.id === id);
      if (!o) break;
      S.editOrderId = id;
      S.customerId = o.customer_id;
      S.cart = items(id).map((i) => ({ product_id: i.product_id, name: i.name, unit: i.unit, qty: Number(i.qty), unit_price: Number(i.unit_price), cost_price: Number(i.cost_price) }));
      S.meta = { delivery: Number(o.delivery_fee || 0), discount: Number(o.discount || 0), notes: o.notes || '', payment: o.payment_type === 'credit' ? 'credit' : 'cash' };
      S.addSearch = '';
      go('#/order/new');
      break;
    }
    case 'invoice': go('#/invoice/' + id); break;
    case 'print': printMenu(el.dataset.target || '.invoice-sheet', el.dataset.title || ''); break;
    case 'print-now': closeSheet(); printDoc(el.dataset.target || '.invoice-sheet'); break;
    case 'print-pdf': closeSheet(); printDoc(el.dataset.target || '.invoice-sheet'); toast('من نافذة الطباعة اختار «حفظ كـ PDF»'); break;
    case 'print-share': closeSheet(); openPrintPage(el.dataset.target || '.invoice-sheet', el.dataset.title || 'فاتورة'); break;
    case 'invoice-share': await shareInvoice(id); break;
    case 'print-page': openPrintPage(el.dataset.target || '.invoice-sheet', el.dataset.title || 'فاتورة'); break;
    case 'cart-add': {
      const p = DB.data.products.find((x) => x.id === id);
      if (!p) { route(); break; }
      const d = (S.draft && S.draft[id]) || {};
      const qty = Number(d.qty) > 0 ? roundQty(d.qty) : 1;
      const price = d.price != null && d.price !== '' ? roundMoney(d.price) : Number(p.sale_price);
      const ex = S.cart.find((x) => x.product_id === id);
      if (ex) { ex.qty = qty; ex.unit_price = price; }
      else S.cart.push({ product_id: p.id, name: p.name, unit: p.unit, qty, unit_price: price, cost_price: Number(p.cost_price) });
      if (S.draft) delete S.draft[id];
      route(); break;
    }
    case 'cart-inc': {
      const c = S.cart.find((x) => x.product_id === id);
      if (c) c.qty = roundQty(c.qty + qtyStep(c.unit));
      route(); break;
    }
    case 'cart-dec': {
      const i = S.cart.findIndex((x) => x.product_id === id);
      if (i >= 0) { S.cart[i].qty = roundQty(S.cart[i].qty - qtyStep(S.cart[i].unit)); if (S.cart[i].qty <= 0) S.cart.splice(i, 1); }
      route(); break;
    }
    case 'save-order': saveOrder(); break;
    case 'set-status': await DB.setStatus(id, el.dataset.status); route(); toast('اتحدّثت الحالة'); break;
    case 'mark-paid': {
      const o = DB.data.orders.find((x) => x.id === id);
      if (o) { await DB.setPaid(id, Number(o.total)); route(); toast('اتسجل التحصيل ✓'); }
      break;
    }
    case 'order-del': {
      if (!confirm('تحذف الطلب؟ البنود هتتشال والمخزون هيرجع.')) break;
      try {
        await DB.deleteOrder(id);
        go('#/orders');
        route();
        toast('اتحذف الطلب ورجع المخزون ✓');
      } catch (err) {
        toast('مش قدر يحذف: ' + String((err && err.message) || err).slice(0, 60));
      }
      break;
    }
      break;
    case 'signout':
      if (DB.mode === 'cloud') { await DB.signOut(); location.reload(); }
      else if (confirm('ترجّع البيانات التجريبية لأصلها؟')) { DB.reset(); route(); toast('اتصفّرت'); }
      break;
  }
});

document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const f = new FormData(form);
  const kind = form.dataset.form;

  try {
    if (kind === 'product') {
      const p = {
        id: f.get('id') || null,
        name: f.get('name').trim(),
        category: f.get('category').trim(),
        unit: f.get('unit').trim(),
        cost_price: Number(f.get('cost_price')) || 0,
        sale_price: Number(f.get('sale_price')) || 0,
        stock_qty: Number(f.get('stock_qty')) || 0,
        low_stock_at: Number(f.get('low_stock_at')) || 0,
        expiry_date: f.get('expiry_date') || null,
        is_active: true
      };
      const isNew = !p.id;
      if (!p.id) delete p.id;
      await DB.saveProduct(p);
      const pid = p.id || ((DB.data.products.find((x) => x.name === p.name) || {}).id);
      closeSheet();
      if (isNew && typeof S !== 'undefined' && S.addSearch) S.addSearch = '';
      const pr = DB.data.products.find((x) => x.id === pid);
      if (pr) {
        if (typeof S !== 'undefined' && S.cart) S.cart.forEach((c) => { if (c.product_id === pid) { c.name = pr.name; c.unit = pr.unit; c.cost_price = Number(pr.cost_price); } });
        if (typeof S_PUR !== 'undefined' && S_PUR.cart) S_PUR.cart.forEach((c) => { if (c.product_id === pid) { c.name = pr.name; c.unit = pr.unit; } });
        if (typeof draftTouch === 'function') { draftTouch('order', true); draftTouch('purchase', true); }
      }
      route();
      if (isNew) { highlightNewProduct(pid); toast('اتضاف الصنف — اختاره من القائمة ✓'); }
      else toast('اتحفظ ✓');
    }
    if (kind === 'stock') {
      await DB.addStock(f.get('product_id'), Number(f.get('qty')) || 0, Number(f.get('unit_cost')) || 0, f.get('note') || '');
      closeSheet(); route(); toast('اتضاف للمخزون ✓');
    }
    if (kind === 'purchase-invoice-return') {
      await DB.addPurchaseInvoiceReturn(f.get('purchase_id'), f.get('item_id'), Number(f.get('qty')) || 0, f.get('reason') || '');
      closeSheet(); route(); toast('اتسجل المرتجع ✓');
    }
    if (kind === 'expense') {
      await DB.addExpense({ type: f.get('type'), note: f.get('note'), amount: Number(f.get('amount')) || 0, method: f.get('method'), spent_at: f.get('spent_at') });
      closeSheet(); route(); toast('اتسجل المصروف ✓');
    }
    if (kind === 'purchase-discount') {
      await DB.addPurchaseDiscount(f.get('supplier_id'), f.get('supplier_name'), Number(f.get('amount')) || 0, f.get('reason') || '');
      closeSheet(); route(); toast('اتسجل الخصم ✓');
    }
    if (kind === 'sale-return') {
      await DB.addSalesReturn(f.get('order_id'), f.get('item_id'), Number(f.get('qty')) || 0, f.get('reason') || '');
      closeSheet(); route(); toast('اتسجل المرتجع ✓');
    }
    if (kind === 'purchase-return') {
      await DB.addPurchaseReturn(f.get('supplier_id'), f.get('supplier_name'), f.get('product_id'), Number(f.get('qty')) || 0, f.get('reason') || '');
      closeSheet(); route(); toast('اتسجل مرتجع المشتريات ✓');
    }
    if (kind === 'pay-edit') {
      const pid = f.get('id');
      const amount = Number(f.get('amount'));
      if (!(amount > 0)) { toast('اكتب مبلغ صحيح'); return; }
      await DB.updatePayment(pid, { amount, date: f.get('date') || null, method: f.get('method') || 'cash', note: f.get('note') || '' });
      closeSheet();
      route();
      toast('اتعدّلت الدفعة ✓');
      return;
    }

    if (kind === 'pay-customer' || kind === 'pay-supplier') {
      const amount = Number(f.get('amount')) || 0;
      if (amount <= 0) { toast('اكتب مبلغ صحيح'); return; }
      await DB.addPayment(kind === 'pay-customer' ? 'customer' : 'supplier', f.get('party_id'), f.get('party_name'), amount, f.get('note') || '');
      closeSheet(); route(); toast('اتسجلت الدفعة ✓');
    }
    if (kind === 'password') {
      const cur = f.get('current'), nxt = f.get('next'), cnf = f.get('confirm');
      if (nxt !== cnf) { toast('كلمة السر الجديدة وتأكيدها مش زي بعض'); return; }
      if (String(nxt).length < 6) { toast('كلمة السر لازم 6 حروف على الأقل'); return; }
      await DB.changePassword(cur, nxt);
      route(); toast('اتغيرت كلمة السر ✓');
      return;
    }
    if (kind === 'supplier') {
      const sp = { id: f.get('id') || null, name: f.get('name').trim(), phone: f.get('phone').trim(), items: f.get('items').trim(), notes: f.get('notes').trim() };
      if (!sp.name) { toast('اكتب اسم المورد'); return; }
      if (!sp.id) delete sp.id;
      await DB.saveSupplier(sp);
      closeSheet(); route(); toast('اتحفظ ✓');
    }
    if (kind === 'customer') {
      const c = { id: f.get('id') || null, name: f.get('name').trim(), phone: f.get('phone').trim(), address: f.get('address').trim(), notes: f.get('notes').trim() };
      if (!c.id) delete c.id;
      await DB.saveCustomer(c);
      closeSheet(); route(); toast('اتحفظ ✓');
    }
  } catch (err) {
    console.error(err);
    toast('حصلت مشكلة: ' + (err.message || '').slice(0, 40));
  }
});

$('#sheet-close').addEventListener('click', closeSheet);
const menuBtn = document.querySelector('#menu-btn');
if (menuBtn) menuBtn.addEventListener('click', openDrawer);
const drawerClose = document.querySelector('#drawer-close');
if (drawerClose) drawerClose.addEventListener('click', closeDrawer);
const drawerBackdrop = document.querySelector('#drawer-backdrop');
if (drawerBackdrop) drawerBackdrop.addEventListener('click', closeDrawer);
$('#sheet-backdrop').addEventListener('click', closeSheet);
$('#back-btn').addEventListener('click', () => {
  if (typeof draftGuard === 'function' && draftGuard()) { askLeave(''); return; }
  if (history.length > 1) history.back(); else go('#/');
});
$('#top-action').addEventListener('click', () => {});

/* ---------------- التشغيل ---------------- */
async function start() {
  $('#login').hidden = true;
  $('#shell').hidden = false;
  route();
  window.addEventListener('hashchange', route);
}

async function boot() {
  try {
    await DB.init();
  } catch (e) {
    console.error(e);
  }
  if (!DB.hasSession()) {
    $('#login').hidden = false;
    $('#shell').hidden = true;
    $('#login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const err = $('#login-err');
      err.hidden = true;
      try {
        await DB.signIn(f.get('email').trim(), f.get('password'));
        try { window.dispatchEvent(new Event('coco:signedin')); } catch (e2) {}
        start();
      } catch (ex) {
        err.textContent = 'الدخول مش ناجح. راجع البريد وكلمة السر.';
        err.hidden = false;
      }
    });
    return;
  }
  start();
}

boot();
