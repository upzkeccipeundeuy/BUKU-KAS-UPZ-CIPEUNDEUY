/* ---------- UPZ KEC: jendela pratinjau cetak (Cetak, Unduh, Tutup) ----------
   Isi pratinjau memakai aturan @media print yang sama dengan hasil cetak, kertas A4 mendatar. */
const KEC_PDF_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
// Ukuran kertas A4 (mm) per orientasi: lebar, tinggi, margin, lebar isi
const KEC_ORI = {
  lanskap:{pw:297,ph:210,m:10,isi:277,fmt:'landscape'},
  potret:{pw:210,ph:297,m:12,isi:186,fmt:'portrait'}
};
let KEC_O = KEC_ORI.lanskap, KEC_W = 0, KEC_H = 0;
function kecAtur(nama) {
  KEC_O = KEC_ORI[nama] || KEC_ORI.lanskap;
  KEC_W = Math.round(KEC_O.pw*96/25.4); KEC_H = Math.round(KEC_O.ph*96/25.4);
}
kecAtur('lanskap');

// Salin CSS halaman: aturan cetak diberlakukan, aturan khusus layar dibuang
function kecPrintCss(rules) {
  return Array.from(rules).map(rule=>{
    if(rule.type===CSSRule.MEDIA_RULE) {
      const media = rule.media.mediaText;
      if(/\bprint\b/.test(media)) return kecPrintCss(rule.cssRules);
      if(/\bscreen\b/.test(media)) return '';
      return '@media '+media+'{'+kecPrintCss(rule.cssRules)+'}';
    }
    if(rule.type===CSSRule.PAGE_RULE) return '';
    return rule.cssText;
  }).join('\n');
}
function kecDocument() {
  let css = '', links = '';
  for(const sheet of document.styleSheets) {
    if(sheet.ownerNode && sheet.ownerNode.id==='kecPrevStyle') continue;
    try { css += kecPrintCss(sheet.cssRules)+'\n'; }
    catch(error) { if(sheet.href) links += '<link rel="stylesheet" href="'+esc(sheet.href)+'">'; }
  }
  return '<!doctype html><html lang="id"><head><meta charset="utf-8"><base href="'+esc(document.baseURI)+'">'+links+
    '<style>'+css+'\nhtml,body{margin:0!important;padding:0!important;min-height:0!important;width:'+KEC_W+'px;background:#fff!important;zoom:1!important;overflow:hidden}'+
    '#kecSheet{box-sizing:border-box;width:'+KEC_O.isi+'mm;margin:0 auto;padding:0}#kecWrap{padding:'+KEC_O.m+'mm '+(KEC_O.pw-KEC_O.isi)/2+'mm}.ph-panel .empty-state{display:none!important}</style></head>'+
    '<body><div id="kecWrap"><div id="kecSheet">'+$('page').innerHTML+'</div></div></body></html>';
}
function kecStyle() {
  if($('kecPrevStyle')) return;
  const style = document.createElement('style');
  style.id = 'kecPrevStyle';
  style.textContent =
    '#kecPrevDlg[open]{display:flex;flex-direction:column;box-sizing:border-box;width:min(1100px,calc(100% - 20px));max-width:none;height:92dvh;max-height:92dvh;padding:0;border:0;border-radius:16px;overflow:hidden;background:#fff}'+
    '#kecPrevDlg::backdrop{background:#0b2119a8}'+
    '.kec-prev-head{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid var(--line)}'+
    '.kec-prev-head h2{margin:0;font-size:18px}.kec-prev-btns{display:flex;gap:8px}'+
    '.kec-prev-body{flex:1;min-height:0;overflow:auto;background:#dfe8e3;padding:12px}'+
    '.kec-prev-box{margin:0 auto;overflow:hidden;background:#fff;box-shadow:0 4px 18px #0004}'+
    '.kec-prev-box iframe{display:block;border:0;transform-origin:0 0;background:#fff}'+
    '@media screen and (max-width:900px){#kecPrevDlg[open]{height:calc(92dvh / var(--ui-zoom-hp));max-height:calc(92dvh / var(--ui-zoom-hp))}}'+
    '@media screen and (max-width:480px){.kec-prev-btns{width:100%}.kec-prev-btns button{flex:1}}'+
    '@media print{#kecPrevDlg{display:none!important}}';
  document.head.appendChild(style);
}
function kecFit() {
  const dlg = $('kecPrevDlg'); if(!dlg||!dlg.open) return;
  const body = dlg.querySelector('.kec-prev-body'), box = dlg.querySelector('.kec-prev-box'), frame = box.querySelector('iframe');
  const wrap = frame.contentDocument && frame.contentDocument.getElementById('kecWrap'); if(!wrap) return;
  const tinggi = Math.max(KEC_H, wrap.offsetHeight);
  const skala = Math.min(1, (body.clientWidth-24)/KEC_W);
  frame.style.width = KEC_W+'px';
  frame.style.height = tinggi+'px';
  frame.style.transform = 'scale('+skala+')';
  box.style.width = KEC_W*skala+'px';
  box.style.height = tinggi*skala+'px';
}
async function kecDownload(frame, nama, btn) {
  btn.disabled = true; btn.textContent = 'Menyiapkan…';
  const root = document.documentElement, zoom = root.style.zoom;
  try {
    const win = frame.contentWindow, doc = frame.contentDocument;
    // Pustaka dimuat di dalam bingkai pratinjau agar PDF memakai tata letak cetak
    if(!win.html2pdf) await new Promise((ok,gagal)=>{
      const sc = doc.createElement('script');
      sc.src = KEC_PDF_LIB; sc.onload = ok;
      sc.onerror = ()=>{sc.remove(); gagal(Error('Pustaka PDF gagal dimuat. Periksa koneksi internet.'));};
      doc.head.appendChild(sc);
    });
    root.style.zoom = '1'; // zoom tampilan HP membuat hasil PDF bergeser
    await win.html2pdf().set({
      margin:[KEC_O.m,KEC_O.m,KEC_O.m,KEC_O.m], filename:nama+'.pdf', image:{type:'jpeg',quality:.95},
      html2canvas:{scale:2,useCORS:true,scrollX:0,scrollY:0,windowWidth:KEC_W},
      jsPDF:{unit:'mm',format:'a4',orientation:KEC_O.fmt},
      pagebreak:{mode:['css','legacy'],avoid:['tr','.phf-sign','.report-totals','.report-signatures']}
    }).from(doc.getElementById('kecSheet')).save();
  } catch(error) {
    toast(error.message||'Unduhan gagal. Gunakan Cetak lalu Simpan sebagai PDF.','error');
  } finally {
    root.style.zoom = zoom;
    btn.disabled = false; btn.textContent = 'Unduh';
  }
}
// Pratinjau A4 mendatar (UPZ KEC dan UPZ DESA)
function kecOpenPreview(...bagian) { kecBukaPratinjau('lanskap',...bagian); }
// Pratinjau A4 tegak (Laporan BKU)
function kecOpenPreviewPotret(...bagian) { kecBukaPratinjau('potret',...bagian); }
function kecBukaPratinjau(orientasi, ...bagian) {
  if(typeof canPrint==='function' && !canPrint()) {toast('Cetak laporan hanya untuk admin. Silakan login.','error'); return;}
  kecAtur(orientasi);
  kecStyle();
  let dlg = $('kecPrevDlg');
  if(!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'kecPrevDlg'; dlg.setAttribute('aria-labelledby','kecPrevTitle');
    document.body.appendChild(dlg);
    addEventListener('resize',kecFit);
  }
  const nama = bagian.join(' - ').replace(/[\\/:*?"<>|]+/g,'-').trim();
  dlg.innerHTML = '<div class="kec-prev-head"><h2 id="kecPrevTitle">Pratinjau Cetak</h2><div class="kec-prev-btns">'+
    '<button type="button" data-a="cetak" disabled>Cetak</button><button type="button" class="secondary" data-a="unduh" disabled>Unduh</button>'+
    '<button type="button" class="secondary" data-a="tutup">Tutup</button></div></div>'+
    '<div class="kec-prev-body"><div class="kec-prev-box"><iframe title="Pratinjau cetak"></iframe></div></div>';
  const frame = dlg.querySelector('iframe');
  const cetak = dlg.querySelector('[data-a="cetak"]'), unduh = dlg.querySelector('[data-a="unduh"]');
  frame.onload = ()=>{cetak.disabled = unduh.disabled = false; kecFit();};
  // Dialog ditutup dulu, lalu halaman dicetak seperti sebelumnya (aman untuk Chrome di HP)
  cetak.onclick = ()=>{dlg.close(); printNamed(...bagian);};
  unduh.onclick = ()=>kecDownload(frame,nama,unduh);
  dlg.querySelector('[data-a="tutup"]').onclick = ()=>dlg.close();
  dlg.showModal();
  frame.srcdoc = kecDocument();
}
