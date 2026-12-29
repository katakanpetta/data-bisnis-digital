const API_URL = "https://script.google.com/macros/s/AKfycbzFsW48ZS-6xk4_Hz9KlD6-6eNR_J07VJxO3DFrQ_NG3yRzSfb5SKoHOCyartSP3_Jg/exec";
const SESI_MS = 6 * 60 * 60 * 1000;
const KAS_PER_MINGGU = 5000;
const KAS_MULAI = "2026-09-07";

let data = {};
let tabAktif = "beranda";
let bulanDipilih = new Date().toISOString().slice(0, 7);
let matkulKelompok = "";
let bulanKalender = new Date().toISOString().slice(0, 7);
let tglTerpilih = new Date().toISOString().slice(0, 10);

const isi = document.querySelector("#isi");
const menuAdmin = document.querySelector("#menu-admin");
const tombolAdmin = document.querySelector("#tombol-admin");
const dialogLogin = document.querySelector("#dialog-login");
const sidebar = document.querySelector("#sidebar");
const penutup = document.querySelector("#penutup");

document.querySelector('[data-tab="kas"]').textContent = "Keuangan";
document.querySelector('[data-tab="kelola-kas"]').textContent = "Kelola Keuangan";
document.querySelector('[data-tab="kelola-event"]').hidden = true;

const JUDUL = {
  beranda: "Beranda", tugas: "Tugas", jadwal: "Jadwal & Dosen",
  mahasiswa: "Mahasiswa", kelompok: "Kelompok", kas: "Keuangan",
  pengumuman: "Pengumuman", kalender: "Kalender", dashboard: "Dashboard Admin",
  "kelola-kas": "Kelola Keuangan", "kelola-tugas": "Kelola Tugas"
};

const rupiah = n => "Rp" + Number(n || 0).toLocaleString("id-ID");
const SEMINGGU = 7 * 24 * 60 * 60 * 1000;

function seninDari(tgl) {
  const d = new Date(tgl + "T00:00:00");
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
const kunciBulan = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
const namaBulan = kunci =>
  new Date(kunci + "-02T00:00:00").toLocaleDateString("id-ID", { month: "long", year: "numeric" });
const tanggalIndo = tgl =>
  new Date(tgl + "T00:00:00").toLocaleDateString("id-ID",
    { day: "numeric", month: "long", year: "numeric" });

function statusDeadline(deadline) {
  const hariIni = new Date(); hariIni.setHours(0, 0, 0, 0);
  const batas = new Date(deadline + "T00:00:00");
  const sisa = Math.round((batas - hariIni) / (24 * 60 * 60 * 1000));
  if (sisa < 0) return `<span class="nunggak">Lewat ${-sisa} hari</span>`;
  if (sisa === 0) return `<span style="color:#ea580c;font-weight:700">Hari ini!</span>`;
  if (sisa <= 2) return `<span style="color:#ea580c;font-weight:700">Sisa ${sisa} hari</span>`;
  return `<span style="color:#64748b">Sisa ${sisa} hari</span>`;
}

function daftarSenin() {
  const hasil = [];
  let d = seninDari(KAS_MULAI);
  const batas = seninDari(new Date().toISOString().slice(0, 10));
  while (d <= batas) {
    hasil.push(new Date(d));
    d = new Date(d.getTime() + SEMINGGU);
  }
  return hasil;
}

// ----- Kas -----
const mulaiKas = m => seninDari(m["Mulai Kas"] || KAS_MULAI);
function mingguUntuk(m) {
  const mulai = mulaiKas(m);
  const batas = seninDari(new Date().toISOString().slice(0, 10));
  return batas < mulai ? 0 : Math.floor((batas - mulai) / SEMINGGU) + 1;
}
const tagihanKas = m => mingguUntuk(m) * KAS_PER_MINGGU;
const kasMasuk = () => (data.Kas || []).filter(k => k.Jenis === "Masuk");
const kasKeluar = () => (data.Kas || []).filter(k => k.Jenis === "Keluar");
const totalMasuk = () => kasMasuk().reduce((s, k) => s + Number(k.Jumlah || 0), 0);
const totalKeluar = () => kasKeluar().reduce((s, k) => s + Number(k.Jumlah || 0), 0);
const dibayarKas = nama => kasMasuk()
  .filter(k => k.Nama === nama)
  .reduce((s, k) => s + Number(k.Jumlah || 0), 0);
const kurangKas = m => Math.max(0, tagihanKas(m) - dibayarKas(m["Nama Lengkap"]));

function statusMinggu(m, senin) {
  const mulai = mulaiKas(m);
  if (senin < mulai) return "blm-masuk";
  const urutan = Math.floor((senin - mulai) / SEMINGGU);
  const bayar = dibayarKas(m["Nama Lengkap"]);
  if (bayar >= (urutan + 1) * KAS_PER_MINGGU) return "lunas";
  if (bayar > urutan * KAS_PER_MINGGU) return "sebagian";
  return "belum";
}

// ----- Event -----
const daftarEvent = () => data.Event || [];
function targetEvent(ev, nama) {
  const khusus = (data["Event Target"] || [])
    .find(t => t["Nama Event"] === ev["Nama Event"] && t["Nama Mahasiswa"] === nama);
  return Number(khusus ? khusus.Target : ev["Target Default"] || 0);
}
const dibayarEvent = (namaEvent, nama) => (data["Event Bayar"] || [])
  .filter(b => b["Nama Event"] === namaEvent && b["Nama Mahasiswa"] === nama)
  .reduce((s, b) => s + Number(b.Jumlah || 0), 0);
const kurangEvent = (ev, nama) =>
  Math.max(0, targetEvent(ev, nama) - dibayarEvent(ev["Nama Event"], nama));
const totalKurangEvent = nama =>
  daftarEvent().reduce((s, ev) => s + kurangEvent(ev, nama), 0);

// Sidebar di HP
document.querySelector("#tombol-menu").addEventListener("click", () => {
  sidebar.classList.add("buka");
  penutup.classList.add("tampil");
});
penutup.addEventListener("click", tutupSidebar);
function tutupSidebar() {
  sidebar.classList.remove("buka");
  penutup.classList.remove("tampil");
}

// ---------- Login admin ----------
function sesi() {
  try {
    const s = JSON.parse(sessionStorage.getItem("admin"));
    if (!s) return null;
    if (Date.now() - s.masuk > SESI_MS) { sessionStorage.removeItem("admin"); return null; }
    return s;
  } catch { return null; }
}
function gambarLogin() {
  const login = !!sesi();
  menuAdmin.hidden = !login;
  tombolAdmin.textContent = login ? "Keluar admin" : "Login admin";
}
tombolAdmin.addEventListener("click", () => {
  if (sesi()) {
    sessionStorage.removeItem("admin");
    gambarLogin();
    tampilkan("beranda");
  } else {
    document.querySelector("#login-error").textContent = "";
    dialogLogin.showModal();
  }
});
document.querySelector("#login-batal").addEventListener("click", () => dialogLogin.close());
document.querySelector("#form-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pin = e.target.pin.value;
  const hasil = await kirim({ pin, action: "cekPin" });
  if (hasil.ok) {
    sessionStorage.setItem("admin", JSON.stringify({ pin, masuk: Date.now() }));
    dialogLogin.close();
    e.target.reset();
    gambarLogin();
    tampilkan("dashboard");
  } else {
    document.querySelector("#login-error").textContent = hasil.pesan || "PIN salah";
  }
});

