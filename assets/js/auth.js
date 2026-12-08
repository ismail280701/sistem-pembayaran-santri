
(() => {
  "use strict";

  const cfg = window.SUPABASE_CONFIG;

  if (!window.supabase || !cfg) {
    console.error("Supabase SDK/config tidak tersedia.");
    return;
  }

  const db = window.supabase.createClient(
    cfg.url,
    cfg.publishableKey
  );

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  let member = null;
  let institution = null;
  let busy = false;

  const roleNames = {
    admin: "Admin",
    pimpinan: "Pimpinan / Pengawas",
    petugas: "Petugas Pembayaran"
  };

  function status(message, type = "info") {
    let el = $("#authStatus");

    if (!el) {
      el = document.createElement("div");
      el.id = "authStatus";
      el.className = "auth-status";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");

      $("#loginForm")?.insertAdjacentElement("afterend", el);
    }

    el.textContent = message;
    el.dataset.type = type;
    el.classList.add("is-visible");
  }

  function clearStatus() {
    const el = $("#authStatus");

    if (el) {
      el.textContent = "";
      el.classList.remove("is-visible");
    }
  }

  function prepareForm() {
    const label = $('label[for="username"]');
    const input = $("#username");

    if (label) label.textContent = "Email";

    if (input) {
      input.type = "email";
      input.name = "email";
      input.autocomplete = "email";
      input.inputMode = "email";
      input.placeholder = "nama@email.com";
    }

    $(".demo-note")?.classList.add("auth-demo-hidden");

    const button = $('#loginForm button[type="submit"]');

    if (button) {
      button.dataset.original = button.innerHTML;
    }
  }

  function setBusy(value) {
    busy = value;

    const button = $('#loginForm button[type="submit"]');

    if (!button) return;

    button.disabled = value;

    button.innerHTML = value
      ? 'Memeriksa akun <span class="auth-spinner"></span>'
      : (
          button.dataset.original ||
          'Masuk <span>→</span>'
        );
  }

  function applyIdentity() {
    if (!member || !institution) return;

    const name =
      member.full_name ||
      member.username ||
      "Pengguna";

    const role =
      roleNames[member.role] ||
      member.role;

    ["#userName", "#topUserName"].forEach(selector => {
      const el = $(selector);

      if (el) el.textContent = name;
    });

    ["#userRole", "#topUserRole"].forEach(selector => {
      const el = $(selector);

      if (el) el.textContent = role;
    });

    const institutionName = $("#institutionName");

    if (institutionName) {
      institutionName.textContent =
        institution.name || "Lembaga";
    }

    document.querySelectorAll(
      ".profile-mini .avatar, .top-user .avatar"
    ).forEach(el => {
      el.textContent = name
        .split(/\s+/)
        .slice(0, 2)
        .map(x => x[0] || "")
        .join("")
        .toUpperCase();
    });

    const footer = $(".app-footer span:last-child");

    if (footer) {
      footer.textContent =
        "Sesi Supabase aktif · Modul data terintegrasi";
    }
  }

  function roleMenu() {
    if (!member) return;

    const allowed = {
      admin: [
        "dashboard",
        "students",
        "staff",
        "paymentTypes",
        "transactions",
        "finance",
        "reports",
        "settings"
      ],

      pimpinan: [
        "dashboard",
        "students",
        "staff"
      ],

      petugas: [
        "dashboard",
        "students"
      ]
    }[member.role] || [];

    document
      .querySelectorAll("#mainNav [data-page]")
      .forEach(el => {
        el.hidden = !allowed.includes(el.dataset.page);
      });

    /*
      Menu riwayat pembayaran dan laporan untuk Pimpinan
      dibuat oleh modul integrasi masing-masing.

      Modul tersebut mengatur hak akses:
      - Pimpinan hanya melihat data.
      - Pimpinan tidak dapat membatalkan transaksi.
      - Pimpinan tidak dapat menyimpan laporan PDF.
    */
  }

  function enterApp() {
    const trigger = document.querySelector(
      `[data-demo-role="${member.role}"]`
    );

    if (!trigger) {
      status(
        "Pemuat tampilan aplikasi tidak ditemukan. Muat ulang halaman.",
        "error"
      );

      return;
    }

    /*
      Tombol ini hanya digunakan untuk membuka
      kerangka tampilan aplikasi yang sudah ada.
      Data modul tetap dimuat oleh integrasi Supabase.
    */
    trigger.click();

    applyIdentity();
    roleMenu();
  }

  async function loadMember(user) {
    const { data: membership, error: membershipError } =
      await db
        .from("memberships")
        .select(
          "id,institution_id,user_id,full_name,username,role,is_active"
        )
        .eq("user_id", user.id)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();

    if (membershipError) throw membershipError;

    if (!membership) {
      await db.auth.signOut();

      throw new Error(
        "Akun belum memiliki keanggotaan lembaga aktif. Hubungi administrator."
      );
    }

    if (
      !["admin", "pimpinan", "petugas"].includes(
        membership.role
      )
    ) {
      await db.auth.signOut();

      throw new Error("Role akun tidak dikenali.");
    }

    const { data: institutionData, error: institutionError } =
      await db
        .from("institutions")
        .select("id,name,address")
        .eq("id", membership.institution_id)
        .single();

    if (institutionError) throw institutionError;

    member = membership;
    institution = institutionData;
  }

  async function login(email, password) {
    const { data, error } =
      await db.auth.signInWithPassword({
        email,
        password
      });

    if (error) throw error;

    if (!data.user) {
      throw new Error("Data pengguna tidak ditemukan.");
    }

    await loadMember(data.user);

    clearStatus();

    $("#loginScreen")?.classList.add("hidden");

    enterApp();
  }

  async function logout() {
    const { error } = await db.auth.signOut();

    if (error) {
      status(error.message, "error");
      return;
    }

    member = null;
    institution = null;

    $("#appShell")?.classList.add("hidden");
    $("#loginScreen")?.classList.remove("hidden");

    if ($("#username")) $("#username").value = "";
    if ($("#password")) $("#password").value = "";

    status(
      "Kamu sudah keluar dari aplikasi.",
      "success"
    );
  }

  document.addEventListener("submit", async event => {
    if (event.target.id !== "loginForm") return;

    event.preventDefault();
    event.stopImmediatePropagation();

    if (busy) return;

    const email = $("#username")?.value.trim();
    const password = $("#password")?.value;

    if (!email || !password) {
      status(
        "Masukkan email dan password.",
        "error"
      );

      return;
    }

    clearStatus();
    setBusy(true);

    try {
      await login(email, password);
    } catch (error) {
      console.error("Login gagal:", error);

      const message =
        error.message?.includes(
          "Invalid login credentials"
        )
          ? "Email atau password salah."
          : (
              error.message ||
              "Login gagal. Periksa koneksi dan akun."
            );

      status(message, "error");
    } finally {
      setBusy(false);
    }
  }, true);

  document.addEventListener("click", event => {
    const logoutButton = event.target.closest(
      '[data-action="logout"]'
    );

    if (logoutButton) {
      event.preventDefault();
      event.stopImmediatePropagation();

      logout();
    }
  }, true);

  const observer = new MutationObserver(() => {
    if (
      $("#appShell") &&
      !$("#appShell").classList.contains("hidden") &&
      member
    ) {
      applyIdentity();
      roleMenu();
    }
  });

  if ($("#pageContent")) {
    observer.observe($("#pageContent"), {
      childList: true
    });
  }

  db.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" && !session) {
      member = null;
      institution = null;

      $("#appShell")?.classList.add("hidden");
      $("#loginScreen")?.classList.remove("hidden");
    }
  });

  prepareForm();

  (async () => {
    try {
      const { data, error } = await db.auth.getSession();

      if (error) throw error;

      if (data.session?.user) {
        await loadMember(data.session.user);

        $("#loginScreen")?.classList.add("hidden");

        enterApp();
      }
    } catch (error) {
      console.error("Pemulihan sesi:", error);

      status(
        error.message || "Sesi tidak dapat dipulihkan.",
        "error"
      );
    }
  })();

})();
