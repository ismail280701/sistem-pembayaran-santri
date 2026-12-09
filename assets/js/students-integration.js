(() => {
"use strict";
const cfg=window.SUPABASE_CONFIG;
if(!window.supabase||!cfg){console.error("Supabase SDK/config tidak ditemukan.");return;}
const db = window.SPS_CORE.db;
const $=(s,r=document)=>r.querySelector(s);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clean=v=>String(v??"").trim()||null;
let ctx=null,rows=[],term="",filter="semua",editId=null,busy=false,timer=null;

function toast(msg,type="success"){const r=$("#toastRegion");if(!r){alert(msg);return;}const e=document.createElement("div");e.className="toast "+type;e.textContent=msg;r.append(e);setTimeout(()=>e.remove(),3500);}
function admin(){return ctx?.role==="admin";}
function initials(n){return String(n||"?").split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();}
function shell(body){return `<div class="page-heading"><div><span class="eyebrow muted">DATA MASTER</span><h1>Data Santri</h1><p>Data identitas santri yang tersimpan di database lembaga.</p></div><div class="heading-actions">${admin()?'<button class="btn btn-primary" data-db-add>＋ Tambah santri</button>':""}</div></div>${body}`;}
function navActive(){const c=$("#breadcrumbPage");if(c)c.textContent="Data Santri";document.querySelectorAll("#mainNav [data-page]").forEach(x=>x.classList.toggle("active",x.dataset.page==="students"));$("#sidebar")?.classList.remove("open");$(".mobile-overlay")?.classList.remove("active");}
function loading(){const p=$("#pageContent");if(p)p.innerHTML=shell('<section class="panel dbs-loading"><i></i><b>Memuat data santri...</b><small>Mengambil data dari Supabase.</small></section>');}
function errorPage(msg){const p=$("#pageContent");if(p)p.innerHTML=shell(`<section class="panel dbs-error"><b>Data santri belum dapat dimuat</b><p>${esc(msg)}</p><button class="btn btn-primary" data-db-retry>Coba lagi</button></section>`);}
function badge(s){const label={aktif:"Aktif",nonaktif:"Nonaktif",lulus:"Lulus",keluar:"Keluar"};return `<span class="status ${s==="aktif"?"success":s==="nonaktif"?"warning":"info"}">${esc(label[s]||s||"—")}</span>`;}
function render(){
 const p=$("#pageContent");if(!p)return;
 const list=rows.filter(x=>filter==="semua"||x.status===filter);
 const tr=list.length?list.map(s=>`<tr><td><div class="person-cell"><span class="mini-avatar">${esc(initials(s.full_name))}</span><div><b>${esc(s.full_name)}</b><small>${esc(s.student_code)}</small></div></div></td><td>${esc(s.nis||"—")}</td><td>${esc(s.class_name||"—")}</td><td>${esc(s.room_name||"—")}</td><td>${badge(s.status)}</td><td><button class="table-action" data-db-detail="${esc(s.id)}">Lihat detail</button></td></tr>`).join(""):`<tr><td colspan="6"><div class="dbs-empty"><b>${term?"Santri tidak ditemukan":"Belum ada data santri"}</b><small>${term?"Coba kata kunci lain.":"Tambahkan data santri pertama untuk mulai menggunakan modul ini."}</small></div></td></tr>`;
 p.innerHTML=shell(`<div class="stats-grid dbs-stats"><article class="stat-card"><div class="stat-label">Data sesuai filter</div><div class="stat-value">${list.length}</div><div class="stat-foot">Maksimal 200 data ditampilkan</div></article><article class="stat-card"><div class="stat-label">Santri aktif</div><div class="stat-value">${list.filter(x=>x.status==="aktif").length}</div><div class="stat-foot">Dari hasil yang ditampilkan</div></article></div><div class="panel table-panel"><div class="table-toolbar dbs-toolbar"><div><h3>Daftar santri</h3><p class="muted tiny">${list.length} data · ${esc(ctx?.institutionName||"Lembaga")}</p></div><div class="toolbar-controls"><input class="search-input" id="dbsSearch" type="search" placeholder="Cari nama, kode, NIS, NIK, kamar..." value="${esc(term)}"><select class="select-small" id="dbsFilter"><option value="semua" ${filter==="semua"?"selected":""}>Semua status</option><option value="aktif" ${filter==="aktif"?"selected":""}>Aktif</option><option value="nonaktif" ${filter==="nonaktif"?"selected":""}>Nonaktif</option><option value="lulus" ${filter==="lulus"?"selected":""}>Lulus</option><option value="keluar" ${filter==="keluar"?"selected":""}>Keluar</option></select></div></div><div class="table-scroll"><table><thead><tr><th>NAMA SANTRI</th><th>NIS</th><th>KELAS</th><th>KAMAR</th><th>STATUS</th><th>DETAIL</th></tr></thead><tbody>${tr}</tbody></table></div><div class="dbs-foot">Data berasal dari Supabase. Data santri tidak dihapus permanen melalui modul ini agar riwayat tetap aman.</div></div>`);
}
async function load(){
 if(!ctx?.institutionId){errorPage("Konteks lembaga tidak tersedia. Silakan keluar lalu masuk kembali.");return;}
 loading();
 let q=db.from("students").select("id,institution_id,student_code,nis,nik,full_name,gender,birth_date,class_name,room_name,parent_name,parent_phone,address,photo_path,barcode_value,status,notes,created_at,updated_at",{count:"exact"}).eq("institution_id",ctx.institutionId).order("full_name").limit(200);
 const t=term.replace(/[,.()%_*]/g," ").replace(/\s+/g," ").trim();
 if(t){const v=`%${t}%`;q=q.or([`full_name.ilike.${v}`,`student_code.ilike.${v}`,`nis.ilike.${v}`,`nik.ilike.${v}`,`class_name.ilike.${v}`,`room_name.ilike.${v}`,`parent_name.ilike.${v}`].join(","));}
 const {data,error,count}=await q;if(error){console.error(error);errorPage(error.message);return;}
 rows=data||[];render();if(count>200){const f=$(".dbs-foot");if(f)f.textContent=`Menampilkan 200 dari ${count} data. Gunakan pencarian untuk mempersempit hasil.`;}
}
function closeForm(){$("#dbsModal")?.remove();editId=null;}
function openForm(s=null){
 if(!admin()){toast("Akun ini hanya memiliki izin melihat data santri.","error");return;}
 editId=s?.id||null;const v=k=>s?.[k]??"";
 const m=document.createElement("div");m.id="dbsModal";m.className="dbs-modal";
 m.innerHTML=`<section class="dbs-dialog" role="dialog" aria-modal="true"><div class="dbs-head"><div><span class="eyebrow muted">FORMULIR DATA MASTER</span><h2>${s?"Ubah data santri":"Tambah santri baru"}</h2><p>Kode santri dan nama lengkap wajib diisi.</p></div><button class="icon-btn" data-db-close>×</button></div><form id="dbsForm"><div class="dbs-grid">
 <label class="dbs-field"><span>Kode santri *</span><input name="student_code" required maxlength="40" value="${esc(v("student_code"))}" placeholder="ALH-0001"></label>
 <label class="dbs-field"><span>NIS</span><input name="nis" maxlength="40" value="${esc(v("nis"))}"></label>
 <label class="dbs-field"><span>NIK</span><input name="nik" maxlength="30" value="${esc(v("nik"))}"></label>
 <label class="dbs-field"><span>Nama lengkap *</span><input name="full_name" required maxlength="160" value="${esc(v("full_name"))}"></label>
 <label class="dbs-field"><span>Jenis kelamin</span><select name="gender"><option value="">Belum diisi</option><option value="L" ${v("gender")==="L"?"selected":""}>Laki-laki</option><option value="P" ${v("gender")==="P"?"selected":""}>Perempuan</option></select></label>
 <label class="dbs-field"><span>Tanggal lahir</span><input name="birth_date" type="date" value="${esc(v("birth_date"))}"></label>
 <label class="dbs-field"><span>Kelas</span><input name="class_name" maxlength="80" value="${esc(v("class_name"))}"></label>
 <label class="dbs-field"><span>Kamar</span><input name="room_name" maxlength="100" value="${esc(v("room_name"))}"></label>
 <label class="dbs-field"><span>Nama orang tua/wali</span><input name="parent_name" maxlength="160" value="${esc(v("parent_name"))}"></label>
 <label class="dbs-field"><span>Nomor HP orang tua</span><input name="parent_phone" maxlength="30" inputmode="tel" value="${esc(v("parent_phone"))}"></label>
 <label class="dbs-field dbs-full"><span>Alamat</span><textarea name="address" rows="2" maxlength="1000">${esc(v("address"))}</textarea></label>
 <label class="dbs-field"><span>Status</span><select name="status"><option value="aktif" ${v("status")==="aktif"||!s?"selected":""}>Aktif</option><option value="nonaktif" ${v("status")==="nonaktif"?"selected":""}>Nonaktif</option><option value="lulus" ${v("status")==="lulus"?"selected":""}>Lulus</option><option value="keluar" ${v("status")==="keluar"?"selected":""}>Keluar</option></select></label>
 <label class="dbs-field"><span>Foto santri (opsional)</span><input name="photo" type="file" accept="image/jpeg,image/png,image/webp"><small>JPG/PNG/WebP, maksimal 5 MB${s?.photo_path?" · Foto sudah tersimpan":""}</small></label>
 <label class="dbs-field dbs-full"><span>Catatan</span><textarea name="notes" rows="2" maxlength="1500">${esc(v("notes"))}</textarea></label>
 </div><div class="dbs-actions"><button class="btn btn-outline" type="button" data-db-close>Batal</button><button class="btn btn-primary" id="dbsSave" type="submit">${s?"Simpan perubahan":"Simpan santri"}</button></div></form></section>`;
 $("#dbsModal")?.remove();document.body.append(m);
}
function payload(form){const f=new FormData(form);return {student_code:String(f.get("student_code")||"").trim(),nis:clean(f.get("nis")),nik:clean(f.get("nik")),full_name:String(f.get("full_name")||"").trim(),gender:clean(f.get("gender")),birth_date:clean(f.get("birth_date")),class_name:clean(f.get("class_name")),room_name:clean(f.get("room_name")),parent_name:clean(f.get("parent_name")),parent_phone:clean(f.get("parent_phone")),address:clean(f.get("address")),status:String(f.get("status")||"aktif"),notes:clean(f.get("notes"))};}
async function upload(file,code){
 if(!file||!file.size)return null;
 if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Foto harus JPG, PNG, atau WebP.");
 if(file.size>5*1024*1024)throw Error("Ukuran foto maksimal 5 MB.");
 const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[file.type],safe=code.replace(/[^a-zA-Z0-9_-]/g,"-").slice(0,40),path=`${ctx.institutionId}/${safe}-${Date.now()}.${ext}`;
 const {error}=await db.storage.from("foto-santri").upload(path,file,{cacheControl:"3600",contentType:file.type,upsert:false});if(error)throw error;return path;
}
async function save(form){
 if(busy)return;if(!admin())throw Error("Hanya Admin yang dapat mengelola data santri.");
 busy=true;const wasEdit=Boolean(editId),id=editId,b=$("#dbsSave");if(b){b.disabled=true;b.textContent="Menyimpan...";}
 try{
  const d=payload(form);if(!d.student_code||!d.full_name)throw Error("Kode santri dan nama lengkap wajib diisi.");
  const file=form.elements.photo.files?.[0]||null;let sid=id;
  if(wasEdit){const {data,error}=await db.from("students").update(d).eq("id",sid).eq("institution_id",ctx.institutionId).select("id").single();if(error)throw error;sid=data.id;}
  else{const {data,error}=await db.from("students").insert({...d,institution_id:ctx.institutionId,barcode_value:d.student_code}).select("id").single();if(error)throw error;sid=data.id;}
  if(file){const path=await upload(file,d.student_code);const {error}=await db.from("students").update({photo_path:path}).eq("id",sid).eq("institution_id",ctx.institutionId);if(error)throw error;}
  closeForm();toast(wasEdit?"Perubahan data santri berhasil disimpan.":"Data santri berhasil ditambahkan.");await load();
 }catch(e){console.error(e);toast(e.code==="23505"?"Kode santri atau barcode sudah digunakan di lembaga ini.":(e.message||"Data gagal disimpan."),"error");if(b){b.disabled=false;b.textContent=wasEdit?"Simpan perubahan":"Simpan santri";}}
 finally{busy=false;}
}

async function detail(id) {
  const s = rows.find(x => x.id === id);
  if (!s) return;

  let photo = null;
  if (s.photo_path) {
    const { data, error } = await db.storage
      .from("foto-santri")
      .createSignedUrl(s.photo_path, 3600);
    if (error) console.warn(error);
    photo = data?.signedUrl || null;
  }

  const { data: billRows, error: billError } = await db
    .from("bills")
    .select("id,bill_number,description,amount,due_date,period_month,status,payment_types(name)")
    .eq("institution_id", ctx.institutionId)
    .eq("student_id", s.id)
    .in("status", ["unpaid", "partial"])
    .order("period_month", { ascending: true, nullsFirst: true })
    .limit(100);

  if (billError) {
    toast("Tagihan santri gagal dimuat: " + billError.message, "error");
    return;
  }

  const outstanding = billRows || [];
  const paidMap = {};

  if (outstanding.length) {
    const { data, error } = await db.rpc("get_bill_paid_totals", {
      p_institution_id: ctx.institutionId,
      p_bill_ids: outstanding.map(x => x.id)
    });

    if (error) {
      toast("Total pembayaran gagal dimuat: " + error.message, "error");
      return;
    }

    (data || []).forEach(x => {
      paidMap[x.bill_id] = Number(x.paid_amount || 0);
    });
  }

  const rupiah = v => new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(Number(v || 0));

  const dateText = v => v
    ? new Intl.DateTimeFormat("id-ID", {
        month: "long",
        year: "numeric"
      }).format(new Date(v))
    : "Tanpa periode";

  const bills = outstanding.map(b => {
    const paid = paidMap[b.id] || 0;
    const remaining = Math.max(0, Number(b.amount) - paid);
    return { ...b, paid, remaining };
  }).filter(b => b.remaining > 0);

  const totalRemaining = bills.reduce(
    (sum, b) => sum + b.remaining, 0
  );

  const billHtml = bills.length
    ? bills.map(b => `
      <article class="dbs-bill-card">
        <div class="dbs-bill-head">
          <div>
            <b>${esc(b.description || b.payment_types?.name || "Tagihan")}</b>
            <small>${esc(b.bill_number || "—")} · ${esc(dateText(b.period_month))}</small>
          </div>
          <span class="dbs-bill-status ${b.status}">
            ${b.status === "partial" ? "Sebagian" : "Belum dibayar"}
          </span>
        </div>

        <div class="dbs-bill-values">
          <div><small>Total tagihan</small><b>${rupiah(b.amount)}</b></div>
          <div><small>Sudah dibayar</small><b>${rupiah(b.paid)}</b></div>
          <div class="dbs-bill-remaining">
            <small>Sisa pembayaran</small>
            <b>${rupiah(b.remaining)}</b>
          </div>
        </div>

${ctx?.role === "petugas"
  ? `<button class="btn btn-primary dbs-pay-button"
               data-dbs-pay-bill="${esc(b.id)}"
               data-dbs-pay-student="${esc(s.id)}">
               Catat Pembayaran
             </button>`
          : ""}
      </article>
    `).join("")
    : `<div class="dbs-bills-empty">
         <span>✓</span>
         <b>Tidak ada tagihan tertunggak</b>
         <small>Semua tagihan santri sudah lunas atau belum memiliki tagihan.</small>
       </div>`;

  const m = document.createElement("div");
  m.id = "dbsSheet";
  m.className = "dbs-sheet";

  m.innerHTML = `
    <section class="dbs-sheet-card">
      <div class="dbs-handle"></div>

      <div class="dbs-sheet-head">
        <div>
          <span class="eyebrow muted">PROFIL SANTRI</span>
          <h2>Detail santri</h2>
        </div>
        <button class="icon-btn" data-db-sheet-close>×</button>
      </div>

      <div class="dbs-profile">
        ${photo
          ? `<img src="${esc(photo)}" alt="Foto santri">`
          : `<div class="dbs-photo">${esc(initials(s.full_name))}</div>`}
        <div>
          <h3>${esc(s.full_name)}</h3>
          <p>${esc(s.student_code)} · ${esc(s.status)}</p>
        </div>
      </div>

      <div class="dbs-detail-grid">
        ${[
          ["Kode santri", s.student_code],
          ["NIS", s.nis],
          ["NIK", s.nik],
          ["Jenis kelamin", s.gender === "L" ? "Laki-laki" : s.gender === "P" ? "Perempuan" : null],
          ["Tanggal lahir", s.birth_date],
          ["Kelas", s.class_name],
          ["Kamar", s.room_name],
          ["Orang tua/wali", s.parent_name],
          ["Nomor HP wali", s.parent_phone],
          ["Alamat", s.address],
          ["Status", s.status],
          ["Barcode", s.barcode_value]
        ].map(([a, b]) => `
          <div class="dbs-detail">
            <small>${esc(a)}</small>
            <b>${esc(b || "—")}</b>
          </div>
        `).join("")}
      </div>

      ${s.notes ? `
        <div class="dbs-notes">
          <b>Catatan</b>
          <p>${esc(s.notes)}</p>
        </div>
      ` : ""}

      <div class="dbs-code">
        <small>KODE IDENTITAS / BARCODE</small>
        <b>${esc(s.barcode_value || s.student_code)}</b>
        <span>Pemindaian kamera/QR disiapkan pada tahap berikutnya.</span>
      </div>

      <section class="dbs-bills-section">
        <div class="dbs-bills-heading">
          <div>
            <span class="eyebrow muted">PEMANTAUAN KEUANGAN</span>
            <h3>Tagihan belum lunas</h3>
          </div>
          <span class="dbs-bills-count">${bills.length} tagihan</span>
        </div>

        ${bills.length ? `
          <div class="dbs-bills-total">
            <small>Total seluruh tunggakan</small>
            <b>${rupiah(totalRemaining)}</b>
          </div>
        ` : ""}

        <div class="dbs-bills-list">${billHtml}</div>
      </section>

      ${admin() ? `
        <div class="dbs-sheet-actions">
          <button class="btn btn-primary" data-db-edit="${esc(s.id)}">
            Ubah data santri
          </button>
        </div>
      ` : ""}
    </section>
  `;

  $("#dbsSheet")?.remove();
  document.body.append(m);
}
async function context(user) {
  if (!user) {
    ctx = null;
    rows = [];
    return;
  }

  const shared = await window.SPS_CORE.getContext();

  ctx = {
    userId: shared.userId,
    institutionId: shared.institutionId,
    role: shared.role,
    institutionName: shared.institutionName
  };
}
document.addEventListener("click",e=>{
 const nav=e.target.closest('#mainNav [data-page="students"]');if(nav){e.preventDefault();e.stopImmediatePropagation();navActive();term="";filter="semua";load();return;}
 if(e.target.closest("[data-db-add]")){e.preventDefault();e.stopImmediatePropagation();openForm();return;}
 

const pay = e.target.closest("[data-dbs-pay-bill]");
if (pay) {
  e.preventDefault();
  e.stopImmediatePropagation();

  const studentId = pay.dataset.dbsPayStudent;
  const billId = pay.dataset.dbsPayBill;

  if (typeof window.SPS_OPEN_PAYMENT_FOR_STUDENT !== "function") {
    toast("Modul pembayaran belum siap. Muat ulang halaman.", "error");
    return;
  }

  $("#dbsSheet")?.remove();

  window.SPS_OPEN_PAYMENT_FOR_STUDENT(studentId, billId)
    .catch(err => {
      console.error(err);
      toast(err.message || "Halaman pembayaran gagal dibuka.", "error");
    });

  return;
}

 const d=e.target.closest("[data-db-detail]");if(d){e.preventDefault();e.stopImmediatePropagation();detail(d.dataset.dbDetail);return;}
 const ed=e.target.closest("[data-db-edit]");if(ed){e.preventDefault();e.stopImmediatePropagation();const s=rows.find(x=>x.id===ed.dataset.dbEdit);$("#dbsSheet")?.remove();openForm(s);return;}
 if(e.target.closest("[data-db-close]")){e.preventDefault();e.stopImmediatePropagation();closeForm();return;}
 if(e.target.closest("[data-db-sheet-close]")||e.target.id==="dbsSheet"){$("#dbsSheet")?.remove();return;}
 if(e.target.closest("[data-db-retry]")){e.preventDefault();e.stopImmediatePropagation();load();}
},true);
document.addEventListener("input",e=>{if(e.target.id==="dbsSearch"){term=e.target.value;clearTimeout(timer);timer=setTimeout(load,350);}});
document.addEventListener("change",e=>{if(e.target.id==="dbsFilter"){filter=e.target.value;render();}});
document.addEventListener("submit",e=>{if(e.target.id==="dbsForm"){e.preventDefault();e.stopImmediatePropagation();save(e.target);}},true);
db.auth.onAuthStateChange((event, session) => {
  Promise.resolve().then(async () => {
    if (!session?.user) {
      ctx = null;
      rows = [];
      return;
    }

    try {
      await context(session.user);
    } catch (error) {
      console.error("Konteks Data Santri:", error);
      ctx = null;
    }
  });
});

(async () => {
  try {
    const shared = await window.SPS_CORE.getContext();
    await context({ id: shared.userId });
  } catch (error) {
    if (error.message !== "Sesi login tidak ditemukan.") {
      console.error("Inisialisasi Data Santri:", error);
    }
  }
})();
(async()=>{const {data,error}=await db.auth.getSession();if(error){console.error(error);return;}if(data.session?.user){try{await context(data.session.user);}catch(e){console.error(e);}}})();
document.addEventListener("sps:restore-page", event => {
  if (event.detail?.page !== "students") return;

  navActive();
  term = "";
  filter = "semua";
  load();
});
})();
