/* POS kasir bersama· (B2) · front-end v2
   itu semua data contoh (Ganti dengan API backend (B1/B2). */


/* ===== 1. Data contoh ===== */

const TODAY = "2026-10-05", M = ["Tunai", "QRIS", "Transfer"], S1 = "SHF-261005-001";
const USERS = { Supervisor: "Dimas Prakoso", Kasir: "Rani Kusumawati", Manajer: "Dimas Prakoso" };
const mk = (n, t, m, tot, st, items, o = {}) => ({
  id: "POS-261005-" + String(n).padStart(3, "0"),
  time: t,
  kasir: "Rani K.",
  method: m,
  total: tot,
  disc: 0,
  status: st,
  date: TODAY,
  shift: S1,
  items,
  void: null,
  ...o
});


/* Ringkasan hari lain (1-7 Okt, selain 5 Okt yang dihitung dari transaksi): n=jumlah, v=total (ribu Rp) per [Tunai,QRIS,Transfer], d=diskon */

const HARIAN = {
  "2026-10-01": { n: [3, 3, 2], v: [300, 400, 200], d: 15000 },
  "2026-10-02": { n: [3, 4, 3], v: [350, 500, 200], d: 10000 },
  "2026-10-03": { n: [3, 5, 3], v: [300, 650, 250], d: 25000 },
  "2026-10-04": { n: [2, 4, 2], v: [250, 400, 200], d: 5000 },
  "2026-10-06": { n: [4, 5, 3], v: [400, 650, 250], d: 30000 },
  "2026-10-07": { n: [3, 5, 3], v: [300, 550, 250], d: 20000 }
};

let state = {
  role: "Supervisor", route: "tx", q: "", st: "all", txDate: TODAY, pp: 10, pg: 1,
  flash: null, modal: null, seq: 1,
  tx: [
    mk(10, "13.20", "Tunai", 85000, "lunas", [["Latte", 2, 30000], ["Croissant", 1, 25000]]),
    mk(9, "12.48", "QRIS", 180000, "lunas", [["Nasi ayam", 4, 45000]]),
    mk(8, "12.32", "Transfer", 100000, "lunas", [["Teh tarik", 5, 20000]]),
    mk(7, "11.56", "Tunai", 125000, "lunas", [["Paket sarapan", 5, 25000]], { disc: 10000 }),
    mk(6, "11.20", "QRIS", 120000, "lunas", [["Roti bakar", 6, 20000]]),
    mk(5, "10.48", "Transfer", 100000, "lunas", [["Kopi hitam", 4, 25000]]),
    mk(4, "10.24", "Tunai", 90000, "lunas", [["Es teh", 3, 30000]]),
    mk(3, "10.10", "QRIS", 150000, "lunas", [["Mie goreng", 3, 50000]], { disc: 10000 }),
    mk(2, "09.40", "Transfer", 50000, "lunas", [["Air mineral", 5, 10000]]),
    mk(1, "09.12", "Tunai", 75000, "void", [["Kopi susu", 3, 25000]], {
      void: { by: "Dimas Prakoso · Supervisor", at: "5 Okt 2026, 09.18 WIB", reason: "Transaksi tercatat dua kali." }
    })
  ],
  shift: { id: S1, kasir: USERS.Kasir, awal: 500000, buka: "08.00", status: "terbuka" },
  draft: { awal: "500.000", fisik: "", reason: "", rd: TODAY, fr: "2026-10-01", to: "2026-10-07" },
  err: {},
  rekapDate: TODAY, from: "2026-10-01", to: "2026-10-07", ring400: false
};


/* ===== 2. Util ===== */

const API_BASE = "";

async function api(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  let payload = null;
  try { payload = await res.json(); } catch (_) {}
  if (!res.ok) {
    const err = new Error(payload?.detail || payload?.message || `HTTP ${res.status}`);
    err.status = res.status;
    err.payload = payload;
    throw err;
  }
  return payload;
}

const $ = s => document.querySelector(s);
const rp = n => (n < 0 ? "-" : "") + "Rp " + Math.abs(n).toLocaleString("id-ID");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));


/* angka rupiah valid: 790000 atau 790.000. "790abc" dan "-500.000" ditolak (null) */

