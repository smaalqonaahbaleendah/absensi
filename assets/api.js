// Penghubung ke server Google Apps Script.
const Api = (() => {
  const KUNCI = 'absensi_token';
  const ambilToken = () => { try { return localStorage.getItem(KUNCI) || ''; } catch { return ''; } };
  const simpanToken = (t) => { try { t ? localStorage.setItem(KUNCI, t) : localStorage.removeItem(KUNCI); } catch {} };
  let sibuk = 0;

  function tandaSibuk(d) {
    sibuk += d;
    let el = document.getElementById('sibuk');
    if (sibuk > 0 && !el) { el = document.createElement('div'); el.id = 'sibuk'; document.body.appendChild(el); }
    if (sibuk <= 0 && el) el.remove();
  }

  // Aksi yang hanya membaca data: aman diulang otomatis bila koneksi putus.
  // Aksi yang menyimpan/mengubah data TIDAK diulang, supaya tidak tersimpan dua kali
  // bila server sebenarnya sudah sempat memproses permintaan pertama.
  const AKSI_BACA = /^(awal|login|dasbor|jadwal_saya|jadwal_pantau|sesi_riwayat|wa_log|wajah_ringkas|wajah_rombel|kiosk_data|rekap_\w+|\w+_list|\w+_get)$/;

  async function panggil(aksi, data = {}, opsi = {}) {
    if (!window.API_URL || /GANTI_DENGAN/.test(window.API_URL)) throw new Error('Alamat server belum diatur. Isi API_URL di file config.js.');
    if (!opsi.diam) tandaSibuk(1);
    try {
      let r;
      const bolehUlang = AKSI_BACA.test(aksi);
      for (let coba = 0; ; coba++) {
        try {
          // text/plain supaya tidak perlu izin CORS tambahan dari Google
          r = await fetch(window.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ aksi, token: ambilToken() }, data)), redirect: 'follow' });
          break;
        } catch (e) {
          if (!bolehUlang) throw new Error('Koneksi ke server terputus. Data mungkin sudah tersimpan: muat ulang halaman dan periksa dulu sebelum mencoba lagi.');
          if (coba >= 1) throw new Error('Tidak bisa terhubung ke server. Periksa internet lalu coba lagi.');
          await new Promise(s => setTimeout(s, 1500));
        }
      }
      const teks = await r.text();
      let j;
      try { j = JSON.parse(teks); } catch { throw new Error('Server tidak memberi jawaban yang benar. Pastikan Apps Script sudah di-deploy sebagai "Aplikasi web" dengan akses "Siapa saja".'); }
      if (j && j.login) { simpanToken(''); if (window.App && App.keLogin) App.keLogin(j.error); }
      if (j && j.error) throw new Error(j.error);
      return j;
    } finally { if (!opsi.diam) tandaSibuk(-1); }
  }

  return { panggil, ambilToken, simpanToken };
})();

// ---------- Utilitas tampilan ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const NAMA_BULAN = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
function tglIndo(t, hari) {
  if (!t) return '-';
  const [y, m, d] = t.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return (hari ? NAMA_HARI[w] + ', ' : '') + d + ' ' + NAMA_BULAN[m] + ' ' + y;
}
function hariIniLokal() { return new Date().toLocaleDateString('sv-SE'); }
