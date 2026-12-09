(() => {
  "use strict";

  const cfg = window.SUPABASE_CONFIG;

  if (!window.supabase || !cfg) {
    console.error("Supabase SDK/config tidak ditemukan.");
    return;
  }

  const db = window.supabase.createClient(cfg.url, cfg.publishableKey);
  const $ = (s, r = document) => r.querySelector(s);

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

  const roleNames = {
    admin: "Admin",
    pimpinan: "Pimpinan / Pengawas",
    petugas: "Petugas Pembayaran"
  };

  let ctx = null;
  let members = [];
  let searchTerm = "";
  let busy = false;
  let statusBusyId = null;

  function toast(message, type = "success") {
    const region = $("#toastRegion");

    if (!region) {
      alert(message);
      return;
    }

    const el = document.createElement("div");
    el.className = "toast " + type;
    el.textContent = message;
    region.append(el);

    setTimeout(() => el.remove(), 3500);
  }

  function initials(name) {
    return String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(x => x[0] || "")
      .join("")
      .toUpperCase();
  }

  function isAdmin() {
    return ctx?.role === "admin";
  }

  function navActive() {
    const breadcrumb = $("#breadcrumbPage");

    if (breadcrumb) {
      breadcrumb.textContent = "Tim Pembayaran";
    }

    document.querySelectorAll("#mainNav [data-page]").forEach(el => {
      el.classList.toggle("active", el.dataset.page === "staff");
    });

    $("#sidebar")?.classList.remove("open");
    $(".mobile-overlay")?.classList.remove("active");
  }

  function heading() {
    return `
      <div class="page-heading">
        <div>
          <span class="eyebrow muted">MANAJEMEN PENGGUNA</span>
          <h1>Tim Pembayaran</h1>
          <p>Kelola akun dan lihat anggota yang memiliki akses ke lembaga.</p>
        </div>

        <div class="heading-actions">
          ${isAdmin()
            ? '<button class="btn btn-primary" data-staff-add>＋ Tambah anggota</button>'
            : ""}
        </div>
      </div>
    `;
  }

  function loading() {
    const page = $("#pageContent");
    if (!page) return;

    page.innerHTML = heading() + `
      <section class="panel stf-state">
        <span class="stf-spinner"></span>
        <b>Memuat daftar anggota...</b>
        <small>Mengambil data dari database lembaga.</small>
      </section>
    `;
  }

  function errorPage(message) {
    const page = $("#pageContent");
    if (!page) return;

    page.innerHTML = heading() + `
      <section class="panel stf-state stf-error">
        <b>Daftar anggota belum dapat dimuat</b>
        <p>${esc(message)}</p>
        <button class="btn btn-primary" data-staff-retry>Coba lagi</button>
      </section>
    `;
  }

  function memberAction(m) {
    if (!isAdmin()) {
      return '<span class="muted tiny">Hanya Admin</span>';
    }

    if (m.user_id === ctx.userId) {
      return '<span class="stf-self">Akun saya</span>';
    }

    if (!["petugas", "pimpinan"].includes(m.role)) {
      return '<span class="muted tiny">Dilindungi</span>';
    }

    if (statusBusyId === m.id) {
      return `
        <button class="stf-status-btn" disabled>
          Memproses...
        </button>
      `;
    }

    if (m.is_active) {
      return `
        <button
          type="button"
          class="stf-status-btn deactivate"
          data-staff-status="${esc(m.id)}"
          data-next-status="false"
        >
          Nonaktifkan
        </button>
      `;
    }

    return `
      <button
        type="button"
        class="stf-status-btn activate"
        data-staff-status="${esc(m.id)}"
        data-next-status="true"
      >
        Aktifkan kembali
      </button>
    `;
  }

  function render() {
    const page = $("#pageContent");
    if (!page) return;

    const filtered = members.filter(m => {
      const text = [
        m.full_name,
        m.username,
        m.phone,
        roleNames[m.role]
      ].join(" ").toLowerCase();

      return text.includes(searchTerm.toLowerCase());
    });

    const rows = filtered.length
      ? filtered.map(m => `
        <tr>
          <td>
            <div class="person-cell">
              <span class="mini-avatar">${esc(initials(m.full_name))}</span>
              <div>
                <b>${esc(m.full_name)}</b>
                <small>${esc(m.phone || "Nomor HP belum diisi")}</small>
              </div>
            </div>
          </td>

          <td>${esc(m.username || "—")}</td>

          <td>
            <span class="stf-role ${esc(m.role)}">
              ${esc(roleNames[m.role] || m.role)}
            </span>
          </td>

          <td>
            <span class="status ${m.is_active ? "success" : "danger"}">
              ${m.is_active ? "Aktif" : "Nonaktif"}
            </span>
          </td>

          <td>
            ${memberAction(m)}
          </td>
        </tr>
      `).join("")
      : `
        <tr>
          <td colspan="5">
            <div class="stf-empty">
              <b>${searchTerm ? "Anggota tidak ditemukan" : "Belum ada anggota"}</b>
              <small>
                ${searchTerm
                  ? "Coba kata kunci pencarian yang berbeda."
                  : "Akun anggota yang dibuat akan muncul di sini."}
              </small>
            </div>
          </td>
        </tr>
      `;

    page.innerHTML = heading() + `
      <div class="stats-grid stf-stats">
        <article class="stat-card">
          <div class="stat-label">Total anggota</div>
          <div class="stat-value">${members.length}</div>
          <div class="stat-foot">Termasuk akun Admin</div>
        </article>

        <article class="stat-card">
          <div class="stat-label">Anggota aktif</div>
          <div class="stat-value">${members.filter(m => m.is_active).length}</div>
          <div class="stat-foot">Akun dengan akses aktif</div>
        </article>

        <article class="stat-card">
          <div class="stat-label">Petugas</div>
          <div class="stat-value">${members.filter(m => m.role === "petugas").length}</div>
          <div class="stat-foot">Tim pencatatan pembayaran</div>
        </article>

        <article class="stat-card">
          <div class="stat-label">Pimpinan</div>
          <div class="stat-value">${members.filter(m => m.role === "pimpinan").length}</div>
          <div class="stat-foot">Tim pemantauan lembaga</div>
        </article>
      </div>

      <section class="panel table-panel">
        <div class="table-toolbar stf-toolbar">
          <div>
            <h3>Daftar anggota lembaga</h3>
            <p class="muted tiny">
              ${esc(ctx.institutionName)} · ${filtered.length} anggota ditampilkan
            </p>
          </div>

          <input
            class="search-input"
            id="staffDbSearch"
            type="search"
            placeholder="Cari nama, username, nomor HP..."
            value="${esc(searchTerm)}"
          >
        </div>

        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th>NAMA ANGGOTA</th>
                <th>USERNAME</th>
                <th>PERAN</th>
                <th>STATUS</th>
                <th>AKSI</th>
              </tr>
            </thead>

            <tbody>${rows}</tbody>
          </table>
        </div>

        <div class="stf-foot">
          Admin dapat mengaktifkan atau menonaktifkan akun Petugas dan Pimpinan.
          Setiap perubahan status dicatat dalam riwayat audit lembaga.
        </div>
      </section>
    `;
  }

  async function load() {
    if (!ctx?.institutionId) {
      errorPage("Konteks lembaga tidak ditemukan. Silakan login kembali.");
      return;
    }

    loading();

    const { data, error } = await db
      .from("memberships")
      .select("id,institution_id,user_id,full_name,username,phone,role,is_active,created_at")
      .eq("institution_id", ctx.institutionId)
      .order("created_at", { ascending: true })
      .limit(200);

    if (error) {
      console.error("Gagal memuat anggota:", error);
      errorPage(error.message);
      return;
    }

    members = data || [];
    render();
  }

  function closeForm() {
    $("#staffModal")?.remove();
  }

  function openForm() {
    if (!isAdmin()) {
      toast("Hanya Admin yang dapat membuat akun anggota.", "error");
      return;
    }

    const modal = document.createElement("div");
    modal.id = "staffModal";
    modal.className = "stf-modal";

    modal.innerHTML = `
      <section class="stf-dialog" role="dialog" aria-modal="true">
        <div class="stf-head">
          <div>
            <span class="eyebrow muted">AKUN ANGGOTA BARU</span>
            <h2>Tambah anggota tim</h2>
            <p>Isi identitas dan informasi login anggota.</p>
          </div>

          <button type="button" class="icon-btn" data-staff-close>×</button>
        </div>

        <form id="staffCreateForm">
          <div class="stf-form-grid">
            <label class="stf-field stf-full">
              <span>Nama lengkap *</span>
              <input name="full_name" required maxlength="160"
                placeholder="Nama lengkap anggota">
            </label>

            <label class="stf-field">
              <span>Username *</span>
              <input name="username" required minlength="3" maxlength="30"
                pattern="[a-z0-9._-]+"
                placeholder="contoh: petugas01">
              <small>Huruf kecil, angka, titik, garis bawah, atau tanda hubung.</small>
            </label>

            <label class="stf-field">
              <span>Nomor HP</span>
              <input name="phone" maxlength="30" inputmode="tel"
                placeholder="08xxxxxxxxxx">
            </label>

            <label class="stf-field stf-full">
              <span>Email untuk login *</span>
              <input name="email" type="email" required maxlength="254"
                autocomplete="off" placeholder="anggota@email.com">
            </label>

            <label class="stf-field stf-full">
              <span>Password awal *</span>
              <input name="password" type="password" required minlength="8"
                maxlength="72" autocomplete="new-password"
                placeholder="Minimal 8 karakter">
              <small>Berikan password awal kepada anggota secara pribadi dan aman.</small>
            </label>

            <label class="stf-field stf-full">
              <span>Peran anggota *</span>
              <select name="role" required>
                <option value="petugas">Petugas Pembayaran</option>
                <option value="pimpinan">Pimpinan / Pengawas</option>
              </select>
              <small>Akun Admin tidak dapat dibuat melalui formulir ini.</small>
            </label>
          </div>

          <div class="stf-actions">
            <button type="button" class="btn btn-outline" data-staff-close>
              Batal
            </button>

            <button type="submit" class="btn btn-primary" id="staffCreateBtn">
              Buat akun anggota
            </button>
          </div>

          <div class="stf-form-message" id="staffFormMessage" role="status"></div>
        </form>
      </section>
    `;

    document.body.append(modal);
  }

  async function createMember(form) {
    if (busy) return;

    if (!isAdmin()) {
      toast("Akses ditolak. Hanya Admin yang dapat membuat akun.", "error");
      return;
    }

    const button = $("#staffCreateBtn");
    const message = $("#staffFormMessage");
    const formData = new FormData(form);

    const payload = {
      full_name: String(formData.get("full_name") || "").trim(),
      username: String(formData.get("username") || "").trim().toLowerCase(),
      phone: String(formData.get("phone") || "").trim(),
      email: String(formData.get("email") || "").trim().toLowerCase(),
      password: String(formData.get("password") || ""),
      role: String(formData.get("role") || "petugas")
    };

    if (!payload.full_name || !payload.username || !payload.email) {
      toast("Lengkapi seluruh kolom wajib.", "error");
      return;
    }

    if (payload.password.length < 8) {
      toast("Password minimal 8 karakter.", "error");
      return;
    }

    busy = true;
    button.disabled = true;
    button.textContent = "Membuat akun...";

    if (message) {
      message.textContent = "Sedang membuat akun dan menyimpan keanggotaan.";
    }

    try {
      const { data, error } = await db.functions.invoke(
        "admin-create-member",
        { body: payload }
      );

      if (error) {
        let detail = error.message || "Permintaan gagal.";

        try {
          const body = await error.context?.json?.();
          if (body?.error) detail = body.error;
        } catch (_) {}

        throw new Error(detail);
      }

      if (!data?.success) {
        throw new Error(data?.error || "Akun belum berhasil dibuat.");
      }

      closeForm();
      toast("Akun anggota berhasil dibuat. Anggota dapat login menggunakan email dan password awal.");
      searchTerm = "";
      await load();

    } catch (error) {
      console.error("Pembuatan anggota gagal:", error);

      if (message) {
        message.textContent = error.message || "Akun gagal dibuat.";
      }

      toast(error.message || "Akun gagal dibuat.", "error");

    } finally {
      busy = false;

      if (button) {
        button.disabled = false;
        button.textContent = "Buat akun anggota";
      }
    }
  }

  async function changeMemberStatus(membershipId, nextStatus) {
    if (!isAdmin()) {
      toast("Hanya Admin yang dapat mengubah status akun.", "error");
      return;
    }

    if (statusBusyId) return;

    const target = members.find(m => m.id === membershipId);

    if (!target) {
      toast("Data anggota tidak ditemukan. Muat ulang halaman.", "error");
      return;
    }

    if (target.user_id === ctx.userId) {
      toast("Admin tidak dapat menonaktifkan akunnya sendiri.", "error");
      return;
    }

    if (!["petugas", "pimpinan"].includes(target.role)) {
      toast("Akun Admin tidak dapat diubah melalui fitur ini.", "error");
      return;
    }

    if (target.is_active === nextStatus) {
      toast("Status akun sudah sesuai.", "info");
      return;
    }

    const actionText = nextStatus ? "mengaktifkan kembali" : "menonaktifkan";
    const confirmation = nextStatus
      ? `Aktifkan kembali akun ${target.full_name}?\n\nAnggota tersebut akan dapat login kembali.`
      : `Nonaktifkan akun ${target.full_name}?\n\nAnggota tersebut tidak akan dapat login menggunakan akun ini.`;

    if (!window.confirm(confirmation)) return;

    statusBusyId = membershipId;
    render();

    try {
      const { data, error } = await db.functions.invoke(
        "admin-set-member-status",
        {
          body: {
            membership_id: membershipId,
            is_active: nextStatus
          }
        }
      );

      if (error) {
        let detail = error.message || "Permintaan perubahan status gagal.";

        try {
          const body = await error.context?.json?.();
          if (body?.error) detail = body.error;
        } catch (_) {}

        throw new Error(detail);
      }

      if (!data?.success) {
        throw new Error(data?.error || "Status akun gagal diperbarui.");
      }

      toast(
        data.message || (
          nextStatus
            ? "Akun berhasil diaktifkan kembali."
            : "Akun berhasil dinonaktifkan."
        )
      );

      // Ambil ulang data dari database agar status yang tampil
      // benar-benar sesuai dengan data yang tersimpan.
      await load();

    } catch (error) {
      console.error("Perubahan status anggota gagal:", error);
      toast(error.message || "Status akun gagal diperbarui.", "error");

      // Pulihkan tampilan berdasarkan data terakhir yang dimiliki.
      render();

    } finally {
      statusBusyId = null;
      render();
    }
  }

  async function loadContext(user) {
    if (!user) {
      ctx = null;
      members = [];
      return;
    }

    const { data, error } = await db
      .from("memberships")
      .select("institution_id,role,is_active")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .limit(2);

    if (error) throw error;

    if (!data || data.length === 0) {
      throw new Error("Keanggotaan lembaga aktif tidak ditemukan.");
    }

    if (data.length > 1) {
      throw new Error("Akun memiliki lebih dari satu lembaga aktif. Pemilihan lembaga perlu disiapkan.");
    }

    const membership = data[0];

    const { data: institution, error: institutionError } = await db
      .from("institutions")
      .select("id,name")
      .eq("id", membership.institution_id)
      .single();

    if (institutionError) throw institutionError;

    ctx = {
      userId: user.id,
      institutionId: membership.institution_id,
      institutionName: institution.name,
      role: membership.role
    };
  }

  document.addEventListener("click", e => {
    const nav = e.target.closest('#mainNav [data-page="staff"]');

    if (nav) {
      e.preventDefault();
      e.stopImmediatePropagation();

      navActive();
      searchTerm = "";
      load();
      return;
    }

    if (e.target.closest("[data-staff-add]")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      openForm();
      return;
    }

    const statusButton = e.target.closest("[data-staff-status]");

    if (statusButton) {
      e.preventDefault();
      e.stopImmediatePropagation();

      const membershipId = statusButton.dataset.staffStatus;
      const nextStatus = statusButton.dataset.nextStatus === "true";

      changeMemberStatus(membershipId, nextStatus);
      return;
    }

    if (
      e.target.closest("[data-staff-close]") ||
      e.target.id === "staffModal"
    ) {
      e.preventDefault();
      closeForm();
      return;
    }

    if (e.target.closest("[data-staff-retry]")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      load();
    }
  }, true);

  document.addEventListener("input", e => {
    if (e.target.id === "staffDbSearch") {
      searchTerm = e.target.value;
      render();

      const input = $("#staffDbSearch");

      if (input) {
        input.focus();
        input.setSelectionRange(searchTerm.length, searchTerm.length);
      }
    }
  });

  document.addEventListener("submit", e => {
    if (e.target.id === "staffCreateForm") {
      e.preventDefault();
      e.stopImmediatePropagation();
      createMember(e.target);
    }
  }, true);
// Memastikan halaman Tim Pembayaran tetap menggunakan
// data Supabase ketika halaman dibuka kembali setelah refresh.
document.addEventListener("sps:page-rendered", async event => {
  if (event.detail?.page !== "staff") return;

  if ($("#appShell")?.classList.contains("hidden")) return;
  navActive();

// Langsung tutup tampilan demo dan tampilkan indikator loading.
loading();

try {
    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    const user = data.session?.user;

    if (!user) return;

    if (!ctx || ctx.userId !== user.id) {
      await loadContext(user);
    }

    if (!ctx) {
      throw new Error("Konteks lembaga belum tersedia.");
    }

    await load();

  } catch (error) {
    console.error("Pemulihan halaman Tim Pembayaran:", error);
    errorPage(error.message || "Gagal memuat data anggota.");
  }
});
  db.auth.onAuthStateChange((event, session) => {
    Promise.resolve().then(async () => {
      if (!session?.user) {
        ctx = null;
        members = [];
        return;
      }

      try {
        await loadContext(session.user);
      } catch (error) {
        console.error("Konteks Tim Pembayaran:", error);
        ctx = null;
      }
    });
  });

  (async () => {
    const { data, error } = await db.auth.getSession();

    if (error) {
      console.error(error);
      return;
    }

    if (data.session?.user) {
      try {
        await loadContext(data.session.user);
      } catch (error) {
        console.error("Gagal memuat konteks Tim Pembayaran:", error);
      }
    }
  })();

})();