const num = s => {
  const t = String(s).trim();
  return /^(\d+|\d{1,3}(\.\d{3})+)$/.test(t) ? parseInt(t.replace(/\./g, ""), 10) : null;
};
const bad = s => String(s).trim() !== "" && num(s) === null;
const tgl = d => {
  const [y, m, dd] = d.split("-");
  return +dd + " " + ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"][m - 1] + " " + y;
};
const sum = (a, f = x => x.total) => a.reduce((s, x) => s + f(x), 0);
const lunas = a => a.filter(t => t.status === "lunas");
const find = id => state.tx.find(t => t.id === id);
const short = n => n === 0 ? "0" : n >= 1e6 ? (n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 2 }) + " jt" : Math.round(n / 1e3) + " rb";
const pill = s => s === "lunas" ? '<span class="pill ok">Lunas</span>' : '<span class="pill er">Dibatalkan</span>';
const alert = (k, t, m) => `<div class="al ${k}" role="alert"><div><b>${t}</b>${m}</div></div>`;
const flash = () => state.flash ? alert(...state.flash) : "";
const isK = () => state.role === "Kasir", dis = () => isK() ? "" : "disabled";
const nowHM = () => new Date().toTimeString().slice(0, 5).replace(":", ".");
const go = r => { state.route = r; state.flash = null; state.modal = null; state.err = {}; state.pg = 1; render(); scrollTo(0, 0); };

function* dates(a, b) {
  const e = Date.parse(b);
  for (let t = Date.parse(a), i = 0; t <= e && i < 62; t += 864e5, i++) yield new Date(t).toISOString().slice(0, 10);
}


/* Agregasi (hanya transaksi lunas) untuk Rekap harian & Ringkasan */

function dayAgg(d) {
  let per, diskon;
  if (d === TODAY) {
    const l = lunas(state.tx).filter(t => t.date === d);
    per = M.map(m => { const x = l.filter(t => t.method === m); return { metode: m, jumlah: x.length, total: sum(x) }; });
    diskon = sum(l, t => t.disc);
  } else {
    const h = HARIAN[d];
    per = M.map((m, i) => ({ metode: m, jumlah: h ? h.n[i] : 0, total: h ? h.v[i] * 1000 : 0 }));
    diskon = h ? h.d : 0;
  }
  return { per, jumlah: sum(per, p => p.jumlah), total: sum(per), diskon };
}

function rangeAgg(a, b) {
  const days = [], per = M.map(m => ({ metode: m, jumlah: 0, total: 0 }));
  for (const d of dates(a, b)) {
    const x = dayAgg(d);
    days.push({ d, total: x.total });
    x.per.forEach((p, i) => { per[i].jumlah += p.jumlah; per[i].total += p.total; });
  }
  const total = sum(per), jumlah = sum(per, p => p.jumlah);
  return { days, per, total, jumlah, avg: jumlah ? Math.round(total / jumlah) : 0 };
}


/* Kas shift */

const shTx = () => state.tx.filter(t => t.shift === state.shift.id);
const cash = () => sum(lunas(shTx()).filter(t => t.method === "Tunai"));
const selisih = () => { const f = num(state.draft.fisik); return f === null ? null : f - (state.shift.awal + cash()); };


/* ===== 3. Aksi bisnis (simulasi endpoint, ganti dengan fetch ke backend) ===== */

function tryVoid(id) {
  const t = find(id); // US1-T4: cek peran & void ganda
  if (state.role !== "Supervisor") state.modal = { k: "denied" }; // 403
  else if (!t || t.status === "void") state.modal = { k: "ganda", id }; // 409
  else { state.modal = { k: "void", id }; state.draft.reason = ""; }
  state.err = {};
  render();
}

async function confirmVoid() { // US1-T2/T3
  const r = state.draft.reason.trim();
  if (!r) { state.err.reason = "Alasan void wajib diisi. Jelaskan penyebab pembatalan."; return render(); }
  const t = find(state.modal.id);
  t.status = "void";
  t.void = { by: USERS[state.role] + " · " + state.role, at: "5 Okt 2026, " + nowHM() + " WIB", reason: r };
  state.modal = null; state.err = {}; state.route = "detail:" + t.id;
  state.flash = ["ok", "Transaksi berhasil di-void", "Status berubah menjadi void. Transaksi ini tidak dihitung dalam rekap."];
  render();
}

