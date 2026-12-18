/* ui-v2.js — lapisan interaksi & navigasi. Dimuat PALING AKHIR.
   Tidak mengubah data, login, maupun logika simpan; hanya menambah:
   breadcrumb · kartu & ciutkan sidebar · pencarian cepat (Ctrl+K) · transisi halaman
   · urut kolom tabel transaksi · menu aksi baris & panel detail · animasi angka KPI. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = () => matchMedia('(min-width:901px)').matches;
  const safe = fn => { try { return fn(); } catch (e) { return undefined; } };
  const store = {
    get: k => safe(() => localStorage.getItem(k)),
    set: (k, v) => safe(() => localStorage.setItem(k, v))
  };
  const G = name => safe(() => (0, eval)(name)); /* baca variabel global `let/const` milik app.js */
  const money = n => safe(() => money_(n)) || 'Rp ' + new Intl.NumberFormat('id-ID').format(Math.round(n || 0));
  const money_ = n => (0, eval)('money')(n);

  /* ---------- 1. Breadcrumb seragam + transisi halaman ---------- */
  let lastScreen = null;
  function crumbs() {
    const sc = G('screen'); const page = $('page');
    if (!page || !sc || sc === 'Login' || String(sc).startsWith('Menu:')) { page && page.querySelector('.v2-crumb')?.remove(); return; }
    const groups = [[G('bkuGroup'), 'BKU', 'BKU'], [G('udGroup'), 'UPZ Desa', 'Data UPZ Desa'],
      [G('upzkecGroup'), 'UPZ Kecamatan', 'Perhimpunan'], [G('suratGroup'), 'Surat', 'Daftar Surat']];
    const g = groups.find(x => x[0] && x[0].includes(sc));
    const parts = [['Beranda', 'Dashboard']];
    if (g) parts.push([g[1], g[2]]);
    parts.push([sc === 'BKU' ? 'Ringkasan' : sc, null]);
    const html = parts.map((p, i) => i === parts.length - 1
      ? '<span aria-current="page">' + E(p[0]) + '</span>'
      : '<a href="#" data-v2go="' + E(p[1]) + '">' + E(p[0]) + '</a>').join('<i aria-hidden="true">›</i>');
    let el = page.querySelector(':scope > .v2-crumb');
    if (!el) { el = document.createElement('nav'); el.className = 'v2-crumb no-print'; el.setAttribute('aria-label', 'Jejak halaman'); page.prepend(el); }
    if (el.dataset.k !== html) { el.dataset.k = html; el.innerHTML = html; }
  }
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('[data-v2go]');
    if (a) { e.preventDefault(); safe(() => go(a.dataset.v2go)); }
  });
  function transition() {
    const sc = G('screen'); const page = $('page');
    if (sc === lastScreen || !page) return;
    lastScreen = sc;
    if (RM.matches) return;
    page.classList.remove('v2-enter'); void page.offsetWidth; page.classList.add('v2-enter');
    setTimeout(() => page.classList.remove('v2-enter'), 600);
  }

  /* ---------- 2. Urut kolom tabel transaksi ---------- */
  const SORT_KEYS = {'No Kwitansi': 'no_kwitansi', 'Penerima': 'penerima', 'Tanggal': 'tanggal', 'Kriteria': 'kriteria', 'Uraian': 'uraian', 'Debet': 'debet', 'Kredit': 'kredit'};
  function sortHeads() {
    const ts = G('txSort') || {key: '', dir: 1};
    document.querySelectorAll('#page table.ledger-table thead th').forEach(th => {
      const key = SORT_KEYS[th.textContent.trim()];
      if (!key) return;
      th.dataset.sort = key; th.tabIndex = 0; th.setAttribute('role', 'columnheader');
      th.setAttribute('aria-sort', ts.key === key ? (ts.dir > 0 ? 'ascending' : 'descending') : 'none');
      th.title = 'Klik untuk mengurutkan';
    });
  }
  function doSort(th) {
    const key = th.dataset.sort; if (!key) return;
    const cur = G('txSort') || {key: '', dir: 1};
    const next = cur.key !== key ? {key, dir: 1} : cur.dir > 0 ? {key, dir: -1} : {key: '', dir: 1};
    (0, eval)('txSort=' + JSON.stringify(next));
    safe(() => render());
  }
  document.addEventListener('click', e => { const th = e.target.closest && e.target.closest('th[data-sort]'); if (th) doSort(th); });
  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('th[data-sort]')) { e.preventDefault(); doSort(e.target); }
  });

  /* ---------- 3. Menu aksi baris (⋯) + panel detail ---------- */
  let openMenu = null;
  function closeMenu() { if (openMenu) { openMenu.box.classList.remove('open'); openMenu.btn.setAttribute('aria-expanded', 'false'); openMenu = null; } }
  function toggleMenu(btn) {
    const box = btn.closest('.v2-acts'); if (!box) return;
    if (openMenu && openMenu.box === box) return closeMenu();
    closeMenu();
    const menu = box.querySelector('.v2-menu'); const r = btn.getBoundingClientRect();
    box.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
    menu.style.top = Math.min(r.bottom + 6, innerHeight - menu.offsetHeight - 8) + 'px';
    menu.style.left = Math.max(8, r.right - menu.offsetWidth) + 'px';
    openMenu = {box, btn};
    menu.querySelector('button')?.focus({preventScroll: true});
  }
  const longDate = d => safe(() => new Intl.DateTimeFormat('id-ID', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}).format(new Date(d + 'T00:00:00Z'))) || d;
  let drawer = null, drawerDim = null, drawerOpener = null;
  function closeDrawer() {
    if (!drawer) return;
    const d = drawer, b = drawerDim; drawer = drawerDim = null;
    d.classList.add('out'); b.classList.add('out');
    setTimeout(() => { d.remove(); b.remove(); }, 200);
    document.removeEventListener('keydown', drawerKey);
    drawerOpener && document.contains(drawerOpener) && drawerOpener.focus({preventScroll: true});
  }
  const drawerKey = e => { if (e.key === 'Escape') closeDrawer(); };
  function openDrawer(id, tr) {
    const rows = G('rows') || []; const r = rows.find(x => String(x.id) === String(id)); if (!r) return;
    closeDrawer(); closeMenu();
    drawerOpener = tr;
    const masuk = Number(r.debet) > 0, amt = masuk ? r.debet : r.kredit;
    const item = (l, v) => v ? '<div><dt>' + l + '</dt><dd>' + E(v) + '</dd></div>' : '';
    drawerDim = document.createElement('div'); drawerDim.className = 'v2-dim';
    drawerDim.addEventListener('click', closeDrawer);
    drawer = document.createElement('aside'); drawer.className = 'v2-drawer no-print';
    drawer.setAttribute('role', 'dialog'); drawer.setAttribute('aria-modal', 'true'); drawer.setAttribute('aria-label', 'Detail transaksi');
    drawer.innerHTML = '<header><div><small>' + (masuk ? 'Pemasukan' : 'Pengeluaran') + '</small><h2>' + E(r.no_kwitansi || 'Transaksi') + '</h2></div>' +
      '<button type="button" class="v2-x" aria-label="Tutup">×</button></header>' +
      '<div class="v2-amt ' + (masuk ? 'in' : 'out') + '"><span>Nominal</span><strong>' + E(money(amt)) + '</strong></div>' +
      '<dl>' + item('Tanggal', longDate(r.tanggal)) + item('Kriteria', r.kriteria) + item(masuk ? 'Pemberi / Sumber dana' : 'Penerima', r.penerima) +
      item('Uraian', r.uraian) + (r.saldo != null ? item('Saldo setelah transaksi', money(r.saldo)) : '') + '</dl>' +
      '<footer><button type="button" data-act="edit">Edit</button><button type="button" class="secondary" data-act="receipt">Kwitansi</button>' +
      '<button type="button" class="danger" data-act="delete">Hapus</button></footer>';
    drawer.addEventListener('click', e => {
      if (e.target.closest('.v2-x')) return closeDrawer();
      const b = e.target.closest('[data-act]'); if (!b) return;
      const real = document.querySelector('#page [data-' + b.dataset.act + '="' + CSS.escape(String(id)) + '"]');
      closeDrawer();
      if (real) setTimeout(() => real.click(), 210);
    });
    document.body.append(drawerDim, drawer);
    document.addEventListener('keydown', drawerKey);
    drawer.querySelector('.v2-x').focus({preventScroll: true});
  }
  document.addEventListener('click', e => {
    const k = e.target.closest && e.target.closest('.v2-kebab');
    if (k) { e.stopPropagation(); return toggleMenu(k); }
    if (openMenu && !e.target.closest('.v2-menu')) closeMenu();
    else if (openMenu) setTimeout(closeMenu, 0);
    const tr = e.target.closest && e.target.closest('#page tr.v2-row');
    if (tr && !e.target.closest('button,a,input,select,.v2-acts') && getSelection().toString() === '') openDrawer(tr.dataset.row, tr);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  addEventListener('scroll', closeMenu, true); addEventListener('resize', closeMenu);
  window.v2FlashRow = id => requestAnimationFrame(() => {
    const tr = document.querySelector('#page tr[data-row="' + CSS.escape(String(id)) + '"]'); if (!tr) return;
    tr.classList.add('row-flash'); tr.scrollIntoView({block: 'center', behavior: RM.matches ? 'auto' : 'smooth'});
    setTimeout(() => tr.classList.remove('row-flash'), 2600);
  });

  /* ---------- 4. Sidebar: kartu pengguna + ciutkan ---------- */
  function sidebar() {
    const sb = $('sidebar'); if (!sb) return;
    let card = sb.querySelector(':scope > .sb-card');
    if (!card) {
      card = document.createElement('div'); card.className = 'sb-card no-print'; sb.appendChild(card);
      const col = document.createElement('button'); col.type = 'button'; col.className = 'sb-collapse no-print';
      col.addEventListener('click', () => { const on = document.body.classList.toggle('sb-mini'); store.set('v2.sbmini', on ? '1' : '0'); sbLabel(); });
      sb.appendChild(col);
      if (store.get('v2.sbmini') === '1' && desktop()) document.body.classList.add('sb-mini');
      sbLabel();
    }
    const role = ($('role')?.textContent || 'Akses Umum').trim();
    const loggedIn = safe(() => (0, eval)('loggedIn()'));
    const isAdmin = safe(() => (0, eval)('admin()'));
    const sm = G('summary') || [];
    let sub = loggedIn ? 'Anda sedang masuk' : 'Login untuk mengelola data';
    if (isAdmin && sm.length) {
      const t = safe(() => (0, eval)('totals(summary)[2]'));
      if (t != null) sub = 'Saldo kas ' + money(t);
    }
    const html = '<span class="sb-av" aria-hidden="true">' + E(role.charAt(0).toUpperCase()) + '</span><div class="sb-txt"><strong>' + E(role) + '</strong><small>' + E(sub) + '</small></div>' +
      '<button type="button" class="sb-act" data-v2auth>' + (loggedIn ? 'Keluar' : 'Login') + '</button>';
    if (card.dataset.k !== html) { card.dataset.k = html; card.innerHTML = html; }
    /* tooltip label saat menu diciutkan */
    document.querySelectorAll('#nav button').forEach(b => { const l = b.querySelector('.nav-label'); if (l && b.title !== l.textContent.trim()) b.title = l.textContent.trim(); });
  }
  function sbLabel() {
    const col = document.querySelector('.sb-collapse'); if (!col) return;
    const mini = document.body.classList.contains('sb-mini');
    col.setAttribute('aria-label', mini ? 'Perluas menu samping' : 'Ciutkan menu samping');
    col.setAttribute('aria-pressed', String(mini)); col.title = mini ? 'Perluas menu' : 'Ciutkan menu';
    col.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (mini ? 'm9 6 6 6-6 6' : 'm15 6-6 6 6 6') + '"/></svg><span>' + (mini ? '' : 'Ciutkan') + '</span>';
  }
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-v2auth]')) $('hdAuth')?.click(); });

  /* ---------- 5. Pencarian cepat (Ctrl+K) ---------- */
  let kd = null, kIdx = 0, kItems = [];
  function pages() {
    const desa = safe(() => (0, eval)('desaMode()')), adm = safe(() => (0, eval)('admin()')), pr = safe(() => (0, eval)('canPrint()'));
    const ud = G('udGroup') || [], sr = G('suratGroup') || [];
    const all = [
      ['Dashboard', 'Dashboard', 'Beranda', 'ringkasan beranda'], ['Profil', 'Profil Lembaga', 'Umum', 'identitas pengurus visi misi rekening'],
      ['Data UPZ Desa', 'Data UPZ Desa', 'UPZ Desa', 'desa kelurahan'], ['Perhimpunan Desa', 'Perhimpunan Desa', 'UPZ Desa', 'pengumpulan form a1'],
      ['Pendistribusian Desa', 'Pendistribusian Desa', 'UPZ Desa', 'penyaluran'], ['Rekap Laporan Desa', 'Rekap Laporan Desa', 'UPZ Desa', 'rekap'],
      ['Akun Admin Desa', 'Akun Admin Desa', 'UPZ Desa', 'akun pengguna'],
      ['Perhimpunan', 'Perhimpunan Kecamatan', 'UPZ Kecamatan', 'pengumpulan form a2'], ['Pendistribusian', 'Pendistribusian Kecamatan', 'UPZ Kecamatan', 'penyaluran form b2'],
      ['Form C2A', 'Rekap Laporan Form C2A', 'UPZ Kecamatan', 'rekap persen'], ['Form C2B', 'Rencana Program Form C2B', 'UPZ Kecamatan', 'rencana'],
      ...sr.map(n => [n, n === 'Daftar Surat' ? 'Daftar Surat' : n, 'Surat', 'surat nomor cetak']),
      ['BKU', 'BKU — Ringkasan', 'BKU', 'buku kas umum saldo'], ['Pemasukan', 'BKU — Pemasukan', 'BKU', 'debet zakat infak'],
      ['Pengeluaran', 'BKU — Pengeluaran', 'BKU', 'kredit penyaluran operasional'], ['Cetak Laporan', 'Cetak Laporan BKU', 'BKU', 'pdf print laporan']
    ];
    return all.filter(p => {
      if (desa) return ud.includes(p[0]) && p[0] !== 'Akun Admin Desa';
      if (p[0] === 'Akun Admin Desa') return adm;
      if (p[0] === 'Cetak Laporan') return pr;
      return true;
    });
  }
  function buildItems(q) {
    const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = txt => toks.every(t => txt.toLowerCase().includes(t));
    const out = [];
    pages().forEach(p => { if (!toks.length || hit(p[1] + ' ' + p[2] + ' ' + p[3])) out.push({g: 'Halaman', t: p[1], s: p[2], run: () => go(p[0])}); });
    if (safe(() => (0, eval)('admin()')) && !safe(() => (0, eval)('desaMode()'))) {
      const adds = [['Tambah Pemasukan', 'Pemasukan'], ['Tambah Pengeluaran', 'Pengeluaran']];
      adds.forEach(([t, pg]) => { if (!toks.length || hit(t)) out.push({g: 'Aksi', t, s: 'BKU', run: () => { go(pg); setTimeout(() => $('add')?.click(), 80); }}); });
      if (toks.length) (G('rows') || []).filter(r => hit([r.no_kwitansi, r.penerima, r.uraian, r.kriteria, r.tanggal].join(' '))).slice(0, 6).forEach(r =>
        out.push({g: 'Transaksi', t: (r.no_kwitansi || '—') + ' · ' + (r.uraian || r.kriteria || ''), s: r.tanggal + ' · ' + money(Number(r.debet) > 0 ? r.debet : r.kredit),
          run: () => { (0, eval)('transactionSearch=' + JSON.stringify(r.no_kwitansi || '') + ';transactionCategory="";month="";rangeFrom=""'); go(Number(r.debet) > 0 ? 'Pemasukan' : 'Pengeluaran'); }}));
    }
    if (toks.length) ((G('SR') || {}).rows || []).filter(r => hit([r.nomor, r.perihal, r.jenis].join(' '))).slice(0, 5).forEach(r =>
      out.push({g: 'Surat', t: r.perihal || r.nomor, s: (r.jenis || '') + ' · ' + (r.nomor || ''), run: () => { (0, eval)('SR.q=' + JSON.stringify(r.nomor || '')); go('Daftar Surat'); }}));
    return out.slice(0, 40);
  }
  function renderK() {
    const q = kd.querySelector('input').value;
    kItems = buildItems(q); kIdx = Math.min(kIdx, Math.max(0, kItems.length - 1));
    let last = '';
    kd.querySelector('.v2k-list').innerHTML = kItems.length ? kItems.map((it, i) => {
      const head = it.g !== last ? '<li class="v2k-g" role="presentation">' + E(it.g) + '</li>' : ''; last = it.g;
      return head + '<li role="option" id="v2k' + i + '" class="v2k-it' + (i === kIdx ? ' on' : '') + '" aria-selected="' + (i === kIdx) + '" data-i="' + i + '"><b>' + E(it.t) + '</b><small>' + E(it.s) + '</small></li>';
    }).join('') : '<li class="v2k-none">Tidak ada hasil untuk “' + E(q) + '”.</li>';
    kd.querySelector('input').setAttribute('aria-activedescendant', kItems.length ? 'v2k' + kIdx : '');
    kd.querySelector('.v2k-it.on')?.scrollIntoView({block: 'nearest'});
  }
  function runK(i) { const it = kItems[i]; if (!it) return; kd.close(); safe(() => it.run()); }
  function openK() {
    if (!kd) {
      kd = document.createElement('dialog'); kd.className = 'v2k'; kd.setAttribute('aria-label', 'Pencarian cepat');
      kd.innerHTML = '<div class="v2k-box"><div class="v2k-in"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>' +
        '<input type="search" placeholder="Cari halaman, transaksi, atau surat…" aria-label="Cari" role="combobox" aria-expanded="true" aria-controls="v2kl" autocomplete="off"><kbd>Esc</kbd></div>' +
        '<ul class="v2k-list" id="v2kl" role="listbox"></ul><p class="v2k-foot"><span>↑↓ pilih</span><span>↵ buka</span><span>Esc tutup</span></p></div>';
      document.body.appendChild(kd);
      kd.addEventListener('click', e => { if (e.target === kd) kd.close(); const li = e.target.closest('.v2k-it'); if (li) runK(+li.dataset.i); });
      kd.addEventListener('mousemove', e => { const li = e.target.closest('.v2k-it'); if (li && +li.dataset.i !== kIdx) { kIdx = +li.dataset.i; kd.querySelectorAll('.v2k-it').forEach(x => { const on = +x.dataset.i === kIdx; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); }); } });
      kd.querySelector('input').addEventListener('input', () => { kIdx = 0; renderK(); });
      kd.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); kIdx = Math.min(kItems.length - 1, kIdx + 1); renderK(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); kIdx = Math.max(0, kIdx - 1); renderK(); }
        else if (e.key === 'Enter') { e.preventDefault(); runK(kIdx); }
      });
    }
    if (kd.open) return;
    kd.querySelector('input').value = ''; kIdx = 0; renderK(); kd.showModal(); kd.querySelector('input').focus();
  }
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); kd && kd.open ? kd.close() : openK(); }
  });
  function searchButton() {
    const box = document.querySelector('.hd-actions'); if (!box || box.querySelector('.v2-search')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'v2-search no-print'; b.setAttribute('aria-label', 'Cari (Ctrl+K)');
    b.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><span>Cari</span><kbd>Ctrl K</kbd>';
    b.addEventListener('click', openK); box.prepend(b);
  }

  /* ---------- 6. Animasi angka KPI ---------- */
  const kpiLast = new Map();
  function countUp() {
    if (G('screen') !== 'Dashboard') { kpiLast.clear(); return; }
    document.querySelectorAll('#page .db-kpi-val').forEach((el, i) => {
      const node = el.firstChild; if (!node || node.nodeType !== 3) return;
      const txt = node.nodeValue.trim(); if (el.dataset.cu === txt) return;
      el.dataset.cu = txt;
      const m = /^(Rp\s)?([\d.]+)(,\d+)?(%)?$/.exec(txt); if (!m || RM.matches) { kpiLast.set(i, txt); return; }
      if (kpiLast.get(i) === txt) return; kpiLast.set(i, txt);
      const target = parseFloat(m[2].replace(/\./g, '') + (m[3] ? m[3].replace(',', '.') : '')); if (!(target > 0)) return;
      const fmt = new Intl.NumberFormat('id-ID', {maximumFractionDigits: m[3] || m[4] ? 1 : 0});
      const t0 = performance.now(), dur = 750;
      (function tick(t) {
        const p = Math.min(1, (t - t0) / dur), v = target * (1 - Math.pow(1 - p, 3));
        if (document.contains(node)) node.nodeValue = (m[1] || '') + fmt.format(p < 1 ? Math.round(v * (m[4] ? 10 : 1)) / (m[4] ? 10 : 1) : target) + (m[4] || '');
        if (p < 1 && document.contains(node)) requestAnimationFrame(tick);
      })(t0);
    });
  }

  /* ---------- Jalankan setelah setiap render ---------- */
  let q = 0;
  function run() { q = 0; crumbs(); transition(); sortHeads(); sidebar(); searchButton(); countUp(); }
  const schedule = () => { if (!q) q = requestAnimationFrame(run); };
  function start() {
    ['page', 'nav'].forEach(id => { const el = $(id); if (el) new MutationObserver(schedule).observe(el, {childList: true, subtree: true}); });
    run();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
