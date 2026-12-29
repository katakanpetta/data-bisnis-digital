const API_URL = "https://script.google.com/macros/s/AKfycbzFsW48ZS-6xk4_Hz9KlD6-6eNR_J07VJxO3DFrQ_NG3yRzSfb5SKoHOCyartSP3_Jg/exec";
const SESI_MS = 6 * 60 * 60 * 1000;
const KAS_PER_MINGGU = 5000;
const KAS_MULAI = "2026-09-07";

let data = {};
let tabAktif = "beranda";
let bulanDipilih = new Date().toISOString().slice(0, 7);
let matkulKelompok = "";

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
  pengumuman: "Pengumuman", dashboard: "Dashboard Admin",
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

// Warna deadline tugas: lewat = merah, sisa <=2 hari = kuning
function statusDeadline(deadline) {
  const hariIni = new Date(); hariIni.setHours(0, 0, 0, 0);
  const batas = new Date(deadline + "T00:00:00");
  const sisa = Math.round((batas - hariIni) / (24 * 60 * 60 * 1000));
  if (sisa < 0) return `<span class="nunggak">Lewat ${-sisa} hari</span>`;
  if (sisa === 0) return `<span style="color:#d97706;font-weight:600">Hari ini!</span>`;
  if (sisa <= 2) return `<span style="color:#d97706;font-weight:600">Sisa ${sisa} hari</span>`;
  return `<span style="color:var(--muted)">Sisa ${sisa} hari</span>`;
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
  return `<div style="background:var(--pale);border-radius:99px;height:12px;overflow:hidden">
    <div style="background:var(--teal);height:100%;width:${p}%"></div></div>`;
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
const pengumumanUrut = () => [...(data.Pengumuman || [])]
  .sort((a, b) => String(b.Tanggal).localeCompare(String(a.Tanggal)) ||
    Number(b.ID) - Number(a.ID));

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

const halaman = {
  beranda() {
    const tugas = [...(data.Tugas || [])].sort((a, b) =>
      String(a.Deadline).localeCompare(String(b.Deadline)));
    const barisTugas = tugas.slice(0, 5).map(t =>
      `<tr><td>${t["Mata Kuliah"]}</td><td>${t.Judul}</td>
       <td>${t.Deadline}<br>${statusDeadline(t.Deadline)}</td></tr>`).join("");
    const pengumuman = pengumumanUrut().slice(0, 3);
    const namaHari = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const hariIni = namaHari[new Date().getDay()];
    const jadwalHariIni = (data.Jadwal || [])
      .filter(j => j.Hari === hariIni)
      .sort((a, b) => String(a["Jam Mulai"]).localeCompare(String(b["Jam Mulai"])));
    const barisJadwal = jadwalHariIni.map(j =>
      `<tr><td>${j["Jam Mulai"]} - ${j["Jam Selesai"]}</td>
       <td>${j["Mata Kuliah"]}</td><td>${j.Dosen}</td></tr>`).join("");
    return `<div class="panel">
        <input id="cari-global" type="search" style="width:100%"
          placeholder="Cari nama, dosen, matkul, tugas, pengumuman...">
      </div>
      <div id="hasil-cari"></div>
      <div class="kartu-baris">
        ${kartu("Mahasiswa", (data.Mahasiswa || []).length, "Terdaftar di kelas")}
        ${kartu("Mata kuliah", (data.Jadwal || []).length, "Jadwal tercatat")}
        ${kartu("Tugas", tugas.length, "Seluruh tugas tercatat")}
        ${kartu("Saldo kas", rupiah(totalMasuk() - totalKeluar()), "Masuk " + rupiah(totalMasuk()) + " · Keluar " + rupiah(totalKeluar()))}
      </div>
      <h2>Jadwal hari ini (${hariIni})</h2>` +
      tabel(["Jam", "Mata Kuliah", "Dosen"],
        barisJadwal || `<tr><td colspan="3">Ga ada kuliah hari ini, santai</td></tr>`) +
      (pengumuman.length
        ? `<h2>Pengumuman terbaru</h2>` + pengumuman.map(p => kartuPengumuman(p, false)).join("")
        : "") +
      `<h2>Tugas terdekat</h2>` +
      tabel(["Mata Kuliah", "Judul", "Deadline"],
        barisTugas || `<tr><td colspan="3">Belum ada tugas</td></tr>`);
  },
  tugas() {
    const baris = [...(data.Tugas || [])]
      .sort((a, b) => String(a.Deadline).localeCompare(String(b.Deadline)))
      .map(t =>
        `<tr><td>${t["Mata Kuliah"]}</td><td>${t.Judul}</td>
         <td>${t.Deadline}<br>${statusDeadline(t.Deadline)}</td>
         <td>${t.Keterangan}</td></tr>`).join("");
    return tabel(["Mata Kuliah", "Judul", "Deadline", "Keterangan"],
      baris || `<tr><td colspan="4">Belum ada tugas</td></tr>`);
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
    const admin = !!sesi();
    const baris = (data.Mahasiswa || []).map(m => `<tr>
      <td>${m.ID}</td><td>${m["Nama Lengkap"]}</td><td>${m["Nama Panggilan"]}</td><td>${m.NIM}</td>
      ${admin ? `<td>
        <button type="button" class="btn-edit btn-edit-mahasiswa" data-id="${m.ID}">Edit</button>
        <button type="button" class="btn-hapus btn-hapus-mahasiswa" data-id="${m.ID}">Hapus</button>
      </td>` : ""}
    </tr>`).join("");
    return (admin
      ? `<button class="btn-utama" id="buka-tambah-mahasiswa">+ Tambah Mahasiswa</button>` : "") +
      tabel(admin ? ["No", "Nama Lengkap", "Panggilan", "NIM", "Aksi"]
                  : ["No", "Nama Lengkap", "Panggilan", "NIM"], baris);
  },
  kelompok() {
    const semua = data.Kelompok || [];
    const matkulAda = [...new Set((data.Jadwal || []).map(j => j["Mata Kuliah"]))];
    if (!matkulKelompok) matkulKelompok = matkulAda[0] || "";
    const opsi = matkulAda.map(m =>
      `<option ${m === matkulKelompok ? "selected" : ""}>${m}</option>`).join("");
    const admin = !!sesi();
    const grup = semua
      .filter(k => k["Mata Kuliah"] === matkulKelompok)
      .sort((a, b) => Number(a["Nomor Kelompok"]) - Number(b["Nomor Kelompok"]));
    const kartuGrup = grup.map(k => {
      const anggota = String(k.Anggota || "").split(",").map(s => s.trim()).filter(Boolean);
      return `<div class="kartu">
        <div class="label">Kelompok ${k["Nomor Kelompok"]} · ${anggota.length} orang</div>
        <div style="margin:10px 0;line-height:1.7">
          ${anggota.map((a, i) => `${i + 1}. ${a}`).join("<br>") || "Belum ada anggota"}
        </div>
        ${admin ? `<button type="button" class="btn-edit btn-edit-kelompok" data-id="${k.ID}">Edit</button>
        <button type="button" class="btn-hapus btn-hapus-kelompok" data-id="${k.ID}">Hapus</button>` : ""}
      </div>`;
    }).join("");
    const sudah = new Set(grup.flatMap(k =>
      String(k.Anggota || "").split(",").map(s => s.trim())));
    const belum = (data.Mahasiswa || [])
      .map(m => m["Nama Lengkap"]).filter(n => !sudah.has(n));
    return `<div class="panel"><label>Mata kuliah:
        <select id="filter-matkul-kelompok">${opsi}</select></label></div>
      ${admin ? `<button class="btn-utama" id="buka-tambah-kelompok">+ Tambah Kelompok</button>` : ""}
      <div class="kartu-baris">${kartuGrup || `<div class="panel">Belum ada kelompok buat matkul ini.</div>`}</div>
      ${grup.length && belum.length
        ? `<div class="panel"><b>Belum masuk kelompok:</b> ${belum.join(", ")}</div>` : ""}`;
  },
  kas() {
    const riwayat = [...(data.Kas || [])].reverse().map(k =>
      `<tr><td>${k.Tanggal}</td><td>${k.Nama || "-"}</td>
       <td class="${k.Jenis === "Masuk" ? "lunas" : "nunggak"}">${k.Jenis}</td>
       <td>${rupiah(k.Jumlah)}</td><td>${k.Keterangan || ""}</td></tr>`).join("");
    return `<div class="kartu-baris">
        ${kartu("Saldo kas", rupiah(totalMasuk() - totalKeluar()), "Masuk " + rupiah(totalMasuk()) + " · Keluar " + rupiah(totalKeluar()))}
        ${kartu(rupiah(KAS_PER_MINGGU) + "/minggu", "sejak " + namaBulan(kunciBulan(seninDari(KAS_MULAI))), "Kas mingguan, di luar event")}
        ${kartu("Event aktif", daftarEvent().length, daftarEvent().map(e => e["Nama Event"]).join(", ") || "Belum ada event")}
      </div>
      <div class="panel"><input id="cari-nama" type="search" placeholder="Cari nama kamu..." style="width:100%"></div>
      <h2>Tanggungan per orang</h2>` +
      tabelTanggungan() +
      tabelKalender() +
      `<h2>Riwayat transaksi kas</h2>` +
      tabel(["Tanggal", "Nama", "Jenis", "Jumlah", "Keterangan"],
        riwayat || `<tr><td colspan="5">Belum ada transaksi</td></tr>`);
  },
  pengumuman() {
    const admin = !!sesi();
    const daftar = pengumumanUrut();
    return (admin
      ? `<button class="btn-utama" id="buka-tambah-pengumuman">+ Buat Pengumuman</button>` : "") +
      (daftar.length
        ? daftar.map(p => kartuPengumuman(p, admin)).join("")
        : `<div class="panel">Belum ada pengumuman.</div>`);
  },
  dashboard() {
    const mhs = data.Mahasiswa || [];
    const hariIni = new Date().toISOString().slice(0, 10);
    const tugasMendatang = (data.Tugas || [])
      .filter(t => String(t.Deadline) >= hariIni).length;
    const totalKurangKas = mhs.reduce((s, m) => s + kurangKas(m), 0);
    const totalKurangEv = mhs.reduce((s, m) => s + totalKurangEvent(m["Nama Lengkap"]), 0);
    const lunasKas = mhs.filter(m => kurangKas(m) === 0).length;

    const palingNunggak = mhs.map(m => ({
        nama: m["Nama Lengkap"],
        kas: kurangKas(m),
        ev: totalKurangEvent(m["Nama Lengkap"])
      }))
      .map(x => ({ ...x, total: x.kas + x.ev }))
      .filter(x => x.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
    const barisNunggak = palingNunggak.map((x, i) =>
      `<tr><td>${i + 1}</td><td>${x.nama}</td><td>${rupiah(x.kas)}</td>
       <td>${rupiah(x.ev)}</td><td><b>${rupiah(x.total)}</b></td></tr>`).join("");

    const progressEvent = daftarEvent().map(ev => {
      const target = mhs.reduce((s, m) => s + targetEvent(ev, m["Nama Lengkap"]), 0);
      const terkumpul = (data["Event Bayar"] || [])
        .filter(b => b["Nama Event"] === ev["Nama Event"])
        .reduce((s, b) => s + Number(b.Jumlah || 0), 0);
      const persen = target ? Math.round(terkumpul / target * 100) : 0;
      return `<div style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;gap:10px">
          <b>${ev["Nama Event"]}</b><span>${persen}%</span></div>
        ${bar(persen)}
        <small>Terkumpul ${rupiah(terkumpul)} dr target ${rupiah(target)}</small>
      </div>`;
    }).join("");

    const perBulan = {};
    kasMasuk().forEach(k => {
      const kunci = String(k.Tanggal).slice(0, 7);
      perBulan[kunci] = (perBulan[kunci] || 0) + Number(k.Jumlah || 0);
    });
    const bulanUrut = Object.keys(perBulan).sort();
    const maksBulan = Math.max(1, ...Object.values(perBulan));
    const grafikBulan = bulanUrut.map(b =>
      `<div style="margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;gap:10px">
          <span>${namaBulan(b)}</span><b>${rupiah(perBulan[b])}</b></div>
        ${bar(perBulan[b] / maksBulan * 100)}
      </div>`).join("");

    return `<div class="kartu-baris">
        ${kartu("Saldo kas", rupiah(totalMasuk() - totalKeluar()), "Masuk " + rupiah(totalMasuk()) + " · Keluar " + rupiah(totalKeluar()))}
        ${kartu("Tanggungan kas", rupiah(totalKurangKas), lunasKas + "/" + mhs.length + " org lunas kas")}
        ${kartu("Tanggungan event", rupiah(totalKurangEv), daftarEvent().map(e => e["Nama Event"]).join(", ") || "Belum ada event")}
        ${kartu("Tugas mendatang", tugasMendatang, "Deadline blm lewat")}
      </div>
      <h2>Paling nunggak</h2>` +
      tabel(["#", "Nama", "Kurang Kas", "Kurang Event", "Total"],
        barisNunggak || `<tr><td colspan="5">Smua lunas, mantap</td></tr>`) +
      `<h2>Progress event</h2>
      <div class="panel">${progressEvent || "Belum ada event."}</div>
      <h2>Pemasukan kas per bulan</h2>
      <div class="panel">${grafikBulan || "Belum ada pemasukan kas."}</div>`;
  },
  "kelola-kas"() {
    const barisKas = [...(data.Kas || [])].reverse().map(k => `<tr>
      <td>${k.Tanggal}</td><td>${k.Nama || "-"}</td><td>${k.Jenis}</td>
      <td>${rupiah(k.Jumlah)}</td><td>${k.Keterangan || ""}</td>
      <td><button type="button" class="btn-edit btn-edit-kas" data-id="${k.ID}">Edit</button>
      <button type="button" class="btn-hapus btn-hapus-kas" data-id="${k.ID}">Hapus</button></td></tr>`).join("");
    const barisMulai = (data.Mahasiswa || []).map(m => `<tr>
      <td>${m["Nama Lengkap"]}</td><td>${m["Mulai Kas"] || KAS_MULAI + " (umum)"}</td>
      <td>${rupiah(tagihanKas(m))}</td>
      <td><button type="button" class="btn-edit btn-edit-mulai" data-id="${m.ID}">Edit Mulai</button></td></tr>`).join("");
    const barisEvent = daftarEvent().map(ev => `<tr>
      <td>${ev["Nama Event"]}</td><td>${rupiah(ev["Target Default"])}</td>
      <td>${ev.Keterangan || ""}</td>
      <td><button type="button" class="btn-edit btn-edit-event" data-id="${ev.ID}">Edit</button>
      <button type="button" class="btn-hapus btn-hapus-event" data-id="${ev.ID}">Hapus</button></td></tr>`).join("");
    const barisBayar = [...(data["Event Bayar"] || [])].reverse().map(b => `<tr>
      <td>${b.Tanggal}</td><td>${b["Nama Event"]}</td><td>${b["Nama Mahasiswa"]}</td>
      <td>${rupiah(b.Jumlah)}</td>
      <td><button type="button" class="btn-edit btn-edit-bayar" data-id="${b.ID}">Edit</button>
      <button type="button" class="btn-hapus btn-hapus-bayar" data-id="${b.ID}">Hapus</button></td></tr>`).join("");
    return `<h2>Rekap tanggungan</h2>` + tabelTanggungan() +
      `<h2>Kas mingguan</h2>
       <button class="btn-utama" id="buka-tambah-kas">+ Catat Transaksi Kas</button>` +
      tabel(["Tanggal", "Nama", "Jenis", "Jumlah", "Keterangan", "Aksi"],
        barisKas || `<tr><td colspan="6">Belum ada transaksi</td></tr>`) +
      `<h2>Mulai kas per murid</h2>` +
      tabel(["Nama", "Mulai Kas", "Tagihan s/d skrg", "Aksi"], barisMulai) +
      `<h2>Event</h2>
       <button class="btn-utama" id="buka-tambah-event">+ Buat Event</button>
       <button class="btn-utama" id="buka-bayar-event">+ Catat Bayar Event</button>
       <button class="btn-utama" id="buka-target-event">Atur Target Khusus</button>` +
      tabel(["Nama Event", "Target Default", "Keterangan", "Aksi"],
        barisEvent || `<tr><td colspan="4">Belum ada event</td></tr>`) +
      `<h2>Pembayaran event</h2>` +
      tabel(["Tanggal", "Event", "Nama", "Jumlah", "Aksi"],
        barisBayar || `<tr><td colspan="5">Belum ada pembayaran event</td></tr>`);
  },
  "kelola-tugas"() {
    const baris = (data.Tugas || []).map(t => `<tr>
      <td>${t["Mata Kuliah"]}</td><td>${t.Judul}</td><td>${t.Deadline}</td>
      <td><button type="button" class="btn-edit btn-edit-tugas" data-id="${t.ID}">Edit</button>
      <button type="button" class="btn-hapus btn-hapus-tugas" data-id="${t.ID}">Hapus</button></td></tr>`).join("");
    return `<button class="btn-utama" id="buka-tambah-tugas">+ Tambah Tugas</button>` +
      tabel(["Mata Kuliah", "Judul", "Deadline", "Aksi"],
        baris || `<tr><td colspan="4">Belum ada tugas</td></tr>`);
  }
};

function tampilkan(tab) {
  if (tab === "kelola-event") tab = "kelola-kas";
  tabAktif = tab;
  document.querySelector("#judul-halaman").textContent = JUDUL[tab] || tab;
  document.querySelectorAll("#sidebar nav button").forEach(b =>
    b.classList.toggle("aktif", b.dataset.tab === tab));
  isi.innerHTML = halaman[tab]();
  tutupSidebar();

  const cari = document.querySelector("#cari-nama");
  if (cari) cari.addEventListener("input", () => {
    const q = cari.value.toLowerCase();
    document.querySelectorAll(".baris-mhs").forEach(r =>
      r.style.display = r.dataset.nama.includes(q) ? "" : "none");
  });
  const cariGlobal = document.querySelector("#cari-global");
  if (cariGlobal) cariGlobal.addEventListener("input", () => {
    document.querySelector("#hasil-cari").innerHTML = hasilPencarian(cariGlobal.value);
  });
  const filter = document.querySelector("#filter-bulan");
  if (filter) filter.addEventListener("change", () => {
    bulanDipilih = filter.value;
    tampilkan("kas");
  });
  const filterMatkul = document.querySelector("#filter-matkul-kelompok");
  if (filterMatkul) filterMatkul.addEventListener("change", () => {
    matkulKelompok = filterMatkul.value;
    tampilkan("kelompok");
  });

  const pasang = (sel, fn) => document.querySelectorAll(sel)
    .forEach(b => b.addEventListener("click", () => fn(b)));
  const klik = (id, fn) => {
    const el = document.querySelector(id);
    if (el) el.addEventListener("click", fn);
  };

  klik("#buka-tambah-tugas", () => bukaFormTugas(null));
  pasang(".btn-edit-tugas", b => bukaFormTugas(data.Tugas.find(x => String(x.ID) === b.dataset.id)));
  pasang(".btn-hapus-tugas", b => hapusBaris("Tugas", b));

  klik("#buka-tambah-jadwal", () => bukaFormJadwal(null));
  pasang(".btn-edit-jadwal", b => bukaFormJadwal(data.Jadwal.find(x => String(x.ID) === b.dataset.id)));
  pasang(".btn-hapus-jadwal", b => hapusBaris("Jadwal", b));

  klik("#buka-tambah-pengumuman", () => bukaFormPengumuman(null));
  pasang(".btn-edit-pengumuman", b => bukaFormPengumuman((data.Pengumuman || []).find(x => String(x.ID) === b.dataset.id)));
  pasang(".btn-hapus-pengumuman", b => hapusBaris("Pengumuman", b));

  klik("#buka-tambah-mahasiswa", () => bukaFormMahasiswa(null));
  pasang(".btn-edit-mahasiswa", b => bukaFormMahasiswa(data.Mahasiswa.find(x => String(x.ID) === b.dataset.id)));
  pasang(".btn-hapus-mahasiswa", b => hapusBaris("Mahasiswa", b));

  klik("#buka-tambah-kelompok", () => bukaFormKelompok(null));
  pasang(".btn-edit-kelompok", b => bukaFormKelompok((data.Kelompok || []).find(x => String(x.ID) === b.dataset.id)));
  pasang(".btn-hapus-kelompok", b => hapusBaris("Kelompok", b));

  klik("#buka-tambah-kas", () => bukaFormKas(null));
  pasang(".btn-edit-kas", b => bukaFormKas(data.Kas.find(x => String(x.ID) === b.dataset.id)));
  pasang(".btn-hapus-kas", b => hapusBaris("Kas", b));
  pasang(".btn-edit-mulai", b => bukaFormMulai(data.Mahasiswa.find(x => String(x.ID) === b.dataset.id)));

  klik("#buka-tambah-event", () => bukaFormEvent(null));
  pasang(".btn-edit-event", b => bukaFormEvent(daftarEvent().find(x => String(x.ID) === b.dataset.id)));
  pasang(".btn-hapus-event", b => hapusBaris("Event", b));
  klik("#buka-bayar-event", () => bukaFormBayar(null));
  pasang(".btn-edit-bayar", b => bukaFormBayar((data["Event Bayar"] || []).find(x => String(x.ID) === b.dataset.id)));
  pasang(".btn-hapus-bayar", b => hapusBaris("Event Bayar", b));
  klik("#buka-target-event", bukaFormTarget);
}

async function hapusBaris(sheet, tombol) {
  if (!confirm("Hapus data ini?")) return;
  tombol.disabled = true;
  const hasil = await kirim({
    pin: sesi().pin, sheet, action: "hapus", data: { "ID": tombol.dataset.id }
  });
  if (hasil.ok) muat(); else alert(hasil.pesan || "Gagal");
}

// ---------- Popup tugas ----------
const dialogTugas = document.querySelector("#dialog-tugas");
const formTugas = document.querySelector("#form-tugas");
function bukaFormTugas(t) {
  formTugas.reset();
  formTugas.matkul.innerHTML = (data.Jadwal || [])
    .map(j => `<option>${j["Mata Kuliah"]}</option>`).join("");
  document.querySelector("#judul-form-tugas").textContent = t ? "Edit Tugas" : "Tambah Tugas";
  document.querySelector("#tombol-simpan-tugas").textContent = t ? "Simpan Perubahan" : "Tambah Tugas";
  if (t) {
    formTugas.id.value = t.ID;
    formTugas.matkul.value = t["Mata Kuliah"];
    formTugas.judul.value = t.Judul;
    formTugas.deadline.value = t.Deadline;
    formTugas.keterangan.value = t.Keterangan || "";
  }
  dialogTugas.showModal();
}
document.querySelector("#tugas-batal").addEventListener("click", () => dialogTugas.close());
formTugas.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = formTugas;
  const tombol = document.querySelector("#tombol-simpan-tugas");
  tombol.disabled = true; tombol.textContent = "Menyimpan...";
  const hasil = await kirim({
    pin: sesi().pin, sheet: "Tugas",
    action: f.id.value ? "edit" : "tambah",
    data: { "ID": f.id.value, "Mata Kuliah": f.matkul.value, "Judul": f.judul.value,
            "Deadline": f.deadline.value, "Keterangan": f.keterangan.value }
  });
  tombol.disabled = false;
  if (hasil.ok) { dialogTugas.close(); muat(); }
  else alert(hasil.pesan || "Gagal");
});

