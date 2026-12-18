/* charts.js — komponen grafik interaktif tanpa pustaka luar.
   Dimuat SEBELUM app.js. Fungsi dipanggil dari dashboardPage() saat render.
   - v2Bars      : grafik batang berpasangan (tooltip, legenda yang bisa diklik)
   - v2Donut     : grafik donat proporsi (sorotan saat hover, tombol ganti tampilan)
   - v2ExportTx  : ekspor daftar transaksi ke Excel (.xlsx) atau CSV
   Tidak mengubah data, login, maupun logika simpan. */
(function () {
  'use strict';
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const RP = new Intl.NumberFormat('id-ID', {style:'currency', currency:'IDR', maximumFractionDigits:0});
  const DEC = new Intl.NumberFormat('id-ID', {maximumFractionDigits:1});
  const rp = n => RP.format(Math.round(Number(n) || 0));

  /* Rp ringkas untuk sumbu: 1,2 M · 12 jt · 500 rb */
  function shortRp(n) {
    n = Number(n) || 0;
    if (n >= 1e9) return 'Rp ' + DEC.format(n / 1e9) + ' M';
    if (n >= 1e6) return 'Rp ' + DEC.format(n / 1e6) + ' jt';
    if (n >= 1e3) return 'Rp ' + DEC.format(n / 1e3) + ' rb';
    return 'Rp ' + DEC.format(n);
  }
  /* Langkah sumbu yang "bulat": 1, 2, 2,5, 5 × 10^k */
  function niceStep(raw) {
    const mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    for (const m of [1, 2, 2.5, 5, 10]) if (m * mag >= raw) return m * mag;
    return 10 * mag;
  }

  /* ---------- Grafik batang berpasangan ---------- */
  /* items: [{label, full, a, b}]  opts: {aName, bName, ratio}  */
  window.v2Bars = function (items, opts) {
    const o = Object.assign({aName:'Pengumpulan', bName:'Pendistribusian', ratio:false, unit:'Rp', aTone:'in', bTone:'out'}, opts || {});
    const max = Math.max(1, ...items.flatMap(i => [i.a, i.b]));
    const step = niceStep(max / 4), top = step * 4;
    const grid = [4, 3, 2, 1, 0].map(k =>
      '<div class="v2c-line" style="--y:' + (k * 25) + '%"><span>' + (k ? shortRp(step * k) : '0') + '</span></div>').join('');
    const cols = items.map((it, idx) => {
      const tip = [it.full || it.label,
        o.aName + ': ' + rp(it.a), o.bName + ': ' + rp(it.b),
        o.ratio && it.a > 0 ? 'Rasio: ' + DEC.format(it.b / it.a * 100) + '%' : (!o.ratio ? 'Selisih: ' + rp(it.a - it.b) : '')
      ].filter(Boolean).join('\n');
      const bar = (v, tone, nm) => '<i class="v2c-bar ' + tone + '" style="--h:' + (v / top * 100) + '%;--d:' + (idx * 45) + 'ms"></i>';
      return '<div class="v2c-col" tabindex="0" role="img" data-tip="' + E(tip) + '" aria-label="' + E(tip.replace(/\n/g, ', ')) + '">' +
        '<div class="v2c-pair">' + bar(it.a, o.aTone, o.aName) + bar(it.b, o.bTone, o.bName) + '</div>' +
        '<span class="v2c-lab">' + E(it.label) + '</span></div>';
    }).join('');
    return '<div class="v2c" data-v2chart>' +
      '<div class="v2c-legend" role="group" aria-label="Pilih data yang ditampilkan">' +
        '<button type="button" class="v2-leg" data-series="a" aria-pressed="true"><i class="' + o.aTone + '"></i>' + E(o.aName) + '</button>' +
        '<button type="button" class="v2-leg" data-series="b" aria-pressed="true"><i class="' + o.bTone + '"></i>' + E(o.bName) + '</button>' +
      '</div>' +
      '<div class="v2c-plot"><div class="v2c-grid" aria-hidden="true">' + grid + '</div><div class="v2c-cols' + (items.length > 6 ? ' dense' : '') + '">' + cols + '</div></div></div>';
  };

  /* ---------- Donat proporsi ---------- */
  const PALETTE = ['#176b4a', '#c08a2b', '#2d5f93', '#6a4f9c', '#0c8a85'];
  function donut(parts, title, totalLabel) {
    const total = parts.reduce((t, p) => t + p.value, 0);
    if (!total) return '<div class="v2d-empty">Belum ada data ' + E(title.toLowerCase()) + '.</div>';
    let acc = 0;
    const segs = parts.filter(p => p.value > 0).map(p => {
      const pct = p.value / total * 100;
      const s = '<circle class="v2d-seg" cx="21" cy="21" r="15.9155" fill="none" stroke="' + p.color + '" stroke-width="5.2" ' +
        'stroke-dasharray="' + Math.max(0, pct - 0.6) + ' ' + (100 - Math.max(0, pct - 0.6)) + '" stroke-dashoffset="' + (25 - acc) + '" ' +
        'tabindex="0" data-tip="' + E(p.label + '\n' + rp(p.value) + '\n' + DEC.format(pct) + '% dari total') + '"></circle>';
      acc += pct; return s;
    }).join('');
    const legend = parts.map(p => '<li><i style="background:' + p.color + '"></i><span>' + E(p.label) + '</span><b>' +
      (total ? DEC.format(p.value / total * 100) : 0) + '%</b></li>').join('');
    return '<div class="v2d"><div class="v2d-ring"><svg viewBox="0 0 42 42" role="img" aria-label="Proporsi ' + E(title) + '">' +
      '<circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--v2-line,#e1eae5)" stroke-width="5.2"></circle>' + segs + '</svg>' +
      '<div class="v2d-center"><small>' + E(totalLabel) + '</small><strong>' + E(shortRp(total)) + '</strong></div></div>' +
      '<ul class="v2d-legend">' + legend + '</ul></div>';
  }
  /* views: [{key, name, parts:[{label,value}]}] — tombol segmented mengganti tampilan */
  window.v2Donut = function (views) {
    const vs = views.map(v => Object.assign({}, v, {parts: v.parts.map((p, i) => Object.assign({color: PALETTE[i % PALETTE.length]}, p))}));
    return '<div class="v2dw" data-view="' + vs[0].key + '"><div class="v2-seg" role="tablist">' +
      vs.map((v, i) => '<button type="button" role="tab" data-v2view="' + v.key + '" aria-selected="' + (i === 0) + '">' + E(v.name) + '</button>').join('') + '</div>' +
      vs.map(v => '<div class="v2dv" data-v2pane="' + v.key + '">' + donut(v.parts, v.name, 'Total ' + v.name.toLowerCase()) + '</div>').join('') + '</div>';
  };

  /* ---------- Tooltip tunggal (hover, fokus keyboard, sentuh) ---------- */
  let tip = null;
  const getTip = () => tip || (tip = Object.assign(document.body.appendChild(document.createElement('div')), {className: 'v2-tip', role: 'tooltip'}));
  function showTip(el) {
    const t = getTip();
    const lines = String(el.getAttribute('data-tip') || '').split('\n');
    t.innerHTML = '<b>' + E(lines[0]) + '</b>' + lines.slice(1).map(l => '<span>' + E(l) + '</span>').join('');
    t.classList.add('on');
    const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1; /* html{zoom} di desktop */
    const b = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
    const r = {left: b.left / z, top: b.top / z, bottom: b.bottom / z, width: b.width / z};
    let x = r.left + r.width / 2 - w / 2, y = r.top - h - 10;
    if (y < 8) y = r.bottom + 10;
    x = Math.max(8, Math.min(x, innerWidth / z - w - 8));
    t.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }
  const hideTip = () => tip && tip.classList.remove('on');
  document.addEventListener('mouseover', e => { const el = e.target.closest && e.target.closest('[data-tip]'); el ? showTip(el) : hideTip(); });
  document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('[data-tip]'); el ? showTip(el) : hideTip(); });
  document.addEventListener('focusout', hideTip);
  document.addEventListener('scroll', hideTip, true);
  document.addEventListener('touchstart', e => { if (!(e.target.closest && e.target.closest('[data-tip]'))) hideTip(); }, {passive: true});
  document.addEventListener('click', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) showTip(el); });

  /* ---------- Legenda dan tombol ganti tampilan ---------- */
  document.addEventListener('click', e => {
    const leg = e.target.closest && e.target.closest('.v2-leg');
    if (leg) {
      const box = leg.closest('[data-v2chart]'); if (!box) return;
      const on = leg.getAttribute('aria-pressed') !== 'true';
      const others = [...box.querySelectorAll('.v2-leg')].filter(b => b !== leg && b.getAttribute('aria-pressed') === 'true');
      if (!on && !others.length) return; /* minimal satu seri tetap tampil */
      leg.setAttribute('aria-pressed', String(on));
      box.classList.toggle('off-' + leg.dataset.series, !on);
      hideTip();
    }
    const seg = e.target.closest && e.target.closest('[data-v2view]');
    if (seg) {
      const wrap = seg.closest('.v2dw'); if (!wrap) return;
      wrap.dataset.view = seg.dataset.v2view;
      wrap.querySelectorAll('[data-v2view]').forEach(b => b.setAttribute('aria-selected', String(b === seg)));
      hideTip();
    }
  });

  /* ---------- Ekspor transaksi ---------- */
  window.v2ExportTx = function (list, label) {
    const head = ['No Kwitansi', 'Tanggal', 'Penerima / Sumber', 'Kriteria', 'Uraian', 'Debet (Rp)', 'Kredit (Rp)', 'Saldo (Rp)'];
    const body = list.map(r => [r.no_kwitansi || '', r.tanggal || '', r.penerima || '', r.kriteria || '', r.uraian || '',
      Number(r.debet) || 0, Number(r.kredit) || 0, r.saldo == null ? '' : Number(r.saldo)]);
    const name = 'BKU-UPZ-Cipeundeuy-' + String(label || 'transaksi').replace(/[^\w\-]+/g, '_') + '-' + new Date().toISOString().slice(0, 10);
    if (window.XLSX) {
      const ws = XLSX.utils.aoa_to_sheet([head].concat(body));
      ws['!cols'] = [18, 12, 24, 20, 40, 16, 16, 16].map(w => ({wch: w}));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Transaksi');
      XLSX.writeFile(wb, name + '.xlsx');
    } else {
      const q = v => '"' + String(v).replace(/"/g, '""') + '"';
      const csv = '\ufeff' + [head].concat(body).map(r => r.map(q).join(';')).join('\r\n');
      const a = Object.assign(document.createElement('a'), {href: URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'})), download: name + '.csv'});
      document.body.appendChild(a); a.click(); a.remove();
    }
    if (typeof toast === 'function') toast(body.length + ' transaksi diekspor.');
  };
})();
