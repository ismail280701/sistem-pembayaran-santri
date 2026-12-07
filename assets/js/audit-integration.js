
(() => {
  "use strict";

  const cfg = window.SUPABASE_CONFIG;

  if (!window.supabase || !cfg) {
    console.error("Supabase SDK/config tidak ditemukan untuk Audit.");
    return;
  }

  const db = window.supabase.createClient(cfg.url, cfg.publishableKey);
  const $ = (selector, root = document) => root.querySelector(selector);

  let logs = [];
  let actors = {};
  let searchTerm = "";
  let actionFilter = "all";
  let loading = false;
  let currentInstitution = null;

  const actionNames = {
    member_activated: "Akun diaktifkan",
    member_deactivated: "Akun dinonaktifkan",
    payment_recorded: "Pembayaran dicatat",
    payment_voided: "Pembayaran dibatalkan",
    student_created: "Santri ditambahkan",
    student_updated: "Data santri diperbarui"
  };

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }

  function canViewAudit() {
    const role = $("#userRole")?.textContent.trim() || "";
    const app = $("#appShell");

    return app &&
      !app.classList.contains("hidden") &&
      (role === "Admin" || role.includes("Pimpinan"));
  }

  function syncNavigation() {
    const sidebar = $("#sidebar");
    const mainNav = $("#mainNav");

    if (!sidebar || !mainNav) return;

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

    button.hidden = !canViewAudit();
  }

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

  function activateNavigation() {
    document.querySelectorAll("#mainNav .nav-link")
      .forEach(el => el.classList.remove("active"));

    $("#auditNavigation")?.classList.add("active");

    if ($("#breadcrumbPage")) {
      $("#breadcrumbPage").textContent = "Riwayat Aktivitas";
    }

    $("#sidebar")?.classList.remove("open");
    $(".mobile-overlay")?.classList.remove("active");
  }

  function openAuditPage(event) {
    event?.preventDefault();
    event?.stopPropagation();

    if (!canViewAudit()) {
      toast("Kamu tidak memiliki akses ke halaman ini.", "error");
      return;
    }

    activateNavigation();
    searchTerm = "";
    actionFilter = "all";
    loadAudit();
  }

  function pageHeading() {
    return `
      <div class="page-heading">
        <div>
          <span class="eyebrow muted">PENGAWASAN SISTEM</span>
          <h1>Riwayat Aktivitas</h1>
          <p>Catatan tindakan dan perubahan yang terjadi di lembaga.</p>
        </div>

        <div class="heading-actions">
          <button class="btn btn-outline" id="auditRefresh">
            ↻ Muat ulang
          </button>
        </div>
      </div>
    `;
  }

  function loadingPage() {
    const page = $("#pageContent");
    if (!page) return;

    page.innerHTML = pageHeading() + `
      <section class="panel audit-state">
        <span class="stf-spinner"></span>
        <b>Memuat riwayat aktivitas...</b>
        <small>Mengambil catatan audit dari database.</small>
      </section>
    `;
  }

  function errorPage(message) {
    const page = $("#pageContent");
    if (!page) return;

    page.innerHTML = pageHeading() + `
      <section class="panel audit-state">
        <div class="audit-error-icon">!</div>
        <b>Riwayat aktivitas belum dapat dimuat</b>
        <p>${escapeHTML(message)}</p>
        <button class="btn btn-primary" id="auditRetry">Coba lagi</button>
      </section>
    `;
  }

  function formatDate(value) {
    if (!value) return "—";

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
    return actionNames[action] || String(action || "Aktivitas").replaceAll("_", " ");
  }

  function actionClass(action) {
    if (action === "member_activated") return "activated";
    if (action === "member_deactivated") return "deactivated";
    if (String(action).includes("void")) return "cancelled";
    return "general";
  }

  function filteredLogs() {
    return logs.filter(log => {
      const actor = actors[log.user_id] || "Pengguna tidak diketahui";

      const searchText = [
        log.description,
        log.action,
        log.table_name,
        actor,
        log.record_id
      ].join(" ").toLowerCase();

      const matchesSearch = searchText.includes(searchTerm.toLowerCase());
      const matchesAction =
        actionFilter === "all" || log.action === actionFilter;

      return matchesSearch && matchesAction;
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
        </tr>
      `;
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
              <b>${escapeHTML(actionLabel(log.action))}</b>
              <small>${escapeHTML(log.description || "Tidak ada keterangan.")}</small>
            </div>
          </div>
        </td>

        <td>
          <b class="audit-actor">${escapeHTML(
            actors[log.user_id] || "Pengguna tidak diketahui"
          )}</b>
        </td>

        <td>
          <span class="audit-table-name">
            ${escapeHTML(log.table_name || "—")}
          </span>
        </td>

        <td>
          <span class="audit-date">${escapeHTML(formatDate(log.created_at))}</span>
        </td>
      </tr>
    `).join("");
  }

  function render() {
    const page = $("#pageContent");
    if (!page) return;

    const shown = filteredLogs();

    const activated = logs.filter(x => x.action === "member_activated").length;
    const deactivated = logs.filter(x => x.action === "member_deactivated").length;

    const options = [
      ["all", "Semua aktivitas"],
      ...[...new Set(logs.map(x => x.action))].map(action => [
        action,
        actionLabel(action)
      ])
    ];

    page.innerHTML = pageHeading() + `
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
          <div class="stat-value">${shown.length}</div>
          <div class="stat-foot">Sesuai filter saat ini</div>
        </article>
      </div>

      <section class="panel table-panel audit-panel">
        <div class="table-toolbar audit-toolbar">
          <div>
            <h3>Catatan aktivitas lembaga</h3>
            <p class="muted tiny">
              ${escapeHTML(currentInstitution || "Lembaga")}
            </p>
          </div>

          <div class="audit-filters">
            <input
              type="search"
              class="search-input"
              id="auditSearch"
              placeholder="Cari aktivitas atau nama..."
              value="${escapeHTML(searchTerm)}"
            >

            <select class="select-small" id="auditFilter">
              ${options.map(option => `
                <option value="${escapeHTML(option[0])}"
                  ${actionFilter === option[0] ? "selected" : ""}>
                  ${escapeHTML(option[1])}
                </option>
              `).join("")}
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

            <tbody id="auditRows">
              ${renderRows()}
            </tbody>
          </table>
        </div>

        <div class="audit-footer">
          <span>Menampilkan ${shown.length} dari ${logs.length} catatan yang dimuat.</span>
          <span>Catatan audit tidak dapat diedit dari halaman ini.</span>
        </div>
      </section>
    `;
  }

  async function loadAudit() {
    if (loading) return;

    loading = true;
    loadingPage();

    try {
      const { data: sessionData, error: sessionError } =
        await db.auth.getSession();

      if (sessionError) throw sessionError;

      const user = sessionData.session?.user;

      if (!user) {
        throw new Error("Sesi login tidak ditemukan. Silakan login kembali.");
      }

      const { data: memberships, error: memberError } = await db
        .from("memberships")
        .select("institution_id,role,is_active")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .limit(2);

      if (memberError) throw memberError;

      if (!memberships || memberships.length !== 1) {
        throw new Error("Keanggotaan lembaga aktif tidak ditemukan atau perlu diperiksa.");
      }

      const membership = memberships[0];

      if (!["admin", "pimpinan"].includes(membership.role)) {
        throw new Error("Hanya Admin dan Pimpinan yang dapat melihat audit.");
      }

      const { data: institution, error: institutionError } = await db
        .from("institutions")
        .select("name")
        .eq("id", membership.institution_id)
        .single();

      if (institutionError) throw institutionError;

      currentInstitution = institution.name;

      const { data: auditData, error: auditError } = await db
        .from("audit_logs")
        .select("id,action,table_name,record_id,description,user_id,created_at")
        .eq("institution_id", membership.institution_id)
        .order("created_at", { ascending: false })
        .limit(100);

      if (auditError) throw auditError;

      logs = auditData || [];
      actors = {};

      const userIds = [...new Set(
        logs.map(log => log.user_id).filter(Boolean)
      )];

      if (userIds.length) {
        const { data: memberData, error: actorsError } = await db
          .from("memberships")
          .select("user_id,full_name,username")
          .eq("institution_id", membership.institution_id)
          .in("user_id", userIds);

        if (actorsError) throw actorsError;

        (memberData || []).forEach(person => {
          actors[person.user_id] =
            person.full_name || person.username || "Pengguna";
        });
      }

      render();

    } catch (error) {
      console.error("Audit log gagal dimuat:", error);
      errorPage(error.message || "Terjadi kesalahan saat membaca audit log.");

    } finally {
      loading = false;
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

      const body = $("#auditRows");
      if (body) body.innerHTML = renderRows();

      const count = $(".audit-stats .stat-card:nth-child(4) .stat-value");
      if (count) count.textContent = filteredLogs().length;
    }
  });

  document.addEventListener("change", event => {
    if (event.target.id === "auditFilter") {
      actionFilter = event.target.value;

      const body = $("#auditRows");
      if (body) body.innerHTML = renderRows();

      const count = $(".audit-stats .stat-card:nth-child(4) .stat-value");
      if (count) count.textContent = filteredLogs().length;
    }
  });

  const roleObserver = new MutationObserver(syncNavigation);

  if ($("#userRole")) {
    roleObserver.observe($("#userRole"), {
      childList: true,
      characterData: true,
      subtree: true
    });
  }

  if ($("#appShell")) {
    roleObserver.observe($("#appShell"), {
      attributes: true,
      attributeFilter: ["class"]
    });
  }

  db.auth.onAuthStateChange(() => {
    syncNavigation();
  });

  syncNavigation();

})();
