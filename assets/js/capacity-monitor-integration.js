
(() => {
  "use strict";

  const core = window.SPS_CORE;
  if (!core?.db) return;

  const db = core.db;
  const DB_LIMIT = 500 * 1024 * 1024;
  const STORAGE_LIMIT = 1024 * 1024 * 1024;

  let loading = false;

  function formatBytes(bytes) {
    const value = Number(bytes || 0);
    if (value >= 1024 ** 3) {
      return (value / (1024 ** 3)).toLocaleString("id-ID", {
        maximumFractionDigits: 2
      }) + " GB";
    }
    return (value / (1024 ** 2)).toLocaleString("id-ID", {
      maximumFractionDigits: 2
    }) + " MB";
  }

  function percent(bytes, limit) {
    return Math.max(0, Number(bytes || 0) / limit * 100);
  }

  function state(value) {
    if (value >= 95) return "critical";
    if (value >= 80) return "warning";
    return "safe";
  }

  function label(value) {
    if (value >= 95) return "Kritis";
    if (value >= 80) return "Perlu perhatian";
    return "Aman";
  }

  function card(title, used, limit, description) {
    const value = percent(used, limit);
    const shown = Math.min(value, 100);
    const status = state(value);

    return `
      <article class="cap-usage-card ${status}">
        <div class="cap-usage-head">
          <b>${title}</b>
          <span>${label(value)}</span>
        </div>

        <strong>${formatBytes(used)}</strong>
        <small>${description}</small>

        <div class="cap-usage-track">
          <span style="width:${shown}%"></span>
        </div>

        <div class="cap-usage-foot">
          <span>${value.toFixed(1)}% terpakai</span>
          <span>Batas ${formatBytes(limit)}</span>
        </div>
      </article>
    `;
  }

  async function render() {
    const target = document.querySelector("#capContent");

    if (
      loading ||
      !target ||
      !target.querySelector(".cap-summary-grid") ||
      target.querySelector("#capUsageMonitor")
    ) return;

    loading = true;

    try {
      const context = await core.getContext();

      if (context.role !== "admin") {
        throw new Error("Hanya Admin yang dapat melihat kapasitas.");
      }

      const { data, error } = await db.rpc("sps_usage_metrics");

      if (error) throw error;

      const currentTarget = document.querySelector("#capContent");
      if (!currentTarget) return;

      const database = Number(data?.database_bytes || 0);
      const storage = Number(data?.storage_bytes || 0);
      const objects = Number(data?.storage_objects || 0);

      const panel = document.createElement("section");
      panel.id = "capUsageMonitor";
      panel.className = "cap-usage-monitor";

      panel.innerHTML = `
        <div class="cap-usage-title">
          <div>
            <h3>Pemakaian kapasitas Supabase</h3>
            <p>Estimasi pemakaian project berdasarkan data saat ini.</p>
          </div>
          <button type="button" class="btn btn-outline"
            data-cap-usage-refresh>↻</button>
        </div>

        <div class="cap-usage-grid">
          ${card(
            "Database",
            database,
            DB_LIMIT,
            "Patokan kuota database Free"
          )}

          ${card(
            "File Storage",
            storage,
            STORAGE_LIMIT,
            objects.toLocaleString("id-ID") + " file tersimpan"
          )}
        </div>

        <div class="cap-usage-note">
          <b>Perhatikan batas penggunaan</b>
          <p>
            80%: mulai evaluasi dan siapkan cadangan.
            95%: segera periksa Dashboard Supabase dan kurangi
            penggunaan yang tidak diperlukan.
          </p>
          <p>
            Peringatan ini tidak menghentikan pencatatan pembayaran.
            Angka resmi pemakaian dan Egress tetap diperiksa melalui
            menu Usage di Dashboard Supabase.
          </p>
        </div>
      `;

      currentTarget.prepend(panel);

    } catch (error) {
      console.error("Pemantauan kapasitas:", error);

      const currentTarget = document.querySelector("#capContent");
      if (currentTarget && !currentTarget.querySelector("#capUsageMonitor")) {
        const message = document.createElement("p");
        message.className = "cap-usage-error";
        message.textContent =
          "Metrik kapasitas belum dapat dimuat. " +
          (error.message || "Periksa koneksi dan akses Admin.");
        currentTarget.prepend(message);
      }

    } finally {
      loading = false;
    }
  }

  document.addEventListener("click", event => {
    if (!event.target.closest("[data-cap-usage-refresh]")) return;

    event.preventDefault();
    document.querySelector("#capUsageMonitor")?.remove();
    render();
  });

  const observer = new MutationObserver(render);

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });

})();