// ---------- Data ----------
async function muat() {
  const status = document.querySelector("#status-sync");
  const cache = localStorage.getItem("dataKelas");
  if (cache) data = JSON.parse(cache);
  tampilkan(tabAktif);
  status.textContent = "Memuat...";
  const res = await fetch(API_URL);
  data = (await res.json()).data;
  localStorage.setItem("dataKelas", JSON.stringify(data));
  tampilkan(tabAktif);
  status.textContent = "Tersinkron ✓";
}
async function kirim(body) {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: JSON.stringify(body)
  });
  return res.json();
}

// ---------- Tampilan ----------
function tabel(header, baris) {
  return `<div class="panel"><table><tr>${header.map(h => `<th>${h}</th>`).join("")}</tr>${baris}</table></div>`;
}
function kartu(label, angka, ket) {
  return `<div class="kartu"><div class="label">${label}</div>
    <div class="angka">${angka}</div><div class="ket">${ket}</div></div>`;
}
function bar(persen) {
  const p = Math.min(100, Math.max(0, persen));
  return `<div style="background:#ffedd5;border-radius:99px;height:12px;overflow:hidden">
    <div style="background:linear-gradient(90deg,#f97316,#2563eb);height:100%;width:${p}%"></div></div>`;
}

function kartuPengumuman(p, admin) {
  return `<div class="panel">
    <div class="label" style="color:var(--muted);font-size:13px">${p.Tanggal ? tanggalIndo(p.Tanggal) : ""}</div>
    <h3 style="margin:6px 0">${p.Judul}</h3>
    <div style="white-space:pre-line;line-height:1.6">${p.Isi}</div>
    ${admin ? `<div style="margin-top:12px">
      <button type="button" class="btn-edit btn-edit-pengumuman" data-id="${p.ID}">Edit</button>
      <button type="button" class="btn-hapus btn-hapus-pengumuman" data-id="${p.ID}">Hapus</button>
    </div>` : ""}
  </div>`;
}
const pengumumanUrut = () => {
  const hariIni = new Date();
  hariIni.setHours(0, 0, 0, 0);
  return [...(data.Pengumuman || [])].sort((a, b) => {
    const ta = new Date(a.Tanggal), tb = new Date(b.Tanggal);
    const lewatA = ta < hariIni, lewatB = tb < hariIni;
    if (lewatA !== lewatB) return lewatA ? 1 : -1;
    return (lewatA ? tb - ta : ta - tb)
      || Number(b.ID) - Number(a.ID);
  });
};

// ---------- Kalender ----------
const NAMA_HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const isoDari = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
  "-" + String(d.getDate()).padStart(2, "0");
const tglDariIso = iso => new Date(iso + "T00:00:00");
const potongTgl = v => String(v || "").slice(0, 10);

function isiTanggal(iso) {
  const hari = NAMA_HARI[tglDariIso(iso).getDay()];
  const pengumuman = (data.Pengumuman || []).filter(p => potongTgl(p.Tanggal) === iso);
  const libur = (data.Libur || []).find(l =>
    potongTgl(l.Mulai) <= iso && iso <= potongTgl(l.Selesai));
  const pindah = data["Pindah Jadwal"] || [];
  const jadwalTetap = (data.Jadwal || []).filter(j => j.Hari === hari &&
    !pindah.some(p => String(p["Jadwal ID"]) === String(j.ID) &&
      potongTgl(p["Tanggal Asal"]) === iso));
  const jadwalPindahan = pindah
    .filter(p => potongTgl(p["Tanggal Baru"]) === iso)
    .map(p => {
      const j = (data.Jadwal || []).find(x => String(x.ID) === String(p["Jadwal ID"]));
      return j ? { ...j, "Jam Mulai": p["Jam Mulai"], "Jam Selesai": p["Jam Selesai"],
                   pindahanDari: potongTgl(p["Tanggal Asal"]), pindahId: p.ID } : null;
    }).filter(Boolean);
  const jadwal = [...jadwalTetap, ...jadwalPindahan]
    .sort((a, b) => String(a["Jam Mulai"]).localeCompare(String(b["Jam Mulai"])));
  return { pengumuman, libur, jadwal: libur ? [] : jadwal, jadwalLibur: libur ? jadwal : [] };
}

