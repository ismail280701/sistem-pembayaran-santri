(() => {
  "use strict";
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const money = n => new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
  const initials = name => name.split(" ").slice(0,2).map(x=>x[0]).join("").toUpperCase();
  const today = new Intl.DateTimeFormat("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date());

  const state = {
    role:"admin", page:"dashboard", search:"", filter:"Semua",
    students:[
      {id:"SAN-0001",name:"Ahmad Fauzi",nis:"2024001",className:"6A",room:"Al-Farabi",parent:"Bapak Hasan",phone:"081234567801",status:"Aktif",paid:"Lunas"},
      {id:"SAN-0002",name:"Muhammad Ali",nis:"2024002",className:"5B",room:"Al-Kindi",parent:"Ibu Fatimah",phone:"081234567802",status:"Aktif",paid:"Sebagian"},
      {id:"SAN-0003",name:"Abdullah Rahman",nis:"2024003",className:"6A",room:"Al-Farabi",parent:"Bapak Umar",phone:"081234567803",status:"Aktif",paid:"Belum bayar"},
      {id:"SAN-0004",name:"Hasan Basri",nis:"2024004",className:"4A",room:"Al-Ghazali",parent:"Bapak Yusuf",phone:"081234567804",status:"Aktif",paid:"Lunas"},
      {id:"SAN-0005",name:"Rizki Maulana",nis:"2024005",className:"5B",room:"Al-Kindi",parent:"Ibu Siti",phone:"081234567805",status:"Aktif",paid:"Belum bayar"}
    ],
    staff:[
      {id:"USR-001",name:"Ismail",username:"admin",role:"Admin",status:"Aktif",count:128,amount:18400000},
      {id:"USR-002",name:"Ahmad Syukri",username:"petugas01",role:"Petugas",status:"Aktif",count:76,amount:11200000},
      {id:"USR-003",name:"Abdul Karim",username:"pimpinan",role:"Pimpinan",status:"Aktif",count:0,amount:0}
    ],
    transactions:[
      {id:"TRX-202612-001",student:"Ahmad Fauzi",nis:"2024001",type:"SPP Desember",date:"05 Des 2026",amount:300000,method:"Tunai",status:"Terkonfirmasi",operator:"Ahmad Syukri"},
      {id:"TRX-202612-002",student:"Muhammad Ali",nis:"2024002",type:"Daftar Ulang",date:"05 Des 2026",amount:500000,method:"Transfer",status:"Menunggu verifikasi",operator:"Ahmad Syukri"},
      {id:"TRX-202612-003",student:"Hasan Basri",nis:"2024004",type:"SPP Desember",date:"04 Des 2026",amount:300000,method:"Tunai",status:"Terkonfirmasi",operator:"Ismail"},
      {id:"TRX-202612-004",student:"Rizki Maulana",nis:"2024005",type:"Ujian Semester",date:"04 Des 2026",amount:150000,method:"Transfer",status:"Terkonfirmasi",operator:"Ahmad Syukri"}
    ],
    expenses:[{title:"Pembelian alat kebersihan",date:"03 Des 2026",amount:450000,category:"Operasional"},{title:"Perbaikan lampu asrama",date:"02 Des 2026",amount:275000,category:"Pemeliharaan"}],
    paymentTypes:["SPP Bulanan","Daftar Ulang","Ujian Semester","Kegiatan Pondok"],
    corrections:[]
  };

  const roleNames = {pimpinan:"Pimpinan / Pengawas",admin:"Admin",petugas:"Petugas Pembayaran"};
  const menus = {
    pimpinan:[["dashboard","▦","Dashboard"],["students","♙","Data Santri"],["staff","♧","Tim Pembayaran"],["transactions","▤","Transaksi"],["reports","▥","Laporan Keuangan"]],
    admin:[["dashboard","▦","Dashboard"],["students","♙","Data Santri"],["staff","♧","Tim Pembayaran"],["paymentTypes","◈","Jenis Pembayaran"],["transactions","▤","Riwayat Transaksi"],["finance","↗","Pemasukan & Pengeluaran"],["reports","▥","Laporan"],["settings","⚙","Pengaturan"]],
    petugas:[["dashboard","▦","Dashboard Saya"],["students","♙","Cari Santri"],["transactions","▤","Transaksi Saya"]]
  };

  function toast(message,type="success"){const el=document.createElement("div");el.className="toast "+type;el.textContent=message;$("#toastRegion").append(el);setTimeout(()=>el.remove(),3200)}
  function statusClass(s){return s==="Lunas"||s==="Terkonfirmasi"||s==="Aktif"?"success":s==="Belum bayar"||s==="Ditolak"?"danger":s==="Sebagian"||s==="Menunggu verifikasi"?"warning":"info"}
  function pageHeading(title,desc,actions=""){return `<div class="page-heading"><div><span class="eyebrow muted">${state.role==="petugas"?"AREA PETUGAS":state.role==="pimpinan"?"AREA PENGAWAS":"AREA ADMINISTRASI"}</span><h1>${title}</h1><p>${desc}</p></div><div class="heading-actions">${actions}</div></div>`}
  function stat(label,value,icon,foot="",color=""){return `<article class="stat-card"><div class="stat-top"><span class="stat-icon ${color}">${icon}</span><span class="tiny muted">Ringkasan</span></div><div class="stat-label">${label}</div><div class="stat-value">${value}</div><div class="stat-foot">${foot}</div></article>`}
  function tableEmpty(message="Belum ada data yang tersedia."){return `<div class="empty-state"><b>Data belum tersedia</b>${message}</div>`}
  function transactionRows(rows){if(!rows.length)return `<tr><td colspan="7">${tableEmpty("Coba ubah kata kunci atau filter pencarian.")}</td></tr>`;return rows.map(t=>`<tr><td><b>${t.id}</b></td><td><div class="person-cell"><span class="mini-avatar">${initials(t.student)}</span><div><b>${t.student}</b><small>${t.nis}</small></div></div></td><td>${t.type}</td><td>${t.date}</td><td><b>${money(t.amount)}</b></td><td>${t.method}</td><td><span class="status ${statusClass(t.status)}">${t.status}</span></td><td><button class="table-action" data-transaction="${t.id}">Detail</button></td></tr>`).join("")}
  function studentRows(rows){if(!rows.length)return `<tr><td colspan="6">${tableEmpty("Tidak ada santri yang cocok.")}</td></tr>`;return rows.map(s=>`<tr><td><div class="person-cell"><span class="mini-avatar">${initials(s.name)}</span><div><b>${s.name}</b><small>${s.id}</small></div></div></td><td>${s.nis}</td><td>${s.className}</td><td>${s.room}</td><td><span class="status ${statusClass(s.paid)}">${s.paid}</span></td><td><button class="table-action" data-student="${s.id}">Lihat detail</button></td></tr>`).join("")}
  function recentTransactions(){return `<div class="panel table-panel"><div class="table-toolbar"><div><h3>Transaksi terbaru</h3><p class="muted tiny">Aktivitas pembayaran terakhir yang tercatat</p></div><button class="text-link" data-page="transactions">Lihat semua →</button></div><div class="table-scroll"><table><thead><tr><th>NO. TRANSAKSI</th><th>SANTRI</th><th>JENIS PEMBAYARAN</th><th>TANGGAL</th><th>NOMINAL</th><th>METODE</th><th>STATUS</th><th></th></tr></thead><tbody>${transactionRows(state.role==="petugas"?state.transactions.filter(t=>t.operator==="Ahmad Syukri"):state.transactions)}</tbody></table></div></div>`}
  function chartPanel(){return `<section class="panel"><div class="panel-head"><div><h3>Ringkasan pemasukan</h3><p>Ilustrasi tren pemasukan enam bulan terakhir</p></div><select class="select-small" aria-label="Periode grafik"><option>6 bulan</option><option>12 bulan</option></select></div><div class="chart-placeholder">${[42,58,49,76,64,92].map((h,i)=>`<div class="chart-col"><div class="chart-bars"><div class="bar" style="height:${h*.65}%"></div><div class="bar main" style="height:${h}%"></div></div><small>${["Jul","Agu","Sep","Okt","Nov","Des"][i]}</small></div>`).join("")}</div><div class="legend"><span>Pemasukan SPP</span><span>Pembayaran lainnya</span></div></section>`}
  function activityPanel(){return `<section class="panel"><div class="panel-head"><div><h3>Aktivitas terbaru</h3><p>Ringkasan kegiatan sistem</p></div><span class="status success">Live demo</span></div><div class="activity-list">${state.transactions.slice(0,4).map(t=>`<div class="activity-item"><span class="activity-dot">↗</span><div class="activity-copy"><b>${t.operator} mencatat pembayaran</b><small>${t.student} · ${t.type}</small></div><span class="activity-amount">${money(t.amount)}</span></div>`).join("")}</div></section>`}
  function dashboard(){
    const petugas=state.role==="petugas";
    const stats=petugas?[
      stat("Transaksi hari ini","12","▤","Transaksi yang dicatat hari ini"),
      stat("Nominal tercatat",money(3250000),"↗","Total nominal demonstrasi","gold"),
      stat("Tunai","8","▣","Transaksi tunai"),
      stat("Menunggu verifikasi","2","◷","Transfer yang perlu diperiksa","red")
    ]:[
      stat("Total pemasukan",money(45800000),"↗","Periode tahun berjalan",""),
      stat("Total pengeluaran",money(12500000),"▣","Pencatatan kas sederhana","gold"),
      stat("Santri aktif",state.students.length,"♙","Data demonstrasi","blue"),
      stat("Belum lunas SPP","38","◷","Perlu tindak lanjut","red")
    ];
    const title=petugas?"Selamat datang, Ahmad Syukri":"Selamat datang, "+(state.role==="pimpinan"?"Pimpinan":"Admin");
    return pageHeading(title,"Berikut ringkasan aktivitas pembayaran pondok hari ini.",petugas?'<button class="btn btn-primary" data-action="newTransaction">＋ Catat pembayaran</button>':'<button class="btn btn-outline" data-page="reports">Lihat laporan ↗</button>')+
      `<div class="stats-grid">${stats.join("")}</div><div class="dashboard-grid">${chartPanel()}${activityPanel()}</div>${recentTransactions()}`;
  }
  function studentsPage(){
    const canEdit=state.role==="admin";
    const actions=canEdit?'<button class="btn btn-primary" data-action="addStudent">＋ Tambah santri</button>':'';
    const rows=state.students.filter(s=>(s.name+" "+s.nis+" "+s.id+" "+s.room+" "+s.className).toLowerCase().includes(state.search.toLowerCase()));
    return pageHeading("Data santri","Kelola dan periksa identitas serta status pembayaran santri.",actions)+
    `<div class="filter-row"><button class="filter-chip active" data-student-filter="Semua">Semua santri</button><button class="filter-chip" data-student-filter="Lunas">Lunas</button><button class="filter-chip" data-student-filter="Sebagian">Sebagian</button><button class="filter-chip" data-student-filter="Belum bayar">Belum lunas</button></div>
    <div class="panel table-panel"><div class="table-toolbar"><div><h3>Daftar santri</h3><p class="muted tiny">${state.students.length} data demonstrasi</p></div><div class="toolbar-controls"><input class="search-input" id="tableSearch" placeholder="Cari nama, NIS, kamar..." value="${state.search}"><button class="btn btn-outline" data-action="scan">▦ Scan QR</button></div></div><div class="table-scroll"><table><thead><tr><th>NAMA SANTRI</th><th>NIS</th><th>KELAS</th><th>KAMAR</th><th>STATUS SPP</th><th>AKSI</th></tr></thead><tbody>${studentRows(rows.filter(s=>state.filter==="Semua"||s.paid===state.filter))}</tbody></table></div></div>`;
  }
  function staffPage(){
    const canEdit=state.role==="admin";
    return pageHeading("Tim pembayaran","Lihat petugas, peran, dan ringkasan aktivitas masing-masing.",canEdit?'<button class="btn btn-primary" data-action="addStaff">＋ Tambah anggota</button>':'')+
    `<div class="panel table-panel"><div class="table-toolbar"><div><h3>Daftar pengguna</h3><p class="muted tiny">Informasi akun dan aktivitas</p></div><input class="search-input" id="staffSearch" placeholder="Cari nama atau username..."></div><div class="table-scroll"><table><thead><tr><th>NAMA PENGGUNA</th><th>USERNAME</th><th>ROLE</th><th>TRANSAKSI</th><th>NOMINAL TERCATAT</th><th>STATUS</th><th></th></tr></thead><tbody id="staffRows">${state.staff.map(u=>`<tr><td><div class="person-cell"><span class="mini-avatar">${initials(u.name)}</span><b>${u.name}</b></div></td><td>${u.username}</td><td>${u.role}</td><td>${u.count}</td><td>${money(u.amount)}</td><td><span class="status success">${u.status}</span></td><td><button class="table-action" data-staff="${u.id}">Detail</button></td></tr>`).join("")}</tbody></table></div></div>`;
  }
  function transactionsPage(){
    const rows=state.transactions.filter(t=>state.role!=="petugas"||t.operator==="Ahmad Syukri").filter(t=>(t.id+" "+t.student+" "+t.nis+" "+t.type+" "+t.operator).toLowerCase().includes(state.search.toLowerCase()));
    return pageHeading(state.role==="petugas"?"Transaksi saya":"Riwayat transaksi","Telusuri transaksi, periksa status, dan buka detail pembayaran.",state.role==="petugas"?'<button class="btn btn-primary" data-action="newTransaction">＋ Catat pembayaran</button>':'<button class="btn btn-outline" data-action="exportTransactions">↓ Ekspor CSV</button>')+
    `<div class="stats-grid">${stat("Jumlah transaksi",rows.length,"▤","Data yang tampil")}${stat("Terkonfirmasi",rows.filter(t=>t.status==="Terkonfirmasi").length,"✓","Transaksi sah")}${stat("Menunggu verifikasi",rows.filter(t=>t.status==="Menunggu verifikasi").length,"◷","Perlu pemeriksaan","gold")}${stat("Total nominal",money(rows.reduce((a,t)=>a+t.amount,0)),"↗","Nominal pada daftar","blue")}</div>
    <div class="panel table-panel"><div class="table-toolbar"><div><h3>Semua transaksi</h3><p class="muted tiny">Pilih transaksi untuk melihat informasi lebih lanjut</p></div><div class="toolbar-controls"><input class="search-input" id="tableSearch" placeholder="Cari transaksi, santri..." value="${state.search}"><select class="select-small" id="statusFilter"><option>Semua status</option><option>Terkonfirmasi</option><option>Menunggu verifikasi</option></select></div></div><div class="table-scroll"><table><thead><tr><th>NO. TRANSAKSI</th><th>SANTRI</th><th>JENIS</th><th>TANGGAL</th><th>NOMINAL</th><th>METODE</th><th>STATUS</th><th></th></tr></thead><tbody id="transactionRows">${transactionRows(rows)}</tbody></table></div></div>`;
  }
  function paymentTypesPage(){return pageHeading("Jenis pembayaran","Atur jenis pembayaran dan karakter tagihan yang berlaku di pondok.",'<button class="btn btn-primary" data-action="addPaymentType">＋ Tambah jenis</button>')+
    `<div class="notice">Jenis pembayaran yang dinonaktifkan tidak akan digunakan untuk tagihan baru. Riwayat transaksi lama tetap tersimpan.</div><div class="settings-grid" style="margin-top:15px">${state.paymentTypes.map((p,i)=>`<article class="setting-card"><span class="status ${i===0?"success":"info"}">${i===0?"Berulang":"Aktif"}</span><h3 style="margin-top:12px">${p}</h3><p>${i===0?"Tagihan rutin setiap bulan. Nominal dan aturan periode diatur admin.":"Jenis pembayaran sesuai kebutuhan lembaga."}</p><button class="btn btn-outline" data-payment-type="${p}">Kelola jenis</button></article>`).join("")}</div>`;
  }
  function financePage(){const income=state.transactions.filter(t=>t.status==="Terkonfirmasi").reduce((a,t)=>a+t.amount,0)+12000000;const expense=state.expenses.reduce((a,e)=>a+e.amount,0);return pageHeading("Pemasukan & pengeluaran","Catat arus kas sederhana berdasarkan data yang dimasukkan ke aplikasi.",'<button class="btn btn-primary" data-action="addExpense">＋ Catat pengeluaran</button>')+
    `<div class="stats-grid">${stat("Total pemasukan",money(income),"↗","Termasuk transaksi terkonfirmasi")}${stat("Total pengeluaran",money(expense),"▣","Catatan pengeluaran","gold")}${stat("Saldo tercatat",money(income-expense),"◈","Pemasukan dikurangi pengeluaran","blue")}${stat("Jumlah pengeluaran",state.expenses.length,"▤","Catatan demonstrasi")}</div>
    <div class="panel table-panel"><div class="table-toolbar"><div><h3>Riwayat pengeluaran</h3><p class="muted tiny">Pengeluaran yang dicatat admin</p></div></div><div class="table-scroll"><table><thead><tr><th>KETERANGAN</th><th>KATEGORI</th><th>TANGGAL</th><th>NOMINAL</th></tr></thead><tbody>${state.expenses.map(e=>`<tr><td><b>${e.title}</b></td><td>${e.category}</td><td>${e.date}</td><td><b>${money(e.amount)}</b></td></tr>`).join("")}</tbody></table></div></div>`;
  }
  function reportsPage(){return pageHeading("Laporan keuangan","Pilih jenis laporan dan periode untuk menyiapkan rekap.",'<button class="btn btn-outline" data-action="exportTransactions">↓ Ekspor transaksi CSV</button>')+
    `<div class="settings-grid">${[["Laporan SPP","Rekap tagihan dan pembayaran SPP per bulan."],["Laporan per santri","Riwayat pembayaran dan tunggakan individu."],["Laporan pemasukan","Rekap pemasukan berdasarkan periode dan jenis."],["Laporan pengeluaran","Daftar pengeluaran dan kategorinya."],["Laporan petugas","Aktivitas transaksi setiap petugas."],["Laporan koreksi","Riwayat koreksi dan persetujuannya."]].map((x,i)=>`<article class="setting-card"><span class="stat-icon ${i%2?"gold":""}">${["▤","♙","↗","▣","♧","✓"][i]}</span><h3 style="margin-top:12px">${x[0]}</h3><p>${x[1]}</p><button class="btn btn-outline" data-report="${x[0]}">Siapkan laporan →</button></article>`).join("")}</div><div class="notice" style="margin-top:16px">Ekspor pada versi frontend ini merupakan demonstrasi. Pembuatan PDF/Excel final akan diaktifkan setelah integrasi backend dan format laporan disepakati.</div>`;
  }
  function settingsPage(){return pageHeading("Pengaturan aplikasi","Atur identitas dan preferensi tampilan lembaga.",'<button class="btn btn-primary" data-action="saveSettings">Simpan pengaturan</button>')+
    `<div class="settings-grid"><article class="setting-card"><span class="stat-icon">▣</span><h3 style="margin-top:12px">Identitas pondok</h3><p>Nama lembaga, logo, alamat, dan informasi kuitansi.</p><button class="btn btn-outline" data-action="institutionSettings">Atur identitas</button></article><article class="setting-card"><span class="stat-icon gold">✦</span><h3 style="margin-top:12px">Tampilan dashboard</h3><p>Kata motivasi, warna tema, dan foto latar.</p><button class="btn btn-outline" data-action="appearanceSettings">Atur tampilan</button></article><article class="setting-card"><span class="stat-icon">♙</span><h3 style="margin-top:12px">Tahun ajaran & data master</h3><p>Kelola tahun ajaran, kelas, kamar, dan kelompok santri.</p><button class="btn btn-outline" data-action="masterSettings">Kelola data master</button></article><article class="setting-card"><span class="stat-icon red">◈</span><h3 style="margin-top:12px">Kapasitas & arsip</h3><p>Pantau pemakaian penyimpanan dan siapkan ekspor arsip.</p><button class="btn btn-outline" data-action="capacity">Lihat kapasitas</button></article></div>`;
  }
  function render(){
    const menu=menus[state.role];const item=menu.find(m=>m[0]===state.page)||menu[0];$("#breadcrumbPage").textContent=item[2];
    $("#mainNav").innerHTML=menu.map(m=>`<button class="nav-link ${state.page===m[0]?"active":""}" data-page="${m[0]}"><span class="nav-icon">${m[1]}</span>${m[2]}</button>`).join("");
    const pages={dashboard,students:studentsPage,staff:staffPage,transactions:transactionsPage,paymentTypes:paymentTypesPage,finance:financePage,reports:reportsPage,settings:settingsPage};
    $("#pageContent").innerHTML=(pages[state.page]||dashboard)();
    $("#todayLabel").textContent=today;
    $("#institutionName").textContent="Pondok Pesantren";
    $("#userName").textContent=state.role==="petugas"?"Ahmad Syukri":state.role==="pimpinan"?"Abdul Karim":"Ismail";
    $("#topUserName").textContent=$("#userName").textContent;
    $("#userRole").textContent=roleNames[state.role];$("#topUserRole").textContent=roleNames[state.role];
    document.dispatchEvent(new CustomEvent("sps:page-rendered", {detail: {page: state.page,role: state.role}}));
  }

function enter(role) {
  state.role = role;

  let savedPage = null;

  try {
    savedPage = sessionStorage.getItem("sps_last_page");
  } catch (error) {
    console.warn("Tidak dapat membaca halaman terakhir:", error);
  }

  const allowedRestorePages = {
    admin: [
      "dashboard", "students", "staff", "paymentTypes",
      "bills", "transactions", "paymentHistory",
      "finance", "reports", "settings", "audit"
    ],
    pimpinan: [
      "dashboard", "students", "staff", "bills",
      "transactions", "paymentHistory", "finance", "reports", "audit"
    ],
    petugas: [
      "dashboard", "students", "transactions",
      "paymentEntry", "paymentHistory"
    ]
  };

  const validPages = allowedRestorePages[role] || [];

  state.page = validPages.includes(savedPage)
    ? savedPage
    : "dashboard";

  state.search = "";
  state.filter = "Semua";

  $("#toastRegion")?.replaceChildren();

  $("#loginScreen").classList.add("hidden");
  $("#appShell").classList.remove("hidden");

  render();

  // Beri tahu modul integrasi halaman mana yang harus dipulihkan.
  document.dispatchEvent(
    new CustomEvent("sps:restore-page", {
      detail: {
        page: state.page,
        role: role
      }
    })
  );
}

  function showModal(title,body,eyebrow="FORMULIR"){ $("#modalTitle").textContent=title;$("#modalEyebrow").textContent=eyebrow;$("#modalBody").innerHTML=body;$("#modalBackdrop").classList.remove("hidden"); }
  function closeModal(){$("#modalBackdrop").classList.add("hidden")}
  function studentDetail(id){const s=state.students.find(x=>x.id===id);if(!s)return;const history=state.transactions.filter(t=>t.nis===s.nis);const wrap=document.createElement("div");wrap.className="detail-sheet";wrap.innerHTML=`<div class="sheet-card"><div class="sheet-handle"></div><div class="sheet-head"><b>Detail santri</b><button class="icon-btn" data-close-sheet>×</button></div><div class="sheet-profile"><div class="sheet-avatar">${initials(s.name)}</div><div><h3>${s.name}</h3><p>${s.id} · ${s.status}</p></div></div><div class="detail-grid">${[["NIS",s.nis],["Kelas",s.className],["Kamar",s.room],["Orang tua/wali",s.parent],["Nomor kontak",s.phone],["Status SPP",s.paid]].map(x=>`<div class="detail-item"><small>${x[0]}</small><b>${x[1]}</b></div>`).join("")}</div><div class="section-title">Barcode santri</div><div class="notice">Kode identitas: <b>${s.id}</b><br>Visual QR dan pemindaian kamera akan diaktifkan pada tahap integrasi.</div><div class="section-title">Riwayat pembayaran</div><div class="table-scroll"><table><thead><tr><th>TRANSAKSI</th><th>JENIS</th><th>TANGGAL</th><th>NOMINAL</th><th>STATUS</th></tr></thead><tbody>${history.length?history.map(t=>`<tr><td>${t.id}</td><td>${t.type}</td><td>${t.date}</td><td>${money(t.amount)}</td><td><span class="status ${statusClass(t.status)}">${t.status}</span></td></tr>`).join(""):`<tr><td colspan="5">Belum ada riwayat transaksi demonstrasi.</td></tr>`}</tbody></table></div></div>`;document.body.append(wrap);wrap.addEventListener("click",e=>{if(e.target===wrap||e.target.closest("[data-close-sheet]"))wrap.remove()})}
  function staffDetail(id){const u=state.staff.find(x=>x.id===id);if(!u)return;showModal("Detail anggota",`<div class="sheet-profile"><div class="sheet-avatar">${initials(u.name)}</div><div><h3>${u.name}</h3><p>${u.username} · ${u.role}</p></div></div><div class="detail-grid">${[["ID pengguna",u.id],["Status akun",u.status],["Jumlah transaksi",u.count],["Nominal tercatat",money(u.amount)]].map(x=>`<div class="detail-item"><small>${x[0]}</small><b>${x[1]}</b></div>`).join("")}</div><div class="notice" style="margin-top:14px">Detail ini menggunakan data demonstrasi. Riwayat aktivitas lengkap akan terhubung ke audit log setelah backend tersedia.</div>`,`PROFIL PENGGUNA`)}
  function transactionDetail(id){const t=state.transactions.find(x=>x.id===id);if(!t)return;showModal("Detail transaksi",`<div class="detail-grid">${[["Nomor transaksi",t.id],["Nama santri",t.student],["NIS",t.nis],["Jenis pembayaran",t.type],["Tanggal",t.date],["Nominal",money(t.amount)],["Metode",t.method],["Petugas",t.operator],["Status",t.status]].map(x=>`<div class="detail-item"><small>${x[0]}</small><b>${x[1]}</b></div>`).join("")}</div>${t.status==="Menunggu verifikasi"&&state.role==="admin"?'<div class="notice warn" style="margin-top:14px">Bukti transfer perlu diperiksa sebelum pembayaran disahkan.</div><div class="modal-actions"><button class="btn btn-outline" data-action="rejectTransfer" data-id="'+t.id+'">Tolak</button><button class="btn btn-primary" data-action="approveTransfer" data-id="'+t.id+'">Setujui transfer</button></div>':""}`, "INFORMASI PEMBAYARAN")}
  function addStudentModal(){showModal("Tambah data santri",`<form id="studentForm"><div class="field-grid"><div class="field full"><label>Nama lengkap</label><input name="name" required placeholder="Nama santri"></div><div class="field"><label>NIS</label><input name="nis" required placeholder="Nomor induk"></div><div class="field"><label>Kelas</label><input name="className" required placeholder="Contoh: 6A"></div><div class="field"><label>Kamar</label><input name="room" required placeholder="Nama kamar"></div><div class="field"><label>Orang tua/wali</label><input name="parent" placeholder="Nama wali"></div></div><div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>Batal</button><button class="btn btn-primary">Simpan data</button></div></form>`)}
  function addTransactionModal(){showModal("Catat pembayaran",`<form id="transactionForm"><div class="field"><label>Santri</label><select name="student" required>${state.students.map(s=>`<option value="${s.id}">${s.name} — ${s.nis}</option>`).join("")}</select></div><div class="field-grid"><div class="field"><label>Jenis pembayaran</label><select name="type">${state.paymentTypes.map(p=>`<option>${p}</option>`).join("")}</select></div><div class="field"><label>Nominal (Rp)</label><input name="amount" type="number" min="1" required placeholder="300000"></div><div class="field"><label>Metode</label><select name="method"><option>Tunai</option><option>Transfer</option></select></div><div class="field"><label>Periode</label><input name="period" placeholder="Desember 2026"></div><div class="field full"><label>Catatan</label><textarea name="note" placeholder="Catatan tambahan (opsional)"></textarea></div></div><div class="notice warn" style="margin-top:12px">Mode demonstrasi: transaksi yang dibuat hanya tersimpan sementara di browser. Verifikasi dan penyimpanan permanen belum aktif.</div><div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>Batal</button><button class="btn btn-primary">Simpan demonstrasi</button></div></form>`)}
  function actionModal(action){const forms={
    addStaff:["Tambah anggota",`<form id="staffForm"><div class="field"><label>Nama lengkap</label><input name="name" required></div><div class="field"><label>Username</label><input name="username" required></div><div class="field"><label>Role</label><select name="role"><option>Petugas</option><option>Pimpinan</option></select></div><div class="notice warn">Pembuatan akun autentikasi belum aktif pada frontend demonstrasi.</div><div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>Batal</button><button class="btn btn-primary">Tambah demonstrasi</button></div></form>`],
    addPaymentType:["Tambah jenis pembayaran",`<form id="paymentTypeForm"><div class="field"><label>Nama jenis pembayaran</label><input name="name" required placeholder="Contoh: Kegiatan Pondok"></div><div class="field"><label>Karakter</label><select name="kind"><option>Sekali bayar</option><option>Bulanan</option><option>Tahunan</option></select></div><div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>Batal</button><button class="btn btn-primary">Simpan</button></div></form>`],
    addExpense:["Catat pengeluaran",`<form id="expenseForm"><div class="field"><label>Keterangan</label><input name="title" required></div><div class="field-grid"><div class="field"><label>Kategori</label><select name="category"><option>Operasional</option><option>Pemeliharaan</option><option>Konsumsi</option><option>Lainnya</option></select></div><div class="field"><label>Nominal (Rp)</label><input name="amount" type="number" min="1" required></div></div><div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>Batal</button><button class="btn btn-primary">Simpan</button></div></form>`]
  };if(forms[action])showModal(forms[action][0],forms[action][1]);}
  function exportCSV(){const rows=[["Nomor transaksi","Santri","NIS","Jenis","Tanggal","Nominal","Metode","Status","Petugas"],...state.transactions.map(t=>[t.id,t.student,t.nis,t.type,t.date,t.amount,t.method,t.status,t.operator])];const csv=rows.map(r=>r.map(v=>`"${String(v).replaceAll('"','""')}"`).join(",")).join("\n");const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="transaksi-demonstrasi.csv";a.click();URL.revokeObjectURL(a.href);toast("File CSV demonstrasi berhasil dibuat.");}
  function handleAction(action,id){
    if(action==="addStudent")addStudentModal();
    else if(action==="newTransaction")addTransactionModal();
    else if(["addStaff","addPaymentType","addExpense"].includes(action))actionModal(action);
    else if(action==="exportTransactions")exportCSV();
    else if(action==="scan")showModal("Pemindaian QR santri",'<div class="notice">Pemindaian kamera belum diaktifkan. Pada tahap integrasi, kamera HP dan scanner USB/Bluetooth akan didukung.</div><div class="field"><label>Masukkan kode santri untuk simulasi</label><input id="scanCode" placeholder="Contoh: SAN-0001"></div><div class="modal-actions"><button class="btn btn-primary" data-action="simulateScan">Cari santri</button></div>');
    else if(action==="simulateScan"){const code=$("#scanCode")?.value.trim();const s=state.students.find(x=>x.id===code||x.nis===code);closeModal();if(s)studentDetail(s.id);else toast("Kode santri tidak ditemukan.","error");}
    else if(action==="approveTransfer"||action==="rejectTransfer"){const t=state.transactions.find(x=>x.id===id);if(t){t.status=action==="approveTransfer"?"Terkonfirmasi":"Ditolak";closeModal();render();toast(action==="approveTransfer"?"Transfer disetujui (simulasi).":"Transfer ditolak (simulasi).");}}
    else if(action==="capacity")showModal("Kapasitas & arsip",'<div class="notice warn">Angka penggunaan kapasitas aktual belum tersedia karena Supabase belum dihubungkan.</div><div class="detail-grid" style="margin-top:12px"><div class="detail-item"><small>Database</small><b>Belum terhubung</b></div><div class="detail-item"><small>File storage</small><b>Belum terhubung</b></div></div>');
    else if(action==="institutionSettings"||action==="appearanceSettings"||action==="masterSettings"||action==="saveSettings")showModal("Pengaturan",'<div class="notice">Form pengaturan lengkap akan disambungkan ke database pada tahap integrasi. Saat ini halaman ini merupakan rancangan frontend.</div>');
    else if(action==="simulateCorrection")toast("Pengajuan koreksi akan tersedia setelah alur persetujuan backend dibuat.");
  }

  document.addEventListener("click",e=>{
    const demo=e.target.closest("[data-demo-role]");if(demo){enter(demo.dataset.demoRole);return}
    const nav=e.target.closest("[data-page]");if(nav){state.page=nav.dataset.page;state.search="";state.filter="Semua";render();$("#sidebar").classList.remove("open");$(".mobile-overlay")?.classList.remove("active");return}
    const student=e.target.closest("[data-student]");if(student){studentDetail(student.dataset.student);return}
    const staff=e.target.closest("[data-staff]");if(staff){staffDetail(staff.dataset.staff);return}
    const trx=e.target.closest("[data-transaction]");if(trx){transactionDetail(trx.dataset.transaction);return}
    const act=e.target.closest("[data-action]");if(act){handleAction(act.dataset.action,act.dataset.id);return}
    const pt=e.target.closest("[data-payment-type]");if(pt){showModal("Kelola jenis pembayaran",`<div class="detail-item"><small>Nama jenis</small><b>${pt.dataset.paymentType}</b></div><div class="notice" style="margin-top:12px">Pengaturan nominal, periode, dan kelompok tagihan akan diaktifkan setelah database terhubung.</div>`);return}
    const report=e.target.closest("[data-report]");if(report){showModal(report.dataset.report,`<div class="field-grid"><div class="field"><label>Dari tanggal</label><input type="date"></div><div class="field"><label>Sampai tanggal</label><input type="date"></div></div><div class="notice" style="margin-top:12px">Laporan ${report.dataset.report.toLowerCase()} akan menggunakan data database setelah integrasi. Ekspor final belum aktif.</div>`);return}
    if(e.target.closest("[data-close-modal]"))closeModal();
    if(e.target.closest("#closeModal"))closeModal();
    if(e.target=== $("#modalBackdrop"))closeModal();
    if(e.target.closest("#openSidebar")){$("#sidebar").classList.add("open");$(".mobile-overlay").classList.add("active")}
    if(e.target.closest("#closeSidebar")){$("#sidebar").classList.remove("open");$(".mobile-overlay").classList.remove("active")}
    if(e.target.classList.contains("mobile-overlay")){$("#sidebar")?.classList.remove("open");$(".mobile-overlay")?.classList.remove("active");}
    if(e.target.closest("#notificationBtn"))toast("Belum ada notifikasi baru.");
    if(e.target.closest("#profileMenu"))showModal("Akun pengguna",`<div class="detail-item"><small>Nama</small><b>${$("#userName").textContent}</b></div><div class="detail-item" style="margin-top:8px"><small>Hak akses</small><b>${roleNames[state.role]}</b></div><div class="modal-actions"><button class="btn btn-danger" data-action="logout">Logout</button></div>`);
    if(act?.dataset.action==="logout"){closeModal();$("#appShell").classList.add("hidden");$("#loginScreen").classList.remove("hidden")}
  });
  document.addEventListener("input",e=>{
    if(e.target.id==="tableSearch"){state.search=e.target.value;const rows=state.transactions.filter(t=>(t.id+" "+t.student+" "+t.nis+" "+t.type+" "+t.operator).toLowerCase().includes(state.search.toLowerCase())).filter(t=>state.role!=="petugas"||t.operator==="Ahmad Syukri");const body=$("#transactionRows");if(body)body.innerHTML=transactionRows(rows);if(state.page==="students"){const filtered=state.students.filter(s=>(s.name+" "+s.nis+" "+s.id+" "+s.room+" "+s.className).toLowerCase().includes(state.search.toLowerCase()));const tb=$("tbody");if(tb)tb.innerHTML=studentRows(filtered.filter(s=>state.filter==="Semua"||s.paid===state.filter));}}
    if(e.target.id==="staffSearch"){const q=e.target.value.toLowerCase();$("#staffRows").innerHTML=state.staff.filter(u=>(u.name+" "+u.username).toLowerCase().includes(q)).map(u=>`<tr><td>${u.name}</td><td>${u.username}</td><td>${u.role}</td><td>${u.count}</td><td>${money(u.amount)}</td><td>${u.status}</td><td><button class="table-action" data-staff="${u.id}">Detail</button></td></tr>`).join("")}
  });
  document.addEventListener("change",e=>{if(e.target.id==="statusFilter"){const rows=state.transactions.filter(t=>(state.role!=="petugas"||t.operator==="Ahmad Syukri")&&(e.target.value==="Semua status"||t.status===e.target.value));$("#transactionRows").innerHTML=transactionRows(rows)}});
  document.addEventListener("click",e=>{const f=e.target.closest("[data-student-filter]");if(f){state.filter=f.dataset.studentFilter;$$("[data-student-filter]").forEach(x=>x.classList.toggle("active",x===f));const rows=state.students.filter(s=>(s.name+" "+s.nis+" "+s.id+" "+s.room+" "+s.className).toLowerCase().includes(state.search.toLowerCase()));$("tbody").innerHTML=studentRows(rows.filter(s=>state.filter==="Semua"||s.paid===state.filter))}});
  document.addEventListener("submit",e=>{
    if(e.target.id==="loginForm"){e.preventDefault();toast("Login backend belum tersedia. Gunakan mode pratinjau di bawah.","error")}
    if(e.target.id==="studentForm"){e.preventDefault();const d=new FormData(e.target);const s={id:"SAN-"+String(state.students.length+1).padStart(4,"0"),name:d.get("name"),nis:d.get("nis"),className:d.get("className"),room:d.get("room"),parent:d.get("parent")||"-",phone:"-",status:"Aktif",paid:"Belum bayar"};state.students.push(s);closeModal();render();toast("Data santri ditambahkan ke demonstrasi.")}
    if(e.target.id==="transactionForm"){e.preventDefault();const d=new FormData(e.target);const s=state.students.find(x=>x.id===d.get("student"));const t={id:"TRX-DEMO-"+String(state.transactions.length+1).padStart(3,"0"),student:s.name,nis:s.nis,type:d.get("type")+" "+(d.get("period")||""),date:new Intl.DateTimeFormat("id-ID",{day:"2-digit",month:"short",year:"numeric"}).format(new Date()),amount:Number(d.get("amount")),method:d.get("method"),status:d.get("method")==="Transfer"?"Menunggu verifikasi":"Terkonfirmasi",operator:"Ahmad Syukri"};state.transactions.unshift(t);closeModal();render();toast("Transaksi demonstrasi berhasil ditambahkan.")}
    if(e.target.id==="staffForm"){e.preventDefault();const d=new FormData(e.target);state.staff.push({id:"USR-"+String(state.staff.length+1).padStart(3,"0"),name:d.get("name"),username:d.get("username"),role:d.get("role"),status:"Aktif",count:0,amount:0});closeModal();render();toast("Anggota demonstrasi berhasil ditambahkan.")}
    if(e.target.id==="paymentTypeForm"){e.preventDefault();const name=new FormData(e.target).get("name");if(!state.paymentTypes.includes(name))state.paymentTypes.push(name);closeModal();render();toast("Jenis pembayaran demonstrasi ditambahkan.")}
    if(e.target.id==="expenseForm"){e.preventDefault();const d=new FormData(e.target);state.expenses.unshift({title:d.get("title"),category:d.get("category"),amount:Number(d.get("amount")),date:new Intl.DateTimeFormat("id-ID",{day:"2-digit",month:"short",year:"numeric"}).format(new Date())});closeModal();render();toast("Pengeluaran demonstrasi berhasil dicatat.")}
  });
    $("#togglePassword").addEventListener("click",()=>{const p=$("#password");p.type=p.type==="password"?"text":"password"});
  $("#todayLabel").textContent=today;

  // Jembatan resmi untuk membuka aplikasi setelah autentikasi.
  window.SPS_APP = Object.freeze({
    enter
  });
})();
