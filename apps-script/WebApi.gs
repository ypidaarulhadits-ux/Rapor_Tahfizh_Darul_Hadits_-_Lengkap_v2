/** WEB API (lihat dan input nilai). Tambahkan sebagai file baru di proyek Apps Script yang sama dengan Code.gs. */

function rtHash_(email, kode) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, email + '|' + kode, Utilities.Charset.UTF_8);
  return 'h:' + Utilities.base64Encode(b);
}

/** Menu: kunci API + kode login untuk semua pengguna aktif di HakAkses. */
function rtSiapkanWeb() {
  var ui = SpreadsheetApp.getUi();
  if (rtEmailMenu_() !== rtEmailPemilik_()) { ui.alert('Hanya pemilik file.'); return; }
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('API_KEY')) props.setProperty('API_KEY', Utilities.getUuid() + Utilities.getUuid());

  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(RT.SHEET_AKSES);
  var n = sh.getLastRow() - RT.AKSES_BARIS_AWAL + 1;
  if (n < 1) { ui.alert('Isi HakAkses dulu.'); return; }
  var j = ui.alert('Kode login web', 'Buat kode BARU untuk semua pengguna? Kode lama tidak berlaku lagi.', ui.ButtonSet.OK_CANCEL);
  if (j !== ui.Button.OK) return;

  var huruf = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', daftar = [];
  sh.getRange('F4').setValue('Kode Web (acak, jangan diubah)');
  sh.getRange(RT.AKSES_BARIS_AWAL, 1, n, 1).getValues().forEach(function (r, i) {
    var email = String(r[0]).trim().toLowerCase();
    if (!email) return;
    var kode = Utilities.getUuid().replace(/-/g, '').match(/../g).slice(0, 8)
      .map(function (x) { return huruf.charAt(parseInt(x, 16) % huruf.length); }).join('');
    sh.getRange(RT.AKSES_BARIS_AWAL + i, 6).setValue(rtHash_(email, kode));
    daftar.push(email + '   ' + kode);
  });
  var html = '<div style="font-family:Arial"><p><b>Catat sekarang, kode hanya tampil sekali.</b></p><pre>' +
    daftar.join('\n').replace(/</g, '&lt;') + '</pre><p><b>API_KEY</b> untuk Vercel:</p><textarea style="width:100%">' +
    props.getProperty('API_KEY') + '</textarea></div>';
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(520).setHeight(420), 'Akses web');
}

function rtJson_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var q = JSON.parse(e.postData.contents);
    var key = PropertiesService.getScriptProperties().getProperty('API_KEY');
    if (!key || q.key !== key) return rtJson_({ error: 'Akses ditolak.' });

    var email = String(q.email || '').trim().toLowerCase();
    var kode = String(q.kode || '').trim().toUpperCase();
    var cache = CacheService.getScriptCache(), kunci = 'gagal_' + email;
    var gagal = Number(cache.get(kunci) || 0);
    if (gagal >= 5) return rtJson_({ error: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.' });

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(RT.SHEET_AKSES);
    var n = Math.max(sh.getLastRow() - RT.AKSES_BARIS_AWAL + 1, 1);
    var cocok = sh.getRange(RT.AKSES_BARIS_AWAL, 1, n, 6).getValues().filter(function (r) {
      return email && String(r[0]).trim().toLowerCase() === email &&
        String(r[4]).trim().toLowerCase() !== 'tidak' && r[5] === rtHash_(email, kode);
    })[0];
    if (!cocok) {
      cache.put(kunci, String(gagal + 1), 900);
      return rtJson_({ error: 'Email atau kode salah.' });
    }
    var admin = /admin/i.test(cocok[2]), tokens = rtPecahKelas_(cocok[3]);
    var pesan = '';
    if (q.aksi === 'simpan') {
      try { rtSimpan_(ss, q, email, admin, tokens); pesan = 'Nilai tersimpan.'; }
      catch (x) { return rtJson_({ error: x.message }); }
    }
    var hasil = rtDataWeb_(ss, admin, tokens, String(cocok[1]));
    hasil.pesan = pesan;
    return rtJson_(hasil);
  } catch (err) {
    console.error(err);
    return rtJson_({ error: 'Data belum bisa dibaca. Hubungi admin.' });
  }
}

/* ---------- INPUT NILAI ---------- */

// [kolom di sheet Input Kelas, label, jenis]  a=angka, s=nilai 0-100, d=tanggal, t=teks, p=pilihan sikap
var RT_ISIAN = [
  [8,'Hafalan awal (juz)','a'],[9,'Hafalan awal (hal)','a'],[10,'Setoran baru (juz)','a'],[11,'Setoran baru (hal)','a'],
  [12,'Target (juz)','a'],[13,'Target (hal)','a'],
  [18,"Materi tasmi' bulanan",'t'],[19,"Tanggal tasmi' bulanan",'d'],[20,"Nilai tasmi' bulanan",'s'],
  [21,"Materi tasmi' juz",'t'],[22,"Tanggal tasmi' juz",'d'],[23,"Nilai tasmi' juz",'s'],
  [24,'Materi ujian akhir','t'],[25,'Tanggal ujian akhir','d'],[26,'Nilai ujian akhir','s'],
  [30,'Tajwid','s'],[31,'Makhraj','s'],[32,'Waqaf & ibtida','s'],[33,'Kemutqinan','s'],[34,'Kelancaran','s'],[35,'Catatan bacaan','t'],
  [38,'Hadir (hari)','a'],[39,'Izin','a'],[40,'Sakit','a'],[41,'Alpa','a'],[42,'Terlambat (kali)','a'],
  [44,'','p'],[45,'','p'],[46,'','p'],[47,'','p'],[48,'','p'],[49,'','p']
];
var RT_SIKAP = ['Sangat Baik', 'Baik', 'Cukup', 'Perlu Bimbingan'];

