
(() => {
  "use strict";

  const cfg = window.SUPABASE_CONFIG;

  if (!window.supabase || !cfg) {
    console.error("Supabase SDK/config tidak ditemukan.");
    return;
  }

  const db = window.supabase.createClient(cfg.url, cfg.publishableKey);
  const $ = (s, r = document) => r.querySelector(s);

  let ctx = null;
  let types = [];
  let loading = false;
  let mutating = false;

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));
  }

  function rupiah(value) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(Number(value || 0));
  }

  function toast(message, type = "success") {
    const region = $("#toastRegion");
    if (!region) return alert(message);

    const item = document.createElement("div");
    item.className = "toast " + type;
    item.textContent = message;
    region.append(item);
    setTimeout(() => item.remove(), 3500);
  }

  async function getAdminContext() {
    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError) throw sessionError;

    const user = sessionData.session?.user;
    if (!user) throw new Error("Sesi login tidak ditemukan.");

    const { data, error } = await db.from("memberships")
      .select("institution_id,role,is_active")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .limit(2);

    if (error) throw error;

    if (!data || data.length !== 1) {
      throw new Error("Keanggotaan lembaga aktif tidak ditemukan.");
    }

    if (data[0].role !== "admin") {
      throw new Error("Hanya Admin yang dapat mengelola jenis pembayaran.");
    }

    const { data: institution, error: institutionError } =
      await db.from("institutions")
        .select("id,name")
        .eq("id", data[0].institution_id)
        .single();

    if (institutionError) throw institutionError;

    return {
      userId: user.id,
      institutionId: data[0].institution_id,
      institutionName: institution.name
    };
  }

  function heading() {
    return `
      <div class="page-heading">
        <div>
          <span class="eyebrow muted">PENGATURAN PEMBAYARAN</span>
          <h1>Jenis Pembayaran</h1>
          <p>Atur jenis dan nominal pembayaran yang berlaku di lembaga.</p>
        </div>
        <div class="heading-actions">
          <button class="btn btn-primary" type="button" data-pt-add>
            ＋ Tambah jenis
          </button>
        </div>
      </div>`;
  }

  function loadingPage() {
    const page = $("#pageContent");
    if (!page) return;

    page.innerHTML = heading() + `
      <section class="panel pt-state">
        <span class="stf-spinner"></span>
        <b>Memuat jenis pembayaran...</b>
        <small>Mengambil data dari database.</small>
      </section>`;
  }

  function errorPage(message) {
    const page = $("#pageContent");
    if (!page) return;

    page.innerHTML = heading() + `
      <section class="panel pt-state">
        <b>Data belum dapat dimuat</b>
        <p>${esc(message)}</p>
        <button class="btn btn-primary" type="button" data-pt-retry>
          Coba lagi
        </button>
      </section>`;
  }

  function render() {
    const page = $("#pageContent");
    if (!page) return;

    const active = types.filter(x => x.is_active).length;
    const monthly = types.filter(x => x.is_monthly && x.is_active).length;

    const cards = types.length ? types.map(item => `
      <article class="pt-card ${item.is_active ? "" : "is-inactive"}">
        <div class="pt-card-top">
          <span class="pt-status ${item.is_active ? "active" : "inactive"}">
            ${item.is_active ? "Aktif" : "Dinonaktifkan"}
          </span>
          <span class="pt-period">
            ${item.is_monthly ? "Tagihan bulanan" : "Pembayaran satu kali"}
          </span>
        </div>

        <h3>${esc(item.name)}</h3>
        <p class="pt-description">
          ${esc(item.description || "Belum ada keterangan.")}
        </p>

        <div class="pt-amount-label">Nominal standar</div>
        <div class="pt-amount">
          ${Number(item.amount) > 0 ? rupiah(item.amount) : "Belum diatur"}
        </div>

        ${Number(item.amount) <= 0 ? `
          <div class="pt-warning">
            Nominal harus diatur sebelum tagihan dibuat.
          </div>` : ""}

        <div class="pt-card-actions">
          <button class="btn btn-outline" type="button"
            data-pt-edit="${esc(item.id)}">Ubah</button>

          <button class="btn ${item.is_active ? "btn-soft" : "btn-primary"}"
            type="button"
            data-pt-toggle="${esc(item.id)}"
            data-next="${item.is_active ? "false" : "true"}">
            ${item.is_active ? "Nonaktifkan" : "Aktifkan"}
          </button>
        </div>
      </article>`).join("") : `
      <div class="pt-empty">
        <span>◈</span>
        <b>Belum ada jenis pembayaran</b>
        <p>Tambahkan SPP, daftar ulang, ujian, atau jenis pembayaran lain.</p>
        <button class="btn btn-primary" type="button" data-pt-add>
          ＋ Tambah jenis pertama
        </button>
      </div>`;

    page.innerHTML = heading() + `
      <div class="pt-summary">
        <article>
          <small>Total jenis pembayaran</small>
          <b>${types.length}</b>
          <span>Termasuk yang dinonaktifkan</span>
        </article>
        <article>
          <small>Jenis aktif</small>
          <b>${active}</b>
          <span>Dapat digunakan untuk tagihan baru</span>
        </article>
        <article>
          <small>Tagihan bulanan aktif</small>
          <b>${monthly}</b>
          <span>Contohnya SPP Bulanan</span>
        </article>
      </div>

      <div class="pt-info">
        <b>Catatan penting</b>
        <span>
          Jenis yang dinonaktifkan tidak digunakan untuk tagihan baru.
          Riwayat tagihan lama tetap tersimpan. Jenis pembayaran tidak
          dihapus permanen.
        </span>
      </div>

      <div class="pt-grid">${cards}</div>`;
  }

  async function loadTypes() {
    if (loading) return;
    loading = true;
    loadingPage();

    try {
      ctx = await getAdminContext();

      const { data, error } = await db.from("payment_types")
        .select("id,name,description,amount,is_monthly,is_active,created_at")
        .eq("institution_id", ctx.institutionId)
        .order("created_at", { ascending: true });

      if (error) throw error;

      types = data || [];
      render();
    } catch (error) {
      console.error("Gagal memuat jenis pembayaran:", error);
      errorPage(error.message || "Terjadi kesalahan.");
    } finally {
      loading = false;
    }
  }

  function closeForm() {
    $("#ptModal")?.remove();
  }

  function openForm(item = null) {
    if (!ctx) {
      toast("Data Admin belum siap. Muat ulang halaman.", "error");
      return;
    }

    const editing = Boolean(item);
    const modal = document.createElement("div");

    modal.id = "ptModal";
    modal.className = "pt-modal";

    modal.innerHTML = `
      <section class="pt-dialog" role="dialog" aria-modal="true">
        <div class="pt-dialog-head">
          <div>
            <span class="eyebrow muted">
              ${editing ? "PERBARUI DATA" : "JENIS PEMBAYARAN BARU"}
            </span>
            <h2>${editing ? "Ubah jenis pembayaran" : "Tambah jenis pembayaran"}</h2>
            <p>Isi sesuai ketentuan pembayaran lembaga.</p>
          </div>
          <button type="button" class="icon-btn" data-pt-close>×</button>
        </div>

        <form id="ptForm">
          <label class="pt-field">
            <span>Nama jenis pembayaran *</span>
            <input name="name" required maxlength="100"
              value="${esc(item?.name || "")}"
              placeholder="Contoh: SPP Bulanan">
          </label>

          <label class="pt-field">
            <span>Keterangan</span>
            <textarea name="description" rows="3" maxlength="500"
              placeholder="Keterangan singkat (opsional)">${esc(item?.description || "")}</textarea>
          </label>

          <label class="pt-field">
            <span>Nominal standar (Rp) *</span>
            <input name="amount" type="number" min="0" step="1" required
              value="${item ? esc(item.amount) : "0"}"
              placeholder="Contoh: 300000">
            <small>
              Masukkan angka tanpa titik. Isi 0 jika nominal belum ditentukan.
            </small>
          </label>

          <label class="pt-check">
            <input name="is_monthly" type="checkbox"
              ${item?.is_monthly ? "checked" : ""}>
            <span>
              <b>Tagihan berulang setiap bulan</b>
              <small>Centang untuk SPP atau pembayaran rutin bulanan.</small>
            </span>
          </label>

          <div class="pt-form-note">
            Perubahan nominal berlaku untuk tagihan yang dibuat berikutnya.
            Tagihan yang sudah ada tidak diubah otomatis.
          </div>

          <div class="pt-form-actions">
            <button class="btn btn-outline" type="button" data-pt-close>
              Batal
            </button>
            <button class="btn btn-primary" type="submit" id="ptSaveBtn">
              ${editing ? "Simpan perubahan" : "Simpan jenis pembayaran"}
            </button>
          </div>

          <p class="pt-form-message" id="ptFormMessage" role="status"></p>
        </form>
      </section>`;

    modal.dataset.editId = item?.id || "";
    document.body.append(modal);
    modal.querySelector('input[name="name"]')?.focus();
  }

  async function saveForm(form) {
    if (mutating) return;

    const button = $("#ptSaveBtn");
    const message = $("#ptFormMessage");
    const data = new FormData(form);

    const name = String(data.get("name") || "").trim();
    const description = String(data.get("description") || "").trim();
    const amount = Number(data.get("amount"));
    const isMonthly = data.get("is_monthly") === "on";
    const editId = $("#ptModal")?.dataset.editId || "";

    if (!name) {
      toast("Nama jenis pembayaran wajib diisi.", "error");
      return;
    }

    if (!Number.isSafeInteger(amount) || amount < 0) {
      toast("Nominal harus berupa angka bulat minimal Rp0.", "error");
      return;
    }

    mutating = true;
    if (button) {
      button.disabled = true;
      button.textContent = "Menyimpan...";
    }

    let saved = false;

    try {
      const payload = {
        name,
        description: description || null,
        amount,
        is_monthly: isMonthly
      };

      let result;

      if (editId) {
        result = await db.from("payment_types")
          .update(payload)
          .eq("id", editId)
          .eq("institution_id", ctx.institutionId)
          .select("id")
          .single();
      } else {
        result = await db.from("payment_types")
          .insert({
            ...payload,
            institution_id: ctx.institutionId,
            is_active: true
          })
          .select("id")
          .single();
      }

      if (result.error) throw result.error;

      saved = true;
      closeForm();

      toast(editId
        ? "Jenis pembayaran berhasil diperbarui."
        : "Jenis pembayaran berhasil ditambahkan.");

    } catch (error) {
      console.error("Simpan jenis pembayaran gagal:", error);

      const detail = error.code === "23505"
        ? "Nama jenis pembayaran tersebut sudah digunakan."
        : (error.message || "Data gagal disimpan.");

      if (message) message.textContent = detail;
      toast(detail, "error");

    } finally {
      mutating = false;
      if (button) {
        button.disabled = false;
        button.textContent = editId
          ? "Simpan perubahan"
          : "Simpan jenis pembayaran";
      }
    }

    if (saved) await loadTypes();
  }

  async function toggleStatus(id, next) {
    if (mutating) return;

    const item = types.find(x => x.id === id);
    if (!item) {
      toast("Jenis pembayaran tidak ditemukan.", "error");
      return;
    }

    const action = next ? "mengaktifkan" : "menonaktifkan";

    if (!confirm(
      `${next ? "Aktifkan" : "Nonaktifkan"} jenis pembayaran "${item.name}"?`
    )) return;

    mutating = true;
    let saved = false;

    try {
      const { error } = await db.from("payment_types")
        .update({ is_active: next })
        .eq("id", id)
        .eq("institution_id", ctx.institutionId);

      if (error) throw error;

      saved = true;
      toast(`Berhasil ${action} "${item.name}".`);

    } catch (error) {
      console.error("Perubahan status gagal:", error);
      toast(error.message || "Status gagal diperbarui.", "error");

    } finally {
      mutating = false;
    }

    if (saved) await loadTypes();
  }

  function navActive(nav) {
    document.querySelectorAll("#mainNav .nav-link")
      .forEach(item => item.classList.toggle("active", item === nav));

    if ($("#breadcrumbPage")) {
      $("#breadcrumbPage").textContent = "Jenis Pembayaran";
    }

    $("#sidebar")?.classList.remove("open");
    $(".mobile-overlay")?.classList.remove("active");
  }

  document.addEventListener("click", event => {
    const nav = event.target.closest(
      '#mainNav [data-page="paymentTypes"]'
    );

    if (nav) {
      event.preventDefault();
      event.stopImmediatePropagation();
      navActive(nav);
      loadTypes();
      return;
    }

    if (event.target.closest("[data-pt-add]")) {
      event.preventDefault();
      event.stopImmediatePropagation();
      openForm();
      return;
    }

    const edit = event.target.closest("[data-pt-edit]");
    if (edit) {
      event.preventDefault();
      event.stopImmediatePropagation();
      openForm(types.find(x => x.id === edit.dataset.ptEdit));
      return;
    }

    const toggle = event.target.closest("[data-pt-toggle]");
    if (toggle) {
      event.preventDefault();
      event.stopImmediatePropagation();

      toggleStatus(
        toggle.dataset.ptToggle,
        toggle.dataset.next === "true"
      );
      return;
    }

    if (event.target.closest("[data-pt-close]") ||
        event.target.id === "ptModal") {
      event.preventDefault();
      closeForm();
      return;
    }

    if (event.target.closest("[data-pt-retry]")) {
      event.preventDefault();
      event.stopImmediatePropagation();
      loadTypes();
    }
  }, true);

  document.addEventListener("submit", event => {
    if (event.target.id === "ptForm") {
      event.preventDefault();
      event.stopImmediatePropagation();
      saveForm(event.target);
    }
  }, true);

  db.auth.onAuthStateChange((event, session) => {
    if (!session?.user) {
      ctx = null;
      types = [];
    }
  });

})();
