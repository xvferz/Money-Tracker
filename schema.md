# Skema Database SQLite & Kontrak Hitung (ArusKas)

Database lokal: `aruskas.db` (`expo-sqlite`)
Versi skema saat ini: `1`

## Aturan Global
- `PRAGMA foreign_keys = ON;` aktif setiap koneksi dibuka.
- Primary key seluruh tabel menggunakan UUID v4 (`TEXT`).
- Seluruh nominal uang disimpan sebagai `INTEGER` dalam rupiah penuh (tanpa desimal).
- Seluruh tanggal/waktu disimpan sebagai teks ISO lokal `YYYY-MM-DD HH:MM:SS`.
- Dompet atau kategori yang sudah pernah dipakai transaksi tidak dihapus permanen (soft-archive dengan `is_archived = 1`).
- Semua operasi tulis penting (simpan, edit, hapus, transfer, penyesuaian saldo, impor) dijalankan dalam transaksi SQLite atomik.

## Tabel

### 1. `wallets`
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `TEXT PK` | UUID v4 |
| `name` | `TEXT NOT NULL` | Nama dompet (contoh: Tunai, BCA, GoPay) |
| `type` | `TEXT NOT NULL` | `cash` \| `bank` \| `ewallet` \| `savings` \| `credit` \| `paylater` |
| `initial_balance` | `INTEGER NOT NULL DEFAULT 0` | Saldo awal (boleh negatif untuk kartu kredit/paylater) |
| `currency` | `TEXT NOT NULL DEFAULT 'IDR'` | Kode mata uang |
| `include_in_safe_to_spend` | `INTEGER NOT NULL DEFAULT 1` | `1` jika dihitung dalam Safe-to-Spend harian, `0` jika dikecualikan |
| `is_archived` | `INTEGER NOT NULL DEFAULT 0` | `0` aktif, `1` arsip |

### 2. `categories`
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `TEXT PK` | UUID v4 |
| `name` | `TEXT NOT NULL` | Nama kategori atau sub-kategori |
| `type` | `TEXT NOT NULL` | `income` \| `expense` |
| `icon` | `TEXT NOT NULL` | Nama ikon `@expo/vector-icons` (`Ionicons`) |
| `color` | `TEXT NOT NULL` | Warna hex |
| `parent_id` | `TEXT NULL FK` | Mengarah ke `categories.id` untuk sub-kategori |
| `is_archived` | `INTEGER NOT NULL DEFAULT 0` | `0` aktif, `1` arsip |

### 3. `transactions`
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `TEXT PK` | UUID v4 |
| `type` | `TEXT NOT NULL` | `income` \| `expense` \| `transfer` \| `adjustment` |
| `amount` | `INTEGER NOT NULL` | Nominal rupiah penuh (khusus `adjustment` boleh bertanda positif/negatif) |
| `admin_fee` | `INTEGER NOT NULL DEFAULT 0` | Biaya admin khusus `transfer` |
| `wallet_id` | `TEXT NOT NULL FK` | Dompet asal (`wallets.id`) |
| `to_wallet_id` | `TEXT NULL FK` | Dompet tujuan (khusus `transfer`, wajib beda dari `wallet_id`) |
| `category_id` | `TEXT NULL FK` | Kategori (`categories.id`, opsional untuk `transfer`/`adjustment`) |
| `date` | `TEXT NOT NULL` | `YYYY-MM-DD HH:MM:SS` |
| `note` | `TEXT NOT NULL DEFAULT ''` | Catatan transaksi |
| `tags` | `TEXT NOT NULL DEFAULT '[]'` | JSON array string |

### 4. `recurring_rules`
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `TEXT PK` | UUID v4 |
| `template_tx` | `TEXT NOT NULL` | JSON template transaksi (`type`, `amount`, `admin_fee`, `wallet_id`, `to_wallet_id`, `category_id`, `note`, `tags`) |
| `frequency` | `TEXT NOT NULL` | `daily` \| `weekly` \| `monthly` \| `yearly` |
| `next_run_date` | `TEXT NOT NULL` | `YYYY-MM-DD HH:MM:SS` |
| `is_active` | `INTEGER NOT NULL DEFAULT 1` | `1` aktif, `0` nonaktif |

### 5. `budgets`
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `TEXT PK` | UUID v4 |
| `category_id` | `TEXT NOT NULL FK` | Kategori pengeluaran (`categories.id`) |
| `limit_amount` | `INTEGER NOT NULL` | Batas anggaran rupiah penuh |
| `period_type` | `TEXT NOT NULL` | `weekly` \| `monthly` |
| `period_key` | `TEXT NOT NULL` | `YYYY-MM` atau `YYYY-Www` |

### 6. `savings_goals`
| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `TEXT PK` | UUID v4 |
| `name` | `TEXT NOT NULL` | Nama target tabungan |
| `target_amount` | `INTEGER NOT NULL` | Target nominal rupiah penuh |
| `current_amount` | `INTEGER NOT NULL DEFAULT 0` | Dana terkumpul saat ini |
| `target_date` | `TEXT NULL` | Batas tanggal `YYYY-MM-DD HH:MM:SS` (opsional) |
| `wallet_id` | `TEXT NULL FK` | Dompet terkait (opsional) |
| `is_completed` | `INTEGER NOT NULL DEFAULT 0` | `0` berjalan, `1` tercapai |

### 7. `app_meta`
| Kolom | Tipe | Keterangan |
|---|---|---|
| `key` | `TEXT PK` | Kunci konfigurasi (`schema_version`, `last_backup_at`, `default_wallet_id`, `pin_hash`, `pin_salt`, `biometric_enabled`, `theme_mode`) |
| `value` | `TEXT NOT NULL` | Nilai string |

## Aturan Hitung Wajib
1. **Saldo dompet**:
   - `initial_balance`
   - `+ sum(income.amount)` pada `wallet_id`
   - `- sum(expense.amount)` pada `wallet_id`
   - `- sum(transfer.amount + transfer.admin_fee)` pada `wallet_id`
   - `+ sum(transfer.amount)` pada `to_wallet_id`
   - `+ sum(adjustment.amount)` pada `wallet_id` (positif menambah, negatif mengurangi)
2. **Transfer**:
   - Ditolak bila `wallet_id === to_wallet_id`.
   - `amount` transfer dikecualikan dari total pemasukan/pengeluaran di laporan.
   - Jika `admin_fee > 0`, dihitung sebagai pengeluaran kategori `Biaya Admin` di laporan dan anggaran.
3. **Penyesuaian Saldo (Rekonsiliasi)**:
   - Selisih = `saldo_asli_pengguna - saldo_aplikasi_saat_ini`.
   - Disimpan sebagai transaksi baru bertipe `adjustment` tanpa menghapus riwayat lama.
4. **Safe-to-Spend Harian**:
   - `(total saldo dompet aktif dengan include_in_safe_to_spend = 1 - sisa tagihan recurring_rules bulan ini - sisa kekurangan target tabungan jatuh tempo bulan ini) / sisa hari bulan ini`
   - Jika hasil `< 0`, tampilkan `Rp0` dengan status **Defisit** beserta nominal defisitnya.
5. **Insight Mingguan (Tanpa AI)**:
   - Bandingkan total pengeluaran per kategori induk minggu ini terhadap rata-rata mingguan 4 minggu sebelumnya.
   - Tampilkan maksimal 2 kartu paling menonjol (lonjakan `> 20%` atau penurunan signifikan `> 25%`).
