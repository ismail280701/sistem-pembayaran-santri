
(() => {
  "use strict";

  const cfg = window.SUPABASE_CONFIG;
  if (!window.supabase || !cfg) {
    console.error("Supabase SDK/config tidak tersedia.");
    return;
  }

  const db = window.SPS_CORE.db;
  const $ = (s, root = document) => root.querySelector(s);

  let ctx = null;
  let loading = false;
  let reportData = null;

  const today = new Date();
  const localDate = d => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const firstDay = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;

  const money = value => new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(Number(value || 0));

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

  const dateLabel = value => {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(d);
  };

  const dateTimeLabel = value => {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(d);
  };

  async function fetchAll(makeQuery) {
    const result = [];
    let offset = 0;

    while (true) {
      const { data, error } = await makeQuery()
        .range(offset, offset + 999);

      if (error) throw error;

      const rows = data || [];
      result.push(...rows);

      if (rows.length < 1000) break;
      offset += 1000;
    }

    return result;
  }

  function toast(message, type = "success") {
    const region = $("#toastRegion");

    if (!region) {
      alert(message);
      return;
    }

    const item = document.createElement("div");
    item.className = `toast ${type}`;
    item.textContent = message;
    region.append(item);
    setTimeout(() => item.remove(), 3500);
  }

  async function getContext() {
    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError) throw sessionError;

    const user = sessionData.session?.user;
    if (!user) throw new Error("Sesi login tidak ditemukan.");

    const { data, error } = await db.from("memberships")
      .select("institution_id,user_id,full_name,username,role,is_active")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .limit(2);

    if (error) throw error;

    if (!data || data.length !== 1) {
      throw new Error("Keanggotaan lembaga aktif tidak ditemukan.");
    }

    if (!["admin", "pimpinan"].includes(data[0].role)) {
      throw new Error("Halaman laporan hanya tersedia untuk Admin dan Pimpinan.");
    }

    const { data: institution, error: institutionError } =
      await db.from("institutions")
        .select("id,name")
        .eq("id", data[0].institution_id)
        .single();

    if (institutionError) throw institutionError;

    return {
      userId: user.id,
      institutionId: institution.id,
      institutionName: institution.name,
      name: data[0].full_name || data[0].username || "Pengguna",
      role: data[0].role
    };
  }

  const isAdmin = () => ctx?.role === "admin";

  function installNavigation() {
    const nav = $("#mainNav");
    if (!nav || !ctx) return;

    nav.querySelectorAll('[data-page="reports"]').forEach(el => {
      el.hidden = true;
    });

    if ($("#reportsNavigation")) return;

    nav.insertAdjacentHTML("beforeend", `
      <button type="button" class="nav-link" id="reportsNavigation">
        <span class="nav-icon">▤</span>
        <span>Laporan</span>
      </button>
    `);
  }

  function setActiveNav() {
    document.querySelectorAll("#mainNav .nav-link").forEach(el => {
      el.classList.toggle("active", el.id === "reportsNavigation");
    });

    if ($("#breadcrumbPage")) {
      $("#breadcrumbPage").textContent = "Laporan";
    }

    $("#sidebar")?.classList.remove("open");
    $(".mobile-overlay")?.classList.remove("active");
  }

  function heading() {
    return `
      <div class="page-heading">
        <div>
          <span class="eyebrow muted">PUSAT LAPORAN</span>
          <h1>Laporan & Rekapitulasi</h1>
          <p>Rekap pembayaran, tagihan, dan aktivitas keuangan lembaga.</p>
        </div>
        ${isAdmin() ? `
          <div class="heading-actions">
            <button class="btn btn-primary" type="button"
              data-report-action="pdf" ${reportData ? "" : "disabled"}>
              ↓ Simpan PDF
            </button>
          </div>
        ` : ""}
      </div>`;
  }

  function loadingPage() {
    $("#pageContent").innerHTML = `
      ${heading()}
      <section class="panel rpt-state">
        <span class="rpt-spinner"></span>
        <b>Menyiapkan data laporan...</b>
        <small>Mohon tunggu sebentar.</small>
      </section>`;
  }

  function errorPage(message) {
    reportData = null;

    $("#pageContent").innerHTML = `
      ${heading()}
      <section class="panel rpt-state">
        <b>Laporan belum dapat dimuat</b>
        <p>${esc(message)}</p>
        <button class="btn btn-primary" type="button"
          data-report-action="refresh">Coba lagi</button>
      </section>`;
  }

  function buildOptions(rows, valueKey, labelKey, firstLabel) {
    return `
      <option value="">${firstLabel}</option>
      ${rows.map(row => `
        <option value="${esc(row[valueKey])}">
          ${esc(row[labelKey])}
        </option>
      `).join("")}`;
  }

  async function loadData() {
    if (loading) return;
    loading = true;
    reportData = null;
    loadingPage();

    try {
      ctx = await getContext();

      const institutionId = ctx.institutionId;

      const [students, types, members] = await Promise.all([
        fetchAll(() => db.from("students")
          .select("id,student_code,nis,full_name,class_name,room_name,status")
          .eq("institution_id", institutionId)
          .order("full_name")),

        fetchAll(() => db.from("payment_types")
          .select("id,name,amount,is_monthly,is_active")
          .eq("institution_id", institutionId)
          .order("name")),

        fetchAll(() => db.from("memberships")
          .select("user_id,full_name,username,role,is_active")
          .eq("institution_id", institutionId)
          .order("full_name"))
      ]);

      const studentIds = students.map(x => x.id);

      reportData = {
        students,
        types,
        members,
        transactions: [],
        allocations: [],
        bills: [],
        movements: [],
        loadedAt: new Date()
      };

      // Transaksi, alokasi, dan tagihan dimuat berdasarkan lembaga.
      // Penyaringan periode dilakukan saat laporan disiapkan.
      // Muat transaksi, tagihan, dan arus kas secara bersamaan.
      const [transactions, bills, movements] = await Promise.all([
        fetchAll(() =>
          db.from("transactions")
            .select("id,student_id,transaction_number,amount,payment_method,payment_date,status,created_by,void_reason,voided_at,voided_by")
            .eq("institution_id", institutionId)
            .order("payment_date", { ascending: false })
        ),

        fetchAll(() =>
          db.from("bills")
            .select("id,student_id,payment_type_id,bill_number,period_month,description,amount,due_date,status")
            .eq("institution_id", institutionId)
            .order("period_month", { ascending: false })
        ),

        fetchAll(() =>
          db.from("cash_movements")
            .select("id,movement_type,category,description,amount,movement_date,created_by")
            .eq("institution_id", institutionId)
            .order("movement_date", { ascending: false })
        )
      ]);

      reportData.transactions = transactions;
      reportData.bills = bills;
      reportData.movements = movements;

      const transactionIds = reportData.transactions.map(x => x.id);

      for (let i = 0; i < transactionIds.length; i += 100) {
        const chunk = transactionIds.slice(i, i + 100);

        const rows = await fetchAll(() =>
          db.from("transaction_allocations")
            .select("id,transaction_id,bill_id,amount")
            .eq("institution_id", institutionId)
            .in("transaction_id", chunk)
        );

        reportData.allocations.push(...rows);
      }

      // Peta nama untuk tabel laporan.
      reportData.studentMap = Object.fromEntries(
        students.map(x => [x.id, x])
      );

      reportData.typeMap = Object.fromEntries(
        types.map(x => [x.id, x])
      );

      reportData.memberMap = Object.fromEntries(
        members.map(x => [x.user_id, x])
      );

      reportData.billMap = Object.fromEntries(
        reportData.bills.map(x => [x.id, x])
      );

      reportData.transactionMap = Object.fromEntries(
        reportData.transactions.map(x => [x.id, x])
      );

      // Tampilkan filter terlebih dahulu agar tanggal bisa dibaca.
      $("#pageContent").innerHTML = `${heading()}${reportFilters()}`;

      // Setelah filter tersedia, siapkan laporan.
      prepareReport();
    } catch (error) {
      console.error("Laporan:", error);
      errorPage(error.message || "Terjadi kesalahan saat memuat laporan.");
    } finally {
      loading = false;
    }
  }

  function reportFilters() {
    const students = reportData.students;
    const types = reportData.types;
    const staff = reportData.members.filter(x =>
      ["petugas", "admin"].includes(x.role)
    );

    return `
      <section class="panel rpt-filter">
        <div class="rpt-filter-title">
          <div>
            <span class="eyebrow muted">PENYARINGAN DATA</span>
            <h3>Atur laporan</h3>
          </div>
          <button class="btn btn-outline" type="button"
            data-report-action="refresh">↻ Muat ulang</button>
        </div>

        <div class="rpt-filter-grid">
          <label>
            <span>Jenis laporan</span>
            <select id="rptKind">
              <option value="all">Semua aktivitas</option>
              <option value="payments">Pembayaran santri</option>
              <option value="spp">Laporan SPP bulanan</option>
              <option value="student">Laporan per santri</option>
              <option value="income">Laporan pemasukan</option>
              <option value="expense">Laporan pengeluaran</option>
              <option value="staff">Laporan per petugas</option>
              <option value="arrears">Laporan tunggakan</option>
              <option value="void">Laporan koreksi / pembatalan</option>
            </select>
          </label>

          <label>
            <span>Dari tanggal</span>
            <input id="rptStart" type="date" value="${firstDay}">
          </label>

          <label>
            <span>Sampai tanggal</span>
            <input id="rptEnd" type="date" value="${localDate(today)}">
          </label>

          <label>
            <span>Santri</span>
            <select id="rptStudent">
              ${buildOptions(students, "id", "full_name", "Semua santri")}
            </select>
          </label>

          <label>
            <span>Jenis pembayaran</span>
            <select id="rptType">
              ${buildOptions(types, "id", "name", "Semua jenis pembayaran")}
            </select>
          </label>

          <label>
            <span>Petugas / pencatat</span>
            <select id="rptStaff">
              ${buildOptions(staff, "user_id", "full_name", "Semua petugas")}
            </select>
          </label>
        </div>

        <div class="rpt-filter-actions">
          <button class="btn btn-primary" type="button"
            data-report-action="apply">Tampilkan laporan</button>
          <button class="btn btn-outline" type="button"
            data-report-action="reset">Reset filter</button>
        </div>
      </section>`;
  }

  function getFilters() {
    return {
      kind: $("#rptKind")?.value || "all",
      start: $("#rptStart")?.value,
      end: $("#rptEnd")?.value,
      student: $("#rptStudent")?.value || "",
      type: $("#rptType")?.value || "",
      staff: $("#rptStaff")?.value || ""
    };
  }

  function monthInRange(value, start, end) {
    if (!value) return false;
    const month = String(value).slice(0, 7);
    return month >= start.slice(0, 7) && month <= end.slice(0, 7);
  }

  function getTransactionTypes(transactionId) {
    const allocations = reportData.allocations.filter(
      x => x.transaction_id === transactionId
    );

    const names = [];
    const typeIds = [];

    allocations.forEach(allocation => {
      const bill = reportData.billMap[allocation.bill_id];
      if (!bill) return;

      const type = reportData.typeMap[bill.payment_type_id];
      if (!type) return;

      names.push(type.name);
      typeIds.push(type.id);
    });

    return {
      names: [...new Set(names)],
      ids: [...new Set(typeIds)],
      bills: allocations
    };
  }

  function transactionRows(filters) {
    const { start, end, student, type, staff, kind } = filters;
    const rows = [];

    reportData.transactions.forEach(transaction => {
      const date = transaction.payment_date;
      const dateOnly = date ? String(date).slice(0, 10) : "";

      if (!dateOnly || dateOnly < start || dateOnly > end) return;
      if (student && transaction.student_id !== student) return;
      if (staff && transaction.created_by !== staff) return;

      const typeInfo = getTransactionTypes(transaction.id);
      const typeNames = typeInfo.names.length
        ? typeInfo.names.join(", ")
        : "Pembayaran tanpa alokasi";

      if (type && !typeInfo.ids.includes(type)) return;

      const isSpp = typeInfo.ids.some(id => {
        const t = reportData.typeMap[id];
        return t && (
          t.is_monthly ||
          String(t.name).toLowerCase().includes("spp")
        );
      });

      if (kind === "spp" && !isSpp) return;

      if (kind === "void" && transaction.status !== "void") return;
      if (kind !== "void" && transaction.status !== "posted") return;

      if (["income", "expense"].includes(kind) && kind !== "income") return;

      const s = reportData.studentMap[transaction.student_id];
      const member = reportData.memberMap[transaction.created_by];

      rows.push({
        date,
        number: transaction.transaction_number,
        student: s?.full_name || "Santri tidak ditemukan",
        studentCode: s?.student_code || s?.nis || "—",
        className: s?.class_name || "—",
        room: s?.room_name || "—",
        category: typeNames,
        typeIds: typeInfo.ids,
        staff: member?.full_name || member?.username || "Pengguna",
        staffId: transaction.created_by,
        method: transaction.payment_method === "cash" ? "Tunai" : "Transfer",
        status: transaction.status,
        amount: Number(transaction.amount || 0),
        reason: transaction.void_reason || "",
        source: "payment"
      });
    });

    return rows;
  }

  function movementRows(filters) {
    const { start, end, staff, kind } = filters;

    if (["payments", "spp", "student", "arrears", "void"].includes(kind)) {
      return [];
    }

    return reportData.movements
      .filter(row => {
        const date = String(row.movement_date || "").slice(0, 10);
        if (!date || date < start || date > end) return false;
        if (staff && row.created_by !== staff) return false;

        if (kind === "income" && row.movement_type !== "in") return false;
        if (kind === "expense" && row.movement_type !== "out") return false;

        return true;
      })
      .map(row => {
        const member = reportData.memberMap[row.created_by];

        return {
          date: row.movement_date,
          number: "Arus kas",
          student: "—",
          studentCode: "—",
          className: "—",
          room: "—",
          category: row.category,
          staff: member?.full_name || member?.username || "Admin",
          staffId: row.created_by,
          method: "—",
          status: "Tercatat",
          amount: Number(row.amount || 0),
          description: row.description || "—",
          movementType: row.movement_type,
          source: "cash"
        };
      });
  }

  function arrearsRows(filters) {
    const { start, end, student, type } = filters;

    return reportData.bills
      .filter(bill => {
        if (!bill.period_month || !monthInRange(bill.period_month, start, end)) {
          return false;
        }

        if (bill.status === "paid") return false;
        if (student && bill.student_id !== student) return false;
        if (type && bill.payment_type_id !== type) return false;

        return true;
      })
      .map(bill => {
        const s = reportData.studentMap[bill.student_id];
        const t = reportData.typeMap[bill.payment_type_id];

        const allocations = reportData.allocations.filter(
          x => x.bill_id === bill.id
        );

        const paid = allocations.reduce((sum, allocation) => {
          const transaction =
            reportData.transactionMap[allocation.transaction_id];

          if (transaction?.status !== "posted") return sum;
          return sum + Number(allocation.amount || 0);
        }, 0);

        const remaining = Math.max(0, Number(bill.amount || 0) - paid);

        if (remaining <= 0) return null;

        return {
          date: bill.period_month,
          number: bill.bill_number,
          student: s?.full_name || "Santri tidak ditemukan",
          studentCode: s?.student_code || s?.nis || "—",
          className: s?.class_name || "—",
          room: s?.room_name || "—",
          category: t?.name || bill.description || "Tagihan",
          staff: "—",
          method: "—",
          status: bill.status === "paid" ? "Lunas" : "Belum lunas",
          amount: remaining,
          total: Number(bill.amount || 0),
          paid,
          source: "bill"
        };
      })
      .filter(Boolean);
  }

  function prepareReport() {
    if (!reportData) return;

    const filters = getFilters();

    if (!filters.start || !filters.end || filters.start > filters.end) {
      toast("Rentang tanggal tidak valid.", "error");
      return;
    }

    let rows = [];

    if (filters.kind === "arrears") {
      rows = arrearsRows(filters);
    } else {
      const payments = transactionRows(filters);
      const movements = movementRows(filters);

      if (filters.kind === "payments" || filters.kind === "spp" ||
          filters.kind === "student" || filters.kind === "void") {
        rows = payments;
      } else if (filters.kind === "income") {
        rows = [
          ...payments,
          ...movements
        ].filter(x =>
          x.source === "payment" ||
          (x.source === "cash" && x.movementType === "in")
        );
      } else if (filters.kind === "expense") {
        rows = movements.filter(x => x.movementType === "out");
      } else if (filters.kind === "staff") {
        rows = [...payments, ...movements];
      } else {
        rows = [...payments, ...movements];
      }
    }

    if (filters.kind === "student" && !filters.student) {
      toast("Pilih santri terlebih dahulu untuk laporan per santri.", "error");
      return;
    }

    if (filters.kind === "staff" && !filters.staff) {
      toast("Pilih petugas terlebih dahulu untuk laporan per petugas.", "error");
      return;
    }

    if (filters.kind === "staff") {
      rows = rows.filter(x => x.staffId === filters.staff);
    }

    rows.sort((a, b) => new Date(b.date) - new Date(a.date));

    const totalIncome = rows.reduce((sum, row) => {
      if (row.source === "bill") return sum;
      if (row.source === "cash" && row.movementType !== "in") return sum;
      if (row.source === "payment" && row.status !== "posted") return sum;
      return sum + Number(row.amount || 0);
    }, 0);

    const totalExpense = rows.reduce((sum, row) => {
      if (row.source === "cash" && row.movementType === "out") {
        return sum + Number(row.amount || 0);
      }
      return sum;
    }, 0);

    const totalArrears = filters.kind === "arrears"
      ? rows.reduce((sum, row) => sum + row.amount, 0)
      : 0;

    renderReport(filters, rows, {
      totalIncome,
      totalExpense,
      totalArrears
    });
  }

  function reportTitle(kind) {
    const titles = {
      all: "Semua aktivitas keuangan",
      payments: "Laporan pembayaran santri",
      spp: "Laporan SPP bulanan",
      student: "Laporan per santri",
      income: "Laporan pemasukan",
      expense: "Laporan pengeluaran",
      staff: "Laporan aktivitas petugas",
      arrears: "Laporan tunggakan tagihan",
      void: "Laporan koreksi dan pembatalan"
    };

    return titles[kind] || "Laporan";
  }

  function reportTableRows(rows, kind) {
    if (!rows.length) {
      return `
        <tr>
          <td colspan="8">
            <div class="rpt-empty">
              <b>Tidak ada data pada filter ini</b>
              <small>Coba ubah periode atau pilihan filter.</small>
            </div>
          </td>
        </tr>`;
    }

    return rows.map(row => `
      <tr>
        <td>${esc(dateLabel(row.date))}</td>
        <td>
          <b>${esc(row.student)}</b>
          <small>${esc(row.studentCode)}</small>
        </td>
        <td>${esc(row.category)}</td>
        <td>${esc(row.number)}</td>
        <td>${esc(row.staff)}</td>
        <td>${esc(row.method)}</td>
        <td>
          <span class="rpt-status ${row.status === "void" ? "void" : ""}">
            ${esc(row.status)}
          </span>
        </td>
        <td class="rpt-money">${money(row.amount)}</td>
      </tr>
    `).join("");
  }

  function renderReport(filters, rows, totals) {
    const page = $("#pageContent");
    if (!page) return;

    const incomeLabel = filters.kind === "arrears"
      ? "Total tunggakan"
      : "Total pemasukan";

    page.innerHTML = `
      ${heading()}
      ${reportFilters()}

      <section class="rpt-result">
        <div class="rpt-result-head">
          <div>
            <span class="eyebrow muted">HASIL LAPORAN</span>
            <h2>${esc(reportTitle(filters.kind))}</h2>
            <p>Periode ${dateLabel(filters.start)} sampai ${dateLabel(filters.end)}</p>
          </div>
          <div class="rpt-result-actions">
            <span class="rpt-count">${rows.length} baris data</span>
            ${isAdmin() ? `
              <button class="btn btn-primary" type="button"
                data-report-action="pdf">↓ Simpan PDF</button>
            ` : `
              <span class="rpt-view-only">Mode lihat saja</span>
            `}
          </div>
        </div>

        <div class="rpt-summary">
          <article>
            <small>${incomeLabel}</small>
            <b>${money(filters.kind === "arrears" ? totals.totalArrears : totals.totalIncome)}</b>
          </article>
          <article>
            <small>Total pengeluaran</small>
            <b>${money(totals.totalExpense)}</b>
          </article>
          <article>
            <small>Jumlah data</small>
            <b>${rows.length}</b>
          </article>
        </div>

        <div class="rpt-table-wrap">
          <table class="rpt-table">
            <thead>
              <tr>
                <th>TANGGAL</th>
                <th>SANTRI</th>
                <th>JENIS</th>
                <th>NOMOR</th>
                <th>PETUGAS</th>
                <th>METODE</th>
                <th>STATUS</th>
                <th>NOMINAL</th>
              </tr>
            </thead>
            <tbody>${reportTableRows(rows, filters.kind)}</tbody>
          </table>
        </div>

        <div class="rpt-result-foot">
          <span>Data lembaga: ${esc(ctx.institutionName)}</span>
          <span>Diperbarui: ${dateTimeLabel(reportData.loadedAt)}</span>
        </div>
      </section>
    `;

    // Simpan hasil filter yang sedang ditampilkan untuk proses cetak PDF.
    reportData.current = {
      filters,
      rows,
      totals,
      title: reportTitle(filters.kind)
    };
  }

  function printPDF() {
    if (!isAdmin()) {
      toast("Hanya Admin yang dapat menyimpan laporan PDF.", "error");
      return;
    }

    const current = reportData?.current;
    if (!current) {
      toast("Tampilkan laporan terlebih dahulu.", "error");
      return;
    }

    const win = window.open("", "_blank");

    if (!win) {
      toast("Pop-up diblokir. Izinkan pop-up untuk situs ini lalu coba lagi.", "error");
      return;
    }

    const { filters, rows, totals, title } = current;

    const table = rows.map(row => `
      <tr>
        <td>${esc(dateLabel(row.date))}</td>
        <td>${esc(row.student)}</td>
        <td>${esc(row.studentCode)}</td>
        <td>${esc(row.category)}</td>
        <td>${esc(row.number)}</td>
        <td>${esc(row.staff)}</td>
        <td>${esc(row.method)}</td>
        <td>${esc(row.status)}</td>
        <td class="num">${money(row.amount)}</td>
      </tr>
    `).join("");

    const summary = filters.kind === "arrears"
      ? `<b>Total tunggakan: ${money(totals.totalArrears)}</b>`
      : `
        <b>Total pemasukan: ${money(totals.totalIncome)}</b>
        <b>Total pengeluaran: ${money(totals.totalExpense)}</b>
      `;

    const html = `
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <title>${esc(title)}</title>
        <style>
          @page { size: A4 landscape; margin: 12mm; }
          * { box-sizing: border-box; }
          body {
            font-family: Arial, sans-serif;
            color: #172b42;
            font-size: 10px;
          }
          header {
            border-bottom: 2px solid #b9954e;
            padding-bottom: 12px;
            margin-bottom: 16px;
          }
          h1 { font-size: 20px; margin: 0 0 5px; }
          h2 { font-size: 14px; margin: 0 0 5px; }
          p { margin: 4px 0; color: #5b6878; }
          .meta {
            display: flex;
            justify-content: space-between;
            gap: 15px;
            margin: 14px 0;
          }
          .summary {
            display: flex;
            gap: 25px;
            padding: 12px;
            background: #f3f5f7;
            border-radius: 6px;
            margin-bottom: 15px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
          }
          th {
            text-align: left;
            background: #edf1f5;
            font-size: 8px;
          }
          th, td {
            padding: 7px 6px;
            border: 1px solid #dce2e8;
            vertical-align: top;
          }
          td { font-size: 8px; }
          .num { text-align: right; white-space: nowrap; }
          footer {
            margin-top: 18px;
            padding-top: 8px;
            border-top: 1px solid #dce2e8;
            color: #6b7280;
            font-size: 8px;
          }
          .actions { margin-bottom: 15px; }
          button {
            padding: 9px 14px;
            border: 0;
            border-radius: 6px;
            background: #102b46;
            color: white;
            font-weight: bold;
          }
          @media print {
            .actions { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="actions">
          <button onclick="window.print()">Cetak / Simpan PDF</button>
        </div>

        <header>
          <h1>${esc(ctx.institutionName)}</h1>
          <p>Laporan resmi pengelolaan pembayaran santri</p>
        </header>

        <h2>${esc(title)}</h2>
        <p>Periode: ${dateLabel(filters.start)} sampai ${dateLabel(filters.end)}</p>

        <div class="meta">
          <span>Jumlah data: ${rows.length}</span>
          <span>Dicetak: ${dateTimeLabel(new Date())}</span>
          <span>Dicetak oleh: ${esc(ctx.name)}</span>
        </div>

        <div class="summary">${summary}</div>

        <table>
          <thead>
            <tr>
              <th>TANGGAL</th>
              <th>NAMA SANTRI</th>
              <th>NIS / KODE</th>
              <th>JENIS</th>
              <th>NOMOR</th>
              <th>PETUGAS</th>
              <th>METODE</th>
              <th>STATUS</th>
              <th>NOMINAL</th>
            </tr>
          </thead>
          <tbody>
            ${table || `<tr><td colspan="9">Tidak ada data pada periode ini.</td></tr>`}
          </tbody>
        </table>

        <footer>
          Dokumen dibuat dari Sistem Pengelolaan Pembayaran Santri.
          Periksa kembali isi laporan sebelum digunakan sebagai dokumen resmi.
        </footer>

        <script>
          window.onload = () => setTimeout(() => window.print(), 500);
        <\/script>
      </body>
      </html>
    `;

    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  async function openPage() {
    try {
      ctx = await getContext();

      if (!["admin", "pimpinan"].includes(ctx.role)) {
        throw new Error("Akses laporan tidak diizinkan.");
      }

      setActiveNav();
      await loadData();
    } catch (error) {
      console.error("Akses laporan:", error);
      errorPage(error.message || "Tidak dapat membuka laporan.");
    }
  }

  function resetFilters() {
    if ($("#rptKind")) $("#rptKind").value = "all";
    if ($("#rptStart")) $("#rptStart").value = firstDay;
    if ($("#rptEnd")) $("#rptEnd").value = localDate(today);
    if ($("#rptStudent")) $("#rptStudent").value = "";
    if ($("#rptType")) $("#rptType").value = "";
    if ($("#rptStaff")) $("#rptStaff").value = "";

    prepareReport();
  }

  document.addEventListener("click", event => {
    const nav = event.target.closest("#reportsNavigation");

    if (nav) {
      event.preventDefault();
      event.stopImmediatePropagation();
      openPage();
      return;
    }

    const button = event.target.closest("[data-report-action]");
    if (!button) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    const action = button.dataset.reportAction;

    if (action === "refresh") loadData();
    if (action === "apply") prepareReport();
    if (action === "reset") resetFilters();
    if (action === "pdf") printPDF();
  }, true);

  async function refreshNavigation() {
    try {
      ctx = await getContext();
      installNavigation();
    } catch (error) {
      ctx = null;
      $("#reportsNavigation")?.remove();
    }
  }

  const nav = $("#mainNav");

  if (nav) {
    new MutationObserver(() => {
      if (ctx) installNavigation();
    }).observe(nav, { childList: true });
  }

  db.auth.onAuthStateChange(() => {
    Promise.resolve().then(refreshNavigation);
  });

  document.addEventListener("sps:restore-page", event => {
    if (event.detail?.page === "reports") {
      openPage();
    }
  });

  refreshNavigation();
})();