async function bukaShift() { // US2 AC-1
  const v = num(state.draft.awal);
  if (v === null) { state.err.awal = "Isi kas awal dengan angka nol atau lebih, misalnya 500000."; return render(); }
  state.shift = { id: "SHF-261005-00" + (++state.seq), kasir: USERS.Kasir, awal: v, buka: "14.30", status: "terbuka" };
  go("shift");
}

async function tutupShift() { // US2 AC-2
  const f = num(state.draft.fisik);
  if (f === null) { state.err.fisik = "Isi kas fisik dengan angka nol atau lebih, misalnya 790000."; return render(); }
  const s = state.shift, tun = cash();
  Object.assign(s, {
    status: "tertutup", fisik: f, tutup: "14.00", tunai: tun,
    nTunai: lunas(shTx()).filter(t => t.method === "Tunai").length, selisih: selisih()
  });
  state.draft.fisik = "";
  go("shift");
}

async function catatTransaksi() { // US2-T4: blokir transaksi saat shift tertutup
  const s = state.shift;
  if (s.status !== "terbuka") {
    state.route = "shift";
    state.flash = ["er", "Transaksi baru ditolak", "Shift sudah tertutup. Buka shift baru sebelum membuat transaksi."];
    return render();
  }
  state.tx.unshift(mk(state.tx.length + 1, nowHM(), "Tunai", 50000, "lunas", [["Air mineral", 5, 10000]], { shift: s.id }));
  state.flash = ["ok", "Transaksi uji tercatat", "Terhubung ke " + s.id + "."];
  render();
}

function terapkan() { // Ringkasan US4: validasi rentang tanggal (400)
  const d = state.draft; if (!d.fr || !d.to) return;
  if (d.to < d.fr) { state.ring400 = true; } else { state.ring400 = false; state.from = d.fr; state.to = d.to; }
  render();
}

function tampilRekap() {
  if (!state.draft.rd) { state.err.rd = "Pilih tanggal penjualan."; return render(); }
  state.err = {}; state.rekapDate = state.draft.rd; render();
}


/* ===== 4. Kerangka halaman ===== */

const NAV = [["tx", "▤", "Transaksi"], ["shift", "◷", "Shift kasir"], ["rekap", "▥", "Rekap harian"], ["ringkas", "▦", "Ringkasan penjualan"]];
function shell(body, crumb, foot = " ") {
  const base = state.route.split(/[:/]/)[0].replace("detail", "tx");
  return `<div class="app"><div class="brand">POS bersama</div>
 <header class="top"><input class="s f" id="gs" placeholder="Cari di aplikasi..." aria-label="Cari di aplikasi"><span class="d">5 Okt 2026</span>
 <label class="lbl">Peran <select id="role" aria-label="Peran pengguna">${Object.keys(USERS).map(r => `<option ${r === state.role ? "selected" : ""}>${r}</option>`).join("")}</select></label>
 <div><b>${USERS[state.role]}</b><div class="lbl">${state.role}</div></div></header>
 <nav class="side" aria-label="Menu">${NAV.map(n => `<button class="nav ${n[0] === base ? "on" : ""}" data-go="${n[0]}"><span class="ic">${n[1]}</span>${n[2]}</button>`).join("")}
 <div class="ft"></div></nav>
 <main><div class="bc">${crumb}</div>${body}<div class="foot">${foot}</div></main></div>${state.modal ? modal() : ""}`;
}
const stat = (l, v) => `<div class="card"><div class="lbl">${l}</div><div class="big">${v}</div></div>`;


/* ===== 5. Transaksi & void (US1) ===== */

