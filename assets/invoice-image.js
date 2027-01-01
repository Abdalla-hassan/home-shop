/* ===================================================================
   صورة الفاتورة (PNG) — مشاركة الفاتورة كصورة على واتساب وأي برنامج
   -------------------------------------------------------------------
   بترسم الفاتورة كاملة على Canvas (لوجو، بنود، إجمالي، QR) بدقة عالية
   وبعدين بتشارك الملف نفسه لو الجهاز بيدعم Web Share، وإلا بتنزّله.
   =================================================================== */

const INV_IMG = { logo: null, qr: null, ready: false, loading: null, scale: 3, width: 820 };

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

/* بيرسم الفاتورة على أي context ويرجّع الارتفاع النهائي */
function invDraw(ctx, d, withImages) {
  const W = INV_IMG.width;
  const PAD = 44;
  const R = W - PAD;          // الحد الأيمن (البداية في RTL)
  const L = PAD;              // الحد الأيسر
  const innerW = W - PAD * 2;
  let y = PAD;

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INV_COLORS.white;
  ctx.fillRect(0, 0, W, 100000);

  /* ---- الهيدر: اللوجو يمين + بيانات الفاتورة شمال ---- */
  const logoSize = 92;
  const logoX = R - logoSize;
  if (withImages && INV_IMG.logo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(logoX + logoSize / 2, y + logoSize / 2, logoSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(INV_IMG.logo, logoX, y, logoSize, logoSize);
    ctx.restore();
  }
  const textRight = R - logoSize - 16;
  invText(ctx, BIZ.name, textRight, y + 30, invFont(800, 27), INV_COLORS.brand);
  invText(ctx, BIZ.tagline || '', textRight, y + 56, invFont(400, 13), INV_COLORS.ink2);
  if (BIZ.phone) invText(ctx, BIZ.phone, textRight, y + 78, invFont(400, 13), INV_COLORS.ink2);

  invText(ctx, d.title + ' رقم ' + d.no, L, y + 24, invFont(700, 17), INV_COLORS.ink, 'left');
  invText(ctx, d.date, L, y + 48, invFont(400, 13), INV_COLORS.ink2, 'left');
  // بادج الحالة
  ctx.font = invFont(700, 11.5);
  const badgeW = ctx.measureText(d.statusLabel).width + 20;
  invRound(ctx, L, y + 58, badgeW, 22, 11);
  ctx.fillStyle = INV_COLORS.soft;
  ctx.fill();
  invText(ctx, d.statusLabel, L + badgeW / 2, y + 73, invFont(700, 11.5), INV_COLORS.brand, 'center');

  y += logoSize + 18;
  ctx.fillStyle = INV_COLORS.brand;
  ctx.fillRect(L, y, innerW, 2);
  y += 24;

  /* ---- العميل / طريقة الدفع ---- */
  invText(ctx, d.partyLabel, R, y, invFont(400, 11.5), INV_COLORS.ink3);
  invText(ctx, d.partyName, R, y + 22, invFont(700, 15), INV_COLORS.ink);
  if (d.partyPhone) invText(ctx, d.partyPhone, R, y + 42, invFont(400, 12.5), INV_COLORS.ink2);
  invText(ctx, 'طريقة الدفع', L, y, invFont(400, 11.5), INV_COLORS.ink3, 'left');
  invText(ctx, d.payLabel, L, y + 22, invFont(600, 13.5), INV_COLORS.ink, 'left');
  y += (d.partyPhone ? 58 : 40) + 10;

  /* ---- جدول الأصناف ---- */
  const colQty = 90, colPrice = 118, colTotal = 128;
  const colName = innerW - colQty - colPrice - colTotal;
  const xName = R;                 // بداية عمود الصنف (يمين)
  const xQty = R - colName - colQty / 2;
  const xPrice = R - colName - colQty - colPrice;   // نهاية عمود السعر
  const xTotal = L;                                  // نهاية عمود الإجمالي

  const headH = 34;
  ctx.fillStyle = INV_COLORS.soft;
  invRound(ctx, L, y, innerW, headH, 8);
  ctx.fill();
  const hy = y + headH / 2 + 4.5;
  invText(ctx, 'الصنف', R - 10, hy, invFont(700, 11.5), INV_COLORS.ink2);
  invText(ctx, 'كمية', xQty, hy, invFont(700, 11.5), INV_COLORS.ink2, 'center');
  invText(ctx, d.priceLabel, xPrice, hy, invFont(700, 11.5), INV_COLORS.ink2, 'left');
  invText(ctx, 'إجمالي', xTotal, hy, invFont(700, 11.5), INV_COLORS.ink2, 'left');
  y += headH;

  const nameMax = colName - 20;
  const lineH = 17;
  d.items.forEach((it, idx) => {
    const lines = invWrap(ctx, it.name, nameMax, invFont(600, 13));
    const rowH = Math.max(34, lines.length * lineH + 16);
    if (idx % 2 === 1) { ctx.fillStyle = '#FDFAF6'; ctx.fillRect(L, y, innerW, rowH); }
    let ty = y + 22;
    lines.forEach((ln) => { invText(ctx, ln, R - 10, ty, invFont(600, 13), INV_COLORS.ink); ty += lineH; });
    const midY = y + rowH / 2 + 4.5;
    invText(ctx, nfmt(it.qty), xQty, midY, invFont(400, 12.5), INV_COLORS.ink2, 'center');
    invText(ctx, nfmt(it.price), xPrice, midY, invFont(400, 12.5), INV_COLORS.ink2, 'left');
    invText(ctx, nfmt(it.total), xTotal, midY, invFont(700, 12.5), INV_COLORS.ink, 'left');
    ctx.fillStyle = '#F2EAE1';
    ctx.fillRect(L, y + rowH - 1, innerW, 1);
    y += rowH;
  });
  if (!d.items.length) {
    invText(ctx, 'مفيش أصناف', R - 10, y + 24, invFont(400, 13), INV_COLORS.ink2);
    y += 44;
  }
  y += 22;

  /* ---- الملاحظة + الإجماليات ---- */
  const totW = Math.max(300, innerW * 0.44);
  const totL = L;
  const totR = L + totW;
  const noteR = R;
  const noteL = totR + 24;
  const noteW = noteR - noteL;

  let ty2 = y + 16;
  const totals = [['المجموع', money(d.subtotal)]];
  if (d.discount) totals.push(['خصم', '− ' + money(d.discount)]);
  if (d.delivery) totals.push(['توصيل', money(d.delivery)]);
  totals.forEach(([k, v]) => {
    invText(ctx, k, totR, ty2, invFont(400, 12.5), INV_COLORS.ink2);
    invText(ctx, v, totL, ty2, invFont(600, 12.5), INV_COLORS.ink, 'left');
    ty2 += 21;
  });
  ty2 += 6;
  ctx.fillStyle = INV_COLORS.ink;
  ctx.fillRect(totL, ty2 - 14, totW, 1);
  ty2 += 10;
  invText(ctx, 'الإجمالي', totR, ty2, invFont(800, 15), INV_COLORS.ink);
  invText(ctx, money(d.total), totL, ty2, invFont(800, 19), INV_COLORS.brand, 'left');

  if (d.note && noteW > 80) {
    const nl = invWrap(ctx, d.note, noteW, invFont(400, 11.5));
    let ny = y + 16;
    nl.slice(0, 6).forEach((ln) => { invText(ctx, ln, noteR, ny, invFont(400, 11.5), INV_COLORS.ink2); ny += 16; });
  }

  y = Math.max(ty2 + 18, y + 30);

  /* ---- شكراً + QR ---- */
  ctx.fillStyle = INV_COLORS.line;
  ctx.fillRect(L, y, innerW, 1);
  y += 22;
  invText(ctx, (BIZ.name + ' — ' + (BIZ.tagline || '')).replace(/ — $/, ''), W / 2, y, invFont(600, 12.5), INV_COLORS.ink2, 'center');
  y += 24;
  const qr = 104;
  if (withImages && INV_IMG.qr) {
    ctx.drawImage(INV_IMG.qr, W / 2 - qr / 2, y, qr, qr);
  }
  y += qr + 18;
  invText(ctx, 'انضم لجروب COCO CRUSH على واتساب', W / 2, y, invFont(700, 12), INV_COLORS.ink2, 'center');
  y += PAD;

  return y;
}

/* ---------- بناء الصورة ---------- */
function buildInvoiceCanvas(d) {
  const W = INV_IMG.width;
  const measure = document.createElement('canvas');
  measure.width = 10; measure.height = 10;
  const mctx = measure.getContext('2d');
  const h = invDraw(mctx, d, false);

  const sc = invPickScale(W, h);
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
  const target = isPur ? '[data-print-doc]' : '.invoice-sheet';
  openSheet('مش قدر يجهّز الصورة', `
    <p class="tiny muted" style="margin-bottom:12px">حصلت مشكلة وأنا بجهّز صورة ${isStmt ? 'كشف الحساب' : 'الفاتورة'}${msg ? ' (' + esc(msg) + ')' : ''}. جرّب الطباعة PDF أو مشاركة اللينك:</p>
    <button class="btn btn-primary btn-block" data-act="${isStmt ? 'stmt-print' : 'print'}"${isStmt ? '' : ' data-target="' + target + '"'} style="margin-bottom:8px">${ICON.print} طباعة / حفظ PDF</button>
    ${isStmt || isPur ? '' : `<button class="btn btn-block" data-act="invoice-share" data-id="${id}">مشاركة كلينك</button>`}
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
  const W = INV_IMG.width;
  const PAD = 44;
  const R = W - PAD;
  const L = PAD;
  const innerW = W - PAD * 2;
  let y = PAD;
  const isC = d.isCustomer;
  const chargeLbl = isC ? 'عليه' : 'له';
  const payLbl = isC ? 'دفع' : 'دفعنا';

  ctx.fillStyle = INV_COLORS.white;
  ctx.fillRect(0, 0, W, 100000);
  ctx.textBaseline = 'alphabetic';

  /* هيدر */
  const logoSize = 76;
  if (withImages && INV_IMG.logo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(R - logoSize / 2, y + logoSize / 2, logoSize / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(INV_IMG.logo, R - logoSize, y, logoSize, logoSize);
    ctx.restore();
  }
  invText(ctx, BIZ.name, R - logoSize - 16, y + 26, invFont(800, 24), INV_COLORS.brand);
  invText(ctx, BIZ.tagline || '', R - logoSize - 16, y + 50, invFont(400, 12.5), INV_COLORS.ink2);

  invText(ctx, 'كشف حساب ' + (isC ? 'عميل' : 'مورد'), L, y + 16, invFont(400, 12), INV_COLORS.ink2, 'left');
  invText(ctx, d.partyName, L, y + 40, invFont(800, 18), INV_COLORS.ink, 'left');
  if (d.partyPhone) invText(ctx, d.partyPhone, L, y + 60, invFont(400, 12), INV_COLORS.ink2, 'left');
  invText(ctx, 'الفترة: ' + d.period, L, y + (d.partyPhone ? 78 : 60), invFont(400, 12), INV_COLORS.ink2, 'left');
  y += Math.max(logoSize, d.partyPhone ? 78 : 60) + 14;
  ctx.fillStyle = INV_COLORS.brand;
  ctx.fillRect(L, y, innerW, 2);
  y += 20;

  /* صناديق المجاميع */
  const boxes = [
    ['إجمالي ' + chargeLbl, money(d.sumCharge)],
    ['إجمالي ' + payLbl, money(d.sumPay)],
    [d.cur === 0 ? 'الرصيد المتبقي' : d.curLabel, money(Math.abs(d.cur))]
  ];
  const gap = 12;
  const bw = (innerW - gap * 2) / 3;
  const bh = 62;
  boxes.forEach((b, i) => {
    const bx = R - bw - i * (bw + gap);
    invRound(ctx, bx, y, bw, bh, 10);
    ctx.fillStyle = INV_COLORS.soft;
    ctx.fill();
    invText(ctx, b[0], bx + bw - 12, y + 22, invFont(600, 11.5), INV_COLORS.ink2);
    invText(ctx, b[1], bx + bw - 12, y + 46, invFont(800, 16), INV_COLORS.ink);
  });
  y += bh + 18;

  /* الجدول */
  const colDate = 104, colCharge = 106, colPay = 106, colBal = 122;
  const colLabel = innerW - colDate - colCharge - colPay - colBal;
  const xDate = R;
  const xLabel = R - colDate;
  const xCharge = R - colDate - colLabel;
  const xPay = xCharge - colCharge;
  const xBal = xPay - colPay;

  const headH = 32;
  ctx.fillStyle = INV_COLORS.soft;
  invRound(ctx, L, y, innerW, headH, 8);
  ctx.fill();
  const hy = y + headH / 2 + 4.5;
  const summary = d.mode === 'summary';
  invText(ctx, summary ? 'الشهر' : 'التاريخ', R - 10, hy, invFont(700, 11.5), INV_COLORS.ink2);
  invText(ctx, summary ? 'حركات' : 'البيان', xLabel - 10, hy, invFont(700, 11.5), INV_COLORS.ink2);
  invText(ctx, chargeLbl, xCharge - 10, hy, invFont(700, 11.5), INV_COLORS.ink2);
  invText(ctx, payLbl, xPay - 10, hy, invFont(700, 11.5), INV_COLORS.ink2);
  invText(ctx, 'الرصيد', xBal - 10, hy, invFont(700, 11.5), INV_COLORS.ink2);
  y += headH;

  const lineH = 16;
  const rows = [];
  if (d.hasFrom) rows.push({ date: d.fromLabel, label: 'رصيد افتتاحي', charge: '', pay: '', bal: money0(d.opening), head: true });
  if (summary) {
    (d.months || []).forEach((m) => rows.push({ date: d.monthLabel(m.m), label: nfmt(m.n) + ' حركة', charge: m.charge ? money0(m.charge) : '', pay: m.pay ? money0(m.pay) : '', bal: money0(m.bal) }));
  } else {
    (d.rows || []).forEach((r) => {
      const key = String(r.date) + '|' + String(r.seq) + '|' + r.type;
      const open = !(S_STMT.collapsed || {})[key];
      rows.push({
        date: fmtDate(r.date),
        label: (r.label || '') + (r.note ? ' — ' + r.note : ''),
        charge: r.charge ? money0(r.charge) : '',
        pay: r.pay ? money0(r.pay) : '',
        bal: money0(r.bal),
        items: (open && r.items && r.items.length) ? r.items : null
      });
    });
  }
  if (!rows.length) rows.push({ date: '', label: 'مفيش حركات في الفترة دي', charge: '', pay: '', bal: '' });

  rows.forEach((r, idx) => {
    const lines = invWrap(ctx, r.label, colLabel - 20, invFont(400, 12));
    const shown = lines.slice(0, 2);
    const rowH = Math.max(28, shown.length * lineH + 14);
    if (idx % 2 === 1) { ctx.fillStyle = '#FDFAF6'; ctx.fillRect(L, y, innerW, rowH); }
    let ty = y + 18;
    shown.forEach((ln) => { invText(ctx, ln, xLabel - 10, ty, invFont(400, 12), r.head ? INV_COLORS.ink : INV_COLORS.ink); ty += lineH; });
    const mid = y + rowH / 2 + 4;
    invText(ctx, r.date, R - 10, mid, invFont(400, 11.5), INV_COLORS.ink2);
    invText(ctx, r.charge, xCharge - 10, mid, invFont(400, 12), INV_COLORS.ink);
    invText(ctx, r.pay, xPay - 10, mid, invFont(400, 12), '#1F6A4A');
    invText(ctx, r.bal, xBal - 10, mid, invFont(700, 12), INV_COLORS.ink);
    ctx.fillStyle = '#F2EAE1';
    ctx.fillRect(L, y + rowH - 1, innerW, 1);
    y += rowH;
    if (r.items) {
      r.items.forEach((it) => {
        ctx.fillStyle = '#FDFAF6';
        ctx.fillRect(L, y, innerW, 19);
        invText(ctx, '• ' + it.name, xLabel - 18, y + 13, invFont(400, 10.5), INV_COLORS.ink2);
        invText(ctx, nfmt(it.qty) + ' × ' + nfmt(it.price), xCharge - 14, y + 13, invFont(400, 10.5), INV_COLORS.ink3);
        invText(ctx, nfmt(it.total), xBal - 14, y + 13, invFont(600, 10.5), INV_COLORS.ink2);
        y += 19;
      });
      y += 3;
    }
  });

  /* الإجمالي */
  y += 6;
  ctx.fillStyle = INV_COLORS.ink;
  ctx.fillRect(L, y - 4, innerW, 1);
  const ty2 = y + 18;
  invText(ctx, 'الإجمالي', R - 10, ty2, invFont(800, 12.5), INV_COLORS.ink);
  invText(ctx, nfmt((d.rows || []).length) + ' حركة', xLabel - 10, ty2, invFont(400, 11.5), INV_COLORS.ink2);
  invText(ctx, money0(d.sumCharge), xCharge - 10, ty2, invFont(800, 12.5), INV_COLORS.ink);
  invText(ctx, money0(d.sumPay), xPay - 10, ty2, invFont(800, 12.5), INV_COLORS.ink);
  invText(ctx, money0(d.closing), xBal - 10, ty2, invFont(800, 12.5), INV_COLORS.brand);
  y = ty2 + 22;

  /* فوتر */
  ctx.fillStyle = INV_COLORS.line;
  ctx.fillRect(L, y, innerW, 1);
  y += 20;
  const closingTail = d.closing > 0 ? (isC ? ' — عليه' : ' — له') : (d.closing < 0 ? (isC ? ' — له' : ' — له عندنا') : '');
  invText(ctx, 'الرصيد آخر الفترة: ' + money0(Math.abs(d.closing)) + ' ' + BIZ.currency + closingTail, W / 2, y, invFont(700, 12.5), INV_COLORS.ink, 'center');
  y += 20;
  invText(ctx, BIZ.name + ' — ' + d.printedAt, W / 2, y, invFont(400, 11), INV_COLORS.ink3, 'center');
  y += PAD;
  return y;
}

function buildStmtCanvas(d) {
  const W = INV_IMG.width;
  const m = document.createElement('canvas');
  m.width = 10; m.height = 10;
  const h = stmtDraw(m.getContext('2d'), d, false);
  const sc = invPickScale(W, h);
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