function tabelTanggungan() {
  const baris = (data.Mahasiswa || []).map(m => {
    const nama = m["Nama Lengkap"];
    const kk = kurangKas(m);
    const ke = totalKurangEvent(nama);
    const detail = daftarEvent().map(ev => {
      const kurang = kurangEvent(ev, nama);
      return kurang
        ? `${ev["Nama Event"]}: <span class="nunggak">${rupiah(kurang)}</span>`
        : `${ev["Nama Event"]}: <span class="lunas">lunas</span>`;
    }).join("<br>") || "-";
    return `<tr class="baris-mhs" data-nama="${(nama + " " + m["Nama Panggilan"]).toLowerCase()}">
      <td>${nama}</td>
      <td class="${kk ? "nunggak" : "lunas"}">${kk ? rupiah(kk) : "Lunas"}</td>
      <td class="${ke ? "nunggak" : "lunas"}">${ke ? rupiah(ke) : "Lunas"}</td>
      <td><b>${kk + ke ? rupiah(kk + ke) : "-"}</b></td>
      <td>${detail}</td></tr>`;
  }).join("");
  return tabel(["Nama", "Kurang Kas", "Kurang Event", "Total Tanggungan", "Detail Event"], baris);
}

function tabelKalender() {
  const bulanAda = [...new Set(daftarSenin().map(kunciBulan))];
  if (!bulanAda.includes(bulanDipilih)) bulanDipilih = bulanAda[bulanAda.length - 1];
  const seninBulanIni = daftarSenin().filter(d => kunciBulan(d) === bulanDipilih);
  const opsi = bulanAda.map(b =>
    `<option value="${b}" ${b === bulanDipilih ? "selected" : ""}>${namaBulan(b)}</option>`).join("");
  const header = ["Nama", ...seninBulanIni.map((d, i) =>
    `Mg ${i + 1}<br><small>${d.getDate()} ${d.toLocaleDateString("id-ID", { month: "short" })}</small>`)];
  const simbol = {
    "lunas": `<span class="lunas">✓</span>`,
    "sebagian": `<span style="color:#d97706;font-weight:600">½</span>`,
    "belum": `<span class="nunggak">✗</span>`,
    "blm-masuk": `<span style="color:#9db4bd">–</span>`
  };
  const baris = (data.Mahasiswa || []).map(m =>
    `<tr class="baris-mhs" data-nama="${(m["Nama Lengkap"] + " " + m["Nama Panggilan"]).toLowerCase()}">
      <td>${m["Nama Panggilan"] || m["Nama Lengkap"]}</td>
      ${seninBulanIni.map(d => `<td style="text-align:center">${simbol[statusMinggu(m, d)]}</td>`).join("")}
    </tr>`).join("");
  return `<h2>Kalender kas mingguan</h2>
    <div class="panel"><label>Bulan: <select id="filter-bulan">${opsi}</select></label></div>` +
    tabel(header, baris);
}

function hasilPencarian(q) {
  q = q.trim().toLowerCase();
  if (q.length < 2) return "";
  const cocok = (...teks) => teks.join(" ").toLowerCase().includes(q);
  const bagian = [];

  const mhs = (data.Mahasiswa || []).filter(m =>
    cocok(m["Nama Lengkap"], m["Nama Panggilan"], m.NIM));
  if (mhs.length) bagian.push(`<h3>Mahasiswa</h3>` + mhs.map(m =>
    `<div>${m["Nama Lengkap"]} (${m["Nama Panggilan"]}) · NIM ${m.NIM}</div>`).join(""));

  const tugas = (data.Tugas || []).filter(t =>
    cocok(t["Mata Kuliah"], t.Judul, t.Keterangan));
  if (tugas.length) bagian.push(`<h3>Tugas</h3>` + tugas.map(t =>
    `<div>${t["Mata Kuliah"]}: ${t.Judul} · deadline ${t.Deadline}</div>`).join(""));

  const jadwal = (data.Jadwal || []).filter(j =>
    cocok(j["Mata Kuliah"], j.Dosen, j.Hari));
  if (jadwal.length) bagian.push(`<h3>Jadwal &amp; Dosen</h3>` + jadwal.map(j =>
    `<div>${j["Mata Kuliah"]} · ${j.Dosen} · ${j.Hari} ${j["Jam Mulai"]}-${j["Jam Selesai"]}</div>`).join(""));

  const kelompok = (data.Kelompok || []).filter(k =>
    cocok(k["Mata Kuliah"], k.Anggota));
  if (kelompok.length) bagian.push(`<h3>Kelompok</h3>` + kelompok.map(k =>
    `<div>${k["Mata Kuliah"]} Kelompok ${k["Nomor Kelompok"]}: ${k.Anggota}</div>`).join(""));

  const pengumuman = pengumumanUrut().filter(p => cocok(p.Judul, p.Isi));
  if (pengumuman.length) bagian.push(`<h3>Pengumuman</h3>` + pengumuman.map(p =>
    `<div><b>${p.Judul}</b> · ${p.Tanggal}</div>`).join(""));

  const event = daftarEvent().filter(ev => cocok(ev["Nama Event"], ev.Keterangan));
  if (event.length) bagian.push(`<h3>Event</h3>` + event.map(ev =>
    `<div>${ev["Nama Event"]} · target ${rupiah(ev["Target Default"])}/org</div>`).join(""));

  return `<div class="panel" style="line-height:1.8">` +
    (bagian.length ? bagian.join("") : "Ga ketemu apa2.") + `</div>`;
}
// ---------- Halaman ----------
function klik(sel, fn) {
  const el = document.querySelector(sel);
  if (el) el.addEventListener("click", fn);
}
function pasang(sel, fn) {
  document.querySelectorAll(sel).forEach(el =>
    el.addEventListener("click", () => fn(el)));
}