function pageTx() {
  const q = state.q.toLowerCase(), all = state.tx.filter(t => t.date === state.txDate);
  const rows = all.filter(t => (state.st === "all" || t.status === state.st) && (!q || (t.id + t.kasir).toLowerCase().includes(q)));
  const pages = Math.max(1, Math.ceil(rows.length / state.pp)), pg = Math.min(state.pg, pages), a = (pg - 1) * state.pp, vis = rows.slice(a, a + state.pp);
  return shell(`<div class="hr"><div><h1>Daftar transaksi</h1><p class="sub">Tinjau transaksi penjualan dan kelola pembatalan dengan jejak audit.</p></div><button class="btn" data-a="catat">Catat transaksi uji</button></div>${flash()}
 <div class="g3">${stat("Total transaksi", all.length)}${stat("Transaksi lunas", lunas(all).length)}${stat("Transaksi void", all.length - lunas(all).length)}</div>
 <div class="card"><div class="tb sp"><div class="tb" style="margin:0"><input id="q" class="f" style="width:240px" placeholder="Cari nomor transaksi atau kasir" value="${esc(state.q)}">
 <select id="st" aria-label="Status"><option value="all">Semua status</option><option value="lunas" ${state.st === "lunas" ? "selected" : ""}>Lunas</option><option value="void" ${state.st === "void" ? "selected" : ""}>Dibatalkan</option></select>
 <input type="date" id="td" value="${state.txDate}" aria-label="Tanggal"></div><span class="sm">Hanya Supervisor dapat melakukan void.</span></div>
 <div class="tw"><table><thead><tr><th>Nomor transaksi</th><th>Waktu</th><th>Kasir</th><th>Metode bayar</th><th class="r">Total</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
 ${vis.map(t => `<tr><td><button class="lk" data-det="${t.id}">${t.id}</button></td><td>5 Okt 2026, ${t.time}</td><td>${t.kasir}</td><td>${t.method}</td><td class="r">${rp(t.total)}</td><td>${pill(t.status)}</td>
 <td><button class="lk" data-det="${t.id}">Lihat</button> &nbsp;<button class="lk ${t.status === "void" ? "x" : "v"}" data-void="${t.id}">Void</button></td></tr>`).join("") || `<tr><td colspan="7">Tidak ada transaksi yang cocok.</td></tr>`}
 </tbody></table></div>
 <div class="sp sm" style="margin-top:12px"><span>Menampilkan ${rows.length ? a + 1 : 0}–${a + vis.length} dari ${rows.length} transaksi</span>
 <span class="pg"><select id="pp" aria-label="Per halaman">${[5, 10, 25].map(n => `<option value="${n}" ${n === state.pp ? "selected" : ""}>${n} per halaman</option>`).join("")}</select>
 <button class="btn" data-pg="${pg - 1}" ${pg <= 1 ? "disabled" : ""} aria-label="Sebelumnya">‹</button><b>${pg}</b><button class="btn" data-pg="${pg + 1}" ${pg >= pages ? "disabled" : ""} aria-label="Berikutnya">›</button></span></div></div>`, "Point of Sale / Transaksi");
}

function modal() {
  const m = state.modal, t = m.id && find(m.id);
  const wrap = b => `<div class="ov"><div class="md" role="dialog" aria-modal="true" aria-labelledby="mt">${b}</div></div>`;
  if (m.k === "void") return wrap(`<h2 id="mt">Void transaksi ini?</h2><p class="lbl">Transaksi yang dibatalkan tidak dapat dipulihkan.</p>
 <div class="sum"><div><b>${t.id}</b><div class="lbl">${t.kasir} · ${t.method} · 5 Okt 2026, ${t.time} WIB</div></div><b>${rp(t.total)}</b></div>
 <label for="rs"><b>Alasan void <span style="color:var(--er)">*</span></b></label>
 <textarea id="rs" style="margin-top:6px" class="${state.err.reason ? "bad" : ""}" placeholder="Jelaskan alasan pembatalan transaksi">${esc(state.draft.reason)}</textarea>
 ${state.err.reason ? `<div class="err">⚠ ${state.err.reason}</div>` : '<div class="hint">Alasan, pelaku, dan waktu pembatalan akan dicatat.</div>'}
 <p class="lbl">Transaksi void tidak dihitung dalam rekap penjualan.</p>
 <div class="ac"><button class="btn" data-a="tutupmodal">Batal</button><button class="btn d" data-a="confirmvoid">Void transaksi</button></div>`);
  if (m.k === "denied") return wrap(`<h2 id="mt">Anda tidak memiliki hak akses</h2><div class="al er" style="margin-top:14px"><div><b>Void hanya untuk Supervisor</b>Akun Anda berperan sebagai ${state.role}.</div></div>
 <p class="lbl">Hubungi Supervisor untuk membatalkan transaksi ini.</p><div class="ac"><button class="btn p" data-a="tutupmodal">Kembali ke transaksi</button></div>`);
  return wrap(`<h2 id="mt">Transaksi sudah di-void</h2><div class="al er" style="margin-top:14px"><div><b>Void ganda ditolak</b>Status transaksi tetap dibatalkan (void).</div></div>
 <p class="lbl">${t.id} sudah dibatalkan pada ${t.void.at}. Transaksi tidak dapat di-void lagi.</p><div class="ac"><button class="btn p" data-a="tutupmodal">Kembali ke transaksi</button></div>`);
}

