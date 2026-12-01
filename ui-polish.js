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