// ---------- Popup lain (dibikin dr JS) ----------
const btnBatal = id =>
  `<button type="button" id="${id}" style="background:#fff;color:var(--ink);border:1px solid var(--line)">Batal</button>`;

document.body.insertAdjacentHTML("beforeend", `
<dialog id="dialog-jadwal"><h2 id="judul-form-jadwal">Tambah Jadwal</h2>
  <form id="form-jadwal"><input type="hidden" name="id">
    <input name="matkul" placeholder="Mata kuliah" required>
    <input name="dosen" placeholder="Nama dosen" required>
    <select name="hari">
      <option>Senin</option><option>Selasa</option><option>Rabu</option>
      <option>Kamis</option><option>Jumat</option><option>Sabtu</option><option>Minggu</option>
    </select>
    <label>Jam mulai <input name="mulai" type="time" required style="width:100%"></label>
    <label>Jam selesai <input name="selesai" type="time" required style="width:100%"></label>
    <input name="kode" placeholder="Kode MK (opsional)">
    <input name="keterangan" placeholder="Keterangan (opsional)">
    <div>${btnBatal("jadwal-batal")}<button type="submit" id="tombol-simpan-jadwal">Simpan</button></div>
  </form></dialog>
<dialog id="dialog-pengumuman"><h2 id="judul-form-pengumuman">Buat Pengumuman</h2>
  <form id="form-pengumuman"><input type="hidden" name="id">
    <input name="judul" placeholder="Judul pengumuman" required>
    <textarea name="isi" rows="6" placeholder="Isi pengumuman" required
      style="padding:11px;font-size:14px;font-family:inherit;border:1px solid var(--line);border-radius:10px"></textarea>
    <label>Tanggal <input name="tanggal" type="date" required style="width:100%"></label>
    <div>${btnBatal("pengumuman-batal")}<button type="submit" id="tombol-simpan-pengumuman">Simpan</button></div>
  </form></dialog>
<dialog id="dialog-mahasiswa"><h2 id="judul-form-mahasiswa">Tambah Mahasiswa</h2>
  <form id="form-mahasiswa"><input type="hidden" name="id">
    <input name="nama" placeholder="Nama lengkap" required>
    <input name="panggilan" placeholder="Nama panggilan" required>
    <input name="nim" placeholder="NIM" inputmode="numeric" required>
    <label>Mulai kas <input name="mulai" type="date" style="width:100%"></label>
    <div>${btnBatal("mahasiswa-batal")}<button type="submit" id="tombol-simpan-mahasiswa">Simpan</button></div>
  </form></dialog>
<dialog id="dialog-kelompok"><h2 id="judul-form-kelompok">Tambah Kelompok</h2>
  <form id="form-kelompok"><input type="hidden" name="id">
    <div id="kelompok-tahap1" style="display:grid;gap:10px">
      <label>Mata kuliah <select name="matkul" style="width:100%"></select></label>
      <label>Kelompok berapa
        <input name="nomor" type="number" min="1" placeholder="Misal 1" style="width:100%">
      </label>
      <div>${btnBatal("kelompok-batal")}
        <button type="button" id="kelompok-lanjut">Lanjut, Pilih Anggota</button></div>
    </div>
    <div id="kelompok-tahap2" hidden style="display:grid;gap:10px">
      <div id="kelompok-info"></div>
      <div id="daftar-anggota" style="max-height:260px;overflow-y:auto;display:grid;gap:6px"></div>
      <div id="kelompok-terpilih"></div>
      <div>
        <button type="button" id="kelompok-kembali"
          style="background:#fff;color:var(--ink);border:1px solid var(--line)">Kembali</button>
        <button type="button" id="kelompok-simpan-lanjut">Simpan &amp; Lanjut</button>
      </div>
      <button type="submit" id="tombol-simpan-kelompok">Simpan &amp; Selesai</button>
    </div>
  </form></dialog>
<dialog id="dialog-kas"><h2 id="judul-form-kas">Catat Transaksi Kas</h2>
  <form id="form-kas"><input type="hidden" name="id">
    <select name="jenis"><option>Masuk</option><option>Keluar</option></select>
    <select name="nama"></select>
    <input name="tanggal" type="date" required>
    <input name="jumlah" type="number" min="0" step="500" placeholder="Jumlah (Rp)" required>
    <input name="keterangan" placeholder="Keterangan (opsional)">
    <div>${btnBatal("kas-batal")}<button type="submit" id="tombol-simpan-kas">Simpan</button></div>
  </form></dialog>
<dialog id="dialog-mulai"><h2>Mulai Kas</h2>
  <form id="form-mulai"><input type="hidden" name="id">
    <div id="nama-mulai"></div>
    <label>Bayar kas mulai tanggal <input name="mulai" type="date" required style="width:100%"></label>
    <div>${btnBatal("mulai-batal")}<button type="submit" id="tombol-simpan-mulai">Simpan</button></div>
  </form></dialog>
<dialog id="dialog-event"><h2 id="judul-form-event">Buat Event</h2>
  <form id="form-event"><input type="hidden" name="id">
    <input name="nama" placeholder="Nama event, misal PDH" required>
    <input name="target" type="number" min="0" step="1000" placeholder="Target per orang (Rp)" required>
    <input name="keterangan" placeholder="Keterangan (opsional)">
    <div>${btnBatal("event-batal")}<button type="submit" id="tombol-simpan-event">Simpan</button></div>
  </form></dialog>
<dialog id="dialog-bayar"><h2 id="judul-form-bayar">Catat Bayar Event</h2>
  <form id="form-bayar"><input type="hidden" name="id">
    <select name="event"></select>
    <select name="nama"></select>
    <input name="tanggal" type="date" required>
    <input name="jumlah" type="number" min="0" step="500" placeholder="Jumlah (Rp)" required>
    <div>${btnBatal("bayar-batal")}<button type="submit" id="tombol-simpan-bayar">Simpan</button></div>
  </form></dialog>
<dialog id="dialog-target"><h2>Target Khusus</h2>
  <form id="form-target">
    <select name="event"></select>
    <select name="nama"></select>
    <input name="target" type="number" min="0" step="1000" placeholder="Target orang ini (Rp)" required>
    <div>${btnBatal("target-batal")}<button type="submit" id="tombol-simpan-target">Simpan</button></div>
  </form></dialog>`);

