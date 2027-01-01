/* ===================================================================
   طبقة البيانات — تشتغل على وضعين:
   1) تجريبي: كل حاجة في localStorage (مفيش سيرفر، مفيش حساب)
   2) Supabase: لما تتحط supabaseUrl + supabaseAnonKey في config.js
   نفس الواجهة (window.DB) في الحالتين، فالشاشات مش بتفرق.
   =================================================================== */

/* تاريخ اليوم بالتوقيت المحلي (مش UTC) — عشان الفواتير اللي بتتعمل بعد نص الليل متتسجلش بيوم غلط */
const localISO = (d) => {
  const x = d ? new Date(d) : new Date();
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
};


(function () {
  const cfg = window.APP_CONFIG || {};
  const CLOUD = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  const LS = 'homeshop.v1';
  const SESSION = 'homeshop.session';

  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  /* ---------------------------------------------------------------
     بيانات تجريبية — عشان النسخة اللي بتتعرض عليها فيها حياة
     --------------------------------------------------------------- */
  function seed() {
    const P = (name, cat, unit, cost, price, qty, low, expiry) => ({
      id: uid(), name, category: cat, unit, cost_price: cost, sale_price: price,
      stock_qty: qty, low_stock_at: low, expiry_date: expiry || null, is_active: true
    });
    const products = [
      P('شيكولاتة بلجيكي ٧٠٪', 'شيكولاتة', 'قطعة 100 جم', 55, 85, 24, 6, '2027-08-30'),
      P('شيكولاتة بالبندق', 'شيكولاتة', 'قطعة 100 جم', 60, 95, 18, 6, '2027-07-15'),
      P('ترافل مشكل', 'شيكولاتة', 'علبة 250 جم', 130, 210, 9, 4, '2027-02-20'),
      P('عسل جبلي', 'عسل ومربات', 'برطمان 500 جم', 180, 260, 12, 4, '2028-01-10'),
      P('تمر مجهول', 'تمر ومكسرات', 'كيلو', 120, 180, 15, 5, '2027-06-01'),
      P('مكسرات مشكلة محمصة', 'تمر ومكسرات', 'كيس 250 جم', 95, 145, 7, 5, '2027-03-12'),
      P('زبدة فستق', 'عسل ومربات', 'برطمان 200 جم', 140, 210, 4, 5, '2027-05-05'),
      P('كاكاو خام للشرب', 'مشروبات', 'كيس 200 جم', 70, 110, 20, 6, '2027-09-01'),
      P('بسكويت لوتس', 'بسكويت', 'باكيت', 25, 40, 30, 10, '2027-04-18'),
      P('جرانولا بالعسل', 'بسكويت', 'علبة 300 جم', 55, 90, 3, 5, '2027-01-10'),
      P('ملبن مكسرات', 'حلويات', 'علبة 400 جم', 80, 130, 0, 4, '2027-02-01'),
      P('قهوة تركي محمصة', 'مشروبات', 'كيس 250 جم', 90, 140, 11, 4, '2027-10-20')
    ];

    const C = (name, phone, notes) => ({ id: uid(), name, phone: phone || '', address: '', notes: notes || '' });
    const customers = [
      C('أم يوسف', '01001234567', 'بتطلب كل خميس تقريباً — توصيل العجمي'),
      C('أ. سارة عبد الرحمن', '01122334455', 'بتحب الشيكولاتة الداكنة'),
      C('محمد الطيب', '01233445566', ''),
      C('هدى شعبان', '01099887766', 'طلبات المناسبات — بتسأل على علب الهدايا'),
      C('نقدي / زبون عابر', '', 'بيع مباشر من البيت')
    ];

    const today = new Date();
    const iso = (d) => localISO(d);
    const daysAgo = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return iso(d); };

    // مولّد أرقام شبه عشوائي ثابت عشان البيانات متتغيرش كل مرة
    let s = 20261231;
    const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

    const orders = [], order_items = [], movements = [];
    const statuses = ['delivered', 'delivered', 'delivered', 'delivered', 'confirmed', 'new', 'canceled'];
    let seq = 1041;
    const plan = [
      { ago: 0, status: 'new' }, { ago: 0, status: 'confirmed' }, { ago: 0, status: 'delivered' },
      { ago: 1, status: 'delivered' }, { ago: 1, status: 'delivered' }, { ago: 2, status: 'delivered' },
      { ago: 3, status: 'delivered' }, { ago: 4, status: 'delivered' }, { ago: 5, status: 'canceled' },
      { ago: 6, status: 'delivered' }, { ago: 8, status: 'delivered' }, { ago: 10, status: 'delivered' },
      { ago: 13, status: 'delivered' }, { ago: 16, status: 'delivered' }, { ago: 21, status: 'delivered' },
      { ago: 26, status: 'delivered' }, { ago: 33, status: 'delivered' }, { ago: 40, status: 'delivered' }
    ];

    plan.forEach((row, i) => {
      const cust = pick(customers);
      const items = [];
      const n = 1 + Math.floor(rnd() * 3);
      const used = new Set();
      for (let k = 0; k < n; k++) {
        const p = pick(products);
        if (used.has(p.id)) continue;
        used.add(p.id);
        const qty = 1 + Math.floor(rnd() * 3);
        items.push({
          id: uid(), product_id: p.id, name: p.name, unit: p.unit,
          qty, unit_price: p.sale_price, cost_price: p.cost_price
        });
      }
      const subtotal = items.reduce((a, it) => a + it.qty * it.unit_price, 0);
      const delivery = rnd() > 0.45 ? 25 : 0;
      const discount = rnd() > 0.85 ? 20 : 0;
      const id = uid();
      orders.push({
        id, order_no: seq++, customer_id: cust.id, customer_name: cust.name,
        status: row.status, order_date: daysAgo(row.ago),
        subtotal, discount, delivery_fee: delivery, total: subtotal - discount + delivery,
        paid: row.status === 'delivered' ? subtotal - discount + delivery : 0,
        notes: '', created_at: new Date(Date.now() - row.ago * 864e5).toISOString()
      });
      items.forEach((it) => order_items.push(Object.assign({ id: uid(), order_id: id }, it)));
    });

    movements.push({
      id: uid(), product_id: products[0].id, kind: 'in', qty: 30, unit_cost: 55,
      note: 'فاتورة شراء 2026/12', created_at: new Date(Date.now() - 12 * 864e5).toISOString()
    });

    return { products, customers, orders, order_items, movements, suppliers: [], payments: [], returns: [], expenses: [], purchases: [], purchase_items: [], meta: { order_seq: seq } };
  }

  /* ---------------------------------------------------------------
     الوضع التجريبي
     --------------------------------------------------------------- */
  let local = null;
  function localLoad() {
    if (local) return local;
    try {
      const raw = localStorage.getItem(LS);
      local = raw ? JSON.parse(raw) : seed();
    } catch (e) { local = seed(); }
    if (!local.orders) local = seed();
    return local;
  }
  function localSave() {
    try { localStorage.setItem(LS, JSON.stringify(local)); } catch (e) { console.warn('save failed', e); }
  }

  /* ---------------------------------------------------------------
     وضع Supabase (REST مباشرة — من غير أي مكتبة زيادة)
     --------------------------------------------------------------- */
  let session = null;
  try { session = JSON.parse(localStorage.getItem(SESSION) || 'null'); } catch (e) { session = null; }

  async function authRequest(path, body) {
    const res = await fetch(cfg.supabaseUrl + path, {
      method: 'POST',
      headers: { apikey: cfg.supabaseAnonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  }

  async function refreshSession() {
    if (!session || !session.refresh_token) throw new Error('no session');
    const data = await authRequest('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token });
    session = data;
    localStorage.setItem(SESSION, JSON.stringify(session));
  }

  function sessionFresh() {
    if (!session || !session.access_token) return false;
    const exp = Number(session.expires_at || 0);
    if (!exp) return true;
    return exp * 1000 - Date.now() > 90 * 1000; // نجدد قبل الانتهاء بدقيقة ونص
  }

  async function ensureSession() {
    if (!session || !session.access_token) return;
    if (sessionFresh()) return;
    if (!session.refresh_token) return;
    try { await refreshSession(); } catch (e) { await hardSignOut(); }
  }

  async function hardSignOut() {
    session = null;
    DB.user = null;
    try { window.__sessExpired = true; } catch (e) {}
    try { localStorage.removeItem(SESSION); } catch (e) {}
    try {
      if (typeof window !== 'undefined' && window.__sessionExpired) window.__sessionExpired();
    } catch (e) {}
  }

  async function rest(path, opts) {
    opts = opts || {};
    await ensureSession();
    if (!session || !session.access_token) {
      throw new Error('الجلسة انتهت — سجّل دخول تاني');
    }
    const call = async () => {
      const token = (session && session.access_token) || cfg.supabaseAnonKey;
      return fetch(cfg.supabaseUrl + '/rest/v1' + path, {
        method: opts.method || 'GET',
        headers: Object.assign({
          apikey: cfg.supabaseAnonKey,
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        }, opts.headers || {}),
        body: opts.body ? JSON.stringify(opts.body) : undefined
      });
    };
    let res = await call();
    if (res.status === 401 && session && session.refresh_token) {
      try { await refreshSession(); } catch (e) { await hardSignOut(); throw new Error('الجلسة انتهت — سجّل دخول تاني'); }
      res = await call();
    }
    if (!res.ok) throw new Error((await res.text()) || ('HTTP ' + res.status));
    const txt = await res.text();
    return txt ? JSON.parse(txt) : null;
  }

  // تحديث إجماليات المورد بشكل ذرّي (زيادة/نقص) بدل القراءة والتعديل من الكاش
  async function supTotals(supplierId, dTotal, dPaid) {
    if (!supplierId) return;
    const t = Number(dTotal) || 0, p = Number(dPaid) || 0;
    if (!t && !p) return;
    await rest('/rpc/add_supplier_totals', { method: 'POST', body: { p_supplier: supplierId, p_total: t, p_paid: p } });
  }

  const TABLES = ['products', 'customers', 'orders', 'order_items', 'movements', 'suppliers', 'payments', 'returns', 'expenses', 'purchases', 'purchase_items'];
  const cache = { products: [], customers: [], orders: [], order_items: [], movements: [], suppliers: [], payments: [], returns: [], expenses: [], purchases: [], purchase_items: [] };

  async function pullAll() {
    const results = await Promise.all(TABLES.map((t) =>
      rest('/' + t + '?select=*').catch(() => [])
    ));
    TABLES.forEach((t, i) => { cache[t] = results[i] || []; });
  }

  /* ---------------------------------------------------------------
     الواجهة الموحّدة
     --------------------------------------------------------------- */
  const DB = {
    mode: CLOUD ? 'cloud' : 'local',
    get data() { return CLOUD ? cache : localLoad(); },
    user: null,

    async init() {
      if (CLOUD) {
        if (session && session.access_token) {
          try { await pullAll(); this.user = { email: session.user_email || '' }; }
          catch (e) { /* هيتعرض شاشة الدخول */ }
        }
        return;
      }
      localLoad(); localSave();
    },

    hasSession() { return CLOUD ? !!(session && session.access_token) : true; },

    sessionState() {
      if (!CLOUD) return 'ok';
      if (session && session.access_token) return 'ok';
      return 'expired';
    },

    sessionExpiry() {
      if (!session) return null;
      const exp = Number(session.expires_at || 0);
      return exp ? exp * 1000 : null;
    },

    async signIn(email, password) {
      const data = await authRequest('/auth/v1/token?grant_type=password', { email, password });
      session = data;
      session.user_email = email;
      localStorage.setItem(SESSION, JSON.stringify(session));
      try { window.__sessExpired = false; } catch (e) {}
      this.user = { email };
      await pullAll();
    },

    async changePassword(currentPassword, newPassword) {
      if (!CLOUD) throw new Error('مش متاح في النسخة التجريبية');
      const email = (session && session.user_email) || '';
      if (!email) throw new Error('لازم تدخل تاني');
      // تأكيد كلمة السر الحالية
      await authRequest('/auth/v1/token?grant_type=password', { email, password: currentPassword });
      const token = (session && session.access_token) || cfg.supabaseAnonKey;
      const res = await fetch(cfg.supabaseUrl + '/auth/v1/user', {
        method: 'PUT',
        headers: { apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPassword })
      });
      if (!res.ok) throw new Error((await res.text()) || ('HTTP ' + res.status));
      // دخول تاني بكلمة السر الجديدة
      await this.signIn(email, newPassword);
      return true;
    },

    async signOut() {
      session = null;
      this.user = null;
      localStorage.removeItem(SESSION);
      if (CLOUD) { try { await pullAll(); } catch (e) {} }
    },

    async refresh() { if (CLOUD) await pullAll(); },

    reset() {
      local = seed(); localSave();
    },

    /* --- CRUD --- */
    async saveProduct(p) {
      if (CLOUD) {
        if (p.id) await rest('/products?id=eq.' + p.id, { method: 'PATCH', body: p });
        else await rest('/products', { method: 'POST', body: p });
        await pullAll();
      } else {
        const d = localLoad();
        if (!p.id) { p.id = uid(); d.products.unshift(p); }
        else { const i = d.products.findIndex((x) => x.id === p.id); d.products[i] = Object.assign({}, d.products[i], p); }
        localSave();
      }
    },

    async deleteProduct(id) {
      if (CLOUD) {
        // الحذف من السيرفر بيتأكد إن الرصيد صفر ومفيش أي حركات على الصنف
        try {
          await rest('/rpc/delete_product', { method: 'POST', body: { p_id: id } });
        } catch (e) {
          let msg = String((e && e.message) || e);
          try { const j = JSON.parse(msg); if (j && j.message) msg = j.message; } catch (e2) {}
          throw new Error(msg);
        }
        await pullAll();
      } else {
        const d = localLoad();
        d.products = d.products.filter((x) => x.id !== id);
        localSave();
      }
    },

    async saveCustomer(c) {
      if (CLOUD) {
        if (c.id) await rest('/customers?id=eq.' + c.id, { method: 'PATCH', body: c });
        else await rest('/customers', { method: 'POST', body: c });
        await pullAll();
      } else {
        const d = localLoad();
        if (!c.id) { c.id = uid(); d.customers.unshift(c); }
        else { const i = d.customers.findIndex((x) => x.id === c.id); d.customers[i] = Object.assign({}, d.customers[i], c); }
        localSave();
      }
    },

    async saveSupplier(sp) {
      if (CLOUD) {
        if (sp.id) await rest('/suppliers?id=eq.' + sp.id, { method: 'PATCH', body: sp });
        else await rest('/suppliers', { method: 'POST', body: sp });
        await pullAll();
      } else {
        const d = localLoad();
        d.suppliers = d.suppliers || [];
        if (!sp.id) { sp.id = uid(); d.suppliers.unshift(sp); }
        else { const i = d.suppliers.findIndex((x) => x.id === sp.id); d.suppliers[i] = Object.assign({}, d.suppliers[i], sp); }
        localSave();
      }
    },

    async createOrder(order, items) {
      const d = this.data;
      const id = uid();
      const rec = Object.assign({
        id, status: 'new', order_date: localISO(),
        paid: 0, created_at: new Date().toISOString()
      }, order);
      // رقم الفاتورة بيتحدد من السيرفر (order_no_seq) — مش من المتصفح
      delete rec.order_no;
      let seq = CLOUD ? null : (d.meta.order_seq = (d.meta.order_seq || 1000) + 1);

      const reserved = rec.status === 'reserved';
      if (CLOUD) {
        const saved = await rest('/orders', { method: 'POST', body: rec });
        const row = Array.isArray(saved) ? saved[0] : saved;
        seq = (row && row.order_no != null)
          ? Number(row.order_no)
          : (d.orders.reduce((m, o) => Math.max(m, o.order_no || 0), 1000) + 1);
        rec.order_no = seq;
        const rows = items.map((it) => Object.assign({ id: uid(), order_id: id }, it));
        await rest('/order_items', { method: 'POST', body: rows });
        for (const it of (reserved ? [] : items)) {
          const p = d.products.find((x) => x.id === it.product_id);
          if (p) await rest('/products?id=eq.' + p.id, { method: 'PATCH', body: { stock_qty: Math.max(0, Number(p.stock_qty) - it.qty) } });
          await rest('/movements', { method: 'POST', body: { id: uid(), product_id: it.product_id, kind: 'out', qty: it.qty, unit_cost: it.cost_price, note: 'طلب #' + seq, created_at: new Date().toISOString() } });
        }
        await pullAll();
      } else {
        d.orders.unshift(rec);
        items.forEach((it) => d.order_items.push(Object.assign({ id: uid(), order_id: id }, it)));
        (reserved ? [] : items).forEach((it) => {
          const p = d.products.find((x) => x.id === it.product_id);
          if (p) p.stock_qty = Math.max(0, Number(p.stock_qty) - it.qty);
          d.movements.unshift({ id: uid(), product_id: it.product_id, kind: 'out', qty: it.qty, unit_cost: it.cost_price, note: 'طلب #' + seq, created_at: new Date().toISOString() });
        });
        localSave();
      }
      return rec;
    },

    async setStatus(orderId, status) {
      const d = this.data;
      const order = d.orders.find((o) => o.id === orderId);
      if (!order) return;
      const items = d.order_items.filter((i) => i.order_id === orderId);
      const restore = order.status === 'canceled' && status !== 'canceled';
      const drain = order.status !== 'canceled' && status === 'canceled';

      if (CLOUD) {
        await rest('/orders?id=eq.' + orderId, { method: 'PATCH', body: { status } });
        for (const it of items) {
          const p = d.products.find((x) => x.id === it.product_id);
          if (!p) continue;
          const delta = restore ? it.qty : drain ? -it.qty : 0;
          if (delta) await rest('/products?id=eq.' + p.id, { method: 'PATCH', body: { stock_qty: Math.max(0, Number(p.stock_qty) + delta) } });
        }
        await pullAll();
      } else {
        order.status = status;
        if (restore || drain) {
          items.forEach((it) => {
            const p = d.products.find((x) => x.id === it.product_id);
            if (p) p.stock_qty = Math.max(0, Number(p.stock_qty) + (restore ? it.qty : -it.qty));
          });
        }
        localSave();
      }
    },

    async setPaid(orderId, amount) {
      if (CLOUD) { await rest('/orders?id=eq.' + orderId, { method: 'PATCH', body: { paid: amount } }); await pullAll(); }
      else { const d = localLoad(); const o = d.orders.find((x) => x.id === orderId); if (o) o.paid = amount; localSave(); }
    },

    async addStock(productId, qty, unitCost, note) {
      const d = this.data;
      const p = d.products.find((x) => x.id === productId);
      if (!p) return;
      if (CLOUD) {
        await rest('/products?id=eq.' + p.id, { method: 'PATCH', body: { stock_qty: Number(p.stock_qty) + Number(qty), cost_price: unitCost || p.cost_price } });
        await rest('/movements', { method: 'POST', body: { id: uid(), product_id: p.id, kind: 'in', qty: Number(qty), unit_cost: unitCost || p.cost_price, note: note || '', created_at: new Date().toISOString() } });
        await pullAll();
      } else {
        p.stock_qty = Number(p.stock_qty) + Number(qty);
        if (unitCost) p.cost_price = unitCost;
        d.movements.unshift({ id: uid(), product_id: p.id, kind: 'in', qty: Number(qty), unit_cost: unitCost || p.cost_price, note: note || '', created_at: new Date().toISOString() });
        localSave();
      }
    },

    async savePurchase(purchase, items) {
      const d = this.data;
      const id = uid();
      const rec = Object.assign({ id, purchase_date: localISO(), created_at: new Date().toISOString() }, purchase);
      // رقم فاتورة المشتريات من السيرفر كمان (purchase_no_seq)
      delete rec.purchase_no;
      let seq = CLOUD ? null : ((d.meta.purchase_seq = (d.meta.purchase_seq || 0) + 1));
      if (CLOUD) {
        const saved = await rest('/purchases', { method: 'POST', body: rec });
        const row = Array.isArray(saved) ? saved[0] : saved;
        seq = (row && row.purchase_no != null)
          ? Number(row.purchase_no)
          : ((d.purchases || []).reduce((m, x) => Math.max(m, x.purchase_no || 0), 0) + 1);
        rec.purchase_no = seq;
        const rows = items.map((it) => Object.assign({ id: uid(), purchase_id: id }, it));
        await rest('/purchase_items', { method: 'POST', body: rows });
        for (const it of items) {
          const prod = d.products.find((x) => x.id === it.product_id);
          if (!prod) continue;
          const oldQty = Number(prod.stock_qty), oldCost = Number(prod.cost_price);
          const newQty = oldQty + Number(it.qty);
          const newCost = newQty > 0 ? ((oldQty * oldCost) + (Number(it.qty) * Number(it.unit_cost))) / newQty : Number(it.unit_cost);
          await rest('/products?id=eq.' + prod.id, { method: 'PATCH', body: { stock_qty: newQty, cost_price: Math.round(newCost * 100) / 100 } });
          await rest('/movements', { method: 'POST', body: { id: uid(), product_id: prod.id, kind: 'in', qty: Number(it.qty), unit_cost: Number(it.unit_cost), note: 'فاتورة مشتريات رقم ' + seq + ' — ' + (rec.supplier_name || ''), created_at: new Date().toISOString() } });
        }
        await supTotals(rec.supplier_id, Number(rec.total) || 0, rec.payment_type === 'cash' ? (Number(rec.total) || 0) : 0);
        await pullAll();
      } else {
        d.purchases.unshift(rec);
        items.forEach((it) => {
          d.purchase_items.push(Object.assign({ id: uid(), purchase_id: id }, it));
          const prod = d.products.find((x) => x.id === it.product_id);
          if (!prod) return;
          const oldQty = Number(prod.stock_qty), oldCost = Number(prod.cost_price);
          const newQty = oldQty + Number(it.qty);
          prod.cost_price = newQty > 0 ? Math.round(((oldQty * oldCost) + (Number(it.qty) * Number(it.unit_cost))) / newQty * 100) / 100 : Number(it.unit_cost);
          prod.stock_qty = newQty;
          d.movements.unshift({ id: uid(), product_id: prod.id, kind: 'in', qty: Number(it.qty), unit_cost: Number(it.unit_cost), note: 'فاتورة مشتريات رقم ' + seq + ' — ' + (rec.supplier_name || ''), created_at: new Date().toISOString() });
        });
        const sup = (d.suppliers || []).find((x) => x.id === rec.supplier_id);
        if (sup) { sup.total_purchases = Number(sup.total_purchases || 0) + Number(rec.total); if (rec.payment_type === 'cash') sup.paid = Number(sup.paid || 0) + Number(rec.total); }
        localSave();
      }
      return rec;
    },

    async addPurchaseInvoiceReturn(purchaseId, itemId, qty, reason) {
      const d = this.data;
      const it = (d.purchase_items || []).find((x) => x.id === itemId);
      const pur = (d.purchases || []).find((x) => x.id === purchaseId);
      if (!it || !pur) return;
      qty = Math.min(Number(qty) || 0, Number(it.qty));
      if (qty <= 0) return;
      const amount = qty * Number(it.unit_cost);
      const row = { id: uid(), kind: 'purchase', purchase_id: purchaseId, supplier_id: pur.supplier_id, supplier_name: pur.supplier_name, product_id: it.product_id, product_name: it.name, qty, unit_price: Number(it.unit_cost), amount, reason: reason || '', created_at: new Date().toISOString() };
      const prod = d.products.find((x) => x.id === it.product_id);
      if (CLOUD) {
        await rest('/returns', { method: 'POST', body: row });
        await rest('/purchase_items?id=eq.' + it.id, { method: 'PATCH', body: { qty: Number(it.qty) - qty } });
        if (prod) await rest('/products?id=eq.' + prod.id, { method: 'PATCH', body: { stock_qty: Math.max(0, Number(prod.stock_qty) - qty) } });
        await supTotals(pur.supplier_id, -amount, 0);
        await rest('/movements', { method: 'POST', body: { id: uid(), product_id: it.product_id, kind: 'out', qty, unit_cost: Number(it.unit_cost), note: 'مرتجع مشتريات — فاتورة ' + pur.purchase_no + (reason ? ' — ' + reason : ''), created_at: new Date().toISOString() } });
        await pullAll();
      } else {
        d.returns.unshift(row);
        it.qty = Number(it.qty) - qty;
        if (prod) prod.stock_qty = Math.max(0, Number(prod.stock_qty) - qty);
        const sup = (d.suppliers || []).find((x) => x.id === pur.supplier_id);
        if (sup) sup.total_purchases = Math.max(0, Number(sup.total_purchases || 0) - amount);
        d.movements.unshift({ id: uid(), product_id: it.product_id, kind: 'out', qty, unit_cost: Number(it.unit_cost), note: 'مرتجع مشتريات — فاتورة ' + pur.purchase_no + (reason ? ' — ' + reason : ''), created_at: new Date().toISOString() });
        localSave();
      }
    },

    async addExpense(row) {
      const d = this.data;
      const rec = { id: uid(), type: row.type || 'عام', note: row.note || '', amount: Number(row.amount) || 0, method: row.method || 'cash', spent_at: row.spent_at || localISO(), created_at: new Date().toISOString() };
      if (CLOUD) { await rest('/expenses', { method: 'POST', body: rec }); await pullAll(); }
      else { d.expenses = d.expenses || []; d.expenses.unshift(rec); localSave(); }
    },

    async deleteExpense(id) {
      if (CLOUD) { await rest('/expenses?id=eq.' + id, { method: 'DELETE' }); await pullAll(); }
      else { const d = localLoad(); d.expenses = (d.expenses || []).filter((e) => e.id !== id); localSave(); }
    },

    async addPurchaseDiscount(supplierId, supplierName, amount, reason) {
      const d = this.data;
      amount = Number(amount) || 0;
      if (amount <= 0) return;
      const row = { id: uid(), kind: 'purchase_discount', supplier_id: supplierId, supplier_name: supplierName || '', product_name: 'خصم مشتريات', qty: 0, unit_price: 0, amount, reason: reason || '', created_at: new Date().toISOString() };
      if (CLOUD) {
        await rest('/returns', { method: 'POST', body: row });
        await supTotals(supplierId, -amount, 0);
        await pullAll();
      } else {
        d.returns.unshift(row);
        const sup = (d.suppliers || []).find((x) => x.id === supplierId);
        if (sup) sup.total_purchases = Math.max(0, Number(sup.total_purchases) - amount);
        localSave();
      }
    },

    async addSalesReturn(orderId, itemId, qty, reason) {
      const d = this.data;
      const o = d.orders.find((x) => x.id === orderId);
      const it = d.order_items.find((x) => x.id === itemId);
      if (!o || !it) return;
      qty = Math.min(Number(qty) || 0, Number(it.qty));
      if (qty <= 0) return;
      const amount = qty * Number(it.unit_price);
      const row = { id: uid(), kind: 'sale', order_id: orderId, product_id: it.product_id, product_name: it.name, qty, unit_price: Number(it.unit_price), amount, reason: reason || '', created_at: new Date().toISOString() };
      const newTotal = Math.max(0, Number(o.total) - amount);
      const newPaid = Math.min(Number(o.paid || 0), newTotal);
      if (CLOUD) {
        await rest('/returns', { method: 'POST', body: row });
        await rest('/order_items?id=eq.' + it.id, { method: 'PATCH', body: { qty: Number(it.qty) - qty } });
        await rest('/orders?id=eq.' + orderId, { method: 'PATCH', body: { subtotal: Math.max(0, Number(o.subtotal) - amount), total: newTotal, paid: newPaid } });
        const p = d.products.find((x) => x.id === it.product_id);
        if (p) await rest('/products?id=eq.' + p.id, { method: 'PATCH', body: { stock_qty: Number(p.stock_qty) + qty } });
        await rest('/movements', { method: 'POST', body: { id: uid(), product_id: it.product_id, kind: 'in', qty, unit_cost: Number(it.cost_price), note: 'مرتجع مبيعات — طلب ' + o.order_no + (reason ? ' — ' + reason : ''), created_at: new Date().toISOString() } });
        await pullAll();
      } else {
        d.returns.unshift(row);
        it.qty = Number(it.qty) - qty;
        o.subtotal = Math.max(0, Number(o.subtotal) - amount);
        o.total = newTotal; o.paid = newPaid;
        const p = d.products.find((x) => x.id === it.product_id);
        if (p) p.stock_qty = Number(p.stock_qty) + qty;
        d.movements.unshift({ id: uid(), product_id: it.product_id, kind: 'in', qty, unit_cost: Number(it.cost_price), note: 'مرتجع مبيعات — طلب ' + o.order_no + (reason ? ' — ' + reason : ''), created_at: new Date().toISOString() });
        localSave();
      }
    },

    async addPurchaseReturn(supplierId, supplierName, productId, qty, reason) {
      const d = this.data;
      const p = d.products.find((x) => x.id === productId);
      if (!p) return;
      qty = Math.min(Number(qty) || 0, Number(p.stock_qty));
      if (qty <= 0) return;
      const amount = qty * Number(p.cost_price);
      const row = { id: uid(), kind: 'purchase', supplier_id: supplierId, supplier_name: supplierName || '', product_id: productId, product_name: p.name, qty, unit_price: Number(p.cost_price), amount, reason: reason || '', created_at: new Date().toISOString() };
      if (CLOUD) {
        await rest('/returns', { method: 'POST', body: row });
        await rest('/products?id=eq.' + p.id, { method: 'PATCH', body: { stock_qty: Number(p.stock_qty) - qty } });
        await supTotals(supplierId, -amount, 0);
        await rest('/movements', { method: 'POST', body: { id: uid(), product_id: p.id, kind: 'out', qty, unit_cost: Number(p.cost_price), note: 'مرتجع مشتريات — ' + (supplierName || '') + (reason ? ' — ' + reason : ''), created_at: new Date().toISOString() } });
        await pullAll();
      } else {
        d.returns.unshift(row);
        p.stock_qty = Number(p.stock_qty) - qty;
        const sup = (d.suppliers || []).find((x) => x.id === supplierId);
        if (sup) sup.total_purchases = Math.max(0, Number(sup.total_purchases) - amount);
        d.movements.unshift({ id: uid(), product_id: p.id, kind: 'out', qty, unit_cost: Number(p.cost_price), note: 'مرتجع مشتريات — ' + (supplierName || '') + (reason ? ' — ' + reason : ''), created_at: new Date().toISOString() });
        localSave();
      }
    },

    async addPayment(partyType, partyId, partyName, amount, note) {
      amount = Number(amount) || 0;
      if (!amount) return;
      const d = this.data;
      const row = { id: uid(), party_type: partyType, party_id: partyId, party_name: partyName || '', amount, method: 'cash', note: note || '', created_at: new Date().toISOString() };
      if (CLOUD) {
        await rest('/payments', { method: 'POST', body: row });
        if (partyType === 'customer') {
          let left = amount;
          const open = d.orders.filter((o) => o.customer_id === partyId && isSale(o) && Number(o.total) > Number(o.paid || 0))
            .sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
          for (const o of open) {
            if (left <= 0) break;
            const due = Number(o.total) - Number(o.paid || 0);
            const pay = Math.min(left, due);
            await rest('/orders?id=eq.' + o.id, { method: 'PATCH', body: { paid: Number(o.paid || 0) + pay } });
            left -= pay;
          }
        } else {
          await supTotals(partyId, 0, amount);
        }
        await pullAll();
      } else {
        d.payments = d.payments || [];
        d.payments.unshift(row);
        if (partyType === 'customer') {
          let left = amount;
          d.orders.filter((o) => o.customer_id === partyId && isSale(o) && Number(o.total) > Number(o.paid || 0))
            .sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''))
            .forEach((o) => {
              if (left <= 0) return;
              const due = Number(o.total) - Number(o.paid || 0);
              const pay = Math.min(left, due);
              o.paid = Number(o.paid || 0) + pay;
              left -= pay;
            });
        } else {
          const sup = (d.suppliers || []).find((x) => x.id === partyId);
          if (sup) sup.paid = Number(sup.paid || 0) + amount;
        }
        localSave();
      }
    },

    /* توزيع (أو رجوع) مبلغ دفعة على فواتير العميل: الموجب من الأقدم، السالب من الأحدث */
    async applyCustomerPaid(customerId, delta) {
      const d = this.data;
      const list = d.orders
        .filter((o) => o.customer_id === customerId && isSale(o))
        .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
      if (delta > 0) {
        let left = delta;
        for (const o of list) {
          if (left <= 0.004) break;
          const due = Number(o.total) - Number(o.paid || 0);
          if (due <= 0.004) continue;
          const pay = Math.min(left, due);
          if (CLOUD) await rest('/orders?id=eq.' + o.id, { method: 'PATCH', body: { paid: Number(o.paid || 0) + pay } });
          else o.paid = Number(o.paid || 0) + pay;
          left -= pay;
        }
      } else {
        let left = -delta;
        for (let i = list.length - 1; i >= 0 && left > 0.004; i--) {
          const o = list[i];
          const paid = Number(o.paid || 0);
          if (paid <= 0.004) continue;
          const back = Math.min(left, paid);
          if (CLOUD) await rest('/orders?id=eq.' + o.id, { method: 'PATCH', body: { paid: paid - back } });
          else o.paid = paid - back;
          left -= back;
        }
      }
    },

    async updatePayment(id, patch) {
      const d = this.data;
      const row = (d.payments || []).find((x) => x.id === id);
      if (!row) return;
      const oldAmount = Number(row.amount) || 0;
      const newAmount = patch.amount == null ? oldAmount : (Number(patch.amount) || 0);
      const delta = Math.round((newAmount - oldAmount) * 100) / 100;
      if (CLOUD) {
        if (delta) {
          if (row.party_type === 'customer') await this.applyCustomerPaid(row.party_id, delta);
          else await supTotals(row.party_id, 0, delta);
        }
        const body = { amount: newAmount };
        if (patch.method) body.method = patch.method;
        if (patch.note != null) body.note = patch.note;
        if (patch.date) body.created_at = new Date(patch.date + 'T12:00:00').toISOString();
        await rest('/payments?id=eq.' + id, { method: 'PATCH', body });
        await pullAll();
      } else {
        if (delta) {
          if (row.party_type === 'customer') await this.applyCustomerPaid(row.party_id, delta);
          else {
            const sup = (d.suppliers || []).find((x) => x.id === row.party_id);
            if (sup) sup.paid = Math.max(0, Number(sup.paid || 0) + delta);
          }
        }
        row.amount = newAmount;
        if (patch.method) row.method = patch.method;
        if (patch.note != null) row.note = patch.note;
        if (patch.date) row.created_at = patch.date + 'T12:00:00.000Z';
        localSave();
      }
      return row;
    },

    async deletePayment(id) {
      const d = this.data;
      const row = (d.payments || []).find((x) => x.id === id);
      if (!row) return;
      const amount = Number(row.amount) || 0;
      if (CLOUD) {
        if (row.party_type === 'customer') await this.applyCustomerPaid(row.party_id, -amount);
        else await supTotals(row.party_id, 0, -amount);
        await rest('/payments?id=eq.' + id, { method: 'DELETE' });
        await pullAll();
      } else {
        if (row.party_type === 'customer') await this.applyCustomerPaid(row.party_id, -amount);
        else {
          const sup = (d.suppliers || []).find((x) => x.id === row.party_id);
          if (sup) sup.paid = Math.max(0, Number(sup.paid || 0) - amount);
        }
        d.payments = d.payments.filter((x) => x.id !== id);
        localSave();
      }
    },

    async updateOrder(orderId, order, items) {
      const d = this.data;
      const old = d.orders.find((o) => o.id === orderId);
      if (!old) return;
      const oldItems = d.order_items.filter((i) => i.order_id === orderId);
      const active = old.status !== 'canceled' && old.status !== 'reserved';
      const stamp = new Date().toISOString();
      const rows = items.map((it) => Object.assign({ id: uid(), order_id: orderId }, it));

      if (CLOUD) {
        if (active) {
          for (const it of oldItems) {
            const p = d.products.find((x) => x.id === it.product_id);
            if (!p) continue;
            const back = Number(p.stock_qty) + Number(it.qty);
            await rest('/products?id=eq.' + p.id, { method: 'PATCH', body: { stock_qty: back } });
            p.stock_qty = back;
            await rest('/movements', { method: 'POST', body: { id: uid(), product_id: p.id, kind: 'in', qty: Number(it.qty), unit_cost: it.cost_price, note: 'تعديل طلب #' + old.order_no + ' — رجوع الكمية القديمة', created_at: stamp } });
          }
        }
        await rest('/order_items?order_id=eq.' + orderId, { method: 'DELETE' });
        await rest('/order_items', { method: 'POST', body: rows });
        if (active) {
          for (const it of items) {
            const p = d.products.find((x) => x.id === it.product_id);
            if (p) {
              const left = Math.max(0, Number(p.stock_qty) - Number(it.qty));
              await rest('/products?id=eq.' + p.id, { method: 'PATCH', body: { stock_qty: left } });
              p.stock_qty = left;
            }
            await rest('/movements', { method: 'POST', body: { id: uid(), product_id: it.product_id, kind: 'out', qty: Number(it.qty), unit_cost: it.cost_price, note: 'تعديل طلب #' + old.order_no, created_at: stamp } });
          }
        }
        await rest('/orders?id=eq.' + orderId, { method: 'PATCH', body: Object.assign({}, order, { updated_at: stamp }) });
        await pullAll();
      } else {
        if (active) oldItems.forEach((it) => { const p = d.products.find((x) => x.id === it.product_id); if (p) p.stock_qty = Number(p.stock_qty) + Number(it.qty); });
        d.order_items = d.order_items.filter((i) => i.order_id !== orderId).concat(rows);
        if (active) items.forEach((it) => { const p = d.products.find((x) => x.id === it.product_id); if (p) p.stock_qty = Math.max(0, Number(p.stock_qty) - Number(it.qty)); });
        Object.assign(old, order, { updated_at: stamp });
        localSave();
      }
      return old;
    },

    async convertReservation(orderId, paymentType) {
      const d = this.data;
      const o = d.orders.find((x) => x.id === orderId);
      if (!o || o.status !== 'reserved') return null;
      const items_ = d.order_items.filter((i) => i.order_id === orderId);
      const stamp = new Date().toISOString();
      const paid = paymentType === 'cash' ? Number(o.total) : 0;
      if (CLOUD) {
        for (const it of items_) {
          const p = d.products.find((x) => x.id === it.product_id);
          if (p) {
            const left = Math.max(0, Number(p.stock_qty) - Number(it.qty));
            await rest('/products?id=eq.' + p.id, { method: 'PATCH', body: { stock_qty: left } });
            p.stock_qty = left;
          }
          await rest('/movements', { method: 'POST', body: { id: uid(), product_id: it.product_id, kind: 'out', qty: Number(it.qty), unit_cost: it.cost_price, note: 'تحويل حجز #' + o.order_no + ' لمبيعات', created_at: stamp } });
        }
        await rest('/orders?id=eq.' + orderId, { method: 'PATCH', body: { status: 'new', payment_type: paymentType, paid, updated_at: stamp } });
        await pullAll();
      } else {
        items_.forEach((it) => { const p = d.products.find((x) => x.id === it.product_id); if (p) p.stock_qty = Math.max(0, Number(p.stock_qty) - Number(it.qty)); });
        Object.assign(o, { status: 'new', payment_type: paymentType, paid, updated_at: stamp });
        localSave();
      }
      return true;
    },

    async cancelReservation(orderId) {
      const d = this.data;
      const o = d.orders.find((x) => x.id === orderId);
      if (!o || o.status !== 'reserved') return null;
      const stamp = new Date().toISOString();
      if (CLOUD) {
        await rest('/orders?id=eq.' + orderId, { method: 'PATCH', body: { status: 'canceled', updated_at: stamp } });
        await pullAll();
      } else {
        Object.assign(o, { status: 'canceled', updated_at: stamp });
        localSave();
      }
      return true;
    },

    async updatePurchase(purchaseId, purchase, items) {
      const d = this.data;
      const old = (d.purchases || []).find((p) => p.id === purchaseId);
      if (!old) return;
      const oldItems = (d.purchase_items || []).filter((i) => i.purchase_id === purchaseId);
      const stamp = new Date().toISOString();
      const rows = items.map((it) => Object.assign({ id: uid(), purchase_id: purchaseId }, it));
      const sup = (d.suppliers || []).find((x) => x.id === old.supplier_id) || (d.suppliers || []).find((x) => x.name === purchase.supplier_name);

      if (CLOUD) {
        for (const it of oldItems) {
          const p = d.products.find((x) => x.id === it.product_id);
          if (!p) continue;
          const backQty = Math.max(0, Number(p.stock_qty) - Number(it.qty));
          await rest('/products?id=eq.' + p.id, { method: 'PATCH', body: { stock_qty: backQty } });
          p.stock_qty = backQty;
          await rest('/movements', { method: 'POST', body: { id: uid(), product_id: p.id, kind: 'out', qty: Number(it.qty), unit_cost: it.unit_cost, note: 'تعديل فاتورة مشتريات رقم ' + old.purchase_no + ' — رجوع الكمية القديمة', created_at: stamp } });
        }
        await rest('/purchase_items?purchase_id=eq.' + purchaseId, { method: 'DELETE' });
        await rest('/purchase_items', { method: 'POST', body: rows });
        for (const it of items) {
          const p = d.products.find((x) => x.id === it.product_id);
          if (!p) continue;
          const oldQty = Number(p.stock_qty), oldCost = Number(p.cost_price);
          const newQty = oldQty + Number(it.qty);
          const newCost = newQty > 0 ? ((oldQty * oldCost) + (Number(it.qty) * Number(it.unit_cost))) / newQty : Number(it.unit_cost);
          await rest('/products?id=eq.' + p.id, { method: 'PATCH', body: { stock_qty: newQty, cost_price: Math.round(newCost * 100) / 100 } });
          p.stock_qty = newQty;
          p.cost_price = Math.round(newCost * 100) / 100;
          await rest('/movements', { method: 'POST', body: { id: uid(), product_id: p.id, kind: 'in', qty: Number(it.qty), unit_cost: Number(it.unit_cost), note: 'تعديل فاتورة مشتريات رقم ' + old.purchase_no, created_at: stamp } });
        }
        if (sup) {
          const dTot = Number(purchase.total || 0) - Number(old.total || 0);
          const dPaid = (purchase.payment_type === 'cash' ? Number(purchase.total || 0) : 0)
                      - (old.payment_type === 'cash' ? Number(old.total || 0) : 0);
          await supTotals(sup.id, dTot, dPaid);
        }
        await rest('/purchases?id=eq.' + purchaseId, { method: 'PATCH', body: Object.assign({}, purchase, { updated_at: stamp }) });
        await pullAll();
      } else {
        oldItems.forEach((it) => { const p = d.products.find((x) => x.id === it.product_id); if (p) p.stock_qty = Math.max(0, Number(p.stock_qty) - Number(it.qty)); });
        d.purchase_items = d.purchase_items.filter((i) => i.purchase_id !== purchaseId).concat(rows);
        items.forEach((it) => {
          const p = d.products.find((x) => x.id === it.product_id);
          if (!p) return;
          const oldQty = Number(p.stock_qty), oldCost = Number(p.cost_price);
          const newQty = oldQty + Number(it.qty);
          p.cost_price = newQty > 0 ? Math.round((((oldQty * oldCost) + (Number(it.qty) * Number(it.unit_cost))) / newQty) * 100) / 100 : Number(it.unit_cost);
          p.stock_qty = newQty;
        });
        if (sup) {
          sup.total_purchases = Math.max(0, Number(sup.total_purchases || 0) - Number(old.total) + Number(purchase.total));
          if (old.payment_type === 'cash') sup.paid = Math.max(0, Number(sup.paid || 0) - Number(old.total));
          if (purchase.payment_type === 'cash') sup.paid = Number(sup.paid || 0) + Number(purchase.total);
        }
        Object.assign(old, purchase, { updated_at: stamp });
        localSave();
      }
      return old;
    },

    async listBackups() {
      if (!CLOUD) return [];
      return (await rest('/backups?select=id,created_at,kind,row_counts&order=created_at.desc&limit=12')) || [];
    },

    async getBackup(id) {
      if (!CLOUD) return null;
      const rows = await rest('/backups?id=eq.' + id + '&select=*');
      return (rows && rows[0]) || null;
    },

    async saveBackupToServer(payload) {
      if (!CLOUD) return null;
      const rows = await rest('/backups', { method: 'POST', body: { kind: 'manual', payload, row_counts: payload.counts } });
      return rows && rows[0];
    },

    async restoreAll(data) {
      const delOrder = ['order_items', 'returns', 'payments', 'purchase_items', 'purchases', 'orders', 'movements', 'expenses', 'products', 'customers', 'suppliers'];
      const insOrder = ['products', 'customers', 'suppliers', 'orders', 'order_items', 'purchases', 'purchase_items', 'payments', 'returns', 'expenses', 'movements'];
      if (!CLOUD) {
        const d = localLoad();
        insOrder.forEach((t) => { d[t] = clone(data[t] || []); });
        localSave();
        return true;
      }
      for (const t of delOrder) await rest('/' + t + '?id=not.is.null', { method: 'DELETE' });
      for (const t of insOrder) {
        const rows = data[t] || [];
        for (let i = 0; i < rows.length; i += 150) {
          const chunk = rows.slice(i, i + 150);
          if (chunk.length) await rest('/' + t, { method: 'POST', body: chunk });
        }
      }
      await pullAll();
      return true;
    },

    async deleteOrder(id) {
      const d = this.data;
      const o = d.orders.find((x) => x.id === id);
      if (CLOUD) {
        // عملية واحدة على السيرفر (خصم/إرجاع المخزون + مسح الحركات والبنود والطلب)
        await rest('/rpc/delete_order', { method: 'POST', body: { p_id: id } });
        await pullAll();
        return;
      }
      const dd = localLoad();
      const its = dd.order_items.filter((i) => i.order_id === id);
      if (o && o.status !== 'canceled' && o.status !== 'reserved') {
        its.forEach((it) => { const p = dd.products.find((x) => x.id === it.product_id); if (p) p.stock_qty = Number(p.stock_qty) + Number(it.qty); });
      }
      dd.orders = dd.orders.filter((x) => x.id !== id);
      dd.order_items = dd.order_items.filter((i) => i.order_id !== id);
      if (o) dd.movements = dd.movements.filter((m) => (m.note || '') !== ('طلب #' + o.order_no));
      localSave();
    }
  };

  window.DB = DB;
})();
