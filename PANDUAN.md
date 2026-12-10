# Pasang tampilan web Rapor Tahfizh

## 1. Apps Script
1. Di proyek yang sama dengan Code.gs: + > Script, beri nama WebApi, tempel isi apps-script/WebApi.gs.
2. Ganti Code.gs dengan versi terbaru, simpan, muat ulang spreadsheet.
3. Menu Rapor Tahfizh > "Siapkan akses web". Catat kode tiap pengguna dan API_KEY.
   Untuk admin, tambahkan dulu barisnya di HakAkses dengan peran Admin.
4. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Salin URL berakhiran /exec.

## 2. Vercel
1. Unggah folder ini (index.html dan api/) ke repositori GitHub PRIVAT.
2. vercel.com > Add New > Project > pilih repositori. Framework: Other.
3. Environment Variables: APPS_SCRIPT_URL (URL /exec) dan API_KEY.
4. Deploy.

## Input nilai dari web
Guru: pilih nama santri > Input nilai > Simpan nilai. Perubahan masuk ke sheet Input Kelas dan tercatat di LogEdit.

## Memperbarui
Setelah WebApi.gs diubah: Deploy > Manage deployments > Edit > Version: New version.
Jangan simpan API_KEY di GitHub.