const halaman = {
  beranda() {
    const hariIni = new Date();
    hariIni.setHours(0, 0, 0, 0);
    const isoHariIni = isoDari(hariIni);
    const isiHariIni = isiTanggal(isoHariIni);

    const bannerUrgent = pengumumanUrut()
      .map(p => ({ ...p, selisih: Math.round((tglDariIso(potongTgl(p.Tanggal)) - hariIni) / 86400000) }))
      .filter(p => p.selisih >= 0 && p.selisih <= 2)
      .map(p => `<div class="urgent-item">
          <span class="urgent-label">📢 ${p.selisih === 0 ? "HARI INI" : "H-" + p.selisih}</span>
          <h3>${p.Judul}</h3><p>${p.Isi}</p>
        </div>`).join("");

    const pengumuman = pengumumanUrut().slice(0, 3);
    const tugasDekat = [...(data.Tugas || [])]
      .filter(t => potongTgl(t.Deadline) >= isoHariIni)
      .sort((a, b) => String(a.Deadline).localeCompare(String(b.Deadline)))
      .slice(0, 3);

    const sekarang = new Date().toTimeString().slice(0, 5);
    const timeline = isiHariIni.libur
      ? `<div class="panel">Libur: <b>${isiHariIni.libur.Keterangan || "Libur"}</b></div>`
      : isiHariIni.jadwal.length
        ? `<div class="panel"><div class="timeline">` + isiHariIni.jadwal.map(j => {
            const kelas = sekarang > String(j["Jam Selesai"]) ? "selesai"
              : sekarang >= String(j["Jam Mulai"]) ? "berlangsung" : "";
            const badge = kelas === "berlangsung" ? `<span class="tl-badge live">Berlangsung</span>` : "";
            return `<div class="tl-item ${kelas}">
              <div class="tl-jam">${j["Jam Mulai"]} - ${j["Jam Selesai"]}${badge}</div>
              <div class="tl-matkul">${j["Mata Kuliah"]}${j.pindahanDari ? " (pindahan)" : ""}</div>
              <div class="tl-dosen">${j.Dosen}</div>
            </div>`;
          }).join("") + `</div></div>`
        : `<div class="panel">Tidak ada jadwal kuliah hari ini.</div>`;

    return `
    ${bannerUrgent ? `<div id="pengumuman-urgent">${bannerUrgent}</div>` : ""}
    <div class="hero">
      <h1>Bisnis Digital</h1>
      <p>${NAMA_HARI[hariIni.getDay()]}, ${tanggalIndo(isoHariIni)}</p>
    </div>
    <div class="panel">
      <input id="pencarian" placeholder="Cari mahasiswa, tugas, jadwal, pengumuman..." style="width:100%">
      <div id="hasil-cari" style="margin-top:12px"></div>
    </div>
    <div class="kartu-baris">
      ${kartu("Mahasiswa", (data.Mahasiswa || []).length, "total anggota kelas")}
      ${kartu("Tugas Aktif", (data.Tugas || []).filter(t => potongTgl(t.Deadline) >= isoHariIni).length, "belum lewat deadline")}
      ${kartu("Saldo Kas", rupiah(totalMasuk() - totalKeluar()), "masuk " + rupiah(totalMasuk()))}
      ${kartu("Pengumuman", (data.Pengumuman || []).length, "total pengumuman")}
    </div>
    <h2>Jadwal Hari Ini</h2>
    ${timeline}
    <h2>Tugas Terdekat</h2>
    ${tugasDekat.length ? tabel(["Mata Kuliah", "Tugas", "Deadline", "Status"],
      tugasDekat.map(t => `<tr><td>${t["Mata Kuliah"]}</td><td>${t.Judul}</td>
        <td>${tanggalIndo(potongTgl(t.Deadline))}</td><td>${statusDeadline(potongTgl(t.Deadline))}</td></tr>`).join(""))
      : `<div class="panel">Tidak ada tugas aktif.</div>`}
    <h2>Pengumuman Terbaru</h2>
    ${pengumuman.map(p => kartuPengumuman(p, false)).join("") || `<div class="panel">Belum ada pengumuman.</div>`}`;
  },
    tugas() {
    const admin = !!sesi();
    const urut = [...(data.Tugas || [])]
      .sort((a, b) => String(a.Deadline).localeCompare(String(b.Deadline)));
    const baris = urut.map(t => `<tr>
      <td>${t["Mata Kuliah"]}</td><td>${t.Judul}</td>
      <td>${t.Deadline ? tanggalIndo(potongTgl(t.Deadline)) : "-"}</td>
      <td>${t.Deadline ? statusDeadline(potongTgl(t.Deadline)) : "-"}</td>
      <td>${t.Keterangan || "-"}</td>
      ${admin ? `<td>
        <button type="button" class="btn-edit btn-edit-tugas" data-id="${t.ID}">Edit</button>
        <button type="button" class="btn-hapus btn-hapus-tugas" data-id="${t.ID}">Hapus</button>
      </td>` : ""}
    </tr>`).join("");
    return (admin ? `<button class="btn-utama" id="buka-tambah-tugas">+ Tambah Tugas</button>` : "") +
      tabel(admin ? ["Mata Kuliah", "Tugas", "Deadline", "Status", "Keterangan", "Aksi"]
                  : ["Mata Kuliah", "Tugas", "Deadline", "Status", "Keterangan"], baris);
  },

  jadwal() {
    const admin = !!sesi();
    const urutHari = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
    const baris = [...(data.Jadwal || [])]
      .sort((a, b) => urutHari.indexOf(a.Hari) - urutHari.indexOf(b.Hari) ||
        String(a["Jam Mulai"]).localeCompare(String(b["Jam Mulai"])))
      .map(j => `<tr>
        <td>${j.Hari}</td><td>${j["Mata Kuliah"]}</td><td>${j.Dosen}</td>
        <td>${j["Jam Mulai"]} - ${j["Jam Selesai"]}</td>
        ${admin ? `<td>
          <button type="button" class="btn-edit btn-edit-jadwal" data-id="${j.ID}">Edit</button>
          <button type="button" class="btn-hapus btn-hapus-jadwal" data-id="${j.ID}">Hapus</button>
        </td>` : ""}
      </tr>`).join("");
    return (admin
      ? `<button class="btn-utama" id="buka-tambah-jadwal">+ Tambah Jadwal</button>` : "") +
      tabel(admin ? ["Hari", "Mata Kuliah", "Dosen", "Jam", "Aksi"]
                  : ["Hari", "Mata Kuliah", "Dosen", "Jam"], baris);
  },

  mahasiswa() {
    const baris = (data.Mahasiswa || []).map(m => `<tr class="baris-mhs"
      data-nama="${(m["Nama Lengkap"] + " " + m["Nama Panggilan"]).toLowerCase()}">
      <td>${m["Nama Lengkap"]}</td><td>${m["Nama Panggilan"] || "-"}</td><td>${m.NIM || "-"}</td>
    </tr>`).join("");
    return `<div class="panel"><input id="cari-mhs" placeholder="Cari nama..." style="width:100%"></div>` +
      tabel(["Nama Lengkap", "Panggilan", "NIM"], baris);
  },

  kelompok() {
    const matkul = [...new Set((data.Kelompok || []).map(k => k["Mata Kuliah"]))];
    if (!matkul.includes(matkulKelompok)) matkulKelompok = matkul[0] || "";
    const opsi = matkul.map(m =>
      `<option value="${m}" ${m === matkulKelompok ? "selected" : ""}>${m}</option>`).join("");
    const baris = (data.Kelompok || [])
      .filter(k => k["Mata Kuliah"] === matkulKelompok)
      .sort((a, b) => Number(a["Nomor Kelompok"]) - Number(b["Nomor Kelompok"]))
      .map(k => `<tr><td>Kelompok ${k["Nomor Kelompok"]}</td>
        <td style="white-space:pre-line">${k.Anggota}</td></tr>`).join("");
    return `<div class="panel"><label>Mata kuliah: <select id="filter-matkul">${opsi}</select></label></div>` +
      tabel(["Kelompok", "Anggota"], baris);
  },
    kas() {
    const saldo = totalMasuk() - totalKeluar();
    const keluar = [...kasKeluar()].reverse().map(k => `<tr>
      <td>${k.Tanggal ? tanggalIndo(potongTgl(k.Tanggal)) : "-"}</td>
      <td>${k.Keterangan || "-"}</td>
      <td class="nunggak">${rupiah(k.Jumlah)}</td></tr>`).join("");
    return `
    <div class="kartu-baris">
      ${kartu("Saldo Kas", rupiah(saldo), "sisa uang kas kelas")}
      ${kartu("Total Masuk", rupiah(totalMasuk()), "dari iuran " + rupiah(KAS_PER_MINGGU) + "/minggu")}
      ${kartu("Total Keluar", rupiah(totalKeluar()), "pengeluaran kelas")}
    </div>
    <h2>Tanggungan</h2>
    <div class="panel"><input id="cari-mhs" placeholder="Cari nama..." style="width:100%"></div>
    ${tabelTanggungan()}
    ${tabelKalender()}
    <h2>Pengeluaran</h2>
    ${keluar ? tabel(["Tanggal", "Keterangan", "Jumlah"], keluar)
             : `<div class="panel">Belum ada pengeluaran.</div>`}`;
  },

  pengumuman() {
    const admin = !!sesi();
    return (admin ? `<button class="btn-utama" id="buka-tambah-pengumuman">+ Tambah Pengumuman</button>` : "") +
      (pengumumanUrut().map(p => kartuPengumuman(p, admin)).join("") ||
       `<div class="panel">Belum ada pengumuman.</div>`);
  },

  kalender() {
    const admin = !!sesi();
    const [th, bl] = bulanKalender.split("-").map(Number);
    const awal = new Date(th, bl - 1, 1);
    const mulaiGrid = new Date(awal);
    mulaiGrid.setDate(1 - ((awal.getDay() + 6) % 7));
    const hariIni = isoDari(new Date());

    let sel = "";
    let jmlPengumuman = 0, jmlJadwal = 0;
    for (let i = 0; i < 42; i++) {
      const d = new Date(mulaiGrid);
      d.setDate(mulaiGrid.getDate() + i);
      const iso = isoDari(d);
      const isiTgl = isiTanggal(iso);
      if (d.getMonth() === bl - 1) {
        jmlPengumuman += isiTgl.pengumuman.length;
        jmlJadwal += isiTgl.jadwal.length;
      }
      const kelas = ["kalender-tgl",
        d.getMonth() !== bl - 1 ? "luar" : "",
        iso === hariIni ? "hari-ini" : "",
        iso === tglTerpilih ? "terpilih" : "",
        isiTgl.libur ? "libur" : ""].join(" ");
      sel += `<button type="button" class="${kelas}" data-tgl="${iso}">${d.getDate()}
        <span class="kalender-titik">
          ${isiTgl.pengumuman.length ? `<i class="titik-pengumuman"></i>` : ""}
          ${isiTgl.jadwal.length ? `<i class="titik-jadwal"></i>` : ""}
        </span></button>`;
    }

    const detail = isiTanggal(tglTerpilih);
    const kartuJadwal = (j, label) => `<div class="kalender-item">
      <span class="kalender-label biru">${label}</span>
      <h3>${j["Mata Kuliah"]}</h3>
      <p>${j["Jam Mulai"]} - ${j["Jam Selesai"]} · ${j.Dosen}</p>
      ${admin ? `<div class="kalender-aksi">
        ${j.pindahId
          ? `<button type="button" class="btn-hapus btn-batal-pindah" data-id="${j.pindahId}">Batalkan Pindah</button>`
          : detail.libur ? "" :
            `<button type="button" class="btn-edit btn-pindah-jadwal" data-id="${j.ID}">Pindah Tanggal Ini</button>`}
        <button type="button" class="btn-edit btn-edit-jadwal" data-id="${j.ID}">Edit Jadwal Tetap</button>
      </div>` : ""}
    </div>`;

    return `
    ${admin ? `<button class="btn-utama" id="buka-atur-libur">Atur Libur</button>
               <button class="btn-utama" id="buka-tambah-pengumuman-tgl">+ Pengumuman di Tanggal Ini</button>` : ""}
    <div class="panel">
      <div class="kalender-kepala">
        <h2>${namaBulan(bulanKalender)}</h2>
        <div class="kalender-nav">
          <button type="button" id="kal-prev">‹</button>
          <button type="button" id="kal-hari-ini">Hari ini</button>
          <button type="button" id="kal-next">›</button>
        </div>
      </div>
      <div class="kalender-ringkas">Bulan ini: <b>${jmlPengumuman}</b> pengumuman · <b>${jmlJadwal}</b> jadwal kuliah</div>
      <div class="kalender-grid">
        ${["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map(h => `<div class="kalender-hari">${h}</div>`).join("")}
        ${sel}
      </div>
    </div>
    <div class="kalender-detail">
      <h2>${NAMA_HARI[tglDariIso(tglTerpilih).getDay()]}, ${tanggalIndo(tglTerpilih)}</h2>
      ${detail.libur ? `<div class="kalender-item">
        <span class="kalender-label abu">LIBUR</span>
        <h3>${detail.libur.Keterangan || "Libur"}</h3>
        <p>${tanggalIndo(potongTgl(detail.libur.Mulai))} - ${tanggalIndo(potongTgl(detail.libur.Selesai))}</p>
        ${admin ? `<div class="kalender-aksi">
          <button type="button" class="btn-edit btn-edit-libur" data-id="${detail.libur.ID}">Edit Libur</button>
          <button type="button" class="btn-hapus btn-hapus-libur" data-id="${detail.libur.ID}">Hapus Libur</button>
        </div>` : ""}
      </div>` : ""}
      ${detail.pengumuman.map(p => kartuPengumuman(p, admin)).join("")}
      ${detail.jadwal.map(j => kartuJadwal(j,
        j.pindahanDari ? "PINDAHAN DARI " + tanggalIndo(j.pindahanDari).toUpperCase() : "JADWAL")).join("")}
      ${detail.jadwalLibur.map(j => kartuJadwal(j, "LIBUR")).join("")}
      ${!detail.libur && !detail.pengumuman.length && !detail.jadwal.length
        ? `<div class="panel">Tidak ada info di tanggal ini.</div>` : ""}
    </div>`;
  },
    dashboard() {
    const totalTanggungan = (data.Mahasiswa || [])
      .reduce((s, m) => s + kurangKas(m) + totalKurangEvent(m["Nama Lengkap"]), 0);
    return `
    <div class="kartu-baris">
      ${kartu("Saldo Kas", rupiah(totalMasuk() - totalKeluar()), "masuk " + rupiah(totalMasuk()) + " · keluar " + rupiah(totalKeluar()))}
      ${kartu("Total Tanggungan", rupiah(totalTanggungan), "kas + event semua mahasiswa")}
      ${kartu("Mahasiswa", (data.Mahasiswa || []).length, "anggota kelas")}
      ${kartu("Tugas", (data.Tugas || []).length, "total tugas tercatat")}
    </div>
    <h2>Tanggungan per Mahasiswa</h2>
    ${tabelTanggungan()}`;
  },

  "kelola-kas"() {
    const baris = [...(data.Kas || [])].reverse().map(k => `<tr>
      <td>${k.Tanggal ? tanggalIndo(potongTgl(k.Tanggal)) : "-"}</td>
      <td>${k.Jenis}</td><td>${k.Nama || "-"}</td>
      <td>${rupiah(k.Jumlah)}</td><td>${k.Keterangan || "-"}</td>
      <td><button type="button" class="btn-hapus btn-hapus-kas" data-id="${k.ID}">Hapus</button></td>
    </tr>`).join("");
    return `<button class="btn-utama" id="buka-tambah-kas">+ Catat Kas</button>` +
      tabel(["Tanggal", "Jenis", "Nama", "Jumlah", "Keterangan", "Aksi"], baris);
  },

  "kelola-tugas"() {
    return halaman.tugas();
  }
};