function pageDetail(id) {
  const t = find(id), v = t.void;
  return shell(`<h1>Detail transaksi</h1><p class="sub">${t.id} · Informasi pembatalan dan jejak audit.</p>${flash()}
 <div class="g2"><div class="card"><div class="hr"><h3 style="font-size:22px">${t.id}</h3>${pill(t.status)}</div>
 ${[["Waktu transaksi", "5 Okt 2026, " + t.time + " WIB"], ["Kasir", t.kasir.replace("Rani K.", "Rani Kusumawati")], ["Shift", t.shift], ["Metode bayar", t.method], ["Status sistem", t.status]].map(r => `<div class="row"><span class="lbl">${r[0]}</span><b>${r[1]}</b></div>`).join("")}
 <h3 style="margin-top:14px">Item transaksi</h3>${t.items.map(i => `<div class="row"><span>${i[0]} · ${i[1]} × ${rp(i[2])}</span><b>${rp(i[1] * i[2])}</b></div>`).join("")}
 <div class="row" style="border-top:1px solid var(--bd)"><b>Total transaksi</b><span class="big">${rp(t.total)}</span></div></div>
 <div class="card"><h3>Jejak audit</h3>${v ? `<div class="lbl" style="margin-top:12px">Dibatalkan oleh</div><b>${esc(v.by)}</b><div class="lbl" style="margin-top:12px">Waktu void</div><b>${v.at}</b><div class="lbl" style="margin-top:12px">Alasan void</div><b>${esc(v.reason)}</b><p class="hint" style="margin-top:20px">Riwayat ini disimpan untuk penelusuran transaksi.</p>`
      : `<p class="hint">Transaksi ini belum pernah di-void.</p><button class="btn d" style="margin-top:10px" data-void="${t.id}">Void transaksi</button>`}</div></div>
 <button class="btn" data-go="tx">Kembali ke transaksi</button>`, "Point of Sale / Transaksi / " + t.id);
}


/* ===== 6. Shift kasir (US2) ===== */

function pageShift() {
  const s = state.shift;
  if (state.route === "shift/tutup" && s.status === "terbuka") return pageTutup();
  if (s.status === "terbuka") return pageBerjalan();
  return state.route === "shift/buka" ? pageBuka() : pageTertutup();
}
const roleNote = () => isK() ? "" : alert("in", "Mode lihat saja", "Hanya Kasir yang dapat membuka dan menutup shift. Ganti peran ke Kasir untuk mencoba.");
const shHead = (s, pl) => `<div class="card"><div class="hr"><h3>${s.id}</h3>${pl}</div><p class="lbl">${s.kasir} · Dibuka 5 Okt 2026, ${s.buka} WIB</p>`;
const selBox = d => {
  const b = d === null ? ["", "Selisih kas", "—"] : d === 0 ? ["ok", "Kas sesuai", rp(0)] : ["wa", d < 0 ? "Perlu dicek · Kas kurang" : "Perlu dicek · Kas lebih", (d > 0 ? "+" : "") + rp(d)];
  return `<div class="box ${b[0]} sp" aria-live="polite"><span>${b[1]}</span><span class="big">${b[2]}</span></div>`;
};

function pageBuka() {
  const e = state.err.awal || (bad(state.draft.awal) ? "Isi kas awal dengan angka nol atau lebih, misalnya 500000." : "");
  return shell(`<h1>Buka shift</h1><p class="sub">Catat modal kas sebelum mulai menerima transaksi.</p>${roleNote()}
 <div class="card"><div class="hr"><h3>Informasi shift baru</h3><span class="pill">Belum dibuka</span></div>
 <div class="g2" style="grid-template-columns:1fr 1fr;margin:14px 0"><div><div class="lbl">Kasir</div><b>${USERS.Kasir}</b></div><div><div class="lbl">Tanggal</div><b>5 Okt 2026</b></div></div>
 <label for="aw"><b>Kas awal <span style="color:var(--er)">*</span></b></label><div class="pfx ${e ? "bad" : ""}"><span>Rp</span><input id="aw" inputmode="numeric" value="${esc(state.draft.awal)}"></div>
 ${e ? `<div class="err">⚠ ${e}</div>` : '<div class="hint">Masukkan jumlah uang tunai yang tersedia di laci kas.</div>'}
 <div class="al in" style="margin-top:18px"><div><b>Belum ada shift terbuka</b>Buka shift agar transaksi baru terhubung ke shift Anda.</div></div>
 <div class="ac"><button class="btn" data-go="shift">Batal</button><button class="btn p" data-a="buka" ${dis()}>Buka shift</button></div></div>`, "Point of Sale / Shift kasir / Buka shift");
}

