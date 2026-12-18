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
