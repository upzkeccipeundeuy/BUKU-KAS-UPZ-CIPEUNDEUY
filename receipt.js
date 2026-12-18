const receiptDate = new Intl.DateTimeFormat('id-ID',{day:'2-digit',month:'long',year:'numeric',timeZone:'UTC'});
const receiptAmount = new Intl.NumberFormat('id-ID',{maximumFractionDigits:2});
const units = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];

function numberWords(number) {
  if(number < 12n) return units[Number(number)];
  if(number < 20n) return numberWords(number-10n)+' belas';
  if(number < 100n) return (numberWords(number/10n)+' puluh '+numberWords(number%10n)).trim();
  if(number < 200n) return ('seratus '+numberWords(number-100n)).trim();
  if(number < 1000n) return (numberWords(number/100n)+' ratus '+numberWords(number%100n)).trim();
  if(number < 2000n) return ('seribu '+numberWords(number-1000n)).trim();
  for(const [scale,label] of [[1000000000000000n,'kuadriliun'],[1000000000000n,'triliun'],[1000000000n,'miliar'],[1000000n,'juta'],[1000n,'ribu']]) {
    if(number>=scale) return (numberWords(number/scale)+' '+label+' '+numberWords(number%scale)).trim();
  }
}

function receiptMoney(value) {
  const [whole,cents=''] = String(value).split('.');
  const rupiah = BigInt(whole);
  const sen = BigInt(cents.padEnd(2,'0'));
  const words = (numberWords(rupiah)||'nol')+' rupiah'+(sen?' '+numberWords(sen)+' sen':'');
  return {
    words:words[0].toUpperCase()+words.slice(1),
    digits:receiptAmount.format(rupiah)+(sen?','+String(sen).padStart(2,'0'):'')
  };
}

