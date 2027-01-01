/* ===================================================================
   النسخ الاحتياطي: تنزيل نسخة (JSON/CSV)، استرجاع، ونسخ أسبوعية على السيرفر
   =================================================================== */
const BACKUP_TABLES = ['products', 'customers', 'suppliers', 'orders', 'order_items', 'purchases', 'purchase_items', 'payments', 'returns', 'expenses', 'movements'];
const BACKUP_LABELS = {
  products: 'أصناف', customers: 'عملاء', suppliers: 'موردين', orders: 'فواتير مبيعات',
  order_items: 'بنود المبيعات', purchases: 'فواتير مشتريات', purchase_items: 'بنود المشتريات',
  payments: 'دفعات', returns: 'مرتجعات', expenses: 'مصروفات', movements: 'حركات المخزون'
};

function backupPayload() {
  const d = DB.data;
  const data = {};
  BACKUP_TABLES.forEach((t) => { data[t] = (d[t] || []); });
  return {
    app: 'COCO CRUSH',
    format: 'coco-crush-backup',
    version: 1,
    generated_at: new Date().toISOString(),
    counts: Object.fromEntries(BACKUP_TABLES.map((t) => [t, (data[t] || []).length])),
    data
  };
}

function backupFileName(ext) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `coco-crush-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.${ext}`;
}

