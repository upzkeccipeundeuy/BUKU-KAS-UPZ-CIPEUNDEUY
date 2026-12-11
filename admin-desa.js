/* ---------- Akun Admin Desa: dibuat dan dikelola oleh admin kecamatan ----------
   Tiap akun tertaut ke SATU UPZ desa (tabel upz_desa_admin) dan hanya dapat mengelola desa itu.
   Pembuatan akun, reset kata sandi, dan penghapusan berjalan lewat fungsi RPC di Supabase
   (setup-admin-upz-desa-supabase.sql) yang hanya mau dijalankan oleh admin kecamatan. */
const AD_SQL = 'setup-admin-upz-desa-supabase.sql';
const AD = {rows:[],loading:false,failure:'',gen:0};
let adDemoSeq = 1;

/* Nama pengguna kustom: Supabase mewajibkan format email, jadi nama dipetakan ke email internal. */
const AD_DOMAIN = 'upzcipeundeuy.my.id';
const adToEmail = v => { v = String(v||'').trim().toLowerCase(); return v && !v.includes('@') ? v+'@'+AD_DOMAIN : v; };
const adUser = e => String(e||'').toLowerCase().endsWith('@'+AD_DOMAIN) ? String(e).slice(0,-(AD_DOMAIN.length+1)) : e;
const adRpc = (name, body) => api('/rest/v1/rpc/'+name,{method:'POST',body,token:session?.access_token});
const adDate = v => v ? new Date(v).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}) : '—';
const adMsg = m => /could not find the function|schema cache|does not exist/i.test(m||'')
  ? 'Fitur admin desa belum aktif di database. Jalankan '+AD_SQL+' di Supabase SQL Editor.'
  : /row-level security|permission denied|Akses ditolak/i.test(m||'') ? 'Akses ditolak. Hanya admin kecamatan yang dapat mengelola akun.' : m;

async function loadAd() {
  if(!admin()) return;
  const stamp = ++AD.gen;
  AD.loading = true; AD.failure = ''; render();
  let rows = [], failure = '';
  try {
    rows = simulated ? [...(AD.demo||[])] : await adRpc('admin_desa_daftar',{});
  } catch(error) {failure = adMsg(error.message);}
  if(stamp!==AD.gen) return;
  AD.rows = rows || []; AD.failure = failure; AD.loading = false; render();
}

/* Kata sandi acak 12 karakter tanpa huruf yang mirip (0/O, 1/l/I) */
function adGenPassword() {
  const set = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const buf = new Uint32Array(12); crypto.getRandomValues(buf);
  return Array.from(buf,n=>set[n%set.length]).join('');
}

function adPage() {
  const head = '<div class="ph-heading"><p class="crumb">UPZ DESA / Akun Admin Desa</p><h1>Akun Admin Desa</h1>'+
    '<p class="muted">Buat akun login untuk pengurus UPZ desa. Setiap akun hanya dapat mengelola UPZ desa yang ditautkan padanya (data desa, perhimpunan, pendistribusian, dan rekap), dan tidak dapat membuka desa lain.</p></div>';
  if(!admin()) return '<section class="panel ud-panel">'+udTabs()+head+emptyState('Khusus admin kecamatan','Halaman ini hanya untuk admin kecamatan.')+'</section>';
  let content;
  if(AD.loading) content = skeletonRows(4);
  else if(AD.failure) content = '<p class="empty" role="alert">Daftar akun gagal dimuat. '+esc(AD.failure)+'</p>';
  else if(!AD.rows.length) content = emptyState('Belum ada akun admin desa','Klik “Buat Akun Admin Desa” untuk membuat akun pertama.');
  else {
    content = '<div class="scroll"><table class="ph-table"><thead><tr><th>No</th><th>Desa/Kelurahan</th><th>Nama pengguna (untuk login)</th><th>Dibuat</th><th>Login terakhir</th><th class="no-print">Aksi</th></tr></thead><tbody>'+
      AD.rows.map((r,i)=>'<tr><td>'+(i+1)+'</td><td class="ph-name"><strong>'+esc(r.nama_desa)+'</strong></td><td>'+esc(adUser(r.email))+'</td><td>'+adDate(r.dibuat)+'</td><td>'+(r.login_terakhir?adDate(r.login_terakhir):'Belum pernah')+'</td>'+
        '<td class="no-print ph-actions"><button type="button" class="secondary" data-ad="reset:'+esc(r.user_id)+'">Reset kata sandi</button> <button type="button" class="danger" data-ad="del:'+esc(r.user_id)+'">Hapus</button></td></tr>').join('')+
      '</tbody></table></div>';
  }
  // desa yang belum punya akun
  let belum = '';
  if(!AD.loading && !AD.failure && UD.desa.length) {
    const punya = new Set(AD.rows.map(r=>String(r.upz_desa_id)));
    const kosong = UD.desa.filter(d=>!punya.has(String(d.id))).map(d=>d.nama_desa);
    if(kosong.length) belum = '<p class="muted ad-belum">Belum punya akun: '+kosong.map(esc).join(', ')+'.</p>';
  }
  return '<section class="panel ud-panel ad-panel">'+udTabs()+head+
    '<div class="toolbar no-print"><span class="ph-tools"><button type="button" data-ad="add" '+(UD.desa.length?'':'disabled')+'>Buat Akun Admin Desa</button></span></div>'+belum+content+'</section>';
}