function pageBerjalan() {
  const s = state.shift, t = shTx(), lu = lunas(t), tun = cash(), per = M.map(m => { const x = lu.filter(y => y.method === m); return { metode: m, jumlah: x.length, total: sum(x) }; });
  return shell(`<h1>Shift berjalan</h1><p class="sub">Pantau penjualan dan saldo kas selama shift Anda berlangsung.</p>${roleNote()}${flash()}
 ${shHead(s, '<span class="pill in">Terbuka</span>')}<div class="g3" style="margin-top:12px"><div><div class="lbl">Kasir</div><b>${s.kasir}</b></div><div><div class="lbl">Waktu buka</div><b>5 Okt 2026, ${s.buka} WIB</b></div><div><div class="lbl">Transaksi terhubung</div><b>${lu.length} transaksi lunas · ${t.length - lu.length} void</b></div></div></div>
 <div class="g3">${stat("Kas awal", rp(s.awal))}${stat("Penjualan tunai", rp(tun))}<div class="card hl"><div class="lbl">Kas yang diharapkan</div><div class="big">${rp(s.awal + tun)}</div></div></div>
 <div class="card"><h3>Penjualan shift ini</h3><div class="tw"><table><thead><tr><th>Metode bayar</th><th class="r">Transaksi</th><th class="r">Total penjualan</th></tr></thead><tbody>
 ${per.map(p => `<tr><td>${p.metode}</td><td class="r">${p.jumlah}</td><td class="r">${rp(p.total)}</td></tr>`).join("")}<tr class="ttl"><td>Total</td><td class="r">${lu.length}</td><td class="r">${rp(sum(per))}</td></tr></tbody></table></div></div>
 <div class="ac"><button class="btn p" data-go="shift/tutup" ${dis()}>Tutup shift</button></div>`, "Point of Sale / Shift kasir / Shift berjalan");
}

function pageTutup() {
  const s = state.shift, tun = cash(), n = lunas(shTx()).filter(t => t.method === "Tunai").length, e = state.err.fisik || (bad(state.draft.fisik) ? "Isi kas fisik dengan angka nol atau lebih, misalnya 790000." : "");
  return shell(`<h1>Tutup shift</h1><p class="sub">Hitung kas fisik untuk mencocokkan saldo akhir shift Anda.</p>${roleNote()}
 ${shHead(s, '<span class="pill in">Terbuka</span>')}
 ${[["Kas awal", rp(s.awal)], [`Penjualan tunai (${n} transaksi lunas)`, rp(tun)], ["Kas yang diharapkan", rp(s.awal + tun)]].map(r => `<div class="row"><span class="lbl">${r[0]}</span><b>${r[1]}</b></div>`).join("")}
 <label for="fs" style="display:block;margin-top:12px"><b>Kas fisik <span style="color:var(--er)">*</span></b></label><div class="pfx ${e ? "bad" : ""}"><span>Rp</span><input id="fs" inputmode="numeric" placeholder="790.000" value="${esc(state.draft.fisik)}"></div>
 ${e ? `<div class="err">⚠ ${e}</div>` : '<div class="hint">Hitung dan masukkan uang tunai yang benar-benar ada.</div>'}
 <div style="margin-top:14px">${selBox(e ? null : selisih())}</div><p class="lbl">Setelah ditutup, shift tidak menerima transaksi baru.</p>
 <div class="ac"><button class="btn" data-go="shift">Batal</button><button class="btn p" data-a="tutup" ${dis()}>Tutup shift</button></div></div>`, "Point of Sale / Shift kasir / Tutup shift");
}

