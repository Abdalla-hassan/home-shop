/* ===================================================================
   صورة الفاتورة (PNG) — مشاركة الفاتورة كصورة على واتساب وأي برنامج
   -------------------------------------------------------------------
   بترسم الفاتورة كاملة على Canvas (لوجو، بنود، إجمالي، QR) بدقة عالية
   وبعدين بتشارك الملف نفسه لو الجهاز بيدعم Web Share، وإلا بتنزّله.
   =================================================================== */

const INV_IMG = { logo: null, qr: null, ready: false, loading: null, scale: 3, width: 820 };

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

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * INV_IMG.scale);
  canvas.height = Math.round(h * INV_IMG.scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(INV_IMG.scale, INV_IMG.scale);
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
  const d = invoiceImageData(kind, id);
  if (!d) { toast('الفاتورة مش موجودة'); return; }
  await warmInvoiceImages();
  const canvas = buildInvoiceCanvas(d);
  const blob = await canvasToBlob(canvas);
  if (!blob) { toast('مش قدر يجهّز الصورة'); return; }
  const file = new File([blob], invoiceImageName(d), { type: 'image/png' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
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
  await warmInvoiceImages();
  const canvas = buildInvoiceCanvas(d);
  const url = canvas.toDataURL('image/png');
  openSheet('معاينة صورة الفاتورة', `
    <img src="${url}" alt="صورة الفاتورة" style="width:100%;border:1px solid var(--line);border-radius:12px;display:block">
    <p class="tiny muted" style="margin-top:8px">${canvas.width} × ${canvas.height} بكسل</p>
    <button class="btn btn-primary btn-block" style="margin-top:8px" data-act="invoice-image" data-kind="${kind}" data-id="${id}">مشاركة / حفظ الصورة</button>
  `);
}