/* Dialog: kata sandi yang baru dibuat hanya ditampilkan sekali */
function adShowCredential(title, email, password, desaNama) {
  const d = $('modal');
  d.innerHTML = '<h2>'+esc(title)+'</h2><p class="muted">Catat dan berikan data berikut kepada pengurus UPZ desa. <strong>Kata sandi tidak dapat dilihat lagi</strong> setelah jendela ini ditutup (bisa direset kapan saja).</p>'+
    '<dl class="ad-cred"><dt>Desa/Kelurahan</dt><dd>'+esc(desaNama)+'</dd><dt>Nama pengguna</dt><dd>'+esc(adUser(email))+'</dd><dt>Kata sandi</dt><dd><code id="adPw"></code></dd></dl>'+
    '<div class="toolbar"><button type="button" id="adCopy">Salin nama pengguna &amp; kata sandi</button><button type="button" class="secondary" id="adClose">Selesai</button></div>';
  $('adPw').textContent = password;
  $('adClose').onclick = () => d.close();
  $('adCopy').onclick = async () => {
    const text = 'Login Admin UPZ Desa '+desaNama+'\nNama pengguna: '+adUser(email)+'\nKata sandi: '+password;
    try {await navigator.clipboard.writeText(text); toast('Tersalin.');} catch {toast('Tidak dapat menyalin otomatis. Salin secara manual.','error');}
  };
  if(!d.open) d.showModal();
}

function adCreateDialog() {
  if(!admin() || !UD.desa.length) return;
  const d = $('modal');
  d.innerHTML = '<h2>Buat Akun Admin Desa</h2><form id="adForm" autocomplete="off">'+
    '<label>UPZ Desa/Kelurahan<select name="desa" required>'+UD.desa.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.nama_desa)+'</option>').join('')+'</select></label>'+
    '<label>Nama pengguna (untuk login)<input name="email" maxlength="60" required autocomplete="off" autocapitalize="none" spellcheck="false" pattern="[A-Za-z0-9._@\-]{3,60}" title="3-60 karakter: huruf, angka, titik, garis bawah, strip" placeholder="contoh: cimayasari"></label>'+
    '<label class="ad-pw-row">Kata sandi<span><input type="text" name="password" id="adPwInput" minlength="8" maxlength="72" required autocomplete="new-password" spellcheck="false"><button type="button" class="secondary" id="adGen">Buat acak</button></span></label>'+
    '<label class="ad-check"><input type="checkbox" name="tautkan" id="adLink"> Akun ini sudah dibuat di dashboard Supabase — hanya tautkan ke desa (isi nama pengguna atau emailnya)</label>'+
    '<div id="udError" role="alert"></div><div class="toolbar"><button>Buat Akun</button><button type="button" class="secondary" id="adCancel">Batal</button></div></form>';
  const pw = $('adPwInput'); pw.value = adGenPassword();
  $('adGen').onclick = () => {pw.value = adGenPassword();};
  $('adLink').onchange = e => {pw.disabled = e.target.checked; pw.required = !e.target.checked; $('adGen').disabled = e.target.checked;};
  $('adCancel').onclick = () => d.close();
  $('adForm').onsubmit = async event => {
    event.preventDefault();
    const f = Object.fromEntries(new FormData(event.currentTarget));
    const email = adToEmail(f.email), tautkan = !!f.tautkan;
    const desa = UD.desa.find(x=>String(x.id)===String(f.desa));
    const buttons = [...$('adForm').querySelectorAll('button')]; buttons.forEach(b=>b.disabled=true);
    try {
      if(!desa) throw Error('Pilih UPZ desa.');
      if(simulated) {
        if((AD.demo||[]).some(r=>r.email===email)) throw Error('Nama pengguna sudah dipakai.');
        (AD.demo = AD.demo||[]).push({user_id:'demo-'+(adDemoSeq++),email,upz_desa_id:String(desa.id),nama_desa:desa.nama_desa,dibuat:new Date().toISOString(),login_terakhir:null});
      } else if(tautkan) await adRpc('admin_desa_tautkan',{p_email:email,p_desa_id:String(desa.id)});
      else await adRpc('admin_desa_buat',{p_email:email,p_password:f.password,p_desa_id:String(desa.id)});
      if(tautkan) {d.close(); toast('Akun berhasil ditautkan ke '+desa.nama_desa+'.');}
      else adShowCredential('Akun berhasil dibuat',email,f.password,desa.nama_desa);
      loadAd();
    } catch(error) {
      $('udError').textContent = adMsg(error.message);
      buttons.forEach(b=>b.disabled=false); if(tautkan) $('adGen').disabled = true;
    }
  };
  d.showModal();
}