function pageTertutup() {
  const s = state.shift;
  return shell(`<h1>Shift tertutup</h1><p class="sub">Shift selesai. Periksa ringkasan akhir dan selisih kas Anda.</p>${roleNote()}${flash()}
 ${shHead(s, '<span class="pill">Tertutup</span>')}
 ${[["Kas awal", rp(s.awal)], [`Penjualan tunai (${s.nTunai} transaksi lunas)`, rp(s.tunai)], ["Kas yang diharapkan", rp(s.awal + s.tunai)], ["Kas fisik saat ditutup", rp(s.fisik)]].map(r => `<div class="row"><span class="lbl">${r[0]}</span><b>${r[1]}</b></div>`).join("")}
 <div style="margin-top:8px">${selBox(s.selisih)}</div><p class="lbl">Ditutup pada 5 Okt 2026, ${s.tutup} WIB oleh ${s.kasir}.</p><b>Shift ini tidak dapat menerima transaksi baru.</b></div>
 <div class="ac"><button class="btn" data-a="catat">Coba catat transaksi</button><button class="btn p" data-go="shift/buka" ${dis()}>Buka shift baru</button></div>`, "Point of Sale / Shift kasir");
}


/* ===== 7. Rekap harian (US3) ===== */

function pageRekap() {
  const a = dayAgg(state.rekapDate), empty = a.jumlah === 0;
  return shell(`<h1>Rekap penjualan harian</h1><p class="sub">Periksa transaksi lunas dan total penjualan berdasarkan metode bayar.</p>
 <div class="card sp"><div><label for="rd" class="lbl"><b>Tanggal penjualan</b></label><br><span class="tb" style="margin:6px 0 0"><input type="date" id="rd" value="${state.draft.rd}"><button class="btn p" data-a="rekap">Tampilkan rekap</button></span>${state.err.rd ? `<div class="err">⚠ ${state.err.rd}</div>` : ""}</div><span class="sm">Transaksi void tidak dihitung.</span></div>
 <div class="g3">${stat("Total penjualan", rp(a.total))}${stat("Transaksi lunas", a.jumlah)}${stat("Total diskon", rp(a.diskon))}</div>
 <div class="card"><h3>Penjualan per metode bayar</h3><p class="lbl">${tgl(state.rekapDate)}</p><div class="tw"><table><thead><tr><th>Metode bayar</th><th class="r">Transaksi</th><th class="r">Total penjualan</th></tr></thead><tbody>
 ${a.per.map(p => `<tr><td>${p.metode}</td><td class="r">${p.jumlah}</td><td class="r"><b>${rp(p.total)}</b></td></tr>`).join("")}${empty ? "" : `<tr class="ttl"><td>Total</td><td class="r">${a.jumlah}</td><td class="r">${rp(a.total)}</td></tr>`}</tbody></table></div>
 ${empty ? '<div class="nm"><b>Belum ada transaksi</b><span class="lbl">Pilih tanggal lain untuk melihat penjualan.</span></div>' : ""}</div>`, "Point of Sale / Rekap harian");
}


/* ===== 8. Ringkasan penjualan untuk dashboard (US4) ===== */

