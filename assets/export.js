/* ===================================================================
   تصدير Excel — ملفات .xlsx حقيقية للشاشات
   بيصدّر كل الصفوف (مش الظاهر بس) وبيحترم البحث/الفلتر المطبّق.
   =================================================================== */

const EXP = { money: 2, qty: 3, date: 4 };

function xlsxStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/* تاريخ حقيقي في Excel (رقم تسلسلي + فورمات yyyy-mm-dd) */
function xlDate(iso) {
  const s = String(iso || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  const t = Date.parse(s + 'T00:00:00Z');
  if (isNaN(t)) return '';
  return { v: Math.round((t - Date.UTC(1899, 11, 30)) / 86400000), s: EXP.date };
}

function xlSave(filename, sheets) {
  try {
    XLSX.download(filename, sheets);
    toast('اتصدّر ملف Excel ✓');
  } catch (err) {
    toast('مش قدر يصدّر: ' + String((err && err.message) || err).slice(0, 60));
  }
}

/* ---------------- الأصناف ---------------- */
function exportProducts() {
  const q = (S_PROD.search || '').trim().toLowerCase();
  const list = DB.data.products.filter((p) => !q || (p.name + ' ' + (p.category || '')).toLowerCase().includes(q));
  const rows = [['الصنف', 'الوحدة', 'مشتريات', 'مبيعات', 'محجوز', 'الرصيد', 'التكلفة', 'سعر البيع', 'قيمة المخزون', 'أقل كمية', 'الصلاحية', 'الحالة']];
  list.forEach((p) => {
    const st = productStats(p.id);
    const stock = roundQty(Number(p.stock_qty) || 0);
    const cost = Number(p.cost_price) || 0;
    rows.push([
      p.name,
      p.unit || '',
      roundQty(st.purchaseQty),
      roundQty(st.saleQty),
      roundQty(st.reserveQty),
      stock,
      roundMoney(cost),
      roundMoney(Number(p.sale_price) || 0),
      roundMoney(stock * cost),
      roundQty(Number(p.low_stock_at) || 0),
      p.expiry_date ? xlDate(p.expiry_date) : '',
      p.is_active === false ? 'موقوف' : 'شغال'
    ]);
  });
  xlSave('الأصناف-' + xlsxStamp() + '.xlsx', [{
    name: 'الأصناف', rows,
    widths: [32, 10, 11, 11, 10, 11, 11, 11, 13, 10, 12, 9],
    colStyles: [0, 0, EXP.qty, EXP.qty, EXP.qty, EXP.qty, EXP.money, EXP.money, EXP.money, EXP.qty, 0, 0]
  }]);
}

/* ---------------- العملاء ---------------- */
function exportCustomers() {
  const list = DB.data.customers.slice().sort((a, b) => customerStats(b).total - customerStats(a).total);
  const rows = [['العميل', 'الرقم', 'عدد الطلبات', 'إجمالي المشتريات', 'المدفوع', 'المستحق عليه']];
  list.forEach((c) => {
    const s = customerStats(c);
    rows.push([c.name, c.phone || '', s.count, roundMoney(s.total), roundMoney(s.total - s.due), roundMoney(s.due)]);
  });
  xlSave('العملاء-' + xlsxStamp() + '.xlsx', [{
    name: 'العملاء', rows,
    widths: [28, 16, 11, 15, 13, 14],
    colStyles: [0, 0, 0, EXP.money, EXP.money, EXP.money]
  }]);
}

/* ---------------- الموردين ---------------- */
function exportSuppliers() {
  const list = suppliersDue();
  const rows = [['المورد', 'إجمالي المشتريات', 'المدفوع', 'المتبقي', 'الحالة']];
  list.forEach(({ s, total, paid, due }) => {
    rows.push([
      s.name,
      roundMoney(total),
      roundMoney(paid),
      roundMoney(Math.abs(due)),
      due > 0 ? 'له عندنا' : (due < 0 ? 'رصيد لنا عنده' : 'مسدد')
    ]);
  });
  xlSave('الموردين-' + xlsxStamp() + '.xlsx', [{
    name: 'الموردين', rows,
    widths: [28, 16, 13, 13, 14],
    colStyles: [0, EXP.money, EXP.money, EXP.money, 0]
  }]);
}

/* ---------------- التقارير ---------------- */
function exportReport() {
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
  const creditDue = creditOrders.reduce((a, o) => a + (Number(o.total) - Number(o.paid || 0)), 0);
  const collected = live.reduce((a, o) => a + Number(o.paid || 0), 0);
  const rets = (DB.data.returns || []).filter((x) => inRange(String(x.created_at || '').slice(0, 10), range))
    .reduce((a, x) => a + Number(x.amount), 0);
  const gap = st.sales - purTotal;
  const M = (v) => ({ v: roundMoney(v), s: EXP.money });
  const N = (v) => ({ v: v, s: 0 });

  const sum = [['البند', 'القيمة']];
  sum.push(['الفترة', reportRangeLabel()]);
  sum.push(['إجمالي المبيعات', M(st.sales)]);
  sum.push(['عدد فواتير البيع', N(st.count)]);
  sum.push(['إجمالي المشتريات', M(purTotal)]);
  sum.push(['عدد فواتير المشتريات', N(purs.length)]);
  sum.push(['صافي الفرق (مبيعات − مشتريات)', M(gap)]);
  sum.push(['تكلفة المبيعات', M(st.cogs)]);
  sum.push(['المصروفات', M(st.expenses)]);
  sum.push(['الربح التقديري', M(st.profit)]);
  sum.push(['متوسط الفاتورة', M(st.avg)]);
  sum.push(['مبيعات كاش', M(cashSales)]);
  sum.push(['عدد فواتير الكاش', N(cashOrders.length)]);
  sum.push(['مبيعات آجل', M(creditSales)]);
  sum.push(['عدد فواتير الآجل', N(creditOrders.length)]);
  sum.push(['مستحق على العملاء (آجل)', M(creditDue)]);
  sum.push(['إجمالي التحصيل', M(collected)]);
  sum.push(['الحجوزات (عدد)', N(reserved.length)]);
  sum.push(['قيمة الحجوزات', M(reserved.reduce((a, o) => a + Number(o.total), 0))]);
  sum.push(['مرتجعات في الفترة', M(rets)]);
  sum.push(['طلبات اتسلمت', N(live.filter((o) => o.status === 'delivered').length)]);
  sum.push(['طلبات مفتوحة', N(live.filter((o) => o.status !== 'delivered').length)]);
  sum.push(['عدد الأصناف المباعة (كمية)', { v: roundQty(st.items_count), s: EXP.qty }]);

  const byProd = {};
  live.forEach((o) => items(o.id).forEach((i) => {
    const k = i.product_id || i.name;
    byProd[k] = byProd[k] || { name: i.name, qty: 0, sales: 0, profit: 0 };
    byProd[k].qty += Number(i.qty);
    byProd[k].sales += Number(i.qty) * Number(i.unit_price);
    byProd[k].profit += Number(i.qty) * (Number(i.unit_price) - Number(i.cost_price));
  }));
  const topAll = Object.values(byProd).sort((a, b) => b.sales - a.sales);
  const topRows = [['الصنف', 'الكمية', 'المبيعات', 'الربح']];
  topAll.forEach((p) => topRows.push([p.name, roundQty(p.qty), roundMoney(p.sales), roundMoney(p.profit)]));

  const ordRows = [['رقم الفاتورة', 'التاريخ', 'العميل', 'النوع', 'الإجمالي', 'المدفوع', 'المتبقي', 'الحالة']];
  live.slice().sort((a, b) => String(a.order_date).localeCompare(String(b.order_date)) || Number(a.order_no) - Number(b.order_no))
    .forEach((o) => {
      const total = Number(o.total), paid = Number(o.paid || 0);
      ordRows.push([
        Number(o.order_no) || o.order_no,
        xlDate(o.order_date),
        o.customer_name || 'نقدي',
        o.payment_type === 'credit' ? 'آجل' : 'كاش',
        roundMoney(total), roundMoney(paid), roundMoney(total - paid),
        (STATUS[o.status] && STATUS[o.status].label) || o.status || ''
      ]);
    });

  const purRows = [['رقم الفاتورة', 'التاريخ', 'المورد', 'النوع', 'الإجمالي', 'المدفوع', 'المتبقي']];
  purs.slice().sort((a, b) => String(day(a)).localeCompare(String(day(b))) || Number(a.purchase_no) - Number(b.purchase_no))
    .forEach((p) => {
      const total = Number(p.total || 0), paid = Number(p.paid || 0);
      purRows.push([
        Number(p.purchase_no) || p.purchase_no,
        xlDate(day(p)),
        p.supplier_name || '',
        p.payment_type === 'credit' ? 'آجل' : 'كاش',
        roundMoney(total), roundMoney(paid), roundMoney(total - paid)
      ]);
    });

  const resRows = [['رقم الطلب', 'التاريخ', 'العميل', 'الإجمالي', 'الحالة']];
  reserved.slice().sort((a, b) => String(a.order_date).localeCompare(String(b.order_date)))
    .forEach((o) => resRows.push([
      Number(o.order_no) || o.order_no,
      xlDate(o.order_date),
      o.customer_name || 'عميل',
      roundMoney(Number(o.total)),
      'محجوز — مش محسوب مبيعات'
    ]));

  xlSave('تقرير-' + xlsxStamp() + '.xlsx', [
    { name: 'ملخص', rows: sum, widths: [34, 18], colStyles: [0, 0] },
    { name: 'مبيعات الأصناف', rows: topRows, widths: [30, 11, 14, 14], colStyles: [0, EXP.qty, EXP.money, EXP.money] },
    { name: 'فواتير البيع', rows: ordRows, widths: [13, 12, 24, 8, 13, 13, 13, 13], colStyles: [0, 0, 0, 0, EXP.money, EXP.money, EXP.money, 0] },
    { name: 'فواتير المشتريات', rows: purRows, widths: [13, 12, 24, 8, 13, 13, 13], colStyles: [0, 0, 0, 0, EXP.money, EXP.money, EXP.money] },
    { name: 'الحجوزات', rows: resRows, widths: [12, 12, 24, 13, 26], colStyles: [0, 0, 0, EXP.money, 0] }
  ]);
}
