(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const config = window.APP_CONFIG || {};
  const USERNAME_DOMAIN = config.USERNAME_DOMAIN || "alikhlaspokek.my.id";
  let client = null, isAdmin = false, toastTimer;

  function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
  }
  const rupiah = (value) => new Intl.NumberFormat("id-ID", {
    style: "currency", currency: "IDR", maximumFractionDigits: 0
  }).format(Number(value || 0));

  const formatDate = (value) => {
    if (!value) return "-";
    const date = new Date(`${value}T00:00:00`);
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit", month: "short", year: "numeric"
    }).format(date);
  };
  function loadImageAsPngDataUrl(url, maxDimension = 600) {
    if (!url) return Promise.resolve(null);
    return new Promise((resolve) => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext("2d");
          context.clearRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/png"));
        } catch (error) {
          console.warn("Logo tidak dapat dimasukkan ke PDF:", error);
          resolve(null);
        }
      };
      image.onerror = () => resolve(null);
      image.src = url;
    });
  }
  function startPdfJob(mode) {
    const job = { mode: mode === "print" ? "print" : "save", win: null, sent: false };
    if (job.mode === "print") {
      try {
        job.win = window.open("", "_blank");
        if (job.win) job.win.document.write('<!doctype html><meta charset="utf-8"><title>Menyiapkan cetak</title><p style="font:16px sans-serif;padding:24px">Menyiapkan dokumen untuk dicetak...</p>');
      } catch (err) { job.win = null; }
    }
    return job;
  }
  function endPdfJob(job) {
    if (job && job.win && !job.sent) { try { job.win.close(); } catch (err) { /* abaikan */ } }
  }
  function deliverPdf(doc, filename, job) {
    if (!job || job.mode !== "print") { doc.save(filename); return; }
    job.sent = true;
    try { doc.setProperties({ title: filename.replace(/\.pdf$/i, "") }); } catch (err) { /* abaikan */ }
    const keepMs = 5 * 60 * 1000;
    if (job.win && !job.win.closed) {
      doc.autoPrint();
      const url = URL.createObjectURL(doc.output("blob"));
      job.win.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), keepMs);
      return;
    }
    // Tab baru diblokir browser: cetak lewat frame tersembunyi.
    const url = URL.createObjectURL(doc.output("blob"));
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
    frame.onload = () => {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); }
      catch (err) { window.open(url, "_blank"); }
    };
    frame.src = url;
    document.body.appendChild(frame);
    setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, keepMs);
  }
  const toLoginEmail = (v) => {
    const s = String(v || "").trim().toLowerCase();
    return s && !s.includes("@") ? s + "@" + USERNAME_DOMAIN : s;
  };

  window.KAS_CTX = {
    get client() { return client; },
    get isAdmin() { return isAdmin; },
    profile: null,
    showToast, rupiah, loadImageAsPngDataUrl, startPdfJob, endPdfJob, deliverPdf
  };

  function showPage() {
    let page = location.hash.slice(1);
    const allowed = ["upz-perhimpunan", "upz-pendistribusian", "upz-laporan"].concat(isAdmin ? ["profil"] : []);
    if (!allowed.includes(page)) { page = allowed[0]; history.replaceState(null, "", "#" + page); }
    document.querySelectorAll("[data-page]").forEach((el) => { el.hidden = el.id !== page; });
    document.querySelectorAll("#appTabs a").forEach((a) => a.classList.toggle("active", a.hash === "#" + page));
    document.dispatchEvent(new CustomEvent("kas:page"));
  }

  async function setUser(user) {
    isAdmin = false;
    if (user) {
      const { data, error } = await client.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
      isAdmin = !error && Boolean(data);
      if (!isAdmin) { showToast(error ? "Gagal memeriksa akses admin." : "Akun ini bukan administrator."); await client.auth.signOut(); }
    }
    $("authBtn").textContent = isAdmin ? "Keluar" : "Login";
    $("kopTab").classList.toggle("hidden", !isAdmin);
    $("kopPanel").classList.toggle("hidden", !isAdmin);
    document.dispatchEvent(new CustomEvent("kas:auth"));
    showPage();
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!window.supabase) { showToast("Gagal memuat Supabase. Periksa internet."); return; }
    client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
    $("authBtn").addEventListener("click", () => isAdmin ? client.auth.signOut() : $("loginDialog").showModal());
    $("loginCloseBtn").addEventListener("click", () => $("loginDialog").close());
    $("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      $("loginMessage").textContent = "Memproses...";
      const { error } = await client.auth.signInWithPassword({ email: toLoginEmail($("loginEmail").value), password: $("loginPassword").value });
      $("loginMessage").textContent = error ? "Login gagal. Periksa username dan password." : "";
      if (!error) { $("loginForm").reset(); $("loginDialog").close(); }
    });
    window.addEventListener("hashchange", showPage);
    client.auth.onAuthStateChange((_e, session) => setTimeout(() => setUser(session?.user), 0));
    // Keluar otomatis setelah 10 menit tanpa aktivitas.
    let last = Date.now();
    ["pointerdown", "keydown", "scroll", "touchstart"].forEach((t) => window.addEventListener(t, () => {
      if (isAdmin && Date.now() - last > 600000) client.auth.signOut();
      last = Date.now();
    }, { passive: true }));
    setInterval(() => { if (isAdmin && Date.now() - last > 600000) client.auth.signOut(); }, 15000);
    window.lucide?.createIcons();
  });
})();