// ---------- Pindah tab ----------
function tampilkan(tab) {
  if (!halaman[tab]) tab = "beranda";
  tabAktif = tab;
  document.querySelector("#judul-halaman").textContent = JUDUL[tab] || tab;
  document.querySelectorAll("#sidebar nav button").forEach(b =>
    b.classList.toggle("aktif", b.dataset.tab === tab));
  document.querySelectorAll("#tab-bawah button").forEach(b =>
    b.classList.toggle("aktif", b.dataset.tujuan === tab));
  isi.innerHTML = halaman[tab]();
  hubungkanTombol();
}

document.querySelectorAll("#sidebar nav button").forEach(b =>
  b.addEventListener("click", () => { tampilkan(b.dataset.tab); tutupSidebar(); }));
document.querySelectorAll("#tab-bawah button").forEach(b =>
  b.addEventListener("click", () => {
    if (b.dataset.tujuan === "lainnya") {
      sidebar.classList.add("buka");
      penutup.classList.add("tampil");
    } else tampilkan(b.dataset.tujuan);
  }));

function hubungkanTombol() {
  const pencarian = document.querySelector("#pencarian");
  if (pencarian) pencarian.addEventListener("input", () => {
    document.querySelector("#hasil-cari").innerHTML = hasilPencarian(pencarian.value);
  });

  const cariMhs = document.querySelector("#cari-mhs");
  if (cariMhs) cariMhs.addEventListener("input", () => {
    const q = cariMhs.value.toLowerCase();
    document.querySelectorAll(".baris-mhs").forEach(tr =>
      tr.style.display = tr.dataset.nama.includes(q) ? "" : "none");
  });

  const filterBulan = document.querySelector("#filter-bulan");
  if (filterBulan) filterBulan.addEventListener("change", () => {
    bulanDipilih = filterBulan.value;
    tampilkan(tabAktif);
  });

  const filterMatkul = document.querySelector("#filter-matkul");
  if (filterMatkul) filterMatkul.addEventListener("change", () => {
    matkulKelompok = filterMatkul.value;
    tampilkan("kelompok");
  });

  pasang(".kalender-tgl", b => {
    tglTerpilih = b.dataset.tgl;
    bulanKalender = tglTerpilih.slice(0, 7);
    tampilkan("kalender");
  });
  const geserBulan = n => {
    const [th, bl] = bulanKalender.split("-").map(Number);
    bulanKalender = kunciBulan(new Date(th, bl - 1 + n, 1));
    tampilkan("kalender");
  };
  klik("#kal-prev", () => geserBulan(-1));
  klik("#kal-next", () => geserBulan(1));
  klik("#kal-hari-ini", () => {
    tglTerpilih = isoDari(new Date());
    bulanKalender = tglTerpilih.slice(0, 7);
    tampilkan("kalender");
  });
  klik("#buka-atur-libur", () => bukaFormLibur());
  klik("#buka-tambah-pengumuman-tgl", () => bukaFormPengumuman(null, tglTerpilih));
  pasang(".btn-edit-libur", b => bukaFormLibur(b.dataset.id));
  pasang(".btn-hapus-libur", b => hapusLibur(b.dataset.id));
  pasang(".btn-pindah-jadwal", b => bukaFormPindah(b.dataset.id, tglTerpilih));
  pasang(".btn-batal-pindah", b => batalPindah(b.dataset.id));

  klik("#buka-tambah-pengumuman", () => bukaFormPengumuman());
  pasang(".btn-edit-pengumuman", b => bukaFormPengumuman(b.dataset.id));
  pasang(".btn-hapus-pengumuman", b => hapusData("Pengumuman", b.dataset.id));

  klik("#buka-tambah-jadwal", () => bukaFormJadwal());
  pasang(".btn-edit-jadwal", b => bukaFormJadwal(b.dataset.id));
  pasang(".btn-hapus-jadwal", b => hapusData("Jadwal", b.dataset.id));

  klik("#buka-tambah-tugas", () => bukaFormTugas());
  pasang(".btn-edit-tugas", b => bukaFormTugas(b.dataset.id));
  pasang(".btn-hapus-tugas", b => hapusData("Tugas", b.dataset.id));

  klik("#buka-tambah-kas", () => bukaFormKas());
  pasang(".btn-hapus-kas", b => hapusData("Kas", b.dataset.id));
}
// ---------- Popup form ----------
function buatDialog(judul, isiForm, saatSimpan) {
  const dialog = document.createElement("dialog");
  dialog.innerHTML = `<form method="dialog">
    <h2>${judul}</h2>
    ${isiForm}
    <div>
      <button type="button" class="batal" style="background:#fff;color:var(--hitam);border:1.5px solid var(--garis)">Batal</button>
      <button type="submit">Simpan</button>
    </div>
  </form>`;
  document.body.appendChild(dialog);
  dialog.querySelector(".batal").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => dialog.remove());
  dialog.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const tombol = e.target.querySelector('[type="submit"]');
    tombol.disabled = true;
    tombol.textContent = "Menyimpan...";
    try {
      await saatSimpan(Object.fromEntries(new FormData(e.target)));
      dialog.close();
      await muat();
    } catch (err) {
      alert("Gagal menyimpan: " + err.message);
      tombol.disabled = false;
      tombol.textContent = "Simpan";
    }
  });
  dialog.showModal();
  return dialog;
}

