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