const $ = sel => document.querySelector(sel);
const opsiMahasiswa = kosong =>
  (kosong ? `<option value="">- (pengeluaran)</option>` : "") +
  (data.Mahasiswa || []).map(m => `<option>${m["Nama Lengkap"]}</option>`).join("");
const opsiEvent = () =>
  daftarEvent().map(ev => `<option>${ev["Nama Event"]}</option>`).join("");

async function simpanPopup(tombolId, dialog, body) {
  const tombol = $(tombolId);
  tombol.disabled = true; tombol.textContent = "Menyimpan...";
  const hasil = await kirim({ pin: sesi().pin, ...body });
  tombol.disabled = false; tombol.textContent = "Simpan";
  if (hasil.ok) { dialog.close(); muat(); }
  else alert(hasil.pesan || "Gagal");
}

// Jadwal
const dialogJadwal = $("#dialog-jadwal"), formJadwal = $("#form-jadwal");
function bukaFormJadwal(j) {
  formJadwal.reset();
  $("#judul-form-jadwal").textContent = j ? "Edit Jadwal" : "Tambah Jadwal";
  if (j) {
    formJadwal.id.value = j.ID;
    formJadwal.matkul.value = j["Mata Kuliah"];
    formJadwal.dosen.value = j.Dosen;
    formJadwal.hari.value = j.Hari;
    formJadwal.mulai.value = j["Jam Mulai"];
    formJadwal.selesai.value = j["Jam Selesai"];
    formJadwal.kode.value = j["Kode MK"] || "";
    formJadwal.keterangan.value = j.Keterangan || "";
  }
  dialogJadwal.showModal();
}
$("#jadwal-batal").addEventListener("click", () => dialogJadwal.close());
formJadwal.addEventListener("submit", e => {
  e.preventDefault();
  const f = formJadwal;
  simpanPopup("#tombol-simpan-jadwal", dialogJadwal, {
    sheet: "Jadwal", action: f.id.value ? "edit" : "tambah",
    data: { "ID": f.id.value, "Kode MK": f.kode.value.trim(),
            "Mata Kuliah": f.matkul.value.trim(), "Dosen": f.dosen.value.trim(),
            "Hari": f.hari.value, "Jam Mulai": f.mulai.value,
            "Jam Selesai": f.selesai.value, "Keterangan": f.keterangan.value.trim() }
  });
});

