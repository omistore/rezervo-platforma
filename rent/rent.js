// Moduli "Rent a car": rezervim me ditë (marrje → kthim) për makina.
// Projekt i veçantë nga platforma e bukurisë. Faqet: (pa parametra) kryesorja · ?c=demo klienti · ?panel paneli i biznesit.
// Rezervimet janë me DATË (marrje → kthim), jo me orë. Tani punon në demo (localStorage).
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
  const KEY = "rez_rent_demo_v2";
  const iso = d => d.toLocaleDateString("sv");
  const todayS = () => iso(new Date());
  const addDays = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d); };
  const daysBetween = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5) + 1; // përfshirë të dyja ditët
  const MONTHS = ["janar", "shkurt", "mars", "prill", "maj", "qershor", "korrik", "gusht", "shtator", "tetor", "nëntor", "dhjetor"];
  const WD = ["e diel", "e hënë", "e martë", "e mërkurë", "e enjte", "e premte", "e shtunë"];
  const nice = s => { const d = new Date(s + "T12:00:00"); return `${WD[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  const short = s => { const d = new Date(s + "T12:00:00"); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; };
  const EUR = "€";

  /* ---------- Të dhënat (demo) ---------- */
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  function seed() {
    const car = (name, year, seats, gear, fuel, price, body, color) => ({ id: uid(), name, year, seats, gear, fuel, price, body, color, active: true });
    const cars = [
      car("Volkswagen Golf 7", 2018, 5, "Manual", "Naftë", 35, "hatch", "#9aa1ad"),
      car("Mercedes C-Class", 2020, 5, "Automatik", "Naftë", 70, "sedan", "#2b2e35"),
      car("Dacia Duster", 2021, 5, "Manual", "Benzinë", 40, "suv", "#b5532f")
    ];
    const bk = (i, from, to, client, status) => ({ id: uid(), carId: cars[i].id, from: addDays(todayS(), from), to: addDays(todayS(), to), client, phone: "044111222", status, created: Date.now(), demo: true });
    return {
      name: "Auto Prishtina", phone: "044123456", country: "XK", approved: true, blocked: false, active_until: "", created: Date.now(), cars,
      bookings: [bk(0, 2, 4, "Filan Fisteku", "approved"), bk(1, 1, 3, "Filane Fisteku", "pending"), bk(2, 5, 8, "Test Klienti", "pending")],
      blocks: [{ id: uid(), carId: cars[0].id, from: addDays(todayS(), 10), to: addDays(todayS(), 12), note: "Servis" }]
    };
  }
  const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.cars) return d; } catch (e) {} const d = seed(); save(d); return d; };
  const save = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch (e) { return false; } };
  const MAXPH = 10;
  // Foto: zvogëlohen në shfletues (maks. 900px, JPEG) që të zënë pak vend.
  const shrink = file => new Promise((res, rej) => { const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => { const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.72)); };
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
  const carIco = c => `<i class="ico" style="font-style:normal;font-size:26px;overflow:hidden;width:80px;height:50px;flex:0 0 80px;border-radius:10px;display:grid;place-items:center">${c.photos && c.photos[0] ? `<img src="${esc(c.photos[0])}" alt="" style="width:100%;height:100%;object-fit:cover">` : carArt(c)}</i>`;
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

  const hero = (title, sub) => `<header class="hero hero--booking"><div class="wrap"><div class="top"><a class="brand" href="${withLang("?c=demo")}">Rezervo Online</a></div><div class="avatar" aria-hidden="true">A</div><h1>${title}</h1><p>${sub}</p></div></header>`;
  const carRow = (c, pressed) => `<button type="button" class="row" data-car="${esc(c.id)}" aria-pressed="${pressed}">${carIco(c)}<span><b>${esc(c.name)}</b><small class="service-desc">${esc(c.year)} · ${esc(c.seats)} ${T("vende")} · ${esc(T(c.gear))} · ${esc(T(c.fuel))}</small></span><span class="p">${+c.price}${EUR}<small>/${T("ditë")}</small></span></button>`;

  /* ---------- Faqja e klientit ---------- */
  function client() {
    const db = load();
    if (db.blocked || db.approved === false) { app.innerHTML = hero(esc(db.name), T("Rezervimet online nuk janë aktive për momentin.")); return; }
    const cars = db.cars.filter(c => c.active);
    let carId = null, from = todayS(), to = addDays(todayS(), 2), done = null;
    const car = () => cars.find(c => c.id === carId);

    app.innerHTML = hero(esc(db.name), T("Rezervo makinën në 3 hapa")) + `<main class="main booking"><div class="wrap"><div class="booking-grid">
      <section class="card" id="c1"><h2><span>1</span>${T("Cilën makinë dëshironi?")}</h2><div id="cars"></div><div id="gal"></div></section>
      <section class="card off" id="c2"><h2><span>2</span>${T("Kur e merrni dhe kur e ktheni?")}</h2><div class="body">
        <div class="two"><label class="dur-field">${T("Marrja")}<input id="rf" type="date" min="${todayS()}"></label><label class="dur-field">${T("Kthimi")}<input id="rt" type="date" min="${todayS()}"></label></div>
        <div class="hint" id="avail" aria-live="polite"></div><div class="hint" id="busy"></div></div></section>
      <form class="card off" id="c3" novalidate><h2><span>3</span>${T("Emri dhe telefoni")}</h2><div class="body">
        <input id="nm" autocomplete="name" placeholder="${T("Emri yt")}" maxlength="40">
        <input id="ph" type="tel" autocomplete="tel" placeholder="${T("Numri yt (WhatsApp)")} +383 44 123 456" maxlength="20">
        <div class="hint">${T("Biznesi do ta konfirmojë rezervimin.")}</div><div class="err" id="err"></div></div></form>
      </div><p class="hint center">${T("Version demo: të dhënat ruhen vetëm në këtë shfletues.")}</p></div></main>
      <div class="bar"><div class="wrap"><div id="sum" aria-live="polite"></div><button class="btn" id="go" form="c3">${T("Rezervo")} <span aria-hidden="true">→</span></button></div></div>`;
    $("rf").value = from; $("rt").value = to;

    const ok = () => carId && from && to && from <= to && from >= todayS() && !taken(db, carId, from, to);
    function draw() {
      $("cars").innerHTML = cars.map(c => carRow(c, c.id === carId)).join("") || `<p class="hint">${T("Nuk ka makina të lira për momentin.")}</p>`;
      document.querySelectorAll("[data-car] .ico img").forEach(im => { im.style.cursor = "zoom-in"; im.onclick = e => { e.stopPropagation(); const c = cars.find(x => x.id === im.closest("[data-car]").dataset.car); openViewer(c.photos, 0); }; });
      document.querySelectorAll("[data-car]").forEach(el => el.onclick = () => { carId = el.dataset.car; $("c2").classList.remove("off"); $("c3").classList.remove("off"); draw(); });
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
    $("c3").onsubmit = e => {
      e.preventDefault();
      const nm = $("nm").value.trim(), ph = $("ph").value.trim();
      if (nm.length < 2) { $("err").textContent = T("Shkruaj emrin."); return; }
      if (ph.replace(/\D/g, "").length < 8) { $("err").textContent = T("Shkruaj një numër telefoni të vlefshëm."); return; }
      if (!/^(\+|00)\s*[1-9]/.test(ph)) { $("err").textContent = T("Shto hyrjen e shtetit para numrit, p.sh. +383, +355 ose +386."); $("ph").focus(); return; }
      const fresh = load();
      if (taken(fresh, carId, from, to)) { $("err").textContent = T("Makina u zu në këto data."); return; }
      fresh.bookings.push({ id: uid(), carId, from, to, client: nm, phone: ph, status: "pending", created: Date.now() });
      save(fresh); done = { car: car(), from, to, nm }; finish();
    };
    function finish() {
      const n = daysBetween(done.from, done.to);
      app.innerHTML = hero(T("U dërgua ✓"), esc(db.name)) + `<main class="main booking"><div class="wrap"><section class="card center"><h2 class="mid">${esc(done.car.name)}</h2>
        <p>${esc(nice(done.from))} → ${esc(nice(done.to))}</p><p><b>${n} ${T("ditë")} · ${n * done.car.price}${EUR}</b></p>
        <p>${T("Mezi presim t'ju takojmë")}, ${esc(done.nm)}!</p><p class="hint">${T("Biznesi do ta konfirmojë rezervimin.")}</p>
        <a class="btn alt" href="${withLang("?c=demo")}">${T("Rezervim tjetër")}</a></section></div></main>`;
    }
    draw();
  }

  /* ---------- Paneli i biznesit ---------- */
  function panel() {
    let page = sessionStorage.getItem("rent_page") || "today";
    const render = () => {
      const db = load();
      const carName = id => (db.cars.find(c => c.id === id) || { name: "—" }).name;
      const pend = db.bookings.filter(b => b.status === "pending").length;
      const PAGES = [["today", "Sot"], ["bk", "Rezervimet"], ["cars", "Makinat"], ["cal", "Kalendari"], ["blk", "Blloko datat"], ["pay", "Abonimi"], ["link", "Linku"]];
      const bkRow = b => {
        const car = db.cars.find(c => c.id === b.carId), n = daysBetween(b.from, b.to), total = car ? n * car.price : 0;
        const msg = `Përshëndetje ${b.client}! Rezervimi juaj për ${carName(b.carId)} (${nice(b.from)} → ${nice(b.to)}) u aprovua. Ju falënderojmë! — ${db.name}`;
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
        return `<div style="overflow-x:auto"><table class="rent-cal"><thead><tr><th></th>${days.map(d => `<th>${+d.slice(8)}<small>${MONTHS[+d.slice(5, 7) - 1].slice(0, 3)}</small></th>`).join("")}</tr></thead><tbody>${db.cars.map(c => `<tr><th>${esc(c.name)}</th>${days.map(d => {
          const bk = db.bookings.find(b => b.carId === c.id && b.status !== "cancelled" && overlaps(d, d, b.from, b.to));
          const bl = db.blocks.find(b => b.carId === c.id && overlaps(d, d, b.from, b.to));
          return `<td class="${bk ? (bk.status === "pending" ? "pend" : "busy") : bl ? "blk" : "free"}" title="${esc(bk ? bk.client : bl ? bl.note || "Bllokuar" : "E lirë")}"></td>`; }).join("")}</tr>`).join("")}</tbody></table></div>
          <p class="hint"><i style="display:inline-block;width:12px;height:12px;border-radius:4px;background:#8fd0a0;margin-right:4px;vertical-align:-1px"></i>${T("E lirë")} · <i style="display:inline-block;width:12px;height:12px;border-radius:4px;background:#d64545;margin-right:4px;vertical-align:-1px"></i>${T("E zënë")} · <i style="display:inline-block;width:12px;height:12px;border-radius:4px;background:#ffe08a;margin-right:4px;vertical-align:-1px"></i>${T("Në pritje")} · <i style="display:inline-block;width:12px;height:12px;border-radius:4px;background:#d9d6cf;margin-right:4px;vertical-align:-1px"></i>${T("Bllokuar")}</p>`;
      };
      // Sot: marrjet, kthimet dhe makinat që janë jashtë tani (vetëm rezervimet e aprovuara).
      const td = todayS(), okb = db.bookings.filter(b => b.status === "approved");
      const pick = okb.filter(b => b.from === td), ret = okb.filter(b => b.to === td), out = okb.filter(b => b.from < td && b.to > td);
      const free = db.cars.filter(c => c.active && !okb.some(b => b.carId === c.id && overlaps(td, td, b.from, b.to)) && !db.blocks.some(x => x.carId === c.id && overlaps(td, td, x.from, x.to)));
      const waTo = b => "https://wa.me/" + waNumber(b.phone) + "?text=" + encodeURIComponent("Përshëndetje " + b.client + ", ju kujtojmë rezervimin tuaj për " + carName(b.carId) + " (" + nice(b.from) + " → " + nice(b.to) + "). — " + db.name);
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
        cal: `<h2>${T("Kalendari")} · 21 ${T("ditët e ardhshme")}</h2>${calendar()}`,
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
            + `<p class="hint">${T("Abonimi aktivizohet pasi të arrijë pagesa në bankë.")}</p>` : `<p class="hint">${T("Të dhënat e bankës nuk janë vendosur ende. Kontakto administratorin e platformës.")}</p>`}`; })(),
        link: `<h2>${T("Linku yt për bio")}</h2><input id="url" readonly value="${esc(location.origin + location.pathname + "?c=demo&demo=1")}"><button class="btn" id="copy">${T("Kopjo linkun")}</button><a class="btn alt" href="${withLang("?c=demo")}">${T("Hape faqen")}</a>
          <button type="button" class="btn alt" id="reset">${T("Rikthe të dhënat e demos")}</button>`
      }[page];
      app.innerHTML = hero(esc(db.name), T("Paneli i biznesit")) + `<main class="main booking"><div class="wrap">
        <nav class="jump">${PAGES.map(([id, t]) => `<button type="button" class="chip" data-go="${id}" aria-pressed="${id === page}">${T(t)}${id === "bk" && pend ? ` <b class="count">${pend}</b>` : ""}</button>`).join("")}</nav>
        <section class="card">${body}</section><p class="hint center">${T("Version demo: të dhënat ruhen vetëm në këtë shfletues.")}</p></div></main>`;

      const upd = (fn, msg) => { const d = load(); fn(d); save(d); render(); toast(T(msg || "U krye ✓")); };
      app.querySelectorAll("[data-go]").forEach(el => el.onclick = () => { page = el.dataset.go; sessionStorage.setItem("rent_page", page); render(); });
      app.querySelectorAll("button[data-ok]").forEach(el => el.onclick = () => upd(d => { d.bookings.find(b => b.id === el.dataset.ok).status = "approved"; }, "Rezervimi u aprovua ✓"));
      app.querySelectorAll("a[data-ok]").forEach(el => el.addEventListener("click", () => setTimeout(() => upd(d => { d.bookings.find(b => b.id === el.dataset.ok).status = "approved"; }, "Rezervimi u aprovua · po hapet WhatsApp"), 0)));
      app.querySelectorAll("[data-back]").forEach(el => el.onclick = () => upd(d => { const b = d.bookings.find(x => x.id === el.dataset.back); if (taken(d, b.carId, b.from, b.to, b.id)) return alert(T("Makina është zënë në ato data.")); b.status = "pending"; }, "Rezervimi u kthye në pritje."));
      app.querySelectorAll("[data-no]").forEach(el => el.onclick = () => confirm(T("Ta anuloj rezervimin?")) && upd(d => { d.bookings.find(b => b.id === el.dataset.no).status = "cancelled"; }, "Rezervimi u anulua."));
      app.querySelectorAll("[data-del]").forEach(el => el.onclick = () => confirm(T("Ta fshij?")) && upd(d => { d.bookings = d.bookings.filter(b => b.id !== el.dataset.del); }, "Rezervimi u fshi."));
      app.querySelectorAll("[data-price]").forEach(el => el.onchange = () => upd(d => { const v = +el.value; if (v > 0) d.cars.find(c => c.id === el.dataset.price).price = v; }, "Çmimi u ruajt ✓"));
      app.querySelectorAll("[data-toggle]").forEach(el => el.onclick = () => upd(d => { const c = d.cars.find(x => x.id === el.dataset.toggle); c.active = !c.active; }, "Makina u përditësua ✓"));
      app.querySelectorAll("[data-delcar]").forEach(el => el.onclick = () => confirm(T("Ta fshij makinën bashkë me rezervimet e saj?")) && upd(d => { const id = el.dataset.delcar; d.cars = d.cars.filter(c => c.id !== id); d.bookings = d.bookings.filter(b => b.carId !== id); d.blocks = d.blocks.filter(b => b.carId !== id); }, "Makina u fshi."));
      app.querySelectorAll("[data-delblk]").forEach(el => el.onclick = () => upd(d => { d.blocks = d.blocks.filter(b => b.id !== el.dataset.delblk); }, "Bllokimi u hoq."));
      app.querySelectorAll("[data-addph]").forEach(el => el.onchange = async () => {
        const id = el.dataset.addph, d = load(), c = d.cars.find(x => x.id === id); c.photos = c.photos || [];
        const files = [...el.files].filter(f => f.type.startsWith("image/")).slice(0, MAXPH - c.photos.length);
        if (!files.length) return; el.parentElement.firstChild.textContent = "...";
        for (const f of files) { try { c.photos.push(await shrink(f)); } catch (e) {} }
        if (!save(d)) { alert(T("Nuk ka vend të mjaftueshëm në shfletues. Provo më pak foto.")); }
        render();
      });
      app.querySelectorAll("[data-view]").forEach(el => el.onclick = () => { const [id, i] = el.dataset.view.split(":"); openViewer(load().cars.find(c => c.id === id).photos, +i); });
      app.querySelectorAll("[data-delph]").forEach(el => el.onclick = () => upd(d => { const [id, i] = el.dataset.delph.split(":"); d.cars.find(c => c.id === id).photos.splice(+i, 1); }));
      app.querySelectorAll("[data-cover]").forEach(el => el.onclick = () => upd(d => { const [id, i] = el.dataset.cover.split(":"); const ph = d.cars.find(c => c.id === id).photos; ph.unshift(ph.splice(+i, 1)[0]); }));
      if ($("cph")) $("cph").onchange = () => { const n = Math.min($("cph").files.length, MAXPH); $("cphn").textContent = n ? "📷 " + n + " " + T("foto të zgjedhura") + ($("cph").files.length > MAXPH ? " · " + T("Maksimumi: 10 foto") : "") : ""; };
      if ($("addcar")) $("addcar").onsubmit = async e => { e.preventDefault(); const p = +$("cp").value; if (!(p > 0) || $("cn").value.trim().length < 2) return;
        const photos = []; for (const f of [...$("cph").files].filter(f => f.type.startsWith("image/")).slice(0, MAXPH)) { try { photos.push(await shrink(f)); } catch (x) {} }
        const d = load(); d.cars.push({ id: uid(), name: $("cn").value.trim(), year: +$("cy").value || 2022, seats: +$("cs").value || 5, gear: $("cg").value, fuel: $("cf").value, price: p, body: $("cb").value, color: "#8b919c", active: true, photos });
        if (!save(d)) return alert(T("Nuk ka vend të mjaftueshëm në shfletues. Provo më pak foto."));
        render(); toast(T("Makina u shtua ✓")); };
      if ($("addblk")) $("addblk").onsubmit = e => { e.preventDefault(); const f = $("bf").value, t = $("bt").value; if (!f || !t || f > t) return alert(T("Kthimi duhet të jetë pas marrjes."));
        upd(d => { if (d.bookings.some(b => b.carId === $("bc").value && b.status !== "cancelled" && overlaps(f, t, b.from, b.to))) return alert(T("Ka rezervim në ato data. Anulo atë së pari.")); d.blocks.push({ id: uid(), carId: $("bc").value, from: f, to: t, note: $("bn").value.trim() }); }, "Datat u bllokuan ✓"); };
      app.querySelectorAll("[data-copy]").forEach(el => el.onclick = () => { try { navigator.clipboard.writeText(el.dataset.copy); } catch (e) {} toast(T("U kopjua ✓")); });
      if ($("copy")) $("copy").onclick = () => { $("url").select(); try { navigator.clipboard.writeText($("url").value); } catch (e) { document.execCommand("copy"); } $("copy").textContent = T("U kopjua ✓"); };
      if ($("reset")) $("reset").onclick = () => confirm(T("Ta rikthej demon?")) && (save(seed()), render());
    };
    render();
  }

  /* ---------- Faqja kryesore ---------- */
  function home() {
    app.innerHTML = `<header class="hero hero--page"><div class="wrap"><div class="top"><a class="top-login" href="${withLang("?panel&demo=1")}">${T("Kyçu / Regjistrohu")}</a></div><div class="avatar" aria-hidden="true">R</div><h1>Rent a Car</h1><p>${T("Linku yt i rezervimeve për bio. Rezervim me datë, pa telefonata.")}</p></div></header>
      <main class="main"><div class="wrap">
      <section class="card home-cta"><a class="btn" href="${withLang("?c=demo&demo=1")}">${T("Shih si e sheh klienti")}</a><a class="btn alt" href="${withLang("?panel&demo=1")}">${T("Shih çka shihni vetëm ju dhe stafi")}</a></section>
      <section class="card"><h2>${T("Si funksionon")}</h2>
        <div class="row" style="cursor:default"><span><b>1 · ${T("Shton makinat")}</b><small>${T("Foto (deri 10), çmimi për ditë, kasa dhe karburanti.")}</small></span></div>
        <div class="row" style="cursor:default"><span><b>2 · ${T("Klienti zgjedh datat")}</b><small>${T("Marrja dhe kthimi. Çmimi total llogaritet vetë dhe makina nuk rezervohet dy herë.")}</small></span></div>
        <div class="row" style="cursor:default"><span><b>3 · ${T("Ti aprovon me WhatsApp")}</b><small>${T("Çdo kërkesë vjen \"Në pritje\"; e aprovon me një klik.")}</small></span></div></section>
      <p class="hint center">${T("Version demo: të dhënat ruhen vetëm në këtë shfletues.")}</p></div></main>`;
  }
  if (qs.has("panel")) panel(); else if (qs.get("c")) client(); else home();
})();
