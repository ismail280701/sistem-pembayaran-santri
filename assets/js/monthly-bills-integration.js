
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
  let monthlyTypes = [];
  let activeStudents = 0;
  let bills = [];
  let studentNames = {};
  let typeNames = {};
  let selectedPeriod = localMonth();
  let dueDate = "";
  let loading = false;
  let generating = false;

  function localMonth() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }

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

  function monthLabel(value) {
    if (!value) return "—";
    const [year, month] = value.split("-");
    return new Intl.DateTimeFormat("id-ID", {
      month: "long",
      year: "numeric"
    }).format(new Date(Number(year), Number(month) - 1, 1));
  }

  function dateLabel(value) {
    if (!value) return "—";
    const d = new Date(value + "T00:00:00");
    if (Number.isNaN(d.getTime())) return "—";

    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(d);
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

  function isAdmin() {
    return ctx?.role === "admin";
  }

  async function getContext() {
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

    if (!["admin", "pimpinan"].includes(data[0].role)) {
      throw new Error("Akses halaman tagihan tidak diizinkan.");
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
      institutionName: institution.name,
      role: data[0].role
    };
  }

  function navButton() {
    const nav = $("#mainNav");
    if (!nav || !ctx) return;

    let button = $("#billsNavigation");

    if (!button) {
      button = document.createElement("button");
      button.id = "billsNavigation";
      button.type = "button";
      button.className = "nav-link";
      button.dataset.page = "bills";
      button.innerHTML = `
        <span class="nav-icon">▣</span>
        Tagihan SPP
      `;

      nav.append(button);
    }

    button.hidden = false;
    button.style.display = "flex";
  }

  function removeNavButton() {
    $("#billsNavigation")?.remove();
  }

  function setActiveNav() {
    document.querySelectorAll("#mainNav .nav-link")
      .forEach(button => button.classList.toggle(
        "active",
        button.id === "billsNavigation"
      ));

    if ($("#breadcrumbPage")) {
      $("#breadcrumbPage").textContent = "Tagihan SPP";
    }

    $("#sidebar")?.classList.remove("open");
    $(".mobile-overlay")?.classList.remove("active");
  }

  function heading() {
    return `
      <div class="page-heading">
        <div>
          <span class="eyebrow muted">PENGELOLAAN KEWAJIBAN SANTRI</span>
          <h1>Tagihan SPP</h1>
          <p>Kelola dan pantau tagihan bulanan santri.</p>
        </div>
        <div class="heading-actions">
          <button class="btn btn-outline" type="button" data-bill-refresh>
            ↻ Muat ulang
          </button>
        </div>
      </div>`;
  }

  function loadingPage() {
    const page = $("#pageContent");
    if (!page) return;

    page.innerHTML = heading() + `
      <section class="panel mb-state">
        <span class="stf-spinner"></span>
        <b>Memuat data tagihan...</b>
        <small>Mengambil data dari database lembaga.</small>
      </section>`;
  }

  function errorPage(message) {
    const page = $("#pageContent");
    if (!page) return;

    page.innerHTML = heading() + `
      <section class="panel mb-state">
        <b>Data tagihan belum dapat dimuat</b>
        <p>${esc(message)}</p>
        <button class="btn btn-primary" type="button" data-bill-retry>
          Coba lagi
        </button>
      </section>`;
  }

  function firstDay(period) {
    return `${period}-01`;
  }

  function nextMonth(period) {
    const [year, month] = period.split("-").map(Number);
    const d = new Date(year, month, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  }

  function expectedBillCount() {
    return activeStudents * monthlyTypes.length;
  }

  function expectedTotal() {
    const perStudent = monthlyTypes.reduce(
      (sum, item) => sum + Number(item.amount || 0), 0
    );
    return activeStudents * perStudent;
  }

  function statusInfo(status) {
    const map = {
      unpaid: ["Belum dibayar", "unpaid"],
      partial: ["Dibayar sebagian", "partial"],
      paid: ["Lunas", "paid"],
      cancelled: ["Dibatalkan", "cancelled"]
    };

    return map[status] || [status || "—", "unpaid"];
  }

  function renderTypes() {
    if (!monthlyTypes.length) {
      return `
        <div class="mb-warning">
          Belum ada jenis pembayaran bulanan yang aktif dengan nominal
          lebih dari Rp0. Atur terlebih dahulu di menu Jenis Pembayaran.
        </div>`;
    }

    return monthlyTypes.map(item => `
      <div class="mb-type-row">
        <div>
          <b>${esc(item.name)}</b>
          <small>Tagihan bulanan aktif</small>
        </div>
        <strong>${rupiah(item.amount)}</strong>
      </div>`).join("");
  }

  function renderBillRows() {
    if (!bills.length) {
      return `
        <tr>
          <td colspan="6">
            <div class="mb-empty">
              <b>Belum ada tagihan pada periode ini</b>
              <small>Tagihan akan tampil setelah Admin membuatnya.</small>
            </div>
          </td>
        </tr>`;
    }

    return bills.map(bill => {
      const [label, css] = statusInfo(bill.status);

      return `
        <tr>
          <td>
            <b>${esc(studentNames[bill.student_id] || "Santri")}</b>
            <small class="mb-secondary">
              ${esc(bill.bill_number)}
            </small>
          </td>
          <td>${esc(typeNames[bill.payment_type_id] || bill.description || "—")}</td>
          <td>${esc(bill.description || "—")}</td>
          <td>${rupiah(bill.amount)}</td>
          <td>${esc(dateLabel(bill.due_date))}</td>
          <td><span class="mb-status ${css}">${esc(label)}</span></td>
        </tr>`;
    }).join("");
  }

  function render() {
    const page = $("#pageContent");
    if (!page) return;

    const total = expectedTotal();
    const expected = expectedBillCount();

    const unpaid = bills.filter(x => x.status === "unpaid").length;
    const partial = bills.filter(x => x.status === "partial").length;
    const paid = bills.filter(x => x.status === "paid").length;

    page.innerHTML = heading() + `
      <div class="mb-period-bar">
        <div>
          <span class="eyebrow muted">PERIODE TAGIHAN</span>
          <b>${esc(monthLabel(selectedPeriod))}</b>
        </div>
        <label>
          <span>Pilih periode</span>
          <input id="billPeriod" type="month" value="${esc(selectedPeriod)}">
        </label>
      </div>

      <div class="mb-summary">
        <article>
          <small>Santri aktif</small>
          <b>${activeStudents}</b>
          <span>Data santri lembaga</span>
        </article>
        <article>
          <small>Perkiraan tagihan</small>
          <b>${expected}</b>
          <span>Jumlah tagihan yang seharusnya</span>
        </article>
        <article>
          <small>Tagihan sudah dibuat</small>
          <b>${bills.length}</b>
          <span>Untuk periode terpilih</span>
        </article>
        <article>
          <small>Estimasi total SPP</small>
          <b>${rupiah(total)}</b>
          <span>Jika seluruh santri ditagih</span>
        </article>
      </div>

      ${isAdmin() ? `
        <section class="panel mb-generator">
          <div class="mb-panel-heading">
            <div>
              <span class="eyebrow muted">AKSI ADMIN</span>
              <h3>Buat tagihan bulanan</h3>
              <p>Tagihan dibuat untuk seluruh santri aktif dan seluruh jenis pembayaran bulanan yang aktif.</p>
            </div>
            <span class="mb-lock">Admin</span>
          </div>

          <div class="mb-generator-grid">
            <div class="mb-type-list">
              <b>Jenis pembayaran yang akan ditagihkan</b>
              ${renderTypes()}
            </div>

            <div class="mb-due-box">
              <label>
                <span>Tanggal jatuh tempo (opsional)</span>
                <input type="date" id="billDueDate"
                  value="${esc(dueDate)}">
              </label>
              <small>
                Kosongkan jika belum ada tanggal jatuh tempo.
              </small>

              <div class="mb-preview">
                <div>
                  <span>Periode</span>
                  <b>${esc(monthLabel(selectedPeriod))}</b>
                </div>
                <div>
                  <span>Perkiraan jumlah</span>
                  <b>${expected} tagihan</b>
                </div>
                <div>
                  <span>Perkiraan nominal</span>
                  <b>${rupiah(total)}</b>
                </div>
              </div>

              <button class="btn btn-primary mb-generate-btn"
                type="button" data-bill-generate
                ${(!monthlyTypes.length || !activeStudents || generating) ? "disabled" : ""}>
                Buat tagihan periode ini
              </button>

              <small class="mb-safe-note">
                Tagihan yang sudah ada tidak akan dibuat ulang.
                Sistem akan melewati nomor tagihan yang sudah tercatat.
              </small>
            </div>
          </div>
        </section>` : `
        <div class="mb-readonly-note">
          <b>Mode pengawasan</b>
          Kamu dapat melihat tagihan lembaga, tetapi tidak dapat membuat
          atau mengubah tagihan.
        </div>`}

      <div class="mb-status-summary">
        <div><span class="mb-dot unpaid"></span>Belum dibayar <b>${unpaid}</b></div>
        <div><span class="mb-dot partial"></span>Sebagian <b>${partial}</b></div>
        <div><span class="mb-dot paid"></span>Lunas <b>${paid}</b></div>
      </div>

      <section class="panel mb-list-panel">
        <div class="mb-list-heading">
          <div>
            <h3>Daftar tagihan</h3>
            <p>Periode ${esc(monthLabel(selectedPeriod))}</p>
          </div>
          <span class="mb-count">${bills.length} tagihan</span>
        </div>

        <div class="table-scroll">
          <table class="mb-table">
            <thead>
              <tr>
                <th>SANTRI</th>
                <th>JENIS</th>
                <th>KETERANGAN</th>
                <th>NOMINAL</th>
                <th>JATUH TEMPO</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>${renderBillRows()}</tbody>
          </table>
        </div>
      </section>`;
  }

  async function loadData() {
    if (loading) return;
    loading = true;
    loadingPage();

    try {
      ctx = await getContext();

      const [typeResult, studentResult] = await Promise.all([
        db.from("payment_types")
          .select("id,name,amount,is_monthly,is_active")
          .eq("institution_id", ctx.institutionId)
          .eq("is_monthly", true)
          .eq("is_active", true)
          .gt("amount", 0)
          .order("name"),

        db.from("students")
          .select("id", { count: "exact", head: true })
          .eq("institution_id", ctx.institutionId)
          .eq("status", "aktif")
      ]);

      if (typeResult.error) throw typeResult.error;
      if (studentResult.error) throw studentResult.error;

      monthlyTypes = typeResult.data || [];
      activeStudents = studentResult.count || 0;

      const start = firstDay(selectedPeriod);
      const end = nextMonth(selectedPeriod);

      const { data: billData, error: billError } = await db
        .from("bills")
        .select("id,institution_id,student_id,payment_type_id,bill_number,period_month,description,amount,due_date,status,created_at")
        .eq("institution_id", ctx.institutionId)
        .gte("period_month", start)
        .lt("period_month", end)
        .order("created_at", { ascending: false })
        .limit(500);

      if (billError) throw billError;

      bills = billData || [];
      studentNames = {};
      typeNames = {};

      const studentIds = [...new Set(bills.map(x => x.student_id))];
      const typeIds = [...new Set(bills.map(x => x.payment_type_id))];

      const requests = [];

      if (studentIds.length) {
        requests.push(
          db.from("students")
            .select("id,full_name,student_code")
            .eq("institution_id", ctx.institutionId)
            .in("id", studentIds)
        );
      }

      if (typeIds.length) {
        requests.push(
          db.from("payment_types")
            .select("id,name")
            .eq("institution_id", ctx.institutionId)
            .in("id", typeIds)
        );
      }

      const results = await Promise.all(requests);

      results.forEach((result, index) => {
        if (result.error) throw result.error;

        if (studentIds.length && index === 0) {
          (result.data || []).forEach(x => {
            studentNames[x.id] = `${x.full_name} (${x.student_code})`;
          });
        } else {
          (result.data || []).forEach(x => {
            typeNames[x.id] = x.name;
          });
        }
      });

      render();

    } catch (error) {
      console.error("Gagal memuat tagihan:", error);
      errorPage(error.message || "Terjadi kesalahan.");
    } finally {
      loading = false;
    }
  }

  async function generateBills() {
    if (!isAdmin()) {
      toast("Hanya Admin yang dapat membuat tagihan.", "error");
      return;
    }

    if (generating) return;

    if (!monthlyTypes.length || activeStudents < 1) {
      toast("Belum ada jenis pembayaran bulanan atau santri aktif.", "error");
      return;
    }

    const count = expectedBillCount();
    const total = expectedTotal();

    const message = [
      `Buat tagihan periode ${monthLabel(selectedPeriod)}?`,
      "",
      `Santri aktif: ${activeStudents}`,
      `Jenis pembayaran bulanan: ${monthlyTypes.length}`,
      `Perkiraan jumlah tagihan: ${count}`,
      `Perkiraan total: ${rupiah(total)}`,
      "",
      "Tagihan yang sudah ada akan dilewati, bukan dibuat ulang.",
      "Tagihan baru akan berstatus Belum Dibayar."
    ].join("\n");

    if (!confirm(message)) return;

    generating = true;

    const button = $("[data-bill-generate]");
    if (button) {
      button.disabled = true;
      button.textContent = "Sedang membuat tagihan...";
    }

    try {
      const { data, error } = await db.rpc("generate_monthly_bills", {
        p_institution_id: ctx.institutionId,
        p_period_month: firstDay(selectedPeriod),
        p_due_date: dueDate || null
      });

      if (error) throw error;

      const inserted = Number(data || 0);

      if (inserted > 0) {
        toast(`${inserted} tagihan baru berhasil dibuat.`);
      } else {
        toast("Tidak ada tagihan baru. Tagihan periode ini mungkin sudah tersedia.", "info");
      }

      await loadData();

    } catch (error) {
      console.error("Pembuatan tagihan gagal:", error);
      toast(error.message || "Tagihan gagal dibuat.", "error");
    } finally {
      generating = false;
    }
  }

  async function openPage() {
    try {
      ctx = await getContext();

      if (!["admin", "pimpinan"].includes(ctx.role)) {
        removeNavButton();
        return;
      }

      setActiveNav();
      await loadData();

    } catch (error) {
      console.error(error);
      errorPage(error.message || "Akses ditolak.");
    }
  }

  document.addEventListener("click", event => {
    const nav = event.target.closest("#billsNavigation");

    if (nav) {
      event.preventDefault();
      event.stopImmediatePropagation();
      selectedPeriod = localMonth();
      dueDate = "";
      openPage();
      return;
    }

    if (event.target.closest("[data-bill-refresh]") ||
        event.target.closest("[data-bill-retry]")) {
      event.preventDefault();
      event.stopImmediatePropagation();
      loadData();
      return;
    }

    if (event.target.closest("[data-bill-generate]")) {
      event.preventDefault();
      event.stopImmediatePropagation();
      generateBills();
    }
  }, true);

  document.addEventListener("change", event => {
    if (event.target.id === "billPeriod") {
      if (!event.target.value) return;

      selectedPeriod = event.target.value;
      loadData();
    }

    if (event.target.id === "billDueDate") {
      dueDate = event.target.value;
    }
  });

  async function refreshNavigation() {
    try {
      const membership = await getContext();
      ctx = membership;
      navButton();
    } catch (error) {
      ctx = null;
      removeNavButton();
    }
  }

  db.auth.onAuthStateChange(() => {
    Promise.resolve().then(refreshNavigation);
  });

  const nav = $("#mainNav");
  if (nav) {
    const observer = new MutationObserver(() => {
      if (ctx && !$("#billsNavigation")) navButton();
    });

    observer.observe(nav, { childList: true });
  }

  refreshNavigation();
})();