// Pengumuman
const dialogPengumuman = $("#dialog-pengumuman"), formPengumuman = $("#form-pengumuman");
function bukaFormPengumuman(p) {
  formPengumuman.reset();
  $("#judul-form-pengumuman").textContent = p ? "Edit Pengumuman" : "Buat Pengumuman";
  formPengumuman.tanggal.value = new Date().toISOString().slice(0, 10);
  if (p) {
    formPengumuman.id.value = p.ID;
    formPengumuman.judul.value = p.Judul;
    formPengumuman.isi.value = p.Isi;
    formPengumuman.tanggal.value = p.Tanggal;
  }
  dialogPengumuman.showModal();
}
$("#pengumuman-batal").addEventListener("click", () => dialogPengumuman.close());
formPengumuman.addEventListener("submit", e => {
  e.preventDefault();
  const f = formPengumuman;
  simpanPopup("#tombol-simpan-pengumuman", dialogPengumuman, {
    sheet: "Pengumuman", action: f.id.value ? "edit" : "tambah",
    data: { "ID": f.id.value, "Tanggal": f.tanggal.value,
            "Judul": f.judul.value.trim(), "Isi": f.isi.value.trim() }
  });
});

// Mahasiswa
const dialogMahasiswa = $("#dialog-mahasiswa"), formMahasiswa = $("#form-mahasiswa");
function bukaFormMahasiswa(m) {
  formMahasiswa.reset();
  $("#judul-form-mahasiswa").textContent = m ? "Edit Mahasiswa" : "Tambah Mahasiswa";
  formMahasiswa.mulai.value = KAS_MULAI;
  if (m) {
    formMahasiswa.id.value = m.ID;
    formMahasiswa.nama.value = m["Nama Lengkap"];
    formMahasiswa.panggilan.value = m["Nama Panggilan"];
    formMahasiswa.nim.value = m.NIM;
    formMahasiswa.mulai.value = m["Mulai Kas"] || KAS_MULAI;
  }
  dialogMahasiswa.showModal();
}
$("#mahasiswa-batal").addEventListener("click", () => dialogMahasiswa.close());
formMahasiswa.addEventListener("submit", e => {
  e.preventDefault();
  const f = formMahasiswa;
  const lama = (data.Mahasiswa || []).find(x => String(x.ID) === f.id.value);
  if (lama && lama["Nama Lengkap"] !== f.nama.value &&
      !confirm("Nama lengkap diganti. Riwayat kas/event/kelompok atas nama lama ga akan nyambung lg. Lanjut?"))
    return;
  simpanPopup("#tombol-simpan-mahasiswa", dialogMahasiswa, {
    sheet: "Mahasiswa", action: f.id.value ? "edit" : "tambah",
    data: { ...(lama || {}), "ID": f.id.value, "Nama Lengkap": f.nama.value.trim(),
            "Nama Panggilan": f.panggilan.value.trim(), "NIM": f.nim.value.trim(),
            "Mulai Kas": f.mulai.value }
  });
});

