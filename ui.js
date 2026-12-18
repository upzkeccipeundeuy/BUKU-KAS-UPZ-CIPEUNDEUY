/* ===== ui-polish.js ===== */
/* UI POLISH — muat SETELAH app.js. Menggantikan versi sebelumnya.
   Tidak mengubah data, login, maupun logika simpan. */
(function () {
  'use strict';

  const $ = s => document.querySelector(s);
  const rupiah = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
  const MONEY = 'dialog input[type="number"][max="9999999999999"]';

  /* Tombol demo hanya tampil di localhost atau jika alamat memakai ?demo=1 */
  const demoAllowed = () =>
    /[?&]demo=1(&|$)/.test(location.search) ||
    /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  /* 1. Header: alamat dan kontak dari halaman Profil */
  function identity() {
    const el = document.getElementById('hdContact');
    if (!el) return;
    let info = {};
    try { if (typeof profile !== 'undefined' && profile && profile.identitas) info = profile.identitas; } catch (e) {}
    const parts = [];
    if (info.alamat) parts.push(typeof profileAddress === 'function' ? profileAddress(info.alamat) : info.alamat);
    if (info.telepon) parts.push('Telp. ' + info.telepon);
    if (info.email) parts.push(info.email);
    const text = parts.join(' · ');
    if (el.textContent !== text) { el.textContent = text; el.title = text; }
  }

  /* 2. Tombol Login/Keluar di header memakai logika menu Login yang sudah ada */
  const loginNav = () => document.querySelector('#nav [data-page="Login"]');
  function authLabel() {
    const label = document.getElementById('hdAuthLabel');
    if (!label) return;
    const nb = loginNav();
    const text = nb ? (nb.querySelector('.nav-label') || nb).textContent.trim() : 'Login';
    if (text && label.textContent !== text) label.textContent = text;
  }

  /* 3. Tabel sederhana (satu baris judul, tanpa rowspan/colspan) → kartu di HP */
  function tableCards() {
    document.querySelectorAll('#page table.sr-table, #page table.ph-table').forEach(t => {
      const head = t.tHead && t.tHead.rows;
      if (!head || head.length !== 1 || t.querySelector('thead [rowspan], thead [colspan]')) return;
      const labels = [...head[0].cells].map(c => c.textContent.trim());
      t.classList.add('rt-cards');
      [...t.tBodies].forEach(b => [...b.rows].forEach(r => {
        if (r.cells.length !== labels.length) return;
        [...r.cells].forEach((c, i) => {
          if (labels[i] && c.getAttribute('data-label') !== labels[i]) c.setAttribute('data-label', labels[i]);
        });
      }));
      /* Baris total (tfoot): beri label per kolom dengan memperhitungkan colspan */
      if (t.tFoot) [...t.tFoot.rows].forEach(r => {
        r.classList.add('rt-total');
        let col = 0, titled = false;
        [...r.cells].forEach(c => {
          const lab = labels[col];
          col += c.colSpan || 1;
          if (!c.textContent.trim()) return;
          if (!titled) { titled = true; c.classList.add('rt-total-title'); return; }
          if (lab && c.getAttribute('data-label') !== lab) c.setAttribute('data-label', lab);
        });
      });
    });
  }

  /* 4. Halaman login: sembunyikan tombol demo di produksi, tambah catatan */
  function loginTweaks() {
    if (demoAllowed()) return;
    const demo = document.getElementById('demo');
    if (demo) demo.remove();
    const form = document.getElementById('login');
    if (form && !form.querySelector('.login-note')) {
      const p = document.createElement('p');
      p.className = 'login-note';
      p.textContent = 'Khusus pengurus UPZ. Pengunjung tetap bisa melihat ringkasan tanpa login.';
      form.appendChild(p);
    }
  }

  /* 5. Petunjuk nominal berformat ribuan di bawah kolom angka */
  function setHint(input) {
    const box = input.closest('label') || input.parentElement;
    let h = box.querySelector('.money-hint');
    if (!h) {
      h = document.createElement('small');
      h.className = 'money-hint';
      h.setAttribute('aria-live', 'polite');
      box.appendChild(h);
    }
    const v = parseFloat(input.value);
    const text = isFinite(v) && v > 0 ? 'Rp ' + rupiah.format(v) : '';
    if (h.textContent !== text) h.textContent = text;
  }
  function moneyInit() {
    document.querySelectorAll(MONEY).forEach(i => {
      const box = i.closest('label') || i.parentElement;
      if (!box.querySelector('.money-hint')) setHint(i);
    });
  }
  document.addEventListener('input', e => {
    if (e.target.matches && e.target.matches(MONEY)) setHint(e.target);
  });

  /* Jalankan setelah setiap render aplikasi */
  let queued = 0;
  function run() {
    queued = 0;
    identity();
    authLabel();
    tableCards();
    loginTweaks();
    moneyInit();
  }
  const schedule = () => { if (!queued) queued = requestAnimationFrame(run); };

  function start() {
    const auth = document.getElementById('hdAuth');
    if (auth) auth.addEventListener('click', () => { const nb = loginNav(); if (nb) nb.click(); });
    ['page', 'nav', 'modal'].forEach(id => {
      const el = document.getElementById(id);
      if (el) new MutationObserver(schedule).observe(el, { childList: true, subtree: true });
    });
    run();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

/* ==========================================================
   SUB MENU POP-UP (HP, layar <= 900px)
   Ketuk UPZ DESA / UPZ KEC / Surat / BKU di bar bawah -> lembar
   pilihan naik dari bawah. Desktop/laptop tidak terpengaruh.
   Memakai menuLists(), esc(), svgIcon(), go() dari app.js.
   ========================================================== */
(function () {
  'use strict';
  const MQ = window.matchMedia('(max-width:900px)');
  const PARENT = { upzkecParent: 'upzkec', suratParent: 'surat', udParent: 'ud', bkuParent: 'bku' };
  let dim = null, sheet = null, current = '', opener = null;

  const isCurrent = (page, key) => {
    let s = ''; try { s = screen; } catch (e) {}
    if (page === s) return true;
    if (page === 'Form C2A' && s === 'Form C2B') return true;
    if (key === 'bku' && page === 'BKU' && s === 'BKU') return true;
    return false;
  };

  function close(restore) {
    if (!sheet) return;
    const d = dim, s = sheet;
    dim = sheet = null; current = '';
    document.removeEventListener('keydown', onKey);
    document.body.classList.remove('sm-open');
    if (opener) opener.setAttribute('aria-expanded', 'false');
    s.classList.add('sm-out'); d.classList.add('sm-out');
    setTimeout(() => { s.remove(); d.remove(); }, 180);
    if (restore !== false && opener && document.contains(opener)) opener.focus({ preventScroll: true });
  }
  function onKey(e) { if (e.key === 'Escape') close(); }

  function item(r, key, wide) {
    const [page, label, desc, icon] = r;
    const on = isCurrent(page, key);
    return '<button type="button" class="sm-it' + (wide ? ' sm-wide' : '') + (on ? ' on' : '') + '" data-sm="' + esc(page) + '"' + (on ? ' aria-current="page"' : '') + '>' +
      '<span class="sm-ic" aria-hidden="true">' + svgIcon(icon) + '</span>' +
      '<span class="sm-tx"><b>' + esc(label) + '</b><small>' + esc(desc) + '</small></span>' +
      '<span class="sm-ch" aria-hidden="true"></span></button>';
  }

  function open(key, btn) {
    const m = menuLists()[key];
    if (!m) return;
    if (sheet) { const same = current === key; close(false); if (same) return; }
    current = key; opener = btn;
    btn.setAttribute('aria-expanded', 'true');
    const bar = document.getElementById('sidebar');
    const barH = bar ? Math.round(bar.getBoundingClientRect().height) : 64;

    dim = document.createElement('div');
    dim.className = 'sm-dim';
    dim.addEventListener('click', () => close());

    sheet = document.createElement('div');
    sheet.className = 'sm-sheet' + (key === 'surat' ? ' sm-surat' : '');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'Sub menu ' + m.title);
    sheet.style.bottom = barH + 'px';
    sheet.style.maxHeight = 'calc(100dvh - ' + (barH + 90) + 'px)';
    const body = key === 'surat'
      ? '<div class="sm-grid">' + m.items.map((r, i) => item(r, key, i === 0)).join('') + '</div>'
      : '<div class="sm-list">' + m.items.map(r => item(r, key)).join('') + '</div>';
    sheet.innerHTML = '<div class="sm-head"><span class="sm-grip" aria-hidden="true"></span><h3>' + esc(m.title) + '</h3><p>' + esc(m.desc) + '</p></div>' + body;
    sheet.addEventListener('click', e => {
      const b = e.target.closest('[data-sm]');
      if (!b) return;
      const page = b.dataset.sm;
      close(false);
      go(page);
    });

    /* geser ke bawah pada bagian judul untuk menutup */
    let y0 = null, dy = 0;
    const head = sheet.querySelector('.sm-head');
    head.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none'; }, { passive: true });
    head.addEventListener('touchmove', e => {
      if (y0 === null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      sheet.style.transform = 'translateY(' + dy + 'px)';
    }, { passive: true });
    head.addEventListener('touchend', () => {
      if (y0 === null) return;
      sheet.style.transition = ''; y0 = null;
      if (dy > 70) close(); else sheet.style.transform = '';
    });

    document.body.appendChild(dim);
    document.body.appendChild(sheet);
    document.body.classList.add('sm-open');
    document.addEventListener('keydown', onKey);
    const first = sheet.querySelector('.sm-it.on') || sheet.querySelector('.sm-it');
    if (first) first.focus({ preventScroll: true });
  }

  /* Tangkap ketukan menu induk SEBELUM pengendali lama (yang membuka halaman daftar) */
  function start() {
    const nav = document.getElementById('nav');
    if (!nav) return;
    nav.addEventListener('click', e => {
      if (!MQ.matches) return;
      const p = e.target.closest('button.nav-parent');
      if (!p || !PARENT[p.id]) return;
      e.stopPropagation();
      open(PARENT[p.id], p);
    }, true);
    const reset = () => { if (!MQ.matches || sheet) close(false); };
    if (MQ.addEventListener) MQ.addEventListener('change', reset);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

/* ==========================================================
   SAPAAN DASHBOARD (HP, layar <= 900px)
   Banner selamat datang di atas dashboard. Di desktop/laptop banner
   disembunyikan lewat CSS. Memakai admin() dari app.js.
   ========================================================== */
(function () {
  'use strict';
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const NAMA = { pagi: 'Selamat Pagi', siang: 'Selamat Siang', sore: 'Selamat Sore', malam: 'Selamat Malam' };
  const IKON = {
    pagi: '<circle cx="12" cy="13" r="4"/><path d="M12 4v2.5M4.5 13H2M22 13h-2.5M6 7l1.6 1.6M18 7l-1.6 1.6M4 19h16"/>',
    siang: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
    sore: '<path d="M7 17a5 5 0 0 1 10 0"/><path d="M3 17h18M12 7v2.5M5 10l1.6 1.6M19 10l-1.6 1.6M6 21h12"/>',
    malam: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'
  };
  const periode = h => h >= 4 && h <= 10 ? 'pagi' : h >= 11 && h <= 14 ? 'siang' : h >= 15 && h <= 17 ? 'sore' : 'malam';
  const peran = () => { try { return admin() ? 'Administrator' : 'Pengunjung'; } catch (e) { return 'Pengunjung'; } };

  const IC_HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.600-7 10-7 10z"/></svg>';
  const IC_CAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M8 3.5v4M16 3.5v4M4 10h16"/></svg>';
  const IC_CLK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.500V12l3 2"/></svg>';
  function build(p, role, tgl, year) {
    return '<p class="gr-sal">Assalamu’alaikum Wr. Wb.</p>' +
      '<p class="gr-time"><svg viewBox="0 0 24 24" aria-hidden="true">' + IKON[p] + '</svg>' + NAMA[p] + ', ' + role + '</p>' +
      '<h2 class="gr-title"><span>Selamat Datang di Sistem Informasi UPZ</span>Kecamatan Cipeundeuy</h2>' +
      '<p class="gr-text">Bersama kita wujudkan pengelolaan zakat, infak, dan sedekah yang transparan, profesional, dan amanah demi kesejahteraan umat.</p>' +
      '<p class="gr-tag">' + IC_HEART + '<span>Melayani Umat, Menguatkan Kepedulian, Menebar Keberkahan</span></p>' +
      '<div class="gr-meta"><span>' + IC_CAL + tgl + '</span>' + (year ? '<span>' + IC_CLK + 'Data Tahun ' + year + '</span>' : '') + '</div>';
  }

  function sync() {
    const page = document.getElementById('page');
    if (!page) return;
    let b = page.querySelector('.gr-banner');
    const head = page.querySelector('.db-head');
    if (!head) { if (b) b.remove(); return; }
    const d = new Date();
    const p = periode(d.getHours());
    const role = peran();
    const sel = document.getElementById('dashPhYear');
    const year = sel ? sel.value : '';
    const tgl = HARI[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear();
    const key = [p, role, year, tgl].join('|');
    if (!b || head.previousElementSibling !== b) {
      if (b) b.remove();
      b = document.createElement('section');
      b.className = 'gr-banner no-print';
      b.setAttribute('aria-label', 'Sapaan');
      head.parentNode.insertBefore(b, head);
    }
    if (b.dataset.k !== key) { b.innerHTML = build(p, role, tgl, year); b.dataset.k = key; }
  }

  let q = 0;
  const schedule = () => { if (!q) q = requestAnimationFrame(() => { q = 0; sync(); }); };
  function start() {
    const page = document.getElementById('page');
    if (!page) return;
    new MutationObserver(schedule).observe(page, { childList: true, subtree: true });
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

/* ===== ui-pro.js ===== */
/* Footer, kotak cari tabel, dan perataan angka */
(() => {
  const page = document.getElementById('page');
  if (!page) return;
  const foot = document.createElement('footer');
  foot.className = 'app-foot no-print';
  page.after(foot);
  const NUM = /^(Rp\s?)?-?\d{1,3}(\.\d{3})*(,\d+)?\s?(%|kg)?$/;
  function sync() {
    const kontak = document.getElementById('hdContact');
    const text = '© ' + new Date().getFullYear() + ' UPZ Kecamatan Cipeundeuy, Kabupaten Subang' +
      (kontak && kontak.textContent ? ' · ' + kontak.textContent : '');
    if (foot.textContent !== text) foot.textContent = text;
    page.querySelectorAll('table').forEach(t => {
      if (t.closest('.surat-paper,.ud-paper,.bku-report')) return;
      t.querySelectorAll('tbody td,tfoot td').forEach(c => {
        if (NUM.test(c.textContent.trim()) && c.cellIndex > 0) c.classList.add('num');
      });
      const wrap = t.closest('.scroll');
      if (!wrap || t.dataset.cari || !t.tBodies[0] || t.tBodies[0].rows.length < 6) return;
      t.dataset.cari = '1';
      const input = document.createElement('input');
      input.type = 'search'; input.className = 'tbl-cari no-print';
      input.placeholder = 'Cari di tabel'; input.setAttribute('aria-label', 'Cari di tabel');
      input.oninput = () => {
        const q = input.value.toLowerCase();
        [...t.tBodies[0].rows].forEach(r => r.classList.toggle('cari-hide',
          !/^(total|jumlah)/i.test(r.textContent.trim()) && !r.textContent.toLowerCase().includes(q)));
      };
      wrap.before(input);
    });
  }
  new MutationObserver(sync).observe(page, {childList: true, subtree: true});
  sync();
})();

/* ===== ui-v2.js ===== */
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
    const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1; /* html{zoom} di desktop */
    box.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
    menu.style.top = Math.min(r.bottom / z + 6, innerHeight / z - menu.offsetHeight - 8) + 'px';
    menu.style.left = Math.max(8, r.right / z - menu.offsetWidth) + 'px';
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
    drawer = document.createElement('div'); drawer.className = 'v2-drawer no-print';
    drawer.setAttribute('role', 'dialog'); drawer.setAttribute('aria-modal', 'true'); drawer.setAttribute('aria-label', 'Detail transaksi');
    drawer.innerHTML = '<div class="v2-dh"><div><small>' + (masuk ? 'Pemasukan' : 'Pengeluaran') + '</small><h2>' + E(r.no_kwitansi || 'Transaksi') + '</h2></div>' +
      '<button type="button" class="v2-x" aria-label="Tutup">×</button></div>' +
      '<div class="v2-amt ' + (masuk ? 'in' : 'out') + '"><span>Nominal</span><strong>' + E(money(amt)) + '</strong></div>' +
      '<dl>' + item('Tanggal', longDate(r.tanggal)) + item('Kriteria', r.kriteria) + item(masuk ? 'Pemberi / Sumber dana' : 'Penerima', r.penerima) +
      item('Uraian', r.uraian) + (r.saldo != null ? item('Saldo setelah transaksi', money(r.saldo)) : '') + '</dl>' +
      '<div class="v2-df"><button type="button" data-act="edit">Edit</button><button type="button" class="secondary" data-act="receipt">Kwitansi</button>' +
      '<button type="button" class="danger" data-act="delete">Hapus</button></div>';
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
        '<input type="text" placeholder="Cari halaman, transaksi, atau surat…" aria-label="Cari" role="combobox" aria-expanded="true" aria-controls="v2kl" autocomplete="off"><kbd>Esc</kbd></div>' +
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