function pageRingkas() {
  const r = rangeAgg(state.from, state.to), mx = Math.max(...r.days.map(d => d.total), 0), top = Math.max(500000, Math.ceil(mx / 500000) * 500000),
    ticks = Array.from({ length: top / 500000 + 1 }, (_, i) => i * 500000), many = r.days.length > 14;
  const body = state.ring400 ? alert("er", "400 Bad Request", "Tanggal akhir tidak boleh sebelum tanggal awal. Perbaiki rentang tanggal lalu terapkan lagi.")
    : `<div class="g3">${stat("Total penjualan", rp(r.total))}${stat("Transaksi lunas", r.jumlah)}${stat("Rata-rata transaksi", rp(r.avg))}</div>
 <div class="g2" style="grid-template-columns:1.6fr 1fr"><div class="card"><div class="sp"><h3>Penjualan per hari</h3><span class="sm">${tgl(state.from).slice(0, -5)}–${tgl(state.to)}</span></div>
 <div class="ch"><div class="yl">${ticks.map(t => `<span>${short(t)}</span>`).join("")}</div><div class="cols">${r.days.map(d => `<div class="col"><div class="bw"><i class="${d.d === TODAY ? "t" : ""}" style="height:${d.total / top * 100}%">${many || !d.total ? "" : `<small>${short(d.total)}</small>`}</i></div><div class="dl">${many ? "" : tgl(d.d).slice(0, -5)}</div></div>`).join("")}</div></div></div>
 <div class="card"><h3>Metode bayar</h3>${r.per.map(p => `<div class="row" style="padding-bottom:0"><span>${p.metode}</span><b>${rp(p.total)}</b></div><div class="bar"><i style="width:${r.total ? p.total / r.total * 100 : 0}%"></i></div>`).join("")}</div></div>`;
  return shell(`<h1>Ringkasan penjualan POS</h1><p class="sub">Pantau kinerja penjualan lunas dalam rentang tanggal pilihan Anda.</p>
 <div class="card sp"><span class="tb" style="margin:0"><label class="lbl"><b>Tanggal awal</b><br><input type="date" id="fr" value="${state.draft.fr}"></label><label class="lbl"><b>Tanggal akhir</b><br><input type="date" id="to" value="${state.draft.to}"></label><button class="btn p" data-a="terapkan" style="align-self:end">Terapkan periode</button></span><span class="sm">Ringkasan tersedia untuk dashboard.</span></div>${body}`,
    "Point of Sale / Ringkasan penjualan");
}


/* ===== 9. Router, render, event ===== */

function render() {
  const a = document.activeElement, id = a && a.id, pos = a && a.selectionStart, r = state.route;
  $("#root").innerHTML = r === "tx" ? pageTx() : r.startsWith("detail:") ? pageDetail(r.slice(7)) : r.startsWith("shift") ? pageShift() : r === "rekap" ? pageRekap() : pageRingkas();
  const e = id && document.getElementById(id);
  if (e) { e.focus(); try { e.setSelectionRange(pos, pos); } catch (_) {} }
  else if (state.modal) { const f = document.querySelector(".md textarea,.md .btn.p"); f && f.focus(); }
}

const closeModal = () => { state.modal = null; state.err = {}; render(); };
const ACT = { catat: catatTransaksi, confirmvoid: confirmVoid, buka: bukaShift, tutup: tutupShift, tutupmodal: closeModal, rekap: tampilRekap, terapkan: terapkan };

document.addEventListener("click", async e => {
  if (e.target.classList.contains("ov")) return closeModal(); // klik latar gelap menutup dialog
  const t = e.target.closest("[data-go],[data-a],[data-det],[data-void],[data-pg]");
  if (!t) return;
  const d = t.dataset;
  if (d.go) return go(d.go);
  if (d.det) return go("detail:" + d.det);
  if (d.void) return tryVoid(d.void);
  if (d.pg) { state.pg = Math.max(1, +d.pg); return render(); }
  if (d.a && ACT[d.a]) {
    try {
      await ACT[d.a]();
    } catch (err) {
      state.flash = ["er", "Gagal memproses aksi", err.message || "Terjadi kesalahan saat menghubungi server."];
      render();
    }
  }
});

document.addEventListener("input", e => {
  const i = e.target.id, v = e.target.value, D = state.draft;
  if (i === "q") { state.q = v; state.pg = 1; }
  else if (i === "st") { state.st = v; state.pg = 1; }
  else if (i === "td") { state.txDate = v; state.pg = 1; }
  else if (i === "pp") { state.pp = +v; state.pg = 1; }
  else if (i === "rs") { D.reason = v; if (!state.err.reason) return; delete state.err.reason; }
  else if (i === "aw") { D.awal = v; delete state.err.awal; }
  else if (i === "fs") { D.fisik = v; delete state.err.fisik; }
  else if (i === "rd") { D.rd = v; return; }
  else if (i === "fr") { D.fr = v; return; }
  else if (i === "to") { D.to = v; return; }
  else if (i === "role") { state.role = v; state.flash = null; }
  else return;
  render();
});

document.addEventListener("keydown", e => { if (e.key === "Escape" && state.modal) closeModal(); });

async function muatAwal() {
  try {
    const res = await api(`/transactions?date=${encodeURIComponent(state.txDate)}`);
    if (Array.isArray(res)) state.tx = res;
    else if (Array.isArray(res?.items)) state.tx = res.items;
  } catch (err) {
    console.warn("Menggunakan data contoh sementara:", err.message);
  }
  render();
}

muatAwal();