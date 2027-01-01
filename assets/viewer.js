/* ===================================================================
   عارض فاتورة للمشاركة — بيقرا بيانات الفاتورة من اللينك نفسه (من غير
   دخول ومن غير قاعدة بيانات)، فمين معاه اللينك يشوف فاتورته وبس.
   =================================================================== */
(function () {
  const BIZ = { name: 'COCO CRUSH', tagline: 'منتجات غذائية وشيكولاتة', currency: 'ج.م' };
  const root = document.getElementById('view-root');

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nfmt = (n) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(Number(n) || 0);
  const money = (n) => nfmt(n) + ' ' + BIZ.currency;
  const fmtDate = (d) => {
    if (!d) return '';
    try { return new Date(d + 'T00:00:00').toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }); }
    catch (e) { return String(d); }
  };

  function decode(hash) {
    const raw = String(hash || '').replace(/^#/, '');
    if (!raw) return null;
    const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
    const bin = atob(b64 + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder('utf-8').decode(bytes));
  }

  let inv = null;
  try { inv = decode(location.hash); } catch (e) { inv = null; }

  if (!inv || !inv.no) {
    root.innerHTML = '<div class="view-err"><h2>الفاتورة مش موجودة</h2><p>اللينك ناقص أو قديم. اطلب اللينك الجديد من COCO CRUSH.</p></div>';
    return;
  }

  document.title = 'فاتورة رقم ' + inv.no + ' — ' + BIZ.name;

  const rows = (inv.items || []).map((i) => `<tr>
      <td>${esc(i.n)}</td>
      <td class="c num">${nfmt(i.q)}</td>
      <td class="e num">${nfmt(i.p)}</td>
      <td class="e num">${nfmt(Number(i.q) * Number(i.p))}</td>
    </tr>`).join('');

  root.innerHTML = `
    <div class="invoice-sheet">
      <div class="inv-head">
        <div>
          <img class="inv-logo" src="assets/logo.png" alt="${esc(BIZ.name)}">
          <div class="name">${esc(BIZ.name)}</div>
          <div class="tag">${esc(BIZ.tagline)}</div>
        </div>
        <div class="inv-meta">
          <div><b>فاتورة رقم ${esc(inv.no)}</b></div>
          <div>${fmtDate(inv.d)}</div>
        </div>
      </div>
      <div class="inv-to">
        <div>
          <div class="lbl">العميل</div>
          <div style="font-weight:600">${esc(inv.c || 'عميل')}</div>
        </div>
        <div style="text-align:end">
          <div class="lbl">طريقة الدفع</div>
          <div>${inv.pt === 'credit' ? 'آجل — على الحساب' : 'كاش / مدفوع'}</div>
        </div>
      </div>
      <table class="inv-table">
        <thead><tr><th>الصنف</th><th class="c">كمية</th><th class="e">سعر</th><th class="e">إجمالي</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="inv-foot">
        <div class="inv-note">${inv.notes ? esc(inv.notes) : 'شكراً لطلبك'}</div>
        <div class="inv-totals">
          <div class="line"><span>المجموع</span><b class="num">${money(inv.sub)}</b></div>
          ${Number(inv.disc) ? `<div class="line"><span>خصم</span><b class="num">− ${money(inv.disc)}</b></div>` : ''}
          ${Number(inv.del) ? `<div class="line"><span>توصيل</span><b class="num">${money(inv.del)}</b></div>` : ''}
          <div class="line grand"><span>الإجمالي</span><b class="num">${money(inv.tot)}</b></div>
        </div>
      </div>
      <div class="inv-thanks">${esc(BIZ.name)} — ${esc(BIZ.tagline)}</div>
      <div class="inv-qr">
        <img src="assets/whatsapp-qr.png" alt="QR جروب واتساب">
        <div>انضم لجروب COCO CRUSH على واتساب</div>
      </div>
    </div>
    <div class="view-bar">
      <button class="btn btn-primary" style="flex:1" onclick="window.print()">طباعة / حفظ PDF</button>
    </div>
  `;
})();
