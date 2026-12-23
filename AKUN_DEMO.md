# Akun Demo SAKU

Workspace demo: **Kebun Sawit Berkah**  
Password semua akun: `password`

| Peran | Nama | Email | Akses Utama |
| :--- | :--- | :--- | :--- |
| **Owner** | Budi Santoso (Demo) | `demo@sakusawit.com` | Akses penuh (Kalkulator, Buku Kas, Kebun, Laporan, Akun & Anggota) |
| **Manajer** | Siti Aminah (Manajer) | `manager@sakusawit.com` | Operasional kebun, kas, laporan & analisis |
| **Mandor** | Joko Susilo (Mandor) | `mandor@sakusawit.com` | Pencatatan panen & kas lapangan (tanpa tab Laporan) |

## Reset / Seed Ulang Data Demo

```bash
npx tsx --env-file=apps/api/.env apps/api/prisma/seed-demo.ts
```

Sumber: [seed-demo.ts](apps/api/prisma/seed-demo.ts)
