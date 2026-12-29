# Akun Demo SAKU (SakuSawit)

Workspace demo: **Kebun Sawit Berkah** (`planTier: pro`)  
Password semua akun: `password`

| Peran | Nama | Email | Akses Utama |
| :--- | :--- | :--- | :--- |
| **Owner** | Budi Santoso (Demo) | `demo@sakusawit.com` | Akses penuh (Kalkulator, Buku Kas, Kebun, Laporan, Akun & Anggota) |
| **Manajer** | Siti Aminah (Manajer) | `manager@sakusawit.com` | Operasional kebun, kas, laporan & analisis |
| **Mandor** | Joko Susilo (Mandor) | `mandor@sakusawit.com` | Pencatatan panen & kas lapangan (tanpa tab Laporan) |

---

## Reset / Seed Ulang Data Demo

```powershell
npm run db:seed:demo
```

Sumber: [seed-demo.ts](apps/api/prisma/seed-demo.ts)

---

## Cara Menghapus & Membersihkan Akun Demo dari Database Produksi

Menghapus akun demo **hanya** menghapus 3 akun demo di atas beserta workspace **Kebun Sawit Berkah** dan seluruh data turunannya (kebun, panen, transaksi kas, kategori, harga pribadi, lampiran nota, refresh token, pembayaran demo, dan audit log terkait). **Data akun pengguna nyata dan 5 referensi harga TBS publik (`workspace_id IS NULL`) tetap aman.**

### Opsi 1 — Lewat CLI (Paling Cepat & Direkomendasikan)

Pastikan `DATABASE_URL` di `apps/api/.env` mengarah ke database target (Neon PostgreSQL atau SQLite lokal), lalu jalankan:

```powershell
npm run db:clean:demo
```

Sumber: [clean-demo.ts](apps/api/prisma/clean-demo.ts)

### Opsi 2 — Langsung di Neon Console (`SQL Editor`)

Jika tidak ingin mengubah `.env` lokal, buka **Neon Console → project `sakusawit` → branch `production` → SQL Editor**, lalu jalankan blok SQL atomik berikut:

```sql
BEGIN;

DELETE FROM public.audit_logs
WHERE actor_user_id IN (
    SELECT id FROM public.users
    WHERE email IN ('demo@sakusawit.com', 'manager@sakusawit.com', 'mandor@sakusawit.com')
)
OR workspace_id IN (
    SELECT w.id FROM public.workspaces w
    JOIN public.users u ON u.id = w.owner_user_id
    WHERE u.email IN ('demo@sakusawit.com', 'manager@sakusawit.com', 'mandor@sakusawit.com')
);

DELETE FROM public.workspaces
WHERE owner_user_id IN (
    SELECT id FROM public.users
    WHERE email IN ('demo@sakusawit.com', 'manager@sakusawit.com', 'mandor@sakusawit.com')
);

DELETE FROM public.users
WHERE email IN ('demo@sakusawit.com', 'manager@sakusawit.com', 'mandor@sakusawit.com');

COMMIT;
```

Verifikasi bahwa seluruh akun demo sudah bersih (harus mengembalikan `0`):

```sql
SELECT COUNT(*) AS sisa_akun_demo
FROM public.users
WHERE email IN ('demo@sakusawit.com', 'manager@sakusawit.com', 'mandor@sakusawit.com');
```
