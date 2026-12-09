
(() => {
  "use strict";

  if (window.SPS_CORE) {
    console.warn("SPS Core sudah tersedia.");
    return;
  }

  const config = window.SUPABASE_CONFIG;

  if (!window.supabase || !config?.url || !config?.publishableKey) {
    console.error("SPS Core: Supabase SDK atau konfigurasi tidak tersedia.");
    return;
  }

  // Satu client untuk seluruh aplikasi.
  const db = window.supabase.createClient(
    config.url,
    config.publishableKey
  );

  let sessionCache = null;
  let sessionReady = false;
  let sessionPromise = null;

  let contextCache = null;
  let contextPromise = null;

  async function getSession(options = {}) {
    if (options.refresh === true) {
      sessionReady = false;
      sessionPromise = null;
    }

    if (sessionReady) {
      return sessionCache;
    }

    if (!sessionPromise) {
      sessionPromise = (async () => {
        const { data, error } = await db.auth.getSession();

        if (error) throw error;

        sessionCache = data.session || null;
        sessionReady = true;

        return sessionCache;
      })().catch(error => {
        sessionPromise = null;
        throw error;
      });
    }

    return sessionPromise;
  }

  async function getContext(options = {}) {
    if (options.refresh === true) {
      contextCache = null;
      contextPromise = null;
    }

    if (contextCache) return contextCache;
    if (contextPromise) return contextPromise;

    contextPromise = (async () => {
      const session = await getSession();

      if (!session?.user) {
        throw new Error("Sesi login tidak ditemukan.");
      }

      const user = session.user;

      const { data: memberships, error: membershipError } = await db
        .from("memberships")
        .select("id,institution_id,user_id,full_name,username,role,is_active")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .limit(2);

      if (membershipError) throw membershipError;

      if (!memberships || memberships.length !== 1) {
        throw new Error(
          "Keanggotaan lembaga aktif tidak ditemukan atau tidak valid."
        );
      }

      const membership = memberships[0];

      if (!["admin", "pimpinan", "petugas"].includes(membership.role)) {
        throw new Error("Role akun tidak dikenali.");
      }

      const { data: institution, error: institutionError } = await db
        .from("institutions")
        .select("id,name,address")
        .eq("id", membership.institution_id)
        .single();

      if (institutionError) throw institutionError;

      contextCache = {
        userId: user.id,
        membershipId: membership.id,
        institutionId: institution.id,
        institutionName: institution.name || "Lembaga",
        name: membership.full_name || membership.username || "Pengguna",
        username: membership.username,
        role: membership.role,
        membership,
        institution
      };

      return contextCache;
    })().catch(error => {
      contextPromise = null;
      throw error;
    });

    return contextPromise;
  }

  function invalidateContext() {
    contextCache = null;
    contextPromise = null;
  }

  // Sinkronisasi cache ketika status autentikasi berubah.
  // Callback sengaja tidak menggunakan operasi async.
  db.auth.onAuthStateChange((event, session) => {
    sessionCache = session || null;
    sessionReady = true;
    sessionPromise = null;

    if (
      event === "SIGNED_OUT" ||
      event === "SIGNED_IN" ||
      event === "USER_UPDATED"
    ) {
      invalidateContext();
    }
  });

  window.SPS_CORE = Object.freeze({
    db,
    getSession,
    getContext,
    invalidateContext
  });

  console.info("SPS Core berhasil diinisialisasi.");
})();
