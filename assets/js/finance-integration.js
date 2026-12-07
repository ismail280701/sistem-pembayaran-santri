
(() => {
  "use strict";

  const cfg = window.SUPABASE_CONFIG;
  if (!window.supabase || !cfg) {
    console.error("Supabase SDK/config tidak ditemukan.");
    return;
  }

  const db = window.supabase.createClient(cfg.url, cfg.publishableKey);
  const $ = (s, root = document) => root.querySelector(s);

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  const rupiah = value => new Intl.NumberFormat("id-ID", {
    style: "currency", currency: "IDR", maximumFractionDigits: 0
  }).format(Number(value || 0));

  const dateLabel = value => value
    ? new Intl.DateTimeFormat("id-ID", {
        day: "2-digit", month: "short", year: "numeric"
      }).format(new Date(value))
    : "—";

  const localDate = date => {
    const d = new Date(date);
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0")
    ].join("-");
  };

  const today = localDate(new Date());
  const firstDay = `${today.slice(0, 7)}-01`;

  let ctx = null;
  let movements = [];
  let transactions = [];
  let studentNames = {};
  let staffNames = {};
  let loading = false;
  let saving = false;
  let startDate = firstDay;
  let endDate = today;

  function toast(message, type = "success") {
    const region = $("#toastRegion");
    if (!region) {
      alert(message);
      return;
    }
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    region.append(el);
    setTimeout(() => el.remove(), 3500);
  }

  async function getContext() {
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;

    const user = sessionData.session?.user;
    if (!user) throw new Error("Sesi login tidak ditemukan.");

    const { data: memberships, error } = await db
      .from("memberships")
      .select("id,institution_id,user_id,full_name,username,role,is_active")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .limit(2);

    if (error) throw error;
    if (!memberships || memberships.length !== 1) {
      throw new Error("Keanggotaan lembaga aktif tidak ditemukan.");
    }

    const membership = memberships[0];

    if (!["admin", "pimpinan"].includes(membership.role)) {
      throw new Error("Akses keuangan hanya tersedia untuk Admin dan Pimpinan.");
    }

    const { data: institution, error: institutionError } = await db
      .from("institutions")
      .select("id,name")
      .eq("id", membership.institution_id)
      .single();

    if (institutionError) throw institutionError;

    return {
      userId: user.id,
      institutionId: institution.id,
      institutionName: institution.name,
      name: membership.full_name || membership.username || "Pengguna",
      role: membership.role
    };
  }

  const isAdmin = () => ctx?.role === "admin";

  function setActiveNav() {
    document.querySelectorAll("#mainNav .nav-link").forEach(el => {
      el.classList.toggle("active", el.id === "financeNavigation");
    });

    const breadcrumb = $("#breadcrumbPage");
    if (breadcrumb) breadcrumb.textContent = "Pemasukan & Pengeluaran";

    $("#sidebar")?.classList.remove("open");
    $(".mobile-overlay")?.classList.remove("active");
  }

  function installNavigation() {
    const nav = $("#mainNav");
    if (!nav || !ctx) return;

    nav.querySelectorAll('[data-page="finance"]').forEach(el => {
      el.hidden = true;
    });

    if ($("#financeNavigation")) return;

    nav.insertAdjacentHTML("beforeend", `
      <button type="button" class="nav-link" id="financeNavigation">
        <span class="nav-icon">↗</span>
        <span>Pemasukan & Pengeluaran</span>
      </button>
    `);
  }

  function heading() {
    return `
      <div class="page-heading">
        <div>
          <span class="eyebrow muted">KEUANGAN LEMBAGA</span>
          <h1>Pemasukan & Pengeluaran</h1>
          <p>Pantau pembayaran santri dan arus kas tambahan lembaga.</p>
        </div>
        ${isAdmin() ? `
          <div class="heading-actions">
            <button class="btn btn-primary" type="button" data-finance-action="add">
              ＋ Catat arus kas
            </button>
          </div>
        ` : ""}
      </div>`;
  }

  function loadingPage() {
    const page = $("#pageContent");
    if (!page) return;

    page.innerHTML = heading() + `
      <section class="panel fin-state">
        <span class="fin-spinner"></span>
        <b>Memuat data keuangan...</b>
        <small>Mohon tunggu sebentar.</small>
      </section>`;
  }

  function errorPage(message) {
    const page = $("#pageContent");
    if (!page) return;

    page.innerHTML = heading() + `
      <section class="panel fin-state">
        <b>Data keuangan belum dapat dimuat</b>
        <p>${esc(message)}</p>
        <button class="btn btn-primary" data-finance-action="retry">
          Coba lagi
        </button>
      </section>`;
  }

  function getSummary() {
    const studentIncome = transactions.reduce(
      (sum, row) => sum + Number(row.amount || 0), 0
    );

    const otherIncome = movements
      .filter(row => row.movement_type === "in")
      .reduce((sum, row) => sum + Number(row.amount || 0), 0);

    const expenses = movements
      .filter(row => row.movement_type === "out")
      .reduce((sum, row) => sum + Number(row.amount || 0), 0);

    return {
      studentIncome,
      otherIncome,
      expenses,
      totalIncome: studentIncome + otherIncome,
      balance: studentIncome + otherIncome - expenses
    };
  }

  function renderRows() {
    const rows = [
      ...transactions.map(row => ({
        source: "payment",
        date: row.payment_date,
        description: `Pembayaran santri — ${studentNames[row.student_id] || "Santri"}`,
        category: "Pembayaran santri",
        type: "in",
        amount: Number(row.amount || 0),
        operator: staffNames[row.created_by] || "Petugas",
        number: row.transaction_number || "Transaksi"
      })),

      ...movements.map(row => ({
        source: "cash",
        date: row.movement_date,
        description: row.description,
        category: row.category,
        type: row.movement_type,
        amount: Number(row.amount || 0),
        operator: staffNames[row.created_by] || "Admin",
        number: "Arus kas"
      }))
    ];

    rows.sort((a, b) => new Date(b.date) - new Date(a.date));

    if (!rows.length) {
      return `
        <tr>
          <td colspan="6">
            <div class="fin-empty">
              <b>Belum ada aktivitas keuangan</b>
              <small>Data akan muncul setelah ada pembayaran atau pencatatan arus kas.</small>
            </div>
          </td>
        </tr>`;
    }

    return rows.map(row => `
      <tr>
        <td>
          <b>${esc(dateLabel(row.date))}</b>
          <small class="fin-sub">${esc(row.number)}</small>
        </td>
        <td>
          <b>${esc(row.description || "—")}</b>
          <small class="fin-sub">${esc(row.category || "—")}</small>
        </td>
        <td>
          <span class="fin-source ${row.source}">
            ${row.source === "payment" ? "Pembayaran santri" : "Arus kas"}
          </span>
        </td>
        <td>
          <span class="fin-type ${row.type}">
            ${row.type === "in" ? "Pemasukan" : "Pengeluaran"}
          </span>
        </td>
        <td class="fin-amount ${row.type}">
          ${row.type === "in" ? "+" : "−"}${rupiah(row.amount)}
        </td>
        <td>${esc(row.operator)}</td>
      </tr>
    `).join("");
  }

  function render() {
    const page = $("#pageContent");
    if (!page) return;

    const summary = getSummary();

    page.innerHTML = heading() + `
      <section class="fin-filter panel">
        <div>
          <span class="eyebrow muted">PERIODE LAPORAN</span>
          <b>Atur rentang tanggal</b>
        </div>
        <div class="fin-filter-fields">
          <label>
            <span>Dari tanggal</span>
            <input type="date" id="financeStartDate"
              value="${esc(startDate)}" max="${esc(endDate)}">
          </label>
          <label>
            <span>Sampai tanggal</span>
            <input type="date" id="financeEndDate"
              value="${esc(endDate)}" min="${esc(startDate)}" max="${today}">
          </label>
          <button class="btn btn-outline" data-finance-action="filter">
            Terapkan
          </button>
        </div>
      </section>

      <div class="fin-stats">
        <article class="fin-stat">
          <span class="fin-stat-icon income">↗</span>
          <small>Pembayaran santri</small>
          <b>${rupiah(summary.studentIncome)}</b>
          <span>Transaksi berstatus tercatat</span>
        </article>

        <article class="fin-stat">
          <span class="fin-stat-icon other">＋</span>
          <small>Pemasukan lainnya</small>
          <b>${rupiah(summary.otherIncome)}</b>
          <span>Pemasukan kas tambahan</span>
        </article>

        <article class="fin-stat">
          <span class="fin-stat-icon expense">−</span>
          <small>Total pengeluaran</small>
          <b>${rupiah(summary.expenses)}</b>
          <span>Pengeluaran yang dicatat Admin</span>
        </article>

        <article class="fin-stat balance">
          <span class="fin-stat-icon balance-icon">◈</span>
          <small>Selisih periode</small>
          <b>${rupiah(summary.balance)}</b>
          <span>Total pemasukan dikurangi pengeluaran</span>
        </article>
      </div>

      <div class="fin-note">
        <b>Catatan perhitungan</b>
        <p>
          Pembayaran santri dihitung langsung dari transaksi berstatus
          <b>posted</b>. Jangan mencatat pembayaran tersebut lagi sebagai
          pemasukan kas tambahan karena akan terhitung dua kali.
        </p>
      </div>

      <section class="panel fin-table-panel">
        <div class="fin-table-heading">
          <div>
            <h3>Riwayat aktivitas keuangan</h3>
            <p>Gabungan pembayaran santri, pemasukan tambahan, dan pengeluaran.</p>
          </div>
          <button class="btn btn-outline" data-finance-action="retry">
            Muat ulang
          </button>
        </div>

        <div class="table-scroll">
          <table class="fin-table">
            <thead>
              <tr>
                <th>TANGGAL</th>
                <th>KETERANGAN</th>
                <th>SUMBER</th>
                <th>JENIS</th>
                <th>NOMINAL</th>
                <th>PENCATAT</th>
              </tr>
            </thead>
            <tbody>${renderRows()}</tbody>
          </table>
        </div>

        <div class="fin-table-footer">
          Menampilkan ${transactions.length + movements.length} aktivitas
          pada periode yang dipilih.
        </div>
      </section>
    `;
  }

  async function loadData() {
    if (loading) return;
    loading = true;
    loadingPage();

    try {
      ctx = await getContext();

      if (!startDate || !endDate || startDate > endDate) {
        throw new Error("Rentang tanggal tidak valid.");
      }

      const from = new Date(`${startDate}T00:00:00`).toISOString();
      const until = new Date(
        new Date(`${endDate}T00:00:00`).getTime() + 86400000
      ).toISOString();

      const [movementResult, transactionResult] = await Promise.all([
        db.from("cash_movements")
          .select("id,movement_type,category,description,amount,movement_date,created_by")
          .eq("institution_id", ctx.institutionId)
          .gte("movement_date", from)
          .lt("movement_date", until)
          .order("movement_date", { ascending: false })
          .limit(1000),

        db.from("transactions")
          .select("id,student_id,transaction_number,amount,payment_date,created_by")
          .eq("institution_id", ctx.institutionId)
          .eq("status", "posted")
          .gte("payment_date", from)
          .lt("payment_date", until)
          .order("payment_date", { ascending: false })
          .limit(1000)
      ]);

      if (movementResult.error) throw movementResult.error;
      if (transactionResult.error) throw transactionResult.error;

      movements = movementResult.data || [];
      transactions = transactionResult.data || [];

      const studentIds = [...new Set(
        transactions.map(row => row.student_id).filter(Boolean)
      )];

      const userIds = [...new Set([
        ...movements.map(row => row.created_by),
        ...transactions.map(row => row.created_by)
      ].filter(Boolean))];

      studentNames = {};
      staffNames = {};

      const requests = [];

      if (studentIds.length) {
        requests.push(
          db.from("students")
            .select("id,full_name,student_code")
            .eq("institution_id", ctx.institutionId)
            .in("id", studentIds)
        );
      }

      if (userIds.length) {
        requests.push(
          db.from("memberships")
            .select("user_id,full_name,username")
            .eq("institution_id", ctx.institutionId)
            .in("user_id", userIds)
        );
      }

      const results = await Promise.all(requests);
      let index = 0;

      if (studentIds.length) {
        const result = results[index++];
        if (result.error) throw result.error;

        (result.data || []).forEach(row => {
          studentNames[row.id] =
            `${row.full_name || "Santri"}${row.student_code ? ` (${row.student_code})` : ""}`;
        });
      }

      if (userIds.length) {
        const result = results[index++];
        if (result.error) throw result.error;

        (result.data || []).forEach(row => {
          staffNames[row.user_id] = row.full_name || row.username || "Pengguna";
        });
      }

      render();
    } catch (error) {
      console.error("Gagal memuat keuangan:", error);
      errorPage(error.message || "Terjadi kesalahan saat memuat data.");
    } finally {
      loading = false;
    }
  }

  function openForm() {
    if (!isAdmin()) {
      toast("Hanya Admin yang dapat mencatat arus kas.", "error");
      return;
    }

    const page = $("#pageContent");
    if (!page) return;

    $("#financeFormModal")?.remove();

    page.insertAdjacentHTML("beforeend", `
      <div class="fin-modal" id="financeFormModal">
        <section class="fin-dialog">
          <div class="fin-dialog-head">
            <div>
              <span class="eyebrow muted">PENCATATAN KAS</span>
              <h2>Catat pemasukan / pengeluaran</h2>
              <p>Data yang disimpan tidak dapat dihapus atau diedit.</p>
            </div>
            <button type="button" class="icon-btn"
              data-finance-action="close">×</button>
          </div>

          <form id="financeForm">
            <div class="fin-form-grid">
              <label>
                <span>Jenis arus kas *</span>
                <select name="movement_type" required>
                  <option value="in">Pemasukan lainnya</option>
                  <option value="out">Pengeluaran</option>
                </select>
              </label>

              <label>
                <span>Kategori *</span>
                <input name="category" maxlength="80"
                  placeholder="Contoh: Donasi, Operasional" required>
              </label>

              <label class="full">
                <span>Keterangan *</span>
                <textarea name="description" rows="3" maxlength="500"
                  placeholder="Tuliskan keterangan transaksi..." required></textarea>
              </label>

              <label>
                <span>Nominal (Rp) *</span>
                <input name="amount" type="number" min="1" step="1"
                  inputmode="numeric" placeholder="Contoh: 500000" required>
              </label>

              <label>
                <span>Tanggal dan waktu *</span>
                <input name="movement_date" type="datetime-local"
                  value="${esc(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16))}"
                  required>
              </label>
            </div>

            <div class="fin-form-warning">
              Pastikan jenis, nominal, dan tanggal sudah benar sebelum disimpan.
            </div>

            <div class="fin-form-actions">
              <button type="button" class="btn btn-outline"
                data-finance-action="close">Batal</button>
              <button type="submit" class="btn btn-primary" id="financeSave">
                Simpan pencatatan
              </button>
            </div>
            <p id="financeFormMessage" class="fin-form-message" role="status"></p>
          </form>
        </section>
      </div>
    `);
  }

  async function saveMovement(form) {
    if (!isAdmin()) {
      toast("Akses ditolak. Hanya Admin yang dapat mencatat arus kas.", "error");
      return;
    }

    if (saving) return;

    const type = form.elements.movement_type.value;
    const category = form.elements.category.value.trim();
    const description = form.elements.description.value.trim();
    const amount = Number(form.elements.amount.value);
    const dateValue = form.elements.movement_date.value;

    if (!["in", "out"].includes(type)) {
      toast("Jenis arus kas tidak valid.", "error");
      return;
    }

    if (!category || category.length > 80) {
      toast("Kategori wajib diisi dan maksimal 80 karakter.", "error");
      return;
    }

    if (!description || description.length > 500) {
      toast("Keterangan wajib diisi dan maksimal 500 karakter.", "error");
      return;
    }

    if (!Number.isSafeInteger(amount) || amount <= 0) {
      toast("Nominal harus berupa angka rupiah bulat lebih dari nol.", "error");
      return;
    }

    if (!dateValue || Number.isNaN(new Date(dateValue).getTime())) {
      toast("Tanggal dan waktu belum valid.", "error");
      return;
    }

    const confirmation = [
      `Simpan ${type === "in" ? "pemasukan" : "pengeluaran"} ini?`,
      `Kategori: ${category}`,
      `Keterangan: ${description}`,
      `Nominal: ${rupiah(amount)}`,
      "",
      "Pencatatan tidak dapat diedit atau dihapus setelah disimpan."
    ].join("\n");

    if (!confirm(confirmation)) return;

    saving = true;

    const button = $("#financeSave");
    const message = $("#financeFormMessage");

    if (button) {
      button.disabled = true;
      button.textContent = "Menyimpan...";
    }
    if (message) message.textContent = "Sedang menyimpan data...";

    try {
      const { error } = await db.rpc("record_cash_movement", {
        p_institution_id: ctx.institutionId,
        p_movement_type: type,
        p_category: category,
        p_description: description,
        p_amount: amount,
        p_movement_date: new Date(dateValue).toISOString()
      });

      if (error) throw error;

      $("#financeFormModal")?.remove();
      toast("Arus kas berhasil dicatat.");
      await loadData();
    } catch (error) {
      console.error("Gagal mencatat arus kas:", error);
      if (message) message.textContent = error.message || "Penyimpanan gagal.";
      toast(error.message || "Arus kas gagal disimpan.", "error");
    } finally {
      saving = false;
      if (button) {
        button.disabled = false;
        button.textContent = "Simpan pencatatan";
      }
    }
  }

  async function openPage() {
    try {
      ctx = await getContext();

      if (!["admin", "pimpinan"].includes(ctx.role)) {
        throw new Error("Role akun ini tidak memiliki akses ke halaman keuangan.");
      }

      setActiveNav();
      await loadData();
    } catch (error) {
      console.error(error);
      errorPage(error.message || "Akses ditolak.");
    }
  }

  document.addEventListener("click", event => {
    const navButton = event.target.closest("#financeNavigation");

    if (navButton) {
      event.preventDefault();
      event.stopImmediatePropagation();
      openPage();
      return;
    }

    const actionButton = event.target.closest("[data-finance-action]");
    if (!actionButton) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    const action = actionButton.dataset.financeAction;

    if (action === "add") openForm();
    if (action === "close") $("#financeFormModal")?.remove();
    if (action === "retry") loadData();

    if (action === "filter") {
      const start = $("#financeStartDate")?.value;
      const end = $("#financeEndDate")?.value;

      if (!start || !end || start > end) {
        toast("Periksa kembali rentang tanggal.", "error");
        return;
      }

      startDate = start;
      endDate = end;
      loadData();
    }
  }, true);

  document.addEventListener("submit", event => {
    if (event.target.id !== "financeForm") return;

    event.preventDefault();
    event.stopImmediatePropagation();
    saveMovement(event.target);
  }, true);

  async function refreshNavigation() {
    try {
      ctx = await getContext();
      installNavigation();
    } catch (error) {
      ctx = null;
      $("#financeNavigation")?.remove();
    }
  }

  db.auth.onAuthStateChange(() => {
    Promise.resolve().then(refreshNavigation);
  });

  const nav = $("#mainNav");
  if (nav) {
    new MutationObserver(() => {
      if (ctx) installNavigation();
    }).observe(nav, { childList: true });
  }

  refreshNavigation();
})();
