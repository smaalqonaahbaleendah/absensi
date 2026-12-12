// Fungsi bersama untuk pendaftaran wajah dan kiosk.
const Wajah = (() => {
  const fa = window.faceapi;
  const dasar = (window.DASAR || '') + 'assets/models';
  let backend = '';

  // Pilih mesin hitung: WebGL (GPU, tercepat) → WASM → CPU
  async function siapkanBackend() {
    try { fa.tf.setWasmPaths?.(new URL((window.DASAR || '') + 'assets/wasm/', location.href).href); } catch (e) {}
    for (const b of ['webgl', 'wasm', 'cpu']) {
      try { if (await fa.tf.setBackend(b)) { await fa.tf.ready(); backend = b; return b; } } catch (e) {}
    }
  }

  async function ambil(url, detik) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), detik * 1000);
    try {
      const r = await fetch(url, { signal: ac.signal, cache: 'force-cache' });
      if (r.status === 404) throw new Error(`File ${url.split('/').pop()} tidak ditemukan. Pastikan folder assets/models ikut diunggah.`);
      if (!r.ok) throw new Error(`File ${url.split('/').pop()} gagal dimuat (HTTP ${r.status}).`);
      return r;
    } catch (e) {
      if (e.name === 'AbortError') throw new Error(`File ${url.split('/').pop()} tidak selesai dimuat dalam ${detik} detik. Periksa internet, lalu muat ulang halaman.`);
      throw e;
    } finally { clearTimeout(t); }
  }

  const NAMA_MODEL = {
    tinyFaceDetector: ['tiny_face_detector_model', 'pendeteksi wajah'],
    ssdMobilenetv1: ['ssd_mobilenetv1_model', 'pendeteksi wajah'],
    faceLandmark68Net: ['face_landmark_68_model', 'titik wajah'],
    faceRecognitionNet: ['face_recognition_model', 'pengenal wajah'],
  };

  async function muatModel(jenis, kabar = () => {}) {
    kabar('Menyiapkan mesin hitung…');
    await siapkanBackend();
    const daftar = [];
    if (jenis.includes('tiny')) daftar.push('tinyFaceDetector');
    if (jenis.includes('ssd')) daftar.push('ssdMobilenetv1');
    daftar.push('faceLandmark68Net', 'faceRecognitionNet');
    for (let i = 0; i < daftar.length; i++) {
      const net = fa.nets[daftar[i]];
      if (net.isLoaded) continue;
      const [file, label] = NAMA_MODEL[daftar[i]];
      kabar(`Memuat model ${i + 1}/${daftar.length} (${label})…`);
      const manifest = await (await ambil(`${dasar}/${file}-weights_manifest.json`, 30)).json();
      const bagian = [];
      for (const g of manifest) for (const p of g.paths) bagian.push(await (await ambil(`${dasar}/${p}`, 120)).arrayBuffer());
      const gabung = new Uint8Array(bagian.reduce((a, b) => a + b.byteLength, 0));
      let pos = 0;
      for (const b of bagian) { gabung.set(new Uint8Array(b), pos); pos += b.byteLength; }
      net.loadFromWeightMap(fa.tf.io.decodeWeights(gabung.buffer, manifest.flatMap(g => g.weights)));
    }
    kabar('Menyiapkan pengenal wajah…');
  }

  let aliran = null;
  /** arah: 'user' (kamera depan) atau 'environment' (kamera belakang) */
  async function nyalakanKamera(video, arah = 'user') {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(location.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(location.hostname)
        ? 'Kamera diblokir karena halaman dibuka lewat http://. Buka lewat alamat https://.'
        : 'Browser ini tidak mendukung kamera. Gunakan Google Chrome versi terbaru.');
    }
    if (aliran) aliran.getTracks().forEach(t => t.stop());
    try {
      aliran = await navigator.mediaDevices.getUserMedia({ video: { facingMode: arah, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    } catch (e) {
      const arti = {
        NotAllowedError: 'Izin kamera ditolak. Ketuk ikon gembok/kamera di kiri alamat browser, pilih "Izinkan", lalu muat ulang halaman.',
        NotFoundError: 'Kamera tidak ditemukan.',
        NotReadableError: 'Kamera sedang dipakai aplikasi lain (Zoom, Meet, WhatsApp, aplikasi Kamera). Tutup aplikasi itu lalu muat ulang halaman.',
        AbortError: 'Kamera gagal dinyalakan, kemungkinan sedang dipakai aplikasi lain.',
        OverconstrainedError: 'Kamera tidak mendukung pengaturan yang diminta.',
        SecurityError: 'Browser memblokir kamera. Buka lewat alamat https://.',
      };
      throw new Error(arti[e.name] || (e.name + ': ' + e.message));
    }
    video.srcObject = aliran;
    await new Promise(r => (video.onloadedmetadata = r));
    await video.play();
    return aliran;
  }

  // Eye Aspect Ratio: kecil saat mata tertutup
  function ear(lm) {
    const p = lm.positions;
    const d = (a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y);
    const mata = (i) => (d(i + 1, i + 5) + d(i + 2, i + 4)) / (2 * d(i, i + 3));
    return (mata(36) + mata(42)) / 2;
  }

  function potong(sumber, box, ukuran = 120) {
    const c = document.createElement('canvas');
    c.width = c.height = ukuran;
    const s = Math.max(box.width, box.height) * 1.35;
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    c.getContext('2d').drawImage(sumber, cx - s / 2, cy - s / 2, s, s, 0, 0, ukuran, ukuran);
    return c.toDataURL('image/jpeg', 0.75);
  }

  function jarak(a, b) {
    let s = 0;
    for (let i = 0; i < 128; i++) { const d = a[i] - b[i]; s += d * d; }
    return Math.sqrt(s);
  }

  /** Gambar kotak wajah di atas video. cermin = video ditampilkan seperti cermin (kamera depan). */
  function gambarKotak(canvas, video, box, warna, teks, cermin = true) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (!box || !video.videoWidth) return;
    const sk = Math.max(w / video.videoWidth, h / video.videoHeight);
    const ox = (w - video.videoWidth * sk) / 2, oy = (h - video.videoHeight * sk) / 2;
    const x = box.x * sk + ox, y = box.y * sk + oy, bw = box.width * sk, bh = box.height * sk;
    ctx.strokeStyle = warna; ctx.lineWidth = 4;
    ctx.strokeRect(x, y, bw, bh);
    if (teks) {
      ctx.save();
      ctx.font = 'bold 18px system-ui'; ctx.fillStyle = warna;
      if (cermin) { ctx.scale(-1, 1); ctx.fillText(teks, -(x + bw), Math.max(20, y - 8)); }
      else ctx.fillText(teks, x, Math.max(20, y - 8));
      ctx.restore();
    }
  }

  function matikan() { if (aliran) { aliran.getTracks().forEach(t => t.stop()); aliran = null; } }

  return { fa, matikan, muatModel, backend: () => backend, nyalakanKamera, ear, potong, jarak, gambarKotak };
})();
