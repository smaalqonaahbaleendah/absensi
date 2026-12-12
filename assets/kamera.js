// Halaman kamera absensi, dipakai dua aplikasi:
//   harian/  → wali kelas mengabsen kedatangan siswa (masuk Absensi Harian)
//   mapel/   → guru mapel mengabsen siswa di kelas sesuai jadwal mengajarnya (masuk Absensi Mapel)
// window.MODE = 'harian' | 'mapel', window.DASAR = '../'
const MODE = window.MODE || 'harian', D = window.DASAR || '';
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const jamKini = () => new Date().toTimeString().slice(0, 5);
let S = null, rid = '', tgl = '', siswa = [], wajah = [], cfg = { ambang: 0.5 };
let status = {};      // id -> {st, jam, ket}
let asal = {};        // status dari server (untuk tahu mana yang berubah)
let arah = 'environment', jalan = false, siapModel = false, audio = null, kameraNyala = false;
let jadwal = null, sesiId = '';   // khusus mode mapel
const hitungan = {};  // id -> jumlah kecocokan berturut-turut

function pesan(t, jenis = 'info') { const el = $('#status'); if (el) { el.className = 'flash ' + jenis; el.textContent = t; } }
function kunciSimpan() { return 'absenKamera_' + MODE + '_' + rid + '_' + (jadwal ? jadwal.mapel_id + '_' + jadwal.jam_ke : '') + '_' + tgl; }
function simpanLokal() { try { localStorage.setItem(kunciSimpan(), JSON.stringify(perubahan())); } catch (e) {} }
function perubahan() {
  return siswa.filter(s => { const a = asal[s.id] || {}, b = status[s.id] || {}; return (a.st || '') !== (b.st || '') || (a.ket || '') !== (b.ket || ''); })
    .map(s => ({ id: s.id, st: status[s.id].st || '', jam: status[s.id].jam || '', ket: status[s.id].ket || '' }));
}
const belumTercatat = () => siswa.filter(s => !(status[s.id] || {}).st);
function bunyi() {
  try { if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain(); o.connect(g); g.connect(audio.destination);
    o.frequency.value = 1046; g.gain.value = 0.12; o.start(); o.stop(audio.currentTime + 0.12); } catch (e) {}
  try { navigator.vibrate && navigator.vibrate(80); } catch (e) {}
}
const isAdmin = () => S && S.user.peran === 'admin';
const isWali = () => S && (isAdmin() || S.user.wali.length > 0);
const kembaliUrl = () => MODE === 'harian' ? D + 'index.html#/harian?rombel=' + rid
  : (sesiId ? D + 'index.html#/absen-mapel?sesi=' + sesiId + '&tanggal=' + tgl : D + 'index.html#/absen-mapel');
function pasangKepala() {
  const el = $('#akun'); if (!el) return;
  const pindah = MODE === 'harian' ? `<a href="${D}mapel/">Absen Mapel</a>` : (isWali() ? `<a href="${D}harian/">Absen Harian</a>` : '');
  el.innerHTML = (isAdmin() ? `<a href="${D}index.html" id="kembali">Aplikasi lengkap</a> · ` : '') + (pindah ? pindah + ' · ' : '') +
    `<span>${esc(S.user.nama.split(' ')[0])}</span> · <a href="#" id="keluar">Keluar</a>`;
  $('#keluar').onclick = async (e) => {
    e.preventDefault(); await simpanSekarang(true);
    if (!confirm('Keluar dari akun ' + S.user.nama + '?')) return;
    Api.panggil('logout', {}, { diam: true }).catch(() => {}); Api.simpanToken(''); matikanKamera(); siswa = []; S = null; el.innerHTML = ''; tampilLogin();
  };
}
const aturKembali = () => { const k = $('#kembali'); if (k) k.href = kembaliUrl(); };

// ---------- Login di dalam aplikasi ----------
function tampilLogin(err) {
  $('#bawah').hidden = true; jalan = false;
  $('#isi').innerHTML = `<div class="kartu" style="max-width:420px;margin:1.5rem auto">
<h2 style="margin-top:0">${MODE === 'harian' ? 'Absen Harian' : 'Absen Mapel'}</h2>
<p class="redup">Masuk dengan akun guru.</p>${err ? `<div class="flash err">${esc(err)}</div>` : ''}
<form class="form" id="fLogin"><label>Username <input name="username" required autocomplete="username" autocapitalize="none"></label>
<label>Password <input name="password" type="password" required autocomplete="current-password"></label>
<button class="btn utama penuh">Masuk</button></form></div>`;
  $('#fLogin').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, b = $('button', f); b.disabled = true; b.textContent = 'Memeriksa…';
    try { const r = await Api.panggil('login', { username: f.username.value, password: f.password.value }); Api.simpanToken(r.token); S = r; await mulaiHalaman(); }
    catch (er) { tampilLogin(er.message); }
  };
}

