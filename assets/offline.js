/* ===================================================================
   وضع عدم الاتصال: كاش التطبيق + طابور كتابة محلي + مزامنة + مؤشر
   =================================================================== */
(function () {
  const cfg = window.APP_CONFIG || {};
  const API = (cfg.supabaseUrl || '') + '/rest/v1';
  const QKEY = 'coco.queue.v1';
  const SNAP = 'coco.snapshot.v1';
  const realFetch = window.fetch.bind(window);
  let syncing = false;

  const readQ = () => { try { return JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch (e) { return []; } };
  const writeQ = (q) => { try { localStorage.setItem(QKEY, JSON.stringify(q)); } catch (e) {} };
  const readSnap = () => { try { return JSON.parse(localStorage.getItem(SNAP) || '{}'); } catch (e) { return {}; } };
  const writeSnap = (s) => { try { localStorage.setItem(SNAP, JSON.stringify(s)); } catch (e) {} };

  const tableOf = (url) => { const m = String(url).match(/\/rest\/v1\/([a-z_]+)/); return m ? m[1] : ''; };
  const LABELS = {
    orders: 'طلب', order_items: 'بند طلب', payments: 'دفعة', products: 'صنف', movements: 'حركة مخزون',
    purchases: 'فاتورة مشتريات', purchase_items: 'بند مشتريات', returns: 'مرتجع',
    expenses: 'مصروف', customers: 'عميل', suppliers: 'مورد'
  };
  const labelOf = (url, method) => {
    const t = tableOf(url);
    const verb = method === 'POST' ? 'إضافة' : method === 'PATCH' ? 'تعديل' : method === 'DELETE' ? 'حذف' : '';
    return verb + ' ' + (LABELS[t] || t);
  };

  const jsonResponse = (data, status) => new Response(JSON.stringify(data == null ? [] : data), {
    status: status || 200, headers: { 'Content-Type': 'application/json' }
  });

  function headers() {
    let token = cfg.supabaseAnonKey;
    try {
      const s = JSON.parse(localStorage.getItem('homeshop.session') || 'null');
      if (s && s.access_token) token = s.access_token;
    } catch (e) {}
    return {
      apikey: cfg.supabaseAnonKey,
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    };
  }

  /* ---------- اعتراض الشبكة ---------- */
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const opts = init || (typeof input === 'object' ? { method: input.method, headers: input.headers, body: input.body } : {});
    const method = String(opts.method || 'GET').toUpperCase();
    if (url.indexOf(API) !== 0) return realFetch(input, init);

    const isRead = method === 'GET' && url.indexOf('select=*') >= 0;

    if (method === 'GET') {
      if (!navigator.onLine && isRead) {
        const snap = readSnap();
        return Promise.resolve(jsonResponse(snap[tableOf(url)] || []));
      }
      return realFetch(input, init).then((res) => {
        if (isRead && res.ok) {
          const cp = res.clone();
          cp.json().then((rows) => {
            const s = readSnap();
            s[tableOf(url)] = rows;
            writeSnap(s);
          }).catch(() => {});
          return res;
        }
        if (isRead && !res.ok) {
          // مفيش نت أو الجلسة انتهت: نرجّع آخر نسخة محفوظة بدل ما نفضي الشاشة
          const snap = readSnap();
          const rows = snap[tableOf(url)];
          if (rows) return jsonResponse(rows);
        }
        return res;
      });
    }

    const enqueue = () => {
      const q = readQ();
      let body = opts.body || null;
      // أرقام الفواتير بتيجي من السيرفر وقت المزامنة، فمش بنحفظها في الطابور
      const tbl = tableOf(url);
      if (method === 'POST' && (tbl === 'orders' || tbl === 'purchases') && body) {
        try {
          const b = JSON.parse(body);
          delete b.order_no;
          delete b.purchase_no;
          body = JSON.stringify(b);
        } catch (e) {}
      }
      q.push({
        id: 'q-' + Date.now() + '-' + Math.random().toString(16).slice(2, 8),
        ts: new Date().toISOString(),
        url, method, body,
        label: labelOf(url, method)
      });
      writeQ(q);
      paint();
      return jsonResponse([]);
    };

    if (!navigator.onLine) return Promise.resolve(enqueue());
    return realFetch(input, init).catch(() => enqueue());
  };

  /* ---------- المزامنة ---------- */
  async function syncQueue() {
    if (syncing || !navigator.onLine) return;
    const q = readQ();
    if (!q.length) { paint(); return; }
    syncing = true; paint();
    let changed = false;
    for (let i = 0; i < q.length; i++) {
      const item = q[i];
      if (item.needsReview) break;
      try {
        const res = await realFetch(item.url, { method: item.method, headers: headers(), body: item.body || undefined });
        if (res.ok) { q.splice(i, 1); i--; changed = true; writeQ(q); continue; }
        const txt = await res.text();
        if (res.status === 409 || /duplicate key|already exists|23505/i.test(txt)) {
          item.needsReview = true;
          item.error = 'نفس السطر متسجل بالفعل (غالباً اتسجل من جهاز تاني)';
        } else if (res.status >= 400 && res.status < 500) {
          item.needsReview = true;
          item.error = (txt || ('HTTP ' + res.status)).slice(0, 140);
        }
        writeQ(q);
        break;
      } catch (e) {
        break;
      }
    }
    syncing = false;
    if (changed && window.DB && window.DB.refresh) {
      try { await window.DB.refresh(); } catch (e) {}
      try { if (typeof route === 'function') route(); } catch (e) {}
    }
    paint();
  }

  /* ---------- المؤشر ---------- */
  function sessionExpired() {
    try {
      if (window.__sessExpired) return true;
      if (window.DB && typeof window.DB.sessionState === 'function') return window.DB.sessionState() === 'expired';
    } catch (e) {}
    return false;
  }

  function paint() {
    const bar = document.getElementById('net-bar');
    if (!bar) return;
    const q = readQ();
    const pending = q.filter((x) => !x.needsReview).length;
    const review = q.filter((x) => x.needsReview).length;
    const expired = sessionExpired();
    let state = 'ok';
    if (expired) state = 'expired';
    else if (review) state = 'review';
    else if (!navigator.onLine) state = 'offline';
    else if (pending) state = 'pending';

    if (state === 'ok') {
      if (bar.dataset.state === 'ok' && !bar.dataset.flash) { bar.hidden = true; return; }
      bar.className = 'net-bar ok';
      bar.innerHTML = `<span class="dot"></span><span>متصل — كل حاجة متزامنة</span>`;
      bar.hidden = false;
      clearTimeout(bar._t);
      bar._t = setTimeout(() => { if (bar.dataset.state === 'ok') bar.hidden = true; }, 2200);
    } else if (state === 'offline') {
      bar.className = 'net-bar offline';
      bar.innerHTML = `<span class="dot"></span><span>أوفلاين — الشغل بيتسجل على الجهاز${pending ? ' (' + pending + ' مستنية المزامنة)' : ''}</span>`;
      bar.hidden = false;
    } else if (state === 'pending') {
      bar.className = 'net-bar pending';
      bar.innerHTML = `<span class="dot"></span><span>${pending} عملية مستنية المزامنة</span><button class="net-btn" data-net="sync">مزامنة الآن</button>`;
      bar.hidden = false;
    } else if (state === 'review') {
      bar.className = 'net-bar review';
      bar.innerHTML = `<span class="dot"></span><span>${review} سطر محتاج مراجعة — المزامنة متوقفة</span><button class="net-btn" data-net="review">شوف</button>`;
      bar.hidden = false;
    } else {
      const conn = navigator.onLine ? 'متصل' : 'غير متصل (أوفلاين)';
      bar.className = 'net-bar expired';
      bar.innerHTML = `<span class="dot"></span><span>انتهت الجلسة — سجّل دخول · ${conn}</span><button class="net-btn" data-net="login">تسجيل الدخول</button>`;
      bar.hidden = false;
    }
    bar.dataset.state = state;
  }

  function reviewSheet() {
    const q = readQ();
    if (!q.length) { try { toast('مفيش حاجة مستنية'); } catch (e) {} return; }
    const rows = q.map((x, i) => `
      <div class="row" style="display:block">
        <div class="main">
          <div class="t">${x.label}${x.needsReview ? ' <span class="pill danger" style="font-size:10px">محتاج مراجعة</span>' : ''}</div>
          <div class="s">${new Date(x.ts).toLocaleString('ar-EG')}${x.error ? ' • ' + x.error : ''}</div>
        </div>
        <div style="display:flex;gap:6px;margin-top:8px">
          ${x.needsReview ? `<button class="btn btn-sm" data-net="retry" data-id="${x.id}">حاول تاني</button>` : ''}
          <button class="btn btn-sm btn-danger" data-net="drop" data-id="${x.id}">امسح السطر</button>
        </div>
      </div>`).join('');
    openSheet('عمليات مستنية المزامنة', `
      <p class="tiny muted" style="margin-bottom:10px">السطور اللي عليها «محتاج مراجعة» المزامنة وقفت عندها عشان متتحسبش غلط. راجعها من الشاشة اللي فيها (طلبات/مشتريات/دفعات) وبعدين امسحها من هنا.</p>
      <div class="list">${rows}</div>
    `);
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-net]');
    if (!el) return;
    const act = el.dataset.net;
    if (act === 'sync') { syncQueue(); }
    if (act === 'login') { try { if (window.__showLogin) window.__showLogin(); else location.reload(); } catch (e) {} }
    if (act === 'review') { reviewSheet(); }
    if (act === 'drop') {
      const q = readQ().filter((x) => x.id !== el.dataset.id);
      writeQ(q); paint();
      try { closeSheet(); } catch (err) {}
      reviewSheet();
    }
    if (act === 'retry') {
      const q = readQ().map((x) => (x.id === el.dataset.id ? Object.assign({}, x, { needsReview: false, error: '' }) : x));
      writeQ(q); paint();
      try { closeSheet(); } catch (err) {}
      syncQueue();
    }
  });

  window.addEventListener('coco:signedin', () => { paint(); });
  window.addEventListener('online', () => { paint(); setTimeout(syncQueue, 800); });
  window.addEventListener('offline', () => paint());
  setInterval(() => { paint(); if (navigator.onLine && !sessionExpired()) syncQueue(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { paint(); if (navigator.onLine) syncQueue(); } });

  document.addEventListener('DOMContentLoaded', () => {
    paint();
    setTimeout(paint, 1200);
    setTimeout(paint, 4000);
    if (navigator.onLine) setTimeout(syncQueue, 1500);
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  window.COCO_OFFLINE = { syncQueue, pending: () => readQ(), paint };
})();
