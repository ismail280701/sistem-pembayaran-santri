(() => {
  "use strict";
  const cfg = window.SUPABASE_CONFIG;
  if (!window.supabase || !cfg) { console.error("Supabase SDK/config tidak tersedia."); return; }
  const db = window.supabase.createClient(cfg.url, cfg.publishableKey);
  const $ = (s, r=document) => r.querySelector(s);
  let member = null, institution = null, busy = false;

  const roleNames = {admin:"Admin", pimpinan:"Pimpinan / Pengawas", petugas:"Petugas Pembayaran"};
  function status(msg, type="info") {
    let el=$("#authStatus");
    if (!el) { el=document.createElement("div"); el.id="authStatus"; el.className="auth-status";
      el.setAttribute("role","status"); el.setAttribute("aria-live","polite");
      $("#loginForm")?.insertAdjacentElement("afterend",el); }
    el.textContent=msg; el.dataset.type=type; el.classList.add("is-visible");
  }
  function clearStatus(){const el=$("#authStatus"); if(el){el.textContent="";el.classList.remove("is-visible");}}
  function prepareForm(){
    const label=$('label[for="username"]'), input=$("#username");
    if(label) label.textContent="Email";
    if(input){input.type="email";input.name="email";input.autocomplete="email";input.inputMode="email";input.placeholder="nama@email.com";}
    $(".demo-note")?.classList.add("auth-demo-hidden");
    const btn=$('#loginForm button[type="submit"]'); if(btn) btn.dataset.original=btn.innerHTML;
  }
  function setBusy(v){
    busy=v; const btn=$('#loginForm button[type="submit"]'); if(!btn)return;
    btn.disabled=v; btn.innerHTML=v?'Memeriksa akun <span class="auth-spinner"></span>':(btn.dataset.original||'Masuk <span>→</span>');
  }
  function applyIdentity(){
    if(!member||!institution)return;
    const name=member.full_name||member.username||"Pengguna", role=roleNames[member.role]||member.role;
    ["#userName","#topUserName"].forEach(s=>{if($(s))$(s).textContent=name;});
    ["#userRole","#topUserRole"].forEach(s=>{if($(s))$(s).textContent=role;});
    if($("#institutionName"))$("#institutionName").textContent=institution.name||"Lembaga";
    document.querySelectorAll(".profile-mini .avatar,.top-user .avatar").forEach(el=>el.textContent=name.split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase());
    const footer=$(".app-footer span:last-child"); if(footer)footer.textContent="Login Supabase aktif · Data masih demonstrasi";
  }
  function roleMenu(){
    if(!member)return;
    const allowed={
      admin:["dashboard","students","staff","paymentTypes","transactions","finance","reports","settings"],
      pimpinan:["dashboard","students","staff"],
      petugas:["dashboard","students","transactions"]
    }[member.role]||[];
    document.querySelectorAll("#mainNav [data-page]").forEach(el=>el.hidden=!allowed.includes(el.dataset.page));
    if(member.role==="pimpinan")document.querySelectorAll('#pageContent [data-page="reports"],#pageContent [data-page="transactions"]').forEach(el=>el.hidden=true);
  }
  function addNotice(){
    const page=$("#pageContent"); if(!page||$("#authDataNotice"))return;
    const el=document.createElement("div");el.id="authDataNotice";el.className="auth-data-notice";
    el.innerHTML="<strong>Login berhasil terhubung.</strong> Data santri, transaksi, dan laporan pada tampilan ini masih berupa data demonstrasi, belum tersimpan di Supabase.";
    page.prepend(el);
  }
  function enterApp(){
    const trigger=document.querySelector(`[data-demo-role="${member.role}"]`);
    if(!trigger){status("Pemuat tampilan aplikasi tidak ditemukan. Muat ulang halaman.","error");return;}
    trigger.click(); applyIdentity(); addNotice(); roleMenu();
  }
  async function loadMember(user){
    const {data:m,error:me}=await db.from("memberships")
      .select("id,institution_id,user_id,full_name,username,role,is_active")
      .eq("user_id",user.id).eq("is_active",true).limit(1).maybeSingle();
    if(me)throw me;
    if(!m){await db.auth.signOut();throw new Error("Akun belum memiliki keanggotaan lembaga aktif. Hubungi administrator.");}
    if(!["admin","pimpinan","petugas"].includes(m.role)){await db.auth.signOut();throw new Error("Role akun tidak dikenali.");}
    const {data:i,error:ie}=await db.from("institutions").select("id,name,address").eq("id",m.institution_id).single();
    if(ie)throw ie;
    member=m;institution=i;
  }
  async function login(email,password){
    const {data,error}=await db.auth.signInWithPassword({email,password});
    if(error)throw error;
    if(!data.user)throw new Error("Data pengguna tidak ditemukan.");
    await loadMember(data.user); clearStatus(); $("#loginScreen")?.classList.add("hidden"); enterApp();
  }
  async function logout(){
    const {error}=await db.auth.signOut();
    if(error){status(error.message,"error");return;}
    member=null;institution=null;$("#appShell")?.classList.add("hidden");$("#loginScreen")?.classList.remove("hidden");
    if($("#username"))$("#username").value="";if($("#password"))$("#password").value="";
    status("Kamu sudah keluar dari aplikasi.","success");
  }

  document.addEventListener("submit",async e=>{
    if(e.target.id!=="loginForm")return;
    e.preventDefault();e.stopImmediatePropagation();if(busy)return;
    const email=$("#username")?.value.trim(), password=$("#password")?.value;
    if(!email||!password){status("Masukkan email dan password.","error");return;}
    clearStatus();setBusy(true);
    try{await login(email,password);}
    catch(err){console.error("Login gagal:",err);status(err.message?.includes("Invalid login credentials")?"Email atau password salah.":(err.message||"Login gagal. Periksa koneksi dan akun."),"error");}
    finally{setBusy(false);}
  },true);

  document.addEventListener("click",e=>{
    const out=e.target.closest('[data-action="logout"]');
    if(out){e.preventDefault();e.stopImmediatePropagation();logout();return;}
    const action=e.target.closest("[data-action]");
    if(action&&["addStudent","newTransaction","addStaff","addPaymentType","addExpense","approveTransfer","rejectTransfer","saveSettings"].includes(action.dataset.action)){
      e.preventDefault();e.stopImmediatePropagation();
      window.alert("Fitur ini belum aktif. Login sudah terhubung, tetapi modul data masih dalam tahap integrasi database.");
    }
  },true);

  const observer=new MutationObserver(()=>{
    if($("#appShell")&&!$("#appShell").classList.contains("hidden")&&member){applyIdentity();addNotice();roleMenu();}
  });
  if($("#pageContent"))observer.observe($("#pageContent"),{childList:true});
  db.auth.onAuthStateChange((event,session)=>{
    if(event==="SIGNED_OUT"&&!session){member=null;institution=null;$("#appShell")?.classList.add("hidden");$("#loginScreen")?.classList.remove("hidden");}
  });

  prepareForm();
  (async()=>{
    try{
      const {data,error}=await db.auth.getSession();if(error)throw error;
      if(data.session?.user){await loadMember(data.session.user);$("#loginScreen")?.classList.add("hidden");enterApp();}
    }catch(err){console.error("Pemulihan sesi:",err);status(err.message||"Sesi tidak dapat dipulihkan.","error");}
  })();
})();