// ---------- Tampilan daftar ----------
function gambarDaftar(sorot) {
  const n = siswa.length, h = siswa.filter(s => (status[s.id] || {}).st === 'H').length;
  const belum = belumTercatat().length;
  if (!$('#ringkas')) return;
  $('#ringkas').innerHTML = `<span class="hitung">Hadir <b>${h}</b> / ${n}</span> <span class="redup">· belum tercatat ${belum}</span>`;
  const ubah = perubahan().length;
  const baruMapel = MODE === 'mapel' && !sesiId;
  $('#simpan').textContent = ubah || baruMapel ? `Simpan${ubah ? ' (' + ubah + ')' : ''}` : 'Tersimpan ✓';
  $('#simpan').disabled = !ubah && !baruMapel;
  $('#sisaAlpa').disabled = !belum;
  if ($('#sisaHadir')) $('#sisaHadir').disabled = !belum;
  $('#daftar').innerHTML = siswa.map(s => {
    const x = status[s.id] || {}, adaWajah = wajah.some(w => w.id === s.id);
    const ket = x.st === 'H' && x.jam ? 'terscan ' + x.jam : (x.ket || (s.catatan || '') || (adaWajah ? '' : 'wajah belum terdaftar'));
    return `<li data-id="${s.id}"${sorot && sorot.includes(s.id) ? ' class="baru"' : ''}><div class="nm"><b>${esc(s.nama)}</b><small class="redup">${esc(ket)}</small></div>
      <span class="pilih-st">${['H', 'S', 'I', 'A'].map(v => `<input type="radio" id="r${s.id}${v}" name="r${s.id}" value="${v}"${x.st === v ? ' checked' : ''}><label for="r${s.id}${v}">${v}</label>`).join('')}</span></li>`;
  }).join('');
}

function kerangkaKamera(alatAtas) {
  $('#isi').innerHTML = `
<div class="alat">${alatAtas}<span class="redup" id="tglTampil">${tglIndo(tgl, true)}</span></div>
<div class="kamera" id="bingkai"><video id="video" playsinline muted></video><canvas id="lapis"></canvas><div id="kenal"></div></div>
<div class="alat"><button class="btn kecil" id="gantiKamera">↻ Kamera depan/belakang</button><button class="btn kecil" id="jeda">⏸ Jeda</button></div>
<p id="status" class="flash info">Menyiapkan kamera…</p>
<div class="alat" id="ringkas"></div>
<ul class="daftar" id="daftar"></ul>
<p class="redup" style="font-size:.85rem">Arahkan kamera ke wajah siswa. Siswa yang dikenali otomatis menjadi <b>H</b>. Siswa yang tidak ${MODE === 'harian' ? 'masuk' : 'ikut pelajaran'} ketuk <b>S</b>/<b>I</b>/<b>A</b>, atau gunakan tombol <b>Sisanya…</b> setelah semua yang hadir terscan.
${MODE === 'harian' ? 'Data tersimpan otomatis.' : 'Setelah disimpan pertama kali, perubahan berikutnya tersimpan otomatis.'}</p>`;
  $('#bawah').hidden = false;
  aturKembali();
  $('#daftar').onchange = (e) => {
    const li = e.target.closest('li'); if (!li) return; const id = li.dataset.id;
    status[id] = { st: e.target.value, jam: e.target.value === 'H' ? ((status[id] || {}).jam || jamKini()) : '', ket: (status[id] || {}).ket || '' };
    simpanLokal(); gambarDaftar();
  };
  $('#gantiKamera').onclick = async () => { arah = arah === 'user' ? 'environment' : 'user'; await nyalakan(); };
  $('#jeda').onclick = () => { jalan = !jalan; $('#jeda').textContent = jalan ? '⏸ Jeda' : '▶ Lanjut'; pesan(jalan ? 'Memindai…' : 'Dijeda. Ketuk Lanjut untuk memindai lagi.', jalan ? 'info' : 'err'); if (jalan) loop(); };
  nyalakan();
  if (!siapModel) muatModel(); else { jalan = true; loop(); }
}

