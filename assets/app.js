// Aplikasi Absensi — halaman guru, wali kelas, dan admin.
const App = (() => {
  let S = null; // data dasar: user, sekolah, rombel, mapel, hari_ini
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const isAdmin = () => S && S.user.peran === 'admin';
  const rombelKelola = () => isAdmin() ? S.rombel : S.rombel.filter(r => S.user.wali.includes(r.id));
  const namaRombel = (id) => (S.rombel.find(r => r.id === String(id)) || {}).nama || '';
  const namaMapel = (id) => (S.mapel.find(m => m.id === String(id)) || {}).nama || '';
  const hariIni = () => S.hari_ini || hariIniLokal();

  // ---------- Pesan & bantuan tampilan ----------
  let timerPesan;
  function pesan(t, jenis = 'ok') {
    let el = $('#pesan');
    if (!el) { el = document.createElement('div'); el.id = 'pesan'; document.body.appendChild(el); }
    el.className = 'flash ' + jenis; el.textContent = t; el.hidden = false;
    clearTimeout(timerPesan); timerPesan = setTimeout(() => el.hidden = true, jenis === 'err' ? 9000 : 4500);
  }
  const memuat = (t = 'Memuat data…') => `<div class="memuat">${esc(t)}</div>`;
  const opsiRombel = (list, pilih, awal) => (awal ? `<option value="${esc(awal[0])}">${esc(awal[1])}</option>` : '') +
    list.map(r => `<option value="${esc(r.id)}"${String(pilih) === r.id ? ' selected' : ''}>${esc(r.nama)}</option>`).join('');
  const opsiMapel = (pilih) => '<option value="">— pilih —</option>' + S.mapel.map(m => `<option value="${esc(m.id)}"${String(pilih) === m.id ? ' selected' : ''}>${esc(m.nama)}</option>`).join('');
  const pilihSt = (nama, nilai, daftar = ['H', 'S', 'I', 'A'], kosong = false) =>
    `<span class="pilih-st">${(kosong ? [''] : []).concat(daftar).map(v => { const id = nama.replace(/\W/g, '_') + v; return `<input type="radio" id="${id}" name="${nama}" value="${v}"${(nilai || '') === v ? ' checked' : ''}><label for="${id}">${v || '—'}</label>`; }).join('')}</span>`;
  const bar = (pct) => `<div class="bar" title="${pct}%"><i style="width:${pct}%"></i></div>`;
  const pergi = (h) => { if (location.hash === h) route(); else location.hash = h; };
  async function aksi(tombol, fn) {
    if (tombol) tombol.disabled = true;
    try { return await fn(); } catch (e) { pesan(e.message, 'err'); } finally { if (tombol) tombol.disabled = false; }
  }
  function urlKiosk(token) { return new URL('kiosk.html?t=' + encodeURIComponent(token), location.href).href; }
  function semesterIni() { const t = hariIni(); const b = +t.slice(5, 7); return { dari: t.slice(0, 4) + (b >= 7 ? '-07-01' : '-01-01'), sampai: t }; }

  const skripDimuat = {};
  function muatSkrip(src) {
    return skripDimuat[src] = skripDimuat[src] || new Promise((ok, gagal) => {
      const el = document.createElement('script'); el.src = src;
      el.onload = ok; el.onerror = () => { delete skripDimuat[src]; gagal(new Error('Gagal memuat ' + src + '. Periksa internet.')); };
      document.head.appendChild(el);
    });
  }
  async function unduhExcel(namaFile, sheets, atas = {}) {
    await muatSkrip('assets/xlsx.full.min.js');
    const wb = XLSX.utils.book_new();
    const dipakai = {};
    Object.keys(sheets).forEach(n => {
      let nm = String(n).replace(/[\[\]\*\?\/\\:]/g, '-').slice(0, 31) || 'Sheet';
      while (dipakai[nm]) nm = nm.slice(0, 28) + '-' + Object.keys(dipakai).length;
      dipakai[nm] = 1;
      const judul = (atas[n] || []).map(t => [t]);
      const ws = XLSX.utils.aoa_to_sheet(judul.concat(judul.length ? [[]] : [], sheets[n]));
      const lebar = []; sheets[n].forEach(r => r.forEach((v, i) => lebar[i] = Math.max(lebar[i] || 6, Math.min(40, String(v ?? '').length + 2))));
      ws['!cols'] = lebar.map(w => ({ wch: w }));
      XLSX.utils.book_append_sheet(wb, ws, nm);
    });
    XLSX.writeFile(wb, namaFile.replace(/[^\w.\-]+/g, '_'));
  }
  // Untuk tombol "Unduh": tampilkan pesan bila gagal (mis. pustaka Excel tidak termuat), jangan diam saja.
  const unduh = (...a) => unduhExcel(...a).catch(e => pesan(e.message, 'err'));

  // ---------- Kerangka halaman ----------
  function menuItems() {
    const wali = isAdmin() || S.user.wali.length > 0;
    const m = [['dasbor', 'Dasbor'], ['absen-mapel', 'Absen Mapel']];
    if (wali) m.push(['harian', 'Absensi Harian'], ['rekap', 'Rekap Harian']);
    m.push(['rekap-mapel', 'Rekap Mapel']);
    if (wali) m.push(['bolos', 'Laporan Bolos'], ['siswa', 'Siswa'], ['wajah', 'Data Wajah']);
    if (isAdmin()) m.push(['jadwal', 'Jadwal'], ['rombel', 'Rombel'], ['mapel', 'Mapel'], ['pengguna', 'Guru & Akun'], ['libur', 'Hari Libur'], ['wa', 'Pesan WA'], ['pengaturan', 'Pengaturan']);
    return m;
  }
  function kerangka(nama, judul) {
    const tetap = [$('#pesan'), $('#sibuk')].filter(Boolean); // pesan & tanda sibuk jangan ikut terhapus
    document.body.className = '';
    document.body.innerHTML = `
<header class="atas"><div class="atas-isi">
  <a class="merek" href="#/dasbor">Absensi <span>${esc(S.sekolah)}</span></a>
  <div class="akun"><a href="#/akun">${esc(S.user.nama)}</a> · <a href="#" id="keluar">Keluar</a></div></div>
  <nav class="menu">${menuItems().map(([h, t]) => `<a href="${h[0] === '@' ? h.slice(1) : '#/' + h}"${h === nama ? ' class="aktif"' : ''}>${t}</a>`).join('')}</nav>
</header>
<main class="isi"><h1>${esc(judul)}</h1><div id="halaman">${memuat()}</div></main>`;
    tetap.forEach(x => document.body.appendChild(x));
    $('#keluar').onclick = (e) => { e.preventDefault(); Api.panggil('logout', {}, { diam: true }).catch(() => {}); Api.simpanToken(''); keLogin(); };
    const a = $('.menu .aktif'); if (a) a.scrollIntoView({ inline: 'center', block: 'nearest' });
    return $('#halaman');
  }

  function keLogin(err) {
    S = null;
    document.title = 'Masuk · Absensi';
    document.body.className = 'halaman-login';
    document.body.innerHTML = `<div class="kotak-login">
      <div class="logo-teks">Absensi Siswa</div><div class="sub">Masuk dengan akun guru/admin</div>
      ${err ? `<div class="flash err">${esc(err)}</div>` : ''}
      <form class="form" id="fLogin">
        <label>Username <input name="username" required autofocus autocomplete="username"></label>
        <label>Password <input name="password" type="password" required autocomplete="current-password"></label>
        <button class="btn utama penuh">Masuk</button>
      </form></div>`;
    $('#fLogin').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target, b = $('button', f);
      b.disabled = true; b.textContent = 'Memeriksa…';
      try {
        const r = await Api.panggil('login', { username: f.username.value, password: f.password.value });
        Api.simpanToken(r.token);
        S = r;
        if (arahkanGuru()) return;
        if (new URLSearchParams(location.search).get('lanjut') === 'wali') { location.href = 'harian/'; return; }
        if (!location.hash || location.hash === '#/') location.hash = '#/dasbor'; else route();
      } catch (er) { keLogin(er.message); }
    };
  }

  async function route() {
    if (!S) return;
    if (typeof Wajah !== 'undefined') Wajah.matikan();
    const [nama, qs] = (location.hash.replace(/^#\/?/, '') || 'dasbor').split('?');
    const p = Object.fromEntries(new URLSearchParams(qs || ''));
    const hal = HAL[nama] || HAL.dasbor;
    const el = kerangka(nama, hal.judul);
    document.title = hal.judul + ' · Absensi';
    try { await hal.f(el, p); }
    catch (e) { el.innerHTML = `<div class="flash err">${esc(e.message)}</div>`; }
  }


  // ---------- Jadwal mengajar ----------
  const HARI_NAMA = ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
  const jamTeks = (j) => `Jam ke ${esc(j.jam_ke)}${j.mulai ? ` <small class="redup">(${esc(j.mulai)}–${esc(j.selesai)})</small>` : ''}`;
  function urlAbsenJadwal(j, tgl) {
    return j.sesi_id ? `#/absen-mapel?sesi=${j.sesi_id}&tanggal=${tgl}`
      : `#/absen-mapel?tanggal=${tgl}&rombel=${j.rombel_id}&mapel=${j.mapel_id}&jam_ke=${encodeURIComponent(j.jam_ke)}&buka=1`;
  }
  async function isiJadwalSaya(wadah, tgl, judulKosong) {
    const d = await Api.panggil('jadwal_saya', { tanggal: tgl }, { diam: true });
    if (!d.jadwal.length) { wadah.innerHTML = `<p class="redup">${judulKosong || 'Tidak ada jadwal mengajar pada ' + tglIndo(tgl, true) + '.'}</p>`; return d; }
    const kini = new Date().toTimeString().slice(0, 5);
    wadah.innerHTML = `${d.libur ? `<div class="flash info">${esc(d.libur)}</div>` : ''}<div class="tabel-wrap"><table><thead><tr><th>Jam</th><th>Kelas</th><th>Mapel</th><th>Status</th><th></th></tr></thead><tbody>
${d.jadwal.map(j => {
  const berlangsung = tgl === hariIni() && j.mulai && j.mulai <= kini && kini <= j.selesai;
  return `<tr${berlangsung ? ' style="background:#eef8f3"' : ''}><td>${jamTeks(j)}${berlangsung ? ' <span class="label ok">sekarang</span>' : ''}</td><td><b>${esc(j.rombel)}</b></td><td>${esc(j.mapel)}</td>
  <td>${j.sesi_id ? `<span class="label ok">✓ sudah diabsen</span>${j.tidak ? ` <small>${j.tidak} tidak hadir</small>` : ''}` : '<span class="label gagal">belum</span>'}</td>
  <td style="white-space:nowrap">${tgl === hariIni() ? `<a class="btn kecil utama" href="mapel/?j=${j.id}" title="Absen dengan kamera">📷</a> ` : ''}<a class="btn kecil${j.sesi_id || tgl === hariIni() ? '' : ' utama'}" href="${urlAbsenJadwal(j, tgl)}">${j.sesi_id ? 'Buka' : 'Absen'}</a></td></tr>`; }).join('')}</tbody></table></div>`;
    return d;
  }

  // =====================================================================
  // HALAMAN
  // =====================================================================
  const HAL = {};

  // ---------- Dasbor ----------
  HAL.dasbor = { judul: 'Dasbor', f: async (el, p) => {
    const tgl = p.tanggal || hariIni();
    const d = await Api.panggil('dasbor', { tanggal: tgl });
    const j = { total: 0, H: 0, T: 0, S: 0, I: 0, A: 0, belum: 0 };
    d.rombel.forEach(r => Object.keys(j).forEach(k => j[k] += r[k] || 0));
    const urlApp = (m) => new URL(m + '/', location.href).href;
    el.innerHTML = `<details class="kartu"><summary><b>📱 Pasang aplikasi absen di HP</b> <span class="redup">— ikon Absen Harian &amp; Absen Mapel yang langsung membuka kamera</span></summary>
<p>Buka alamat berikut di <b>Chrome HP</b>, login sekali, lalu ketuk <b>⋮ → Tambahkan ke layar utama / Instal aplikasi</b>. Ikon akan muncul di HP seperti aplikasi biasa.</p>
<div class="baris"><a class="btn utama" href="harian/">📷 Absen Harian</a><span class="redup">untuk wali kelas:</span><input readonly value="${esc(urlApp('harian'))}" onclick="this.select()" style="flex:1;min-width:14rem"></div>
<div class="baris"><a class="btn" style="background:#1d4f91;color:#fff;border-color:#1d4f91" href="mapel/">📷 Absen Mapel</a><span class="redup">untuk guru mapel:</span><input readonly value="${esc(urlApp('mapel'))}" onclick="this.select()" style="flex:1;min-width:14rem"></div></details>
<form class="baris" id="fTgl"><label>Tanggal <input type="date" name="tanggal" value="${tgl}"></label>
  <span class="redup">${tglIndo(tgl, true)}${d.libur ? ' · ' + esc(d.libur) : ''}</span></form>
${d.rombel.length ? `<div class="grid">
  <div class="angka"><b>${j.total}</b><span>Siswa aktif${isAdmin() ? '' : ' (kelas Anda)'}</span></div>
  <div class="angka H"><b>${j.H}</b><span>Hadir</span></div><div class="angka T"><b>${j.T}</b><span>Terlambat</span></div>
  <div class="angka S"><b>${j.S}</b><span>Sakit</span></div><div class="angka I"><b>${j.I}</b><span>Izin</span></div>
  <div class="angka A"><b>${j.A}</b><span>Alpa</span></div><div class="angka"><b>${j.belum}</b><span>Belum tercatat</span></div></div>
<div class="tabel-wrap"><table><thead><tr><th>Rombel</th><th class="num">Siswa</th><th class="num">Hadir</th><th class="num">Terlambat</th><th class="num">S</th><th class="num">I</th><th class="num">A</th><th class="num">Belum</th><th>Kehadiran</th><th class="num">Wajah</th><th></th></tr></thead><tbody>
${d.rombel.map(r => `<tr><td><b>${esc(r.nama)}</b></td><td class="num">${r.total}</td><td class="num">${r.H}</td><td class="num">${r.T}</td><td class="num">${r.S}</td><td class="num">${r.I}</td><td class="num">${r.A}</td><td class="num">${r.belum}</td>
  <td>${bar(r.total ? Math.round(100 * r.H / r.total) : 0)}</td><td class="num">${r.berwajah}/${r.total}</td><td><a class="btn kecil" href="#/harian?rombel=${r.id}&tanggal=${tgl}">Lihat</a></td></tr>`).join('')}
</tbody></table></div>` : (isAdmin() ? '<div class="flash info">Belum ada siswa. Mulai dari menu <b>Siswa → Impor siswa</b>.</div>' : '')}
<h2>Jadwal mengajar saya hari ini</h2><div id="jadwalSaya">${memuat()}</div>
${d.kiosk_token ? `<h2>Kiosk tablet</h2><div class="kartu"><p>Buka alamat ini di tablet absensi (Chrome → ⋮ → Tambahkan ke layar utama):</p>
<p><input readonly style="width:100%" value="${esc(urlKiosk(d.kiosk_token))}" onclick="this.select()"></p></div>` : ''}`;
    $('#fTgl input').onchange = (e) => pergi('#/dasbor?tanggal=' + e.target.value);
    isiJadwalSaya($('#jadwalSaya'), hariIni(), 'Tidak ada jadwal mengajar hari ini. <a href="#/absen-mapel">Buka Absen Mapel</a>').catch(e => $('#jadwalSaya').innerHTML = `<p class="redup">${esc(e.message)}</p>`);
  } };

  // ---------- Absensi harian (wali kelas) ----------
  HAL.harian = { judul: 'Absensi Harian', f: async (el, p) => {
    const kelola = rombelKelola();
    if (!kelola.length) throw new Error('Menu ini untuk wali kelas dan admin.');
    const rid = kelola.some(r => r.id === p.rombel) ? p.rombel : kelola[0].id;
    const tgl = p.tanggal || hariIni();
    const d = await Api.panggil('harian_get', { rombel_id: rid, tanggal: tgl });
    const belum = d.siswa.filter(s => !s.st).length;
    el.innerHTML = `
<form class="baris" id="fPilih"><label>Rombel <select name="rombel">${opsiRombel(kelola, rid)}</select></label>
  <label>Tanggal <input type="date" name="tanggal" value="${tgl}" max="${hariIni()}"></label><span class="redup">${tglIndo(tgl, true)}</span>
  ${tgl === hariIni() && !d.libur ? `<a class="btn utama" href="harian/?rombel=${rid}" style="margin-left:auto">📷 Absen dengan kamera</a>` : ''}</form>
${d.libur ? `<div class="flash info">${esc(d.libur)}. Absensi pada hari ini tidak dihitung di rekap.</div>` : ''}
<p class="redup">Siswa yang absen lewat wajah otomatis tercatat <b>H</b> beserta jam datangnya. Di sini wali kelas mengisi Sakit/Izin/Alpa atau mengoreksi. Pilih <b>—</b> untuk menghapus catatan.</p>
${belum && tgl <= hariIni() ? `<div class="kartu" style="display:flex;flex-wrap:wrap;gap:.6rem;align-items:center"><span><b>${belum}</b> siswa belum tercatat.</span>
  <button class="btn utama" data-massal="H">Tandai semua Hadir</button><button class="btn bahaya" data-massal="A">Tandai semua Alpa</button>
  <small class="redup">Tips: isi dulu S/I lalu Simpan, baru klik salah satu tombol ini untuk sisanya.</small></div>` : ''}
<form id="fHarian"><div class="tabel-wrap"><table><thead><tr><th>No</th><th></th><th>Nama</th><th>Status</th><th>Jam datang</th><th>Keterangan</th></tr></thead><tbody>
${d.siswa.map((s, i) => `<tr data-id="${s.id}"><td>${i + 1}</td><td>${s.foto ? `<img class="foto-mini" src="${esc(s.foto)}" alt="">` : '<span class="foto-mini"></span>'}</td>
  <td>${esc(s.nama)}<br><small>${s.st ? (s.jam && s.st === 'H' ? 'datang ' + esc(s.jam) : 'tercatat') : 'belum tercatat'}</small></td>
  <td>${pilihSt('st' + s.id, s.st, ['H', 'S', 'I', 'A'], true)}</td>
  <td><input type="time" name="jam" value="${esc(s.jam)}" style="width:7.5rem"> ${s.st === 'H' && s.telat > 0 ? `<span class="label telat">telat ${s.telat} mnt</span>` : ''}</td>
  <td><input name="ket" value="${esc(s.ket)}" placeholder="mis. surat dokter"></td></tr>`).join('')}
</tbody></table></div>${d.siswa.length ? '<button class="btn utama">Simpan absensi</button>' : '<p class="redup">Rombel ini belum punya siswa aktif.</p>'}</form>`;
    const f = $('#fPilih');
    f.onchange = () => pergi(`#/harian?rombel=${f.rombel.value}&tanggal=${f.tanggal.value}`);
    $('#fHarian').onsubmit = (e) => { e.preventDefault(); aksi($('button', e.target), async () => {
      const data = $$('tr[data-id]', e.target).map(tr => ({ id: tr.dataset.id, st: ($('input[type=radio]:checked', tr) || {}).value || '', jam: $('[name=jam]', tr).value, ket: $('[name=ket]', tr).value }));
      const asal = Object.fromEntries(d.siswa.map(s => [s.id, s]));
      const ubah = data.filter(x => x.st !== asal[x.id].st || x.ket !== asal[x.id].ket || (x.st === 'H' && x.jam !== asal[x.id].jam));
      if (!ubah.length) return pesan('Tidak ada perubahan.', 'info');
      const r = await Api.panggil('harian_simpan', { rombel_id: rid, tanggal: tgl, data: ubah });
      pesan(r.pesan); route();
    }); };
    $$('[data-massal]').forEach(b => b.onclick = () => {
      const st = b.dataset.massal;
      if (!confirm(`Tandai ${belum} siswa yang belum tercatat sebagai ${st === 'H' ? 'HADIR' : 'ALPA'}?`)) return;
      aksi(b, async () => { const r = await Api.panggil('harian_simpan', { rombel_id: rid, tanggal: tgl, massal: st }); pesan(r.pesan); route(); });
    });
  } };

  // ---------- Absensi mapel ----------
  HAL['absen-mapel'] = { judul: 'Absensi Mata Pelajaran', f: async (el, p) => {
    let tgl = p.tanggal || hariIni(), rid = p.rombel || '', mid = p.mapel || '', jam = p.jam_ke || '';
    const buka = p.sesi || (rid && mid && p.buka);
    let d = null;
    if (buka) {
      d = await Api.panggil('sesi_buka', p.sesi ? { sesi_id: p.sesi, tanggal: tgl } : { tanggal: tgl, rombel_id: rid, mapel_id: mid, jam_ke: jam });
      if (d.sesi) { tgl = d.sesi.tanggal; rid = d.sesi.rombel_id; mid = d.sesi.mapel_id; jam = d.sesi.jam_ke; }
    }
    const kunci = d && d.sesi ? ' disabled' : '';
    const tglJadwal = p.tgl_jadwal || hariIni();
    el.innerHTML = `${!d ? `<div class="kartu"><div class="baris" style="margin-bottom:.6rem"><b style="font-size:1.05rem">Jadwal mengajar saya</b>
  <label>Tanggal <input type="date" id="tglJadwal" value="${tglJadwal}" max="${hariIni()}"></label></div><div id="jadwalSaya">${memuat()}</div></div>
<details${p.manual ? ' open' : ''}><summary class="redup" style="margin-bottom:.6rem">Absen di luar jadwal (mis. menggantikan guru lain)</summary>` : `<p><a class="btn kecil" href="#/absen-mapel">‹ Kembali ke jadwal</a></p>`}
<form class="baris" id="fSesi">
  <label>Tanggal <input type="date" name="tanggal" value="${tgl}" max="${hariIni()}"${kunci}></label>
  <label>Rombel <select name="rombel" required${kunci}>${opsiRombel(S.rombel, rid, ['', '— pilih —'])}</select></label>
  <label>Mapel <select name="mapel" required${kunci}>${opsiMapel(mid)}</select></label>
  <label>Jam ke <input name="jam_ke" value="${esc(jam)}" placeholder="mis. 1-2" size="6"${kunci}></label>
  ${d && d.sesi ? '' : '<button class="btn utama">Buka daftar siswa</button>'}
</form>${!d ? '</details>' : ''}
${d ? `<p class="redup">Status awal mengikuti absen datang hari itu: siswa yang belum absen datang ditandai <b>A</b>. Ubah hanya siswa yang tidak mengikuti pelajaran (mis. <b>I</b> + keterangan "kegiatan OSIS"), lalu simpan.</p>
<form id="fMapel"><div class="tabel-wrap"><table><thead><tr><th>No</th><th>Nama</th><th>Absen datang</th><th>Status di mapel</th><th>Keterangan</th></tr></thead><tbody>
${d.siswa.map((s, i) => `<tr data-id="${s.id}"><td>${i + 1}</td><td>${esc(s.nama)}</td>
  <td>${s.st_harian ? `<span class="st ${s.st_harian}">${s.st_harian}</span>${s.st_harian === 'H' && s.telat > 0 ? ' <span class="label telat">telat</span>' : ''}` : '<span class="st kosong">–</span>'}</td>
  <td>${pilihSt('m' + s.id, s.st)}</td><td><input name="ket" value="${esc(s.ket)}"></td></tr>`).join('')}
</tbody></table></div>
${d.siswa.length ? '<button class="btn utama">Simpan absensi mapel</button>' : '<p class="redup">Rombel ini belum punya siswa aktif.</p>'}
${d.sesi ? ' <button type="button" class="btn bahaya kecil" id="hapusSesi">Hapus pertemuan ini</button>' : ''}</form>` : ''}
<h2>Riwayat absensi mapel saya</h2><div id="riwayat">${memuat()}</div>`;
    const f = $('#fSesi');
    f.onsubmit = (e) => { e.preventDefault(); pergi(`#/absen-mapel?tanggal=${f.tanggal.value}&rombel=${f.rombel.value}&mapel=${f.mapel.value}&jam_ke=${encodeURIComponent(f.jam_ke.value.trim())}&buka=1`); };
    if (d) {
      $('#fMapel').onsubmit = (e) => { e.preventDefault(); aksi($('button', e.target), async () => {
        const data = $$('tr[data-id]', e.target).map(tr => ({ id: tr.dataset.id, st: ($('input[type=radio]:checked', tr) || {}).value || '', ket: $('[name=ket]', tr).value }));
        const kosong = data.filter(x => !x.st).length;
        if (kosong) throw new Error(`${kosong} siswa belum dipilih statusnya (H/S/I/A). Lengkapi dulu lalu simpan.`);
        const r = await Api.panggil('sesi_simpan', d.sesi ? { sesi_id: d.sesi.id, tanggal: tgl, data } : { tanggal: tgl, rombel_id: rid, mapel_id: mid, jam_ke: jam, data });
        pesan(r.pesan); pergi(`#/absen-mapel?sesi=${r.sesi_id}&tanggal=${tgl}`);
      }); };
      const hs = $('#hapusSesi');
      if (hs) hs.onclick = () => { if (confirm('Hapus absensi mapel pertemuan ini?')) aksi(hs, async () => { pesan((await Api.panggil('sesi_hapus', { sesi_id: d.sesi.id, tanggal: tgl })).pesan); pergi('#/absen-mapel'); }); };
    }
    if (!d) {
      $('#tglJadwal').onchange = (e) => pergi('#/absen-mapel?tgl_jadwal=' + e.target.value);
      isiJadwalSaya($('#jadwalSaya'), tglJadwal).catch(e => $('#jadwalSaya').innerHTML = `<p class="redup">${esc(e.message)}</p>`);
    }
    const rw = await Api.panggil('sesi_riwayat', {}, { diam: true });
    $('#riwayat').innerHTML = `<div class="tabel-wrap"><table><thead><tr><th>Tanggal</th><th>Jam ke</th><th>Rombel</th><th>Mapel</th><th class="num">Tidak hadir</th><th></th></tr></thead><tbody>
${rw.map(s => `<tr><td>${tglIndo(s.tanggal, true)}</td><td>${esc(s.jam_ke)}</td><td>${esc(s.rombel)}</td><td>${esc(s.mapel)}</td><td class="num">${s.tidak}</td><td><a class="btn kecil" href="#/absen-mapel?sesi=${s.id}&tanggal=${s.tanggal}">Buka</a></td></tr>`).join('') || '<tr><td colspan="6" class="redup">Belum ada.</td></tr>'}</tbody></table></div>`;
  } };

  // ---------- Rekap harian ----------
  HAL.rekap = { judul: 'Rekap Absensi Harian', f: async (el, p) => {
    const kelola = rombelKelola();
    if (!kelola.length) throw new Error('Menu ini untuk wali kelas dan admin.');
    const smt = semesterIni();
    const rid = p.rombel === 'semua' && isAdmin() ? 'semua' : (kelola.some(r => r.id === p.rombel) ? p.rombel : kelola[0].id);
    const dari = p.dari || smt.dari, sampai = p.sampai || smt.sampai, tampil = p.tampilan === 'harian' ? 'harian' : 'ringkas';
    el.innerHTML = `
<form class="baris" id="fRekap"><label>Rombel <select name="rombel">${opsiRombel(kelola, rid, isAdmin() ? ['semua', 'Semua rombel'] : null)}</select></label>
  <label>Dari <input type="date" name="dari" value="${dari}"></label><label>Sampai <input type="date" name="sampai" value="${sampai}"></label>
  <label>Tampilan <select name="tampilan"><option value="ringkas">Ringkasan</option><option value="harian"${tampil === 'harian' ? ' selected' : ''}>Per tanggal</option></select></label>
  <button class="btn">Tampilkan</button> <button type="button" class="btn utama" id="xls" disabled>Unduh Excel</button> <button type="button" class="btn" onclick="print()">Cetak</button></form>
<div id="hasil">${memuat()}</div>`;
    const f = $('#fRekap');
    f.onsubmit = (e) => { e.preventDefault(); pergi(`#/rekap?rombel=${f.rombel.value}&dari=${f.dari.value}&sampai=${f.sampai.value}&tampilan=${f.tampilan.value}`); };
    const d = await Api.panggil('rekap_harian', { rombel_id: rid, dari, sampai });
    const E = d.efektif;
    const tabel = (rb) => tampil === 'harian'
      ? `<thead><tr><th>No</th><th>Nama</th>${E.map(t => `<th class="num" title="${tglIndo(t, true)}">${t.slice(8)}/${t.slice(5, 7)}</th>`).join('')}<th class="num">H</th><th class="num">T</th><th class="num">S</th><th class="num">I</th><th class="num">A</th></tr></thead><tbody>
        ${rb.siswa.map((s, i) => `<tr><td>${i + 1}</td><td style="white-space:nowrap">${esc(s.nama)}</td>${E.map(t => { const v = s.hari[t]; return `<td class="num"><span class="st ${v || 'A'}">${v || '·'}</span></td>`; }).join('')}
        <td class="num">${s.H}</td><td class="num">${s.T}</td><td class="num">${s.S}</td><td class="num">${s.I}</td><td class="num">${s.A + s.kosong}</td></tr>`).join('')}</tbody>`
      : `<thead><tr><th>No</th><th>NISN</th><th>Nama</th><th class="num">Hadir</th><th class="num">Terlambat</th><th class="num">Sakit</th><th class="num">Izin</th><th class="num">Alpa</th><th>% Hadir</th></tr></thead><tbody>
        ${rb.siswa.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.nisn)}</td><td>${esc(s.nama)}</td><td class="num">${s.H}</td><td class="num">${s.T ? `${s.T}× <small>(${s.menit} mnt)</small>` : 0}</td>
        <td class="num">${s.S}</td><td class="num">${s.I}</td><td class="num">${s.A + s.kosong}${s.kosong ? ` <small>(${s.kosong} tanpa catatan)</small>` : ''}</td><td>${bar(s.pct)} <small>${s.pct}%</small></td></tr>`).join('')}</tbody>`;
    $('#hasil').innerHTML = `<p class="redup">${tglIndo(dari)} s.d. ${tglIndo(sampai)} · <b>${E.length}</b> hari efektif (hari yang ada catatan absensi, di luar libur). Kolom Alpa sudah termasuk hari tanpa catatan; angka ini yang dipakai untuk rapor.</p>` +
      d.rombel.map(rb => `${d.rombel.length > 1 ? `<h2>${esc(rb.nama)}</h2>` : ''}<div class="tabel-wrap"><table>${tabel(rb)}</table></div>${rb.siswa.length ? '' : '<p class="redup">Belum ada siswa aktif.</p>'}`).join('');
    const x = $('#xls'); x.disabled = false;
    x.onclick = () => {
      const sh = {}, atas = {};
      d.rombel.forEach(rb => {
        sh[rb.nama] = tampil === 'harian'
          ? [['No', 'NISN', 'Nama'].concat(E.map(t => t.slice(8) + '/' + t.slice(5, 7)), ['H', 'T', 'S', 'I', 'A'])].concat(rb.siswa.map((s, i) => [i + 1, s.nisn, s.nama].concat(E.map(t => s.hari[t] || 'A'), [s.H, s.T, s.S, s.I, s.A + s.kosong])))
          : [['No', 'NISN', 'NIS', 'Nama', 'L/P', 'Hadir', 'Terlambat (kali)', 'Total menit terlambat', 'Sakit', 'Izin', 'Alpa', '% Hadir']].concat(rb.siswa.map((s, i) => [i + 1, s.nisn, s.nis, s.nama, s.jk, s.H, s.T, s.menit, s.S, s.I, s.A + s.kosong, s.pct]));
        atas[rb.nama] = ['Rekap Absensi Harian ' + S.sekolah, 'Rombel: ' + rb.nama, `Periode: ${tglIndo(dari)} s.d. ${tglIndo(sampai)} (${E.length} hari efektif)`, 'Alpa termasuk hari tanpa catatan absensi.'];
      });
      aksi(x, () => unduhExcel(`rekap-harian-${rid === 'semua' ? 'semua' : namaRombel(rid)}-${dari}-${sampai}.xlsx`, sh, atas));
    };
  } };

  // ---------- Rekap mapel ----------
  HAL['rekap-mapel'] = { judul: 'Rekap Absensi Mapel', f: async (el, p) => {
    const smt = semesterIni();
    const dari = p.dari || smt.dari, sampai = p.sampai || smt.sampai, tampil = p.tampilan === 'pertemuan' ? 'pertemuan' : 'ringkas';
    const d = await Api.panggil('rekap_mapel', { rombel_id: p.rombel, mapel_id: p.mapel, dari, sampai });
    if (!d.pilihan.length) { el.innerHTML = `<div class="flash info">Belum ada absensi mapel${isAdmin() ? '' : ' yang Anda isi'} pada ${tglIndo(dari)} s.d. ${tglIndo(sampai)}. Isi dulu di menu <a href="#/absen-mapel">Absen Mapel</a>.</div>`; return; }
    const rombelUnik = [...new Map(d.pilihan.map(x => [x.rombel_id, { id: x.rombel_id, nama: x.rombel }])).values()];
    const mapelRombel = d.pilihan.filter(x => x.rombel_id === d.rombel_id);
    el.innerHTML = `
<form class="baris" id="fRm"><label>Rombel <select name="rombel">${opsiRombel(rombelUnik, d.rombel_id)}</select></label>
  <label>Mapel <select name="mapel">${mapelRombel.map(x => `<option value="${x.mapel_id}"${x.mapel_id === d.mapel_id ? ' selected' : ''}>${esc(x.mapel)}</option>`).join('')}</select></label>
  <label>Dari <input type="date" name="dari" value="${dari}"></label><label>Sampai <input type="date" name="sampai" value="${sampai}"></label>
  <label>Tampilan <select name="tampilan"><option value="ringkas">Ringkasan</option><option value="pertemuan"${tampil === 'pertemuan' ? ' selected' : ''}>Per pertemuan</option></select></label>
  <button class="btn">Tampilkan</button> <button type="button" class="btn utama" id="xls">Unduh Excel</button></form>
<p class="redup">${esc(namaMapel(d.mapel_id))} · ${esc(namaRombel(d.rombel_id))} · <b>${d.sesi.length}</b> pertemuan</p>
<div class="tabel-wrap"><table>${tampil === 'pertemuan'
  ? `<thead><tr><th>No</th><th>Nama</th>${d.sesi.map(x => `<th class="num" title="${esc(tglIndo(x.tanggal, true) + ' · ' + x.guru)}">${x.tanggal.slice(8)}/${x.tanggal.slice(5, 7)}${x.jam_ke ? `<br><small>j${esc(x.jam_ke)}</small>` : ''}</th>`).join('')}<th class="num">H</th><th class="num">S</th><th class="num">I</th><th class="num">A</th></tr></thead><tbody>
    ${d.siswa.map((s, i) => `<tr><td>${i + 1}</td><td style="white-space:nowrap">${esc(s.nama)}</td>${s.per.map(v => `<td class="num"><span class="st ${v}">${v}</span></td>`).join('')}<td class="num">${s.H}</td><td class="num">${s.S}</td><td class="num">${s.I}</td><td class="num">${s.A}</td></tr>`).join('')}</tbody>`
  : `<thead><tr><th>No</th><th>NISN</th><th>Nama</th><th class="num">Hadir</th><th class="num">Sakit</th><th class="num">Izin</th><th class="num">Alpa</th><th>% Hadir</th></tr></thead><tbody>
    ${d.siswa.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.nisn)}</td><td>${esc(s.nama)}</td><td class="num">${s.H}</td><td class="num">${s.S}</td><td class="num">${s.I}</td><td class="num">${s.A}</td><td>${bar(s.pct)} <small>${s.pct}%</small></td></tr>`).join('')}</tbody>`}</table></div>`;
    const f = $('#fRm');
    f.rombel.onchange = () => { f.mapel.innerHTML = ''; f.requestSubmit(); };
    f.onsubmit = (e) => { e.preventDefault(); pergi(`#/rekap-mapel?rombel=${f.rombel.value}&mapel=${f.mapel.value}&dari=${f.dari.value}&sampai=${f.sampai.value}&tampilan=${f.tampilan.value}`); };
    $('#xls').onclick = () => {
      const rb = namaRombel(d.rombel_id), mp = namaMapel(d.mapel_id);
      const rows = tampil === 'pertemuan'
        ? [['No', 'NISN', 'Nama'].concat(d.sesi.map(x => x.tanggal.slice(8) + '/' + x.tanggal.slice(5, 7) + (x.jam_ke ? ' j' + x.jam_ke : '')), ['H', 'S', 'I', 'A'])].concat(d.siswa.map((s, i) => [i + 1, s.nisn, s.nama].concat(s.per, [s.H, s.S, s.I, s.A])))
        : [['No', 'NISN', 'Nama', 'Hadir', 'Sakit', 'Izin', 'Alpa', '% Hadir']].concat(d.siswa.map((s, i) => [i + 1, s.nisn, s.nama, s.H, s.S, s.I, s.A, s.pct]));
      aksi($('#xls'), () => unduhExcel(`rekap-${mp}-${rb}-${dari}-${sampai}.xlsx`, { [rb]: rows }, { [rb]: ['Rekap Absensi Mapel ' + S.sekolah, `Mapel: ${mp} · Rombel: ${rb}`, `Periode: ${tglIndo(dari)} s.d. ${tglIndo(sampai)} (${d.sesi.length} pertemuan)`] }));
    };
  } };

  // ---------- Laporan bolos jam pelajaran ----------
  HAL.bolos = { judul: 'Laporan Bolos Jam Pelajaran', f: async (el, p) => {
    const t = hariIni();
    const dari = p.dari || t.slice(0, 8) + '01', sampai = p.sampai || t;
    el.innerHTML = `<p class="redup">Siswa yang <b>hadir di sekolah</b> (absen datang H) tetapi oleh guru mapel ditandai <b>A</b> atau <b>I</b> pada jam pelajaran tertentu. Untuk tindak lanjut wali kelas dan BK.</p>
<form class="baris" id="fB"><label>Dari <input type="date" name="dari" value="${dari}"></label><label>Sampai <input type="date" name="sampai" value="${sampai}"></label>
<button class="btn">Tampilkan</button> <button type="button" class="btn utama" id="xls" disabled>Unduh Excel</button></form><div id="hasil">${memuat()}</div>`;
    const f = $('#fB');
    f.onsubmit = (e) => { e.preventDefault(); pergi(`#/bolos?dari=${f.dari.value}&sampai=${f.sampai.value}`); };
    const d = await Api.panggil('rekap_bolos', { dari, sampai });
    const per = {}; d.data.forEach(x => { const k = x.siswa_id; (per[k] = per[k] || { nama: x.nama, rombel: x.rombel, A: 0, I: 0 })[x.st]++; });
    const ringkas = Object.values(per).sort((a, b) => (b.A + b.I) - (a.A + a.I));
    $('#hasil').innerHTML = d.data.length ? `<h2>Ringkasan per siswa</h2><div class="tabel-wrap"><table><thead><tr><th>Nama</th><th>Rombel</th><th class="num">Alpa di mapel</th><th class="num">Izin di mapel</th></tr></thead><tbody>
${ringkas.map(s => `<tr><td>${esc(s.nama)}</td><td>${esc(s.rombel)}</td><td class="num">${s.A}</td><td class="num">${s.I}</td></tr>`).join('')}</tbody></table></div>
<h2>Rincian</h2><div class="tabel-wrap"><table><thead><tr><th>Tanggal</th><th>Jam ke</th><th>Nama</th><th>Rombel</th><th>Mapel</th><th>Status</th><th>Keterangan</th></tr></thead><tbody>
${d.data.map(x => `<tr><td>${tglIndo(x.tanggal, true)}</td><td>${esc(x.jam_ke)}</td><td>${esc(x.nama)}</td><td>${esc(x.rombel)}</td><td>${esc(x.mapel)}</td><td><span class="st ${esc(x.st)}">${esc(x.st)}</span></td><td>${esc(x.ket)}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="flash ok">Tidak ada siswa yang tercatat tidak mengikuti pelajaran padahal hadir di sekolah.</div>';
    const x = $('#xls'); x.disabled = !d.data.length;
    x.onclick = () => unduh(`laporan-bolos-${dari}-${sampai}.xlsx`, {
      Ringkasan: [['Nama', 'Rombel', 'Alpa di mapel', 'Izin di mapel']].concat(ringkas.map(s => [s.nama, s.rombel, s.A, s.I])),
      Rincian: [['Tanggal', 'Jam ke', 'Nama', 'Rombel', 'Mapel', 'Status', 'Keterangan']].concat(d.data.map(x2 => [x2.tanggal, x2.jam_ke, x2.nama, x2.rombel, x2.mapel, x2.st, x2.ket])),
    }, { Ringkasan: ['Laporan Bolos Jam Pelajaran ' + S.sekolah, `Periode: ${tglIndo(dari)} s.d. ${tglIndo(sampai)}`] });
  } };

  // ---------- Siswa ----------
  HAL.siswa = { judul: 'Data Siswa', f: async (el, p) => {
    const kelola = rombelKelola();
    if (!kelola.length && !isAdmin()) throw new Error('Menu ini untuk wali kelas dan admin.');
    const rid = isAdmin() ? (p.rombel || 'semua') : (kelola.some(r => r.id === p.rombel) ? p.rombel : kelola[0].id);
    const non = isAdmin() && p.nonaktif === '1', cari = (p.cari || '').toLowerCase();
    let data = await Api.panggil('siswa_list', { rombel_id: rid, nonaktif: non });
    if (cari) data = data.filter(s => (s.nama + ' ' + s.nisn + ' ' + s.nis).toLowerCase().includes(cari));
    const tanpaHp = data.filter(s => !/\d{9,}/.test(String(s.hp_ortu).replace(/\D/g, ''))).length;
    const adm = isAdmin();
    el.innerHTML = `
<form class="baris" id="fS"><label>Rombel <select name="rombel">${adm ? opsiRombel(kelola, rid, ['semua', 'Semua rombel']) + `<option value="kosong"${rid === 'kosong' ? ' selected' : ''}>Tanpa rombel</option>` : opsiRombel(kelola, rid)}</select></label>
  <label>Cari <input name="cari" value="${esc(p.cari || '')}" placeholder="nama / NISN / NIS"></label>
  ${adm ? `<label class="cek"><input type="checkbox" name="nonaktif" value="1"${non ? ' checked' : ''}> Tampilkan nonaktif</label>` : ''}
  <button class="btn">Tampilkan</button> <button type="button" class="btn" id="xls">Unduh Excel</button>
  ${adm ? '<a class="btn utama" href="#/impor">Impor siswa</a> <a class="btn" href="#/siswa-edit">+ Siswa</a>' : ''}</form>
<p class="redup">${data.length} siswa${tanpaHp ? ` · <b>${tanpaHp}</b> belum punya nomor HP orang tua yang valid (notifikasi WA tidak terkirim)` : ''}</p>
${adm ? `<div class="baris"><label>Untuk siswa yang dicentang <select id="aksiM"><option value="">— pilih aksi —</option><option value="nonaktif">Nonaktifkan (lulus / pindah / keluar)</option>
  <option value="aktif">Aktifkan kembali</option><option value="pindah">Pindah ke rombel…</option><option value="hapus">Hapus permanen</option></select></label>
  <label id="lTujuan" hidden>Rombel tujuan <select id="tujuan">${opsiRombel(S.rombel, '')}</select></label><button class="btn" id="jalankan">Jalankan</button></div>` : ''}
<div class="tabel-wrap"><table><thead><tr>${adm ? '<th><input type="checkbox" id="semua"></th>' : ''}<th>No</th><th>NISN</th><th>NIS</th><th>Nama</th><th>L/P</th><th>Rombel</th><th>Orang tua</th><th>HP orang tua</th><th class="num">Wajah</th><th></th></tr></thead><tbody>
${data.map((s, i) => `<tr>${adm ? `<td><input type="checkbox" class="pilih" value="${s.id}"></td>` : ''}<td>${i + 1}</td><td>${esc(s.nisn)}</td><td>${esc(s.nis)}</td><td>${esc(s.nama)}</td><td>${esc(s.jk)}</td><td>${esc(s.kelas || '—')}</td><td>${esc(s.nama_ortu)}</td>
  <td>${s.hp_ortu ? esc(s.hp_ortu) : '<span class="label gagal">kosong</span>'}</td>
  <td class="num">${s.wajah ? `<span class="label ok">${s.wajah} sampel</span>` : `<a class="label gagal" href="#/wajah-daftar?siswa=${s.id}&rombel=${s.rombel_id}">belum</a>`}</td>
  <td><a class="btn kecil" href="#/siswa-edit?id=${s.id}">Ubah</a></td></tr>`).join('')}</tbody></table></div>
${adm ? '<p class="redup">Untuk siswa lulus, pindah, atau keluar, pakai <b>Nonaktifkan</b> agar riwayat absensinya tetap ada di rekap. <b>Hapus permanen</b> hanya untuk data yang salah masuk atau dobel.</p>' : ''}`;
    const f = $('#fS');
    f.onsubmit = (e) => { e.preventDefault(); pergi(`#/siswa?rombel=${f.rombel.value}&cari=${encodeURIComponent(f.cari.value)}${f.nonaktif && f.nonaktif.checked ? '&nonaktif=1' : ''}`); };
    f.rombel.onchange = () => f.requestSubmit();
    $('#xls').onclick = () => unduh(`data-siswa-${hariIni()}.xlsx`, { Siswa: [['id', 'nisn', 'nis', 'nama', 'jk', 'kelas', 'nama_ortu', 'hp_ortu']].concat(data.map(s => [s.id, s.nisn, s.nis, s.nama, s.jk, s.kelas, s.nama_ortu, s.hp_ortu])) });
    if (adm) {
      $('#semua').onchange = (e) => $$('.pilih').forEach(c => c.checked = e.target.checked);
      $('#aksiM').onchange = (e) => $('#lTujuan').hidden = e.target.value !== 'pindah';
      $('#jalankan').onclick = () => {
        const ids = $$('.pilih:checked').map(c => c.value), jenis = $('#aksiM').value;
        if (!ids.length || !jenis) return pesan('Centang siswa dan pilih aksinya dulu.', 'err');
        const tanya = jenis === 'hapus' ? `Hapus PERMANEN ${ids.length} siswa beserta data wajahnya? Tidak bisa dibatalkan.` : `Jalankan "${$('#aksiM').selectedOptions[0].textContent}" untuk ${ids.length} siswa?`;
        if (confirm(tanya)) aksi($('#jalankan'), async () => { pesan((await Api.panggil('siswa_massal', { ids, jenis, rombel_tujuan: $('#tujuan').value })).pesan); route(); });
      };
    }
  } };

  HAL['siswa-edit'] = { judul: 'Data Siswa', f: async (el, p) => {
    const adm = isAdmin();
    let s = { nama: '', nisn: '', nis: '', jk: '', rombel_id: '', nama_ortu: '', hp_ortu: '', aktif: '1' };
    if (p.id) {
      const semua = await Api.panggil('siswa_list', { rombel_id: 'semua' }).catch(() => []);
      s = semua.find(x => x.id === p.id) || (adm ? (await Api.panggil('siswa_list', { rombel_id: 'semua', nonaktif: true })).find(x => x.id === p.id) : null);
      if (!s) throw new Error('Siswa tidak ditemukan.');
    } else if (!adm) throw new Error('Hanya admin yang bisa menambah siswa.');
    const ro = adm ? '' : ' readonly';
    el.innerHTML = `<div class="dua-kolom"><div class="kartu"><form class="form" id="fE">
  <label>Nama <input name="nama" value="${esc(s.nama)}" required${ro}></label>
  <label>NISN <input name="nisn" value="${esc(s.nisn)}"${ro}></label><label>NIS <input name="nis" value="${esc(s.nis)}"${ro}></label>
  ${adm ? `<label>Jenis kelamin <select name="jk"><option value="">—</option><option value="L"${s.jk === 'L' ? ' selected' : ''}>Laki-laki</option><option value="P"${s.jk === 'P' ? ' selected' : ''}>Perempuan</option></select></label>
  <label>Rombel <select name="rombel_id">${opsiRombel(S.rombel, s.rombel_id, ['', '—'])}</select></label>` : ''}
  <label>Nama orang tua/wali <input name="nama_ortu" value="${esc(s.nama_ortu)}"></label>
  <label>No. HP/WA orang tua <input name="hp_ortu" value="${esc(s.hp_ortu)}" inputmode="tel" placeholder="08xxxxxxxxxx"></label>
  ${adm ? `<label class="cek"><input type="checkbox" name="aktif"${s.aktif === '1' ? ' checked' : ''}> Siswa aktif</label>` : ''}
  <div><button class="btn utama">Simpan</button> <a class="btn" href="#/siswa">Batal</a></div></form>
  ${adm && p.id ? '<p style="margin-top:1rem"><button class="btn bahaya" id="hapus">Hapus siswa ini</button></p>' : ''}</div>
  ${p.id ? `<div class="kartu"><h2 style="margin-top:0">Data wajah</h2><p class="redup">${s.wajah ? s.wajah + ' sampel wajah terdaftar.' : 'Belum ada data wajah.'}</p>
  <a class="btn utama" href="#/wajah-daftar?siswa=${s.id}&rombel=${s.rombel_id}">${s.wajah ? 'Tambah / daftar ulang' : 'Daftarkan wajah'}</a>
  ${s.wajah ? ' <button class="btn bahaya" id="hapusWajah">Hapus data wajah</button>' : ''}</div>` : ''}</div>`;
    $('#fE').onsubmit = (e) => { e.preventDefault(); const f = e.target; aksi($('button', f), async () => {
      const r = await Api.panggil('siswa_simpan', { id: p.id || '', nama: f.nama.value, nisn: f.nisn.value, nis: f.nis.value, jk: f.jk ? f.jk.value : s.jk,
        rombel_id: f.rombel_id ? f.rombel_id.value : s.rombel_id, nama_ortu: f.nama_ortu.value, hp_ortu: f.hp_ortu.value, aktif: f.aktif ? f.aktif.checked : true });
      pesan(r.pesan); pergi('#/siswa' + (s.rombel_id && isAdmin() ? '?rombel=' + encodeURIComponent(s.rombel_id) : ''));
    }); };
    if ($('#hapus')) $('#hapus').onclick = () => { if (confirm(`Hapus PERMANEN ${s.nama} beserta data wajahnya? Untuk siswa lulus/pindah, lebih baik hilangkan centang "Siswa aktif".`)) aksi($('#hapus'), async () => { pesan((await Api.panggil('siswa_massal', { ids: [s.id], jenis: 'hapus' })).pesan); pergi('#/siswa'); }); };
    if ($('#hapusWajah')) $('#hapusWajah').onclick = () => { if (confirm('Hapus semua data wajah siswa ini?')) aksi($('#hapusWajah'), async () => { pesan((await Api.panggil('wajah_hapus', { siswa_id: s.id })).pesan); route(); }); };
  } };

  // ---------- Impor siswa ----------
  function kumpulSiswaJson(node, konteks, out) {
    if (!node || typeof node !== 'object') return;
    if (!Array.isArray(node)) {
      const low = {}; Object.keys(node).forEach(k => low[k.toLowerCase()] = node[k]);
      const nama = low.nama ?? low.nama_siswa ?? low.nama_peserta_didik;
      const punyaId = 'nisn' in low || 'nipd' in low || 'nis' in low || 'peserta_didik_id' in low;
      if (typeof nama === 'string' && nama.trim() && punyaId) {
        const o = {}; Object.keys(low).forEach(k => { if (typeof low[k] !== 'object' || low[k] === null) o[k] = low[k]; });
        out.push(Object.assign({}, konteks, o)); return;
      }
      konteks = Object.assign({}, konteks);
      if (typeof low.nama_rombel === 'string') konteks.nama_rombel = low.nama_rombel;
      else if (low.rombongan_belajar_id && typeof low.nama === 'string') konteks.nama_rombel = low.nama;
      if (low.tingkat_pendidikan_id !== undefined && typeof low.tingkat_pendidikan_id !== 'object') konteks.tingkat_pendidikan_id = low.tingkat_pendidikan_id;
    }
    Object.values(node).forEach(v => { if (v && typeof v === 'object') kumpulSiswaJson(v, konteks, out); });
  }
  function rapikanBaris(r) {
    const low = {}; Object.keys(r).forEach(k => low[String(k).trim().toLowerCase().replace(/\s+/g, '_')] = r[k]);
    const ambil = (ks) => { for (const k of ks) if (low[k] !== undefined && String(low[k]).trim() !== '') return String(low[k]).trim(); return ''; };
    const kelas = ambil(['nama_rombel', 'rombel', 'kelas', 'rombongan_belajar']);
    let tingkat = ambil(['tingkat_pendidikan_id', 'tingkat']);
    const m = kelas.match(/^(XII|XI|X|12|11|10)\b/i);
    if (!tingkat && m) tingkat = { X: '10', XI: '11', XII: '12' }[m[1].toUpperCase()] || m[1];
    return { id: ambil(['id']), pd_id: ambil(['peserta_didik_id', 'pd_id']), nisn: ambil(['nisn']), nis: ambil(['nipd', 'nis']),
      nama: ambil(['nama', 'nama_siswa', 'nama_peserta_didik']), jk: ambil(['jenis_kelamin', 'jk', 'l/p']).slice(0, 1).toUpperCase(),
      kelas, tingkat, nama_ortu: ambil(['nama_ortu', 'nama_orang_tua', 'nama_ayah', 'nama_ibu', 'nama_wali']), hp_ortu: ambil(['hp_ortu', 'no_hp_ortu', 'hp', 'no_hp', 'nomor_telepon_seluler']) };
  }

  HAL.impor = { judul: 'Impor Data Siswa', f: async (el) => {
    if (!isAdmin()) throw new Error('Hanya admin.');
    el.innerHTML = `<div id="hasilImpor"></div><div class="dua-kolom"><div class="kartu"><form class="form" id="fI">
  <label>File data siswa (.json Dapodik, .xlsx, atau .csv) <input type="file" name="berkas" accept=".json,.xlsx,.xls,.csv" required></label>
  <label class="cek"><input type="checkbox" name="nonaktifkan"> Nonaktifkan siswa yang tidak ada di file ini (pakai saat impor data lengkap seluruh sekolah)</label>
  <button class="btn utama">Impor</button></form></div>
<div class="kartu"><b>1. Dari Dapodik (Web Service JSON)</b><p class="redup">Unggah file JSON hasil alat <b>KLIK-AMBIL-SISWA</b>. File itu berisi siswa, guru, dan rombel: akun guru dibuat otomatis dan wali kelas langsung terisi. Rombel dibuat otomatis. Siswa dicocokkan lewat ID peserta didik, jadi impor ulang tiap semester aman. Nomor HP dari Dapodik hanya dipakai bila HP orang tua masih kosong.</p>
<b>2. Melengkapi nomor HP orang tua lewat Excel</b><p class="redup">Di menu <a href="#/siswa">Siswa</a> klik <b>Unduh Excel</b>, isi kolom <code>nama_ortu</code> dan <code>hp_ortu</code>, lalu unggah kembali di sini. Kolom <code>id</code> jangan diubah.</p>
<b>Penulisan nama</b><p class="redup">Nama otomatis ditulis Huruf Besar Di Awal Kata.</p><button class="btn" id="rapikan">Rapikan nama semua siswa</button></div></div>`;
    $('#rapikan').onclick = (e) => aksi(e.target, async () => pesan((await Api.panggil('siswa_rapikan')).pesan));
    $('#fI').onsubmit = (e) => { e.preventDefault(); const f = e.target; aksi($('button', f), async () => {
      const file = f.berkas.files[0];
      const nama = file.name.toLowerCase();
      let baris = [], dapodik = false, paket = null;
      if (nama.endsWith('.json')) {
        let teks = await file.text(); teks = teks.replace(/^﻿/, '');
        let j; try { j = JSON.parse(teks); } catch (er) { throw new Error('File JSON tidak bisa dibaca. Pastikan file hasil Web Service Dapodik, bukan halaman HTML/login.'); }
        if (j && j.peserta_didik) { paket = j; kumpulSiswaJson(j.peserta_didik, {}, baris); } // file gabungan dari alat ambil data
        else kumpulSiswaJson(j, {}, baris);
        dapodik = true;
        if (!baris.length) throw new Error('File JSON terbaca, tetapi tidak ditemukan data siswa (data yang punya nama + NISN/NIPD). Pastikan yang diambil adalah data Peserta Didik.');
      } else {
        await muatSkrip('assets/xlsx.full.min.js');
        const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: false });
        baris = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
      }
      const rows = baris.map(rapikanBaris);
      const r = await Api.panggil('siswa_impor', { rows, dapodik, nonaktifkan: f.nonaktifkan.checked });
      // Guru & wali kelas (bila file berisi data GTK dan rombel)
      let g = null;
      if (paket && (paket.gtk || paket.rombongan_belajar)) {
        const baris_ = (x) => !x ? [] : Array.isArray(x) ? x : (x.rows || x.data || []);
        const gtk = baris_(paket.gtk).map(x => ({ id: x.ptk_id || '', nama: x.nama || x.nama_ptk || '', jenis: x.jenis_ptk_id_str || x.jenis_ptk || '' })).filter(x => x.nama);
        const namaPtk = {}; gtk.forEach(x => { if (x.id) namaPtk[x.id] = x.nama; });
        const wali = baris_(paket.rombongan_belajar).filter(x => !x.jenis_rombel || String(x.jenis_rombel) === '1')
          .map(x => ({ rombel: x.nama || x.nama_rombel || '', nama: namaPtk[x.ptk_id] || x.ptk_id_str || x.nama_wali_kelas || x.wali_kelas || '' }))
          .filter(x => x.rombel && x.nama);
        if (gtk.length || wali.length) g = await Api.panggil('gtk_impor', { gtk, wali });
      }
      S = await Api.panggil('awal');
      $('#hasilImpor').innerHTML = `<div class="flash ok">Impor selesai. Di file terbaca <b>${r.baris}</b> data siswa: ${r.baru} baru, ${r.ubah} diperbarui${r.rombel ? `, ${r.rombel} rombel baru dibuat` : ''}${r.nonaktif ? `, ${r.nonaktif} dinonaktifkan` : ''}${r.lewat ? `, ${r.lewat} baris tanpa nama dilewati` : ''}.
Sekarang ada ${r.aktif} siswa aktif.</div>
${r.dobel.length ? `<div class="flash info">${r.dobel.length} data muncul dua kali di file dan hanya dimasukkan sekali: ${esc(r.dobel.slice(0, 20).join(', '))}</div>` : ''}
${r.tanpa_rombel ? `<div class="flash err">${r.tanpa_rombel} siswa tidak punya nama rombel di file. Lihat di menu Siswa → pilihan "Tanpa rombel".</div>` : ''}
${g ? `<div class="flash ok">Guru dari Dapodik: ${g.baru.length} akun baru dibuat${g.sudah ? `, ${g.sudah} sudah ada sebelumnya` : ''}. Wali kelas terisi otomatis untuk ${g.wali} rombel.</div>
${g.wali_tidak.length ? `<div class="flash info">Wali kelas belum cocok dengan akun mana pun: ${esc(g.wali_tidak.join(', '))}. Atur manual di menu Rombel.</div>` : ''}
${g.baru.length ? `<div class="kartu"><b>Akun guru baru</b> <span class="redup">— password awal hanya tampil sekali. Unduh dan bagikan ke masing-masing guru, lalu minta mereka mengganti password lewat menu nama di kanan atas.</span>
<p><button class="btn utama" id="unduhAkun">Unduh daftar akun (Excel)</button></p>
<div class="tabel-wrap"><table><thead><tr><th>Nama</th><th>Jenis</th><th>Username</th><th>Password awal</th></tr></thead><tbody>
${g.baru.map(a => `<tr><td>${esc(a.nama)}</td><td>${esc(a.jenis)}</td><td><b>${esc(a.username)}</b></td><td><code>${esc(a.password)}</code></td></tr>`).join('')}</tbody></table></div></div>` : ''}` : ''}
<p><a class="btn" href="#/siswa">Lihat data siswa</a> <a class="btn" href="#/rombel">Lihat rombel & wali kelas</a> <a class="btn" href="#/pengguna">Guru & Akun</a></p>`;
      if (g && g.baru.length) $('#unduhAkun').onclick = () => unduh(`akun-guru-${hariIni()}.xlsx`, { 'Akun Guru': [['Nama', 'Jenis', 'Username', 'Password awal']].concat(g.baru.map(a => [a.nama, a.jenis, a.username, a.password])) },
        { 'Akun Guru': ['Akun Aplikasi Absensi ' + S.sekolah, 'Alamat: ' + new URL('./', location.href).href, 'Segera ganti password setelah login pertama.'] });
      f.reset();
    }); };
  } };

  // ---------- Data wajah ----------
  HAL.wajah = { judul: 'Data Wajah Siswa', f: async (el, p) => {
    const kelola = rombelKelola();
    if (!kelola.length) throw new Error('Menu ini untuk wali kelas dan admin.');
    const rid = kelola.some(r => r.id === p.rombel) ? p.rombel : kelola[0].id;
    const [d, ring] = await Promise.all([Api.panggil('wajah_list', { rombel_id: rid }), isAdmin() ? Api.panggil('wajah_ringkas', {}, { diam: true }) : []]);
    const sudah = d.filter(s => s.n).length;
    el.innerHTML = `<form class="baris" id="fW"><label>Rombel <select name="rombel">${opsiRombel(kelola, rid)}</select></label>
  <a class="btn utama" href="#/wajah-daftar?rombel=${rid}">Daftarkan wajah satu kelas</a></form>
<p class="redup"><b>${sudah}</b> dari ${d.length} siswa sudah terdaftar. Pendaftaran bisa di laptop, HP, atau langsung di tablet kiosk (login sebagai admin/wali kelas).</p>
<div class="tabel-wrap"><table><thead><tr><th>No</th><th>Foto</th><th>Nama</th><th>NISN</th><th class="num">Sampel</th><th>Terakhir</th><th></th></tr></thead><tbody>
${d.map((s, i) => `<tr><td>${i + 1}</td><td>${s.foto ? `<img class="foto-mini" src="${esc(s.foto)}" alt="">` : '<span class="foto-mini"></span>'}</td><td>${esc(s.nama)}</td><td>${esc(s.nisn)}</td>
  <td class="num">${s.n ? `<span class="label ok">${s.n}</span>` : '<span class="label gagal">belum</span>'}</td><td><small>${esc(s.terakhir.slice(0, 10)) || '—'}</small></td>
  <td><a class="btn kecil" href="#/wajah-daftar?siswa=${s.id}&rombel=${rid}">${s.n ? 'Tambah sampel' : 'Daftarkan'}</a></td></tr>`).join('')}</tbody></table></div>
${ring.length ? `<h2>Progres per rombel</h2><div class="tabel-wrap"><table><thead><tr><th>Rombel</th><th class="num">Terdaftar</th><th>Progres</th></tr></thead><tbody>
${ring.map(r => `<tr><td><a href="#/wajah?rombel=${r.id}">${esc(r.nama)}</a></td><td class="num">${r.sudah}/${r.total}</td><td>${bar(r.total ? Math.round(100 * r.sudah / r.total) : 0)}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
    $('#fW select').onchange = (e) => pergi('#/wajah?rombel=' + e.target.value);
  } };

  HAL['wajah-daftar'] = { judul: 'Daftarkan Wajah', f: async (el, p) => {
    const kelola = rombelKelola();
    if (!kelola.length) throw new Error('Menu ini untuk wali kelas dan admin.');
    const rid = kelola.some(r => r.id === p.rombel) ? p.rombel : kelola[0].id;
    const siswa = await Api.panggil('wajah_list', { rombel_id: rid });
    let sid = siswa.some(s => s.id === p.siswa) ? p.siswa : ((siswa.find(s => !s.n) || siswa[0] || {}).id);
    el.innerHTML = `<form class="baris" id="fR"><label>Rombel <select name="rombel">${opsiRombel(kelola, rid)}</select></label><a class="btn" href="#/wajah?rombel=${rid}">Kembali ke daftar</a></form>
${!siswa.length ? '<div class="flash info">Rombel ini belum punya siswa aktif.</div>' : `<div class="dua-kolom"><div>
  <div class="kamera cermin" id="bingkai"><video id="video" playsinline muted></video><canvas id="lapis"></canvas></div>
  <p style="margin:.6rem 0"><button type="button" class="btn kecil" id="gantiKamera">↻ Ganti kamera depan/belakang</button></p>
  <p id="status" class="flash info">Menyiapkan kamera dan model pengenal wajah…</p></div>
<div class="kartu form">
  <label>Siswa <select id="pilihSiswa">${siswa.map(s => `<option value="${s.id}" data-n="${s.n}"${s.id === sid ? ' selected' : ''}>${s.n ? '✓ ' : ''}${esc(s.nama)}</option>`).join('')}</select></label>
  <div><button type="button" class="btn kecil" id="sebelum">‹ Sebelumnya</button> <button type="button" class="btn kecil" id="berikut">Berikutnya ›</button> <span id="infoN" class="redup"></span></div>
  <ol class="redup" style="margin:0;padding-left:1.2rem;font-size:.9rem"><li>Wajah siswa terlihat jelas dan terang, tanpa masker/kacamata hitam.</li><li>Klik <b>Rekam wajah</b>, ikuti arahan (3 sampel).</li><li>Klik <b>Simpan</b>.</li></ol>
  <div><button type="button" class="btn utama" id="rekam" disabled>Rekam wajah</button> <button type="button" class="btn" id="ulang">Ulangi</button></div>
  <div class="sampel" id="sampel"></div>
  <label class="cek"><input type="checkbox" id="ganti"> Hapus sampel lama siswa ini (daftar ulang)</label>
  <label class="cek"><input type="checkbox" id="lanjut" checked> Setelah simpan, lanjut ke siswa berikutnya yang belum terdaftar</label>
  <button type="button" class="btn utama penuh" id="simpan" disabled>Simpan</button>
  <details><summary class="redup">Atau pakai foto (dari galeri / kamera HP)</summary><p class="redup" style="font-size:.85rem">Pilih 1–3 foto wajah siswa ini yang jelas dan menghadap depan.</p><input type="file" id="fileFoto" accept="image/*" multiple></details>
</div></div>`}`;
    $('#fR select').onchange = (e) => pergi('#/wajah-daftar?rombel=' + e.target.value);
    if (siswa.length) {
      $('#status').textContent = 'Memuat pustaka pengenal wajah…';
      await muatSkrip('assets/face-api.js'); await muatSkrip('assets/wajah.js');
      await DaftarWajah.mulai();
    }
  } };

  // ---------- Rombel ----------
  HAL.rombel = { judul: 'Rombongan Belajar', f: async (el) => {
    const [rb, guru] = await Promise.all([Api.panggil('rombel_list'), Api.panggil('guru_list')]);
    el.innerHTML = `<p class="redup">Rombel otomatis dibuat saat impor data siswa. Di sini Anda menentukan wali kelas: wali kelas bisa mengoreksi absensi harian, melihat rekap, dan mendaftarkan wajah siswa kelasnya.</p>
<form id="fRb"><div class="tabel-wrap"><table><thead><tr><th>Nama rombel</th><th>Tingkat</th><th>Wali kelas</th><th class="num">Siswa</th><th></th></tr></thead><tbody>
${rb.map(r => `<tr data-id="${r.id}"><td><input name="nama" value="${esc(r.nama)}" required></td><td><input name="tingkat" value="${esc(r.tingkat)}" size="4"></td>
  <td><select name="wali"><option value="">—</option>${guru.map(g => `<option value="${g.id}"${g.id === r.wali_id ? ' selected' : ''}>${esc(g.nama)}</option>`).join('')}</select></td>
  <td class="num">${r.jml}</td><td><button type="button" class="btn kecil bahaya" data-hapus="${r.id}">Hapus</button></td></tr>`).join('')}</tbody></table></div>
${rb.length ? '<button class="btn utama">Simpan perubahan</button>' : ''}</form>
<h2>Tambah rombel</h2><form class="baris" id="fT"><label>Nama <input name="nama" placeholder="mis. X-1" required></label><label>Tingkat <input name="tingkat" placeholder="10" size="4"></label><button class="btn utama">Tambah</button></form>`;
    $('#fRb').onsubmit = (e) => { e.preventDefault(); aksi($('button.utama', e.target), async () => {
      const list = $$('tr[data-id]', e.target).map(tr => ({ id: tr.dataset.id, nama: $('[name=nama]', tr).value, tingkat: $('[name=tingkat]', tr).value, wali_id: $('[name=wali]', tr).value }));
      pesan((await Api.panggil('rombel_simpan', { list })).pesan); S = await Api.panggil('awal'); route();
    }); };
    $$('[data-hapus]').forEach(b => b.onclick = () => { if (confirm('Hapus rombel ini?')) aksi(b, async () => { pesan((await Api.panggil('rombel_hapus', { id: b.dataset.hapus })).pesan); S = await Api.panggil('awal'); route(); }); });
    $('#fT').onsubmit = (e) => { e.preventDefault(); aksi($('button', e.target), async () => { pesan((await Api.panggil('rombel_tambah', { nama: e.target.nama.value, tingkat: e.target.tingkat.value })).pesan); S = await Api.panggil('awal'); route(); }); };
  } };

  // ---------- Mapel ----------
  HAL.mapel = { judul: 'Mata Pelajaran', f: async (el) => {
    el.innerHTML = `<form id="fM"><div class="tabel-wrap"><table><thead><tr><th>Urutan</th><th>Nama mapel</th><th></th></tr></thead><tbody>
${S.mapel.map(m => `<tr data-id="${m.id}"><td><input type="number" name="urut" value="${esc(m.urut)}" style="width:5rem"></td><td><input name="nama" value="${esc(m.nama)}" style="width:100%" required></td><td><button type="button" class="btn kecil bahaya" data-hapus="${m.id}">Hapus</button></td></tr>`).join('')}
</tbody></table></div><button class="btn utama">Simpan</button></form>
<h2>Tambah mapel</h2><form class="baris" id="fT"><label>Nama mapel <input name="nama" required></label><button class="btn utama">Tambah</button></form>`;
    const segar = async (r) => { pesan(r.pesan); S = await Api.panggil('awal'); route(); };
    $('#fM').onsubmit = (e) => { e.preventDefault(); aksi($('button.utama', e.target), async () => segar(await Api.panggil('mapel_simpan', { list: $$('tr[data-id]', e.target).map(tr => ({ id: tr.dataset.id, urut: $('[name=urut]', tr).value, nama: $('[name=nama]', tr).value })) }))); };
    $$('[data-hapus]').forEach(b => b.onclick = () => { if (confirm('Hapus mapel ini?')) aksi(b, async () => segar(await Api.panggil('mapel_hapus', { id: b.dataset.hapus }))); });
    $('#fT').onsubmit = (e) => { e.preventDefault(); aksi($('button', e.target), async () => segar(await Api.panggil('mapel_tambah', { nama: e.target.nama.value }))); };
  } };

  // ---------- Jadwal mengajar (admin) ----------
  const SINGKATAN_MAPEL = {
    'pai&bp': 'Pendidikan Agama dan Budi Pekerti', pai: 'Pendidikan Agama dan Budi Pekerti', pp: 'Pendidikan Pancasila', ppkn: 'Pendidikan Pancasila',
    'b.indo': 'Bahasa Indonesia', 'b.indo_tl': 'Bahasa Indonesia Tingkat Lanjut', mat: 'Matematika', mtk: 'Matematika', mat_tl: 'Matematika Tingkat Lanjut',
    'b.ingg': 'Bahasa Inggris', 'b.ing': 'Bahasa Inggris', 'b.ingg_tl': 'Bahasa Inggris Tingkat Lanjut', 'b.sunda': 'Bahasa Sunda', 'b.arab': 'Bahasa Arab',
    ipa: 'IPA', ips: 'IPS', ipa_fis: 'IPA Fisika', ipa_kim: 'IPA Kimia', ipa_bio: 'IPA Biologi',
    ips_sej: 'IPS Sejarah', ips_geo: 'IPS Geografi', ips_eko: 'IPS Ekonomi', ips_sos: 'IPS Sosiologi',
    fis: 'Fisika', kim: 'Kimia', bio: 'Biologi', eko: 'Ekonomi', geo: 'Geografi', sos: 'Sosiologi', sej: 'Sejarah', sej_tl: 'Sejarah Tingkat Lanjut',
    pjok: 'Pendidikan Jasmani, Olahraga, dan Kesehatan', seni: 'Seni Budaya', sbk: 'Seni Budaya', informatika: 'Informatika', inf: 'Informatika',
    kka: 'Koding dan Kecerdasan Artifisial', pkwu: 'Prakarya dan Kewirausahaan', btq: "Baca Tulis Al-Qur'an", qurdits: "Al-Qur'an Hadits",
    bk: 'Bimbingan Konseling',
  };
  const hurufSaja = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const GELAR = new Set('s spd sag spdi sm ssi ssn spsi shum hum mm mpd mmpd msi mag mh sh se st skom skm ssos sip sh ag pd h hj dr drs dra ir m s1 s2 lc'.split(' '));
  function tokenNama(n) {
    const depan = String(n || '').split(',')[0];
    return depan.toLowerCase().split(/[\s.]+/).map(t => t.replace(/[^a-z]/g, '')).filter(t => t.length > 1 && !GELAR.has(t));
  }
  function cocokGuru(namaPdf, guru) {
    const a = tokenNama(namaPdf); if (!a.length) return '';
    let terbaik = null, skor = 0, kembar = false;
    guru.forEach(g => {
      const b = tokenNama(g.nama); if (!b.length) return;
      const sama = a.filter(t => b.includes(t)).length;
      const s = sama / Math.max(a.length, b.length);
      if (s > skor) { skor = s; terbaik = g; kembar = false; } else if (s === skor && s > 0) kembar = true;
    });
    return terbaik && skor >= 0.5 && !kembar ? terbaik.id : '';
  }
  const kunciRombel = (n) => String(n || '').toUpperCase().replace(/\bXII\b/g, '12').replace(/\bXI\b/g, '11').replace(/\bX\b/g, '10').match(/\d+/g)?.join('-') || '';
  const ingatPeta = () => { try { return JSON.parse(localStorage.getItem('peta_jadwal') || '{}'); } catch (e) { return {}; } };

  HAL.jadwal = { judul: 'Jadwal Mengajar', f: async (el, p) => {
    if (!isAdmin()) throw new Error('Menu ini untuk admin.');
    const tgl = p.tanggal || hariIni();
    el.innerHTML = `<div class="kartu"><p><b>Unggah jadwal dari PDF</b> — file <i>Jadwal Per Guru</i> hasil aSc Timetables. Jadwal lama akan diganti seluruhnya; jadwal berulang setiap minggu.</p>
<p class="baris"><label class="btn utama" style="cursor:pointer">📄 Pilih file PDF jadwal<input type="file" id="filePdf" accept="application/pdf,.pdf" hidden></label> <span id="statusPdf" class="redup"></span></p></div>
<div id="petaJadwal"></div>
<h2>Pemantauan absen mapel</h2>
<form class="baris" id="fPantau"><label>Tanggal <input type="date" name="tanggal" value="${tgl}" max="${hariIni()}"></label>
<label><input type="checkbox" name="belum"${p.belum ? ' checked' : ''}> hanya yang belum diabsen</label></form>
<div id="pantau">${memuat()}</div>
<h2>Jadwal tersimpan</h2><div id="semua">${memuat()}</div>`;

    // ----- pemantauan -----
    const fp = $('#fPantau');
    fp.onchange = () => pergi(`#/jadwal?tanggal=${fp.tanggal.value}${fp.belum.checked ? '&belum=1' : ''}`);
    Api.panggil('jadwal_pantau', { tanggal: tgl }, { diam: true }).then(d => {
      const list = d.jadwal.filter(j => !p.belum || !j.sesi_id);
      const sudah = d.jadwal.filter(j => j.sesi_id).length;
      $('#pantau').innerHTML = !d.jadwal.length ? `<p class="redup">Tidak ada jadwal pada ${tglIndo(tgl, true)}.</p>` : `${d.libur ? `<div class="flash info">${esc(d.libur)}</div>` : ''}
<p><b>${sudah}</b> dari <b>${d.jadwal.length}</b> jadwal sudah diabsen guru pada ${tglIndo(tgl, true)}.</p>
<div class="tabel-wrap"><table><thead><tr><th>Jam</th><th>Kelas</th><th>Mapel</th><th>Guru</th><th>Status</th></tr></thead><tbody>
${list.map(j => `<tr><td>${jamTeks(j)}</td><td>${esc(j.rombel)}</td><td>${esc(j.mapel)}</td><td>${esc(j.guru)}</td>
<td>${j.sesi_id ? `<a class="label ok" href="#/absen-mapel?sesi=${j.sesi_id}&tanggal=${tgl}">✓ sudah</a>` : '<span class="label gagal">belum</span>'}</td></tr>`).join('')}</tbody></table></div>`;
    }).catch(e => $('#pantau').innerHTML = `<p class="redup">${esc(e.message)}</p>`);

    // ----- seluruh jadwal -----
    Api.panggil('jadwal_pantau', { semua: 1 }, { diam: true }).then(d => {
      if (!d.jadwal.length) { $('#semua').innerHTML = '<p class="redup">Belum ada jadwal. Unggah PDF jadwal di atas.</p>'; return; }
      const guru = [...new Set(d.jadwal.map(j => j.guru))].sort();
      const kelas = [...new Set(d.jadwal.map(j => j.rombel))].sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
      $('#semua').innerHTML = `<form class="baris" id="fSaring"><label>Guru <select name="guru"><option value="">Semua</option>${guru.map(g => `<option>${esc(g)}</option>`).join('')}</select></label>
<label>Kelas <select name="kelas"><option value="">Semua</option>${kelas.map(g => `<option>${esc(g)}</option>`).join('')}</select></label>
<button type="button" class="btn kecil" id="unduhJadwal">Unduh Excel</button> <span class="redup">${d.jadwal.length} jadwal, ${guru.length} guru</span></form><div id="tabelJadwal"></div>`;
      const fs = $('#fSaring');
      const tampil = () => {
        const l = d.jadwal.filter(j => (!fs.guru.value || j.guru === fs.guru.value) && (!fs.kelas.value || j.rombel === fs.kelas.value));
        $('#tabelJadwal').innerHTML = `<div class="tabel-wrap"><table><thead><tr><th>Hari</th><th>Jam</th><th>Kelas</th><th>Mapel</th><th>Guru</th></tr></thead><tbody>
${l.map(j => `<tr><td>${HARI_NAMA[j.hari]}</td><td>${jamTeks(j)}</td><td>${esc(j.rombel)}</td><td>${esc(j.mapel)}</td><td>${esc(j.guru)}</td></tr>`).join('')}</tbody></table></div>`;
      };
      fs.onchange = tampil; tampil();
      $('#unduhJadwal').onclick = () => unduh('jadwal-mengajar.xlsx', { Jadwal: [['Hari', 'Jam ke', 'Mulai', 'Selesai', 'Kelas', 'Mapel', 'Guru']]
        .concat(d.jadwal.map(j => [HARI_NAMA[j.hari], j.jam_ke, j.mulai, j.selesai, j.rombel, j.mapel, j.guru])) });
    }).catch(e => $('#semua').innerHTML = `<p class="redup">${esc(e.message)}</p>`);

    // ----- unggah PDF -----
    $('#filePdf').onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      const st = $('#statusPdf');
      try {
        st.textContent = 'Membaca PDF…';
        await Promise.all([muatSkrip('assets/pdf.min.js'), muatSkrip('assets/jadwal-pdf.js')]);
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/pdf.worker.min.js';
        const hasil = await bacaJadwalPdf(new Uint8Array(await file.arrayBuffer()), pdfjsLib);
        if (!hasil.entri.length) throw new Error('Tidak ada jadwal yang terbaca. Pastikan file adalah PDF "Jadwal Per Guru" dari aSc Timetables.');
        st.textContent = `Terbaca ${hasil.entri.length} jadwal dari file ${file.name}.`;
        const [guru, rombel] = await Promise.all([Api.panggil('guru_list'), Api.panggil('rombel_list')]);
        tampilPeta(hasil, guru, rombel);
      } catch (err) { st.textContent = ''; pesan(err.message, 'err'); }
      e.target.value = '';
    };

    function tampilPeta(hasil, guru, rombel) {
      const lama = ingatPeta();
      const daftarGuru = [...new Set(hasil.entri.map(x => x.guru))].sort();
      const daftarMapel = [...new Set(hasil.entri.map(x => x.mapel))].sort();
      const daftarKelas = [...new Set(hasil.entri.map(x => x.rombel))].sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
      const jml = (k, v) => hasil.entri.filter(x => x[k] === v).length;
      const petaMapelNama = {}; S.mapel.forEach(m => petaMapelNama[hurufSaja(m.nama)] = m.id);
      const tebakMapel = (kode) => {
        const l = lama.mapel && lama.mapel[kode];
        if (l && (l === 'x' || l.startsWith('+') || S.mapel.some(m => m.id === l))) return l;
        const nama = SINGKATAN_MAPEL[kode.toLowerCase()] || kode;
        return petaMapelNama[hurufSaja(nama)] || petaMapelNama[hurufSaja(kode)] || ('+' + nama);
      };
      const tebakGuru = (n) => { const l = lama.guru && lama.guru[n]; return l && (l === 'x' || guru.some(g => g.id === l)) ? l : cocokGuru(n, guru); };
      const kr = {}; rombel.forEach(r => kr[kunciRombel(r.nama)] = r.id);
      const tebakKelas = (k) => { const l = lama.kelas && lama.kelas[k]; return l && (l === 'x' || rombel.some(r => r.id === l)) ? l : (kr[kunciRombel(k)] || ''); };
      const opsiGuru = (pilih) => `<option value="">— pilih guru —</option><option value="x"${pilih === 'x' ? ' selected' : ''}>(abaikan)</option>` + guru.map(g => `<option value="${g.id}"${pilih === g.id ? ' selected' : ''}>${esc(g.nama)}</option>`).join('');
      const opsiM = (kode, pilih) => { const baru = pilih.startsWith('+') ? pilih.slice(1) : (SINGKATAN_MAPEL[kode.toLowerCase()] || kode);
        return `<option value="+${esc(baru)}"${pilih.startsWith('+') ? ' selected' : ''}>➕ buat mapel baru: ${esc(baru)}</option><option value="x"${pilih === 'x' ? ' selected' : ''}>(abaikan)</option>` +
          S.mapel.map(m => `<option value="${m.id}"${pilih === m.id ? ' selected' : ''}>${esc(m.nama)}</option>`).join(''); };
      const opsiK = (pilih) => `<option value="">— pilih kelas —</option><option value="x"${pilih === 'x' ? ' selected' : ''}>(abaikan)</option>` + rombel.map(r => `<option value="${r.id}"${pilih === r.id ? ' selected' : ''}>${esc(r.nama)}</option>`).join('');
      const gBelum = daftarGuru.filter(n => !tebakGuru(n)).length, kBelum = daftarKelas.filter(k => !tebakKelas(k)).length;

      $('#petaJadwal').innerHTML = `<h2>Cocokkan data jadwal</h2>
<p class="redup">Nama guru, mata pelajaran, dan kelas di PDF dicocokkan otomatis dengan data aplikasi. Periksa yang berwarna kuning, lalu tekan <b>Simpan jadwal</b>.</p>
${hasil.peringatan.length ? `<div class="flash info">${hasil.peringatan.map(esc).join('<br>')}</div>` : ''}
<form id="fPeta">
<details open><summary><b>Guru (${daftarGuru.length})</b>${gBelum ? ` — <span class="label gagal">${gBelum} belum cocok</span>` : ' — semua cocok ✓'}</summary>
<div class="tabel-wrap"><table><thead><tr><th>Nama di PDF</th><th class="num">Jadwal</th><th>Akun guru di aplikasi</th></tr></thead><tbody>
${daftarGuru.map(n => { const v = tebakGuru(n); return `<tr${v ? '' : ' style="background:#fff7df"'}><td>${esc(n)}</td><td class="num">${jml('guru', n)}</td><td><select data-peta="guru" data-k="${esc(n)}">${opsiGuru(v)}</select></td></tr>`; }).join('')}
</tbody></table></div></details>
<details open><summary><b>Mata pelajaran (${daftarMapel.length})</b></summary>
<div class="tabel-wrap"><table><thead><tr><th>Kode di PDF</th><th class="num">Jadwal</th><th>Mapel di aplikasi</th></tr></thead><tbody>
${daftarMapel.map(k => { const v = tebakMapel(k); return `<tr${v.startsWith('+') ? ' style="background:#fff7df"' : ''}><td>${esc(k)}</td><td class="num">${jml('mapel', k)}</td><td><select data-peta="mapel" data-k="${esc(k)}">${opsiM(k, v)}</select></td></tr>`; }).join('')}
</tbody></table></div></details>
<details${kBelum ? ' open' : ''}><summary><b>Kelas (${daftarKelas.length})</b>${kBelum ? ` — <span class="label gagal">${kBelum} belum cocok</span>` : ' — semua cocok ✓'}</summary>
<div class="tabel-wrap"><table><thead><tr><th>Kelas di PDF</th><th class="num">Jadwal</th><th>Rombel di aplikasi</th></tr></thead><tbody>
${daftarKelas.map(k => { const v = tebakKelas(k); return `<tr${v ? '' : ' style="background:#fff7df"'}><td>${esc(k)}</td><td class="num">${jml('rombel', k)}</td><td><select data-peta="kelas" data-k="${esc(k)}">${opsiK(v)}</select></td></tr>`; }).join('')}
</tbody></table></div></details>
<p><button class="btn utama">Simpan jadwal</button> <button type="button" class="btn" id="batalPeta">Batal</button> <span id="ringkasPeta" class="redup"></span></p></form>`;

      const f = $('#fPeta');
      const bacaPeta = () => { const m = { guru: {}, mapel: {}, kelas: {} }; $$('[data-peta]', f).forEach(s => m[s.dataset.peta][s.dataset.k] = s.value); return m; };
      const susun = () => {
        const m = bacaPeta(); const rows = []; let lewat = 0;
        hasil.entri.forEach(x => {
          const g = m.guru[x.guru], mp = m.mapel[x.mapel], k = m.kelas[x.rombel];
          if (!g || g === 'x' || !mp || mp === 'x' || !k || k === 'x') { lewat++; return; }
          const a = x.ke[0], b = x.ke[x.ke.length - 1];
          rows.push({ guru_id: g, guru_pdf: x.guru, hari: x.hari, jam_ke: a === b ? String(a) : a + '-' + b,
            mulai: (hasil.periode[a] || {}).mulai || '', selesai: (hasil.periode[b] || {}).selesai || '', rombel_id: k,
            mapel_id: mp.startsWith('+') ? '' : mp, mapel_baru: mp.startsWith('+') ? mp.slice(1) : '' });
        });
        return { m, rows, lewat };
      };
      const ringkas = () => { const s = susun(); $('#ringkasPeta').textContent = `${s.rows.length} jadwal akan disimpan` + (s.lewat ? `, ${s.lewat} dilewati (guru/kelas belum dipilih atau diabaikan)` : ''); };
      f.onchange = (e) => { const tr = e.target.closest('tr'); if (tr) tr.style.background = e.target.value && !e.target.value.startsWith('+') ? '' : '#fff7df'; ringkas(); };
      ringkas();
      $('#batalPeta').onclick = () => { $('#petaJadwal').innerHTML = ''; $('#statusPdf').textContent = ''; };
      f.onsubmit = (e) => { e.preventDefault(); const s = susun();
        if (!s.rows.length) return pesan('Belum ada jadwal yang bisa disimpan. Pilih guru dan kelasnya.', 'err');
        if (!confirm(`Simpan ${s.rows.length} jadwal mengajar? Jadwal lama akan diganti.`)) return;
        aksi($('button.utama', f), async () => {
          const r = await Api.panggil('jadwal_simpan', { rows: s.rows });
          try { localStorage.setItem('peta_jadwal', JSON.stringify(s.m)); } catch (er) { /* abaikan */ }
          pesan(r.pesan); S = await Api.panggil('awal'); pergi('#/jadwal');
        });
      };
    }
  } };

  // ---------- Guru & akun ----------
  HAL.pengguna = { judul: 'Guru & Akun', f: async (el) => {
    const d = await Api.panggil('pengguna_list');
    el.innerHTML = `<p class="redup">Setiap guru punya akun untuk mengisi absensi mapel. Wali kelas diatur di menu <a href="#/rombel">Rombel</a>.</p>
<div class="kartu"><b>Unduh akun guru</b>
<p class="redup" style="margin:.3rem 0 .6rem">Password tersimpan teracak sehingga tidak bisa dilihat lagi. Untuk membagikan akun, buat <b>password baru</b> bagi guru yang dicentang — password lama mereka tidak berlaku lagi.</p>
<div class="baris"><button class="btn utama" id="resetUnduh">Buat password baru untuk yang dicentang &amp; unduh Excel</button>
<button class="btn" id="unduhDaftar">Unduh daftar username saja</button><span class="redup" id="jmlCentang"></span></div></div>
<div class="tabel-wrap"><table><thead><tr><th><input type="checkbox" id="centangSemua" title="Centang semua guru"></th><th>Nama</th><th>Username</th><th>Peran</th><th>Wali kelas</th><th>Aktif</th><th>Password baru</th><th></th></tr></thead><tbody>
${d.map(p => `<tr data-id="${p.id}"><td>${p.peran === 'admin' ? '' : `<input type="checkbox" class="centang" value="${p.id}">`}</td><td><input name="nama" value="${esc(p.nama)}"></td><td>${esc(p.username)}</td>
  <td><select name="peran"><option value="guru">Guru</option><option value="admin"${p.peran === 'admin' ? ' selected' : ''}>Admin</option></select></td><td>${esc(p.wali || '—')}</td>
  <td><input type="checkbox" name="aktif"${p.aktif === '1' ? ' checked' : ''}></td><td><input type="password" name="password" placeholder="kosongkan jika tetap" autocomplete="new-password"></td>
  <td><button class="btn kecil" data-simpan>Simpan</button></td></tr>`).join('')}</tbody></table></div>
<h2>Tambah akun</h2><form class="baris" id="fT"><label>Nama lengkap <input name="nama" required></label><label>Username <input name="username" required autocomplete="off"></label>
<label>Password <input type="password" name="password" required minlength="6" autocomplete="new-password"></label>
<label>Peran <select name="peran"><option value="guru">Guru</option><option value="admin">Admin</option></select></label><button class="btn utama">Tambah</button></form>`;
    const alamat = new URL('./', location.href).href;
    const kopAkun = ['Akun Aplikasi Absensi ' + S.sekolah, 'Aplikasi lengkap: ' + alamat, 'Absen Harian (wali kelas): ' + alamat + 'harian/', 'Absen Mapel (guru mapel): ' + alamat + 'mapel/', 'Segera ganti password setelah login pertama (klik nama di kanan atas).'];
    const hitungCentang = () => { const n = $$('.centang:checked').length; $('#jmlCentang').textContent = n ? n + ' guru dicentang' : 'centang guru di tabel (kotak paling kiri)'; $('#resetUnduh').disabled = !n; };
    $('#centangSemua').onchange = (e) => { $$('.centang').forEach(c => c.checked = e.target.checked); hitungCentang(); };
    $$('.centang').forEach(c => c.onchange = hitungCentang); hitungCentang();
    $('#unduhDaftar').onclick = () => unduh(`daftar-akun-${hariIni()}.xlsx`, { 'Akun Guru': [['Nama', 'Username', 'Peran', 'Wali kelas', 'Aktif']]
      .concat(d.map(p => [p.nama, p.username, p.peran, p.wali || '', p.aktif === '1' ? 'ya' : 'tidak'])) }, { 'Akun Guru': kopAkun.slice(0, 4) });
    $('#resetUnduh').onclick = () => {
      const ids = $$('.centang:checked').map(c => c.value);
      if (!confirm(`Buat password baru untuk ${ids.length} guru?\n\nPassword lama mereka TIDAK BERLAKU lagi. Bagikan file Excel yang diunduh ke masing-masing guru.`)) return;
      aksi($('#resetUnduh'), async () => {
        // Muat pustaka Excel DULU: bila gagal, password lama belum diganti dan guru tetap bisa login.
        await muatSkrip('assets/xlsx.full.min.js');
        const r = await Api.panggil('pengguna_reset_massal', { ids });
        await unduhExcel(`akun-guru-${hariIni()}.xlsx`, { 'Akun Guru': [['Nama', 'Username', 'Password', 'Wali kelas']].concat(r.akun.map(a => [a.nama, a.username, a.password, a.wali])) }, { 'Akun Guru': kopAkun });
        pesan(r.pesan + ' File Excel sudah diunduh.');
      }).then(hitungCentang); // aksi() mengaktifkan tombol lagi; sesuaikan dengan jumlah centang
    };
    $$('[data-simpan]').forEach(b => b.onclick = () => { const tr = b.closest('tr'); aksi(b, async () => {
      pesan((await Api.panggil('pengguna_ubah', { id: tr.dataset.id, nama: $('[name=nama]', tr).value, peran: $('[name=peran]', tr).value, aktif: $('[name=aktif]', tr).checked, password: $('[name=password]', tr).value })).pesan); route();
    }); });
    $('#fT').onsubmit = (e) => { e.preventDefault(); const f = e.target; aksi($('button', f), async () => {
      pesan((await Api.panggil('pengguna_tambah', { nama: f.nama.value, username: f.username.value, password: f.password.value, peran: f.peran.value })).pesan); route();
    }); };
  } };

  // ---------- Hari libur ----------
  HAL.libur = { judul: 'Hari Libur', f: async (el) => {
    const d = await Api.panggil('libur_list');
    el.innerHTML = `<p class="redup">Pada hari libur kiosk tidak menerima absen, pesan "belum hadir" tidak dikirim, dan hari itu tidak dihitung di rekap. Hari sekolah mingguan diatur di <a href="#/pengaturan">Pengaturan</a>.</p>
<form class="baris" id="fL"><label>Dari <input type="date" name="dari" required></label><label>Sampai (opsional) <input type="date" name="sampai"></label>
<label>Keterangan <input name="keterangan" placeholder="mis. Libur semester" required></label><button class="btn utama">Tambah</button></form>
<div class="tabel-wrap"><table><thead><tr><th>Tanggal</th><th>Keterangan</th><th></th></tr></thead><tbody>
${d.map(l => `<tr><td>${tglIndo(l.tanggal, true)}</td><td>${esc(l.keterangan)}</td><td><button class="btn kecil bahaya" data-t="${l.tanggal}">Hapus</button></td></tr>`).join('') || '<tr><td colspan="3" class="redup">Belum ada hari libur.</td></tr>'}</tbody></table></div>`;
    $('#fL').onsubmit = (e) => { e.preventDefault(); const f = e.target; aksi($('button', f), async () => { pesan((await Api.panggil('libur_tambah', { dari: f.dari.value, sampai: f.sampai.value, keterangan: f.keterangan.value })).pesan); route(); }); };
    $$('[data-t]').forEach(b => b.onclick = () => aksi(b, async () => { pesan((await Api.panggil('libur_hapus', { tanggal: b.dataset.t })).pesan); route(); }));
  } };

  // ---------- Pesan WA ----------
  HAL.wa = { judul: 'Pesan WhatsApp', f: async (el, p) => {
    const tgl = p.tanggal || hariIni(), st = p.status || '';
    const d = await Api.panggil('wa_log', { tanggal: tgl, status: st });
    el.innerHTML = `<form class="baris" id="fWa"><label>Tanggal <input type="date" name="tanggal" value="${tgl}"></label>
  <label>Status <select name="status"><option value="">Semua</option>${['terkirim', 'gagal', 'diulang'].map(x => `<option${x === st ? ' selected' : ''}>${x}</option>`).join('')}</select></label></form>
<div class="baris"><button class="btn" id="ulang">Kirim ulang yang gagal hari ini</button><button class="btn" id="belum">Kirim pesan "belum hadir" sekarang</button></div>
<div class="tabel-wrap"><table><thead><tr><th>Waktu</th><th>Siswa</th><th>Jenis</th><th>Nomor</th><th>Status</th><th>Pesan</th></tr></thead><tbody>
${d.data.map(l => `<tr><td>${esc(l.waktu)}</td><td>${esc(l.nama)}</td><td>${l.jenis === 'hadir' ? 'Tiba' : 'Belum hadir'}</td><td>${esc(l.nomor)}</td>
  <td><span class="label ${l.status === 'terkirim' ? 'ok' : l.status === 'gagal' ? 'gagal' : ''}">${esc(l.status)}</span>${l.status === 'gagal' ? `<br><small>${esc(l.respon)}</small>` : ''}</td>
  <td><small style="white-space:pre-line">${esc(l.pesan)}…</small></td></tr>`).join('') || '<tr><td colspan="6" class="redup">Tidak ada pesan.</td></tr>'}</tbody></table></div>`;
    const f = $('#fWa'); f.onchange = () => pergi(`#/wa?tanggal=${f.tanggal.value}&status=${f.status.value}`);
    $('#ulang').onclick = (e) => aksi(e.target, async () => { pesan((await Api.panggil('wa_ulang')).pesan); route(); });
    $('#belum').onclick = (e) => { if (confirm('Kirim pesan "belum hadir" ke orang tua semua siswa yang belum tercatat hari ini?')) aksi(e.target, async () => { pesan((await Api.panggil('wa_kirim_belum_hadir')).pesan); route(); }); };
  } };

  // ---------- Pengaturan ----------
  HAL.pengaturan = { judul: 'Pengaturan', f: async (el) => {
    const s = await Api.panggil('pengaturan_get');
    const hari = s.hari_sekolah.split(',');
    const cek = (k) => s[k] === '1' ? ' checked' : '';
    el.innerHTML = `<form id="fP"><div class="dua-kolom">
<div class="kartu form"><b>Sekolah & jam masuk</b>
  <label>Nama sekolah <input name="nama_sekolah" value="${esc(s.nama_sekolah)}"></label>
  <label>Jam masuk <input type="time" name="jam_masuk" value="${esc(s.jam_masuk)}"></label>
  <label>Toleransi terlambat (menit) <input type="number" min="0" name="toleransi_menit" value="${esc(s.toleransi_menit)}"></label>
  <small>Siswa yang absen setelah jam masuk + toleransi tercatat terlambat. Menit terlambat dihitung dari jam masuk.</small>
  <label>Kiosk mulai menerima absen <input type="time" name="absen_buka" value="${esc(s.absen_buka)}"></label>
  <label>Kiosk berhenti menerima absen <input type="time" name="absen_tutup" value="${esc(s.absen_tutup)}"></label>
  <div><span class="redup">Hari sekolah</span><br>${['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'].map((h, i) => `<label class="cek" style="display:inline-flex!important;margin-right:.6rem"><input type="checkbox" name="hari" value="${i + 1}"${hari.includes(String(i + 1)) ? ' checked' : ''}> ${h}</label>`).join('')}</div></div>
<div class="kartu form"><b>Kiosk & pengenalan wajah</b>
  <label>Ambang kemiripan wajah (0.30–0.65) <input name="ambang_wajah" value="${esc(s.ambang_wajah)}" inputmode="decimal"></label>
  <small>Makin kecil makin ketat. 0.50 cocok untuk awal. Bila ada siswa tertukar, turunkan ke 0.45. Bila sering tidak dikenali, naikkan ke 0.55 atau tambah sampel wajah.</small>
  <label class="cek"><input type="checkbox" name="cek_kedip"${cek('cek_kedip')}> Wajib berkedip saat absen (mencegah absen pakai foto)</label>
  <label>Alamat kiosk untuk tablet <input readonly id="urlKiosk" value="${esc(urlKiosk(s.kiosk_token))}" onclick="this.select()"></label>
  <div><button type="button" class="btn kecil" id="tokenBaru">Buat alamat kiosk baru</button></div>
  <small>Alamat ini berisi kode rahasia. Hanya pasang di tablet sekolah.</small></div></div>
<div class="kartu form"><b>Notifikasi WhatsApp ke orang tua (lewat Fonnte)</b>
  <label class="cek"><input type="checkbox" name="wa_aktif"${cek('wa_aktif')}> Aktifkan notifikasi WA</label>
  <div class="dua-kolom"><div class="form">
    <label>Token Fonnte <input name="wa_token" value="${esc(s.wa_token)}" autocomplete="off"></label>
    <label class="cek"><input type="checkbox" name="wa_kirim_hadir"${cek('wa_kirim_hadir')}> Kirim pesan saat siswa tiba (termasuk info terlambat)</label>
    <label class="cek"><input type="checkbox" name="wa_kirim_absen"${cek('wa_kirim_absen')}> Kirim pesan bila siswa belum tercatat hadir</label>
    <label>Jam kirim pesan "belum hadir" <input type="time" name="jam_notif_absen" value="${esc(s.jam_notif_absen)}"></label>
    <small>Pesan dikirim otomatis paling lambat 5 menit setelah jam ini. Siswa yang sudah diisi S/I oleh wali kelas tidak dikirimi pesan.</small></div>
  <div class="form"><label>Pesan saat tiba <textarea name="tpl_hadir" rows="6">${esc(s.tpl_hadir)}</textarea></label>
    <label>Tambahan bila terlambat (masuk ke {telat}) <textarea name="tpl_telat" rows="2">${esc(s.tpl_telat)}</textarea></label>
    <label>Pesan belum hadir <textarea name="tpl_absen" rows="6">${esc(s.tpl_absen)}</textarea></label>
    <small>Kode: {nama} {kelas} {ortu} {tanggal} {jam} {menit} {telat} {sekolah}. Teks di antara *bintang* jadi tebal di WhatsApp.</small></div></div></div>
<button class="btn utama">Simpan pengaturan</button></form>
<h2>Tes kirim WA</h2><form class="baris" id="fTes"><label>Nomor tujuan <input name="nomor" placeholder="08xxxxxxxxxx" inputmode="tel" required></label><button class="btn">Kirim pesan tes</button></form>`;
    $('#fP').onsubmit = (e) => { e.preventDefault(); const f = e.target; aksi($('button.utama', f), async () => {
      const data = {};
      ['nama_sekolah', 'jam_masuk', 'toleransi_menit', 'absen_buka', 'absen_tutup', 'ambang_wajah', 'wa_token', 'jam_notif_absen', 'tpl_hadir', 'tpl_telat', 'tpl_absen'].forEach(k => data[k] = f[k].value);
      ['cek_kedip', 'wa_aktif', 'wa_kirim_hadir', 'wa_kirim_absen'].forEach(k => data[k] = f[k].checked ? '1' : '0');
      data.hari_sekolah = $$('[name=hari]:checked', f).map(c => c.value).join(',') || '1,2,3,4,5';
      pesan((await Api.panggil('pengaturan_simpan', { data })).pesan); S = await Api.panggil('awal');
    }); };
    $('#tokenBaru').onclick = (e) => { if (confirm('Buat alamat kiosk baru? Alamat lama tidak bisa dipakai lagi.')) aksi(e.target, async () => { const r = await Api.panggil('token_kiosk_baru'); $('#urlKiosk').value = urlKiosk(r.kiosk_token); pesan(r.pesan); }); };
    $('#fTes').onsubmit = (e) => { e.preventDefault(); aksi($('button', e.target), async () => { const r = await Api.panggil('wa_tes', { nomor: e.target.nomor.value }); pesan(r.pesan, r.ok ? 'ok' : 'err'); }); };
  } };

  // ---------- Akun ----------
  HAL.akun = { judul: 'Akun Saya', f: async (el) => {
    el.innerHTML = `<div class="kartu" style="max-width:420px"><p><b>${esc(S.user.nama)}</b><br><span class="redup">Username: ${esc(S.user.username)} · ${isAdmin() ? 'Admin' : 'Guru'}</span></p>
<form class="form" id="fA"><label>Password lama <input type="password" name="lama" required></label><label>Password baru <input type="password" name="baru" required minlength="6"></label>
<label>Ulangi password baru <input type="password" name="ulang" required minlength="6"></label><button class="btn utama">Ganti password</button></form></div>`;
    $('#fA').onsubmit = (e) => { e.preventDefault(); const f = e.target; if (f.baru.value !== f.ulang.value) return pesan('Ulangi password baru dengan sama persis.', 'err');
      aksi($('button', f), async () => { pesan((await Api.panggil('akun_password', { lama: f.lama.value, baru: f.baru.value })).pesan); f.reset(); }); };
  } };

  // Aplikasi lengkap hanya untuk admin; guru diarahkan ke aplikasi kamera
  function arahkanGuru() {
    if (S && S.user.peran !== 'admin') { location.replace(S.user.wali.length ? 'harian/' : 'mapel/'); return true; }
    return false;
  }
  // ---------- Mulai ----------
  // Data dasar (termasuk S.hari_ini) hanya diambil saat login/buka aplikasi.
  // Bila tab dibiarkan terbuka melewati tengah malam, ambil ulang supaya "hari ini" ikut berganti.
  let tglDimuat = hariIniLokal();
  function cekGantiHari(gambarUlang) {
    if (!S || hariIniLokal() === tglDimuat) return;
    tglDimuat = hariIniLokal();
    Api.panggil('awal', {}, { diam: true }).then(r => { S = r; if (gambarUlang) route(); }).catch(() => { tglDimuat = ''; });
  }

  async function mulai() {
    window.addEventListener('hashchange', route);
    // Saat tab kembali dibuka: perbarui data & tampilan. Selama tab terbuka: cek tiap menit tanpa mengganggu form.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) cekGantiHari(true); });
    setInterval(() => cekGantiHari(false), 60000);
    if (!Api.ambilToken()) return keLogin();
    document.body.innerHTML = '<div class="isi">' + memuat('Menghubungkan ke server…') + '</div>';
    try { S = await Api.panggil('awal'); if (arahkanGuru()) return; route(); }
    catch (e) { if (!S) keLogin(Api.ambilToken() ? e.message : ''); }
  }

  return { mulai, keLogin, pesan, get S() { return S; } };
})();

