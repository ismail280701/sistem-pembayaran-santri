(() => {
  "use strict";

  if (window.SPS_STUDENT_V1) return;
  window.SPS_STUDENT_V1 = true;

  const core = window.SPS_CORE;
  if (!core?.db) {
    console.error("Fitur QR dan riwayat santri: SPS Core tidak tersedia.");
    return;
  }

  const db = core.db;
  const $ = (selector, root = document) => root.querySelector(selector);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
  const rupiah = value => new Intl.NumberFormat("id-ID", {
    style: "currency", currency: "IDR", maximumFractionDigits: 0
  }).format(Number(value || 0));
  const dateText = value => value
    ? new Intl.DateTimeFormat("id-ID", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      }).format(new Date(value))
    : "—";

  let activeContext = null;
  let scanner = null;
  let scannerBusy = false;
  let currentSheetStudent = null;

  function toast(message, type = "success") {
    const region = $("#toastRegion");
    if (!region) {
      window.alert(message);
      return;
    }
    const item = document.createElement("div");
    item.className = `toast ${type}`;
    item.textContent = message;
    region.append(item);
    window.setTimeout(() => item.remove(), 3500);
  }

  async function getContext() {
    activeContext = await core.getContext();
    return activeContext;
  }

  function closeStudentSheet() {
    $("#spsV1StudentSheet")?.remove();
    currentSheetStudent = null;
  }

  function historyMarkup(transactions, allocationsByTransaction) {
    if (!transactions.length) {
      return `<div class="sps-v1-empty">
        <b>Belum ada riwayat pembayaran</b>
        <span>Transaksi santri ini akan muncul di sini setelah pembayaran dicatat.</span>
      </div>`;
    }

    return `<div class="sps-v1-history-scroll">
      <table class="sps-v1-history-table">
        <thead><tr>
          <th>TANGGAL</th><th>NO. TRANSAKSI</th><th>PEMBAYARAN</th>
          <th>METODE</th><th>NOMINAL</th><th>STATUS</th>
        </tr></thead>
        <tbody>${transactions.map(transaction => {
          const allocations = allocationsByTransaction[transaction.id] || [];
          const allocationText = allocations.length
            ? allocations.map(item => {
                const bill = item.bills || {};
                return `${esc(bill.description || bill.bill_number || "Tagihan")} (${rupiah(item.amount)})`;
              }).join("<br>")
            : "Rincian tagihan tidak tersedia";
          const status = transaction.status === "posted" ? "Tercatat"
            : transaction.status === "void" ? "Dibatalkan" : esc(transaction.status || "—");
          return `<tr>
            <td>${esc(dateText(transaction.payment_date))}</td>
            <td><b>${esc(transaction.transaction_number || "—")}</b></td>
            <td><small>${allocationText}</small></td>
            <td>${transaction.payment_method === "cash" ? "Tunai" : "Transfer"}</td>
            <td><b>${rupiah(transaction.amount)}</b></td>
            <td><span class="sps-v1-status ${transaction.status === "posted" ? "is-posted" : "is-void"}">${status}</span></td>
          </tr>`;
        }).join("")}</tbody>
      </table>
    </div>`;
  }

  async function loadStudentHistory(studentId, institutionId) {
    const { data: transactions, error } = await db
      .from("transactions")
      .select("id,transaction_number,amount,payment_method,payment_date,status")
      .eq("institution_id", institutionId)
      .eq("student_id", studentId)
      .order("payment_date", { ascending: false })
      .limit(50);

    if (error) throw error;

    const rows = transactions || [];
    const ids = rows.map(row => row.id);
    let allocations = [];

    if (ids.length) {
      const result = await db
        .from("transaction_allocations")
        .select("transaction_id,amount,bills(description,bill_number)")
        .in("transaction_id", ids);

      if (result.error) throw result.error;
      allocations = result.data || [];
    }

    const map = {};
    allocations.forEach(item => {
      if (!map[item.transaction_id]) map[item.transaction_id] = [];
      map[item.transaction_id].push(item);
    });

    return { rows, map };
  }

  async function openStudentDetail(studentId) {
    const context = await getContext();

    const { data: student, error } = await db
      .from("students")
      .select("id,institution_id,student_code,nis,nik,full_name,gender,birth_date,class_name,room_name,parent_name,parent_phone,address,photo_path,barcode_value,status,notes")
      .eq("id", studentId)
      .eq("institution_id", context.institutionId)
      .single();

    if (error) throw error;
    currentSheetStudent = student;

    let photoUrl = null;
    if (student.photo_path) {
      const signed = await db.storage.from("foto-santri")
        .createSignedUrl(student.photo_path, 3600);
      if (!signed.error) photoUrl = signed.data?.signedUrl || null;
    }

    let history = { rows: [], map: {} };
    let historyError = null;
    try {
      history = await loadStudentHistory(student.id, context.institutionId);
    } catch (error) {
      console.error("Riwayat pembayaran santri:", error);
      historyError = error.message || "Riwayat pembayaran tidak dapat dimuat.";
    }

    const barcode = student.barcode_value || student.student_code;
    const sheet = document.createElement("div");
    sheet.id = "spsV1StudentSheet";
    sheet.className = "sps-v1-sheet";
    sheet.innerHTML = `
      <section class="sps-v1-sheet-card" role="dialog" aria-modal="true" aria-label="Detail santri">
        <div class="sps-v1-handle"></div>
        <header class="sps-v1-sheet-head">
          <div><span class="eyebrow muted">PROFIL SANTRI</span><h2>Detail santri</h2></div>
          <button class="icon-btn" type="button" data-sps-v1-close aria-label="Tutup">×</button>
        </header>

        <div class="sps-v1-profile">
          ${photoUrl
            ? `<img src="${esc(photoUrl)}" alt="Foto ${esc(student.full_name)}">`
            : `<div class="sps-v1-avatar">${esc(String(student.full_name || "?").split(/\s+/).slice(0, 2).map(x => x[0] || "").join("").toUpperCase())}</div>`}
          <div><h3>${esc(student.full_name)}</h3><p>${esc(student.student_code)} · ${esc(student.status)}</p></div>
        </div>

        <div class="sps-v1-detail-grid">
          ${[
            ["Kode santri", student.student_code], ["NIS", student.nis],
            ["NIK", student.nik], ["Jenis kelamin", student.gender === "L" ? "Laki-laki" : student.gender === "P" ? "Perempuan" : "—"],
            ["Tanggal lahir", student.birth_date], ["Kelas", student.class_name],
            ["Kamar", student.room_name], ["Orang tua/wali", student.parent_name],
            ["Nomor HP wali", student.parent_phone], ["Alamat", student.address],
            ["Status", student.status]
          ].map(([label, value]) => `<div><small>${esc(label)}</small><b>${esc(value || "—")}</b></div>`).join("")}
        </div>

        ${student.notes ? `<div class="sps-v1-notes"><b>Catatan</b><p>${esc(student.notes)}</p></div>` : ""}

        <section class="sps-v1-qr-section">
          <div><span class="eyebrow muted">IDENTITAS DIGITAL</span><h3>QR Code santri</h3>
            <p>Gunakan QR ini untuk mencari santri pada halaman Catat Pembayaran.</p></div>
          <div class="sps-v1-qr-card">
            <div id="spsV1QrCanvas" aria-label="QR Code santri"></div>
            <b>${esc(barcode)}</b>
            <button class="btn btn-outline" type="button" data-sps-v1-download-qr>Unduh QR Code</button>
          </div>
        </section>

        <section class="sps-v1-history-section">
          <div class="sps-v1-section-head">
            <div><span class="eyebrow muted">PEMANTAUAN KEUANGAN</span><h3>Riwayat pembayaran</h3></div>
            <span class="sps-v1-count">${history.rows.length} transaksi</span>
          </div>
          ${historyError
            ? `<div class="sps-v1-history-error"><b>Riwayat belum dapat dimuat</b><span>${esc(historyError)}</span></div>`
            : historyMarkup(history.rows, history.map)}
        </section>
      </section>`;

    $("#spsV1StudentSheet")?.remove();
    document.body.append(sheet);
    currentSheetStudent = student;

    const qrTarget = $("#spsV1QrCanvas", sheet);
    if (window.QRCode && qrTarget && barcode) {
      new window.QRCode(qrTarget, {
        text: String(barcode),
        width: 190,
        height: 190,
        colorDark: "#10243a",
        colorLight: "#ffffff",
        correctLevel: window.QRCode.CorrectLevel.M
      });
    } else if (qrTarget) {
      qrTarget.innerHTML = '<div class="sps-v1-qr-error">Library QR belum berhasil dimuat. Muat ulang halaman.</div>';
    }
  }

  function ensureScannerButton() {
    const input = $("#payStudentSearch");
    if (!input || $("#spsV1ScanButton")) return;

    const wrapper = document.createElement("div");
    wrapper.className = "sps-v1-scan-wrap";
    input.parentNode.insertBefore(wrapper, input);
    wrapper.append(input);

    const button = document.createElement("button");
    button.type = "button";
    button.id = "spsV1ScanButton";
    button.className = "btn btn-outline sps-v1-scan-button";
    button.innerHTML = '<span aria-hidden="true">▦</span> Pindai QR';
    button.setAttribute("aria-label", "Pindai QR Code menggunakan kamera");
    wrapper.append(button);
  }

  function ensureScannerModal() {
    if ($("#spsV1ScannerModal")) return;
    const modal = document.createElement("div");
    modal.id = "spsV1ScannerModal";
    modal.className = "sps-v1-scanner-modal";
    modal.innerHTML = `
      <section class="sps-v1-scanner-card" role="dialog" aria-modal="true" aria-labelledby="spsV1ScannerTitle">
        <header><div><span class="eyebrow muted">PEMINDAIAN IDENTITAS</span><h2 id="spsV1ScannerTitle">Pindai QR santri</h2></div>
          <button class="icon-btn" type="button" data-sps-v1-scanner-close aria-label="Tutup">×</button>
        </header>
        <p>Arahkan kamera ke QR Code santri. Izinkan akses kamera jika diminta oleh browser.</p>
        <div id="spsV1ScannerRegion"></div>
        <div id="spsV1ScannerMessage" role="status">Menyiapkan kamera...</div>
        <button class="btn btn-outline sps-v1-scanner-close" type="button" data-sps-v1-scanner-close>Tutup pemindai</button>
      </section>`;
    document.body.append(modal);
  }

  async function stopScanner() {
    if (!scanner) return;
    try {
      if (scanner.isScanning) await scanner.stop();
      await scanner.clear();
    } catch (error) {
      console.warn("Penutupan kamera:", error);
    }
    scanner = null;
    scannerBusy = false;
  }

  async function closeScanner() {
    await stopScanner();
    $("#spsV1ScannerModal")?.remove();
  }

  async function openScanner() {
    ensureScannerModal();
    const modal = $("#spsV1ScannerModal");
    const message = $("#spsV1ScannerMessage");
    modal.classList.add("is-open");

    if (!window.Html5Qrcode) {
      message.textContent = "Library pemindai belum tersedia. Periksa koneksi internet lalu muat ulang halaman.";
      return;
    }

    try {
      scanner = new window.Html5Qrcode("spsV1ScannerRegion");
      message.textContent = "Meminta izin kamera...";
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 230, height: 230 }, aspectRatio: 1 },
        async decodedText => {
          if (scannerBusy) return;
          scannerBusy = true;
          const input = $("#payStudentSearch");
          if (input) {
            input.value = decodedText.trim();
            input.dispatchEvent(new Event("input", { bubbles: true }));
          }
          message.textContent = "QR terbaca. Hasil pencarian santri sedang dimuat...";
          await closeScanner();
          toast("QR berhasil dipindai. Periksa hasil pencarian santri.");
        },
        () => {}
      );
      message.textContent = "Kamera aktif. Arahkan QR Code ke dalam kotak pemindaian.";
    } catch (error) {
      console.error("Pemindai QR:", error);
      message.textContent = error?.message
        ? `Kamera tidak dapat dibuka: ${error.message}`
        : "Kamera tidak dapat dibuka. Periksa izin kamera dan pastikan aplikasi dibuka melalui HTTPS.";
      await stopScanner();
    }
  }

  document.addEventListener("click", async event => {
    const detailButton = event.target.closest("[data-db-detail]");
    if (detailButton) {
      event.preventDefault();
      event.stopImmediatePropagation();
      try {
        await openStudentDetail(detailButton.dataset.dbDetail);
      } catch (error) {
        console.error(error);
        toast(error.message || "Detail santri gagal dimuat.", "error");
      }
      return;
    }

    if (event.target.closest("[data-sps-v1-close]")) {
      closeStudentSheet();
      return;
    }

    if (event.target.closest("[data-sps-v1-download-qr]")) {
      const target = $("#spsV1QrCanvas");
      const canvas = target?.querySelector("canvas");
      const image = target?.querySelector("img");
      const source = canvas?.toDataURL("image/png") || image?.src;
      if (!source) return toast("QR Code belum tersedia.", "error");
      const link = document.createElement("a");
      link.href = source;
      link.download = `QR-${(currentSheetStudent?.student_code || "santri").replace(/[^a-zA-Z0-9_-]/g, "-")}.png`;
      link.click();
      return;
    }

    if (event.target.closest("#spsV1ScanButton")) {
      await openScanner();
      return;
    }

    if (event.target.closest("[data-sps-v1-scanner-close]")) {
      await closeScanner();
      return;
    }

    if (event.target.id === "spsV1ScannerModal") {
      await closeScanner();
      return;
    }

    if (event.target.id === "spsV1StudentSheet") {
      closeStudentSheet();
    }
  }, true);

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeStudentSheet();
      if ($("#spsV1ScannerModal")) closeScanner();
    }
  });

  const page = $("#pageContent");
  if (page) {
    new MutationObserver(() => ensureScannerButton())
      .observe(page, { childList: true, subtree: true });
  }

  ensureScannerButton();

  db.auth.onAuthStateChange((event, session) => {
    if (!session?.user) {
      activeContext = null;
      closeStudentSheet();
      if ($("#spsV1ScannerModal")) closeScanner();
    }
  });

  console.info("Fitur V1 QR santri dan riwayat pembayaran siap dimuat.");
})();