function saveTextFile(text, name, mime) {
  const blob = new Blob([text], { type: mime + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 2000);
  return name;
}

function csvCell(v) {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return '"' + s.replace(/"/g, '""') + '"';
}

function backupCsvText() {
  const p = backupPayload();
  const out = [];
  BACKUP_TABLES.forEach((t) => {
    const rows = p.data[t] || [];
    out.push('# ' + t + ' — ' + BACKUP_LABELS[t] + ' — ' + rows.length + ' صف');
    const cols = Array.from(rows.reduce((set, r) => { Object.keys(r).forEach((k) => set.add(k)); return set; }, new Set()));
    if (cols.length) {
      out.push(cols.join(','));
      rows.forEach((r) => out.push(cols.map((c) => csvCell(r[c])).join(',')));
    }
    out.push('');
  });
  return out.join('\n');
}

function downloadBackupJson() {
  const name = saveTextFile(JSON.stringify(backupPayload(), null, 1), backupFileName('json'), 'application/json');
  toast('النسخة اتنزلت: ' + name);
  return name;
}

function downloadBackupCsv() {
  const name = saveTextFile(backupCsvText(), backupFileName('csv'), 'text/csv');
  toast('ملف CSV اتنزل: ' + name);
  return name;
}

let PENDING_RESTORE = null;

function restoreFromObject(p, sourceLabel) {
  if (!p || p.format !== 'coco-crush-backup' || !p.data || !p.data.products) {
    toast('الملف مش نسخة احتياطية صحيحة');
    return false;
  }
  PENDING_RESTORE = { payload: p, source: sourceLabel || 'ملف' };
  const lines = BACKUP_TABLES.map((t) => `<div class="line"><span>${BACKUP_LABELS[t]}</span><b class="num">${(p.data[t] || []).length}</b></div>`).join('');
  const when = p.generated_at ? new Date(p.generated_at).toLocaleString('ar-EG') : 'غير معروف';
  openSheet('تأكيد الاسترجاع', `
    <div class="card" style="margin-bottom:12px">
      <p class="tiny muted">هيتم استبدال كل البيانات الحالية ببيانات النسخة دي. الخطوة دي مش بترجع بالزرار.</p>
      <div class="totals" style="margin-top:8px">${lines}</div>
      <p class="tiny muted" style="margin-top:8px">تاريخ النسخة: ${when}<br>المصدر: ${esc(PENDING_RESTORE.source)}</p>
    </div>
    <button class="btn btn-primary btn-block" data-act="backup-do-restore">استبدل البيانات بالنسخة</button>
  `);
  return true;
}

async function doRestore() {
  if (!PENDING_RESTORE) return toast('مفيش نسخة مختارة');
  const p = PENDING_RESTORE.payload;
  PENDING_RESTORE = null;
  closeSheet();
  toast('بيتم الاسترجاع…');
  try {
    await DB.restoreAll(p.data);
    route();
    toast('تم الاسترجاع ✓');
    return true;
  } catch (e) {
    console.error(e);
    toast('مشكلة في الاسترجاع: ' + (e.message || '').slice(0, 50));
    return false;
  }
}

async function restoreFromFile(file) {
  let text;
  try { text = await file.text(); } catch (e) { return toast('مش قادر يقرا الملف'); }
  let p;
  try { p = JSON.parse(text); } catch (e) { return toast('الملف مش JSON صالح'); }
  return restoreFromObject(p, file.name);
}

async function makeServerBackup() {
  try {
    const p = backupPayload();
    await DB.saveBackupToServer(p);
    toast('اتعملت نسخة على السيرفر ✓');
    await renderBackupList();
  } catch (e) {
    console.error(e);
    toast('مشكلة: ' + (e.message || '').slice(0, 50));
  }
}

async function renderBackupList() {
  const box = document.querySelector('#backup-list');
  if (!box) return;
  let rows = [];
  try { rows = await DB.listBackups(); } catch (e) { rows = []; }
  if (!rows || !rows.length) {
    box.innerHTML = `<div class="empty" style="padding:16px"><p>لسه مفيش نسخ على السيرفر.</p></div>`;
    return;
  }
  const last = rows[0];
  const lastLine = last ? (() => {
    const days = Math.floor((Date.now() - new Date(last.created_at).getTime()) / 86400000);
    const bad = days >= 2;
    return `<div class="card" style="margin-bottom:10px"><div class="tiny muted">آخر نسخة ناجحة</div>
      <div style="font-size:16px;font-weight:700;color:${bad ? 'var(--red)' : 'var(--green)'}">${fmtDate(String(last.created_at).slice(0, 10))}${bad ? ' — متأخرة، اتأكد من النسخ' : ' — تمام'}</div></div>`;
  })() : '';
  box.innerHTML = lastLine + rows.map((b) => {
    const c = b.row_counts || {};
    const total = Object.values(c).reduce((a, n) => a + Number(n || 0), 0);
    return `<div class="row">
      <div class="main">
        <div class="t">${b.kind === 'auto' ? 'نسخة يومية تلقائية' : 'نسخة يدوية'}</div>
        <div class="s">${fmtDate(String(b.created_at).slice(0, 10))} • ${total} صف</div>
      </div>
      <div class="end"><button class="btn btn-sm" data-act="backup-load" data-id="${b.id}">استرجاع</button></div>
    </div>`;
  }).join('');
}

async function restoreServerBackup(id) {
  try {
    const row = await DB.getBackup(id);
    if (!row || !row.payload) return toast('النسخة مش موجودة');
    return restoreFromObject(row.payload, 'نسخة السيرفر ' + String(row.created_at).slice(0, 10));
  } catch (e) {
    console.error(e);
    toast('مشكلة: ' + (e.message || '').slice(0, 50));
  }
}

function viewBackup() {
  const counts = BACKUP_TABLES.map((t) => [t, (DB.data[t] || []).length]);
  const total = counts.reduce((a, [, n]) => a + n, 0);
  const html = `
    <div class="card">
      <div class="tiny muted">إجمالي الصفوف</div>
      <h2 style="font-size:22px" class="num">${total}</h2>
      <div class="tiny muted" style="margin-top:6px">${counts.map(([t, n]) => `${BACKUP_LABELS[t]} ${n}`).join(' • ')}</div>
    </div>

    <div class="section-head"><h2>تنزيل نسخة</h2></div>
    <div class="card">
      <p class="tiny muted" style="margin-bottom:10px">ملف واحد فيه كل البيانات (أصناف، عملاء، موردين، فواتير مبيعات ومشتريات وبنودها، دفعات، مرتجعات، مصروفات، حركات المخزون) بتاريخ في اسم الملف.</p>
      <div style="display:flex;gap:8px">
        <button class="btn btn-primary" style="flex:1" data-act="backup-json">نزّل نسخة JSON</button>
        <button class="btn" data-act="backup-csv">CSV</button>
      </div>
    </div>

    <div class="section-head"><h2>استرجاع من ملف</h2></div>
    <div class="card">
      <p class="tiny muted" style="margin-bottom:10px">اختار ملف نسخة (.json) — هيظهرلك تحذير باللي هيتم استبداله قبل ما يتنفذ.</p>
      <input id="restore-file" type="file" accept=".json,application/json" style="display:none">
      <button class="btn btn-block" type="button" data-act="pick-backup-file">${ICON.plus} اختار ملف النسخة</button>
      <div id="restore-file-name" class="tiny muted" style="margin-top:8px;text-align:center">مفيش ملف مختار</div>
    </div>

    <div class="section-head"><h2>نسخ محفوظة على السيرفر</h2></div>
    <div class="card">
      <p class="tiny muted" style="margin-bottom:10px">نسخة تلقائية كل يوم الساعة 3 صباحاً في بَكِت خاص (مش عام)، وبنحتفظ بآخر 30 يوم. وتقدر تعمل نسخة يدوية دلوقتي.</p>
      <button class="btn btn-block" data-act="backup-server">اعمل نسخة على السيرفر دلوقتي</button>
    </div>
    <div class="list" id="backup-list"><div class="empty" style="padding:16px"><p>بيتم التحميل…</p></div></div>
  `;
  return {
    title: 'النسخ الاحتياطي', html, back: true,
    after() {
      const inp = document.querySelector('#restore-file');
      if (inp) inp.addEventListener('change', () => {
        const label = document.querySelector('#restore-file-name');
        if (inp.files && inp.files[0]) {
          if (label) label.textContent = 'الملف المختار: ' + inp.files[0].name;
          restoreFromFile(inp.files[0]);
        } else if (label) label.textContent = 'مفيش ملف مختار';
      });
      renderBackupList();
    }
  };
}