// =====================================================================
// PENDAFTARAN WAJAH (dipakai halaman "Daftarkan Wajah")
// =====================================================================
const DaftarWajah = (() => {
  let siap = false, merekam = false, sampel = [], arah = 'user', aktif = false;
  const $ = (id) => document.getElementById(id);
  const opsiDeteksi = () => new Wajah.fa.SsdMobilenetv1Options({ minConfidence: 0.5 });
  const arahan = ['Lihat lurus ke kamera', 'Miringkan kepala sedikit ke kiri', 'Miringkan kepala sedikit ke kanan'];
  const cermin = () => arah === 'user';
  function pesan(t, jenis = 'info') { const el = $('status'); if (el) { el.className = 'flash ' + jenis; el.textContent = t; } }
  function tampilSampel() { $('sampel').innerHTML = sampel.map(s => `<img src="${s.foto}" alt="">`).join(''); $('simpan').disabled = sampel.length < 1 || merekam; }
  function infoSiswa() { const o = $('pilihSiswa').selectedOptions[0]; $('infoN').textContent = +o.dataset.n ? `${o.dataset.n} sampel tersimpan` : 'belum terdaftar'; sampel = []; tampilSampel(); }
  function geser(d) { const p = $('pilihSiswa'), i = p.selectedIndex + d; if (i >= 0 && i < p.options.length) { p.selectedIndex = i; infoSiswa(); } }

  async function loopTampil() {
    const video = $('video');
    if (!video || !document.body.contains(video)) { aktif = false; return; } // halaman sudah berganti
    if (siap && !merekam && video.readyState >= 2) {
      const d = await Wajah.fa.detectAllFaces(video, opsiDeteksi());
      Wajah.gambarKotak($('lapis'), video, d[0] ? d[0].box : null, d.length === 1 ? '#3ddc97' : '#ffb020', d.length > 1 ? 'Lebih dari 1 wajah' : '', cermin());
    }
    setTimeout(loopTampil, 300);
  }

  async function ambilSatu(petunjuk) {
    const video = $('video'), batas = Date.now() + 8000;
    while (Date.now() < batas) {
      const semua = await Wajah.fa.detectAllFaces(video, opsiDeteksi()).withFaceLandmarks().withFaceDescriptors();
      if (semua.length === 1) {
        const f = semua[0], box = f.detection.box, besar = box.width >= video.videoWidth * 0.22;
        Wajah.gambarKotak($('lapis'), video, box, besar ? '#3ddc97' : '#ffb020', besar ? petunjuk : 'Dekatkan wajah', cermin());
        if (besar && f.detection.score >= 0.8) return { descriptor: Array.from(f.descriptor), foto: Wajah.potong(video, box) };
      } else Wajah.gambarKotak($('lapis'), video, semua[0] ? semua[0].detection.box : null, '#ffb020', semua.length > 1 ? 'Hanya 1 orang' : '', cermin());
      await new Promise(r => setTimeout(r, 120));
    }
    return null;
  }

  async function rekam() {
    merekam = true; sampel = []; tampilSampel(); $('rekam').disabled = true;
    for (let i = 0; i < 3; i++) {
      pesan(`Sampel ${i + 1}/3: ${arahan[i]}`);
      await new Promise(r => setTimeout(r, i ? 900 : 300));
      const s = await ambilSatu(arahan[i]);
      if (!s) { pesan('Wajah tidak terdeteksi dengan jelas. Pastikan cahaya cukup dan wajah menghadap kamera, lalu klik Rekam lagi.', 'err'); break; }
      sampel.push(s); tampilSampel();
    }
    merekam = false; $('rekam').disabled = false; tampilSampel();
    if (sampel.length === 3) pesan('3 sampel siap. Klik Simpan.', 'ok');
  }

  async function simpan(paksa = false) {
    const p = $('pilihSiswa');
    $('simpan').disabled = true; pesan('Menyimpan…');
    try {
      const j = await Api.panggil('wajah_simpan', { siswa_id: p.value, descriptors: sampel.map(s => s.descriptor), fotos: sampel.map(s => s.foto), ganti: $('ganti').checked, paksa });
      if (!j.ok) {
        if (j.mirip && confirm(j.pesan + '\n\nTetap simpan?')) return simpan(true);
        pesan(j.pesan, 'err'); $('simpan').disabled = false; return;
      }
      const o = p.selectedOptions[0];
      o.dataset.n = j.jumlah; o.textContent = '✓ ' + o.textContent.replace(/^✓ /, '');
      $('ganti').checked = false;
      if ($('lanjut').checked) {
        const b = [...p.options].findIndex((x, i) => i > p.selectedIndex && !+x.dataset.n);
        if (b >= 0) { p.selectedIndex = b; infoSiswa(); pesan(j.pesan + ' Lanjut: ' + p.selectedOptions[0].textContent, 'ok'); return; }
        pesan(j.pesan + ' Semua siswa di rombel ini sudah terdaftar.', 'ok');
      } else pesan(j.pesan, 'ok');
      sampel = []; tampilSampel(); infoSiswa();
    } catch (e) { pesan('Gagal menyimpan: ' + e.message, 'err'); $('simpan').disabled = false; }
  }

  async function dariFoto(files) {
    for (const f of [...files].slice(0, Math.max(0, 3 - sampel.length))) {
      const img = await Wajah.fa.bufferToImage(f);
      const semua = await Wajah.fa.detectAllFaces(img, opsiDeteksi()).withFaceLandmarks().withFaceDescriptors();
      if (semua.length !== 1) { pesan(`Foto ${f.name}: harus berisi tepat 1 wajah (terdeteksi ${semua.length}).`, 'err'); continue; }
      sampel.push({ descriptor: Array.from(semua[0].descriptor), foto: Wajah.potong(img, semua[0].detection.box) });
    }
    tampilSampel();
    if (sampel.length) pesan(`${sampel.length} sampel dari foto siap. Klik Simpan.`, 'ok');
    $('fileFoto').value = '';
  }

  async function nyalakan() {
    const video = $('video');
    $('bingkai').classList.toggle('cermin', cermin());
    await Wajah.nyalakanKamera(video, arah);
  }

  async function mulai() {
    siap = false; merekam = false; sampel = [];
    $('pilihSiswa').onchange = infoSiswa;
    $('sebelum').onclick = () => geser(-1); $('berikut').onclick = () => geser(1);
    $('rekam').onclick = rekam;
    $('ulang').onclick = () => { sampel = []; tampilSampel(); pesan('Sampel dikosongkan.'); };
    $('simpan').onclick = () => simpan(false);
    $('fileFoto').onchange = (e) => { if (siap) dariFoto(e.target.files); else pesan('Tunggu model pengenal wajah selesai dimuat.', 'err'); };
    $('gantiKamera').onclick = async () => { arah = arah === 'user' ? 'environment' : 'user'; try { await nyalakan(); pesan(arah === 'user' ? 'Kamera depan.' : 'Kamera belakang.', 'ok'); } catch (e) { pesan(e.message, 'err'); } };
    infoSiswa();
    let kameraOk = false, modelOk = false, galat = '', tahap = 'Memuat model pengenal wajah…';
    const awal = Date.now();
    const info = () => {
      if (galat) return pesan('Kamera tidak bisa dibuka: ' + galat + (modelOk ? ' Anda masih bisa memakai foto.' : ''), 'err');
      if (!modelOk) pesan((kameraOk ? 'Kamera menyala. ' : 'Menyalakan kamera… ') + `${tahap} (${Math.round((Date.now() - awal) / 1000)} detik)`);
    };
    const tik = setInterval(info, 1000);
    const kamera = nyalakan().then(() => { kameraOk = true; info(); }).catch(e => { galat = e.message; info(); });
    try {
      await Wajah.muatModel(['ssd'], t => { tahap = t; info(); });
      const c = document.createElement('canvas'); c.width = c.height = 128;
      await Wajah.fa.detectAllFaces(c, opsiDeteksi());
      modelOk = true;
    } catch (e) { clearInterval(tik); pesan('Gagal memuat model pengenal wajah: ' + e.message, 'err'); return; }
    await kamera; clearInterval(tik);
    siap = true;
    if (!kameraOk) { info(); return; }
    $('rekam').disabled = false;
    pesan(`Kamera siap (${Math.round((Date.now() - awal) / 1000)} detik). Pilih siswa lalu klik Rekam wajah.`, 'ok');
    if (!aktif) { aktif = true; loopTampil(); }
  }
  return { mulai };
})();