// ---------- Mode HARIAN ----------
async function mulaiHarian() {
  const kelola = S.user.peran === 'admin' ? S.rombel : S.rombel.filter(r => S.user.wali.includes(r.id));
  if (!kelola.length) { $('#isi').innerHTML = `<div class="flash err">Absen Harian untuk wali kelas. Akun Anda belum ditetapkan sebagai wali kelas rombel mana pun.</div><p><a class="btn utama" href="${D}mapel/">Buka Absen Mapel</a></p>`; return; }
  const simpanRid = new URLSearchParams(location.search).get('rombel') || (() => { try { return localStorage.getItem('absenPagi_rombel'); } catch (e) { return ''; } })();
  rid = kelola.some(r => r.id === simpanRid) ? simpanRid : kelola[0].id;
  kerangkaKamera(`<select id="pilihRombel">${kelola.map(r => `<option value="${r.id}"${r.id === rid ? ' selected' : ''}>${esc(r.nama)}</option>`).join('')}</select>`);
  $('#pilihRombel').onchange = async (e) => { await simpanSekarang(true); rid = e.target.value; aturKembali(); try { localStorage.setItem('absenPagi_rombel', rid); } catch (er) {} await muatHarian(); };
  await muatHarian();
}
async function muatHarian() {
  pesan('Memuat data kelas…');
  const [h, w] = await Promise.all([Api.panggil('harian_get', { rombel_id: rid, tanggal: tgl }), Api.panggil('wajah_rombel', { rombel_id: rid }, { diam: true })]);
  pasangData(h.siswa.map(s => ({ id: s.id, nama: s.nama, st: s.st, jam: s.jam, ket: s.ket })), w);
  if (h.libur) pesan(h.libur + '. Absen tetap bisa dicatat, tetapi hari ini tidak dihitung di rekap.', 'err');
}

