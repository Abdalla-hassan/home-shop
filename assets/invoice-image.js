/* ===================================================================
   صورة الفاتورة (PNG) — مشاركة الفاتورة كصورة على واتساب وأي برنامج
   -------------------------------------------------------------------
   بترسم الفاتورة كاملة على Canvas (لوجو، بنود، إجمالي، QR) بدقة عالية
   وبعدين بتشارك الملف نفسه لو الجهاز بيدعم Web Share، وإلا بتنزّله.
   =================================================================== */

const INV_IMG = { logo: null, qr: null, ready: false, loading: null, scale: 2, width: 540 };
const STMT_IMG = { width: 540 };

/* مقاس الرسم حسب الجهاز: الموبايل 2× (أسرع بكتير وواضح جدًا)، والديسكتوب 3×.
   ولو الصورة طويلة أوي بنقلل أكتر عشان الآيفون ميفشلش يرسمها */
function invPickScale(w, h) {
  const mobile = Math.min(window.innerWidth || 400, window.innerHeight || 700) < 700;
  let sc = mobile ? 2 : 3;
  const maxPx = 11e6;
  while (sc > 1 && w * h * sc * sc > maxPx) sc -= 0.25;
  return Math.max(1, sc);
}

/* مؤشر تحميل عشان الشاشة متبانش واقفة */
function invCanShareFile(file) {
  try {
    return !!(navigator.canShare && navigator.canShare({ files: [file] }));
  } catch (e) { return false; }
}

function imgBusy(on) {
  let el = document.getElementById('img-busy');
  if (!on) { if (el) el.remove(); return; }
  if (el) return;
  el = document.createElement('div');
  el.id = 'img-busy';
  el.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(42,29,24,.42);color:#fff;font-weight:700;font-size:15px;text-align:center;padding:20px';
  el.innerHTML = '<div style="width:34px;height:34px;border-radius:50%;border:3px solid rgba(255,255,255,.35);border-top-color:#fff;animation:imgspin .8s linear infinite"></div><div>بنجهّز الصورة…</div>';
  document.body.appendChild(el);
}

function nextFrame() {
  return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 20)));
}

const INV_COLORS = {
  ink: '#2A1D18', ink2: '#7A675C', ink3: '#A2918A',
  line: '#EBDFD3', brand: '#8A4B2A', soft: '#FBF4EC', white: '#FFFFFF'
};

function invLoadImg(src) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
}

function warmInvoiceImages() {
  if (INV_IMG.ready) return Promise.resolve();
  if (INV_IMG.loading) return INV_IMG.loading;
  INV_IMG.loading = (async () => {
    try {
      await Promise.all([
        document.fonts.load('800 26px Cairo'),
        document.fonts.load('700 15px Cairo'),
        document.fonts.load('600 13px Cairo'),
        document.fonts.load('400 13px Cairo')
      ]);
      await document.fonts.ready;
    } catch (e) {}
    const pair = await Promise.all([invLoadImg('assets/logo.png'), invLoadImg('assets/whatsapp-qr.png')]);
    INV_IMG.logo = pair[0];
    INV_IMG.qr = pair[1];
    INV_IMG.ready = true;
  })();
  return INV_IMG.loading;
}

/* ---------- بيانات الفاتورة ---------- */
function invoiceImageData(kind, id) {
  if (kind === 'purchase') {
    const p = (DB.data.purchases || []).find((x) => x.id === id);
    if (!p) return null;
    const its = (DB.data.purchase_items || []).filter((i) => i.purchase_id === id);
    const rets = (DB.data.returns || []).filter((r) => r.purchase_id === id);
    const retTotal = rets.reduce((a, r) => a + Number(r.amount || 0), 0);
    return {
      kind: 'purchase',
      title: 'فاتورة مشتريات',
      no: p.purchase_no,
      date: fmtDate(p.purchase_date),
      partyLabel: 'المورد',
      partyName: p.supplier_name || 'مورد',
      partyPhone: '',
      payLabel: p.payment_type === 'credit' ? 'آجل — على حساب المورد' : 'كاش — مدفوعة',
      statusLabel: p.payment_type === 'credit' ? 'آجل' : 'كاش',
      items: its.map((i) => ({ name: i.name, qty: Number(i.qty), price: Number(i.unit_cost), total: Number(i.qty) * Number(i.unit_cost) })),
      priceLabel: 'سعر الشراء',
      subtotal: Number(p.subtotal || 0),
      discount: Number(p.discount || 0),
      delivery: 0,
      total: Number(p.total || 0),
      note: p.notes || (rets.length ? 'في مرتجعات على الفاتورة دي: ' + money(retTotal) : ''),
      fileNo: p.purchase_no
    };
  }
  const o = DB.data.orders.find((x) => x.id === id);
  if (!o) return null;
  const its = items(id);
  const cust = DB.data.customers.find((c) => c.id === o.customer_id);
  const st = STATUS[o.status] || STATUS.new;
  return {
    kind: 'sale',
    title: 'فاتورة',
    no: o.order_no,
    date: fmtDate(o.order_date),
    partyLabel: 'العميل',
    partyName: o.customer_name || 'عميل',
    partyPhone: (cust && cust.phone) || '',
    payLabel: o.payment_type === 'credit' ? 'آجل — على الحساب' : (o.payment_type === 'reserve' ? 'حجز — مش محسوب مبيعات' : 'كاش / مدفوع'),
    statusLabel: st.label,
    items: its.map((i) => ({ name: i.name, qty: Number(i.qty), price: Number(i.unit_price), total: Number(i.qty) * Number(i.unit_price) })),
    priceLabel: 'سعر',
    subtotal: Number(o.subtotal || 0),
    discount: Number(o.discount || 0),
    delivery: Number(o.delivery_fee || 0),
    total: Number(o.total || 0),
    note: o.notes || 'شكراً لطلبك',
    fileNo: o.order_no
  };
}