function adResetDialog(row) {
  const d = $('modal');
  d.innerHTML = '<h2>Reset kata sandi</h2><p class="muted">Akun <strong></strong> — '+esc(row.nama_desa)+'. Sesi yang sedang aktif akan dikeluarkan.</p>'+
    '<form id="adForm" autocomplete="off"><label class="ad-pw-row">Kata sandi baru<span><input type="text" id="adPwInput" minlength="8" maxlength="72" required autocomplete="new-password" spellcheck="false"><button type="button" class="secondary" id="adGen">Buat acak</button></span></label>'+
    '<div id="udError" role="alert"></div><div class="toolbar"><button>Simpan</button><button type="button" class="secondary" id="adCancel">Batal</button></div></form>';
  d.querySelector('strong').textContent = adUser(row.email);
  const pw = $('adPwInput'); pw.value = adGenPassword();
  $('adGen').onclick = () => {pw.value = adGenPassword();};
  $('adCancel').onclick = () => d.close();
  $('adForm').onsubmit = async event => {
    event.preventDefault();
    const buttons = [...$('adForm').querySelectorAll('button')]; buttons.forEach(b=>b.disabled=true);
    try {
      if(!simulated) await adRpc('admin_desa_reset_password',{p_user_id:row.user_id,p_password:pw.value});
      adShowCredential('Kata sandi diperbarui',row.email,pw.value,row.nama_desa);
    } catch(error) {$('udError').textContent = adMsg(error.message); buttons.forEach(b=>b.disabled=false);}
  };
  d.showModal();
}

async function adRemove(row) {
  if(!await confirmDialog('Hapus akun '+adUser(row.email)+'?','Akun login admin '+row.nama_desa+' akan dihapus dan tidak bisa masuk lagi. Data desa tidak ikut terhapus.')) return;
  try {
    if(simulated) AD.demo = (AD.demo||[]).filter(r=>r.user_id!==row.user_id);
    else await adRpc('admin_desa_hapus',{p_user_id:row.user_id});
    await loadAd();
    toast('Akun berhasil dihapus.');
  } catch(error) {toast('Akun gagal dihapus. '+adMsg(error.message),'error');}
}

function bindAd() {
  document.querySelectorAll('[data-ad]').forEach(b=>b.addEventListener('click',()=>{
    if(!admin()) return;
    const [action,id] = b.dataset.ad.split(':');
    if(action==='add') return adCreateDialog();
    const row = AD.rows.find(r=>String(r.user_id)===id);
    if(!row) return;
    if(action==='reset') adResetDialog(row); else if(action==='del') adRemove(row);
  }));
}
