
(() => {
  "use strict";

  const cfg = window.SUPABASE_CONFIG;
  if (!window.supabase || !cfg || !window.SPS_CORE?.db) {
  document.body.classList.remove("sps-auth-booting");
  console.error("Supabase SDK/config tidak tersedia.");
  return;
}
const db = window.SPS_CORE.db;
  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const LAST_PAGE_KEY = "sps_last_page";
  function finishBoot() {
  document.body.classList.remove("sps-auth-booting");
}
  let member = null;
  let institution = null;
  let busy = false;

  const roleNames = {
    admin: "Admin",
    pimpinan: "Pimpinan / Pengawas",
    petugas: "Petugas Pembayaran"
  };


const allowedPages = {
  admin: [
    "dashboard",
    "students",
    "staff",
    "paymentTypes",
    "bills",
    "transactions",
    "paymentHistory",
    "finance",
    "reports",
    "settings",
    "audit"
  ],

  pimpinan: [
    "dashboard",
    "students",
    "staff",
    "bills",
    "transactions",
    "paymentHistory",
    "finance",
    "reports",
    "audit"
  ],

  petugas: [
    "dashboard",
    "students",
    "transactions",
    "paymentEntry",
    "paymentHistory"
  ]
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

function saveLastPage(page) {
  if (!member) return;

  if (!allowedPages[member.role]?.includes(page)) {
    return;
  }

  try {
    sessionStorage.setItem(LAST_PAGE_KEY, page);
  } catch (error) {
    console.warn("Gagal menyimpan halaman terakhir:", error);
  }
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

    const allowed = allowedPages[member.role] || [];

    document.querySelectorAll("#mainNav [data-page]")
      .forEach(el => {
        el.hidden = !allowed.includes(el.dataset.page);
      });
  }
    function enterApp() {
    if (!member || !institution) {
      status("Identitas pengguna belum tersedia.", "error");
      return;
    }

    if (!window.SPS_APP || typeof window.SPS_APP.enter !== "function") {
      status("Pemuat aplikasi belum siap. Muat ulang halaman.", "error");
      return;
    }

    $("#toastRegion")?.replaceChildren();

    // Membuka aplikasi melalui fungsi resmi, bukan tombol demo tersembunyi.
    window.SPS_APP.enter(member.role);

    applyIdentity();
    roleMenu();

    finishBoot();
  }

  async function loadMember(user) {
    const {
      data: membership,
      error: membershipError
    } = await db
      .from("memberships")
      .select(
        "id,institution_id,user_id,full_name,username,role,is_active"
      )
      .eq("user_id", user.id)
      .eq("is_active", true)
      .limit(2)
      .maybeSingle();

    if (membershipError) throw membershipError;

    if (!membership) {
      await db.auth.signOut();

      throw new Error(
        "Keanggotaan lembaga aktif tidak ditemukan. Hubungi administrator."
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

    const {
      data: institutionData,
      error: institutionError
    } = await db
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

  function closeProfileAndModals() {
    $("#modalBackdrop")?.classList.add("hidden");

    const modalBody = $("#modalBody");

    if (modalBody) {
      modalBody.replaceChildren();
    }

    document.querySelectorAll(".detail-sheet").forEach(el => {
      el.remove();
    });
  }

function showLoginScreen() {
  member = null;
  institution = null;

  // Tutup seluruh tampilan yang mungkin tertinggal.
  closeProfileAndModals();

  $("#sidebar")?.classList.remove("open");
  $(".mobile-overlay")?.classList.remove("active");

  document.querySelectorAll(".detail-sheet, #staffModal").forEach(el => {
    el.remove();
  });

  // Kembalikan tampilan aplikasi ke halaman login.
  $("#appShell")?.classList.add("hidden");
  $("#loginScreen")?.classList.remove("hidden");

  // Bersihkan form login.
  if ($("#username")) $("#username").value = "";
  if ($("#password")) $("#password").value = "";

  // Bersihkan status tombol dan notifikasi.
  setBusy(false);
  clearStatus();

  $("#toastRegion")?.replaceChildren();

  try {
    sessionStorage.removeItem(LAST_PAGE_KEY);
  } catch (_) {}

  // Pastikan halaman dapat menerima interaksi kembali.
  document.body.style.overflow = "";
}

  async function logout() {
    const button = document.querySelector(
      '[data-action="logout"]'
    );

    if (button) button.disabled = true;

    try {
      const { error } = await db.auth.signOut();

      if (error) throw error;

      showLoginScreen();

      status(
        "Kamu berhasil logout dari aplikasi.",
        "success"
      );

    } catch (error) {
      console.error("Logout gagal:", error);

      if (button) button.disabled = false;

      status(
        error.message || "Logout gagal. Silakan coba lagi.",
        "error"
      );
    }
  }

  // Simpan semua jenis navigasi, termasuk menu khusus dari modul integrasi.
  document.addEventListener("click", event => {
    if (!member) return;

    const nav = event.target.closest(
      "[data-page], [data-pay-nav], #billsNavigation, #financeNavigation, #reportsNavigation, #auditNavigation"
    );

    if (!nav) return;

    let page = nav.dataset.page || "";

    if (nav.id === "billsNavigation") {
      page = "bills";
    } else if (nav.id === "financeNavigation") {
      page = "finance";
    } else if (nav.id === "reportsNavigation") {
      page = "reports";
    } else if (nav.id === "paymentEntryNavigation") {
      page = "paymentEntry";
    } else if (nav.id === "paymentHistoryNavigation") {
      page = "paymentHistory";
    }
    else if (nav.id === "auditNavigation") {
  page = "audit";
}
    if (page) saveLastPage(page);
  }, true);

  // Login.
  document.addEventListener("submit", async event => {
    if (event.target.id !== "loginForm") return;

    event.preventDefault();
    event.stopImmediatePropagation();

    if (busy) return;

    const email = $("#username")?.value.trim();
    const password = $("#password")?.value;

    if (!email || !password) {
      status("Masukkan email dan password.", "error");
      return;
    }

    clearStatus();
    setBusy(true);

    try {
      await login(email, password);

    } catch (error) {
      console.error("Login gagal:", error);

      const message =
        error.message?.includes("Invalid login credentials")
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

  // Logout. Menangani tombol Logout pada detail profil.
  document.addEventListener("click", event => {
    const button = event.target.closest(
      '[data-action="logout"]'
    );

    if (!button) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    logout();
  }, true);

  // Identitas dan menu tetap sesuai role setelah halaman dirender.
  const pageObserver = new MutationObserver(() => {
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
    pageObserver.observe($("#pageContent"), {
      childList: true
    });
  }

  // Jika sesi berakhir atau pengguna logout dari Supabase.
  db.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" && !session) {
      showLoginScreen();
    }
  });

  prepareForm();

  // Pulihkan sesi login saat browser melakukan refresh.
  (async () => {
  try {
    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    if (data.session?.user) {
      await loadMember(data.session.user);

      $("#loginScreen")?.classList.add("hidden");

      enterApp();
    } else {
      finishBoot();
    }

  } catch (error) {
    console.error("Pemulihan sesi:", error);

    finishBoot();

    status(
      error.message || "Sesi tidak dapat dipulihkan.",
      "error"
    );
  }
})();

})();