function receiptFileName(record) {
  const jenis=Number(record.debet)>0?'Pemasukan':'Pengeluaran';
  return ['Kwitansi '+jenis,record.kriteria,record.no_kwitansi||record.id]
    .map(t=>String(t==null?'':t).replace(/[\\/:*?"<>|]+/g,'-').replace(/\s+/g,' ').trim())
    .filter(Boolean).join(' - ');
}

async function receiptInstitution(preview) {
  if(preview) return demoProfile;
  const result=await api(profileEndpoint).catch(()=>[]);
  return result?.[0] || defaultProfile;
}

function receiptSaveBlob(blob,fileName) {
  const href=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=href;
  link.download=fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(href),30000);
}

// Cetak gambar kwitansi. Di HP Chrome mencetak SELURUH halaman induk jika print() dipanggil dari iframe,
// jadi di HP kwitansi dicetak dari tab sendiri; di komputer cukup lewat iframe tersembunyi.
async function receiptPrintImage(href,title) {
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.userAgentData&&navigator.userAgentData.mobile);
  if(mobile) {
    const tab=window.open('','_blank');
    if(!tab) return false;
    tab.document.open();
    tab.document.write('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title>'+
      '<style>@page{size:A4 portrait;margin:0}html,body{margin:0;padding:0;background:#fff}'+
      'img{display:block;width:100%;height:auto}@media print{img{display:block;margin:5mm auto 0;width:200mm;height:auto;max-height:96mm;object-fit:contain;object-position:top}}</style></head><body><img alt="Kwitansi"></body></html>');
    tab.document.close();
    const timg=tab.document.querySelector('img');
    await new Promise((resolve,reject)=>{timg.onload=resolve;timg.onerror=()=>reject(Error('Gambar kwitansi tidak dapat dimuat.'));timg.src=href;});
    tab.focus();
    tab.print();
    return true;
  }
  const frame=document.createElement('iframe');
  frame.setAttribute('aria-hidden','true');
  frame.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.append(frame);
  const doc=frame.contentDocument;
  doc.open();
  doc.write('<!doctype html><html><head><meta charset="utf-8"><title>'+title+'</title>'+
    '<style>@page{size:A4 portrait;margin:0}html,body{margin:0;padding:0;background:#fff;width:210mm;height:297mm;overflow:hidden}'+
    'img{display:block;margin:5mm auto 0;width:200mm;height:auto;max-height:96mm;object-fit:contain;object-position:top}</style></head><body><img alt="Kwitansi"></body></html>');
  doc.close();
  const img=doc.querySelector('img');
  await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Gambar kwitansi tidak dapat dimuat.'));img.src=href;});
  const oldTitle=document.title;
  document.title=title;
  const cleanup=()=>{document.title=oldTitle;frame.remove();};
  frame.contentWindow.addEventListener('afterprint',cleanup);
  setTimeout(cleanup,120000);
  frame.contentWindow.focus();
  frame.contentWindow.print();
  return true;
}

// Tombol "Kwitansi": jendela pratinjau dengan tombol Cetak, Unduh, dan Bagikan
async function openReceiptPreview(record, button) {
  if(!canPrint()) {toast('Kwitansi hanya bisa dicetak admin kecamatan.','error'); return;}
  const preview = simulated;
  const login = session;
  button.disabled=true;
  try {
    const institution=await receiptInstitution(preview);
    if(!admin() || simulated!==preview || session!==login) return;
    const image=await buildReceipt(record,institution,true);
    if(!admin() || simulated!==preview || session!==login) return;
    const title=receiptFileName(record);
    const href=URL.createObjectURL(image);
    let pdf=null;
    const getPdf=async()=>pdf||(pdf=await buildReceipt(record,institution));
    let dlg=document.getElementById('kwPrevDlg');
    if(dlg) dlg.remove();
    dlg=document.createElement('dialog');
    dlg.id='kwPrevDlg';
    dlg.className='no-print';
    dlg.setAttribute('aria-labelledby','kwPrevTitle');
    dlg.innerHTML='<div class="kw-prev-head"><h2 id="kwPrevTitle">Kwitansi</h2><div class="kw-prev-btns">'+
      '<button type="button" data-a="cetak">Cetak</button><button type="button" class="secondary" data-a="unduh">Unduh</button>'+
      '<button type="button" class="secondary" data-a="bagikan">Bagikan</button><button type="button" class="secondary" data-a="tutup">Tutup</button></div></div>'+
      '<div class="kw-prev-body"><img alt="Pratinjau kwitansi"></div>';
    dlg.querySelector('img').src=href;
    document.body.append(dlg);
    const run=async(btn,job)=>{
      btn.disabled=true;
      try {await job();}
      catch(error) {if(error&&error.name!=='AbortError') toast(error.message||'Gagal memproses kwitansi.','error');}
      finally {btn.disabled=false;}
    };
    dlg.querySelector('[data-a="cetak"]').onclick=e=>run(e.currentTarget,async()=>{
      const ok=await receiptPrintImage(href,title);
      if(!ok) {receiptSaveBlob(await getPdf(),title+'.pdf'); toast('Tab cetak diblokir browser, kwitansi diunduh sebagai PDF.');}
    });
    dlg.querySelector('[data-a="unduh"]').onclick=e=>run(e.currentTarget,async()=>receiptSaveBlob(await getPdf(),title+'.pdf'));
    dlg.querySelector('[data-a="bagikan"]').onclick=e=>run(e.currentTarget,async()=>{
      const file=new File([await getPdf()],title+'.pdf',{type:'application/pdf'});
      if(navigator.canShare&&navigator.canShare({files:[file]})) {
        await navigator.share({files:[file],title:title});
      } else {
        receiptSaveBlob(file,title+'.pdf');
        toast('Peramban ini belum mendukung berbagi file, kwitansi diunduh sebagai PDF.');
      }
    });
    dlg.querySelector('[data-a="tutup"]').onclick=()=>dlg.close();
    dlg.addEventListener('close',()=>{URL.revokeObjectURL(href);dlg.remove();});
    dlg.showModal();
  } catch(error) {
    alert('Kwitansi gagal dibuat. '+error.message);
  } finally {button.disabled=false;}
}

async function buildReceipt(record, institution, asImage) {
  const info=institution.identitas;
  const incoming=Number(record.debet)>0;
  const value=receiptMoney(incoming?record.debet:record.kredit);
  const defaultName=!info.nama || info.nama===defaultProfile.identitas.nama;
  const name=defaultName?'UNIT PENGUMPUL ZAKAT (UPZ)\nKECAMATAN CIPEUNDEUY':info.nama.toUpperCase();
  const officer=role=>findOfficer(institution.pengurus,role)?.nama;
  const party=record.penerima || '—';
  const date=receiptDate.format(new Date(record.tanggal+'T00:00:00Z'));
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  const width=1000;
  const left=30, right=970, valueX=290;

  function lines(text,maxWidth,font) {
    ctx.font=font;
    const output=[];
    const wrap=part=>{
      let line='';
      for(const word of part.split(/\s+/).filter(Boolean)) {
        const next=line?line+' '+word:word;
        if(ctx.measureText(next).width<=maxWidth) {line=next;continue;}
        if(line) output.push(line);
        line='';
        for(const character of word) {
          if(ctx.measureText(line+character).width>maxWidth && line) {output.push(line);line='';}
          line+=character;
        }
      }
      output.push(line);
    };
    String(text).split(/\r?\n/).forEach(wrap);
    return output;
  }
  const bodyFont='16px Arial';
  const italicFont='italic 16px Arial';
  const titleFont='bold 27px Arial';
  const subFont='italic 15px Arial';
  const logoSource=profileImage(info.foto);
  let logo;
  if(logoSource) {
    const image=new Image();
    image.src=logoSource;
    await image.decode().then(()=>{logo=image;}).catch(()=>{});
  }
  const headerCenter=logo?590:500;
  const headerWidth=logo?720:900;
  const nameLines=lines(name,headerWidth,titleFont);
  const addressLines=info.alamat?lines(info.alamat,headerWidth,subFont):[];
  const headerEnd=Math.max(106,26+nameLines.length*31+addressLines.length*19+14);
  const details=[
    ['Nomor Bukti',record.no_kwitansi || '—'],
    ['Sudah Terima Dari',incoming?party:(defaultName?'UPZ KECAMATAN CIPEUNDEUY':info.nama)],
    ['Terbilang',value.words,'box',italicFont],
    [incoming?'Uraian Penerimaan':'Untuk Pembayaran',record.uraian || '—','box'],
    ['Sejumlah','Rp '+value.digits,'amount','bold italic 16px Arial']
  ].map(([label,text,style,font=bodyFont])=>({label,style,font,rows:lines(text,style==='amount'?300:right-valueX-25,font)}));
  const detailsEnd=headerEnd+44+details.reduce((height,field)=>height+Math.max(31,field.rows.length*20+11),0)+6;
  const signatures=[
    ['Menyetujui','Ketua UPZ',officer('ketua')],
    [incoming?'Penerima Dana':'Lunas Bayar','Bendahara UPZ',officer('bendahara')],
    ['Cipeundeuy, '+date,incoming?'Yang Menyerahkan':'Yang Menerima',party==='—'?'':party]
  ].map(([top,role,person])=>({top,role,name:lines(person||'',250,'bold 16px Arial')}));
  const signatureHeight=102+Math.max(...signatures.map(s=>s.name.length))*19+20;
  // A4 dibagi 3 = 210 x 99 mm -> rasio 1000 : 471
  const height=Math.max(471,detailsEnd+signatureHeight);
  canvas.width=width*2;
  canvas.height=height*2;
  ctx.scale(2,2);
  ctx.fillStyle='white';
  ctx.fillRect(0,0,width,height);
  ctx.fillStyle='black';
  ctx.strokeStyle='black';
  ctx.lineWidth=2;
  ctx.textBaseline='top';
  ctx.strokeRect(10,10,width-20,height-20);

  function textRows(values,x,y,font,align='left',spacing=20) {
    ctx.font=font;
    ctx.textAlign=align;
    values.forEach((text,i)=>ctx.fillText(text,x,y+i*spacing));
  }
  function separator(y) {ctx.beginPath();ctx.moveTo(10,y);ctx.lineTo(width-10,y);ctx.stroke();}
  if(logo) {
    const scale=Math.min(130/logo.width,80/logo.height);
    ctx.drawImage(logo,110-logo.width*scale/2,24,logo.width*scale,logo.height*scale);
  }
  textRows(nameLines,headerCenter,26,titleFont,'center',31);
  textRows(addressLines,headerCenter,28+nameLines.length*31,subFont,'center',19);
  separator(headerEnd);
  textRows([incoming?'KWITANSI PENERIMAAN':'KWITANSI PEMBAYARAN'],500,headerEnd+8,'bold 24px Arial','center');
  let y=headerEnd+44;
  for(const field of details) {
    textRows([field.label],left,y+6,bodyFont);
    textRows([':'],valueX-16,y+6,bodyFont);
    const rowHeight=Math.max(31,field.rows.length*20+11);
    if(field.style) {
      const boxWidth=field.style==='amount'?320:right-valueX;
      if(field.style==='amount') {
        ctx.fillStyle='#e3e3e3';
        ctx.fillRect(valueX,y,boxWidth,rowHeight-5);
        ctx.fillStyle='black';
      }
      ctx.lineWidth=1.3;
      ctx.strokeRect(valueX,y,boxWidth,rowHeight-5);
    }
    textRows(field.rows,valueX+10,y+6,field.font);
    y+=rowHeight;
  }
  separator(detailsEnd);
  signatures.forEach((signature,i)=>{
    const x=[170,500,830][i];
    textRows([signature.top,signature.role],x,detailsEnd+10,bodyFont,'center');
    ctx.beginPath();ctx.moveTo(x-100,detailsEnd+98);ctx.lineTo(x+100,detailsEnd+98);ctx.stroke();
    textRows(signature.name,x,detailsEnd+102,'bold 16px Arial','center',19);
  });
  const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.94));
  if(!jpeg) throw Error('Gambar kwitansi tidak dapat dibuat.');
  if(asImage) return jpeg;
  return receiptPdf(new Uint8Array(await jpeg.arrayBuffer()),canvas.width,canvas.height);
}

function receiptPdf(image,width,height) {
  const encoder=new TextEncoder();
  const parts=[];
  const offsets=[0];
  let length=0;
  function add(content) {
    const bytes=typeof content==='string'?encoder.encode(content):content;
    parts.push(bytes);
    length+=bytes.length;
  }
  function object(...content) {
    offsets.push(length);
    add(offsets.length-1+' 0 obj\n');
    content.forEach(add);
    add('\nendobj\n');
  }
  const scale=Math.min(595/width,281/height);
  const w=(width*scale).toFixed(3), h=(height*scale).toFixed(3);
  const draw='q '+w+' 0 0 '+h+' '+((595-w)/2).toFixed(3)+' '+((281-h)/2).toFixed(3)+' cm /Receipt Do Q\n';
  add('%PDF-1.4\n');
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 281] /Resources << /XObject << /Receipt 4 0 R >> >> /Contents 5 0 R >>');
  object('<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+
    ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.length+' >>\nstream\n',image,'\nendstream');
  object('<< /Length '+draw.length+' >>\nstream\n',draw,'endstream');
  const start=length;
  add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  offsets.slice(1).forEach(offset=>add(String(offset).padStart(10,'0')+' 00000 n \n'));
  add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}