async function simpanData(sheet, baris) {
  const hasil = await kirim({
    pin: sesi().pin, sheet,
    action: baris.ID ? "edit" : "tambah",
    data: baris
  });
  if (!hasil.ok) throw new Error(hasil.pesan || "ditolak server");
  return hasil;
}

async function hapusData(sheet, id, tanpaKonfirmasi) {
  if (!tanpaKonfirmasi && !confirm("Hapus data ini?")) return;
  const hasil = await kirim({ pin: sesi().pin, sheet, action: "hapus", data: { ID: id } });
  if (!hasil.ok) { alert("Gagal menghapus: " + (hasil.pesan || "")); return; }
  await muat();
}

const cariBaris = (sheet, id) =>
  (data[sheet] || []).find(x => String(x.ID) === String(id));

// ----- Form Pengumuman -----
function bukaFormPengumuman(id, tanggalAwal) {
  const p = id ? cariBaris("Pengumuman", id) : null;
  buatDialog(p ? "Edit Pengumuman" : "Tambah Pengumuman", `
    <input name="Judul" placeholder="Judul pengumuman" required value="${p ? p.Judul : ""}">
    <input name="Tanggal" type="date" required value="${p ? potongTgl(p.Tanggal) : (tanggalAwal || tglTerpilih)}">
    <textarea name="Isi" placeholder="Isi pengumuman" rows="4" required>${p ? p.Isi : ""}</textarea>
  `, async (f) => {
    await simpanData("Pengumuman", { ...(p ? { ID: p.ID } : {}), ...f });
  });
}

