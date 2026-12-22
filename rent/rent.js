// Moduli "Rent a car": rezervim me ditë (marrje → kthim) për makina.
// Faqet: (pa parametra) kryesorja · ?c=emri-i-biznesit klienti · ?panel regjistrimi, hyrja dhe paneli i biznesit.
// Rezervimet janë me DATË (marrje → kthim), jo me orë. Të dhënat ruhen në Supabase (shih migration_rent.sql).
(function () {
  const qs = new URLSearchParams(location.search);
  const { T, lang } = window.I18N;
  const app = document.getElementById("app");
  // Dizajn meshkujor: grafit i errët me theks portokalli (tema "midnight" + data-rent).
  document.documentElement.dataset.theme = "midnight"; document.documentElement.dataset.rent = "1";
  const $ = id => document.getElementById(id);
  const toast = msg => { let t = document.getElementById("toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); document.body.appendChild(t); } t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 3400); };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const withLang = u => u + "&lang=" + encodeURIComponent(lang);
    const iso = d => d.toLocaleDateString("sv");
  const todayS = () => iso(new Date());
  const addDays = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d); };
  const daysBetween = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5) + 1; // përfshirë të dyja ditët
  const MONTHS = ["janar", "shkurt", "mars", "prill", "maj", "qershor", "korrik", "gusht", "shtator", "tetor", "nëntor", "dhjetor"];
  const WD = ["e diel", "e hënë", "e martë", "e mërkurë", "e enjte", "e premte", "e shtunë"];
  const nice = s => { const d = new Date(s + "T12:00:00"); return `${WD[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  const short = s => { const d = new Date(s + "T12:00:00"); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; };
  const EUR = "€";
  const hm = m => String(Math.floor((m ?? 600) / 60)).padStart(2, "0") + ":" + String((m ?? 600) % 60).padStart(2, "0");

  /* ---------- Të dhënat (Supabase) ---------- */
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const TKEY = "rez_rent_token", api = window.rentApi;
  let STORE = null, CUR_SLUG = null, CUR_PHOTO = null, CUR_NAME = "";
  const load = () => STORE;
  const save = () => true;
  const MAXPH = 10;
  // Foto: zvogëlohen në shfletues (maks. 900px, JPEG) që të zënë pak vend.
  const shrink = file => new Promise((res, rej) => { const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => { const k = Math.min(1, 800 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.6)); };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("foto")); }; im.src = url; });
  // Silueta e makinës (pa emoji): sedan, hatchback ose SUV, në stil të errët.
  const BODY = {
    sedan: ["M6 58 L6 48 Q6 44 12 43 L44 38 L64 22 Q68 19 74 19 L128 19 Q135 19 141 24 L158 38 L186 43 Q194 45 194 52 L194 58 Z", "M70 24 L96 24 L96 37 L52 37 Z M102 24 L126 24 L146 37 L102 37 Z"],
    hatch: ["M6 58 L6 48 Q6 44 12 43 L40 38 L58 22 Q62 19 68 19 L132 19 Q140 19 146 26 L162 42 L188 44 Q194 46 194 52 L194 58 Z", "M64 24 L92 24 L92 38 L48 38 Z M98 24 L132 24 L150 38 L98 38 Z"],
    suv: ["M6 60 L6 46 Q6 42 12 41 L40 38 L56 18 Q59 15 66 15 L140 15 Q146 15 150 20 L166 38 L188 42 Q194 44 194 52 L194 60 Z", "M62 21 L92 21 L92 37 L46 37 Z M98 21 L140 21 L156 37 L98 37 Z"]
  };
  const carArt = c => { const b = BODY[c.body] || BODY.sedan, id = "g" + String(c.id).replace(/\W/g, "");
    return `<svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><defs><radialGradient id="${id}b" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#363b45"/><stop offset="1" stop-color="#14161a"/></radialGradient><linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.color || "#8b919c"}"/><stop offset="1" stop-color="#23262c"/></linearGradient></defs>
      <rect width="200" height="100" fill="url(#${id}b)"/><ellipse cx="100" cy="76" rx="88" ry="7" fill="#000" opacity=".45"/>
      <g transform="translate(0 10)"><path d="${b[0]}" fill="url(#${id}c)"/><path d="${b[1]}" fill="#0f1114" opacity=".85"/><rect x="6" y="54" width="188" height="2" fill="#000" opacity=".35"/>
      <circle cx="50" cy="58" r="14" fill="#0b0c0e"/><circle cx="50" cy="58" r="7" fill="#7b818c"/><circle cx="150" cy="58" r="14" fill="#0b0c0e"/><circle cx="150" cy="58" r="7" fill="#7b818c"/></g></svg>`; };
  const carIco = c => `<i class="ico" style="font-style:normal;font-size:26px;overflow:hidden;width:80px;height:50px;flex:0 0 80px;border-radius:10px;display:grid;place-items:center">${c.photos && c.photos[0] ? `<img src="${esc(c.photos[0])}" alt="" style="width:100%;height:100%;object-fit:contain;background:#14161a">` : carArt(c)}</i>`;
  // Shikuesi i fotove: hapet me klik, rrëshqitet, mbyllet me ×, Esc ose klik në sfond.
  function openViewer(photos, start) {
    const ov = document.createElement("div"); ov.className = "rent-viewer"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true");
    ov.innerHTML = `<button type="button" class="rv-x" aria-label="${T("Mbyll")}">×</button><div class="rv-count"></div><button type="button" class="rv-nav rv-prev" aria-label="${T("Hapi paraprak")}">‹</button><button type="button" class="rv-nav rv-next" aria-label="${T("Hapi tjetër")}">›</button><div class="rv-strip">${photos.map(p => `<div class="rv-slide"><img src="${esc(p)}" alt=""></div>`).join("")}</div>`;
    document.body.appendChild(ov); document.body.style.overflow = "hidden";
    const strip = ov.querySelector(".rv-strip"), count = ov.querySelector(".rv-count");
    const idx = () => Math.round(strip.scrollLeft / strip.clientWidth);
    const upd = () => { count.textContent = (idx() + 1) + " / " + photos.length; ov.querySelector(".rv-prev").hidden = idx() === 0; ov.querySelector(".rv-next").hidden = idx() >= photos.length - 1; };
    const go = i => strip.scrollTo({ left: Math.max(0, Math.min(i, photos.length - 1)) * strip.clientWidth, behavior: "smooth" });
    const close = () => { ov.remove(); document.body.style.overflow = ""; document.removeEventListener("keydown", key); };
    const key = e => { if (e.key === "Escape") close(); else if (e.key === "ArrowRight") go(idx() + 1); else if (e.key === "ArrowLeft") go(idx() - 1); };
    document.addEventListener("keydown", key);
    ov.querySelector(".rv-x").onclick = close;
    ov.querySelector(".rv-prev").onclick = () => go(idx() - 1);
    ov.querySelector(".rv-next").onclick = () => go(idx() + 1);
    ov.addEventListener("click", e => { if (e.target.classList.contains("rv-slide")) close(); });
    strip.addEventListener("scroll", upd);
    strip.scrollLeft = start * strip.clientWidth; upd();
  }
  // Disponueshmëria: makina është e zënë nëse një rezervim aktiv ose bllokim përputhet me ditët.
  const overlaps = (a1, a2, b1, b2) => a1 <= b2 && a2 >= b1;
  const taken = (db, carId, from, to, ignoreId) =>
    db.bookings.some(b => b.carId === carId && b.id !== ignoreId && b.status !== "cancelled" && overlaps(from, to, b.from, b.to)) ||
    db.blocks.some(b => b.carId === carId && overlaps(from, to, b.from, b.to));
  const waNumber = p => { let d = String(p || "").replace(/\D/g, ""); if (d.startsWith("00")) d = d.slice(2); else if (d.startsWith("0")) d = "383" + d.slice(1); else if (d.length <= 9) d = "383" + d; return d; };
  const STATUS = { pending: "Në pritje", approved: "Aprovuar", cancelled: "Anuluar" };

  const hero = (title, sub) => `<header class="hero hero--booking"><div class="wrap"><div class="top"><a class="brand" href="${withLang("?c=" + (CUR_SLUG || ""))}">Rezervo Online</a></div>${CUR_PHOTO ? `<img class="avatar" src="${esc(CUR_PHOTO)}" alt="">` : `<div class="avatar" aria-hidden="true">${esc(([...(CUR_NAME || "R")][0] || "R").toUpperCase())}</div>`}<h1>${title}</h1><p>${sub}</p></div></header>`;
  const carRow = (c, pressed) => `<button type="button" class="row" data-car="${esc(c.id)}" aria-pressed="${pressed}">${carIco(c)}<span><b>${esc(c.name)}</b><small class="service-desc">${esc(c.year)} · ${esc(c.seats)} ${T("vende")} · ${esc(T(c.gear))} · ${esc(T(c.fuel))}</small></span><span class="p">${+c.price}${EUR}<small>/${T("ditë")}</small></span></button>`;

  /* ---------- Faqja e klientit ---------- */
  async function client() {
    const slug = qs.get("c"); CUR_SLUG = slug;
    app.innerHTML = hero(T("Po ngarkohet..."), "");
    let biz; try { biz = await api("rent_get_business", { p_slug: slug }); } catch (e) { app.innerHTML = hero("Rent a Car", esc(T(e.message))); return; }
    const toBusy = b => b.busy.map(x => ({ carId: x.carId, from: x.from, to: x.to, status: "approved" }));
    CUR_PHOTO = biz.photo || null; CUR_NAME = biz.name;
    const db = { name: biz.name, pickup: biz.pickup, ret: biz.ret, cars: biz.cars.map(c => ({ ...c, price: +c.price, active: true, photos: c.photos || [] })), bookings: toBusy(biz), blocks: [] };
    if (!biz.active) { app.innerHTML = hero(esc(db.name), T("Rezervimet online nuk janë aktive për momentin.")); return; }
    const cars = db.cars.filter(c => c.active);
    let carId = null, from = todayS(), to = addDays(todayS(), 2), done = null;
    const car = () => cars.find(c => c.id === carId);
    const ensureGal = async id => { const c = cars.find(x => x.id === id); if (!c || c.full || !(c.nphotos > 1)) return; c.full = true;
      try { c.photos = await api("rent_car_photos", { p_slug: slug, p_car: id }); if (carId === id) draw(); } catch (e) { c.full = false; } };

    app.innerHTML = hero(esc(db.name), T("Rezervo makinën në 3 hapa")) + `<main class="main booking"><div class="wrap"><div class="booking-grid">
      <section class="card" id="c1"><h2><span>1</span>${T("Cilën makinë dëshironi?")}</h2><div id="cars"></div><div id="gal"></div></section>
      <section class="card off" id="c2"><h2><span>2</span>${T("Kur e merrni dhe kur e ktheni?")}</h2><div class="body">
        <div class="two"><label class="dur-field">${T("Marrja")}<input id="rf" type="date" min="${todayS()}"></label><label class="dur-field">${T("Kthimi")}<input id="rt" type="date" min="${todayS()}"></label></div>
        <div class="hint">🕐 ${T("Marrja (check-in) nga ora")} <b>${hm(db.pickup)}</b> · ${T("Kthimi (check-out) deri në orën")} <b>${hm(db.ret)}</b></div><div class="hint" id="avail" aria-live="polite"></div><div class="hint" id="busy"></div></div></section>
      <form class="card off" id="c3" novalidate><h2><span>3</span>${T("Emri dhe telefoni")}</h2><div class="body">
        <input id="nm" autocomplete="name" placeholder="${T("Emri yt")}" maxlength="40">
        <input id="ph" type="tel" autocomplete="tel" placeholder="${T("Numri yt (WhatsApp)")} +383 44 123 456" maxlength="20">
        <div class="hint">${T("Biznesi do ta konfirmojë rezervimin.")}</div><div class="err" id="err"></div></div></form>
      </div></div></main>
      <div class="bar"><div class="wrap"><div id="sum" aria-live="polite"></div><button class="btn" id="go" form="c3">${T("Rezervo")} <span aria-hidden="true">→</span></button></div></div>`;
    $("rf").value = from; $("rt").value = to;

    const ok = () => carId && from && to && from <= to && from >= todayS() && !taken(db, carId, from, to);
    function draw() {
      $("cars").innerHTML = cars.map(c => carRow(c, c.id === carId)).join("") || `<p class="hint">${T("Nuk ka makina të lira për momentin.")}</p>`;
      document.querySelectorAll("[data-car] .ico img").forEach(im => { im.style.cursor = "zoom-in"; im.onclick = e => { e.stopPropagation(); const c = cars.find(x => x.id === im.closest("[data-car]").dataset.car); openViewer(c.photos, 0); }; });
      document.querySelectorAll("[data-car]").forEach(el => el.onclick = () => { carId = el.dataset.car; $("c2").classList.remove("off"); $("c3").classList.remove("off"); draw(); ensureGal(carId); });
      const gc = car();
      $("gal").innerHTML = gc && !(gc.photos && gc.photos.length) ? `<div class="rent-gal rent-art">${carArt(gc)}</div>` : gc && gc.photos && gc.photos.length ? `<div class="rent-gal">${gc.photos.map((p, i) => `<img src="${esc(p)}" alt="${esc(gc.name)}" data-i="${i}" loading="lazy">`).join("")}</div><p class="hint center">${gc.photos.length > 0 ? "← " + T("Prek foton për ta zmadhuar") + " (" + gc.photos.length + ")" : ""}</p>` : "";
      $("gal").querySelectorAll("img").forEach(im => im.onclick = () => openViewer(gc.photos, +im.dataset.i));
      const c = car(), n = from && to && from <= to ? daysBetween(from, to) : 0;
      $("busy").innerHTML = c ? (() => {
        const list = db.bookings.filter(b => b.carId === c.id && b.status !== "cancelled" && b.to >= todayS()).map(b => [b.from, b.to])
          .concat(db.blocks.filter(b => b.carId === c.id && b.to >= todayS()).map(b => [b.from, b.to])).sort();
        return list.length ? T("Datat e zëna për këtë makinë") + ": " + list.map(([a, z]) => `<b>${short(a)}–${short(z)}</b>`).join(", ") : "";
      })() : "";
      $("avail").innerHTML = !c ? T("Zgjidh makinën") : n < 1 ? `<span class="err">${T("Kthimi duhet të jetë pas marrjes.")}</span>` : taken(db, c.id, from, to) ? `<span class="err">${T("Makina nuk është e lirë në këto data. Provo data të tjera.")}</span>` : `✓ ${T("E lirë")} · ${n} ${T("ditë")} × ${+c.price}${EUR} = <b>${n * c.price}${EUR}</b>`;
      $("sum").innerHTML = c ? `<b>${esc(c.name)}${n > 0 && ok() ? " · " + n * c.price + EUR : ""}</b><span class="when">${short(from)} → ${short(to)}</span>` : `<b>${T("Zgjidh makinën")}</b>`;
      $("go").disabled = !ok();
    }
    $("rf").onchange = () => { from = $("rf").value; if (to < from) { to = from; $("rt").value = to; } draw(); };
    $("rt").onchange = () => { to = $("rt").value; draw(); };
    let sending = false;
    $("c3").onsubmit = async e => {
      e.preventDefault(); if (sending) return;
      const nm = $("nm").value.trim(), ph = $("ph").value.trim();
      if (nm.length < 2) { $("err").textContent = T("Shkruaj emrin."); return; }
      if (ph.replace(/\D/g, "").length < 8) { $("err").textContent = T("Shkruaj një numër telefoni të vlefshëm."); return; }
      if (!/^(\+|00)\s*[1-9]/.test(ph)) { $("err").textContent = T("Shto hyrjen e shtetit para numrit, p.sh. +383, +355 ose +386."); $("ph").focus(); return; }
      sending = true; $("go").disabled = true; $("err").textContent = "";
      try { await api("rent_book", { p_slug: slug, p_car: carId, p_from: from, p_to: to, p_name: nm, p_phone: ph }); done = { car: car(), from, to, nm }; finish(); }
      catch (x) { sending = false; $("err").textContent = T(x.message);
        try { db.bookings = toBusy(await api("rent_get_business", { p_slug: slug })); } catch (y) {}
        draw(); }
    };
    function finish() {
      const n = daysBetween(done.from, done.to);
      app.innerHTML = hero(T("U dërgua ✓"), esc(db.name)) + `<main class="main booking"><div class="wrap"><section class="card center"><h2 class="mid">${esc(done.car.name)}</h2>
        <p>${esc(nice(done.from))} → ${esc(nice(done.to))}</p><p class="hint">🕐 ${T("Marrja (check-in) nga ora")} <b>${hm(db.pickup)}</b> · ${T("Kthimi (check-out) deri në orën")} <b>${hm(db.ret)}</b></p><p><b>${n} ${T("ditë")} · ${n * done.car.price}${EUR}</b></p>
        <p>${T("Mezi presim t'ju takojmë")}, ${esc(done.nm)}!</p><p class="hint">${T("Biznesi do ta konfirmojë rezervimin.")}</p>
        <a class="btn alt" href="${withLang("?c=" + (CUR_SLUG || ""))}">${T("Rezervim tjetër")}</a></section></div></main>`;
    }
    draw();
  }

  /* ---------- Regjistrimi dhe hyrja ---------- */
  function auth(msg, mode) {
    mode = mode || "login"; const reg = mode === "reg";
    app.innerHTML = hero("Rent a Car", T("Paneli i biznesit")) + `<main class="main"><div class="wrap">
      <nav class="jump"><button type="button" class="chip" data-m="login" aria-pressed="${!reg}">${T("Kyçu")}</button><button type="button" class="chip" data-m="reg" aria-pressed="${reg}">${T("Regjistrohu")}</button></nav>
      <form class="card" id="af" novalidate>
        ${reg ? `<input id="an" placeholder="${T("Emri i kompanisë")}" maxlength="50" autocomplete="organization">` : ""}
        <input id="ap" type="tel" autocomplete="tel" placeholder="${T("Numri i telefonit")} +383 44 123 456" maxlength="20">
        ${reg ? `<select id="ac" aria-label="${T("Shteti")}"><option value="XK">Kosovë</option><option value="AL">Shqipëri</option><option value="TR">Turqi</option><option value="DE">Gjermani</option></select>` : ""}
        <input id="aw" type="password" autocomplete="${reg ? "new-password" : "current-password"}" placeholder="${T("Fjalëkalimi")}${reg ? " (" + T("të paktën 8 shenja") + ")" : ""}" maxlength="100">
        <div class="err" role="alert" id="aerr">${esc(msg || "")}</div>
        <button class="btn" id="asend">${reg ? T("Krijo llogarinë") : T("Kyçu")}</button>
        ${reg ? `<p class="hint">${T("10 ditë falas. Pastaj 13€ në muaj. Pa kartë.")}</p>` : ""}
      </form></div></main>`;
    app.querySelectorAll("[data-m]").forEach(el => el.onclick = () => auth("", el.dataset.m));
    $("af").onsubmit = async e => {
      e.preventDefault(); const err = $("aerr"), ph = $("ap").value.trim(), pw = $("aw").value; err.textContent = "";
      if (reg && $("an").value.trim().length < 3) { err.textContent = T("Emri i kompanisë duhet të ketë të paktën 3 shkronja."); return; }
      if (ph.replace(/\D/g, "").length < 8) { err.textContent = T("Shkruaj një numër telefoni të vlefshëm."); return; }
      if (reg && !/^(\+|00)\s*[1-9]/.test(ph)) { err.textContent = T("Shto hyrjen e shtetit para numrit, p.sh. +383, +355 ose +386."); $("ap").focus(); return; }
      if (reg && pw.length < 8) { err.textContent = T("Fjalëkalimi duhet së paku 8 shenja."); return; }
      if (!pw) { err.textContent = T("Shkruaj fjalëkalimin."); return; }
      $("asend").disabled = true;
      try {
        const r = reg ? await api("rent_register", { p_name: $("an").value.trim(), p_password: pw, p_phone: ph, p_country: $("ac").value }) : await api("rent_login", { p_phone: ph, p_password: pw });
        localStorage.setItem(TKEY, r.token); panel();
      } catch (x) { $("asend").disabled = false; err.textContent = T(x.message); }
    };
  }

  /* ---------- Paneli i biznesit ---------- */
  async function panel() {
    const tok = () => localStorage.getItem(TKEY), PH = {};
    if (!tok()) return auth();
    let page = sessionStorage.getItem("rent_page") || "today", chatUnread = 0, chatTimer = 0, calSel = todayS(), calYM = [+todayS().slice(0, 4), +todayS().slice(5, 7) - 1];
    const refresh = async () => { STORE = await api("rent_owner_data", { p_token: tok() }); STORE.cars.forEach(c => { c.price = +c.price; if (PH[c.id]) c.photos = PH[c.id]; }); CUR_SLUG = STORE.slug; CUR_PHOTO = STORE.photo || null; CUR_NAME = STORE.name; };
    const render = async () => {
      if (page === "cars" && STORE.cars.some(c => (c.photos || []).length < c.nphotos)) {
        try { const m = await api("rent_owner_photos", { p_token: tok() }); STORE.cars.forEach(c => { if (m[c.id]) { PH[c.id] = m[c.id]; c.photos = m[c.id]; } }); } catch (e) {}
      }
      const db = load();
      const carName = id => (db.cars.find(c => c.id === id) || { name: "—" }).name;
      const pend = db.bookings.filter(b => b.status === "pending").length;
      if (page !== "chat") { try { chatUnread = +(await api("rent_support_thread", { p_token: tok(), p_mark: false })).unread || 0; } catch (e) { chatUnread = 0; } }
      const PAGES = [["today", "Sot"], ["bk", "Rezervimet"], ["cars", "Makinat"], ["hrs", "Orari i marrjes"], ["cal", "Kalendari"], ["blk", "Blloko datat"], ["pay", "Abonimi"], ["chat", "Ndihmë"], ["link", "Profili"]];
      const bkRow = b => {
        const car = db.cars.find(c => c.id === b.carId), n = daysBetween(b.from, b.to), total = car ? n * car.price : 0;
        const msg = `Përshëndetje ${b.client}! Rezervimi juaj për ${carName(b.carId)} (${nice(b.from)} → ${nice(b.to)}) u aprovua. Marrja nga ora ${hm(db.pickup)}, kthimi deri në orën ${hm(db.ret)}. Ju falënderojmë! — ${db.name}`;
        const wa = "https://wa.me/" + waNumber(b.phone) + "?text=" + encodeURIComponent(msg);
        return `<div class="row bk ${b.status}"><span><b>${esc(carName(b.carId))} · ${short(b.from)} → ${short(b.to)}</b><small>${esc(b.client)} · <a class="tel" target="_blank" rel="noopener" href="${esc(wa)}">${esc(b.phone)}</a> · ${n} ${T("ditë")} · ${total}${EUR}</small></span>
          <em class="badge">${b.demo ? T("Shembull") + " · " : ""}${T(STATUS[b.status])}</em>
          <span class="acts">${b.status === "pending" ? `<a class="chip wa" target="_blank" rel="noopener" data-ok="${esc(b.id)}" title="${T("Aprovon rezervimin dhe hap WhatsApp-in me mesazhin gati.")}" href="${esc(wa)}">✓ ${T("Aprovo me WhatsApp")}</a><button type="button" class="chip ok" data-ok="${esc(b.id)}" title="${T("Aprovon rezervimin; klienti nuk njoftohet vetë.")}">${T("Aprovo")}</button>` : ""}
          ${b.status === "cancelled" ? `<button type="button" class="chip ok" data-back="${esc(b.id)}">${T("Rikthe")}</button>` : `<button type="button" class="chip no" data-no="${esc(b.id)}" title="${T("Anulon rezervimin; ora ose datat lirohen.")}">${T("Anulo")}</button>`}
          <button type="button" class="chip" data-del="${esc(b.id)}" title="${T("Fshin rezervimin përgjithmonë.")}">${T("Fshij")}</button></span></div>`;
      };
      const sorted = db.bookings.slice().sort((a, b) => a.from.localeCompare(b.from));
      const calendar = () => {
        const N = 21, days = [...Array(N)].map((_, i) => addDays(todayS(), i));
        return `<div style="overflow-x:auto"><table class="rent-cal"><thead><tr><th></th>${days.map(d => `<th data-cald="${d}" class="${d === calSel ? "sel" : ""}" style="cursor:pointer">${+d.slice(8)}<small>${MONTHS[+d.slice(5, 7) - 1].slice(0, 3)}</small></th>`).join("")}</tr></thead><tbody>${db.cars.map(c => `<tr><th>${esc(c.name)}</th>${days.map(d => {
          const bk = db.bookings.find(b => b.carId === c.id && b.status !== "cancelled" && overlaps(d, d, b.from, b.to));
          const bl = db.blocks.find(b => b.carId === c.id && overlaps(d, d, b.from, b.to));
          return `<td class="${bk ? (bk.status === "pending" ? "pend" : "busy") : bl ? "blk" : "free"}${d === calSel ? " sel" : ""}" data-cald="${d}" title="${esc(bk ? bk.client : bl ? bl.note || "Bllokuar" : "E lirë")}"></td>`; }).join("")}</tr>`).join("")}</tbody></table></div>
          <p class="hint"><i style="display:inline-block;width:12px;height:12px;border-radius:4px;background:#8fd0a0;margin-right:4px;vertical-align:-1px"></i>${T("E lirë")} · <i style="display:inline-block;width:12px;height:12px;border-radius:4px;background:#d64545;margin-right:4px;vertical-align:-1px"></i>${T("E zënë")} · <i style="display:inline-block;width:12px;height:12px;border-radius:4px;background:#ffe08a;margin-right:4px;vertical-align:-1px"></i>${T("Në pritje")} · <i style="display:inline-block;width:12px;height:12px;border-radius:4px;background:#d9d6cf;margin-right:4px;vertical-align:-1px"></i>${T("Bllokuar")}</p>`;
      };
      // Kalendari: prek një datë dhe shih makinat e rezervuara, të bllokuara dhe të lira.
      const dayDetail = d => {
        if (!d) return `<p class="hint">${T("Prek një datë për të parë makinat e rezervuara.")}</p>`;
        const bk = db.bookings.filter(b => b.status !== "cancelled" && overlaps(d, d, b.from, b.to)), bl = db.blocks.filter(b => overlaps(d, d, b.from, b.to));
        const free = db.cars.filter(c => c.active && !bk.some(b => b.carId === c.id) && !bl.some(b => b.carId === c.id));
        return `<h3 class="rent-h3">${esc(nice(d))}</h3>${bk.length ? bk.map(bkRow).join("") : `<p class="hint">${T("Asnjë makinë e rezervuar këtë ditë.")}</p>`}
          ${bl.map(b => `<div class="row"><span><b>${esc(carName(b.carId))}</b><small>${T("Bllokuar")} · ${short(b.from)} → ${short(b.to)}${b.note ? " · " + esc(b.note) : ""}</small></span></div>`).join("")}
          <h3 class="rent-h3">${T("Të lira")}</h3><p class="hint">${free.length ? free.map(c => esc(c.name)).join(" · ") : "—"}</p>`;
      };
      // Kalendari mujor, si te thonjtë: ngjyra sipas ditës; prek një datë për detaje.
      const DS = window.I18N.short;
      const calMonth = () => {
        const t0 = todayS(), act = db.cars.filter(c => c.active);
        const first = new Date(calYM[0], calYM[1], 1, 12), nd = new Date(calYM[0], calYM[1] + 1, 0, 12).getDate(), lead = (first.getDay() + 6) % 7, total = Math.ceil((lead + nd) / 7) * 7;
        const cells = [...Array(total)].map((_, i) => { const d = new Date(first); d.setDate(1 - lead + i); return d.toLocaleDateString("sv"); });
        const info = s => { const bk = db.bookings.filter(b => b.status !== "cancelled" && overlaps(s, s, b.from, b.to)), bl = db.blocks.filter(b => overlaps(s, s, b.from, b.to));
          return { n: new Set(bk.map(b => b.carId)).size, off: act.length > 0 && act.every(c => bl.some(b => b.carId === c.id)), pend: bk.filter(x => x.status === "pending").length }; };
        return `<h2>${T("Kalendari")}</h2><p class="hint">${T("Prek një datë për të parë makinat e rezervuara.")}</p>
          <div class="cal-nav"><button type="button" class="chip" id="calprev" aria-label="‹">‹</button><b id="caltitle">${MONTHS[calYM[1]]} ${calYM[0]}</b><button type="button" class="chip" id="calnext" aria-label="›">›</button></div>
          <div class="cal-grid">${[1, 2, 3, 4, 5, 6, 0].map(d => `<b class="cal-h">${esc(DS[d])}</b>`).join("")}${cells.map(s => {
            const i = info(s), cls = (s < t0 ? "past " : "") + (+s.slice(5, 7) - 1 !== calYM[1] ? "other " : "") + (s === t0 ? "today " : "") + (i.off ? "off" : i.pend ? "pend" : i.n ? "busy" : "free"), dn = +s.slice(8);
            return `<button type="button" class="cal-d ${cls}" data-cal="${s}" aria-pressed="${s === calSel}" aria-label="${esc(nice(s))}"><span>${dn}</span>${dn === 1 ? `<small>${MONTHS[+s.slice(5, 7) - 1].slice(0, 3)}</small>` : ""}${i.n ? `<i>${i.n}</i>` : ""}</button>`; }).join("")}</div>
          <p class="hint cal-legend"><i class="cal-key free"></i>${T("E lirë")} <i class="cal-key busy"></i>${T("E zënë")} <i class="cal-key off"></i>${T("Bllokuar")}</p>
          <div id="caldet">${dayDetail(calSel)}</div>`;
      };
      // Sot: marrjet, kthimet dhe makinat që janë jashtë tani (vetëm rezervimet e aprovuara).
      const td = todayS(), okb = db.bookings.filter(b => b.status === "approved");
      const pick = okb.filter(b => b.from === td), ret = okb.filter(b => b.to === td), out = okb.filter(b => b.from < td && b.to > td);
      const free = db.cars.filter(c => c.active && !okb.some(b => b.carId === c.id && overlaps(td, td, b.from, b.to)) && !db.blocks.some(x => x.carId === c.id && overlaps(td, td, x.from, x.to)));
      const waTo = b => "https://wa.me/" + waNumber(b.phone) + "?text=" + encodeURIComponent("Përshëndetje " + b.client + ", ju kujtojmë rezervimin tuaj për " + carName(b.carId) + " (" + nice(b.from) + " → " + nice(b.to) + "). Marrja nga ora " + hm(db.pickup) + ", kthimi deri në orën " + hm(db.ret) + ". — " + db.name);
      const todayRow = (b, note) => `<div class="row"><span><b>${esc(carName(b.carId))}</b><small>${esc(b.client)} · <a class="tel" target="_blank" rel="noopener" href="${esc(waTo(b))}">${esc(b.phone)}</a> · ${short(b.from)} → ${short(b.to)}</small></span><em class="badge">${note}</em></div>`;
      const group = (title, list, note) => `<h3 class="rent-h3">${title} <b class="count">${list.length}</b></h3>${list.length ? list.map(b => todayRow(b, note)).join("") : `<p class="hint">—</p>`}`;
      const body = {
        today: `<h2>${T("Sot")} · ${esc(nice(td))}</h2>
          <div class="rent-stats"><div><b>${pick.length}</b><small>${T("Marrje sot")}</small></div><div><b>${ret.length}</b><small>${T("Kthime sot")}</small></div><div><b>${out.length + pick.length}</b><small>${T("Makina jashtë")}</small></div><div><b>${free.length}</b><small>${T("Të lira tani")}</small></div></div>
          ${group(T("Marrjet e sotme"), pick, T("Marrje"))}${group(T("Kthimet e sotme"), ret, T("Kthim"))}${group(T("Jashtë tani"), out, T("Jashtë"))}
          <h3 class="rent-h3">${T("Të lira tani")} <b class="count">${free.length}</b></h3><p class="hint">${free.length ? free.map(c => esc(c.name)).join(" · ") : "—"}</p>`,
        bk: `<h2>${T("Rezervimet")}</h2>${sorted.length ? sorted.map(bkRow).join("") : `<p class="hint">${T("Nuk ka rezervime ende.")}</p>`}`,
        cars: `<h2>${T("Makinat")}</h2>${db.cars.map(c => `<div class="row">${carIco(c)}<span><b>${esc(c.name)}</b><small>${esc(c.year)} · ${esc(c.seats)} ${T("vende")} · ${esc(T(c.gear))} · ${esc(T(c.fuel))}</small></span>
            <label class="dur-field">${T("Çmimi për ditë")} (€)<input data-price="${esc(c.id)}" type="number" min="1" step="1" value="${+c.price}"></label>
            <span class="acts"><button type="button" class="chip" data-toggle="${esc(c.id)}">${c.active ? T("Çaktivizo") : T("Aktivizo")}</button><button type="button" class="chip no" data-delcar="${esc(c.id)}">${T("Fshij")}</button></span></div>
            <div class="photo-box"><div class="photo-grid">${(c.photos || []).map((p, i) => `<div class="ph"><img src="${esc(p)}" alt="" data-view="${esc(c.id)}:${i}">${i === 0 ? `<b class="cover">★</b>` : `<button type="button" class="mk" data-cover="${esc(c.id)}:${i}" title="${T("Bëje kryesore")}">☆</button>`}<button type="button" class="rm" data-delph="${esc(c.id)}:${i}" aria-label="${T("Fshij")}">×</button></div>`).join("")}</div>
              ${(c.photos || []).length < MAXPH ? `<label class="chip photo-add">${T("Shto foto")} (${(c.photos || []).length}/${MAXPH})<input type="file" accept="image/*" multiple hidden data-addph="${esc(c.id)}"></label>` : `<p class="hint">${T("Maksimumi: 10 foto")}</p>`}</div>`).join("")}
          <form id="addcar" class="card" style="margin-top:10px"><h2>${T("Shto makinë")}</h2>
            <input id="cn" placeholder="${T("Modeli (p.sh. Audi A4)")}" maxlength="40" required>
            <div class="two"><input id="cy" type="number" placeholder="${T("Viti")}" min="1990" max="2100" value="2022"><input id="cs" type="number" placeholder="${T("Vende")}" min="1" max="9" value="5"></div>
            <div class="two"><select id="cg"><option>Manual</option><option>Automatik</option></select><select id="cb"><option value="sedan">Sedan</option><option value="hatch">Hatchback</option><option value="suv">SUV</option></select></div>
            <div class="two"><select id="cf"><option>Naftë</option><option>Benzinë</option><option>Hibrid</option><option>Elektrike</option></select></div>
            <input id="cp" type="number" placeholder="${T("Çmimi për ditë")} (€)" min="1" required>
            <label class="chip photo-add" style="display:block;margin:8px 0;text-align:center">${T("Shto foto të makinës")} (${T("deri në")} ${MAXPH}) <input id="cph" type="file" accept="image/*" multiple hidden></label><div id="cphn" class="hint"></div>
            <button class="btn" type="submit">${T("Shto makinën")} +</button></form>`,
        hrs: `<h2>${T("Check-in dhe check-out (marrja dhe kthimi)")}</h2><p class="hint">${T("Klientët e shohin këtë orar kur rezervojnë dhe në konfirmim.")}</p>
          <form id="hrsform" class="card"><div class="two"><label class="dur-field">${T("Ora e marrjes (check-in)")}<input id="hp1" type="time" value="${hm(db.pickup)}" required></label><label class="dur-field">${T("Ora e kthimit (check-out)")}<input id="hp2" type="time" value="${hm(db.ret)}" required></label></div><button class="btn" type="submit">${T("Ruaj")}</button></form>`,
        cal: calMonth(),
        blk: `<h2>${T("Blloko datat")}</h2><p class="hint">${T("P.sh. për servis ose pushim. Klientët nuk mund ta rezervojnë makinën në ato ditë.")}</p>
          <form id="addblk" class="card"><select id="bc">${db.cars.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("")}</select>
            <div class="two"><label class="dur-field">${T("Prej")}<input id="bf" type="date" min="${todayS()}" value="${todayS()}"></label><label class="dur-field">${T("Deri")}<input id="bt" type="date" min="${todayS()}" value="${todayS()}"></label></div>
            <input id="bn" placeholder="${T("Arsyeja (opsionale)")}" maxlength="40"><button class="btn" type="submit">${T("Shto bllokimin")} +</button></form>
          ${db.blocks.map(b => `<div class="row"><span><b>${esc(carName(b.carId))}</b><small>${short(b.from)} → ${short(b.to)}${b.note ? " · " + esc(b.note) : ""}</small></span><span class="acts"><button type="button" class="chip no" data-delblk="${esc(b.id)}">${T("Fshij")}</button></span></div>`).join("")}`,
        pay: (() => { const C = window.CONFIG || {}, price = C.PRICE || "13", has = !!C.BANK_IBAN;
          const rows = [["Marrësi", C.BANK_NAME || "—"], ["IBAN", C.BANK_IBAN || "—"], ...(C.BANK_BIC ? [["BIC / SWIFT", C.BANK_BIC]] : []), ["Shuma", price + " €"], ["Përshkrimi", db.name + " " + db.phone]];
          return `<h2>${T("Abonimi")}</h2><p class="hint">${T("Abonimi mujor")}: <b>${esc(price)} €</b>. ${T("Klientët tuaj nuk paguajnë asgjë.")}</p>
          ${db.active_until ? `<p class="hint">${T("Aktiv deri")}: <b>${esc(nice(db.active_until))}</b></p>` : ""}
          <h3 class="rent-h3">${T("Paguaj me bankë")}</h3>
          ${has ? rows.map(([k, v]) => `<div class="row"><span><small>${T(k)}</small><b>${esc(v)}</b></span><span class="acts"><button type="button" class="chip" data-copy="${esc(v)}" title="${T("Kopjo")}">${T("Kopjo")}</button></span></div>`).join("")
            + `<p class="hint">${T("Abonimi aktivizohet pasi të arrijë pagesa në bankë.")}</p>` : `<p class="hint">${T("Shkruaji adminit te Ndihmë dhe ai të dërgon llogarinë bankare për pagesën.")}</p><button type="button" class="btn" data-go="chat">${T("Hap Ndihmë")}</button>`}`; })(),
        chat: `<h2>${T("Ke nevojë për ndihmë?")}</h2><p class="hint">${T("Na shkruaj problemin ose kërko llogarinë bankare për pagesën. Të përgjigjemi këtu.")}</p>
          <div class="chat-thread" id="chatthread" aria-live="polite"></div>
          <form id="chatform" class="chat-form"><textarea id="chatmsg" rows="2" maxlength="1000" placeholder="${T("Shkruaj mesazhin...")}"></textarea><button class="btn" id="chatsend">${T("Dërgo")}</button></form><div class="err" id="chaterr" role="alert"></div>`,
        link: `<h2>${T("Profili")}</h2>
          <div class="identity-profile"><label class="identity-upload" title="${T("Zgjidh foton")}">${db.photo ? `<img src="${esc(db.photo)}" alt="${esc(db.name)}">` : `<span class="initial">${esc([...db.name][0].toUpperCase())}</span>`}<span class="change">${T("Ndrysho")}</span><input type="file" id="photo" accept="image/*"></label>
            <div class="identity-copy"><small>${T("Emri i biznesit")}</small><input id="bname" class="identity-name" value="${esc(db.name)}" maxlength="50" autocomplete="organization" aria-label="${T("Emri i biznesit")}"><button class="btn" type="button" id="savename" disabled>${T("Ruaj emrin")}</button><div class="err" id="nameerr"></div></div></div>
          ${db.photo ? `<button class="btn alt" type="button" id="nophoto">${T("Hiq foton")}</button>` : ""}
          <h3 class="rent-h3">${T("Linku yt për bio")}</h3><input id="url" readonly value="${esc(location.origin + location.pathname + "?c=" + db.slug)}"><button class="btn" id="copy">${T("Kopjo linkun")}</button><a class="btn alt" href="${withLang("?c=" + (CUR_SLUG || ""))}">${T("Hape faqen")}</a>`
      }[page];
      const leftD = db.active_until ? Math.round((new Date(db.active_until + "T12:00") - new Date(todayS() + "T12:00")) / 864e5) : null;
      app.innerHTML = hero(esc(db.name), T("Paneli i biznesit") + (leftD !== null ? " · " + (leftD < 0 ? T("Abonimi ka skaduar") : T("Ditë të mbetura") + ": " + leftD) : "")) + `<main class="main booking"><div class="wrap">
        <nav class="jump">${PAGES.map(([id, t]) => `<button type="button" class="chip" data-go="${id}" aria-pressed="${id === page}">${T(t)}${id === "bk" && pend ? ` <b class="count">${pend}</b>` : ""}${id === "chat" && chatUnread ? ` <b class="count">${chatUnread}</b>` : ""}</button>`).join("")}</nav>
        ${leftD !== null && leftD < 0 ? `<section class="card"><div class="err">${T("Klientët nuk mund të rezervojnë derisa të paguhet abonimi (13€ në muaj).")}</div></section>` : db.blocked ? `<section class="card"><div class="err">${T("Llogaria është ndalur. Kontakto platformën.")}</div></section>` : ""}<section class="card">${body}</section><button type="button" class="btn alt" id="logout">${T("Dil")}</button></div></main>`;

      const act = async (fn, args, msg) => {
        try { await api(fn, { p_token: tok(), ...args }); await refresh(); await render(); toast(T(msg || "U krye ✓")); return true; }
        catch (e) { if (/Kyçu/.test(e.message)) { localStorage.removeItem(TKEY); auth(e.message); return false; } alert(T(e.message)); return false; }
      };
      const setPhotos = async (id, arr) => { PH[id] = arr; if (!(await act("rent_set_photos", { p_id: id, p_photos: arr }, "U ruajt ✓"))) { delete PH[id]; try { await refresh(); render(); } catch (e) {} } };
      const carOf = id => load().cars.find(c => c.id === id);
      app.querySelectorAll("[data-go]").forEach(el => el.onclick = () => { page = el.dataset.go; sessionStorage.setItem("rent_page", page); render(); });
      clearInterval(chatTimer);
      if ($("chatthread")) {
        const fmtAt = iso => { try { const d = new Date(iso); return d.toLocaleDateString("sv").slice(5) + " " + d.toTimeString().slice(0, 5); } catch (e) { return ""; } };
        const loadChat = async scroll => {
          const box = $("chatthread"); if (!box) return;
          try {
            const r = await api("rent_support_thread", { p_token: tok(), p_mark: true });
            const stick = scroll || box.scrollHeight - box.scrollTop - box.clientHeight < 40;
            box.innerHTML = r.messages.length ? r.messages.map(m => `<div class="msg ${m.from_admin ? "in" : "out"}"><span>${esc(m.body)}</span><small>${m.from_admin ? T("Admini") + " · " : ""}${esc(fmtAt(m.at))}</small></div>`).join("") : `<p class="hint">${T("Asnjë mesazh ende.")}</p>`;
            if (stick) box.scrollTop = box.scrollHeight;
          } catch (e) { box.innerHTML = `<p class="hint">${T("Mesazhet nuk u ngarkuan.")}</p>`; }
        };
        loadChat(true);
        chatTimer = setInterval(() => { if (document.hidden || !$("chatthread")) { if (!$("chatthread")) clearInterval(chatTimer); return; } loadChat(false); }, 5000);
        $("chatform").onsubmit = async e => {
          e.preventDefault(); const t = $("chatmsg").value.trim(); if (!t) return;
          $("chatsend").disabled = true; $("chaterr").textContent = "";
          try { await api("rent_support_send", { p_token: tok(), p_body: t }); $("chatmsg").value = ""; await loadChat(true); }
          catch (x) { $("chaterr").textContent = T(x.message); }
          $("chatsend").disabled = false;
        };
        $("chatmsg").onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("chatform").requestSubmit(); } };
      }
      app.querySelectorAll("button[data-ok]").forEach(el => el.onclick = () => act("rent_set_status", { p_id: el.dataset.ok, p_status: "approved" }, "Rezervimi u aprovua ✓"));
      app.querySelectorAll("a[data-ok]").forEach(el => el.addEventListener("click", () => setTimeout(() => act("rent_set_status", { p_id: el.dataset.ok, p_status: "approved" }, "Rezervimi u aprovua · po hapet WhatsApp"), 0)));
      app.querySelectorAll("[data-back]").forEach(el => el.onclick = () => act("rent_set_status", { p_id: el.dataset.back, p_status: "pending" }, "Rezervimi u kthye në pritje."));
      app.querySelectorAll("[data-no]").forEach(el => el.onclick = () => confirm(T("Ta anuloj rezervimin?")) && act("rent_set_status", { p_id: el.dataset.no, p_status: "cancelled" }, "Rezervimi u anulua."));
      app.querySelectorAll("[data-del]").forEach(el => el.onclick = () => confirm(T("Ta fshij?")) && act("rent_delete_booking", { p_id: el.dataset.del }, "Rezervimi u fshi."));
      app.querySelectorAll("[data-price]").forEach(el => el.onchange = () => { const v = +el.value, c = carOf(el.dataset.price); if (v > 0 && c) act("rent_update_car", { p_id: c.id, p_price: v, p_active: c.active }, "Çmimi u ruajt ✓"); });
      app.querySelectorAll("[data-toggle]").forEach(el => el.onclick = () => { const c = carOf(el.dataset.toggle); if (c) act("rent_update_car", { p_id: c.id, p_price: c.price, p_active: !c.active }, "Makina u përditësua ✓"); });
      app.querySelectorAll("[data-delcar]").forEach(el => el.onclick = () => confirm(T("Ta fshij makinën bashkë me rezervimet e saj?")) && act("rent_delete_car", { p_id: el.dataset.delcar }, "Makina u fshi."));
      app.querySelectorAll("[data-delblk]").forEach(el => el.onclick = () => act("rent_delete_block", { p_id: el.dataset.delblk }, "Bllokimi u hoq."));
      app.querySelectorAll("[data-addph]").forEach(el => el.onchange = async () => {
        const id = el.dataset.addph, c = carOf(id), cur = (c.photos || []).slice();
        const files = [...el.files].filter(f => f.type.startsWith("image/")).slice(0, MAXPH - cur.length);
        if (!files.length) return; el.parentElement.firstChild.textContent = "...";
        for (const f of files) { try { cur.push(await shrink(f)); } catch (e) {} }
        setPhotos(id, cur);
      });
      app.querySelectorAll("[data-view]").forEach(el => el.onclick = () => { const [id, i] = el.dataset.view.split(":"); openViewer(carOf(id).photos, +i); });
      app.querySelectorAll("[data-delph]").forEach(el => el.onclick = () => { const [id, i] = el.dataset.delph.split(":"), arr = (carOf(id).photos || []).slice(); arr.splice(+i, 1); setPhotos(id, arr); });
      app.querySelectorAll("[data-cover]").forEach(el => el.onclick = () => { const [id, i] = el.dataset.cover.split(":"), arr = (carOf(id).photos || []).slice(); arr.unshift(arr.splice(+i, 1)[0]); setPhotos(id, arr); });
      if ($("cph")) $("cph").onchange = () => { const n = Math.min($("cph").files.length, MAXPH); $("cphn").textContent = n ? "📷 " + n + " " + T("foto të zgjedhura") + ($("cph").files.length > MAXPH ? " · " + T("Maksimumi: 10 foto") : "") : ""; };
      if ($("addcar")) $("addcar").onsubmit = async e => { e.preventDefault(); const p = +$("cp").value; if (!(p > 0) || $("cn").value.trim().length < 2) return;
        const btn = e.submitter || $("addcar").querySelector("button[type=submit]"); if (btn) btn.disabled = true;
        const photos = []; for (const f of [...$("cph").files].filter(f => f.type.startsWith("image/")).slice(0, MAXPH)) { try { photos.push(await shrink(f)); } catch (x) {} }
        const ok = await act("rent_save_car", { p_name: $("cn").value.trim(), p_year: +$("cy").value || 2022, p_seats: +$("cs").value || 5, p_gear: $("cg").value, p_fuel: $("cf").value, p_body: $("cb").value, p_price: p, p_photos: photos }, "Makina u shtua ✓");
        if (!ok && btn) btn.disabled = false; };
      const redraw = async () => { const y = scrollY; await render(); scrollTo(0, y); };
      app.querySelectorAll("[data-cal]").forEach(el => el.onclick = () => { calSel = el.dataset.cal; redraw(); });
      const mv = k => { calYM = [calYM[0] + Math.floor((calYM[1] + k) / 12), (calYM[1] + k + 12) % 12]; redraw(); };
      if ($("calprev")) { $("calprev").onclick = () => mv(-1); $("calnext").onclick = () => mv(1); }
      if ($("hrsform")) $("hrsform").onsubmit = e => { e.preventDefault(); const m = v => +v.slice(0, 2) * 60 + +v.slice(3, 5); if (!$("hp1").value || !$("hp2").value) return; act("rent_set_times", { p_pickup: m($("hp1").value), p_return: m($("hp2").value) }, "Orari u ruajt ✓"); };
      if ($("addblk")) $("addblk").onsubmit = e => { e.preventDefault(); const f = $("bf").value, t = $("bt").value; if (!f || !t || f > t) return alert(T("Kthimi duhet të jetë pas marrjes."));
        act("rent_add_block", { p_car: $("bc").value, p_from: f, p_to: t, p_note: $("bn").value.trim() }, "Datat u bllokuan ✓"); };
      app.querySelectorAll("[data-copy]").forEach(el => el.onclick = () => { try { navigator.clipboard.writeText(el.dataset.copy); } catch (e) {} toast(T("U kopjua ✓")); });
      if ($("copy")) $("copy").onclick = () => { $("url").select(); try { navigator.clipboard.writeText($("url").value); } catch (e) { document.execCommand("copy"); } $("copy").textContent = T("U kopjua ✓"); };
      if ($("photo")) $("photo").onchange = async () => { const f = $("photo").files[0]; if (!f || !f.type.startsWith("image/")) return; let u; try { u = await shrink(f); } catch (e) { return alert(T("Kjo foto nuk mund të lexohet.")); } act("rent_set_photo", { p_photo: u }, "Foto u ruajt ✓"); };
      if ($("nophoto")) $("nophoto").onclick = () => act("rent_set_photo", { p_photo: "" }, "Foto u hoq.");
      if ($("bname")) { $("bname").oninput = () => { const v = $("bname").value.trim(); $("savename").disabled = v === db.name || v.length < 3; }; $("savename").onclick = () => act("rent_set_name", { p_name: $("bname").value.trim() }, "Emri u ruajt ✓"); }
      if ($("logout")) $("logout").onclick = async () => { try { await api("rent_logout", { p_token: tok() }); } catch (e) {} localStorage.removeItem(TKEY); auth(); };
    };
    try { await refresh(); } catch (e) { localStorage.removeItem(TKEY); return auth(/Kyçu/.test(e.message) ? "" : e.message); }
    render();
  }

  /* ---------- Faqja kryesore ---------- */
  function home() {
    app.innerHTML = `<header class="hero hero--page"><div class="wrap"><div class="top"><a class="top-login" href="${withLang("?panel")}">${T("Kyçu / Regjistrohu")}</a></div><div class="avatar" aria-hidden="true">R</div><h1>Rent a Car</h1><p>${T("Linku yt i rezervimeve për bio. Rezervim me datë, pa telefonata.")}</p></div></header>
      <main class="main"><div class="wrap">
      <section class="card home-cta"><a class="btn" href="${withLang("?panel")}">${T("Kyçu / Regjistrohu")}</a></section>
      <section class="card"><h2>${T("Si funksionon")}</h2>
        <div class="row" style="cursor:default"><span><b>1 · ${T("Shton makinat")}</b><small>${T("Foto (deri 10), çmimi për ditë, kasa dhe karburanti.")}</small></span></div>
        <div class="row" style="cursor:default"><span><b>2 · ${T("Klienti zgjedh datat")}</b><small>${T("Marrja dhe kthimi. Çmimi total llogaritet vetë dhe makina nuk rezervohet dy herë.")}</small></span></div>
        <div class="row" style="cursor:default"><span><b>3 · ${T("Ti aprovon me WhatsApp")}</b><small>${T("Çdo kërkesë vjen \"Në pritje\"; e aprovon me një klik.")}</small></span></div></section>
      </div></main>`;
  }
  if (qs.has("panel")) panel(); else if (qs.get("c")) client(); else home();
})();