// Kelompok, popup bertahap
const dialogKelompok = $("#dialog-kelompok"), formKelompok = $("#form-kelompok");
let kelompokDiedit = null;

function bukaFormKelompok(k, matkul, nomor) {
  kelompokDiedit = k;
  formKelompok.reset();
  formKelompok.matkul.innerHTML = [...new Set((data.Jadwal || []).map(j => j["Mata Kuliah"]))]
    .map(m => `<option>${m}</option>`).join("");
  formKelompok.matkul.value = matkul || (k ? k["Mata Kuliah"] : matkulKelompok);
  const nomorAda = (data.Kelompok || [])
    .filter(x => x["Mata Kuliah"] === formKelompok.matkul.value)
    .map(x => Number(x["Nomor Kelompok"]) || 0);
  formKelompok.nomor.value = nomor || (k ? k["Nomor Kelompok"] : Math.max(0, ...nomorAda) + 1);
  formKelompok.id.value = k ? k.ID : "";
  $("#judul-form-kelompok").textContent = k ? "Edit Kelompok" : "Tambah Kelompok";
  $("#kelompok-tahap1").hidden = false;
  $("#kelompok-tahap2").hidden = true;
  if (!dialogKelompok.open) dialogKelompok.showModal();
}

$("#kelompok-batal").addEventListener("click", () => dialogKelompok.close());
$("#kelompok-kembali").addEventListener("click", () => {
  $("#kelompok-tahap1").hidden = false;
  $("#kelompok-tahap2").hidden = true;
});

$("#kelompok-lanjut").addEventListener("click", () => {
  const f = formKelompok;
  if (!f.nomor.value) return alert("Isi kelompok berapa dl");
  const matkul = f.matkul.value;
  const terpakai = new Set((data.Kelompok || [])
    .filter(x => x["Mata Kuliah"] === matkul &&
      String(x.ID) !== String(kelompokDiedit ? kelompokDiedit.ID : ""))
    .flatMap(x => String(x.Anggota || "").split(",").map(s => s.trim())));
  const anggotaLama = kelompokDiedit
    ? String(kelompokDiedit.Anggota || "").split(",").map(s => s.trim()) : [];
  const tersedia = (data.Mahasiswa || [])
    .filter(m => !terpakai.has(m["Nama Lengkap"]));
  $("#kelompok-info").innerHTML =
    `<b>${matkul} · Kelompok ${f.nomor.value}</b><br>` +
    `<small>${tersedia.length} mahasiswa blm punya kelompok di matkul ini</small>`;
  $("#daftar-anggota").innerHTML = tersedia.map(m => `
    <label style="display:flex;gap:8px;align-items:center">
      <input type="checkbox" name="anggota" value="${m["Nama Lengkap"]}"
        ${anggotaLama.includes(m["Nama Lengkap"]) ? "checked" : ""}>
      ${m["Nama Lengkap"]} (${m["Nama Panggilan"]})
    </label>`).join("") || "Smua udh punya kelompok.";
  const hitung = () => {
    const n = f.querySelectorAll('input[name="anggota"]:checked').length;
    $("#kelompok-terpilih").textContent = n ? n + " orang terpilih" : "";
  };
  f.querySelectorAll('input[name="anggota"]')
    .forEach(c => c.addEventListener("change", hitung));
  hitung();
  $("#kelompok-simpan-lanjut").hidden = !!kelompokDiedit;
  $("#kelompok-tahap1").hidden = true;
  $("#kelompok-tahap2").hidden = false;
});

async function simpanKelompok(lanjut) {
  const f = formKelompok;
  const anggota = [...f.querySelectorAll('input[name="anggota"]:checked')]
    .map(c => c.value);
  if (!anggota.length) return alert("Centang anggotanya dl, minimal 1");
  const matkul = f.matkul.value;
  const nomor = Number(f.nomor.value);
  matkulKelompok = matkul;
  const tombol = lanjut ? $("#kelompok-simpan-lanjut") : $("#tombol-simpan-kelompok");
  tombol.disabled = true; tombol.textContent = "Menyimpan...";
  const hasil = await kirim({
    pin: sesi().pin, sheet: "Kelompok",
    action: f.id.value ? "edit" : "tambah",
    data: { "ID": f.id.value, "Mata Kuliah": matkul,
            "Nomor Kelompok": nomor, "Anggota": anggota.join(", ") }
  });
  tombol.disabled = false;
  tombol.textContent = lanjut ? "Simpan & Lanjut" : "Simpan & Selesai";
  if (!hasil.ok) return alert(hasil.pesan || "Gagal");
  const res = await fetch(API_URL);
  data = (await res.json()).data;
  localStorage.setItem("dataKelas", JSON.stringify(data));
  tampilkan("kelompok");
  if (lanjut) bukaFormKelompok(null, matkul, nomor + 1);
  else dialogKelompok.close();
}
$("#kelompok-simpan-lanjut").addEventListener("click", () => simpanKelompok(true));
formKelompok.addEventListener("submit", e => {
  e.preventDefault();
  simpanKelompok(false);
});