// ----- Form Jadwal -----
function bukaFormJadwal(id) {
  const j = id ? cariBaris("Jadwal", id) : null;
  const hari = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
  buatDialog(j ? "Edit Jadwal Tetap" : "Tambah Jadwal", `
    <select name="Hari" required>
      ${hari.map(h => `<option ${j && j.Hari === h ? "selected" : ""}>${h}</option>`).join("")}
    </select>
    <input name="Mata Kuliah" placeholder="Mata kuliah" required value="${j ? j["Mata Kuliah"] : ""}">
    <input name="Dosen" placeholder="Nama dosen" required value="${j ? j.Dosen : ""}">
    <label>Jam mulai <input name="Jam Mulai" type="time" required value="${j ? j["Jam Mulai"] : ""}"></label>
    <label>Jam selesai <input name="Jam Selesai" type="time" required value="${j ? j["Jam Selesai"] : ""}"></label>
  `, async (f) => {
    await simpanData("Jadwal", { ...(j ? { ID: j.ID } : {}), ...f });
  });
}

// ----- Form Tugas -----
function bukaFormTugas(id) {
  const t = id ? cariBaris("Tugas", id) : null;
  const matkul = [...new Set((data.Jadwal || []).map(j => j["Mata Kuliah"]))];
  buatDialog(t ? "Edit Tugas" : "Tambah Tugas", `
    <select name="Mata Kuliah" required>
      ${matkul.map(m => `<option ${t && t["Mata Kuliah"] === m ? "selected" : ""}>${m}</option>`).join("")}
    </select>
    <input name="Judul" placeholder="Judul tugas" required value="${t ? t.Judul : ""}">
    <label>Deadline <input name="Deadline" type="date" required value="${t ? potongTgl(t.Deadline) : ""}"></label>
    <input name="Keterangan" placeholder="Keterangan (boleh kosong)" value="${t ? (t.Keterangan || "") : ""}">
  `, async (f) => {
    await simpanData("Tugas", { ...(t ? { ID: t.ID } : {}), ...f });
  });
}
// ----- Form Kas -----
function bukaFormKas() {
  const nama = (data.Mahasiswa || []).map(m => m["Nama Lengkap"]);
  buatDialog("Catat Kas", `
    <select name="Jenis" id="jenis-kas" required>
      <option>Masuk</option>
      <option>Keluar</option>
    </select>
    <select name="Nama" id="nama-kas">
      <option value="">- bukan iuran mahasiswa -</option>
      ${nama.map(n => `<option>${n}</option>`).join("")}
    </select>
    <input name="Jumlah" type="number" min="0" placeholder="Jumlah (Rp)" required>
    <input name="Tanggal" type="date" required value="${isoDari(new Date())}">
    <input name="Keterangan" placeholder="Keterangan">
  `, async (f) => {
    if (f.Jenis === "Keluar") f.Nama = "";
    await simpanData("Kas", f);
  });
}