/* ---------- رسم الفاتورة ---------- */
function invFont(weight, size) { return weight + ' ' + size + 'px "Cairo", system-ui, sans-serif'; }

function invText(ctx, s, x, y, font, color, align) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'right';
  ctx.direction = 'rtl';
  ctx.fillText(String(s == null ? '' : s), x, y);
}

function invWrap(ctx, text, maxW, font) {
  ctx.font = font;
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let cur = '';
  words.forEach((w) => {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width <= maxW || !cur) cur = t;
    else { lines.push(cur); cur = w; }
  });
  if (cur) lines.push(cur);
  return lines;
}

function invRound(ctx, x, y, w, h, r) {
  const rr = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/* بيرسم الفاتورة على أي context ويرجّع الارتفاع النهائي
   تخطيط طولي بعمود واحد ضيق (مناسب للموبايل/واتساب) */
function invDraw(ctx, d, withImages) {
  const W = INV_IMG.width;
  const PAD = 26;
  const R = W - PAD;
  const L = PAD;
  const innerW = W - PAD * 2;
  const mid = W / 2;
  let y = PAD;

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INV_COLORS.white;
  ctx.fillRect(0, 0, W, 100000);

  /* ---- اللوجو والاسم فوق في النص ---- */
  const logoSize = 96;
  if (withImages && INV_IMG.logo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(mid, y + logoSize / 2, logoSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(INV_IMG.logo, mid - logoSize / 2, y, logoSize, logoSize);
    ctx.restore();
  }
  y += logoSize + 22;
  invText(ctx, BIZ.name, mid, y, invFont(800, 24), INV_COLORS.brand, 'center');
  y += 20;
  invText(ctx, BIZ.tagline || '', mid, y, invFont(400, 12.5), INV_COLORS.ink2, 'center');
  y += 16;
  if (BIZ.phone) { invText(ctx, BIZ.phone, mid, y, invFont(400, 12), INV_COLORS.ink2, 'center'); y += 16; }

  y += 6;
  ctx.fillStyle = INV_COLORS.brand;
  ctx.fillRect(L, y, innerW, 2);
  y += 26;

  /* ---- بيانات الفاتورة ---- */
  invText(ctx, d.title + ' رقم ' + d.no, mid, y, invFont(700, 18), INV_COLORS.ink, 'center');
  y += 22;
  invText(ctx, d.date, mid, y, invFont(400, 12.5), INV_COLORS.ink2, 'center');
  y += 16;
  ctx.font = invFont(700, 11.5);
  const badgeW = ctx.measureText(d.statusLabel).width + 24;
  invRound(ctx, mid - badgeW / 2, y, badgeW, 22, 11);
  ctx.fillStyle = INV_COLORS.soft;
  ctx.fill();
  invText(ctx, d.statusLabel, mid, y + 15, invFont(700, 11.5), INV_COLORS.brand, 'center');
  y += 36;

  /* ---- العميل وطريقة الدفع ---- */
  invRound(ctx, L, y, innerW, d.partyPhone ? 74 : 56, 10);
  ctx.fillStyle = '#FDFAF6';
  ctx.fill();
  let cy = y + 20;
  invText(ctx, d.partyLabel + ': ' + (d.partyName || ''), R - 12, cy, invFont(700, 13), INV_COLORS.ink);
  if (d.partyPhone) { cy += 19; invText(ctx, d.partyPhone, R - 12, cy, invFont(400, 12), INV_COLORS.ink2); }
  cy += 19;
  invText(ctx, 'طريقة الدفع: ' + d.payLabel, R - 12, cy, invFont(400, 12), INV_COLORS.ink2);
  y += (d.partyPhone ? 74 : 56) + 18;

  /* ---- جدول الأصناف ---- */
  const colQty = 58, colPrice = 78, colTotal = 88;
  const colName = innerW - colQty - colPrice - colTotal;
  const xName = R;
  const xQty = R - colName - colQty / 2;
  const xPrice = R - colName - colQty - colPrice;
  const xTotal = L;

  const headH = 32;
  ctx.fillStyle = INV_COLORS.soft;
  invRound(ctx, L, y, innerW, headH, 8);
  ctx.fill();
  const hy = y + headH / 2 + 4.5;
  invText(ctx, 'الصنف', R - 8, hy, invFont(700, 11), INV_COLORS.ink2);
  invText(ctx, 'كمية', xQty, hy, invFont(700, 11), INV_COLORS.ink2, 'center');
  invText(ctx, d.priceLabel, xPrice, hy, invFont(700, 11), INV_COLORS.ink2, 'left');
  invText(ctx, 'إجمالي', xTotal, hy, invFont(700, 11), INV_COLORS.ink2, 'left');
  y += headH;

  const nameMax = colName - 16;
  const lineH = 16;
  d.items.forEach((it, idx) => {
    const lines = invWrap(ctx, it.name, nameMax, invFont(600, 12.5));
    const rowH = Math.max(32, lines.length * lineH + 14);
    if (idx % 2 === 1) { ctx.fillStyle = '#FDFAF6'; ctx.fillRect(L, y, innerW, rowH); }
    let ty = y + 20;
    lines.forEach((ln) => { invText(ctx, ln, R - 8, ty, invFont(600, 12.5), INV_COLORS.ink); ty += lineH; });
    const midY = y + rowH / 2 + 4.5;
    invText(ctx, nfmt(it.qty), xQty, midY, invFont(400, 12), INV_COLORS.ink2, 'center');
    invText(ctx, nfmt(it.price), xPrice, midY, invFont(400, 12), INV_COLORS.ink2, 'left');
    invText(ctx, nfmt(it.total), xTotal, midY, invFont(700, 12), INV_COLORS.ink, 'left');
    ctx.fillStyle = '#F2EAE1';
    ctx.fillRect(L, y + rowH - 1, innerW, 1);
    y += rowH;
  });
  if (!d.items.length) {
    invText(ctx, 'مفيش أصناف', R - 8, y + 22, invFont(400, 12.5), INV_COLORS.ink2);
    y += 40;
  }
  y += 20;

  /* ---- الإجماليات ---- */
  const totals = [['المجموع', money(d.subtotal)]];
  if (d.discount) totals.push(['خصم', '− ' + money(d.discount)]);
  if (d.delivery) totals.push(['توصيل', money(d.delivery)]);
  totals.forEach(([k, v]) => {
    invText(ctx, k, R, y, invFont(400, 12.5), INV_COLORS.ink2);
    invText(ctx, v, L, y, invFont(600, 12.5), INV_COLORS.ink, 'left');
    y += 21;
  });
  y += 8;
  ctx.fillStyle = INV_COLORS.ink;
  ctx.fillRect(L, y - 12, innerW, 1);
  y += 8;
  invText(ctx, 'الإجمالي', R, y, invFont(800, 15), INV_COLORS.ink);
  invText(ctx, money(d.total), L, y, invFont(800, 20), INV_COLORS.brand, 'left');
  y += 26;

  /* ---- الملاحظة ---- */
  if (d.note) {
    const nl = invWrap(ctx, d.note, innerW, invFont(400, 11.5));
    nl.slice(0, 4).forEach((ln) => { invText(ctx, ln, R, y, invFont(400, 11.5), INV_COLORS.ink2); y += 15; });
    y += 6;
  }

  /* ---- شكراً + QR تحت ---- */
  y += 8;
  ctx.fillStyle = INV_COLORS.line;
  ctx.fillRect(L, y, innerW, 1);
  y += 22;
  invText(ctx, BIZ.name + ' — ' + (BIZ.tagline || ''), mid, y, invFont(600, 12), INV_COLORS.ink2, 'center');
  y += 22;
  const qr = 112;
  if (withImages && INV_IMG.qr) ctx.drawImage(INV_IMG.qr, mid - qr / 2, y, qr, qr);
  y += qr + 18;
  invText(ctx, 'انضم لجروب COCO CRUSH على واتساب', mid, y, invFont(700, 12), INV_COLORS.ink2, 'center');
  y += PAD;

  /* نحافظ على شكل طولي حتى لو الفاتورة قصيرة */
  const minH = W * 1.32;
  return Math.max(y, minH);
}

/* ---------- بناء الصورة ---------- */
function buildInvoiceCanvas(d) {
  const W = INV_IMG.width;
  const measure = document.createElement('canvas');
  measure.width = 10; measure.height = 10;
  const mctx = measure.getContext('2d');
  const h = invDraw(mctx, d, false);

  let sc = INV_IMG.scale;
  while (sc > 1 && W * h * sc * sc > 11e6) sc -= 0.25;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * sc);
  canvas.height = Math.round(h * sc);
  const ctx = canvas.getContext('2d');
  ctx.scale(sc, sc);
  invDraw(ctx, d, true);
  return canvas;
}

function canvasToBlob(canvas) {
  return new Promise((res) => {
    if (canvas.toBlob) canvas.toBlob((b) => res(b), 'image/png');
    else {
      const data = canvas.toDataURL('image/png');
      const bin = atob(data.split(',')[1]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      res(new Blob([arr], { type: 'image/png' }));
    }
  });
}

function invoiceImageName(d) {
  const t = d.kind === 'purchase' ? 'فاتورة-مشتريات' : 'فاتورة';
  return t + '-' + d.fileNo + '-' + new Date().toISOString().slice(0, 10) + '.png';
}

async function shareInvoiceImage(kind, id) {
  try {
    return await shareInvoiceImageNow(kind, id);
  } catch (e) {
    imgBusy(false);
    console.error(e);
    imgFailSheet('sale', id, e);
  }
}

function imgFailSheet(kind, id, e) {
  const msg = String((e && e.message) || e || '').slice(0, 80);
  const isStmt = kind === 'statement';
  const isPur = kind === 'purchase';
  const isRep = kind === 'report';
  const target = isPur ? '[data-print-doc]' : '.invoice-sheet';
  const label = isStmt ? 'كشف الحساب' : (isRep ? 'التقرير' : 'الفاتورة');
  const printAct = isStmt ? 'stmt-print' : (isRep ? 'report-print' : 'print');
  openSheet('مش قدر يجهّز الصورة', `
    <p class="tiny muted" style="margin-bottom:12px">حصلت مشكلة وأنا بجهّز صورة ${label}${msg ? ' (' + esc(msg) + ')' : ''}. جرّب الطباعة PDF${isStmt || isPur || isRep ? '' : ' أو مشاركة اللينك'}:</p>
    <button class="btn btn-primary btn-block" data-act="${printAct}"${(isStmt || isRep) ? '' : ' data-target="' + target + '"'} style="margin-bottom:8px">${ICON.print} طباعة / حفظ PDF</button>
    ${isStmt || isPur || isRep ? '' : `<button class="btn btn-block" data-act="invoice-share" data-id="${id}">مشاركة كلينك</button>`}
  `);
}

async function shareInvoiceImageNow(kind, id) {
  const d = invoiceImageData(kind, id);
  if (!d) { toast('الفاتورة مش موجودة'); return; }
  imgBusy(true);
  try { await warmInvoiceImages(); } catch (e) {}
  await nextFrame();
  let canvas, blob;
  try {
    canvas = buildInvoiceCanvas(d);
    blob = await canvasToBlob(canvas);
  } finally { imgBusy(false); }
  if (!blob) { toast('مش قدر يجهّز الصورة'); return; }
  const file = new File([blob], invoiceImageName(d), { type: 'image/png' });

  if (await invCanShareFile(file)) {
    try {
      await navigator.share({ files: [file], title: d.title + ' #' + d.no + ' — ' + BIZ.name });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  // مش مدعوم: ننزّل الصورة ونعرض معاينة
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = invoiceImageName(d);
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { try { URL.revokeObjectURL(url); a.remove(); } catch (e) {} }, 10000);
  openSheet('صورة الفاتورة', `
    <img src="${url}" alt="صورة الفاتورة" style="width:100%;border:1px solid var(--line);border-radius:12px;display:block">
    <p class="tiny muted" style="margin-top:10px">الصورة اتحفظت في تنزيلات الجهاز (${Math.round(blob.size / 1024)} ك.ب) — تقدر تبعتها على واتساب من معرض الصور.</p>
    <a class="btn btn-primary btn-block" style="margin-top:10px" href="${url}" download="${esc(invoiceImageName(d))}">حفظ الصورة تاني</a>
  `);
  toast('الصورة اتحفظت في جهازك ✓');
}

/* معاينة الصورة (للمراجعة) */
async function previewInvoiceImage(kind, id) {
  const d = invoiceImageData(kind, id);
  if (!d) return;
  imgBusy(true);
  try { await warmInvoiceImages(); } catch (e) {}
  await nextFrame();
  const canvas = buildInvoiceCanvas(d);
  const url = canvas.toDataURL('image/png');
  imgBusy(false);
  openSheet('معاينة صورة الفاتورة', `
    <img src="${url}" alt="صورة الفاتورة" style="width:100%;border:1px solid var(--line);border-radius:12px;display:block">
    <p class="tiny muted" style="margin-top:8px">${canvas.width} × ${canvas.height} بكسل</p>
    <button class="btn btn-primary btn-block" style="margin-top:8px" data-act="invoice-image" data-kind="${kind}" data-id="${id}">مشاركة / حفظ الصورة</button>
  `);
}

/* ===================================================================
   صورة كشف الحساب (عميل / مورد) — تفصيلي أو بالمجاميع
   =================================================================== */
function stmtImageData() {
  const d = S_STMT && S_STMT.last;
  if (!d || location.hash.indexOf('#/statement') !== 0) return null;
  return d;
}

function stmtDraw(ctx, d, withImages) {
  const W = STMT_IMG.width;
  const PAD = 26;
  const R = W - PAD;
  const L = PAD;
  const innerW = W - PAD * 2;
  const mid = W / 2;
  let y = PAD;
  const isC = d.isCustomer;
  const chargeLbl = isC ? 'عليه' : 'له';
  const payLbl = isC ? 'دفع' : 'دفعنا';
  const summary = d.mode === 'summary';

  ctx.fillStyle = INV_COLORS.white;
  ctx.fillRect(0, 0, W, 100000);
  ctx.textBaseline = 'alphabetic';

  /* ---- الهيدر ---- */
  const logoSize = 84;
  if (withImages && INV_IMG.logo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(mid, y + logoSize / 2, logoSize / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(INV_IMG.logo, mid - logoSize / 2, y, logoSize, logoSize);
    ctx.restore();
  }
  y += logoSize + 20;
  invText(ctx, BIZ.name, mid, y, invFont(800, 22), INV_COLORS.brand, 'center');
  y += 18;
  invText(ctx, BIZ.tagline || '', mid, y, invFont(400, 12), INV_COLORS.ink2, 'center');
  y += 18;
  ctx.fillStyle = INV_COLORS.brand;
  ctx.fillRect(L, y, innerW, 2);
  y += 26;

  invText(ctx, 'كشف حساب ' + (isC ? 'عميل' : 'مورد'), mid, y, invFont(400, 12), INV_COLORS.ink2, 'center');
  y += 22;
  invText(ctx, d.partyName, mid, y, invFont(800, 18), INV_COLORS.ink, 'center');
  y += 20;
  if (d.partyPhone) { invText(ctx, d.partyPhone, mid, y, invFont(400, 12), INV_COLORS.ink2, 'center'); y += 17; }
  invText(ctx, 'الفترة: ' + d.period, mid, y, invFont(400, 12), INV_COLORS.ink2, 'center');
  y += 17;
  invText(ctx, 'تاريخ الطباعة: ' + d.printedAt, mid, y, invFont(400, 11), INV_COLORS.ink3, 'center');
  y += 22;

  /* ---- ملخص الأرقام ---- */
  const rowsSum = [
    ['إجمالي ' + chargeLbl, money(d.sumCharge)],
    ['إجمالي ' + payLbl, money(d.sumPay)],
    [d.cur === 0 ? 'الرصيد المتبقي' : d.curLabel, money(Math.abs(d.cur))]
  ];
  const cardH = rowsSum.length * 24 + 20;
  invRound(ctx, L, y, innerW, cardH, 10);
  ctx.fillStyle = INV_COLORS.soft;
  ctx.fill();
  let sy = y + 22;
  rowsSum.forEach(([k, v], i) => {
    const last = i === rowsSum.length - 1;
    invText(ctx, k, R - 14, sy, invFont(last ? 700 : 400, 12.5), last ? INV_COLORS.ink : INV_COLORS.ink2);
    invText(ctx, v, L + 14, sy, invFont(last ? 800 : 600, last ? 14 : 12.5), last ? INV_COLORS.brand : INV_COLORS.ink, 'left');
    sy += 24;
  });
  y += cardH + 22;

  /* ---- عنوان القسم ---- */
  invText(ctx, summary ? 'المجاميع الشهرية' : 'الحركات', R, y, invFont(800, 13), INV_COLORS.ink);
  invText(ctx, nfmt(summary ? (d.months || []).length : (d.rows || []).length) + (summary ? ' شهر' : ' حركة'), L, y, invFont(400, 11.5), INV_COLORS.ink2, 'left');
  y += 14;

  const items = [];
  if (d.hasFrom) items.push({ head: true, date: d.fromLabel, label: 'رصيد افتتاحي', bal: money0(d.opening) });
  if (summary) {
    (d.months || []).forEach((m) => items.push({
      date: d.monthLabel(m.m), label: nfmt(m.n) + ' حركة', charge: m.charge ? money0(m.charge) : '', pay: m.pay ? money0(m.pay) : '', bal: money0(m.bal)
    }));
  } else {
    (d.rows || []).forEach((r) => {
      const key = String(r.date) + '|' + String(r.seq) + '|' + r.type;
      const open = !(S_STMT.collapsed || {})[key];
      items.push({
        date: fmtDate(r.date), label: (r.label || '') + (r.note ? ' — ' + r.note : ''),
        way: r.way || '', charge: r.charge ? money0(r.charge) : '', pay: r.pay ? money0(r.pay) : '',
        bal: money0(r.bal), items: (open && r.items && r.items.length) ? r.items : null
      });
    });
  }
  if (!items.length) items.push({ label: 'مفيش حركات في الفترة دي' });

  /* ---- بلوك لكل حركة ---- */
  items.forEach((r, idx) => {
    if (idx > 0) { ctx.fillStyle = '#F2EAE1'; ctx.fillRect(L, y, innerW, 1); }
    y += 14;
    // التاريخ يمين + الرصيد شمال
    invText(ctx, r.date || '', R, y, invFont(400, 11), INV_COLORS.ink3);
    if (r.bal) {
      invText(ctx, 'الرصيد', L + 52, y, invFont(400, 10.5), INV_COLORS.ink3, 'left');
      invText(ctx, r.bal, L, y, invFont(700, 12), INV_COLORS.ink, 'left');
    }
    y += 18;
    // البيان
    const lines = invWrap(ctx, r.label || '', innerW - 10, invFont(700, 12.5));
    lines.slice(0, 3).forEach((ln) => { invText(ctx, ln, R, y, invFont(700, 12.5), INV_COLORS.ink); y += 16; });
    // المبالغ
    const bits = [];
    if (r.charge) bits.push(chargeLbl + ' ' + r.charge);
    if (r.pay) bits.push(payLbl + ' ' + r.pay);
    if (r.way) bits.push(r.way);
    if (bits.length) {
      invText(ctx, bits.join('  •  '), R, y, invFont(400, 11.5), INV_COLORS.ink2);
      y += 17;
    }
    // البنود
    if (r.items) {
      y += 2;
      r.items.forEach((it) => {
        ctx.fillStyle = '#FDFAF6';
        ctx.fillRect(L, y - 11, innerW, 18);
        invText(ctx, '• ' + it.name, R - 8, y, invFont(400, 11), INV_COLORS.ink2);
        invText(ctx, nfmt(it.qty) + ' × ' + nfmt(it.price), mid - 10, y, invFont(400, 10), INV_COLORS.ink3, 'center');
        invText(ctx, nfmt(it.total), L + 8, y, invFont(600, 11), INV_COLORS.ink2, 'left');
        y += 18;
      });
      y += 2;
    }
    y += 4;
  });

  /* ---- الإجمالي ---- */
  y += 10;
  ctx.fillStyle = INV_COLORS.ink;
  ctx.fillRect(L, y, innerW, 1);
  y += 22;
  invText(ctx, 'الإجمالي', R, y, invFont(800, 13), INV_COLORS.ink);
  invText(ctx, nfmt((d.rows || []).length) + ' حركة', L, y, invFont(400, 11.5), INV_COLORS.ink2, 'left');
  y += 20;
  invText(ctx, chargeLbl + ' ' + money0(d.sumCharge) + '   •   ' + payLbl + ' ' + money0(d.sumPay), R, y, invFont(400, 11.5), INV_COLORS.ink2);
  y += 18;
  invText(ctx, 'الرصيد آخر الفترة', R, y, invFont(700, 12), INV_COLORS.ink);
  invText(ctx, money0(Math.abs(d.closing)) + ' ' + BIZ.currency, L, y, invFont(800, 15), INV_COLORS.brand, 'left');
  y += 26;

  /* ---- فوتر ---- */
  ctx.fillStyle = INV_COLORS.line;
  ctx.fillRect(L, y, innerW, 1);
  y += 20;
  invText(ctx, BIZ.name + ' — ' + d.printedAt, mid, y, invFont(400, 11), INV_COLORS.ink3, 'center');
  y += PAD;

  return Math.max(y, W * 1.32);
}

function buildStmtCanvas(d) {
  const W = STMT_IMG.width;
  const m = document.createElement('canvas');
  m.width = 10; m.height = 10;
  const h = stmtDraw(m.getContext('2d'), d, false);
  let sc = 2;
  while (sc > 1 && W * h * sc * sc > 11e6) sc -= 0.25;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * sc);
  canvas.height = Math.round(h * sc);
  const ctx = canvas.getContext('2d');
  ctx.scale(sc, sc);
  stmtDraw(ctx, d, true);
  return canvas;
}

async function shareStatementImage() {
  try {
    return await shareStatementImageNow();
  } catch (e) {
    imgBusy(false);
    console.error(e);
    imgFailSheet('statement', null, e);
  }
}

async function shareStatementImageNow() {
  const d = stmtImageData();
  if (!d) { toast('افتح كشف الحساب الأول'); return; }
  imgBusy(true);
  try { await warmInvoiceImages(); } catch (e) {}
  await nextFrame();
  let canvas, blob;
  try {
    canvas = buildStmtCanvas(d);
    blob = await canvasToBlob(canvas);
  } finally { imgBusy(false); }
  if (!blob) { toast('مش قدر يجهّز الصورة'); return; }
  const safe = String(d.partyName || 'كشف').replace(/[\\\/:*?"<>|]/g, ' ').trim().slice(0, 40);
  const name = 'كشف-حساب-' + safe + '-' + new Date().toISOString().slice(0, 10) + '.png';
  const file = new File([blob], name, { type: 'image/png' });

  if (await invCanShareFile(file)) {
    try {
      await navigator.share({ files: [file], title: 'كشف حساب ' + d.partyName + ' — ' + BIZ.name });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { try { URL.revokeObjectURL(url); a.remove(); } catch (e) {} }, 10000);
  openSheet('صورة كشف الحساب', `
    <img src="${url}" alt="كشف الحساب" style="width:100%;border:1px solid var(--line);border-radius:12px;display:block">
    <p class="tiny muted" style="margin-top:10px">الصورة اتحفظت في تنزيلات الجهاز (${Math.round(blob.size / 1024)} ك.ب) — تقدر تبعتها على واتساب من معرض الصور.</p>
    <a class="btn btn-primary btn-block" style="margin-top:10px" href="${url}" download="${esc(name)}">حفظ الصورة تاني</a>
  `);
  toast('الصورة اتحفظت في جهازك ✓');
}

/* ===================================================================
   صورة التقرير — نفس شكل الصورة الطولية (1080 عرض)
   =================================================================== */
const REP_IMG = { width: 540 };

function reportImageData() {
  if (location.hash.indexOf('#/reports') !== 0) return null;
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
  const byProd = {};
  live.forEach((o) => items(o.id).forEach((i) => {
    const k = i.product_id || i.name;
    byProd[k] = byProd[k] || { name: i.name, qty: 0, sales: 0 };
    byProd[k].qty += Number(i.qty);
    byProd[k].sales += Number(i.qty) * Number(i.unit_price);
  }));
  return {
    period: reportRangeLabel(),
    printedAt: new Date().toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }),
    sales: st.sales, count: st.count, itemsQty: st.items_count, cogs: st.cogs, profit: st.profit, expenses: st.expenses,
    purTotal, purCount: purs.length, gap: st.sales - purTotal,
    cashSales, cashCount: cashOrders.length, creditSales, creditCount: creditOrders.length,
    creditDue: creditOrders.reduce((a, o) => a + (Number(o.total) - Number(o.paid || 0)), 0),
    resCount: reserved.length, resTotal: reserved.reduce((a, o) => a + Number(o.total), 0),
    top: Object.values(byProd).sort((a, b) => b.sales - a.sales).slice(0, 5)
  };
}

function repDraw(ctx, d, withImages) {
  const W = REP_IMG.width;
  const PAD = 26;
  const R = W - PAD;
  const L = PAD;
  const innerW = W - PAD * 2;
  const mid = W / 2;
  let y = PAD;

  ctx.fillStyle = INV_COLORS.white;
  ctx.fillRect(0, 0, W, 100000);
  ctx.textBaseline = 'alphabetic';

  const logoSize = 84;
  if (withImages && INV_IMG.logo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(mid, y + logoSize / 2, logoSize / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(INV_IMG.logo, mid - logoSize / 2, y, logoSize, logoSize);
    ctx.restore();
  }
  y += logoSize + 20;
  invText(ctx, BIZ.name, mid, y, invFont(800, 22), INV_COLORS.brand, 'center');
  y += 18;
  invText(ctx, BIZ.tagline || '', mid, y, invFont(400, 12), INV_COLORS.ink2, 'center');
  y += 18;
  ctx.fillStyle = INV_COLORS.brand;
  ctx.fillRect(L, y, innerW, 2);
  y += 26;
  invText(ctx, 'تقرير المبيعات والمشتريات', mid, y, invFont(800, 17), INV_COLORS.ink, 'center');
  y += 22;
  invText(ctx, 'الفترة: ' + d.period, mid, y, invFont(400, 12), INV_COLORS.ink2, 'center');
  y += 17;
  invText(ctx, 'تاريخ التقرير: ' + d.printedAt, mid, y, invFont(400, 11), INV_COLORS.ink3, 'center');
  y += 24;

  /* الأرقام الأساسية */
  const rows = [
    ['إجمالي المبيعات', money(d.sales) + '  (' + nfmt(d.count) + ' فاتورة)'],
    ['إجمالي المشتريات', money(d.purTotal) + '  (' + nfmt(d.purCount) + ' فاتورة)'],
    ['صافي الفرق (مبيعات − مشتريات)', money(d.gap)],
    ['الربح التقديري', money(d.profit)],
    ['المصروفات', money(d.expenses)],
    ['عدد الفواتير', nfmt(d.count + d.purCount)]
  ];
  const cardH = rows.length * 26 + 20;
  invRound(ctx, L, y, innerW, cardH, 10);
  ctx.fillStyle = INV_COLORS.soft;
  ctx.fill();
  let sy = y + 24;
  rows.forEach(([k, v], i) => {
    const big = i === 0 || i === 2 || i === 3;
    invText(ctx, k, R - 14, sy, invFont(big ? 700 : 400, 12.5), big ? INV_COLORS.ink : INV_COLORS.ink2);
    invText(ctx, v, L + 14, sy, invFont(big ? 800 : 600, big ? 13.5 : 12.5), big ? INV_COLORS.ink : INV_COLORS.ink2, 'left');
    sy += 26;
  });
  y += cardH + 22;

  /* كاش / آجل */
  invText(ctx, 'كاش وآجل', R, y, invFont(800, 13), INV_COLORS.ink);
  y += 16;
  const cc = [
    ['مبيعات كاش', money(d.cashSales) + '  (' + nfmt(d.cashCount) + ')'],
    ['مبيعات آجل', money(d.creditSales) + '  (' + nfmt(d.creditCount) + ')'],
    ['مستحق على العملاء', money(d.creditDue)]
  ];
  cc.forEach(([k, v]) => {
    invText(ctx, k, R, y, invFont(400, 12), INV_COLORS.ink2);
    invText(ctx, v, L, y, invFont(600, 12), INV_COLORS.ink, 'left');
    y += 20;
  });
  y += 6;

  /* الحجوزات */
  invText(ctx, 'الحجوزات', R, y, invFont(800, 13), INV_COLORS.ink);
  y += 16;
  invText(ctx, nfmt(d.resCount) + ' حجز', R, y, invFont(400, 12), INV_COLORS.ink2);
  invText(ctx, money(d.resTotal), L, y, invFont(600, 12), INV_COLORS.ink, 'left');
  y += 20;
  invText(ctx, 'الحجوزات مش محسوبة في المبيعات', R, y, invFont(400, 10.5), INV_COLORS.ink3);
  y += 24;

  /* أعلى الأصناف */
  if (d.top.length) {
    invText(ctx, 'أعلى ٥ أصناف مبيعًا', R, y, invFont(800, 13), INV_COLORS.ink);
    y += 18;
    const maxS = d.top[0].sales || 1;
    d.top.forEach((p, i) => {
      invText(ctx, (i + 1) + '. ' + p.name, R, y, invFont(600, 12), INV_COLORS.ink);
      invText(ctx, money0(p.sales), L, y, invFont(700, 12), INV_COLORS.ink, 'left');
      y += 15;
      const bw = innerW - 10;
      ctx.fillStyle = '#F1E7DB';
      invRound(ctx, L + 5, y, bw, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = INV_COLORS.brand;
      invRound(ctx, L + 5, y, Math.max(6, bw * (p.sales / maxS)), 5, 2.5);
      ctx.fill();
      y += 16;
    });
    y += 8;
  }

  ctx.fillStyle = INV_COLORS.line;
  ctx.fillRect(L, y, innerW, 1);
  y += 20;
  invText(ctx, BIZ.name + ' — ' + d.printedAt, mid, y, invFont(400, 11), INV_COLORS.ink3, 'center');
  y += PAD;
  return Math.max(y, W * 1.32);
}

function buildReportCanvas(d) {
  const W = REP_IMG.width;
  const m = document.createElement('canvas');
  m.width = 10; m.height = 10;
  const h = repDraw(m.getContext('2d'), d, false);
  let sc = 2;
  while (sc > 1 && W * h * sc * sc > 11e6) sc -= 0.25;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * sc);
  canvas.height = Math.round(h * sc);
  const ctx = canvas.getContext('2d');
  ctx.scale(sc, sc);
  repDraw(ctx, d, true);
  return canvas;
}

async function shareReportImage() {
  try {
    const d = reportImageData();
    if (!d) { toast('افتح شاشة التقارير الأول'); return; }
    imgBusy(true);
    try { await warmInvoiceImages(); } catch (e) {}
    await nextFrame();
    let canvas, blob;
    try {
      canvas = buildReportCanvas(d);
      blob = await canvasToBlob(canvas);
    } finally { imgBusy(false); }
    if (!blob) { toast('مش قدر يجهّز الصورة'); return; }
    const name = 'تقرير-' + new Date().toISOString().slice(0, 10) + '.png';
    const file = new File([blob], name, { type: 'image/png' });
    if (invCanShareFile(file)) {
      try { await navigator.share({ files: [file], title: 'تقرير ' + d.period + ' — ' + BIZ.name }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { try { URL.revokeObjectURL(url); a.remove(); } catch (e) {} }, 10000);
    openSheet('صورة التقرير', `
      <img src="${url}" alt="التقرير" style="width:100%;border:1px solid var(--line);border-radius:12px;display:block">
      <p class="tiny muted" style="margin-top:10px">الصورة اتحفظت في تنزيلات الجهاز (${Math.round(blob.size / 1024)} ك.ب).</p>
      <a class="btn btn-primary btn-block" style="margin-top:10px" href="${url}" download="${esc(name)}">حفظ الصورة تاني</a>
    `);
    toast('الصورة اتحفظت في جهازك ✓');
  } catch (e) {
    imgBusy(false);
    console.error(e);
    imgFailSheet('report', null, e);
  }
}
