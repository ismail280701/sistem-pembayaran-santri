
(() => {
  "use strict";

  if (window.SPS_ZIP_BACKUP_LOADED) return;
  window.SPS_ZIP_BACKUP_LOADED = true;

  const core = window.SPS_CORE;
  const MAX_FILES = 200;
  const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
  const PAGE_SIZE = 1000;

  const TABLES = [
    "institutions",
    "institution_settings",
    "memberships",
    "students",
    "payment_types",
    "bills",
    "transactions",
    "transaction_allocations",
    "cash_movements",
    "audit_logs"
  ];

  const BUCKETS = [
    "foto-santri",
    "bukti-pembayaran"
  ];

  let busy = false;

  function notify(message, type = "success") {
    const region = document.querySelector("#toastRegion");

    if (!region) {
      alert(message);
      return;
    }

    const item = document.createElement("div");
    item.className = "toast " + type;
    item.textContent = message;
    region.append(item);

    setTimeout(() => item.remove(), 4500);
  }

  function getButton() {
    return document.querySelector("[data-cap-export-backup]");
  }

  function setButton(button, text, disabled = true) {
    if (!button) return;
    button.disabled = disabled;
    button.textContent = text;
  }

  function timestamp() {
    return new Date().toISOString().replace(/[:.]/g, "-");
  }

  function formatBytes(bytes) {
    const value = Number(bytes || 0);

    if (value < 1024) return value + " B";
    if (value < 1024 * 1024) {
      return (value / 1024).toFixed(2) + " KB";
    }

    return (value / (1024 * 1024)).toFixed(2) + " MB";
  }

  function updateProgress(button, message) {
    if (button) button.textContent = message;
  }

  async function getAdminContext() {
    if (!core || !core.db) {
      throw new Error("Koneksi aplikasi belum siap. Muat ulang halaman.");
    }

    const context = await core.getContext();

    if (!context || context.role !== "admin") {
      throw new Error("Cadangan lengkap hanya tersedia untuk Admin.");
    }

    if (!context.institutionId) {
      throw new Error("Identitas lembaga tidak ditemukan.");
    }

    return context;
  }

  async function fetchTable(db, table, institutionId) {
    const rows = [];
    const key = table === "institutions"
      ? "id"
      : "institution_id";

    let offset = 0;

    while (true) {
      const { data, error } = await db
        .from(table)
        .select("*")
        .eq(key, institutionId)
        .range(offset, offset + PAGE_SIZE - 1);

      if (error) {
        throw new Error(
          "Gagal mencadangkan tabel " + table + ": " + error.message
        );
      }

      const batch = data || [];
      rows.push(...batch);

      if (batch.length < PAGE_SIZE) break;

      offset += PAGE_SIZE;
    }

    return rows;
  }

  async function fetchDatabase(db, institutionId, button) {
    const tables = {};
    let totalRows = 0;

    for (let i = 0; i < TABLES.length; i++) {
      const table = TABLES[i];

      updateProgress(
        button,
        `Database ${i + 1}/${TABLES.length}: ${table}`
      );

      const rows = await fetchTable(db, table, institutionId);

      tables[table] = rows;
      totalRows += rows.length;
    }

    return {
      tables,
      totalRows
    };
  }

  function validatePath(path) {
    if (
      !path ||
      path.startsWith("/") ||
      path.split("/").some(part =>
        part === ".." || part === "." || part === ""
      )
    ) {
      throw new Error("Ditemukan lokasi file Storage yang tidak valid.");
    }
  }

  async function listStorageFiles(db, bucket, institutionId) {
    const storage = db.storage.from(bucket);
    const files = [];
    const visited = new Set();

    async function scanFolder(folder, depth = 0) {
      if (depth > 15) {
        throw new Error(
          "Struktur folder Storage terlalu dalam pada bucket " + bucket
        );
      }

      if (visited.has(folder)) return;
      visited.add(folder);

      let offset = 0;

      while (true) {
        const { data, error } = await storage.list(folder, {
          limit: PAGE_SIZE,
          offset,
          sortBy: {
            column: "name",
            order: "asc"
          }
        });

        if (error) {
          throw new Error(
            "Gagal membaca daftar file " + bucket + ": " + error.message
          );
        }

        const items = data || [];

        for (const item of items) {
          if (!item || !item.name) continue;
          if (item.name === ".emptyFolderPlaceholder") continue;

          const path = folder + "/" + item.name;

          if (item.id === null) {
            await scanFolder(path, depth + 1);
          } else {
            validatePath(path);

            const size = Number(item.metadata?.size || 0);

            files.push({
              bucket,
              path,
              size,
              metadata: item.metadata || {},
              created_at: item.created_at || null,
              updated_at: item.updated_at || null,
              last_accessed_at: item.last_accessed_at || null
            });

            if (files.length > MAX_FILES) {
              throw new Error(
                `Cadangan dibatalkan: jumlah file melebihi batas aman ${MAX_FILES} file.`
              );
            }
          }
        }

        if (items.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }
    }

    await scanFolder(institutionId);

    return files;
  }

  async function collectStorageFiles(db, institutionId, button) {
    const allFiles = [];

    for (let i = 0; i < BUCKETS.length; i++) {
      const bucket = BUCKETS[i];

      updateProgress(
        button,
        `Membaca Storage ${i + 1}/${BUCKETS.length}...`
      );

      const files = await listStorageFiles(
        db,
        bucket,
        institutionId
      );

      allFiles.push(...files);
    }

    if (allFiles.length > MAX_FILES) {
      throw new Error("Jumlah file melebihi batas aman pencadangan.");
    }

    const expectedBytes = allFiles.reduce(
      (sum, file) => sum + file.size,
      0
    );

    if (expectedBytes > MAX_TOTAL_BYTES) {
      throw new Error(
        "Cadangan dibatalkan karena ukuran file Storage melebihi batas aman " +
        formatBytes(MAX_TOTAL_BYTES) + "."
      );
    }

    return allFiles;
  }

  async function downloadStorageFiles(
    db,
    files,
    zip,
    institutionId,
    button
  ) {
    const manifest = [];
    let actualBytes = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      updateProgress(
        button,
        `Mengunduh file ${i + 1}/${files.length}...`
      );

      const { data, error } = await db.storage
        .from(file.bucket)
        .download(file.path);

      if (error || !data) {
        throw new Error(
          "Cadangan dibatalkan. File gagal diunduh: " +
          file.bucket + "/" + file.path +
          (error?.message ? " — " + error.message : "")
        );
      }

      const actualSize = data.size;

      if (
        file.size > 0 &&
        actualSize !== file.size
      ) {
        throw new Error(
          "Ukuran file tidak sesuai. Cadangan dibatalkan: " +
          file.path
        );
      }

      actualBytes += actualSize;

      if (actualBytes > MAX_TOTAL_BYTES) {
        throw new Error(
          "Cadangan dibatalkan karena ukuran aktual file melebihi batas aman."
        );
      }

      const prefix = institutionId + "/";
      const relativePath = file.path.startsWith(prefix)
        ? file.path.slice(prefix.length)
        : file.path;

      const zipPath =
        "storage/" + file.bucket + "/" + relativePath;

      zip.file(zipPath, data, {
        binary: true,
        compression: "STORE"
      });

      manifest.push({
        bucket: file.bucket,
        original_path: file.path,
        zip_path: zipPath,
        size_bytes: actualSize,
        content_type: file.metadata?.mimetype || null,
        created_at: file.created_at,
        updated_at: file.updated_at
      });
    }

    return {
      manifest,
      actualBytes
    };
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = "none";

    document.body.append(anchor);
    anchor.click();
    anchor.remove();

    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function exportCompleteBackup(button) {
    if (busy) return;

    if (typeof window.JSZip !== "function") {
      notify(
        "Pustaka ZIP belum berhasil dimuat. Periksa koneksi internet lalu muat ulang halaman.",
        "error"
      );
      return;
    }

    busy = true;
    setButton(button, "Memeriksa akses Admin...");

    try {
      const context = await getAdminContext();
      const db = core.db;

      const zip = new window.JSZip();
      const generatedAt = new Date().toISOString();

      updateProgress(button, "Mencadangkan database...");

      const database = await fetchDatabase(
        db,
        context.institutionId,
        button
      );

      const databaseJson = JSON.stringify({
        application: "Sistem Pengelolaan Pembayaran Santri",
        backup_version: 2,
        institution_id: context.institutionId,
        generated_at: generatedAt,
        total_rows: database.totalRows,
        tables: database.tables
      }, null, 2);

      const databaseSize = new Blob([databaseJson]).size;

      if (databaseSize > MAX_TOTAL_BYTES) {
        throw new Error(
          "Ukuran cadangan database terlalu besar untuk diproses dengan aman melalui browser HP."
        );
      }

      zip.file("database/backup.json", databaseJson);

      updateProgress(button, "Memeriksa foto dan bukti pembayaran...");

      const storageFiles = await collectStorageFiles(
        db,
        context.institutionId,
        button
      );

      const expectedTotal =
        databaseSize +
        storageFiles.reduce((sum, file) => sum + file.size, 0);

      if (expectedTotal > MAX_TOTAL_BYTES) {
        throw new Error(
          "Total cadangan melebihi batas aman " +
          formatBytes(MAX_TOTAL_BYTES) +
          ". Tidak ada ZIP yang akan dibuat."
        );
      }

      const storageResult = await downloadStorageFiles(
        db,
        storageFiles,
        zip,
        context.institutionId,
        button
      );

      const manifest = {
        application: "Sistem Pengelolaan Pembayaran Santri",
        backup_version: 2,
        generated_at: generatedAt,
        institution_id: context.institutionId,
        database: {
          file: "database/backup.json",
          tables: TABLES,
          total_rows: database.totalRows,
          size_bytes: databaseSize
        },
        storage: {
          buckets: BUCKETS,
          total_files: storageResult.manifest.length,
          total_size_bytes: storageResult.actualBytes,
          files: storageResult.manifest
        },
        safety: {
          all_database_tables_read: true,
          all_listed_storage_files_downloaded: true,
          partial_backup_allowed: false
        }
      };

      zip.file(
        "MANIFEST.json",
        JSON.stringify(manifest, null, 2)
      );

      zip.file(
        "PETUNJUK.txt",
        [
          "CADANGAN SISTEM PENGELOLAAN PEMBAYARAN SANTRI",
          "",
          "Isi ZIP:",
          "1. database/backup.json berisi data database lembaga.",
          "2. storage/foto-santri berisi foto santri.",
          "3. storage/bukti-pembayaran berisi bukti pembayaran.",
          "4. MANIFEST.json berisi daftar dan informasi cadangan.",
          "",
          "PENTING:",
          "- File ini berisi data pribadi dan keuangan yang sensitif.",
          "- Simpan di tempat aman dan jangan bagikan sembarangan.",
          "- Jangan mengedit isi cadangan asli.",
          "- File ZIP ini merupakan arsip cadangan, bukan alat pemulihan otomatis.",
          "- Simpan tanggal pembuatan cadangan sebagai referensi.",
          "",
          "Cadangan dibuat: " + generatedAt
        ].join("\n")
      );

      updateProgress(button, "Menyusun file ZIP...");

      const blob = await zip.generateAsync(
        {
          type: "blob",
          compression: "DEFLATE",
          compressionOptions: {
            level: 3
          }
        },
        metadata => {
          updateProgress(
            button,
            "Menyusun ZIP " + Math.round(metadata.percent) + "%"
          );
        }
      );

      if (!blob || blob.size === 0) {
        throw new Error("File ZIP kosong. Cadangan dibatalkan.");
      }

      const filename =
        "cadangan-pembayaran-santri-" + timestamp() + ".zip";

      downloadBlob(blob, filename);

      notify(
        "Cadangan lengkap berhasil disiapkan. " +
        database.totalRows + " baris database dan " +
        storageResult.manifest.length + " file Storage."
      );

    } catch (error) {
      console.error("Cadangan ZIP:", error);

      notify(
        error.message || "Cadangan ZIP gagal dibuat.",
        "error"
      );

    } finally {
      busy = false;

      const currentButton = getButton();

      setButton(
        currentButton,
        "↓ Unduh cadangan lengkap",
        false
      );
    }
  }

  // Tangkap klik sebelum proses ekspor JSON lama dijalankan.
  document.addEventListener("click", event => {
    const target = event.target;

    if (!(target instanceof Element)) return;

    const button = target.closest("[data-cap-export-backup]");

    if (!button) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    exportCompleteBackup(button);
  }, true);

  console.info("Capacity ZIP Backup berhasil dimuat.");
})();
