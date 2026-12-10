
(() => {
  "use strict";

  const cfg = window.SUPABASE_CONFIG;
  if (!window.supabase || !cfg) {
    console.error("Supabase SDK/config tidak ditemukan untuk Audit.");
    return;
  }

  const db = window.SPS_CORE.db;
  const $ = (s, r = document) => r.querySelector(s);

  let currentRole = null;
  let institutionId = null;
  let institutionName = "";
  let logs = [];
  let actors = {};
  let searchTerm = "";
  let actionFilter = "all";
  let loading = false;
  let checkingAccess = false;

  const actionNames = {
    member_activated: "Akun diaktifkan",
    member_deactivated: "Akun dinonaktifkan",
    payment_recorded: "Pembayaran dicatat",
    payment_voided: "Pembayaran dibatalkan",
    student_created: "Santri ditambahkan",
    student_updated: "Data santri diperbarui",
    monthly_bills_generated: "Tagihan bulanan dibuat",
    payment_type_created: "Jenis pembayaran ditambahkan",
    payment_type_updated: "Jenis pembayaran diperbarui"
  };

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));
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

async function getMembership() {
  try {
    const shared = await window.SPS_CORE.getContext();

    return {
      userId: shared.userId,
      institutionId: shared.institutionId,
      role: shared.role
    };
  } catch (error) {
    if (error.message === "Sesi login tidak ditemukan.") {
      return null;
    }

    throw error;
  }
}

  function removeNavigation() {
    $("#auditNavigation")?.remove();
  }

  function createNavigation() {
    const mainNav = $("#mainNav");
    if (!mainNav) return;

    let button = $("#auditNavigation");

    if (!button) {
      button = document.createElement("button");
      button.id = "auditNavigation";
      button.type = "button";
      button.className = "nav-link audit-nav-link";
      button.innerHTML = `
        <span class="nav-icon">◷</span>
        Riwayat Aktivitas
      `;

      button.addEventListener("click", openAuditPage);
      mainNav.insertAdjacentElement("afterend", button);
    }

    button.hidden = false;
    button.style.display = "flex";
  }

  function applyNavigation() {
    if (["admin", "pimpinan"].includes(currentRole)) {
      createNavigation();
    } else {
      // Petugas dan akun tanpa sesi tidak mendapat tombol audit.
      removeNavigation();
    }
  }

  async function refreshAccess() {
    if (checkingAccess) return;
    checkingAccess = true;

    try {
      const membership = await getMembership();

      currentRole = membership?.role || null;
      institutionId = membership?.institutionId || null;
    } catch (error) {
      console.error("Pemeriksaan akses audit:", error);
      currentRole = null;
      institutionId = null;
    } finally {
      applyNavigation();
      checkingAccess = false;
    }
  }

  function activateNavigation() {
    document.querySelectorAll("#mainNav .nav-link")
      .forEach(item => item.classList.remove("active"));

    $("#auditNavigation")?.classList.add("active");

    if ($("#breadcrumbPage")) {
      $("#breadcrumbPage").textContent = "Riwayat Aktivitas";
    }

    $("#sidebar")?.classList.remove("open");
    $(".mobile-overlay")?.classList.remove("active");
  }

  function heading() {
    return `
      <div class="page-heading">
        <div>
          <span class="eyebrow muted">PENGAWASAN SISTEM</span>
          <h1>Riwayat Aktivitas</h1>
          <p>Catatan tindakan dan perubahan yang terjadi di lembaga.</p>
        </div>
        <div class="heading-actions">
          <button class="btn btn-outline" id="auditRefresh" type="button">
            ↻ Muat ulang
          </button>
        </div>
      </div>`;
  }

  function loadingPage() {
    const page = $("#pageContent");
    if (!page) return;

    page.innerHTML = heading() + `
      <section class="panel audit-state">
        <span class="stf-spinner"></span>
        <b>Memuat riwayat aktivitas...</b>
        <small>Mengambil catatan dari database.</small>
      </section>`;
  }

  function errorPage(message) {
    const page = $("#pageContent");
    if (!page) return;

    page.innerHTML = heading() + `
      <section class="panel audit-state">
        <div class="audit-error-icon">!</div>
        <b>Riwayat aktivitas belum dapat dimuat</b>
        <p>${esc(message)}</p>
        <button class="btn btn-primary" id="auditRetry" type="button">
          Coba lagi
        </button>
      </section>`;
  }

  function dateLabel(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta"
    }).format(date) + " WIB";
  }

  function actionLabel(action) {
    return actionNames[action] ||
      String(action || "Aktivitas").replaceAll("_", " ");
  }

  function actionClass(action) {
    if (action === "member_activated") return "activated";
    if (action === "member_deactivated" ||
        String(action).includes("void")) return "deactivated";
    return "general";
  }

  function filteredLogs() {
    return logs.filter(log => {
      const actor = actors[log.user_id] || "Pengguna tidak diketahui";

      const text = [
        log.description,
        log.action,
        log.table_name,
        actor,
        log.record_id
      ].join(" ").toLowerCase();

      return text.includes(searchTerm.toLowerCase()) &&
        (actionFilter === "all" || log.action === actionFilter);
    });
  }

  function renderRows() {
    const rows = filteredLogs();

    if (!rows.length) {
      return `
        <tr>
          <td colspan="4">
            <div class="audit-empty">
              <b>Tidak ada aktivitas yang cocok</b>
              <small>Coba ubah kata kunci atau filter.</small>
            </div>
          </td>
        </tr>`;
    }

    return rows.map(log => `
      <tr>
        <td>
          <div class="audit-activity">
            <span class="audit-action-icon ${actionClass(log.action)}">
              ${log.action === "member_activated" ? "✓" :
                log.action === "member_deactivated" ? "×" : "•"}
            </span>
            <div>
              <b>${esc(actionLabel(log.action))}</b>
              <small>${esc(log.description || "Tidak ada keterangan.")}</small>
            </div>
          </div>
        </td>
        <td>
          <b class="audit-actor">
            ${esc(actors[log.user_id] || "Pengguna tidak diketahui")}
          </b>
        </td>
        <td>
          <span class="audit-table-name">${esc(log.table_name || "—")}</span>
        </td>
        <td>
          <span class="audit-date">${esc(dateLabel(log.created_at))}</span>
        </td>
      </tr>`).join("");
  }

  function render() {
    const page = $("#pageContent");
    if (!page) return;

    const shown = filteredLogs();
    const activated = logs.filter(x =>
      x.action === "member_activated").length;
    const deactivated = logs.filter(x =>
      x.action === "member_deactivated").length;

    const actions = [
      ["all", "Semua aktivitas"],
      ...[...new Set(logs.map(x => x.action).filter(Boolean))]
        .map(action => [action, actionLabel(action)])
    ];

    page.innerHTML = heading() + `
      <div class="stats-grid audit-stats">
        <article class="stat-card">
          <div class="stat-label">Aktivitas dimuat</div>
          <div class="stat-value">${logs.length}</div>
          <div class="stat-foot">Maksimal 100 catatan terbaru</div>
        </article>
        <article class="stat-card">
          <div class="stat-label">Akun diaktifkan</div>
          <div class="stat-value">${activated}</div>
          <div class="stat-foot">Dalam daftar yang dimuat</div>
        </article>
        <article class="stat-card">
          <div class="stat-label">Akun dinonaktifkan</div>
          <div class="stat-value">${deactivated}</div>
          <div class="stat-foot">Dalam daftar yang dimuat</div>
        </article>
        <article class="stat-card">
          <div class="stat-label">Hasil pencarian</div>
          <div class="stat-value" id="auditResultCount">${shown.length}</div>
          <div class="stat-foot">Sesuai filter saat ini</div>
        </article>
      </div>

      <section class="panel table-panel audit-panel">
        <div class="table-toolbar audit-toolbar">
          <div>
            <h3>Catatan aktivitas lembaga</h3>
            <p class="muted tiny">${esc(institutionName)}</p>
          </div>
          <div class="audit-filters">
            <input type="search" class="search-input" id="auditSearch"
              placeholder="Cari aktivitas atau nama..."
              value="${esc(searchTerm)}">
            <select class="select-small" id="auditFilter">
              ${actions.map(option => `
                <option value="${esc(option[0])}"
                  ${actionFilter === option[0] ? "selected" : ""}>
                  ${esc(option[1])}
                </option>`).join("")}
            </select>
          </div>
        </div>

        <div class="table-scroll">
          <table class="audit-table">
            <thead>
              <tr>
                <th>AKTIVITAS</th>
                <th>DILAKUKAN OLEH</th>
                <th>DATA TERKAIT</th>
                <th>WAKTU</th>
              </tr>
            </thead>
            <tbody id="auditRows">${renderRows()}</tbody>
          </table>
        </div>

        <div class="audit-footer">
          <span id="auditFooterCount">
            Menampilkan ${shown.length} dari ${logs.length} catatan.
          </span>
          <span>Catatan audit bersifat hanya-baca.</span>
        </div>
      </section>`;
  }

  async function loadAudit() {
    if (loading) return;

    loading = true;
    loadingPage();

    try {
      const membership = await getMembership();

      if (!membership ||
          !["admin", "pimpinan"].includes(membership.role)) {
        currentRole = membership?.role || null;
        applyNavigation();
        throw new Error("Hanya Admin dan Pimpinan yang dapat melihat audit.");
      }

      currentRole = membership.role;
      institutionId = membership.institutionId;
      applyNavigation();

      const { data: institution, error: institutionError } =
        await db.from("institutions")
          .select("name")
          .eq("id", institutionId)
          .single();

      if (institutionError) throw institutionError;
      institutionName = institution.name || "Lembaga";

      const { data, error } = await db.from("audit_logs")
        .select("id,action,table_name,record_id,description,user_id,created_at")
        .eq("institution_id", institutionId)
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) throw error;

      logs = data || [];
      actors = {};

      const userIds = [...new Set(
        logs.map(x => x.user_id).filter(Boolean)
      )];

      if (userIds.length) {
        const { data: people, error: peopleError } =
          await db.from("memberships")
            .select("user_id,full_name,username")
            .eq("institution_id", institutionId)
            .in("user_id", userIds);

        if (peopleError) throw peopleError;

        (people || []).forEach(person => {
          actors[person.user_id] =
            person.full_name || person.username || "Pengguna";
        });
      }

      render();
    } catch (error) {
      console.error("Gagal memuat audit:", error);
      errorPage(error.message || "Terjadi kesalahan.");
    } finally {
      loading = false;
    }
  }

  async function openAuditPage(event) {
    event?.preventDefault();
    event?.stopPropagation();

    await refreshAccess();

    if (!["admin", "pimpinan"].includes(currentRole)) {
      removeNavigation();
      return;
    }

    searchTerm = "";
    actionFilter = "all";
    activateNavigation();
    loadAudit();
  }

  function updateFilteredView() {
    const rows = filteredLogs();

    if ($("#auditRows")) {
      $("#auditRows").innerHTML = renderRows();
    }

    if ($("#auditResultCount")) {
      $("#auditResultCount").textContent = rows.length;
    }

    if ($("#auditFooterCount")) {
      $("#auditFooterCount").textContent =
        `Menampilkan ${rows.length} dari ${logs.length} catatan.`;
    }
  }

  document.addEventListener("click", event => {
    if (event.target.closest("#auditRefresh") ||
        event.target.closest("#auditRetry")) {
      event.preventDefault();
      loadAudit();
    }

    if (event.target.closest("#mainNav [data-page]")) {
      $("#auditNavigation")?.classList.remove("active");
    }
  }, true);

  document.addEventListener("input", event => {
    if (event.target.id === "auditSearch") {
      searchTerm = event.target.value;
      updateFilteredView();
    }
  });

  document.addEventListener("change", event => {
    if (event.target.id === "auditFilter") {
      actionFilter = event.target.value;
      updateFilteredView();
    }
  });

  db.auth.onAuthStateChange(() => {
    Promise.resolve().then(refreshAccess);
  });

  const observer = new MutationObserver(() => {
    Promise.resolve().then(refreshAccess);
  });

  if ($("#pageContent")) {
    observer.observe($("#pageContent"), { childList: true });
  }

  if ($("#appShell")) {
    observer.observe($("#appShell"), {
      attributes: true,
      attributeFilter: ["class"]
    });
  }

document.addEventListener("sps:restore-page", async event => {
  if (event.detail?.page !== "audit") return;

  try {
    // Periksa keanggotaan secara langsung sebelum membuka audit.
    const membership = await getMembership();

    currentRole = membership?.role || null;
    institutionId = membership?.institutionId || null;

    if (
      !membership ||
      !["admin", "pimpinan"].includes(membership.role)
    ) {
      applyNavigation();
      return;
    }

    // Siapkan tampilan Riwayat Aktivitas.
    searchTerm = "";
    actionFilter = "all";

    activateNavigation();

    // Muat data audit dari Supabase.
    await loadAudit();

  } catch (error) {
    console.error("Pemulihan halaman audit gagal:", error);

    errorPage(
      error.message || "Halaman Riwayat Aktivitas gagal dipulihkan."
    );
  }
});
})();