// Kas
const dialogKas = $("#dialog-kas"), formKas = $("#form-kas");
function bukaFormKas(k) {
  formKas.reset();
  formKas.nama.innerHTML = opsiMahasiswa(true);
  formKas.tanggal.value = new Date().toISOString().slice(0, 10);
  $("#judul-form-kas").textContent = k ? "Edit Transaksi Kas" : "Catat Transaksi Kas";
  if (k) {
    formKas.id.value = k.ID; formKas.jenis.value = k.Jenis;
    formKas.nama.value = k.Nama || ""; formKas.tanggal.value = k.Tanggal;
    formKas.jumlah.value = k.Jumlah; formKas.keterangan.value = k.Keterangan || "";
  }
  dialogKas.showModal();
}
$("#kas-batal").addEventListener("click", () => dialogKas.close());
formKas.addEventListener("submit", e => {
  e.preventDefault();
  const f = formKas;
  if (f.jenis.value === "Masuk" && !f.nama.value)
    return alert("Pilih nama mahasiswa dl buat pembayaran masuk");
  simpanPopup("#tombol-simpan-kas", dialogKas, {
    sheet: "Kas", action: f.id.value ? "edit" : "tambah",
    data: { "ID": f.id.value, "Tanggal": f.tanggal.value, "Nama": f.nama.value,
            "Jenis": f.jenis.value, "Jumlah": Number(f.jumlah.value),
            "Keterangan": f.keterangan.value }
  });
});

// Mulai kas
const dialogMulai = $("#dialog-mulai"), formMulai = $("#form-mulai");
function bukaFormMulai(m) {
  formMulai.reset();
  formMulai.id.value = m.ID;
  $("#nama-mulai").textContent = m["Nama Lengkap"];
  formMulai.mulai.value = m["Mulai Kas"] || KAS_MULAI;
  dialogMulai.showModal();
}
$("#mulai-batal").addEventListener("click", () => dialogMulai.close());
formMulai.addEventListener("submit", e => {
  e.preventDefault();
  const m = data.Mahasiswa.find(x => String(x.ID) === formMulai.id.value);
  simpanPopup("#tombol-simpan-mulai", dialogMulai, {
    sheet: "Mahasiswa", action: "edit",
    data: { ...m, "Mulai Kas": formMulai.mulai.value }
  });
});

// Event
const dialogEvent = $("#dialog-event"), formEvent = $("#form-event");
function bukaFormEvent(ev) {
  formEvent.reset();
  $("#judul-form-event").textContent = ev ? "Edit Event" : "Buat Event";
  if (ev) {
    formEvent.id.value = ev.ID; formEvent.nama.value = ev["Nama Event"];
    formEvent.target.value = ev["Target Default"];
    formEvent.keterangan.value = ev.Keterangan || "";
  }
  dialogEvent.showModal();
}
$("#event-batal").addEventListener("click", () => dialogEvent.close());
formEvent.addEventListener("submit", e => {
  e.preventDefault();
  const f = formEvent;
  simpanPopup("#tombol-simpan-event", dialogEvent, {
    sheet: "Event", action: f.id.value ? "edit" : "tambah",
    data: { "ID": f.id.value, "Nama Event": f.nama.value,
            "Target Default": Number(f.target.value), "Keterangan": f.keterangan.value }
  });
});

// Bayar event
const dialogBayar = $("#dialog-bayar"), formBayar = $("#form-bayar");
function bukaFormBayar(b) {
  if (!daftarEvent().length) return alert("Bikin eventnya dl");
  formBayar.reset();
  formBayar.event.innerHTML = opsiEvent();
  formBayar.nama.innerHTML = opsiMahasiswa(false);
  formBayar.tanggal.value = new Date().toISOString().slice(0, 10);
  $("#judul-form-bayar").textContent = b ? "Edit Bayar Event" : "Catat Bayar Event";
  if (b) {
    formBayar.id.value = b.ID; formBayar.event.value = b["Nama Event"];
    formBayar.nama.value = b["Nama Mahasiswa"];
    formBayar.tanggal.value = b.Tanggal; formBayar.jumlah.value = b.Jumlah;
  }
  dialogBayar.showModal();
}
$("#bayar-batal").addEventListener("click", () => dialogBayar.close());
formBayar.addEventListener("submit", e => {
  e.preventDefault();
  const f = formBayar;
  simpanPopup("#tombol-simpan-bayar", dialogBayar, {
    sheet: "Event Bayar", action: f.id.value ? "edit" : "tambah",
    data: { "ID": f.id.value, "Nama Event": f.event.value,
            "Nama Mahasiswa": f.nama.value, "Tanggal": f.tanggal.value,
            "Jumlah": Number(f.jumlah.value) }
  });
});

// Target khusus
const dialogTarget = $("#dialog-target"), formTarget = $("#form-target");
function bukaFormTarget() {
  if (!daftarEvent().length) return alert("Bikin eventnya dl");
  formTarget.reset();
  formTarget.event.innerHTML = opsiEvent();
  formTarget.nama.innerHTML = opsiMahasiswa(false);
  dialogTarget.showModal();
}
$("#target-batal").addEventListener("click", () => dialogTarget.close());
formTarget.addEventListener("submit", e => {
  e.preventDefault();
  const f = formTarget;
  const lama = (data["Event Target"] || []).find(t =>
    t["Nama Event"] === f.event.value && t["Nama Mahasiswa"] === f.nama.value);
  simpanPopup("#tombol-simpan-target", dialogTarget, {
    sheet: "Event Target", action: lama ? "edit" : "tambah",
    data: { "ID": lama ? lama.ID : "", "Nama Event": f.event.value,
            "Nama Mahasiswa": f.nama.value, "Target": Number(f.target.value) }
  });
});

document.querySelectorAll("#sidebar nav button").forEach(b =>
  b.addEventListener("click", () => tampilkan(b.dataset.tab)));

gambarLogin();
muat();

// ---------- Buang emot di menu, ikon dr CSS aja ----------
document.querySelectorAll("#sidebar nav button").forEach(b => {
  b.textContent = b.textContent.replace(/^[^\p{L}]+/u, "").trim();
});

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");

// ===== Tab bawah (HP) + Grafik Kas =====
const gayaTab = document.createElement("style");
gayaTab.textContent = `
#tab-bawah{display:none}
@media (max-width:820px){
  #tombol-menu{display:none !important}
  body{padding-bottom:76px}
  #tab-bawah{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:50;
    background:#fff;border-top:1px solid #e2e8f0;
    padding:6px 4px calc(6px + env(safe-area-inset-bottom))}
  #tab-bawah button{flex:1;background:none;border:0;cursor:pointer;
    font-size:11px;color:#94a3b8;display:flex;flex-direction:column;
    align-items:center;gap:2px;padding:4px 0}
  #tab-bawah button span{font-size:20px;line-height:1}
  #tab-bawah button.aktif{color:#0f766e;font-weight:700}
}`;
document.head.appendChild(gayaTab);

const tabBawah = document.createElement("nav");
tabBawah.id = "tab-bawah";
tabBawah.innerHTML = `
  <button data-tujuan="beranda"><span>⌂</span>Beranda</button>
  <button data-tujuan="tugas"><span>☑</span>Tugas</button>
  <button data-tujuan="jadwal"><span>▦</span>Jadwal</button>
  <button data-tujuan="kas"><span>◔</span>Keuangan</button>
  <button data-tujuan="lainnya"><span>☰</span>Lainnya</button>`;
