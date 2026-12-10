(() => {
  "use strict";
  const cfg = window.SUPABASE_CONFIG;
  if (!window.supabase || !cfg) {
    console.error("Supabase SDK/config tidak ditemukan.");
    return;
  }
  const db = window.SPS_CORE.db;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        }[c])
    );
  const rupiah = (v) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(Number(v || 0));
  const initials = (n) =>
    String(n || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((x) => x[0] || "")
      .join("")
      .toUpperCase();
  const dateText = (v) =>
    v
      ? new Intl.DateTimeFormat("id-ID", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }).format(new Date(v))
      : "—";
  const localInputDate = () => {
    const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 16);
  };
  const token = () =>
    (crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 10)
      : Math.random().toString(36).slice(2, 12)
    ).toUpperCase();
  let ctx = null,
    mode = "entry",
    student = null,
    students = [],
    bills = [],
    amounts = {},
    term = "",
    busy = false,
    timer = null,
    historyCache = [];

  function toast(msg, type = "success") {
    const r = $("#toastRegion");
    if (!r) return alert(msg);
    const e = document.createElement("div");
    e.className = "toast " + type;
    e.textContent = msg;
    r.append(e);
    setTimeout(() => e.remove(), 3500);
  }
  async function context() {
    const shared = await window.SPS_CORE.getContext();

    return {
      userId: shared.userId,
      institutionId: shared.institutionId,
      institutionName: shared.institutionName,
      name: shared.name,
      role: shared.role,
    };
  }
  const isPetugas = () => ctx?.role === "petugas",
    isAdmin = () => ctx?.role === "admin";
  function nav() {
    const n = $("#mainNav");
    if (!n || !ctx) return;

    // Hapus menu transaksi bawaan app.js. Modul ini menyediakan satu menu
    // riwayat transaksi yang terhubung ke Supabase, sehingga tidak muncul ganda.
    n.querySelectorAll('[data-page="transactions"]').forEach((el) =>
      el.remove()
    );

    const add = (id, label) => {
      let item = document.getElementById(id);

      if (!item) {
        n.insertAdjacentHTML(
          "beforeend",
          `<button type="button" class="nav-link" id="${id}" data-pay-nav="${id}"> <span class="nav-icon">▤</span> <span>${label}</span> </button>`
        );
        item = document.getElementById(id);
      }

      if (item) {
        item.querySelector("span:last-child").textContent = label;
      }
    };

    if (isPetugas()) {
      add("paymentEntryNavigation", "Catat Pembayaran");
      add("paymentHistoryNavigation", "Riwayat Transaksi");
    } else {
      $("#paymentEntryNavigation")?.remove();
      add("paymentHistoryNavigation", "Riwayat Transaksi");
    }
  }
  function activeNav(id, title) {
    document
      .querySelectorAll("#mainNav .nav-link")
      .forEach((x) => x.classList.toggle("active", x.id === id));
    if ($("#breadcrumbPage")) $("#breadcrumbPage").textContent = title;
    $("#sidebar")?.classList.remove("open");
    $(".mobile-overlay")?.classList.remove("active");
  }
  function heading(title, desc) {
    return `<div class="page-heading"><div><span class="eyebrow muted">PEMBAYARAN SANTRI</span><h1>${title}</h1><p>${desc}</p></div></div>`;
  }
  function loading(msg) {
    const p = $("#pageContent");
    if (p)
      p.innerHTML =
        heading("Pembayaran", "Mengambil data transaksi.") +
        `<section class="panel pay-state"><i class="pay-spinner"></i><b>${esc( msg )}</b></section>`;
  }
  function errorPage(msg) {
    const p = $("#pageContent");
    if (p)
      p.innerHTML =
        heading("Pembayaran", "Data belum dapat ditampilkan.") +
        `<section class="panel pay-state"><b>Terjadi kendala</b><p>${esc( msg )}</p><button class="btn btn-primary" data-pay-action="retry">Coba lagi</button></section>`;
  }
  async function photoUrl(path, bucket = "foto-santri") {
    if (!path) return null;
    const { data, error } = await db.storage
      .from(bucket)
      .createSignedUrl(path, 1800);
    if (error) {
      console.warn(error);
      return null;
    }
    return data?.signedUrl || null;
  }

  async function search(termValue) {
    term = termValue;
    const clean = term
      .replace(/[,.()%_*]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (clean.length < 2) {
      students = [];
      renderSearch();
      return;
    }
    const v = `%${clean}%`;
    const { data, error } = await db
      .from("students")
      .select(
        "id,student_code,nis,nik,full_name,class_name,room_name,parent_name,parent_phone,photo_path,status,barcode_value"
      )
      .eq("institution_id", ctx.institutionId)
      .eq("status", "aktif")
      .or(
        [
          `full_name.ilike.${v}`,
          `student_code.ilike.${v}`,
          `nis.ilike.${v}`,
          `nik.ilike.${v}`,
          `room_name.ilike.${v}`,
          `class_name.ilike.${v}`,
          `parent_name.ilike.${v}`,
          `barcode_value.ilike.${v}`,
        ].join(",")
      )
      .order("full_name")
      .limit(25);
    if (error) throw error;
    students = data || [];
    const urls = await Promise.all(students.map((x) => photoUrl(x.photo_path)));
    students = students.map((x, i) => ({ ...x, photoUrl: urls[i] }));
    renderSearch();
  }
  function renderSearch() {
    const t = $("#payStudentResults");
    if (!t) return;
    if (term.trim().length < 2) {
      t.innerHTML =
        '<div class="pay-hint">Ketik minimal 2 karakter: nama, kode santri, NIS, NIK, kamar, kelas, atau nama wali.</div>';
      return;
    }
    if (!students.length) {
      t.innerHTML =
        '<div class="pay-empty">Santri aktif tidak ditemukan.</div>';
      return;
    }
    t.innerHTML = students
      .map(
        (x) =>
          `<button class="pay-student-result" data-pay-student="${esc(x.id)}">${ x.photoUrl ? `<img src="${esc(x.photoUrl)}" alt="Foto santri">` : `<span class="pay-avatar">${esc(initials(x.full_name))}</span>` }<span class="pay-student-copy"><b>${esc( x.full_name )}</b><small>${esc(x.student_code)} · NIS ${esc( x.nis || "—" )}</small><small>${esc(x.class_name || "Kelas —")} · ${esc( x.room_name || "Kamar —" )}</small></span><b class="pay-arrow">Pilih →</b></button>`
      )
      .join("");
  }

  async function chooseStudent(s, targetBillId = null) {
    student = s;
    amounts = {};

    loading("Memuat tagihan santri...");

    const { data, error } = await db
      .from("bills")
      .select(
        "id,bill_number,period_month,description,amount,due_date,status,payment_types(name)"
      )
      .eq("institution_id", ctx.institutionId)
      .eq("student_id", s.id)
      .in("status", ["unpaid", "partial"])
      .order("period_month", {
        ascending: true,
        nullsFirst: true,
      })
      .limit(100);

    if (error) throw error;

    const rows = data || [];
    const paidMap = {};

    if (rows.length) {
      const { data: paidData, error: paidError } = await db.rpc(
        "get_bill_paid_totals",
        {
          p_institution_id: ctx.institutionId,
          p_bill_ids: rows.map((x) => x.id),
        }
      );

      if (paidError) throw paidError;

      (paidData || []).forEach((x) => {
        paidMap[x.bill_id] = Number(x.paid_amount || 0);
      });
    }

    bills = rows
      .map((x) => {
        const paid = paidMap[x.id] || 0;
        const remaining = Math.max(0, Number(x.amount) - paid);

        return {
          ...x,
          paid,
          remaining,
        };
      })
      .filter((x) => x.remaining > 0);

    if (targetBillId && !bills.some((x) => x.id === targetBillId)) {
      throw Error("Tagihan ini sudah lunas atau tidak tersedia lagi.");
    }

    bills.forEach((x) => {
      amounts[x.id] = targetBillId
        ? x.id === targetBillId
          ? x.remaining
          : 0
        : x.remaining;
    });

    renderEntry();
  }

  function total() {
    return Object.values(amounts).reduce((s, v) => s + Number(v || 0), 0);
  }
  function renderEntry() {
    const p = $("#pageContent");
    if (!p) return;
    const billHtml = !bills.length
      ? '<div class="pay-empty">Santri ini belum memiliki tagihan yang masih harus dibayar.</div>'
      : bills
          .map(
            (b) =>
              `<article class="pay-bill"><div class="pay-bill-head"><div><b>${esc( b.description || b.payment_types?.name || "Tagihan" )}</b><small>${esc(b.bill_number)} · ${ b.period_month ? dateText(b.period_month) : "Tanpa periode" }</small></div><span class="pay-status ${b.status}">${ b.status === "partial" ? "Sebagian" : "Belum dibayar" }</span></div><div class="pay-bill-meta"><span>Total ${rupiah( b.amount )}</span><span>Terbayar ${rupiah(b.paid)}</span><b>Sisa ${rupiah( b.remaining )}</b></div><label class="pay-field"><span>Nominal dibayar untuk tagihan ini</span><input type="number" min="0" max="${ b.remaining }" step="1" inputmode="numeric" data-pay-amount="${ b.id }" value="${ amounts[b.id] || 0 }"><small>Ubah nominal jika pembayaran sebagian; isi 0 jika tidak dibayar sekarang.</small></label></article>`
          )
          .join("");
    p.innerHTML =
      heading(
        "Catat pembayaran",
        "Cari santri, pastikan identitasnya, lalu pilih tagihan yang dibayar."
      ) +
      `<div class="pay-layout"><section class="panel pay-panel"><div class="pay-step"><b>01</b><div><strong>Cari santri</strong><small>Nama, kode santri, NIS, NIK, kamar, kelas, atau wali.</small></div></div><input id="payStudentSearch" class="search-input pay-search" type="search" placeholder="Contoh: Ahmad atau ALH-0001" value="${esc( term )}"><div id="payStudentResults" class="pay-results"></div></section> ${ student ? `<section class="panel pay-panel"><div class="pay-step"><b>02</b><div><strong>Periksa identitas santri</strong><small>Pastikan foto dan data sesuai.</small></div></div><div class="pay-profile">${ student.photoUrl ? `<img src="${esc(student.photoUrl)}" alt="Foto santri">` : `<span class="pay-avatar large">${esc( initials(student.full_name) )}</span>` }<div><h3>${esc(student.full_name)}</h3><p>${esc( student.student_code )} · NIS ${esc(student.nis || "—")}</p><small>${esc( student.class_name || "Kelas —" )} · ${esc( student.room_name || "Kamar —" )}</small></div><button class="btn btn-outline" data-pay-action="change">Ganti</button></div><div class="pay-guardian"><span>Orang tua/wali</span><b>${esc( student.parent_name || "Belum diisi" )}</b><span>Nomor wali</span><b>${esc( student.parent_phone || "—" )}</b></div></section> <section class="panel pay-panel"><div class="pay-step"><b>03</b><div><strong>Pilih tagihan dan nominal</strong><small>Semua tagihan yang belum lunas ditampilkan.</small></div></div>${billHtml}${ bills.length ? `<div class="pay-total"><span>Total pembayaran</span><b id="payTotal">${rupiah( total() )}</b></div>` : "" }</section> ${ bills.length ? `<section class="panel pay-panel"><div class="pay-step"><b>04</b><div><strong>Detail pembayaran</strong><small>Bukti transfer wajib untuk metode transfer.</small></div></div><form id="payForm"><div class="pay-method"><label><input type="radio" name="method" value="cash" checked><span><b>Tunai</b><small>Uang diterima langsung</small></span></label><label><input type="radio" name="method" value="transfer"><span><b>Transfer</b><small>Wajib unggah bukti</small></span></label></div><div class="pay-form-grid"><label class="pay-field"><span>Tanggal dan waktu *</span><input name="payment_date" type="datetime-local" value="${localInputDate()}" required></label><label class="pay-field"><span>Bukti transfer <em id="payProofHint">(wajib jika transfer)</em></span><input name="proof" id="payProof" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"><small>JPG/PNG/WebP/PDF, maksimal 10 MB.</small></label><label class="pay-field full"><span>Catatan (opsional)</span><textarea name="notes" rows="2" maxlength="1000" placeholder="Keterangan tambahan"></textarea></label></div><div class="pay-submit"><div><small>Petugas pencatat</small><b>${esc( ctx.name )}</b></div><button class="btn btn-primary" id="paySave" type="submit">Simpan pembayaran</button></div><p id="payMessage" class="pay-message" role="status"></p></form></section>` : "" }` : `<section class="panel pay-empty-state"><b>Belum ada santri dipilih</b><p>Pilih santri dari hasil pencarian untuk melihat tagihan.</p></section>` }</div>`;
    renderSearch();
  }

  async function uploadProof(file) {
    if (!file) return null;
    const types = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "application/pdf": "pdf",
    };
    if (!types[file.type]) throw Error("Bukti harus JPG, PNG, WebP, atau PDF.");
    if (file.size > 10 * 1024 * 1024)
      throw Error("Ukuran bukti maksimal 10 MB.");
    const path = `${ctx.institutionId}/proof-${Date.now()}-${token()}.${ types[file.type] }`;
    const { data, error } = await db.storage
      .from("bukti-pembayaran")
      .upload(path, file, {
        cacheControl: "3600",
        contentType: file.type,
        upsert: false,
      });
    if (error) throw error;
    return data.path || path;
  }
  async function savePayment(form) {
    if (busy) return;
    if (!isPetugas())
      return toast(
        "Hanya Petugas aktif yang dapat mencatat pembayaran.",
        "error"
      );
    const method = form.elements.method.value,
      file = form.elements.proof.files?.[0] || null,
      date = form.elements.payment_date.value;
    const alloc = bills
      .map((b) => ({ bill_id: b.id, amount: Number(amounts[b.id] || 0) }))
      .filter((x) => x.amount > 0);
    const sum = alloc.reduce((a, x) => a + x.amount, 0);
    if (!alloc.length || !Number.isSafeInteger(sum) || sum <= 0)
      return toast("Masukkan nominal pembayaran lebih dari Rp0.", "error");
    for (const x of alloc) {
      const b = bills.find((y) => y.id === x.bill_id);
      if (!Number.isSafeInteger(x.amount) || x.amount > b.remaining)
        return toast("Nominal tidak boleh melebihi sisa tagihan.", "error");
    }
    if (!date || isNaN(new Date(date).getTime()))
      return toast("Tanggal pembayaran belum valid.", "error");
    if (method === "transfer" && !file)
      return toast("Bukti transfer wajib diunggah.", "error");
    const confirmation = [
      `Catat pembayaran untuk ${student.full_name}?`,
      `Total: ${rupiah(sum)}`,
      `Metode: ${method === "cash" ? "Tunai" : "Transfer"}`,
      `Jumlah tagihan yang dibayar: ${alloc.length}`,
      "",
      "Setelah disimpan, transaksi masuk ke database dan tidak bisa dihapus permanen.",
    ].join("\n");
    if (!confirm(confirmation)) return;
    busy = true;
    const btn = $("#paySave"),
      msg = $("#payMessage");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Menyimpan...";
    }
    if (msg) msg.textContent = "Transaksi sedang diproses.";
    let proof = null;
    try {
      if (method === "transfer") proof = await uploadProof(file);
      const now = new Date();
      const number = `TRX-${now.getFullYear()}${String( now.getMonth() + 1 ).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${token()}`;
      const { error } = await db.rpc("record_payment", {
        p_institution_id: ctx.institutionId,
        p_student_id: student.id,
        p_transaction_number: number,
        p_amount: sum,
        p_payment_method: method,
        p_allocations: alloc,
        p_payment_date: new Date(date).toISOString(),
        p_proof_path: proof,
        p_notes: String(form.elements.notes.value || "").trim() || null,
      });
      if (error) throw error;
      const name = student.full_name;
      student = null;
      bills = [];
      amounts = {};
      term = "";
      renderSuccess(number, sum, name);
      toast("Pembayaran berhasil dicatat.");
    } catch (e) {
      console.error(e);
      if (msg) msg.textContent = e.message || "Transaksi gagal disimpan.";
      toast(e.message || "Transaksi gagal disimpan.", "error");
      if (proof)
        console.warn(
          "Bukti transfer sudah terunggah; jika transaksi gagal, file dapat tertinggal di Storage:",
          proof
        );
    } finally {
      busy = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Simpan pembayaran";
      }
    }
  }
  function renderSuccess(number, amount, name) {
    const p = $("#pageContent");
    p.innerHTML =
      heading(
        "Pembayaran berhasil",
        "Transaksi tersimpan dan saldo tagihan sudah diperbarui."
      ) +
      `<section class="panel pay-success"><span>✓</span><h2>Pembayaran berhasil dicatat</h2><p>${esc( name )}</p><small>Nomor transaksi</small><b>${esc( number )}</b><small>Total pembayaran</small><strong>${rupiah( amount )}</strong><button class="btn btn-primary" data-pay-action="new">Catat pembayaran berikutnya</button><button class="btn btn-outline" data-pay-action="history">Lihat riwayat saya</button></section>`;
  }
  async function openPage(next = "entry") {
    ctx = await context();

    mode = next;

    if (mode === "entry" && !isPetugas()) {
      mode = "history";
    }

    // Pastikan menu tersedia sebelum mengaktifkan statusnya.
    nav();

    if (mode === "entry") {
      student = null;
      bills = [];
      amounts = {};
      term = "";

      activeNav("paymentEntryNavigation", "Catat Pembayaran");

      renderEntry();
    } else {
      activeNav("paymentHistoryNavigation", "Riwayat Transaksi");

      await loadHistory();
    }
  }
  window.SPS_OPEN_PAYMENT_FOR_STUDENT = async function (studentId, billId) {
    if (!ctx) ctx = await context();

    if (!isPetugas()) {
      throw Error("Hanya Petugas yang dapat mencatat pembayaran.");
    }

    const { data, error } = await db
      .from("students")
      .select(
        "id,student_code,nis,nik,full_name,class_name,room_name,parent_name,parent_phone,photo_path,status,barcode_value"
      )
      .eq("institution_id", ctx.institutionId)
      .eq("id", studentId)
      .single();

    if (error) throw error;

    const image = await photoUrl(data.photo_path);

    await openPage("entry");

    await chooseStudent(
      {
        ...data,
        photoUrl: image,
      },
      billId
    );
  };

  async function loadHistory() {
    loading("Memuat riwayat pembayaran...");
    try {
      let q = db
        .from("transactions")
        .select(
          "id,student_id,transaction_number,amount,payment_method,payment_date,proof_path,notes,status,void_reason,voided_at,voided_by,created_by"
        )
        .eq("institution_id", ctx.institutionId)
        .order("payment_date", { ascending: false })
        .limit(100);
      if (isPetugas()) q = q.eq("created_by", ctx.userId);
      const { data, error } = await q;
      if (error) throw error;
      const rows = data || [];
      const sids = [...new Set(rows.map((x) => x.student_id))],
        uids = [
          ...new Set(
            rows.flatMap((x) => [x.created_by, x.voided_by]).filter(Boolean)
          ),
        ],
        tids = rows.map((x) => x.id);
      const [sr, mr, ar] = await Promise.all([
        sids.length
          ? db
              .from("students")
              .select("id,full_name,student_code,nis")
              .in("id", sids)
          : Promise.resolve({ data: [], error: null }),
        uids.length
          ? db
              .from("memberships")
              .select("user_id,full_name,username")
              .eq("institution_id", ctx.institutionId)
              .in("user_id", uids)
          : Promise.resolve({ data: [], error: null }),
        tids.length
          ? db
              .from("transaction_allocations")
              .select("transaction_id,amount,bills(description,bill_number)")
              .in("transaction_id", tids)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (sr.error) throw sr.error;
      if (mr.error) throw mr.error;
      if (ar.error) throw ar.error;
      const sm = Object.fromEntries((sr.data || []).map((x) => [x.id, x])),
        mm = Object.fromEntries(
          (mr.data || []).map((x) => [
            x.user_id,
            x.full_name || x.username || "Pengguna",
          ])
        ),
        am = {};
      (ar.data || []).forEach((x) => (am[x.transaction_id] ||= []).push(x));
      renderHistory(
        rows.map((x) => ({
          ...x,
          student: sm[x.student_id] || {},
          creator: mm[x.created_by] || "Pengguna",
          allocations: am[x.id] || [],
        }))
      );
    } catch (e) {
      console.error(e);
      errorPage(e.message || "Riwayat gagal dimuat.");
    }
  }
  function historyRows(rows) {
    if (!rows.length) {
      return '<tr><td colspan="8"><div class="pay-empty">Belum ada transaksi yang cocok.</div></td></tr>';
    }

    return rows
      .map(
        (x) => ` <tr> <td><b>${esc(x.transaction_number)}</b></td> <td> <b>${esc(x.student.full_name || "Santri")}</b> <small class="pay-sub"> ${esc(x.student.student_code || "—")} · NIS ${esc( x.student.nis || "—" )} </small> </td> <td>${dateText(x.payment_date)}</td> <td>${x.payment_method === "cash" ? "Tunai" : "Transfer"}</td> <td><b>${rupiah(x.amount)}</b></td> <td> <span class="pay-status ${x.status}"> ${x.status === "posted" ? "Tercatat" : "Dibatalkan"} </span> </td> <td>${esc(x.creator)}</td> <td> <button class="table-action" data-pay-detail="${x.id}"> Detail </button> </td> </tr> `
      )
      .join("");
  }

  function renderHistory(rows) {
    historyCache = rows;

    const p = $("#pageContent");
    if (!p) return;

    const live = rows.filter((x) => x.status === "posted");

    p.innerHTML =
      heading(
        isPetugas() ? "Riwayat pembayaran saya" : "Riwayat pembayaran",
        "Daftar transaksi tersimpan. Pembatalan hanya dapat dilakukan Admin."
      ) +
      ` <div class="pay-stats"> <article> <small>Transaksi ditampilkan</small> <b>${rows.length}</b> </article> <article> <small>Transaksi aktif</small> <b>${live.length}</b> </article> <article> <small>Total transaksi aktif</small> <b>${rupiah(live.reduce((s, x) => s + Number(x.amount), 0))}</b> </article> <article> <small>Dibatalkan</small> <b>${rows.length - live.length}</b> </article> </div> <section class="panel table-panel"> <div class="table-toolbar"> <div> <h3>Daftar transaksi</h3> <p class="muted tiny">Maksimal 100 transaksi terbaru</p> </div> <div class="toolbar-controls"> <input id="payHistorySearch" class="search-input" placeholder="Cari nomor atau nama santri" > <button class="btn btn-outline" data-pay-action="refresh"> Muat ulang </button> </div> </div> <div class="table-scroll"> <table> <thead> <tr> <th>NO. TRANSAKSI</th> <th>SANTRI</th> <th>TANGGAL</th> <th>METODE</th> <th>NOMINAL</th> <th>STATUS</th> <th>PETUGAS</th> <th>AKSI</th> </tr> </thead> <tbody id="payHistoryRows"> ${historyRows(rows)} </tbody> </table> </div> </section> `;

    $("#payHistorySearch")?.addEventListener("input", (e) => {
      const value = e.target.value.toLowerCase();

      const filtered = rows.filter((x) =>
        [
          x.transaction_number,
          x.student.full_name,
          x.student.student_code,
          x.student.nis,
          x.creator,
        ]
          .join(" ")
          .toLowerCase()
          .includes(value)
      );

      $("#payHistoryRows").innerHTML = historyRows(filtered);
    });
  }
  async function detail(id) {
    const { data: x, error } = await db
      .from("transactions")
      .select(
        "id,student_id,transaction_number,amount,payment_method,payment_date,proof_path,notes,status,void_reason,voided_at"
      )
      .eq("id", id)
      .eq("institution_id", ctx.institutionId)
      .single();
    if (error) throw error;
    const [sr, ar] = await Promise.all([
      db
        .from("students")
        .select("full_name,student_code,nis,class_name,room_name")
        .eq("id", x.student_id)
        .single(),
      db
        .from("transaction_allocations")
        .select("amount,bills(description,bill_number)")
        .eq("transaction_id", id),
    ]);
    if (sr.error) throw sr.error;
    if (ar.error) throw ar.error;
    const s = sr.data;
    let proof = null;
    if (x.proof_path) proof = await photoUrl(x.proof_path, "bukti-pembayaran");
    const m = document.createElement("div");
    m.id = "payDetailModal";
    m.className = "pay-modal";
    m.innerHTML = `<section class="pay-dialog"><div class="pay-dialog-head"><div><span class="eyebrow muted">DETAIL TRANSAKSI</span><h2>${esc( x.transaction_number )}</h2></div><button class="icon-btn" data-pay-action="close">×</button></div><div class="pay-detail-top"><span class="pay-status ${ x.status }">${x.status === "posted" ? "Tercatat" : "Dibatalkan"}</span><b>${rupiah( x.amount )}</b></div><div class="pay-detail-grid"><div><small>Nama santri</small><b>${esc( s.full_name )}</b></div><div><small>Kode / NIS</small><b>${esc(s.student_code)} / ${esc( s.nis || "—" )}</b></div><div><small>Kelas / kamar</small><b>${esc( s.class_name || "—" )} / ${esc( s.room_name || "—" )}</b></div><div><small>Tanggal pembayaran</small><b>${new Date( x.payment_date ).toLocaleString("id-ID")}</b></div><div><small>Metode</small><b>${ x.payment_method === "cash" ? "Tunai" : "Transfer" }</b></div><div><small>Catatan</small><b>${esc( x.notes || "—" )}</b></div></div><h3>Alokasi tagihan</h3><div class="pay-allocation-list">${( ar.data || [] ) .map( (a) => `<div><span>${esc( a.bills?.description || a.bills?.bill_number || "Tagihan" )}</span><b>${rupiah(a.amount)}</b></div>` ) .join("")}</div>${ proof ? `<p class="pay-proof"><a href="${esc( proof )}" target="_blank" rel="noopener">Buka bukti transfer ↗</a></p>` : "" }${ x.status === "void" ? `<div class="pay-void-note"><b>Alasan pembatalan</b><p>${esc( x.void_reason || "—" )}</p></div>` : "" }${ isAdmin() && x.status === "posted" ? `<div class="pay-dialog-actions"><button class="btn btn-danger" data-pay-void="${x.id}">Batalkan transaksi</button></div>` : "" }</section>`;
    $("#payDetailModal")?.remove();
    document.body.append(m);
  }
  async function voidPayment(id) {
    if (!isAdmin())
      return toast("Hanya Admin yang dapat membatalkan transaksi.", "error");
    const reason = prompt("Tuliskan alasan pembatalan transaksi (wajib):");
    if (reason === null) return;
    if (!reason.trim()) return toast("Alasan pembatalan wajib diisi.", "error");
    if (
      !confirm(
        "Yakin membatalkan transaksi ini? Saldo tagihan akan dihitung ulang."
      )
    )
      return;
    try {
      const { error } = await db.rpc("void_payment", {
        p_institution_id: ctx.institutionId,
        p_transaction_id: id,
        p_reason: reason.trim(),
      });
      if (error) throw error;
      $("#payDetailModal")?.remove();
      toast("Transaksi berhasil dibatalkan.");
      await loadHistory();
    } catch (e) {
      toast(e.message || "Pembatalan gagal.", "error");
    }
  }
  function exportHistory() {
    if (!isAdmin()) {
      return toast("Akses ekspor hanya untuk Admin.", "error");
    }

    const rows = historyCache;

    const data = [
      [
        "Nomor Transaksi",
        "Nama Santri",
        "NIS",
        "Jenis Pembayaran",
        "Tanggal",
        "Nominal",
        "Metode",
        "Status",
        "Petugas",
      ],
      ...rows.map((x) => [
        x.transaction_number,
        x.student.full_name,
        x.student.nis,
        (x.allocations || [])
          .map((a) => a.bills?.description || a.bills?.bill_number)
          .filter(Boolean)
          .join(", "),
        dateText(x.payment_date),
        x.amount,
        x.payment_method === "cash" ? "Tunai" : "Transfer",
        x.status === "posted" ? "Terkonfirmasi" : "Dibatalkan",
        x.creator,
      ]),
    ];

    const csv = data
      .map((row) =>
        row
          .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
          .join(",")
      )
      .join("\n");

    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "riwayat-transaksi.csv";
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    toast("Ekspor riwayat transaksi berhasil.");
  }
  document.addEventListener(
    "click",
    async (e) => {
      const oldMenu = e.target.closest('#mainNav [data-page="transactions"]');

      if (oldMenu) {
        e.preventDefault();
        e.stopImmediatePropagation();
        await openPage("history");
        return;
      }

      const n = e.target.closest("[data-pay-nav]");

      if (n) {
        e.preventDefault();
        e.stopImmediatePropagation();

        await openPage(n.id === "paymentEntryNavigation" ? "entry" : "history");
        return;
      }

      const s = e.target.closest("[data-pay-student]");

      if (s) {
        e.preventDefault();
        e.stopImmediatePropagation();

        const found = students.find((x) => x.id === s.dataset.payStudent);

        if (found) {
          try {
            await chooseStudent(found);
          } catch (error) {
            errorPage(error.message);
          }
        }
        return;
      }

      const d = e.target.closest("[data-pay-detail]");

      if (d) {
        e.preventDefault();
        e.stopImmediatePropagation();
        try {
          await detail(d.dataset.payDetail);
        } catch (error) {
          toast(error.message || "Detail gagal dibuka.", "error");
        }
        return;
      }

      const v = e.target.closest("[data-pay-void]");

      if (v) {
        e.preventDefault();
        e.stopImmediatePropagation();
        await voidPayment(v.dataset.payVoid);
        return;
      }

      const a = e.target.closest("[data-pay-action]");
      if (!a) return;

      e.preventDefault();
      e.stopImmediatePropagation();

      const act = a.dataset.payAction;

      if (act === "change") {
        student = null;
        bills = [];
        amounts = {};
        renderEntry();
      } else if (act === "new") {
        await openPage("entry");
      } else if (act === "history" || act === "refresh") {
        await openPage("history");
      } else if (act === "export") {
        exportHistory();
      } else if (act === "close") {
        $("#payDetailModal")?.remove();
      } else if (act === "retry") {
        await openPage(mode);
      }
    },
    true
  );

  // Pencarian halaman pembayaran memakai filter khusus di renderHistory().
  // Jangan pasang listener lama untuk tableSearch/statusFilter karena elemen
  // tersebut milik halaman demo dan applyHistoryFilter() tidak tersedia.
  document.addEventListener("input", (e) => {
    if (e.target.id === "payStudentSearch") {
      clearTimeout(timer);
      timer = setTimeout(
        () =>
          search(e.target.value).catch((x) =>
            toast(x.message || "Pencarian gagal.", "error")
          ),
        250
      );
    }
    const input = e.target.closest("[data-pay-amount]");
    if (input) {
      const b = bills.find((x) => x.id === input.dataset.payAmount);
      let n = Math.max(0, Math.floor(Number(input.value || 0)));
      if (b) n = Math.min(n, b.remaining);
      amounts[input.dataset.payAmount] = n;
      if (Number(input.value || 0) > (b?.remaining || 0))
        input.value = String(n);
      if ($("#payTotal")) $("#payTotal").textContent = rupiah(total());
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.name === "method") {
      const f = $("#payProof"),
        hint = $("#payProofHint"),
        required = e.target.value === "transfer";
      if (f) f.required = required;
      if (hint)
        hint.textContent = required ? "(wajib)" : "(opsional untuk tunai)";
    }
  });
  document.addEventListener(
    "submit",
    (e) => {
      if (e.target.id === "payForm") {
        e.preventDefault();
        e.stopImmediatePropagation();
        savePayment(e.target);
      }
    },
    true
  );
  async function initNav() {
    try {
      ctx = await context();
      nav();
    } catch {
      ctx = null;
      $("#paymentEntryNavigation")?.remove();
      $("#paymentHistoryNavigation")?.remove();
    }
  }
  db.auth.onAuthStateChange(() => Promise.resolve().then(initNav));
  // app.js membangun ulang isi #mainNav setiap kali halaman dirender.
  // Pasang kembali menu integrasi setelah render, agar menu tidak menghilang.
  document.addEventListener("sps:page-rendered", () => {
    context()
      .then((nextContext) => {
        ctx = nextContext;
        nav();
      })
      .catch((error) => {
        console.warn("Navigasi pembayaran belum dapat disinkronkan:", error);
      });
  });

  initNav();

  document.addEventListener("sps:restore-page", (event) => {
    const page = event.detail?.page;

    if (page === "paymentEntry") {
      openPage("entry").catch((error) => {
        errorPage(error.message || "Halaman gagal dipulihkan.");
      });
    }

    if (page === "paymentHistory") {
      openPage("history").catch((error) => {
        errorPage(error.message || "Halaman gagal dipulihkan.");
      });
    }
  });
})();
