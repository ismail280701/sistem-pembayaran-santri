
(() => {
  "use strict";

  const cfg = window.SUPABASE_CONFIG;

  if (!window.supabase || !cfg) {
    console.error("Capacity Archive: Supabase SDK/config tidak ditemukan.");
    return;
  }

  const db = window.supabase.createClient(cfg.url, cfg.publishableKey);
  const $ = (selector, root = document) => root.querySelector(selector);

  const TABLES = [
    ["institutions", "Identitas lembaga"],
    ["institution_settings", "Pengaturan lembaga"],
    ["memberships", "Anggota tim"],
    ["students", "Data santri"],
    ["payment_types", "Jenis pembayaran"],
    ["bills", "Tagihan"],
    ["transactions", "Transaksi pembayaran"],
    ["transaction_allocations", "Alokasi pembayaran"],
    ["cash_movements", "Arus kas"],
    ["audit_logs", "Log audit"]
  ];

  const ARCHIVE_STATUSES = ["nonaktif", "lulus", "keluar"];

  let context = null;
  let busy = false;
  let panelLoading = false;

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }

  function toast(message, type = "success") {
    const region = $("#toastRegion");

    if (!region) {
      alert(message);
      return;
    }

    const item = document.createElement("div");
    item.className = "toast " + type;
    item.textContent = message;
    region.append(item);

    setTimeout(() => item.remove(), 3500);
  }

  async function getContext() {
    const { data: userData, error: userError } =
      await db.auth.getUser();

    if (userError) throw userError;
    if (!userData.user) throw new Error("Sesi login tidak ditemukan.");

    const { data, error } = await db
      .from("memberships")
      .select("institution_id,role,is_active")
      .eq("user_id", userData.user.id)
      .eq("is_active", true)
      .limit(2);

    if (error) throw error;

    if (!data || data.length !== 1) {
      throw new Error("Keanggotaan lembaga aktif tidak ditemukan.");
    }

    context = {
      userId: userData.user.id,
      institutionId: data[0].institution_id,
      role: data[0].role
    };

    if (context.role !== "admin") {
      throw new Error("Fitur arsip dan cadangan hanya tersedia untuk Admin.");
    }

    return context;
  }


async function fetchAll(table, columns = "*") {
  const rows = [];
  let offset = 0;

  const key = table === "institutions"
    ? "id"
    : "institution_id";

  while (true) {
    const { data, error } = await db
      .from(table)
      .select(columns)
      .eq(key, context.institutionId)
      .range(offset, offset + 999);

    if (error) throw error;

    const batch = data || [];
    rows.push(...batch);

    if (batch.length < 1000) break;
    offset += 1000;
  }

  return rows;
}



async function countTable(table) {
  const key = table === "institutions"
    ? "id"
    : "institution_id";

  const { count, error } = await db
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq(key, context.institutionId);

  if (error) throw error;

  return Number(count || 0);
}


  async function countStudentStatus(status) {
    const { count, error } = await db
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("institution_id", context.institutionId)
      .eq("status", status);

    if (error) throw error;
    return Number(count || 0);
  }

  function formatNumber(value) {
    return new Intl.NumberFormat("id-ID").format(Number(value || 0));
  }

  function createPanel() {
    const panel = document.createElement("section");

    panel.id = "capacityArchivePanel";
    panel.className = "panel cap-panel";

    panel.innerHTML = `
      <div class="cap-heading">
        <div>
          <span class="set-section-icon">▤</span>
          <h2>Kapasitas Data dan Arsip</h2>
          <p>
            Pantau jumlah data lembaga dan buat cadangan sebelum
            melakukan perubahan besar pada data.
          </p>
        </div>
        <button type="button" class="btn btn-outline" data-cap-refresh>
          ↻ Perbarui
        </button>
      </div>

      <div id="capContent">
        <div class="cap-loading">
          <span class="set-spinner"></span>
          <b>Memuat jumlah data...</b>
        </div>
      </div>
    `;

    const form = $("#institutionSettingsForm");
    const appearance = $("#appearanceSettingsPanel");

    if (appearance) {
      appearance.insertAdjacentElement("afterend", panel);
    } else if (form) {
      form.insertAdjacentElement("afterend", panel);
    }

    return panel;
  }

  function countCard(label, value, description) {
    return `
      <article class="cap-count-card">
        <span>${esc(label)}</span>
        <b>${formatNumber(value)}</b>
        <small>${esc(description)}</small>
      </article>
    `;
  }

  async function loadCounts() {
    if (panelLoading) return;

    const panel = $("#capacityArchivePanel");
    if (!panel) return;

    panelLoading = true;

    const content = $("#capContent", panel);
    if (content) {
      content.innerHTML = `
        <div class="cap-loading">
          <span class="set-spinner"></span>
          <b>Menghitung data lembaga...</b>
        </div>
      `;
    }

    try {
      await getContext();

      const results = await Promise.all(
        TABLES.map(async ([table, label]) => ({
          table,
          label,
          count: await countTable(table)
        }))
      );

      const [active, nonactive, graduated, left] = await Promise.all([
        countStudentStatus("aktif"),
        countStudentStatus("nonaktif"),
        countStudentStatus("lulus"),
        countStudentStatus("keluar")
      ]);

      const archived = nonactive + graduated + left;

      const rows = results.map(item => `
        <tr>
          <td>${esc(item.label)}</td>
          <td class="cap-number">${formatNumber(item.count)}</td>
        </tr>
      `).join("");

      if (!content) return;

      content.innerHTML = `
        <div class="cap-summary-grid">
          ${countCard("Santri aktif", active, "Masih terdaftar aktif")}
          ${countCard("Santri diarsipkan", archived, "Nonaktif, lulus, dan keluar")}
          ${countCard("Seluruh data santri", active + archived, "Data aktif dan arsip")}
        </div>

        <div class="cap-table-wrap">
          <div class="cap-subheading">
            <div>
              <h3>Jumlah data database</h3>
              <p>Jumlah baris yang dapat dibaca oleh akun Admin lembaga ini.</p>
            </div>
          </div>

          <table class="cap-table">
            <thead>
              <tr>
                <th>JENIS DATA</th>
                <th>JUMLAH BARIS</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>

        <div class="cap-archive-box">
          <div>
            <h3>Arsip santri</h3>
            <p>
              Santri dengan status Nonaktif, Lulus, atau Keluar
              tetap disimpan agar riwayat pembayaran dan audit tidak terputus.
            </p>
          </div>

          <div class="cap-status-list">
            <span>Nonaktif <b>${formatNumber(nonactive)}</b></span>
            <span>Lulus <b>${formatNumber(graduated)}</b></span>
            <span>Keluar <b>${formatNumber(left)}</b></span>
          </div>

          <button type="button" class="btn btn-outline"
            data-cap-export-archive>
            ↓ Ekspor arsip santri (CSV)
          </button>
        </div>

        <div class="cap-backup-box">
          <div>
            <h3>Cadangan data lembaga</h3>
            <p>
              Unduh satu file JSON berisi data lembaga, anggota,
              santri, tagihan, transaksi, alokasi, arus kas, dan log audit.
            </p>
            <small>
              File ini berisi data database dan referensi lokasi file.
              Foto serta bukti pembayaran yang tersimpan di Storage
              tidak ikut diunduh.
            </small>
          </div>

          <button type="button" class="btn btn-primary"
            data-cap-export-backup>
            ↓ Unduh cadangan lengkap
          </button>
        </div>

        <div class="cap-notice">
          <b>Catatan kapasitas</b>
          <p>
            Jumlah baris di atas bukan sisa kuota paket Supabase.
            Kapasitas database, penyimpanan file, bandwidth, dan
            penggunaan layanan memiliki pengukuran yang berbeda.
            Periksa halaman Usage di Dashboard Supabase untuk angka
            kuota dan pemakaian sebenarnya.
          </p>
        </div>

        <div class="cap-safety-note">
          <span>✓</span>
          <p>
            Tidak ada data yang dihapus oleh halaman ini.
            Transaksi, tagihan, dan log audit tetap dipertahankan.
          </p>
        </div>
      `;

    } catch (error) {
      console.error("Kapasitas data:", error);

      if (content) {
        content.innerHTML = `
          <div class="cap-error">
            <b>Jumlah data belum dapat dimuat.</b>
            <p>${esc(error.message || "Terjadi kesalahan.")}</p>
            <button class="btn btn-primary" type="button"
              data-cap-refresh>
              Coba lagi
            </button>
          </div>
        `;
      }

    } finally {
      panelLoading = false;
    }
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);

    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;

    document.body.append(anchor);
    anchor.click();
    anchor.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function timestamp() {
    return new Date().toISOString().replace(/[:.]/g, "-");
  }

  function csvCell(value) {
    let text = value == null ? "" : String(value);

    if (/^[=+\-@]/.test(text)) {
      text = "'" + text;
    }

    return '"' + text.replace(/"/g, '""') + '"';
  }

  async function exportArchive() {
    if (busy) return;

    busy = true;

    try {
      await getContext();

      const rows = await fetchAll("students", "*");
      const archived = rows.filter(row =>
        ARCHIVE_STATUSES.includes(row.status)
      );

      if (!archived.length) {
        toast("Belum ada santri yang masuk kategori arsip.", "error");
        return;
      }

      const columns = Object.keys(archived[0]);

      const csv = [
        columns.map(csvCell).join(","),
        ...archived.map(row =>
          columns.map(column => csvCell(row[column])).join(",")
        )
      ].join("\r\n");

      downloadFile(
        `arsip-santri-${timestamp()}.csv`,
        "\uFEFF" + csv,
        "text/csv;charset=utf-8"
      );

      toast(`${archived.length} data arsip santri siap diunduh.`);

    } catch (error) {
      console.error("Ekspor arsip:", error);
      toast(error.message || "Ekspor arsip gagal.", "error");

    } finally {
      busy = false;
    }
  }

  async function exportBackup() {
    if (busy) return;

    const button = $("[data-cap-export-backup]");
    busy = true;

    if (button) {
      button.disabled = true;
      button.textContent = "Menyiapkan cadangan...";
    }

    try {
      await getContext();

      const backup = {
        application: "Sistem Pengelolaan Pembayaran Santri",
        backup_version: 1,
        institution_id: context.institutionId,
        generated_at: new Date().toISOString(),
        note: "Cadangan data database. File Storage foto dan bukti pembayaran tidak disertakan.",
        tables: {}
      };

      for (const [table] of TABLES) {
        backup.tables[table] = await fetchAll(table, "*");
      }

      const content = JSON.stringify(backup, null, 2);

      downloadFile(
        `cadangan-pembayaran-santri-${timestamp()}.json`,
        content,
        "application/json;charset=utf-8"
      );

      toast("Cadangan data berhasil disiapkan.");

    } catch (error) {
      console.error("Ekspor cadangan:", error);
      toast(error.message || "Cadangan data gagal dibuat.", "error");

    } finally {
      busy = false;

      const currentButton = $("[data-cap-export-backup]");
      if (currentButton) {
        currentButton.disabled = false;
        currentButton.textContent = "↓ Unduh cadangan lengkap";
      }
    }
  }

  function ensurePanel() {
    if (!$("#institutionSettingsForm")) return;
    if ($("#capacityArchivePanel")) return;

    createPanel();
    loadCounts();
  }

  document.addEventListener("click", event => {
    if (event.target.closest("[data-cap-refresh]")) {
      event.preventDefault();
      event.stopPropagation();
      loadCounts();
      return;
    }

    if (event.target.closest("[data-cap-export-archive]")) {
      event.preventDefault();
      event.stopPropagation();
      exportArchive();
      return;
    }

    if (event.target.closest("[data-cap-export-backup]")) {
      event.preventDefault();
      event.stopPropagation();
      exportBackup();
    }
  });

  const page = $("#pageContent");

  if (page) {
    const observer = new MutationObserver(() => {
      ensurePanel();
    });

    observer.observe(page, {
      childList: true,
      subtree: true
    });
  }

  db.auth.onAuthStateChange(() => {
    context = null;
  });
})();
