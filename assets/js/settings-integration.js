
(() => {
  "use strict";

  const cfg = window.SUPABASE_CONFIG;
  if (!window.supabase || !cfg) {
    console.error("Supabase SDK/config tidak ditemukan.");
    return;
  }

 const db = window.SPS_CORE.db;
  const $ = (s, r = document) => r.querySelector(s);

  let ctx = null;
  let institution = null;
  let settings = null;
  let busy = false;

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  }[c]));

  function toast(message, type = "success") {
    const region = $("#toastRegion");
    if (!region) return alert(message);

    const el = document.createElement("div");
    el.className = "toast " + type;
    el.textContent = message;
    region.append(el);
    setTimeout(() => el.remove(), 3500);
  }

  async function getContext() {
    const { data: userData, error: userError } = await db.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error("Sesi login tidak ditemukan.");

    const { data: memberships, error } = await db
      .from("memberships")
      .select("institution_id,role,is_active")
      .eq("user_id", userData.user.id)
      .eq("is_active", true)
      .limit(2);

    if (error) throw error;
    if (!memberships?.length) {
      throw new Error("Keanggotaan lembaga aktif tidak ditemukan.");
    }
    if (memberships.length > 1) {
      throw new Error("Akun memiliki lebih dari satu lembaga aktif.");
    }

    ctx = {
      userId: userData.user.id,
      institutionId: memberships[0].institution_id,
      role: memberships[0].role
    };

    return ctx;
  }

  function heading() {
    return `
      <div class="page-heading">
        <div>
          <span class="eyebrow muted">KONFIGURASI LEMBAGA</span>
          <h1>Pengaturan Identitas</h1>
          <p>Kelola informasi pondok dan informasi pembayaran yang digunakan aplikasi.</p>
        </div>
      </div>
    `;
  }

  function loadingPage() {
    $("#pageContent").innerHTML = heading() + `
      <section class="panel set-state">
        <span class="set-spinner"></span>
        <b>Memuat pengaturan lembaga...</b>
        <small>Mengambil informasi dari database.</small>
      </section>
    `;
  }

  function errorPage(message) {
    $("#pageContent").innerHTML = heading() + `
      <section class="panel set-state set-error">
        <b>Pengaturan belum dapat dimuat</b>
        <p>${esc(message)}</p>
        <button class="btn btn-primary" data-settings-retry>Coba lagi</button>
      </section>
    `;
  }

  function render() {
    const readOnly = ctx.role !== "admin";

    $("#pageContent").innerHTML = heading() + `
      ${readOnly ? `
        <div class="notice warn">
          Halaman ini hanya dapat diubah oleh Admin.
          Kamu hanya dapat melihat informasi lembaga.
        </div>
      ` : `
        <div class="notice">
          Perubahan di halaman ini akan tersimpan pada database lembaga.
          Pastikan informasi yang dimasukkan sudah benar.
        </div>
      `}

      <form id="institutionSettingsForm">
        <section class="panel set-panel">
          <div class="set-section-head">
            <div>
              <span class="set-section-icon">▣</span>
              <h2>Identitas pondok</h2>
              <p>Informasi dasar lembaga yang ditampilkan di aplikasi.</p>
            </div>
          </div>

          <div class="set-grid">
            <label class="set-field set-full">
              <span>Nama lembaga *</span>
              <input name="name" required maxlength="160"
                value="${esc(institution.name)}"
                ${readOnly ? "disabled" : ""}>
            </label>

            <label class="set-field set-full">
              <span>Alamat lembaga</span>
              <textarea name="address" maxlength="500"
                ${readOnly ? "disabled" : ""}
                placeholder="Masukkan alamat lengkap pondok">${esc(institution.address || "")}</textarea>
            </label>

            <label class="set-field">
              <span>Nomor telepon lembaga</span>
              <input name="phone" maxlength="30" inputmode="tel"
                value="${esc(institution.phone || "")}"
                ${readOnly ? "disabled" : ""}
                placeholder="Contoh: 08xxxxxxxxxx">
            </label>

            <label class="set-field">
              <span>Kode lembaga</span>
              <input name="institution_code" maxlength="50"
                value="${esc(settings?.institution_code || "")}"
                ${readOnly ? "disabled" : ""}
                placeholder="Opsional">
            </label>
          </div>
        </section>

        <section class="panel set-panel">
          <div class="set-section-head">
            <div>
              <span class="set-section-icon gold">↗</span>
              <h2>Informasi pembayaran transfer</h2>
              <p>Informasi rekening yang dapat digunakan wali santri untuk transfer.</p>
            </div>
          </div>

          <div class="set-grid">
            <label class="set-field">
              <span>Nama bank</span>
              <input name="bank_name" maxlength="100"
                value="${esc(settings?.bank_name || "")}"
                ${readOnly ? "disabled" : ""}
                placeholder="Contoh: BSI">
            </label>

            <label class="set-field">
              <span>Nama pemilik rekening</span>
              <input name="bank_account_holder" maxlength="160"
                value="${esc(settings?.bank_account_holder || "")}"
                ${readOnly ? "disabled" : ""}
                placeholder="Nama pemilik rekening">
            </label>

            <label class="set-field set-full">
              <span>Nomor rekening</span>
              <input name="bank_account_number" maxlength="50"
                inputmode="numeric"
                value="${esc(settings?.bank_account_number || "")}"
                ${readOnly ? "disabled" : ""}
                placeholder="Nomor rekening pondok">
            </label>
          </div>
        </section>

        <section class="panel set-panel">
          <div class="set-section-head">
            <div>
              <span class="set-section-icon">▤</span>
              <h2>Nomor kuitansi</h2>
              <p>Atur awalan nomor transaksi yang digunakan pada kuitansi.</p>
            </div>
          </div>

          <div class="set-grid">
            <label class="set-field">
              <span>Prefix kuitansi</span>
              <input name="receipt_prefix" required maxlength="12"
                pattern="[A-Za-z0-9_-]+"
                value="${esc(settings?.receipt_prefix || "SPP")}"
                ${readOnly ? "disabled" : ""}
                placeholder="SPP">
              <small>Gunakan huruf, angka, garis bawah, atau tanda hubung.</small>
            </label>
          </div>
        </section>

        ${readOnly ? "" : `
          <div class="set-save-row">
            <span class="set-save-note">Pastikan data sudah benar sebelum menyimpan.</span>
            <button class="btn btn-primary" type="submit" id="settingsSaveButton">
              Simpan pengaturan
            </button>
          </div>
        `}
      </form>

      <div class="set-updated">
        Terakhir diperbarui:
        ${settings?.updated_at
          ? esc(new Date(settings.updated_at).toLocaleString("id-ID"))
          : "Belum tersedia"}
      </div>
    `;

    document.querySelectorAll("#mainNav [data-page]").forEach(el => {
      el.classList.toggle("active", el.dataset.page === "settings");
    });

    const breadcrumb = $("#breadcrumbPage");
    if (breadcrumb) breadcrumb.textContent = "Pengaturan Identitas";

    $("#institutionName").textContent = institution.name || "Lembaga";
  }

  async function load() {
    loadingPage();

    try {
      await getContext();

      if (ctx.role !== "admin") {
        throw new Error("Akses ditolak. Hanya Admin yang dapat membuka pengaturan.");
      }

      const { data: inst, error: instError } = await db
        .from("institutions")
        .select("id,name,address,phone")
        .eq("id", ctx.institutionId)
        .single();

      if (instError) throw instError;

      const { data: setting, error: settingError } = await db
        .from("institution_settings")
        .select("id,institution_id,institution_code,bank_name,bank_account_number,bank_account_holder,receipt_prefix,updated_at")
        .eq("institution_id", ctx.institutionId)
        .maybeSingle();

      if (settingError) throw settingError;

      institution = inst;
      settings = setting;
      render();

    } catch (error) {
      console.error("Pengaturan lembaga:", error);
      errorPage(error.message || "Terjadi kesalahan saat memuat pengaturan.");
    }
  }

  async function save(form) {
    if (busy) return;

    if (ctx?.role !== "admin") {
      toast("Hanya Admin yang dapat mengubah pengaturan.", "error");
      return;
    }

    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();

    if (!name) {
      toast("Nama lembaga wajib diisi.", "error");
      return;
    }

    const prefix = String(data.get("receipt_prefix") || "").trim();
    if (!/^[A-Za-z0-9_-]{1,12}$/.test(prefix)) {
      toast("Prefix kuitansi maksimal 12 karakter dan hanya boleh berisi huruf, angka, _ atau -.", "error");
      return;
    }

    const institutionPayload = {
      name,
      address: String(data.get("address") || "").trim() || null,
      phone: String(data.get("phone") || "").trim() || null
    };

    const settingsPayload = {
      institution_id: ctx.institutionId,
      institution_code: String(data.get("institution_code") || "").trim() || null,
      bank_name: String(data.get("bank_name") || "").trim() || null,
      bank_account_holder: String(data.get("bank_account_holder") || "").trim() || null,
      bank_account_number: String(data.get("bank_account_number") || "").trim() || null,
      receipt_prefix: prefix,
      updated_at: new Date().toISOString()
    };

    busy = true;
    const button = $("#settingsSaveButton");
    if (button) {
      button.disabled = true;
      button.textContent = "Menyimpan...";
    }

    try {
      const { error: settingsError } = await db
        .from("institution_settings")
        .upsert(settingsPayload, { onConflict: "institution_id" });

      if (settingsError) {
        throw new Error("Pengaturan rekening/kuitansi gagal disimpan: " + settingsError.message);
      }

      const { data: updatedInstitution, error: institutionError } = await db
        .from("institutions")
        .update(institutionPayload)
        .eq("id", ctx.institutionId)
        .select("id")
        .maybeSingle();

      if (institutionError) {
        throw new Error("Pengaturan rekening/kuitansi tersimpan, tetapi identitas pondok gagal diperbarui: " + institutionError.message);
      }

      if (!updatedInstitution) {
        throw new Error("Identitas pondok tidak berubah. Periksa hak akses Admin.");
      }

      toast("Pengaturan lembaga berhasil disimpan.");
      await load();

    } catch (error) {
      console.error("Simpan pengaturan:", error);
      toast(error.message || "Pengaturan gagal disimpan.", "error");

    } finally {
      busy = false;
      const currentButton = $("#settingsSaveButton");
      if (currentButton) {
        currentButton.disabled = false;
        currentButton.textContent = "Simpan pengaturan";
      }
    }
  }

  document.addEventListener("click", e => {
    const nav = e.target.closest('#mainNav [data-page="settings"]');
    if (nav) {
      e.preventDefault();
      e.stopImmediatePropagation();
      load();
      $("#sidebar")?.classList.remove("open");
      $(".mobile-overlay")?.classList.remove("active");
      return;
    }

    if (e.target.closest("[data-settings-retry]")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      load();
    }
  }, true);

  document.addEventListener("submit", e => {
    if (e.target.id !== "institutionSettingsForm") return;
    e.preventDefault();
    e.stopImmediatePropagation();
    save(e.target);
  }, true);

  db.auth.onAuthStateChange(() => {
    ctx = null;
    institution = null;
    settings = null;
  });
document.addEventListener("sps:restore-page", event => {
  if (event.detail?.page === "settings") {
    load();
  }
});
})();