document.body.appendChild(tabBawah);

tabBawah.addEventListener("click", e => {
  const btn = e.target.closest("button");
  if (!btn) return;
  if (btn.dataset.tujuan === "lainnya") {
    sidebar.classList.add("buka");
    penutup.classList.add("tampil");
  } else {
    tampilkan(btn.dataset.tujuan);
  }
});

function tandaiTabAktif(tab) {
  tabBawah.querySelectorAll("button").forEach(b =>
    b.classList.toggle("aktif", b.dataset.tujuan === tab));
}

let grafikBatang, grafikDonat;
function gambarGrafik() {
  if (!window.Chart) {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/chart.js";
    s.onload = gambarGrafik;
    document.head.appendChild(s);
    return;
  }
  if (!document.querySelector("#grafik-kas")) {
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = `<h3>Kas masuk vs keluar</h3>
      <canvas id="grafik-kas" height="200"></canvas>
      <h3 style="margin-top:20px">Lunas vs nunggak kas</h3>
      <canvas id="grafik-lunas" height="200"></canvas>`;
    document.querySelector("#isi .kartu-baris")?.after(panel);
  }
  const perBulan = {};
  (data.Kas || []).forEach(k => {
    const b = String(k.Tanggal).slice(0, 7);
    perBulan[b] ??= { masuk: 0, keluar: 0 };
    perBulan[b][k.Jenis === "Masuk" ? "masuk" : "keluar"] += Number(k.Jumlah || 0);
  });
  const bulan = Object.keys(perBulan).sort();
  grafikBatang?.destroy();
  grafikBatang = new Chart(document.querySelector("#grafik-kas"), {
    type: "bar",
    data: { labels: bulan.map(namaBulan), datasets: [
      { label: "Masuk", data: bulan.map(b => perBulan[b].masuk),
        backgroundColor: "#0f766e", borderRadius: 6 },
      { label: "Keluar", data: bulan.map(b => perBulan[b].keluar),
        backgroundColor: "#f43f5e", borderRadius: 6 } ] },
    options: { plugins: { tooltip: { callbacks: {
      label: c => c.dataset.label + ": " + rupiah(c.parsed.y) } } } }
  });
  const mhs = data.Mahasiswa || [];
  const lunas = mhs.filter(m => kurangKas(m) === 0).length;
  grafikDonat?.destroy();
  grafikDonat = new Chart(document.querySelector("#grafik-lunas"), {
    type: "doughnut",
    data: { labels: ["Lunas", "Nunggak"], datasets: [{
      data: [lunas, mhs.length - lunas],
      backgroundColor: ["#0f766e", "#f59e0b"] }] }
  });
}

const tampilkanAsli = tampilkan;
tampilkan = function (tab) {
  tampilkanAsli(tab);
  tandaiTabAktif(tab);
  if (tab === "kas") gambarGrafik();
};
tandaiTabAktif(tabAktif);
if (tabAktif === "kas") gambarGrafik();

// ===== ROMBAK TAMPILAN PREMIUM =====
const font = document.createElement("link");
font.rel = "stylesheet";
font.href = "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap";
document.head.appendChild(font);

const gayaPremium = document.createElement("style");
gayaPremium.textContent = `
:root{--teal:#0d9488;--pale:#ccfbf1;--muted:#64748b}
*{font-family:"Plus Jakarta Sans",system-ui,sans-serif !important}
body{background:
  radial-gradient(600px 400px at 100% -5%,#99f6e4 0,transparent 60%),
  radial-gradient(500px 350px at -10% 30%,#bae6fd 0,transparent 60%),
  #f1f5f9;min-height:100vh}
#isi{max-width:1100px;margin:0 auto;padding:18px 16px 30px}
#isi>*{animation:naik .45s ease both}
#isi>*:nth-child(2){animation-delay:.05s}
#isi>*:nth-child(3){animation-delay:.1s}
#isi>*:nth-child(4){animation-delay:.15s}
#isi>*:nth-child(5){animation-delay:.2s}
@keyframes naik{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
h2{font-size:19px;font-weight:800;color:#0f172a;margin:26px 2px 12px}
.panel{background:rgba(255,255,255,.82);backdrop-filter:blur(10px);
  border:1px solid rgba(255,255,255,.9);border-radius:20px;padding:18px;
  box-shadow:0 10px 30px rgba(15,23,42,.07);margin-bottom:14px;overflow-x:auto}
.kartu-baris{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:6px}
.kartu{border-radius:20px;padding:18px;color:#fff;position:relative;overflow:hidden;
  box-shadow:0 12px 26px rgba(13,148,136,.28)}
.kartu:nth-child(4n+1){background:linear-gradient(135deg,#0d9488,#115e59)}
.kartu:nth-child(4n+2){background:linear-gradient(135deg,#0284c7,#1e40af)}
.kartu:nth-child(4n+3){background:linear-gradient(135deg,#7c3aed,#4c1d95)}
.kartu:nth-child(4n+4){background:linear-gradient(135deg,#f59e0b,#b45309)}
.kartu::after{content:"";position:absolute;width:110px;height:110px;border-radius:50%;
  background:rgba(255,255,255,.14);right:-35px;top:-35px}
.kartu .label{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;opacity:.85}
.kartu .angka{font-size:27px;font-weight:800;margin:6px 0 2px}
.kartu .ket{font-size:12px;opacity:.85}
table{width:100%;border-collapse:collapse;font-size:14px}
th{text-align:left;color:var(--muted);font-size:11px;letter-spacing:.06em;
  text-transform:uppercase;padding:8px 10px;border-bottom:2px solid #e2e8f0}
td{padding:11px 10px;border-bottom:1px solid #f1f5f9;color:#1e293b}
tr:last-child td{border-bottom:0}
tbody tr:hover,tr:hover td{background:#f0fdfa}
input,select{border:1.5px solid #e2e8f0 !important;border-radius:14px !important;
  padding:12px 14px !important;font-size:14px;background:#fff;outline:none}
input:focus,select:focus{border-color:var(--teal) !important;
  box-shadow:0 0 0 4px rgba(13,148,136,.15)}
.btn-utama{background:linear-gradient(135deg,#14b8a6,#0f766e);color:#fff;border:0;
  padding:12px 20px;border-radius:99px;font-weight:700;cursor:pointer;
  box-shadow:0 8px 20px rgba(13,148,136,.35);margin-bottom:14px}
.btn-edit,.btn-hapus{border:0;border-radius:99px;padding:6px 13px;
  font-size:12px;font-weight:700;cursor:pointer}
.btn-edit{background:#ccfbf1;color:#115e59}
.btn-hapus{background:#ffe4e6;color:#be123c}
.lunas{color:#059669;font-weight:700}
.nunggak{color:#e11d48;font-weight:700}
#sidebar{background:linear-gradient(180deg,#042f2e,#0f766e) !important;color:#fff}
#sidebar button{color:#ccfbf1 !important;background:transparent;border:0;
  border-radius:12px;padding:11px 14px;text-align:left;cursor:pointer;font-weight:600}
#sidebar button:hover{background:rgba(255,255,255,.12)}
.hero{background:linear-gradient(120deg,#042f2e,#0d9488 55%,#0ea5e9);
  border-radius:24px;padding:24px;color:#fff;margin-bottom:16px;
  box-shadow:0 18px 38px rgba(13,148,136,.35);position:relative;overflow:hidden}
.hero::after{content:"";position:absolute;width:220px;height:220px;border-radius:50%;
  background:rgba(255,255,255,.12);right:-70px;top:-90px}
.hero h1{margin:0;font-size:25px;font-weight:800}
.hero p{margin:6px 0 0;opacity:.88;font-size:14px}
.timeline{position:relative;margin:6px 0 2px 8px;padding-left:34px}
.timeline::before{content:"";position:absolute;left:9px;top:12px;bottom:12px;width:3px;
  border-radius:99px;background:linear-gradient(180deg,#14b8a6,#38bdf8,#a78bfa)}
.tl-item{position:relative;padding:10px 0 16px}
.tl-item::before{content:"";position:absolute;left:-34px;top:14px;width:15px;height:15px;
  border-radius:50%;background:#fff;border:4px solid #14b8a6;z-index:1}
.tl-item.selesai{opacity:.45}
.tl-item.selesai::before{border-color:#94a3b8;background:#cbd5e1}
.tl-item.berlangsung::before{border-color:#f59e0b;background:#fbbf24;
  animation:kedip 1.2s ease-in-out infinite}
@keyframes kedip{0%,100%{box-shadow:0 0 0 0 rgba(245,158,11,.5)}
  50%{box-shadow:0 0 0 10px rgba(245,158,11,0)}}
.tl-jam{font-size:12px;font-weight:800;color:#0d9488;letter-spacing:.04em}
.tl-matkul{font-size:16px;font-weight:800;color:#0f172a;margin:2px 0}
.tl-dosen{font-size:13px;color:var(--muted)}
.tl-badge{display:inline-block;font-size:11px;font-weight:800;border-radius:99px;
  padding:3px 10px;margin-left:8px;vertical-align:2px}
.tl-badge.live{background:#fef3c7;color:#b45309}
.tl-badge.next{background:#ccfbf1;color:#115e59}
@media (max-width:820px){
  #tab-bawah{left:12px !important;right:12px;bottom:12px !important;
    border-radius:24px;border:1px solid rgba(255,255,255,.8) !important;
    background:rgba(255,255,255,.88) !important;backdrop-filter:blur(14px);
    box-shadow:0 16px 36px rgba(15,23,42,.2);padding:8px 6px !important}
  body{padding-bottom:104px}
}`;
document.head.appendChild(gayaPremium);

