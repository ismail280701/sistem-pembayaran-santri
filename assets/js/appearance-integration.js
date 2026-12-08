
(() => {
  "use strict";

  const cfg = window.SUPABASE_CONFIG;

  if (!window.supabase || !cfg) {
    console.error("Appearance: Supabase SDK/config tidak ditemukan.");
    return;
  }

  const db = window.supabase.createClient(cfg.url, cfg.publishableKey);
  const $ = (selector, root = document) => root.querySelector(selector);

  const THEMES = {
    "navy-gold": {
      label: "Navy & Gold",
      navy: "#10243a",
      navy2: "#193650",
      teal: "#247a69",
      tealSoft: "#e8f4f0",
      gold: "#d5aa55"
    },
    teal: {
      label: "Teal",
      navy: "#123b3a",
      navy2: "#1d5a54",
      teal: "#247a69",
      tealSoft: "#e8f4f0",
      gold: "#d5aa55"
    },
    blue: {
      label: "Biru",
      navy: "#142d4e",
      navy2: "#1e4772",
      teal: "#376d9b",
      tealSoft: "#eaf2fa",
      gold: "#d5aa55"
    },
    maroon: {
      label: "Maroon",
      navy: "#3c1e2a",
      navy2: "#5a2d3d",
      teal: "#8b4252",
      tealSoft: "#f8edf0",
      gold: "#d5aa55"
    }
  };

  const BACKGROUNDS = {
    soft: "Lembut",
    plain: "Polos",
    warm: "Hangat",
    green: "Hijau",
    blue: "Biru"
  };

let context = null;
let currentSettings = null;
let loadingContext = null;
let saving = false;
let renderingSettingsPanel = false;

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

    const element = document.createElement("div");
    element.className = "toast " + type;
    element.textContent = message;
    region.append(element);

    setTimeout(() => element.remove(), 3500);
  }

  async function getContext() {
    if (loadingContext) return loadingContext;

    loadingContext = (async () => {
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

      return context;
    })();

    try {
      return await loadingContext;
    } finally {
      loadingContext = null;
    }
  }

  async function loadSettings(force = false) {
    await getContext();

    if (
      !force &&
      currentSettings &&
      currentSettings.institution_id === context.institutionId
    ) {
      return currentSettings;
    }

    const { data, error } = await db
      .from("institution_settings")
      .select(
        "institution_id,dashboard_message,dashboard_theme,dashboard_background_style"
      )
      .eq("institution_id", context.institutionId)
      .maybeSingle();

    if (error) throw error;

    currentSettings = {
      institution_id: context.institutionId,
      dashboard_message: data?.dashboard_message || "",
      dashboard_theme: THEMES[data?.dashboard_theme]
        ? data.dashboard_theme
        : "navy-gold",
      dashboard_background_style: BACKGROUNDS[data?.dashboard_background_style]
        ? data.dashboard_background_style
        : "soft"
    };

    return currentSettings;
  }

  function applyTheme(themeName) {
    const theme = THEMES[themeName] || THEMES["navy-gold"];
    const root = document.documentElement;

    root.style.setProperty("--navy", theme.navy);
    root.style.setProperty("--navy2", theme.navy2);
    root.style.setProperty("--teal", theme.teal);
    root.style.setProperty("--teal-soft", theme.tealSoft);
    root.style.setProperty("--gold", theme.gold);
  }

  function applyDashboardMessage(root, settings) {
    if (!root) return;

    const heading = $(".page-heading", root);
    if (!heading) return;

    let banner = $("#appearanceDashboardMessage", root);

    if (!settings.dashboard_message.trim()) {
      banner?.remove();
      return;
    }

    if (!banner) {
      banner = document.createElement("section");
      banner.id = "appearanceDashboardMessage";
      banner.className = "appearance-dashboard-message";

      heading.insertAdjacentElement("afterend", banner);
    }

    banner.className =
      "appearance-dashboard-message appearance-bg-" +
      settings.dashboard_background_style;

    const label = document.createElement("span");
    label.className = "appearance-message-label";
    label.textContent = "PESAN DARI LEMBAGA";

    const message = document.createElement("p");
    message.textContent = settings.dashboard_message;

    banner.replaceChildren(label, message);
  }

  async function applyDashboardAppearance() {
    const root = $("#dashLiveRoot");
    if (!root) return;

    try {
      const settings = await loadSettings();

      applyTheme(settings.dashboard_theme);
      applyDashboardMessage(root, settings);
    } catch (error) {
      console.warn("Pengaturan tampilan Dashboard:", error);
    }
  }

  function buildSettingsPanel(settings) {
    const panel = document.createElement("section");

    panel.id = "appearanceSettingsPanel";
    panel.className = "panel set-panel app-appearance-panel";

    panel.innerHTML = `
      <div class="set-section-head">
        <div>
          <span class="set-section-icon">✦</span>
          <h2>Tampilan Dashboard</h2>
          <p>
            Atur pesan motivasi dan warna aplikasi yang digunakan
            oleh seluruh pengguna lembaga.
          </p>
        </div>
      </div>

      <form id="appearanceSettingsForm">

        <div class="set-grid">
          <label class="set-field set-full">
            <span>Pesan motivasi Dashboard</span>
            <textarea
              name="dashboard_message"
              maxlength="180"
              rows="3"
              placeholder="Contoh: Mari bersama-sama meningkatkan kedisiplinan dan semangat belajar santri."
            >${esc(settings.dashboard_message)}</textarea>
            <small>Maksimal 180 karakter. Kosongkan jika tidak ingin menampilkan pesan.</small>
          </label>

          <label class="set-field">
            <span>Warna tema aplikasi</span>
            <select name="dashboard_theme">
              ${Object.entries(THEMES).map(([value, theme]) => `
                <option value="${value}"
                  ${settings.dashboard_theme === value ? "selected" : ""}>
                  ${theme.label}
                </option>
              `).join("")}
            </select>
          </label>

          <label class="set-field">
            <span>Gaya latar pesan Dashboard</span>
            <select name="dashboard_background_style">
              ${Object.entries(BACKGROUNDS).map(([value, label]) => `
                <option value="${value}"
                  ${settings.dashboard_background_style === value ? "selected" : ""}>
                  ${label}
                </option>
              `).join("")}
            </select>
          </label>
        </div>

        <div class="appearance-preview-wrap">
          <span class="appearance-preview-title">Pratinjau pesan</span>
          <div class="appearance-preview appearance-bg-${settings.dashboard_background_style}"
               id="appearancePreview">
            <span>PESAN DARI LEMBAGA</span>
            <p id="appearancePreviewText">
              ${esc(settings.dashboard_message || "Pesan motivasi akan tampil di sini.")}
            </p>
          </div>
        </div>

        <div class="set-save-row">
          <span class="set-save-note">
            Perubahan akan berlaku untuk semua pengguna lembaga.
          </span>
          <button
            class="btn btn-primary"
            type="submit"
            id="appearanceSaveButton">
            Simpan tampilan
          </button>
        </div>
      </form>
    `;

    const form = $("#appearanceSettingsForm", panel);

    form.addEventListener("input", updatePreview);
    form.addEventListener("change", updatePreview);

    form.addEventListener("submit", event => {
      event.preventDefault();
      saveAppearance(form);
    });

    return panel;
  }

  function updatePreview() {
    const form = $("#appearanceSettingsForm");
    const preview = $("#appearancePreview");
    const previewText = $("#appearancePreviewText");

    if (!form || !preview || !previewText) return;

    const data = new FormData(form);
    const message = String(data.get("dashboard_message") || "").trim();
    const background = String(data.get("dashboard_background_style") || "soft");

    previewText.textContent =
      message || "Pesan motivasi akan tampil di sini.";

    preview.className =
      "appearance-preview appearance-bg-" +
      (BACKGROUNDS[background] ? background : "soft");
  }


async function renderSettingsPanel() {
  const form = $("#institutionSettingsForm");

  if (
    !form ||
    $("#appearanceSettingsPanel") ||
    renderingSettingsPanel
  ) {
    return;
  }

  // Mencegah beberapa card dibuat bersamaan.
  renderingSettingsPanel = true;

  try {
    await getContext();

    const settings = await loadSettings(true);
    const panel = buildSettingsPanel(settings);

    // Pastikan card belum dibuat oleh proses lain.
    if (!$("#appearanceSettingsPanel")) {
      form.insertAdjacentElement("afterend", panel);
    }

  } catch (error) {
    console.error("Memuat pengaturan tampilan:", error);

    if (!$("#appearanceSettingsPanel")) {
      const panel = document.createElement("section");

      panel.id = "appearanceSettingsPanel";
      panel.className = "panel set-panel";

      panel.innerHTML = `
        <b>Pengaturan tampilan belum dapat dimuat.</b>
        <p>${esc(error.message || "Terjadi kesalahan.")}</p>
      `;

      form.insertAdjacentElement("afterend", panel);
    }

  } finally {
    renderingSettingsPanel = false;
  }
}


  async function saveAppearance(form) {
    if (saving) return;

    try {
      await getContext();

      if (context.role !== "admin") {
        toast("Hanya Admin yang dapat mengubah tampilan.", "error");
        return;
      }

      const data = new FormData(form);

      const message = String(
        data.get("dashboard_message") || ""
      ).trim();

      const theme = String(
        data.get("dashboard_theme") || ""
      );

      const background = String(
        data.get("dashboard_background_style") || ""
      );

      if (message.length > 180) {
        toast("Pesan motivasi maksimal 180 karakter.", "error");
        return;
      }

      if (!THEMES[theme]) {
        toast("Pilihan tema tidak valid.", "error");
        return;
      }

      if (!BACKGROUNDS[background]) {
        toast("Pilihan latar tidak valid.", "error");
        return;
      }

      saving = true;

      const button = $("#appearanceSaveButton");
      if (button) {
        button.disabled = true;
        button.textContent = "Menyimpan...";
      }

      const payload = {
        institution_id: context.institutionId,
        dashboard_message: message || null,
        dashboard_theme: theme,
        dashboard_background_style: background,
        updated_at: new Date().toISOString()
      };

      const { error } = await db
        .from("institution_settings")
        .upsert(payload, {
          onConflict: "institution_id"
        });

      if (error) throw error;

      currentSettings = {
        institution_id: context.institutionId,
        dashboard_message: message,
        dashboard_theme: theme,
        dashboard_background_style: background
      };

      applyTheme(theme);

      document.dispatchEvent(
        new CustomEvent("institution-appearance-updated")
      );

      toast("Pengaturan tampilan berhasil disimpan.");

      await renderSettingsPanelRefresh();

    } catch (error) {
      console.error("Simpan tampilan:", error);
      toast(error.message || "Pengaturan tampilan gagal disimpan.", "error");

    } finally {
      saving = false;

      const button = $("#appearanceSaveButton");
      if (button) {
        button.disabled = false;
        button.textContent = "Simpan tampilan";
      }
    }
  }

  async function renderSettingsPanelRefresh() {
    const oldPanel = $("#appearanceSettingsPanel");
    if (!oldPanel) return;

    const form = $("#institutionSettingsForm");
    oldPanel.remove();

    if (form) {
      await renderSettingsPanel();
    }
  }

  function observePage() {
    const page = $("#pageContent");
    if (!page) return;

    const observer = new MutationObserver(() => {
      if ($("#institutionSettingsForm")) {
        renderSettingsPanel();
      }

      if ($("#dashLiveRoot")) {
        applyDashboardAppearance();
      }
    });

    observer.observe(page, {
      childList: true,
      subtree: true
    });
  }

  document.addEventListener(
    "institution-appearance-updated",
    () => {
      applyDashboardAppearance();
    }
  );

  db.auth.onAuthStateChange(() => {
    context = null;
    currentSettings = null;
    loadingContext = null;

    Promise.resolve().then(() => {
      applyDashboardAppearance();
    });
  });

  observePage();

  // Terapkan tema sejak awal sesi jika pengguna sudah login.
  applyDashboardAppearance();
})();