function rtNilaiSah_(jenis, v) {
  v = String(v == null ? '' : v).trim();
  if (v === '') return '';
  if (jenis === 'a' || jenis === 's') {
    var x = Number(v.replace(',', '.'));
    if (!isFinite(x) || x < 0 || (jenis === 's' && x > 100)) throw new Error('Angka tidak sah: ' + v);
    return x;
  }
  if (jenis === 'd') {
    var m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) throw new Error('Tanggal tidak sah: ' + v);
    return new Date(+m[1], +m[2] - 1, +m[3], 12);
  }
  if (jenis === 'p') {
    if (RT_SIKAP.indexOf(v) < 0) throw new Error('Pilihan sikap tidak sah.');
    return v;
  }
  return "'" + v.slice(0, 300);   // selalu teks, tidak pernah dibaca sebagai rumus
}

/** Menulis nilai satu santri. Hak kelas diperiksa di sini, di server. */
function rtSimpan_(ss, q, email, admin, tokens) {
  var kelas = String(q.kelas || '').trim(), nama = String(q.nama || '');
  if (!(admin || rtKelasCocok_(tokens, kelas))) throw new Error('Anda tidak mengampu kelas ini.');
  if (!admin && rtTerkunci_()) throw new Error('Input sedang dikunci admin.');
  var sh = ss.getSheetByName(RT.AWALAN_INPUT + parseInt(kelas, 10));
  if (!sh) throw new Error('Sheet kelas tidak ditemukan.');

  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) throw new Error('Server sedang sibuk. Simpan lagi sebentar.');
  try {
    var v = sh.getRange(RT.BARIS_AWAL, 1, RT.BARIS_AKHIR - RT.BARIS_AWAL + 1, 54).getValues();
    var i = 0;
    while (i < v.length && !(v[i][1] === nama && String(v[i][3]).trim() === kelas)) i++;
    if (!nama || i === v.length) throw new Error('Santri tidak ditemukan. Muat ulang data.');
    if (v[i][6] === 'CEK!') throw new Error('Baris santri ini bergeser (CEK!). Hubungi admin.');

    // semua nilai diperiksa dulu, baru ditulis
    var tulis = [];
    RT_ISIAN.forEach(function (f) {
      if (q.nilai && Object.prototype.hasOwnProperty.call(q.nilai, f[0])) tulis.push([f[0], rtNilaiSah_(f[2], q.nilai[f[0]])]);
    });
    var baris = RT.BARIS_AWAL + i, log = ss.getSheetByName(RT.SHEET_LOG);
    tulis.forEach(function (t) {
      var sel = sh.getRange(baris, t[0]);
      sel.setValue(t[1]);
      if (log) log.appendRow([new Date(), email, sh.getName(), sel.getA1Notation(), String(v[i][t[0] - 1]), String(q.nilai[t[0]]), 'WEB']);
    });
    if (tulis.length && v[i][52] === '') sh.getRange(baris, 53).setNumberFormat('@').setValue(String(v[i][53]));
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function rtDataWeb_(ss, admin, tokens, nama) {
  var p = ss.getSheetByName(RT.SHEET_PENGATURAN);
  var peta = {};
  ss.getSheetByName(RT.SHEET_PETA).getRange('B6:AF245').getDisplayValues().forEach(function (r) {
    if (r[0]) peta[r[0]] = r.slice(1).map(function (x) { return x ? 1 : 0; });
  });
  var siswa = [];
  RT.TINGKAT.forEach(function (tk) {
    var sh = ss.getSheetByName(RT.AWALAN_INPUT + tk);
    if (!sh) return;
    var rg = sh.getRange(RT.BARIS_AWAL, 1, RT.BARIS_AKHIR - RT.BARIS_AWAL + 1, 51), asli = rg.getValues();
    rg.getDisplayValues().forEach(function (r, i) {
      if (!r[1] || !(admin || rtKelasCocok_(tokens, r[3]))) return;
      var isi = {};
      RT_ISIAN.forEach(function (f) {
        var x = asli[i][f[0] - 1];
        isi[f[0]] = x instanceof Date ? Utilities.formatDate(x, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd') : String(x);
      });
      siswa.push({
        isi: isi,
        nama: r[1], nis: r[2], kelas: r[3], guru: r[4], hafalan: r[13], persen: r[15], status: r[16],
        bulanan: r[19], tasmi: r[22], akhir: r[25], ujian: r[26], predikatUjian: r[27],
        bacaan: r[35], predikatBacaan: r[36], hadir: r[42], sikap: r[49], juz: peta[r[1]] || []
      });
    });
  });
  var judul = ss.getSheetByName(RT.AWALAN_INPUT + 7).getRange('AR8:AW8').getDisplayValues()[0];
  return {
    isian: RT_ISIAN.map(function (f) { return [f[0], f[2] === 'p' ? judul[f[0] - 44] : f[1], f[2]]; }),
    sikap: RT_SIKAP,
    pengguna: nama, siswa: siswa,
    lembaga: p.getRange('C4').getDisplayValue(), semester: p.getRange('C9').getDisplayValue(),
    tahun: p.getRange('C10').getDisplayValue()
  };
}