// ---------- Mode MAPEL ----------
async function mulaiMapel(daftarSaja) {
  $('#bawah').hidden = true; jalan = false; matikanKamera();
  $('#isi').innerHTML = '<div class="memuat">Memuat jadwal mengajar…</div>';
  const d = await Api.panggil('jadwal_saya', { tanggal: tgl });
  const pilihId = new URLSearchParams(location.search).get('j');
  const kini = jamKini();
  const tambah = (t, m) => { const [a, b] = t.split(':').map(Number); const x = a * 60 + b + m; return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
  const berlangsung = d.jadwal.filter(j => j.mulai && tambah(j.mulai, -10) <= kini && kini <= j.selesai);
  let pilih = daftarSaja ? null : pilihId ? d.jadwal.find(j => j.id === pilihId) : (berlangsung.length === 1 ? berlangsung[0] : null);
  if (pilihId) history.replaceState(null, '', location.pathname);
  if (pilih) return bukaJadwal(pilih).catch(galat);
  aturKembali();
  $('#isi').innerHTML = `<h2 style="margin:.4rem 0">Jadwal mengajar hari ini</h2><p class="redup">${tglIndo(tgl, true)}</p>
${d.libur ? `<div class="flash info">${esc(d.libur)}</div>` : ''}
${d.jadwal.length ? `<ul class="daftar pilih-jadwal">${d.jadwal.map(j => {
  const skrg = berlangsung.includes(j);
  return `<li data-j="${j.id}" style="cursor:pointer${skrg ? ';background:#eef8f3' : ''}"><div class="nm"><b>${esc(j.rombel)} · ${esc(j.mapel)}</b>
  <small class="redup">Jam ke ${esc(j.jam_ke)}${j.mulai ? ` (${esc(j.mulai)}–${esc(j.selesai)})` : ''}${skrg ? ' · <b>sedang berlangsung</b>' : ''}</small></div>
  ${j.sesi_id ? '<span class="label ok">✓ sudah</span>' : '<span class="btn kecil utama">📷 Absen</span>'}</li>`; }).join('')}</ul>`
    : '<div class="flash info">Tidak ada jadwal mengajar Anda hari ini.</div>'}
<details class="kartu" style="margin-top:1rem"><summary><b>Absen di luar jadwal</b> <span class="redup">(mis. menggantikan guru lain)</span></summary>
<form class="form" id="fLuar" style="margin-top:.6rem"><label>Kelas <select name="rombel" required><option value="">— pilih —</option>${S.rombel.map(r => `<option value="${r.id}">${esc(r.nama)}</option>`).join('')}</select></label>
<label>Mapel <select name="mapel" required><option value="">— pilih —</option>${S.mapel.map(m => `<option value="${m.id}">${esc(m.nama)}</option>`).join('')}</select></label>
<label>Jam ke <input name="jam_ke" placeholder="mis. 3-4" required></label><button class="btn utama">📷 Mulai absen</button></form></details>
<h2 style="margin:1.2rem 0 .4rem">Absen yang sudah masuk</h2><div id="riwayat"><div class="memuat">Memuat…</div></div>`;
  $$('[data-j]').forEach(li => li.onclick = () => bukaJadwal(d.jadwal.find(j => j.id === li.dataset.j)).catch(galat));
  $('#fLuar').onsubmit = (e) => { e.preventDefault(); const f = e.target;
    bukaJadwal({ rombel_id: f.rombel.value, mapel_id: f.mapel.value, jam_ke: f.jam_ke.value.trim(), rombel: f.rombel.selectedOptions[0].text, mapel: f.mapel.selectedOptions[0].text }).catch(galat); };
  Api.panggil('sesi_riwayat', {}, { diam: true }).then(rw => {
    if (!$('#riwayat')) return;
    $('#riwayat').innerHTML = rw.length ? `<ul class="daftar">${rw.slice(0, 20).map(x => `<li><div class="nm"><b>${esc(x.rombel)} · ${esc(x.mapel)}</b><small class="redup">${tglIndo(x.tanggal, true)} · jam ke ${esc(x.jam_ke)}</small></div>
      <span class="label ${x.tidak ? 'gagal' : 'ok'}">${x.tidak ? x.tidak + ' tidak hadir' : 'semua hadir'}</span></li>`).join('')}</ul>` : '<p class="redup">Belum ada absen mapel yang tersimpan.</p>';
  }).catch(() => { if ($('#riwayat')) $('#riwayat').innerHTML = ''; });
}
async function bukaJadwal(j) {
  jadwal = j; rid = j.rombel_id; sesiId = '';
  kerangkaKamera(`<button class="btn kecil" id="gantiJadwal">‹ Jadwal</button><b>${esc(j.rombel)} · ${esc(j.mapel)}</b><span class="redup">Jam ke ${esc(j.jam_ke)}</span>`);
  $('#gantiJadwal').onclick = async () => { await simpanSekarang(true); jadwal = null; siswa = []; mulaiMapel(true).catch(galat); };
  pesan('Memuat data kelas…');
  const [b, w] = await Promise.all([
    Api.panggil('sesi_buka', { tanggal: tgl, rombel_id: j.rombel_id, mapel_id: j.mapel_id, jam_ke: j.jam_ke }),
    Api.panggil('wajah_rombel', { rombel_id: j.rombel_id }, { diam: true }).catch(() => ({ siswa: [], ambang: 0.5 })),
  ]);
  sesiId = b.sesi ? b.sesi.id : '';
  aturKembali();
  // Pertemuan baru: siswa yang hadir di sekolah dibiarkan kosong (menunggu dipindai), yang S/I/A di absen harian ikut statusnya
  pasangData(b.siswa.map(s => sesiId ? { id: s.id, nama: s.nama, st: s.st, jam: '', ket: s.ket }
    : { id: s.id, nama: s.nama, st: s.st_harian && s.st_harian !== 'H' ? s.st_harian : '', jam: '', ket: '', catatan: s.st_harian ? (s.st_harian === 'H' ? '' : 'absen harian: ' + s.st_harian) : 'belum absen datang' }), w,
  !sesiId);
}

function galat(e) { if ($('#status')) pesan(e.message, 'err'); else $('#isi').innerHTML = `<div class="flash err">${esc(e.message)}</div><p><button class="btn" onclick="location.reload()">Coba lagi</button></p>`; }

// ---------- Data bersama ----------
function pasangData(list, w, semuaBaru) {
  cfg = w;
  siswa = list.map(s => ({ id: s.id, nama: s.nama, catatan: s.catatan || '' }));
  asal = {}; status = {};
  list.forEach(s => { asal[s.id] = semuaBaru ? { st: '', jam: '', ket: '' } : { st: s.st, jam: s.jam, ket: s.ket }; status[s.id] = { st: s.st, jam: s.jam, ket: s.ket }; });
  // pulihkan perubahan yang belum sempat tersimpan
  try { (JSON.parse(localStorage.getItem(kunciSimpan()) || '[]')).forEach(x => { if (status[x.id]) status[x.id] = { st: x.st, jam: x.jam, ket: x.ket }; }); } catch (e) {}
  const nama = {}; siswa.forEach(s => nama[s.id] = s.nama);
  wajah = w.siswa.map(x => ({ id: x.id, nama: nama[x.id], d: x.d.map(v => Float32Array.from(v)) }));
  gambarDaftar();
  pesan(siapModel ? `Siap. ${wajah.length} dari ${siswa.length} siswa punya data wajah. Arahkan kamera ke siswa.` : 'Memuat model pengenal wajah…', siapModel ? 'ok' : 'info');
}

// ---------- Kamera & pengenalan ----------
async function nyalakan() {
  try {
    $('#bingkai').classList.toggle('cermin', arah === 'user');
    await Wajah.nyalakanKamera($('#video'), arah); kameraNyala = true;
  } catch (e) { pesan('Kamera tidak bisa dibuka: ' + e.message + ' Status siswa tetap bisa diisi manual.', 'err'); }
}
function matikanKamera() { if (kameraNyala) { try { Wajah.matikan(); } catch (e) {} kameraNyala = false; } }
async function muatModel() {
  try {
    await Wajah.muatModel(['tiny'], t => { if (!siswa.length) return; pesan(t); });
    siapModel = true; jalan = true;
    if (siswa.length) pesan(`Siap. ${wajah.length} dari ${siswa.length} siswa punya data wajah. Arahkan kamera ke siswa.`, 'ok');
    loop();
  } catch (e) { pesan('Gagal memuat model pengenal wajah: ' + e.message, 'err'); }
}
function cocokkan(desk) {
  let terbaik = { j: 9, s: null }, kedua = 9;
  for (const s of wajah) {
    let m = 9; for (const d of s.d) { const j = Wajah.jarak(desk, d); if (j < m) m = j; }
    if (m < terbaik.j) { kedua = terbaik.j; terbaik = { j: m, s }; } else if (m < kedua) kedua = m;
  }
  if (!terbaik.s || terbaik.j > cfg.ambang) return null;
  if (kedua < cfg.ambang + 0.05 && kedua - terbaik.j < 0.04) return null;
  return terbaik.s;
}
let sibukDeteksi = false;
async function loop() {
  if (!jalan || sibukDeteksi) return;
  const video = $('#video');
  if (!video || !document.body.contains(video)) return;
  sibukDeteksi = true;
  try {
    if (video.readyState >= 2 && wajah.length) {
      const hasil = await Wajah.fa.detectAllFaces(video, new Wajah.fa.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.45 })).withFaceLandmarks().withFaceDescriptors();
      const kanvas = $('#lapis'); if (!kanvas) { sibukDeteksi = false; return; }
      const ctx = kanvas.getContext('2d');
      Wajah.gambarKotak(kanvas, video, null);
      const baru = [], terlihat = new Set();
      hasil.forEach(f => {
        const m = f.detection.box.width >= video.videoWidth * 0.08 ? cocokkan(f.descriptor) : null;
        if (m) {
          terlihat.add(m.id);
          hitungan[m.id] = (hitungan[m.id] || 0) + 1;
          if (hitungan[m.id] >= 2 && (status[m.id] || {}).st !== 'H') { status[m.id] = { st: 'H', jam: jamKini(), ket: '' }; baru.push(m.id); }
        }
        const w = kanvas.clientWidth, h = kanvas.clientHeight, sk = Math.max(w / video.videoWidth, h / video.videoHeight);
        const ox = (w - video.videoWidth * sk) / 2, oy = (h - video.videoHeight * sk) / 2, b = f.detection.box;
        ctx.strokeStyle = m ? '#3ddc97' : '#ffb020'; ctx.lineWidth = 3; ctx.strokeRect(b.x * sk + ox, b.y * sk + oy, b.width * sk, b.height * sk);
      });
      Object.keys(hitungan).forEach(id => { if (!terlihat.has(id)) delete hitungan[id]; });
      $('#kenal').innerHTML = [...terlihat].map(id => `<span>${esc((wajah.find(x => x.id === id) || {}).nama || '')}${(status[id] || {}).st === 'H' ? ' ✓' : ''}</span>`).join('');
      if (baru.length) { bunyi(); simpanLokal(); gambarDaftar(baru); pesan(baru.map(id => wajah.find(x => x.id === id).nama.split(' ')[0]).join(', ') + ' tercatat hadir.', 'ok'); }
    }
  } catch (e) { console.error(e); }
  sibukDeteksi = false;
  setTimeout(loop, 150);
}