// ----- Pengumuman otomatis -----
async function hapusPengumumanOtomatis(judul) {
  const p = (data.Pengumuman || []).find(x => x.Judul === judul);
  if (p) await kirim({ pin: sesi().pin, sheet: "Pengumuman", action: "hapus", data: { ID: p.ID } });
}

// ----- Form Libur -----
function bukaFormLibur(id) {
  const l = id ? cariBaris("Libur", id) : null;
  buatDialog(l ? "Edit Libur" : "Atur Libur", `
    <label>Dari tanggal
      <input name="Mulai" type="date" required value="${l ? potongTgl(l.Mulai) : tglTerpilih}">
    </label>
    <label>Sampai tanggal
      <input name="Selesai" type="date" required value="${l ? potongTgl(l.Selesai) : tglTerpilih}">
    </label>
    <input name="Keterangan" placeholder="Keterangan, misal: Libur semester" required
      value="${l ? (l.Keterangan || "") : ""}">
    ${l ? "" : `<label style="display:flex;gap:8px;align-items:center">
      <input type="checkbox" name="umumkan" checked style="width:auto">
      Buat pengumuman juga
    </label>`}
  `, async (f) => {
    if (f.Selesai < f.Mulai) throw new Error("tanggal selesai sebelum tanggal mulai");
    const umumkan = f.umumkan;
    delete f.umumkan;
    if (l) await hapusPengumumanOtomatis("Libur: " + (l.Keterangan || "Libur"));
    await simpanData("Libur", { ...(l ? { ID: l.ID } : {}), ...f });
    if (umumkan || l) {
      await simpanData("Pengumuman", {
        Judul: "Libur: " + f.Keterangan,
        Tanggal: f.Mulai,
        Isi: `Perkuliahan libur dari ${tanggalIndo(f.Mulai)} sampai ${tanggalIndo(f.Selesai)}.\n${f.Keterangan}`
      });
    }
  });
}

async function hapusLibur(id) {
  const l = cariBaris("Libur", id);
  if (!confirm("Hapus libur ini? Jadwal di rentang itu jalan lagi.")) return;
  if (l) await hapusPengumumanOtomatis("Libur: " + (l.Keterangan || "Libur"));
  await hapusData("Libur", id, true);
}
// ----- Form Pindah Jadwal -----
function bukaFormPindah(jadwalId, tanggalAsal) {
  const j = cariBaris("Jadwal", jadwalId);
  if (!j) return;
  buatDialog("Pindah Jadwal", `
    <p style="margin:0"><b>${j["Mata Kuliah"]}</b><br>
    ${NAMA_HARI[tglDariIso(tanggalAsal).getDay()]}, ${tanggalIndo(tanggalAsal)}
    jam ${j["Jam Mulai"]} - ${j["Jam Selesai"]}</p>
    <label>Pindah ke tanggal
      <input name="Tanggal Baru" type="date" required value="${tanggalAsal}">
    </label>
    <label>Jam mulai baru
      <input name="Jam Mulai" type="time" required value="${j["Jam Mulai"]}">
    </label>
    <label>Jam selesai baru
      <input name="Jam Selesai" type="time" required value="${j["Jam Selesai"]}">
    </label>
    <label style="display:flex;gap:8px;align-items:center">
      <input type="checkbox" name="umumkan" checked style="width:auto">
      Buat pengumuman juga
    </label>
  `, async (f) => {
    const umumkan = f.umumkan;
    delete f.umumkan;
    const judul = "Perubahan Jadwal: " + j["Mata Kuliah"];
    await simpanData("Pindah Jadwal", {
      "Jadwal ID": j.ID,
      "Tanggal Asal": tanggalAsal,
      "Tanggal Baru": f["Tanggal Baru"],
      "Jam Mulai": f["Jam Mulai"],
      "Jam Selesai": f["Jam Selesai"],
      "Judul Pengumuman": umumkan ? judul : ""
    });
    if (umumkan) {
      await simpanData("Pengumuman", {
        Judul: judul,
        Tanggal: f["Tanggal Baru"],
        Isi: `${j["Mata Kuliah"]} (${j.Dosen}) yang harusnya ` +
          `${NAMA_HARI[tglDariIso(tanggalAsal).getDay()]}, ${tanggalIndo(tanggalAsal)} ` +
          `jam ${j["Jam Mulai"]} - ${j["Jam Selesai"]} dipindah ke ` +
          `${NAMA_HARI[tglDariIso(f["Tanggal Baru"]).getDay()]}, ${tanggalIndo(f["Tanggal Baru"])} ` +
          `jam ${f["Jam Mulai"]} - ${f["Jam Selesai"]}.`
      });
    }
    tglTerpilih = f["Tanggal Baru"];
    bulanKalender = tglTerpilih.slice(0, 7);
  });
}

async function batalPindah(id) {
  const p = cariBaris("Pindah Jadwal", id);
  if (!confirm("Batalkan pindah jadwal ini? Jadwal balik ke hari asalnya.")) return;
  if (p && p["Judul Pengumuman"]) await hapusPengumumanOtomatis(p["Judul Pengumuman"]);
  await hapusData("Pindah Jadwal", id, true);
}

// ---------- Mulai ----------
gambarLogin();
muat();