function menitDari(teks) {
  const m = String(teks).match(/(\d{1,2})[:.](\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function percantikBeranda() {
  const isiEl = document.querySelector("#isi");
  if (!isiEl || isiEl.querySelector(".hero")) return;
  const hariIni = new Date().toLocaleDateString("id-ID",
    { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const jam = new Date().getHours();
  const sapa = jam < 11 ? "Selamat pagi" : jam < 15 ? "Selamat siang"
    : jam < 19 ? "Selamat sore" : "Selamat malam";
  const hero = document.createElement("div");
  hero.className = "hero";
  hero.innerHTML = `<h1>${sapa} 👋</h1>
    <p>${hariIni} · Kelas Bisnis Digital</p>`;
  isiEl.prepend(hero);

  const judulJadwal = [...isiEl.querySelectorAll("h2")]
    .find(h => h.textContent.includes("Jadwal hari ini"));
  const panel = judulJadwal?.nextElementSibling;
  const baris = panel ? [...panel.querySelectorAll("tr")].slice(1) : [];
  if (!panel || !baris.length || baris[0].cells.length < 3) return;
  const sekarang = new Date().getHours() * 60 + new Date().getMinutes();
  let adaBerikutnya = false;
  const items = baris.map(tr => {
    const [jamTeks, matkul, dosen] = [...tr.cells].map(c => c.textContent.trim());
    const [mulai, selesai] = jamTeks.split("-").map(menitDari);
    let kelas = "", badge = "";
    if (selesai !== null && sekarang > selesai) kelas = "selesai";
    else if (mulai !== null && sekarang >= mulai) {
      kelas = "berlangsung";
      badge = `<span class="tl-badge live">● Sedang berlangsung</span>`;
    } else if (!adaBerikutnya) {
      adaBerikutnya = true;
      badge = `<span class="tl-badge next">Berikutnya</span>`;
    }
    return `<div class="tl-item ${kelas}">
      <div class="tl-jam">${jamTeks}${badge}</div>
      <div class="tl-matkul">${matkul}</div>
      <div class="tl-dosen">${dosen}</div></div>`;
  }).join("");
  panel.innerHTML = `<div class="timeline">${items}</div>`;
}

const tampilkanSebelumRombak = tampilkan;
tampilkan = function (tab) {
  tampilkanSebelumRombak(tab);
  if (tab === "beranda") percantikBeranda();
};
if (tabAktif === "beranda") percantikBeranda();

// ===== PATCH WARNA OREN-BIRU + TABEL HP =====
const gayaPatch = document.createElement("style");
gayaPatch.textContent = `
:root{--teal:#ea580c;--pale:#ffedd5;--muted:#64748b}
body{background:#f8fafc}
.hero{background:linear-gradient(120deg,#111827,#1e3a8a 60%,#2563eb);
  box-shadow:0 16px 34px rgba(17,24,39,.28)}
.hero::after{background:rgba(249,115,22,.35)}
.panel{background:#fff;border:1px solid #e5e7eb;
  box-shadow:0 6px 20px rgba(17,24,39,.05)}
.kartu{background:#fff !important;color:#111827;
  border:1px solid #e5e7eb;border-top:5px solid #f97316;
  box-shadow:0 6px 20px rgba(17,24,39,.06)}
.kartu:nth-child(even){border-top-color:#2563eb}
.kartu::after{display:none}
.kartu .label{color:#ea580c !important;opacity:1}
.kartu:nth-child(even) .label{color:#2563eb !important}
.kartu .angka{color:#111827}
.kartu .ket{color:#64748b !important;opacity:1}
#sidebar{background:#111827 !important}
#sidebar button{background:transparent !important;color:#e5e7eb !important}
#sidebar button:hover{background:rgba(255,255,255,.1) !important}
#sidebar .aktif,#sidebar button.aktif{background:#f97316 !important;color:#fff !important}
.btn-utama{background:#f97316;box-shadow:0 8px 20px rgba(249,115,22,.3)}
.btn-edit{background:#dbeafe;color:#1d4ed8}
input:focus,select:focus{border-color:#f97316 !important;
  box-shadow:0 0 0 4px rgba(249,115,22,.15)}
.timeline::before{background:linear-gradient(180deg,#f97316,#2563eb)}
.tl-item::before{border-color:#f97316}
.tl-jam{color:#ea580c}
.tl-badge.next{background:#dbeafe;color:#1d4ed8}
#tab-bawah button.aktif{color:#ea580c}
@media (max-width:820px){
  .panel{overflow-x:visible}
  table,tbody,tr,td{display:block;width:100%}
  tr:first-child{display:none}
  tr{background:#fff;border:1px solid #e5e7eb;border-radius:16px;
    padding:8px 14px;margin-bottom:10px}
  td{display:flex;justify-content:space-between;gap:16px;
    padding:7px 0;border-bottom:1px dashed #f1f5f9;text-align:right}
  td:last-child{border-bottom:0}
  td::before{content:attr(data-label);color:#94a3b8;font-size:11px;
    font-weight:700;letter-spacing:.05em;text-transform:uppercase;
    text-align:left;padding-top:2px}
  td:first-child{font-weight:800;color:#111827;font-size:15px}
  td:first-child::before{display:none}
}`;
document.head.appendChild(gayaPatch);

function beriLabelTabel() {
  document.querySelectorAll("#isi table").forEach(tabelEl => {
    const header = [...tabelEl.querySelectorAll("tr:first-child th")]
      .map(th => th.textContent.trim());
    tabelEl.querySelectorAll("tr").forEach((tr, i) => {
      if (i === 0) return;
      [...tr.cells].forEach((td, j) => td.dataset.label = header[j] || "");
    });
  });
  if (typeof grafikBatang !== "undefined" && grafikBatang) {
    grafikBatang.data.datasets[0].backgroundColor = "#2563eb";
    grafikBatang.data.datasets[1].backgroundColor = "#f97316";
    grafikBatang.update();
  }
  if (typeof grafikDonat !== "undefined" && grafikDonat) {
    grafikDonat.data.datasets[0].backgroundColor = ["#2563eb", "#f97316"];
    grafikDonat.update();
  }
}

const tampilkanSebelumPatch = tampilkan;
tampilkan = function (tab) {
  tampilkanSebelumPatch(tab);
  beriLabelTabel();
};
beriLabelTabel();