// ---------- Simpan ----------
let menyimpan = false;
async function simpanSekarang(diam) {
  if (!siswa.length || menyimpan) return;
  const data = perubahan();
  if (MODE === 'mapel') {
    // absen mapel baru tersimpan bila semua siswa sudah punya status (yang kosong akan terbaca hadir oleh server)
    const belum = belumTercatat().length;
    if (belum) { if (!diam) pesan(`Masih ada ${belum} siswa belum tercatat. Tandai H/S/I/A, atau pakai tombol "Sisanya Hadir" / "Sisanya Alpa".`, 'err'); return; }
    if (!data.length && sesiId) return;
  } else if (!data.length) return;
  menyimpan = true;
  if (!diam) $('#simpan').textContent = 'Menyimpan…';
  try {
    if (MODE === 'harian') await Api.panggil('harian_simpan', { rombel_id: rid, tanggal: tgl, data }, { diam: true });
    else {
      const semua = siswa.map(s => ({ id: s.id, st: status[s.id].st, ket: status[s.id].ket || '' }));
      const r = await Api.panggil('sesi_simpan', sesiId ? { sesi_id: sesiId, tanggal: tgl, data: semua }
        : { tanggal: tgl, rombel_id: jadwal.rombel_id, mapel_id: jadwal.mapel_id, jam_ke: jadwal.jam_ke, data: semua }, { diam: true });
      sesiId = r.sesi_id; aturKembali();
    }
    siswa.forEach(s => asal[s.id] = Object.assign({}, status[s.id]));
    try { localStorage.removeItem(kunciSimpan()); } catch (e) {}
    if (!diam) pesan('Absensi tersimpan.', 'ok');
  } catch (e) { pesan('Belum tersimpan: ' + e.message + ' Data aman di HP, akan dicoba lagi.', 'err'); }
  menyimpan = false;
  gambarDaftar();
}
function sisanya(st) {
  const belum = belumTercatat();
  if (!belum.length || !confirm(`Tandai ${belum.length} siswa yang belum tercatat sebagai ${st === 'A' ? 'ALPA' : 'HADIR'}?\n\n${belum.map(s => '• ' + s.nama).join('\n')}`)) return;
  belum.forEach(s => status[s.id] = { st, jam: st === 'H' ? jamKini() : '', ket: '' });
  simpanLokal(); gambarDaftar(); simpanSekarang(false);
}
setInterval(() => simpanSekarang(true), 20000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') simpanSekarang(true); });

// ---------- Mulai ----------
async function mulaiHalaman() {
  $('#sekolah').textContent = S.sekolah || '';
  pasangKepala();
  tgl = hariIniLokal();
  if (MODE === 'harian') await mulaiHarian(); else await mulaiMapel();
}
window.App = { keLogin: (err) => tampilLogin(err) };
(async () => {
  $('#bawah').innerHTML = (MODE === 'mapel' ? '<button class="btn" id="sisaHadir">Sisanya Hadir</button>' : '') +
    '<button class="btn bahaya" id="sisaAlpa">Sisanya Alpa</button><button class="btn utama" id="simpan">Simpan</button>';
  $('#simpan').onclick = () => simpanSekarang(false);
  $('#sisaAlpa').onclick = () => sisanya('A');
  if ($('#sisaHadir')) $('#sisaHadir').onclick = () => sisanya('H');
  if ('serviceWorker' in navigator) navigator.serviceWorker.register(D + 'sw.js').catch(() => {});
  if (!Api.ambilToken()) return tampilLogin();
  try { S = await Api.panggil('awal'); await mulaiHalaman(); }
  catch (e) { if (Api.ambilToken()) $('#isi').innerHTML = `<div class="flash err">${esc(e.message)}</div><p><button class="btn" onclick="location.reload()">Coba lagi</button></p>`; }
})();
