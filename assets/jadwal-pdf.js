// Membaca PDF "Jadwal Per Guru" hasil aSc Timetables menjadi daftar jadwal mengajar.
// Hasil: { periode: {ke: {mulai, selesai}}, entri: [{guru, hari, ke: [..], rombel, mapel}], peringatan: [..] }
(function (root) {
  const HARI = { se: [1, 2], ra: [3], ka: [4], ju: [5], sa: [6], mi: [7] };

  function ambilItem(tc, tinggi) {
    return tc.items.filter(i => i.str && i.str.trim()).map(i => ({
      s: i.str.trim(), x: i.transform[4], y: tinggi - i.transform[5], w: i.width, z: Math.abs(i.transform[3]) || Math.abs(i.transform[0]),
    })).map(i => Object.assign(i, { cx: i.x + i.w / 2 }));
  }

  function bacaPanel(judul, items, periode, peringatan) {
    const guru = judul.s.replace(/^Guru\s+/i, '').trim();
    // Kolom: nomor jam pelajaran + kolom istirahat (untuk batas kolom)
    const kepala = items.filter(i => i.y < judul.y + 45 && i.y > judul.y);
    const kolom = [];
    kepala.forEach(i => {
      if (/^\d{1,2}$/.test(i.s) && i.z > 6 && i.z < 10) kolom.push({ ke: Number(i.s), cx: i.cx });
      else if (/istirahat|sholat|dzuhur|ishoma|break/i.test(i.s)) kolom.push({ ke: null, cx: i.cx });
    });
    if (kolom.length < 3) { peringatan.push('Kepala tabel tidak terbaca untuk ' + guru); return []; }
    kolom.sort((a, b) => a.cx - b.cx);
    kolom.forEach((k, j) => {
      const kiri = j ? (kolom[j - 1].cx + k.cx) / 2 : k.cx - (kolom[1].cx - k.cx) / 2;
      const kanan = j < kolom.length - 1 ? (k.cx + kolom[j + 1].cx) / 2 : k.cx + (k.cx - kolom[j - 1].cx) / 2;
      k.kiri = kiri; k.kanan = kanan;
    });
    const kolomDi = (x) => kolom.find(k => x >= k.kiri && x < k.kanan);
    // Jam mulai-selesai tiap jam pelajaran
    kepala.filter(i => /^\d{1,2}[:.]\d{2}\s*-\s*\d{1,2}[:.]\d{2}$/.test(i.s)).forEach(i => {
      const k = kolomDi(i.cx);
      if (k && k.ke !== null && !periode[k.ke]) {
        const [a, b] = i.s.split('-').map(t => t.trim().replace('.', ':').padStart(5, '0'));
        periode[k.ke] = { mulai: a, selesai: b };
      }
    });
    // Baris hari
    const labelHari = items.filter(i => i.z > 12 && /^(se|ra|ka|ju|sa|mi)$/i.test(i.s)).sort((a, b) => a.y - b.y);
    const dipakai = {};
    const baris = labelHari.map(l => {
      const pilih = HARI[l.s.toLowerCase()];
      const hari = pilih.find(h => !dipakai[h]) || pilih[pilih.length - 1];
      dipakai[hari] = 1;
      return { hari, cy: l.y - l.z / 3 };
    });
    if (!baris.length) { peringatan.push('Baris hari tidak terbaca untuk ' + guru); return []; }
    const jarak = baris.length > 1 ? baris[1].cy - baris[0].cy : 45;
    baris.forEach((b, j) => { b.atas = j ? (baris[j - 1].cy + b.cy) / 2 : b.cy - jarak / 2; b.bawah = j < baris.length - 1 ? (b.cy + baris[j + 1].cy) / 2 : b.cy + jarak / 2; });
    const barisDi = (y) => baris.find(b => y >= b.atas && y < b.bawah);

    // Isi sel: label mapel (huruf kecil, di kiri atas sel) + teks "Kelas X-Y" (di tengah sel)
    const isi = items.filter(i => i.y > judul.y + 40 && !labelHari.includes(i));
    const kelas = [];
    const terpakai = new Set();
    isi.forEach(i => {
      let m = i.s.match(/^Kelas\s+(.+)$/i);
      if (m) { kelas.push({ rombel: m[1].trim(), cx: i.cx, y: i.y }); terpakai.add(i); return; }
      if (/^Kelas$/i.test(i.s)) {
        const n = isi.find(j => j !== i && !terpakai.has(j) && /^\d/.test(j.s) && j.y > i.y + 3 && j.y < i.y + 16 && Math.abs(j.cx - i.cx) < 10);
        if (n) { kelas.push({ rombel: n.s, cx: i.cx, y: i.y }); terpakai.add(i); terpakai.add(n); }
      }
    });
    let mapel = isi.filter(i => !terpakai.has(i) && i.z < 7.5 && i.z > 4 && !/^\d/.test(i.s) && !/^Kelas/i.test(i.s) && !/menghasilkan|timetables/i.test(i.s));
    // nama mapel yang terpotong menjadi dua baris di kotak sempit (mis. "IPS_Ge" + "o")
    mapel.sort((a, b) => a.y - b.y || a.x - b.x);
    const sambungan = new Set();
    mapel.forEach(a => {
      if (sambungan.has(a)) return;
      let akhir = a;
      for (;;) {
        const b = mapel.find(o => o !== akhir && !sambungan.has(o) && o !== a && Math.abs(o.x - a.x) < 4 && o.y - akhir.y > 2 && o.y - akhir.y < 9);
        if (!b) break;
        a.s += b.s; sambungan.add(b); akhir = b;
      }
    });
    mapel = mapel.filter(m => !sambungan.has(m));
    const hasil = [];
    mapel.forEach(mp => {
      const b = barisDi(mp.y + 4);
      if (!b) return;
      const sejajar = mapel.filter(o => o !== mp && Math.abs(o.y - mp.y) < 3 && o.x > mp.x).sort((p, q) => p.x - q.x)[0];
      const calon = kelas.filter(k => k.y > mp.y && k.y < b.bawah + 6 && k.cx > mp.x && (!sejajar || k.cx < sejajar.x)).sort((p, q) => p.cx - q.cx)[0];
      if (!calon) { if (!/piket/i.test(mp.s)) peringatan.push(`Kelas tidak terbaca: ${guru}, ${mp.s} (${['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][b.hari]})`); return; }
      const kiri = mp.x - 1.4, kanan = 2 * calon.cx - kiri;
      const ke = kolom.filter(k => k.ke !== null && k.cx > kiri && k.cx < kanan).map(k => k.ke);
      if (!ke.length) { const k = kolomDi(mp.x + 3); if (k && k.ke !== null) ke.push(k.ke); }
      if (!ke.length) return;
      hasil.push({ guru, hari: b.hari, ke, rombel: calon.rombel, mapel: mp.s });
    });
    return hasil;
  }

  async function bacaJadwalPdf(data, pdfjsLib) {
    const doc = await pdfjsLib.getDocument({ data }).promise;
    const periode = {}, entri = [], peringatan = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const pg = await doc.getPage(n);
      const vp = pg.getViewport({ scale: 1 });
      const items = ambilItem(await pg.getTextContent(), vp.height);
      const judul = items.filter(i => /^Guru\s+/i.test(i.s) && i.z > 10);
      judul.forEach(j => {
        const kiriHalaman = j.cx < vp.width / 2;
        const bawahnya = judul.filter(o => o !== j && (o.cx < vp.width / 2) === kiriHalaman && o.y > j.y).sort((a, b) => a.y - b.y)[0];
        const batasBawah = bawahnya ? bawahnya.y - 25 : vp.height;
        const milik = items.filter(i => i !== j && (i.cx < vp.width / 2) === kiriHalaman && i.y > j.y - 2 && i.y < batasBawah);
        bacaPanel(j, milik, periode, peringatan).forEach(e => entri.push(e));
      });
    }
    // gabungkan sel yang berdampingan untuk guru, hari, kelas, mapel yang sama (mis. jam 1 dan 2 terpisah kotak)
    entri.sort((a, b) => a.guru.localeCompare(b.guru) || a.hari - b.hari || a.ke[0] - b.ke[0]);
    const gabung = [];
    entri.forEach(e => {
      const t = gabung[gabung.length - 1];
      if (t && t.guru === e.guru && t.hari === e.hari && t.rombel === e.rombel && t.mapel === e.mapel && e.ke[0] === t.ke[t.ke.length - 1] + 1) t.ke = t.ke.concat(e.ke);
      else gabung.push({ guru: e.guru, hari: e.hari, ke: e.ke.slice(), rombel: e.rombel, mapel: e.mapel });
    });
    return { periode, entri: gabung, peringatan };
  }

  root.bacaJadwalPdf = bacaJadwalPdf;
  if (typeof module !== 'undefined') module.exports = { bacaJadwalPdf };
})(typeof window !== 'undefined' ? window : globalThis);
