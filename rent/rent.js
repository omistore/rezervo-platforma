// Moduli "Rent a car": rezervim me ditë (marrje → kthim) për makina.
// Faqet: (pa parametra) kryesorja · ?c=emri-i-biznesit klienti · ?panel regjistrimi, hyrja dhe paneli i biznesit.
// Rezervimet janë me DATË (marrje → kthim), jo me orë. Të dhënat ruhen në Supabase (shih migration_rent.sql).
(function () {
  const qs = new URLSearchParams(location.search);
  const { lang } = window.I18N;
  // Lloji i biznesit: "car" (makina) ose "stay" (vila dhe apartamente me qira ditore). Bizneset ekzistuese janë "car" dhe nuk ndryshojnë.
  let KIND = "car";
  const stay = () => KIND === "stay";
  // Për "stay", fjalët e makinave zëvendësohen me variantet e akomodimit (përkthimet janë te i18n.js).
  const STAY = {
    "Rezervo makinën në 3 hapa": "Rezervo qëndrimin në 3 hapa", "Cilën makinë dëshironi?": "Cilën vilë ose apartament dëshironi?",
    "Kur e merrni dhe kur e ktheni?": "Kur mbërrini dhe kur largoheni?", "Marrja": "Check-in", "Kthimi": "Check-out",
    "Marrja (check-in) nga ora": "Check-in nga ora", "Kthimi (check-out) deri në orën": "Check-out deri në orën",
    "Nuk ka makina të lira për momentin.": "Nuk ka akomodime të lira për momentin.", "Datat e zëna për këtë makinë": "Datat e zëna për këtë akomodim",
    "Zgjidh makinën": "Zgjidh akomodimin", "Kthimi duhet të jetë pas marrjes.": "Check-out duhet të jetë pas check-in.",
    "Makina nuk është e lirë në këto data. Provo data të tjera.": "Akomodimi nuk është i lirë në këto data. Provo data të tjera.",
    "Makina nuk është e lirë në këto data.": "Akomodimi nuk është i lirë në këto data.", "Makina nuk ekziston.": "Akomodimi nuk ekziston.",
    "Çmimi për ditë": "Çmimi për natë", "Makinat": "Akomodimet", "Servis ose ditë kur makina nuk jepet": "Pastrim ose ditë kur akomodimi nuk jepet",
    "Marrje sot": "Mbërritje sot", "Kthime sot": "Largime sot", "Makina jashtë": "Të zëna sonte", "Marrjet e sotme": "Mbërrijnë sot",
    "Kthimet e sotme": "Largohen sot", "Jashtë tani": "Qëndrojnë tani", "Marrje": "Mbërritje", "Kthim": "Largim", "Jashtë": "Qëndron",
    "Prek një datë për të parë makinat e rezervuara.": "Prek një datë për të parë akomodimet e rezervuara.",
    "Asnjë makinë e rezervuar këtë ditë.": "Asnjë akomodim i rezervuar këtë ditë.", "Shto makinë": "Shto akomodim", "Shto makinën": "Shto akomodimin",
    "Shto foto të makinës": "Shto foto të akomodimit", "Ndrysho makinën": "Ndrysho akomodimin", "Modeli (p.sh. Audi A4)": "Emri (p.sh. Vila Panorama)",
    "Vende": "Persona", "vende": "persona", "Ta fshij makinën bashkë me rezervimet e saj?": "Ta fshij akomodimin bashkë me rezervimet e tij?",
    "A ke nevojë për pushim? Blloko rezervimet për të gjitha makinat": "A ke nevojë për pushim? Blloko rezervimet për të gjitha akomodimet",
    "Klientët nuk mund ta rezervojnë makinën menjëherë para ose pas një rezervimi; makina lirohet pas pauzës.": "Klientët nuk mund ta rezervojnë akomodimin menjëherë para ose pas një qëndrimi; akomodimi lirohet pas pauzës.",
    "P.sh. për servis ose pushim. Klientët nuk mund ta rezervojnë makinën në ato ditë.": "P.sh. për pastrim ose riparim. Klientët nuk mund ta rezervojnë akomodimin në ato ditë.",
    "Check-in dhe check-out (marrja dhe kthimi)": "Check-in dhe check-out", "Ora e marrjes (check-in)": "Ora e check-in", "Ora e kthimit (check-out)": "Ora e check-out",
    "Makina u përditësua ✓": "Akomodimi u përditësua ✓", "Makina u ruajt ✓": "Akomodimi u ruajt ✓", "Makina u shtua ✓": "Akomodimi u shtua ✓", "Makina u fshi.": "Akomodimi u fshi."
  };
  const T = s => window.I18N.T(KIND === "stay" && STAY[s] ? STAY[s] : s);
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
  // Akomodimet ruhen si "netët e zëna" (nata e parë → nata e fundit); dita e check-out = nata e fundit + 1. Te makinat këto nuk ndryshojnë asgjë.
  const endD = s => stay() ? addDays(s, 1) : s;
  const lastOf = z => stay() ? addDays(z, -1) : z;
  const U = () => stay() ? T("netë") : T("ditë");   // për numrin: "2 netë" / "3 ditë"
  const P = () => stay() ? T("natë") : T("ditë");   // për çmimin: "/natë" / "/ditë"
  const isStay = c => c && (c.body === "villa" || c.body === "apartment" || c.body === "house");
  const STAYTYPE = { villa: "Vilë", apartment: "Apartament", house: "Shtëpi" };
  const MONTHS = ["janar", "shkurt", "mars", "prill", "maj", "qershor", "korrik", "gusht", "shtator", "tetor", "nëntor", "dhjetor"];
  const WD = ["e diel", "e hënë", "e martë", "e mërkurë", "e enjte", "e premte", "e shtunë"];
  const nice = s => { const d = new Date(s + "T12:00:00"); return `${WD[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  const short = s => { const d = new Date(s + "T12:00:00"); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; };
  const EUR = "€";
  const igUser = v => { v = String(v || "").trim(); const m = v.match(/instagram\.com\/([A-Za-z0-9._]{1,30})/i); if (m) v = m[1]; v = v.replace(/^@/, ""); return /^[A-Za-z0-9._]{1,30}$/.test(v) ? v : ""; };
  const MAPS = /^https:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/|share\.google\/|maps\.google\.com\/|(www\.)?google\.com\/maps)/;
  const mapsLink = v => { const u = (String(v || "").match(/https:\/\/\S+/) || [""])[0]; return MAPS.test(u) ? u : ""; };
  const FLAGS = {
    sq: `<img src="../albania.jpg" alt="">`,
    en: `<svg viewBox="0 0 60 40" aria-hidden="true" focusable="false"><rect width="60" height="40" fill="#012169"/><path d="M0 0l60 40M60 0L0 40" stroke="#fff" stroke-width="10"/><path d="M0 0l60 40M60 0L0 40" stroke="#c8102e" stroke-width="4"/><path d="M30 0v40M0 20h60" stroke="#fff" stroke-width="14"/><path d="M30 0v40M0 20h60" stroke="#c8102e" stroke-width="7"/></svg>`,
    tr: `<img src="../tukr.jpg" alt="">`,
    de: `<svg viewBox="0 0 60 40" aria-hidden="true" focusable="false"><rect width="60" height="13.34" fill="#000"/><rect y="13.33" width="60" height="13.34" fill="#dd0000"/><rect y="26.66" width="60" height="13.34" fill="#ffce00"/></svg>`
  };
  const langs = () => `<div class="lang-switch">
    <button type="button" class="lang-toggle" data-lang-toggle aria-label="${T("Ndrysho gjuhën")}" title="${T("Ndrysho gjuhën")}" aria-expanded="false"><span class="menu-lines" aria-hidden="true"><i></i><i></i><i></i></span></button>
    <nav class="lang-menu" aria-label="${T("Zgjidh gjuhën")}" hidden>${[["sq", "Shqip"], ["en", "English"], ["tr", "Türkçe"], ["de", "Deutsch"]].map(([k, name]) => `<button type="button" data-lang="${k}" lang="${k}" aria-label="${name}" title="${name}" aria-pressed="${k === lang}"><span class="flag-icon">${FLAGS[k]}</span></button>`).join("")}</nav></div>`;
  document.documentElement.lang = lang;
  app.addEventListener("click", e => {
    const toggle = e.target.closest("[data-lang-toggle]");
    if (toggle) { const menu = toggle.parentElement.querySelector(".lang-menu"), open = toggle.getAttribute("aria-expanded") !== "true"; toggle.setAttribute("aria-expanded", String(open)); menu.hidden = !open; return; }
    const language = e.target.closest("[data-lang]");
    if (language) { window.I18N.set(language.dataset.lang); return; }
    app.querySelectorAll("[data-lang-toggle][aria-expanded=true]").forEach(b => { b.setAttribute("aria-expanded", "false"); b.parentElement.querySelector(".lang-menu").hidden = true; });
  });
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
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      for (const q of [0.6, 0.48, 0.36, 0.25]) { const u = c.toDataURL("image/jpeg", q); if (u.length <= 108000) return res(u); } rej(new Error("foto")); };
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
  // Ilustrim i thjeshtë për akomodime pa foto: vilë, apartament ose shtëpi.
  const stayArt = c => { const id = "s" + String(c.id).replace(/\W/g, "");
    const body = c.body === "apartment"
      ? `<rect x="62" y="12" width="76" height="62" rx="3" fill="url(#${id}c)"/>${[0, 1, 2].map(r => [0, 1, 2].map(k => `<rect x="${70 + k * 22}" y="${20 + r * 18}" width="14" height="11" rx="1.5" fill="#0f1114" opacity=".85"/>`).join("")).join("")}<rect x="92" y="62" width="16" height="12" fill="#0f1114" opacity=".85"/>`
      : `<path d="M54 40 L100 10 L146 40 Z" fill="#23262c"/><rect x="62" y="38" width="76" height="36" fill="url(#${id}c)"/><rect x="92" y="52" width="16" height="22" fill="#0f1114" opacity=".85"/><rect x="70" y="46" width="14" height="12" fill="#0f1114" opacity=".85"/><rect x="116" y="46" width="14" height="12" fill="#0f1114" opacity=".85"/>${c.body === "villa" ? `<rect x="20" y="70" width="38" height="8" rx="4" fill="#3b82f6" opacity=".7"/>` : ""}`;
    return `<svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><defs><radialGradient id="${id}b" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#363b45"/><stop offset="1" stop-color="#14161a"/></radialGradient><linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8b919c"/><stop offset="1" stop-color="#23262c"/></linearGradient></defs>
      <rect width="200" height="100" fill="url(#${id}b)"/><ellipse cx="100" cy="80" rx="88" ry="6" fill="#000" opacity=".45"/><g transform="translate(0 6)">${body}</g></svg>`; };
  const art = c => isStay(c) ? stayArt(c) : carArt(c);
  const specs = c => isStay(c) ? esc([T(STAYTYPE[c.body] || "Akomodim"), c.rooms + " " + T("dhoma"), c.beds + " " + T("shtretër"), c.seats + " " + T("persona")].join(" · "))
    : `${esc(c.year)} · ${esc(c.seats)} ${T("vende")} · ${esc(T(c.gear))} · ${esc(T(c.fuel))}`;
  const specsShort = c => isStay(c) ? esc(T(STAYTYPE[c.body] || "Akomodim") + " · " + c.rooms + " " + T("dhoma")) : `${esc(T(c.gear))} · ${esc(T(c.fuel))}`;
  // Korniza 3:2. Vendosja ruhet në fund të fotos si #f=x,y,gjerësia (në të mijtat e kornizës); fotoja origjinale nuk pritet.
  const FR = 1.5, frameOf = p => { const m = /#f=(-?\d{1,5}),(-?\d{1,5}),(\d{1,5})$/.exec(p || ""); return m ? m.slice(1).map(Number) : null; };
  const srcOf = p => String(p || "").split("#")[0];
  const frameCss = f => f ? `position:absolute;left:${f[0] / 10}%;top:${f[1] / 10}%;width:${f[2] / 10}%;height:auto;max-width:none` : "";
  const framed = (p, alt = "", attrs = "") => `<span class="fr" ${attrs}><img src="${esc(srcOf(p))}" alt="${esc(alt)}" draggable="false" style="${frameCss(frameOf(p))}"></span>`;
  const nPhotos = c => Math.max(+c.nphotos || 0, (c.photos || []).length);
  const carIco = c => `<i class="ico car-ico">${c.photos && c.photos[0] ? framed(c.photos[0]) + (nPhotos(c) > 1 ? `<em>${nPhotos(c)}</em>` : "") : art(c)}</i>`;
  // Shikuesi i fotove: hapet me klik, rrëshqitet, mbyllet me ×, Esc ose klik në sfond.
  // more: ngarkon fotot e tjera pasi hapet e para.
  function openViewer(photos, start, more) {
    const before = document.activeElement, ov = document.createElement("div"); ov.className = "rent-viewer"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", T("Foto"));
    ov.innerHTML = `<button type="button" class="rv-x" aria-label="${T("Mbyll")}">×</button><div class="rv-count"></div><button type="button" class="rv-nav rv-prev" aria-label="${T("Hapi paraprak")}">‹</button><button type="button" class="rv-nav rv-next" aria-label="${T("Hapi tjetër")}">›</button><div class="rv-strip"></div>`;
    document.body.appendChild(ov); document.body.style.overflow = "hidden";
    const strip = ov.querySelector(".rv-strip"), count = ov.querySelector(".rv-count");
    const slide = p => `<div class="rv-slide"><img src="${esc(srcOf(p))}" alt="" draggable="false"></div>`;
    strip.innerHTML = photos.map(slide).join("");
    const idx = () => Math.round(strip.scrollLeft / (strip.clientWidth || 1));
    const upd = () => { count.textContent = photos.length > 1 ? (idx() + 1) + " / " + photos.length : ""; ov.querySelector(".rv-prev").hidden = idx() === 0; ov.querySelector(".rv-next").hidden = idx() >= photos.length - 1; };
    const go = i => strip.scrollTo({ left: Math.max(0, Math.min(i, photos.length - 1)) * strip.clientWidth, behavior: "smooth" });
    const close = () => { ov.remove(); document.body.style.overflow = ""; document.removeEventListener("keydown", key); if (before && before.isConnected) before.focus({ preventScroll: true }); };
    const key = e => { if (e.key === "Escape") close(); else if (e.key === "ArrowRight") go(idx() + 1); else if (e.key === "ArrowLeft") go(idx() - 1); };
    document.addEventListener("keydown", key);
    ov.querySelector(".rv-x").onclick = close;
    ov.querySelector(".rv-prev").onclick = () => go(idx() - 1);
    ov.querySelector(".rv-next").onclick = () => go(idx() + 1);
    // Në kompjuter fotoja tërhiqet me maus; në telefon rrëshqitja është e vetë shfletuesit.
    let x0 = null, moved = 0;
    strip.addEventListener("pointerdown", e => { moved = 0; if (e.pointerType === "mouse" && e.button === 0) x0 = e.clientX; });
    ov.addEventListener("pointermove", e => { if (x0 !== null) moved = e.clientX - x0; });
    ov.addEventListener("pointerup", () => { if (x0 !== null && Math.abs(moved) > 40) go(idx() + (moved < 0 ? 1 : -1)); x0 = null; });
    ov.addEventListener("click", e => { if (e.target.classList.contains("rv-slide") && Math.abs(moved) < 10) close(); });
    strip.addEventListener("scroll", upd);
    strip.scrollLeft = start * strip.clientWidth; upd(); ov.querySelector(".rv-x").focus({ preventScroll: true });
    if (more) more().then(all => { if (!ov.isConnected || !all || all.length <= photos.length) return; strip.insertAdjacentHTML("beforeend", all.slice(photos.length).map(slide).join("")); photos = all; upd(); }).catch(() => {});
  }
  // Vendosja e fotos në kornizë: tërhiqe, zmadhoje me dy gishta, rrotë ose rrëshqitës. Kthen foton me vendosjen ose null.
  const openFramer = photo => new Promise(resolve => {
    const ov = document.createElement("div"); ov.className = "framer"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", T("Rregullo foton"));
    ov.innerHTML = `<div class="framer-in"><h3>${T("Rregullo foton")}</h3><p>${T("Tërhiqe foton brenda kornizës. Kështu e sheh klienti.")}</p>
      <div class="fr framer-box" tabindex="0"><img src="${esc(srcOf(photo))}" alt="" draggable="false"></div>
      <label class="framer-zoom"><span>−</span><input type="range" min="0" max="100" step="0.5" aria-label="${T("Zmadho")}"><span>+</span></label>
      <div class="two"><button type="button" class="chip" data-fit>${T("Shfaqe të gjithën")}</button><button type="button" class="chip" data-fill>${T("Mbushe kornizën")}</button></div>
      <div class="two"><button type="button" class="btn alt" data-x>${T("Anulo")}</button><button type="button" class="btn" data-ok>${T("Ruaj")}</button></div></div>`;
    document.body.appendChild(ov); document.body.style.overflow = "hidden";
    const $$ = q => ov.querySelector(q), box = $$(".framer-box"), im = $$("img"), zoom = $$("input");
    // w = gjerësia, h = lartësia (si pjesë e kornizës), x,y = këndi lart majtas.
    let k = 1, wFit = 1, wFill = 1, wMax = 4, x = 0, y = 0, w = 1; const pts = new Map(); let last = null;
    const lim = (v, size) => size >= 1 ? Math.min(0, Math.max(1 - size, v)) : Math.min(1 - size, Math.max(0, v));
    const paint = () => { x = lim(x, w); y = lim(y, w * k); im.style.cssText = frameCss([x * 1000, y * 1000, w * 1000]); zoom.value = Math.log(w / wFit) / Math.log(wMax / wFit) * 100; };
    const scale = (nw, cx = .5, cy = .5) => { nw = Math.min(wMax, Math.max(wFit, nw)); const r = nw / w; x = cx - (cx - x) * r; y = cy - (cy - y) * r; w = nw; paint(); };
    const center = nw => { w = nw; x = (1 - w) / 2; y = (1 - w * k) * (w * k > 1 ? .75 : .5); paint(); };
    const init = () => { k = im.naturalHeight / im.naturalWidth * FR; wFit = Math.min(1, 1 / k); wFill = Math.max(1, 1 / k); wMax = wFill * 4;
      const f = frameOf(photo); if (f) { x = f[0] / 1000; y = f[1] / 1000; w = Math.min(wMax, Math.max(wFit, f[2] / 1000)); paint(); } else center(wFill); };
    if (im.complete && im.naturalWidth) init(); else im.onload = init;
    const at = () => { const a = [...pts.values()], r = box.getBoundingClientRect(), cx = a.reduce((t, p) => t + p[0], 0) / a.length, cy = a.reduce((t, p) => t + p[1], 0) / a.length;
      return { n: a.length, cx: (cx - r.left) / r.width, cy: (cy - r.top) / r.height, d: a.length > 1 ? Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) : 0 }; };
    box.onpointerdown = e => { e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch (x) {} pts.set(e.pointerId, [e.clientX, e.clientY]); last = at(); };
    box.onpointermove = e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); const n = at(); if (last && last.n === n.n) { x += n.cx - last.cx; y += n.cy - last.cy; if (n.d && last.d) scale(w * n.d / last.d, n.cx, n.cy); else paint(); } last = n; };
    box.onpointerup = box.onpointercancel = e => { pts.delete(e.pointerId); last = pts.size ? at() : null; };
    box.addEventListener("wheel", e => { e.preventDefault(); const r = box.getBoundingClientRect(); scale(w * Math.exp(-e.deltaY / 500), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }, { passive: false });
    zoom.oninput = () => scale(wFit * Math.pow(wMax / wFit, zoom.value / 100));
    box.onkeydown = e => { const d = { ArrowLeft: [-.02, 0], ArrowRight: [.02, 0], ArrowUp: [0, -.02], ArrowDown: [0, .02] }[e.key]; if (d) { e.preventDefault(); x += d[0]; y += d[1]; paint(); } };
    const end = v => { ov.remove(); document.body.style.overflow = ""; document.removeEventListener("keydown", key); resolve(v); };
    const key = e => { if (e.key === "Escape") end(null); };
    document.addEventListener("keydown", key);
    $$("[data-fit]").onclick = () => center(wFit); $$("[data-fill]").onclick = () => center(wFill);
    $$("[data-x]").onclick = () => end(null);
    $$("[data-ok]").onclick = () => end(srcOf(photo) + "#f=" + [x, y, w].map(v => Math.round(v * 1000)).join(","));
  });
  // Disponueshmëria: makina është e zënë nëse një rezervim aktiv ose bllokim përputhet me ditët.
  const overlaps = (a1, a2, b1, b2) => a1 <= b2 && a2 >= b1;
  const taken = (db, carId, from, to, ignoreId) =>
    db.bookings.some(b => b.carId === carId && (!ignoreId || b.id !== ignoreId) && b.status !== "cancelled" && overlaps(from, to, b.from, b.to)) ||
    db.blocks.some(b => b.carId === carId && overlaps(from, to, b.from, b.to));
  const waNumber = p => { let d = String(p || "").replace(/\D/g, ""); if (d.startsWith("00")) d = d.slice(2); else if (d.startsWith("0")) d = "383" + d.slice(1); else if (d.length <= 9) d = "383" + d; return d; };
  const STATUS = { pending: "Në pritje", approved: "Aprovuar", cancelled: "Anuluar" };

  const hero = (title, sub) => `<header class="hero hero--booking"><div class="wrap"><div class="top"><a class="brand" href="${withLang("?c=" + (CUR_SLUG || ""))}">Rezervo Online</a>${langs()}</div>${CUR_PHOTO ? `<img class="avatar" src="${esc(CUR_PHOTO)}" alt="">` : `<div class="avatar" aria-hidden="true">${esc(([...(CUR_NAME || "R")][0] || "R").toUpperCase())}</div>`}<h1>${title}</h1><p>${sub}</p></div></header>`;
  const carRow = (c, pressed) => `<button type="button" class="row" data-car="${esc(c.id)}" aria-pressed="${pressed}">${carIco(c)}<span><b>${esc(c.name)}</b><small class="service-desc">${specs(c)}</small>${c.description ? `<small class="service-description">${esc(c.description)}</small>` : ""}</span><span class="p">${+c.price}${EUR}<small>/${P()}</small></span></button>`;

  /* ---------- Faqja e klientit ---------- */
  async function client() {
    const slug = qs.get("c"); CUR_SLUG = slug;
    app.innerHTML = hero(T("Po ngarkohet..."), "");
    let biz; try { biz = await api("rent_get_business", { p_slug: slug }); } catch (e) { app.innerHTML = hero("Rent a Car", esc(T(e.message))); return; }
    KIND = biz.kind === "stay" ? "stay" : "car";
    const toBusy = b => b.busy.map(x => ({ carId: x.carId, from: x.from, to: x.to, status: "approved" }));
    CUR_PHOTO = biz.photo || null; CUR_NAME = biz.name;
    document.documentElement.dataset.rtheme = biz.theme || "green";
    const db = { name: biz.name, closed: biz.closed || [], pickup: biz.pickup, ret: biz.ret, cars: biz.cars.map(c => ({ ...c, price: +c.price, active: true, photos: c.photos || [] })), bookings: toBusy(biz), blocks: [] };
    if (!biz.active) { app.innerHTML = hero(esc(db.name), T("Rezervimet online nuk janë aktive për momentin.")); return; }
    const cars = db.cars.filter(c => c.active);
    let carId = null, from = todayS(), to = addDays(todayS(), 2), done = null;
    const car = () => cars.find(c => c.id === carId);
    const allPhotos = async c => { if (!c.full && c.nphotos > 1) { const all = await api("rent_car_photos", { p_slug: slug, p_car: c.id }); if (Array.isArray(all) && all.length) { c.photos = all; c.full = true; } } return c.photos; };
    const ensureGal = async id => { const c = cars.find(x => x.id === id); if (!c || c.full || !(c.nphotos > 1)) return;
      try { await allPhotos(c); if (carId === id) draw(); } catch (e) {} };

    app.innerHTML = hero(esc(db.name), T("Rezervo makinën në 3 hapa")) + `<main class="main booking"><div class="wrap">
      ${igUser(biz.instagram) ? `<a class="addr ig" target="_blank" rel="noopener" href="https://www.instagram.com/${esc(igUser(biz.instagram))}/" title="${T("Hap profilin e biznesit në Instagram")}">📷 @${esc(igUser(biz.instagram))} · ${T("Shiko në Instagram")}</a>` : ""}
      ${biz.address || mapsLink(biz.maps) ? `<a class="addr" target="_blank" rel="noopener" href="${esc(mapsLink(biz.maps) || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(biz.address))}">📍 ${esc(biz.address || T("Hape në Google Maps"))}</a>` : ""}
      <div class="booking-grid">
      <section class="card" id="c1"><h2><span>1</span>${T("Cilën makinë dëshironi?")}</h2><div id="cars"></div><div id="gal"></div></section>
      <section class="card off" id="c2"><h2><span>2</span>${T("Kur e merrni dhe kur e ktheni?")}</h2><div class="body">
        <div class="two"><label class="dur-field">${T("Marrja")}<input id="rf" type="date" min="${todayS()}"></label><label class="dur-field">${T("Kthimi")}<input id="rt" type="date" min="${todayS()}"></label></div>
        <div class="hint">🕐 ${T("Marrja (check-in) nga ora")} <b>${hm(db.pickup)}</b> · ${T("Kthimi (check-out) deri në orën")} <b>${hm(db.ret)}</b></div><div class="hint" id="avail" aria-live="polite"></div><div class="hint" id="busy"></div></div></section>
      <form class="card off" id="c3" novalidate><h2><span>3</span>${T("Emri dhe telefoni")}</h2><div class="body">
        <input id="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px">
        <input id="nm" autocomplete="name" placeholder="${T("Emri yt")}" maxlength="40">
        <input id="ph" type="tel" autocomplete="tel" placeholder="${T("Numri yt (WhatsApp)")} +383 44 123 456" maxlength="20">
        <input id="ig" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${T("Instagram (opsionale)")} @emri" maxlength="40">
        <div class="hint">${T("Biznesi do ta konfirmojë rezervimin.")}</div><div class="err" id="err"></div></div></form>
      </div></div></main>
      <div class="bar"><div class="wrap"><div id="sum" aria-live="polite"></div><button type="button" class="btn alt" id="back" hidden>← ${T("Kthehu")}</button><button type="button" class="btn" id="go"></button></div></div>`;
    $("rf").value = from; $("rt").value = to;
    let view = 1; // hapi aktual: 1 makina, 2 datat, 3 emri
    const closedHit = (a, b) => (db.closed || []).some(r => overlaps(a, b, r.from, r.to));

    const cnt = (a, z) => a && z && a <= lastOf(z) ? daysBetween(a, lastOf(z)) : 0;   // ditë (makina) ose net (akomodime)
    const ok = () => carId && from && to && from <= lastOf(to) && from >= todayS() && !closedHit(from, lastOf(to)) && !taken(db, carId, from, lastOf(to));
    function draw() {
      $("cars").innerHTML = cars.map(c => carRow(c, c.id === carId)).join("") || `<p class="hint">${T("Nuk ka makina të lira për momentin.")}</p>`;
      document.querySelectorAll("[data-car] .car-ico .fr").forEach(fr => { fr.title = T("Prek foton për ta zmadhuar"); fr.onclick = e => { e.stopPropagation(); const c = cars.find(x => x.id === fr.closest("[data-car]").dataset.car); openViewer(c.photos, 0, () => allPhotos(c)); }; });
      document.querySelectorAll("[data-car]").forEach(el => el.onclick = () => { carId = el.dataset.car; $("c2").classList.remove("off"); $("c3").classList.remove("off"); draw(); ensureGal(carId); });
      const gc = car();
      $("gal").innerHTML = gc && !(gc.photos && gc.photos.length) ? `<div class="rent-gal rent-art">${art(gc)}</div>` : gc && gc.photos && gc.photos.length ? `<div class="rent-gal">${gc.photos.map((p, i) => framed(p, gc.name, `data-i="${i}"`)).join("")}</div><p class="hint center">${T("Prek foton për ta zmadhuar")}${gc.photos.length > 1 ? " · " + gc.photos.length + " " + T("foto") : ""}</p>` : "";
      $("gal").querySelectorAll(".fr").forEach(fr => fr.onclick = () => openViewer(gc.photos, +fr.dataset.i, () => allPhotos(gc)));
      const c = car(), n = cnt(from, to);
      $("busy").innerHTML = c ? (() => {
        const list = db.bookings.filter(b => b.carId === c.id && b.status !== "cancelled" && b.to >= todayS()).map(b => [b.from, b.to])
          .concat(db.blocks.filter(b => b.carId === c.id && b.to >= todayS()).map(b => [b.from, b.to])).sort();
        return list.length ? T("Datat e zëna për këtë makinë") + ": " + list.map(([a, z]) => `<b>${short(a)}–${short(endD(z))}</b>`).join(", ") : "";
      })() : "";
      $("avail").innerHTML = !c ? T("Zgjidh makinën") : n < 1 ? `<span class="err">${T("Kthimi duhet të jetë pas marrjes.")}</span>` : closedHit(from, lastOf(to)) ? `<span class="err">${T("Biznesi është në pushim në këto data.")}</span>` : taken(db, c.id, from, lastOf(to)) ? `<span class="err">${T("Makina nuk është e lirë në këto data. Provo data të tjera.")}</span>` : `✓ ${T("E lirë")} · ${n} ${U()} × ${+c.price}${EUR} = <b>${n * c.price}${EUR}</b>`;
      $("sum").innerHTML = c ? `<b>${esc(c.name)}${n > 0 && ok() ? " · " + n * c.price + EUR : ""}</b><span class="when">${short(from)} → ${short(to)}</span>` : `<b>${T("Zgjidh makinën")}</b>`;
      $("c2").classList.toggle("off", !carId); $("c3").classList.toggle("off", !ok());
      $("go").disabled = view === 1 ? !carId : !ok();
      $("go").innerHTML = view < 3 ? `${T("Vazhdo")} <span aria-hidden="true">→</span>` : `${T("Rezervo")} <span aria-hidden="true">→</span>`;
      $("back").hidden = view === 1;
      app.querySelector(".bar").classList.toggle("ready", !!ok());
    }
    const stepEl = () => $(["c1", "c2", "c3"][view - 1]);
    const goStep = n => { view = n; draw(); const el = stepEl(); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); };
    $("back").onclick = () => goStep(Math.max(1, view - 1));
    $("go").onclick = () => { if (view < 3) goStep(view + 1); else $("c3").requestSubmit(); };
    $("c3").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); $("c3").requestSubmit(); } });
    const minTo = () => stay() ? addDays(from, 1) : from;
    $("rt").min = stay() ? addDays(todayS(), 1) : todayS();
    $("rf").onchange = () => { from = $("rf").value; if (to < minTo()) { to = minTo(); $("rt").value = to; } draw(); };
    $("rt").onchange = () => { to = $("rt").value; draw(); };
    let sending = false;
    $("c3").onsubmit = async e => {
      e.preventDefault(); if (sending) return;
      const nm = $("nm").value.trim(), ph = $("ph").value.trim();
      if (nm.length < 2) { $("err").textContent = T("Shkruaj emrin."); return; }
      if (ph.replace(/\D/g, "").length < 8) { $("err").textContent = T("Shkruaj një numër telefoni të vlefshëm."); return; }
      if (!/^(\+|00)\s*[1-9]/.test(ph)) { $("err").textContent = T("Shto hyrjen e shtetit para numrit, p.sh. +383, +355 ose +386."); $("ph").focus(); return; }
      const igRaw = $("ig").value.trim(), igv = igUser(igRaw);
      if (igRaw && !igv) { $("err").textContent = T("Instagram nuk është i saktë."); $("ig").focus(); return; }
      if (!carId || $("hp").value) return;
      sending = true; $("go").disabled = true; $("err").textContent = "";
      try { await api("rent_book", { p_slug: slug, p_car: carId, p_from: from, p_to: lastOf(to), p_name: nm, p_phone: ph, ...(igv ? { p_instagram: igv } : {}) }); done = { car: car(), from, to, nm }; finish(); }
      catch (x) { sending = false; $("err").textContent = T(x.message);
        try { db.bookings = toBusy(await api("rent_get_business", { p_slug: slug })); } catch (y) {}
        draw(); }
    };
    function finish() {
      const n = cnt(done.from, done.to);
      app.innerHTML = hero(T("U dërgua ✓"), esc(db.name)) + `<main class="main booking"><div class="wrap"><section class="card center"><h2 class="mid">${esc(done.car.name)}</h2>
        <p>${esc(nice(done.from))} → ${esc(nice(done.to))}</p><p class="hint">🕐 ${T("Marrja (check-in) nga ora")} <b>${hm(db.pickup)}</b> · ${T("Kthimi (check-out) deri në orën")} <b>${hm(db.ret)}</b></p><p><b>${n} ${U()} · ${n * done.car.price}${EUR}</b></p>
        <p>${T("Mezi presim t'ju takojmë")}, ${esc(done.nm)}!</p><p class="hint">${T("Biznesi do ta konfirmojë rezervimin.")}</p>
        <a class="btn alt" href="${withLang("?c=" + (CUR_SLUG || ""))}">${T("Rezervim tjetër")}</a></section></div></main>`;
    }
    draw();
  }

  /* ---------- Regjistrimi dhe hyrja ---------- */
  function auth(msg, mode) {
    mode = mode || "login"; const reg = mode === "reg";
    app.innerHTML = hero(T("Rent a Car dhe qira ditore"), T("Paneli i biznesit")) + `<main class="main"><div class="wrap">
      <nav class="jump"><button type="button" class="chip" data-m="login" aria-pressed="${!reg}">${T("Kyçu")}</button><button type="button" class="chip" data-m="reg" aria-pressed="${reg}">${T("Regjistrohu")}</button></nav>
      <form class="card" id="af" novalidate>
        ${reg ? `<input id="an" placeholder="${T("Emri i kompanisë")}" maxlength="50" autocomplete="organization">` : ""}
        <input id="ap" type="tel" autocomplete="tel" placeholder="${T("Numri i telefonit")} +383 44 123 456" maxlength="20">
        ${reg ? `<label class="hint" for="ak">${T("Çfarë jep me qira?")}</label><select id="ak" aria-label="${T("Çfarë jep me qira?")}"><option value="car">${T("Makina (Rent a Car)")}</option><option value="stay">${T("Vila dhe apartamente (qira ditore)")}</option></select>` : ""}
        ${reg ? `<select id="ac" aria-label="${T("Shteti")}"><option value="XK">Kosovë</option><option value="AL">Shqipëri</option><option value="TR">Turqi</option><option value="DE">Gjermani</option></select>` : ""}
        <input id="aw" type="password" autocomplete="${reg ? "new-password" : "current-password"}" placeholder="${T("Fjalëkalimi")}${reg ? " (" + T("të paktën 8 shenja") + ")" : ""}" maxlength="100">
        <div class="err" role="alert" id="aerr">${esc(msg || "")}</div>
        <button class="btn" id="asend">${reg ? T("Krijo llogarinë") : T("Kyçu")}</button>
        ${reg ? "" : `<button type="button" class="btn alt" id="aforgot">${T("Harrova fjalëkalimin")}</button>`}
        ${reg ? `<p class="hint">${T("10 ditë falas. Pastaj 13€ në muaj. Pa kartë.")}</p>` : ""}
      </form></div></main>`;
    app.querySelectorAll("[data-m]").forEach(el => el.onclick = () => auth("", el.dataset.m));
    if ($("aforgot")) $("aforgot").onclick = () => forgot();
    $("af").onsubmit = async e => {
      e.preventDefault(); const err = $("aerr"), ph = $("ap").value.trim(), pw = $("aw").value; err.textContent = "";
      if (reg && $("an").value.trim().length < 3) { err.textContent = T("Emri i kompanisë duhet të ketë të paktën 3 shkronja."); return; }
      if (ph.replace(/\D/g, "").length < 8) { err.textContent = T("Shkruaj një numër telefoni të vlefshëm."); return; }
      if (reg && !/^(\+|00)\s*[1-9]/.test(ph)) { err.textContent = T("Shto hyrjen e shtetit para numrit, p.sh. +383, +355 ose +386."); $("ap").focus(); return; }
      if (reg && pw.length < 8) { err.textContent = T("Fjalëkalimi duhet së paku 8 shenja."); return; }
      if (!pw) { err.textContent = T("Shkruaj fjalëkalimin."); return; }
      $("asend").disabled = true;
      try {
        const r = reg ? await api("rent_register", { p_name: $("an").value.trim(), p_password: pw, p_phone: ph, p_country: $("ac").value, ...($("ak").value === "stay" ? { p_kind: "stay" } : {}) }) : await api("rent_login", { p_phone: ph, p_password: pw });
        localStorage.setItem(TKEY, r.token); panel();
      } catch (x) { $("asend").disabled = false; err.textContent = T(x.message); }
    };
  }

  // Fjalëkalimi i harruar: telefoni → kod 6-shifror (e dërgon admini në WhatsApp) → fjalëkalim i ri.
  function forgot(phone = "", sent = false) {
    app.innerHTML = hero("Rent a Car", T("Fjalëkalim i ri")) + `<main class="main"><div class="wrap"><form class="card" id="f" novalidate>
      ${sent ? `<p class="hint">${T("Nëse numri përputhet, do ta marrësh kodin në WhatsApp.")}</p>
      <input id="code" inputmode="numeric" autocomplete="one-time-code" placeholder="${T("Kodi 6-shifror")}" maxlength="6">
      <input id="pw" type="password" autocomplete="new-password" placeholder="${T("Fjalëkalimi i ri (së paku 8 shenja)")}" maxlength="72">
      <input id="pw2" type="password" autocomplete="new-password" placeholder="${T("Përsërit fjalëkalimin")}" maxlength="72">`
      : `<input id="tel" type="tel" autocomplete="tel" placeholder="${T("Telefoni i biznesit")}" maxlength="20">`}
      <div class="err" id="err" role="alert"></div>
      <button class="btn">${T(sent ? "Ruaj fjalëkalimin" : "Merr kodin")}</button>
      <button type="button" class="btn alt" id="fback">${T("Kthehu te kyçja")}</button></form></div></main>`;
    $("fback").onclick = () => auth();
    $("f").onsubmit = async e => {
      e.preventDefault();
      try {
        if (!sent) {
          const tel = $("tel").value.trim();
          if (tel.replace(/\D/g, "").length < 8) return void ($("err").textContent = T("Shkruaj telefonin e biznesit."));
          await api("rent_request_reset", { p_phone: tel }); forgot(tel, true);
        } else {
          if ($("pw2").value !== $("pw").value) return void ($("err").textContent = T("Fjalëkalimet nuk përputhen."));
          const r = await api("rent_reset_password", { p_phone: phone, p_code: $("code").value.trim(), p_password: $("pw").value });
          localStorage.setItem(TKEY, r.token); panel();
        }
      } catch (x) { $("err").textContent = T(x.message); }
    };
  }

  /* ---------- Paneli i biznesit ---------- */
  async function panel() {
    const tok = () => localStorage.getItem(TKEY), PH = {};
    if (!tok()) return auth();
    let page = sessionStorage.getItem("rent_page") || "today", bkFilter = "pending", openCar = null, chatUnread = 0, chatTimer = 0, editCar = null, chatImg = null, calSel = todayS(), calYM = [+todayS().slice(0, 4), +todayS().slice(5, 7) - 1];
    const refresh = async () => { STORE = await api("rent_owner_data", { p_token: tok() }); STORE.cars.forEach(c => { c.price = +c.price; if (PH[c.id]) c.photos = PH[c.id]; }); KIND = STORE.kind === "stay" ? "stay" : "car"; CUR_SLUG = STORE.slug; CUR_PHOTO = STORE.photo || null; CUR_NAME = STORE.name; document.documentElement.dataset.rtheme = STORE.theme || "green"; };
    /* ---------- Njoftimi për rezervim të ri (punon sa paneli është i hapur) ---------- */
    const baseTitle = document.title.replace(/^\(\d+\) /, ""), alerted = new Set(), pad2 = n => String(n).padStart(2, "0");
    let audio = null, notifOpen = false, notifFresh = [];
    const seenKey = slug => "rez_rent_seen_" + slug;
    const readSeen = slug => { try { return JSON.parse(localStorage.getItem(seenKey(slug))); } catch (e) { return null; } };
    const writeSeen = (slug, ids) => { try { localStorage.setItem(seenKey(slug), JSON.stringify(ids.slice(-500))); } catch (e) {} };
    const unlockAudio = () => { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) {} };
    document.addEventListener("click", unlockAudio);
    const beep = () => { if (!audio) return; [0, .25].forEach(t => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.value = .2; o.connect(g).connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .15); }); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); };
    const canNotify = () => "Notification" in window && window.isSecureContext;
    const systemNotify = async body => {
      if (!canNotify() || Notification.permission !== "granted") return;
      const title = T("Rezervim i ri");
      try { const reg = await navigator.serviceWorker.register("../sw.js"); await navigator.serviceWorker.ready; await reg.showNotification(title, { body, tag: "rezervim" }); }
      catch (e) { try { new Notification(title, { body, tag: "rezervim" }); } catch (x) {} }
    };
    const came = iso => { const d = new Date(iso); return d.getDate() + " " + MONTHS[d.getMonth()].slice(0, 3) + " · " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()); };
    function checkNew() {
      const box = $("notifs"); if (!box) return;
      const b = load(), cn = id => (b.cars.find(c => c.id === id) || { name: "—" }).name;
      const list = b.bookings.filter(x => x.created_at).sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at)).slice(0, 10);
      let seen = readSeen(b.slug);
      if (!seen) { seen = list.map(x => x.id); writeSeen(b.slug, seen); }
      const fresh = list.filter(x => !seen.includes(x.id));
      if (notifOpen && fresh.length) { notifFresh = notifFresh.concat(fresh.map(x => x.id)); writeSeen(b.slug, seen.concat(fresh.map(x => x.id))); }
      const count = notifOpen ? 0 : fresh.length;
      document.title = (count ? "(" + count + ") " : "") + baseTitle;
      box.innerHTML = `<button type="button" id="notifhead" aria-expanded="${notifOpen}"><span>🔔 ${T("Njoftimet")}</span>${count ? `<b class="count">${count}</b>` : ""}<small>${list.length ? esc(came(list[0].created_at)) : ""}</small><i aria-hidden="true">${notifOpen ? "▲" : "▼"}</i></button>` +
        (notifOpen ? `<div class="nlist">${list.length ? list.map(x => `<button type="button" class="row${notifFresh.includes(x.id) ? " fresh" : ""}" data-notif="${esc(x.id)}"><span><b>${esc(x.client)} — ${esc(cn(x.carId))}</b><small>${esc(nice(x.from))} → ${esc(nice(endD(x.to)))}</small><small class="when">${esc(came(x.created_at))}</small></span></button>`).join("") : `<p class="hint">${T("Ende asnjë rezervim.")}</p>`}</div>` : "");
      $("notifhead").onclick = () => { notifOpen = !notifOpen; notifFresh = notifOpen ? fresh.map(x => x.id) : []; if (notifOpen) writeSeen(b.slug, seen.concat(notifFresh)); checkNew(); };
      box.querySelectorAll("[data-notif]").forEach(el => el.onclick = () => { const g = app.querySelector('[data-go="bk"]'); bkFilter = "all"; if (g) g.click(); });
      const unheard = fresh.filter(x => !alerted.has(x.id));
      if (!unheard.length) return;
      unheard.forEach(x => alerted.add(x.id));
      beep(); systemNotify(unheard[0].client + " · " + nice(unheard[0].from) + " → " + nice(endD(unheard[0].to)));
    }
    clearInterval(window.__rentPoll);
    window.__rentPoll = setInterval(async () => {
      if (!tok() || !$("notifs")) return;
      try { await refresh(); } catch (e) { return; }
      if ($("notifs")) checkNew();
    }, 30000);
    const shrinkWide = file => new Promise((res, rej) => { const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => { const k = Math.min(1, 1000 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        for (const q of [0.78, 0.65, 0.5, 0.38]) { const u = c.toDataURL("image/jpeg", q); if (u.length <= 280000) return res(u); } rej(new Error("foto")); };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("foto")); }; im.src = url; });
    const render = async () => {
      if (page === "cars" && STORE.cars.some(c => (c.photos || []).length < c.nphotos)) {
        try { const m = await api("rent_owner_photos", { p_token: tok() }); STORE.cars.forEach(c => { if (m[c.id]) { PH[c.id] = m[c.id]; c.photos = m[c.id]; } }); } catch (e) {}
      }
      const db = load(); const notifyOn = canNotify() && Notification.permission === "granted";
      const carName = id => (db.cars.find(c => c.id === id) || { name: "—" }).name;
      // Mesazhet e WhatsApp: tekst i veçantë për akomodime (check-in / check-out); për makina mbetet ai i vjetri.
      const waApproved = b => stay()
        ? `Përshëndetje ${b.client}! Rezervimi juaj për ${carName(b.carId)} (check-in ${nice(b.from)}, check-out ${nice(endD(b.to))}) u aprovua. Check-in nga ora ${hm(db.pickup)}, check-out deri në orën ${hm(db.ret)}. Ju falënderojmë! — ${db.name}`
        : `Përshëndetje ${b.client}! Rezervimi juaj për ${carName(b.carId)} (${nice(b.from)} → ${nice(b.to)}) u aprovua. Marrja nga ora ${hm(db.pickup)}, kthimi deri në orën ${hm(db.ret)}. Ju falënderojmë! — ${db.name}`;
      const waReminder = b => stay()
        ? "Përshëndetje " + b.client + ", ju kujtojmë rezervimin tuaj për " + carName(b.carId) + " (check-in " + nice(b.from) + ", check-out " + nice(endD(b.to)) + "). Check-in nga ora " + hm(db.pickup) + ", check-out deri në orën " + hm(db.ret) + ". — " + db.name
        : "Përshëndetje " + b.client + ", ju kujtojmë rezervimin tuaj për " + carName(b.carId) + " (" + nice(b.from) + " → " + nice(b.to) + "). Marrja nga ora " + hm(db.pickup) + ", kthimi deri në orën " + hm(db.ret) + ". — " + db.name;
      const pend = db.bookings.filter(b => b.status === "pending" && b.to >= todayS()).length;
      if (page !== "chat") { try { chatUnread = +(await api("rent_support_thread", { p_token: tok(), p_mark: false })).unread || 0; } catch (e) { chatUnread = 0; } }
      const NAVI = { today: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>', bk: '<path d="M4 13 6.5 5h11L20 13v6H4zM4 13h5l1 2.5h4l1-2.5h5"/>',
        cal: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8 3v4M16 3v4"/>', more: '<path d="M4 7h16M4 12h16M4 17h16"/>', cars: '<path d="M5 17H3v-5l2-5.5h11l3 5.5 2 1v4h-2M9 17h6M4 12h15"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
        hrs: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', blk: '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>', pay: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10.5h18M7 15h4"/>', chat: '<path d="M4 5h16v11H10l-4 4v-4H4z"/>', link: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1-4 4-5.5 7.5-5.5s6.5 1.5 7.5 5.500"/>' };
      // Për vila dhe apartamente, ikona e makinës zëvendësohet me një yll.
      NAVI.star = '<path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9z"/>';
      const navIco = k => `<i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${NAVI[k === "cars" && stay() ? "star" : k]}</svg></i>`;
      const PAGES = [["today", "Sot"], ["bk", "Rezervimet"], ["cal", "Kalendari"], ["more", "Më shumë"]];
      const MORE = [["cars", "Makinat", "Çmimet, fotot dhe të dhënat"], ["hrs", "Orari", "Marrja, kthimi, pushimet dhe adresa"], ["blk", "Blloko datat", "Servis ose ditë kur makina nuk jepet"], ["link", "Profili", "Emri, fotoja, dizajni dhe linku"], ["pay", "Abonimi", "Pagesa dhe data e skadimit"], ["chat", "Ndihmë", "Na shkruaj për çdo problem"]];
      const isSub = MORE.some(([id]) => id === page);
      const bkRow = b => {
        const car = db.cars.find(c => c.id === b.carId), n = daysBetween(b.from, b.to), total = car ? n * car.price : 0;
        const msg = waApproved(b);
        const wa = "https://wa.me/" + waNumber(b.phone) + "?text=" + encodeURIComponent(msg);
        return `<div class="row bk ${b.status}"><span><b>${esc(carName(b.carId))} · ${short(b.from)} → ${short(endD(b.to))}</b><small>${esc(b.client)} · <a class="tel" target="_blank" rel="noopener" href="${esc(wa)}">${esc(b.phone)}</a> · ${n} ${U()} · ${total}${EUR}</small></span>
          <em class="badge">${b.demo ? T("Shembull") + " · " : ""}${T(STATUS[b.status])}</em>
          <span class="acts">${b.status === "pending" ? `<a class="chip wa main-act" target="_blank" rel="noopener" data-ok="${esc(b.id)}" title="${T("Aprovon rezervimin dhe hap WhatsApp-in me mesazhin gati.")}" href="${esc(wa)}">✓ ${T("Aprovo me WhatsApp")}</a><button type="button" class="chip ok" data-ok="${esc(b.id)}" title="${T("Aprovon rezervimin; klienti nuk njoftohet vetë.")}">${T("Aprovo")}</button>` : ""}
          ${b.status === "cancelled" ? `<button type="button" class="chip ok" data-back="${esc(b.id)}">${T("Rikthe")}</button>` : `<button type="button" class="chip no" data-no="${esc(b.id)}" title="${T("Anulon rezervimin; ora ose datat lirohen.")}">${T("Anulo")}</button>`}
          <details class="more-acts"><summary aria-label="${T("Më shumë")}">⋯</summary><button type="button" class="chip no" data-del="${esc(b.id)}" title="${T("Fshin rezervimin përgjithmonë.")}">${T("Fshij")}</button></details></span></div>`;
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
      const pick = okb.filter(b => b.from === td), ret = okb.filter(b => endD(b.to) === td), out = okb.filter(b => b.from < td && (stay() ? b.to >= td : b.to > td));
      const free = db.cars.filter(c => c.active && !okb.some(b => b.carId === c.id && overlaps(td, td, b.from, b.to)) && !db.blocks.some(x => x.carId === c.id && overlaps(td, td, x.from, x.to)));
      const waTo = b => "https://wa.me/" + waNumber(b.phone) + "?text=" + encodeURIComponent(waReminder(b));
      const todayRow = (b, note) => `<div class="row"><span><b>${esc(carName(b.carId))}</b><small>${esc(b.client)} · <a class="tel" target="_blank" rel="noopener" href="${esc(waTo(b))}">${esc(b.phone)}</a> · ${short(b.from)} → ${short(endD(b.to))}</small></span><em class="badge">${note}</em></div>`;
      const group = (title, list, note) => `<h3 class="rent-h3">${title} <b class="count">${list.length}</b></h3>${list.length ? list.map(b => todayRow(b, note)).join("") : `<p class="hint">—</p>`}`;
      // Kërkesat që presin (jo të kaluarat); te Rezervimet të kaluarat dalin poshtë.
      const waiting = sorted.filter(b => b.status === "pending" && b.to >= td);
      const shown = sorted.filter(b => bkFilter === "all" || b.status === bkFilter), coming = shown.filter(b => b.to >= td), gone = shown.filter(b => b.to < td).reverse();
      const body = {
        today: `<p class="hint">${esc(nice(td))}</p>${waiting.length ? `<h2>${T("Presin aprovimin")} <b class="count">${waiting.length}</b></h2>${waiting.slice(0, 5).map(bkRow).join("")}${waiting.length > 5 ? `<button type="button" class="btn alt" id="allpend">${T("Të gjitha")}: ${waiting.length}</button>` : ""}<h3 class="sub">${T("Sot")}</h3>` : `<h2>${T("Sot")}</h2>`}
          <div class="rent-stats"><div><b>${pick.length}</b><small>${T("Marrje sot")}</small></div><div><b>${ret.length}</b><small>${T("Kthime sot")}</small></div><div><b>${out.length + pick.length}</b><small>${T("Makina jashtë")}</small></div><div><b>${free.length}</b><small>${T("Të lira tani")}</small></div></div>
          ${group(T("Marrjet e sotme"), pick, T("Marrje"))}${group(T("Kthimet e sotme"), ret, T("Kthim"))}${group(T("Jashtë tani"), out, T("Jashtë"))}
          <h3 class="rent-h3">${T("Të lira tani")} <b class="count">${free.length}</b></h3><p class="hint">${free.length ? free.map(c => esc(c.name)).join(" · ") : "—"}</p>
          <div class="notif-box"><button type="button" class="btn alt" id="notif">🔔 ${T(notifyOn ? "Njoftimet janë aktive · Provo" : "Aktivizo njoftimet")}</button><p class="hint" id="notifmsg">${T("Njoftimet vijnë sa kohë paneli është i hapur.")}</p></div>`,
        more: `<h2>${T("Më shumë")}</h2>${MORE.map(([id, t, d]) => `<button type="button" class="mrow" data-go="${id}">${navIco(id)}<span><b>${T(t)}</b><small>${T(d)}</small></span>${id === "chat" && chatUnread ? `<b class="count">${chatUnread}</b>` : ""}<em aria-hidden="true">›</em></button>`).join("")}`,
        bk: `<h2>${T("Rezervimet")}</h2><div class="pfilter" role="group" aria-label="${T("Rezervimet")}">${[["pending", "Në pritje"], ["approved", "Aprovuar"], ["all", "Të gjitha"]].map(([id, t]) => `<button type="button" data-filter="${id}" aria-pressed="${id === bkFilter}">${T(t)}</button>`).join("")}</div>
          ${coming.length ? coming.map(bkRow).join("") : `<p class="hint">${T(sorted.length ? "Këtu nuk ka rezervime të ardhshme." : "Nuk ka rezervime ende.")}</p>`}
          ${gone.length ? `<h3 class="sub">${T("Të kaluara")} <b class="count quiet">${gone.length}</b></h3>${gone.map(bkRow).join("")}` : ""}`,
        cars: `<h2>${T("Makinat")}</h2>${db.cars.map(c => `<details class="svc" data-car="${esc(c.id)}"${openCar === c.id || editCar === c.id ? " open" : ""}><summary>${carIco(c)}<span><b>${esc(c.name)}</b><small>${c.active ? "" : T("Joaktive") + " · "}${specsShort(c)}</small></span><strong>${+c.price}€</strong></summary><div class="svc-body"><div class="row"><span><small>${specs(c)}</small></span>
            <label class="dur-field">${T("Çmimi për ditë")} (€)<input data-price="${esc(c.id)}" type="number" min="1" step="1" value="${+c.price}"></label>
            <span class="acts"><button type="button" class="chip" data-editcar="${esc(c.id)}">${T("Ndrysho")}</button><button type="button" class="chip" data-toggle="${esc(c.id)}">${c.active ? T("Çaktivizo") : T("Aktivizo")}</button><button type="button" class="chip no" data-delcar="${esc(c.id)}">${T("Fshij")}</button></span></div>
            ${editCar === c.id ? `<form class="card" data-editform="${esc(c.id)}"><h3 class="rent-h3">${T("Ndrysho makinën")}</h3>
              <input id="en" value="${esc(c.name)}" maxlength="40" required>
              ${stay() ? `<div class="two"><select id="eb" aria-label="${T("Lloji")}">${Object.entries(STAYTYPE).map(([v, t]) => `<option value="${v}"${v === c.body ? " selected" : ""}>${T(t)}</option>`).join("")}</select><label class="dur-field">${T("Persona")}<input id="es" type="number" min="1" max="30" value="${+c.seats || 2}"></label></div>
              <div class="two"><label class="dur-field">${T("Dhoma")}<input id="er" type="number" min="1" max="30" value="${+c.rooms || 1}"></label><label class="dur-field">${T("Shtretër")}<input id="ebd" type="number" min="1" max="40" value="${+c.beds || 1}"></label></div>` : `<div class="two"><input id="ey" type="number" min="1990" max="2100" value="${+c.year}"><input id="es" type="number" min="1" max="9" value="${+c.seats}"></div>
              <div class="two"><select id="eg">${["Manual", "Automatik"].map(v => `<option${v === c.gear ? " selected" : ""}>${v}</option>`).join("")}</select><select id="eb">${[["sedan", "Sedan"], ["hatch", "Hatchback"], ["suv", "SUV"]].map(([v, t]) => `<option value="${v}"${v === c.body ? " selected" : ""}>${t}</option>`).join("")}</select></div>
              <div class="two"><select id="ef">${["Naftë", "Benzinë", "Hibrid", "Elektrike"].map(v => `<option${v === c.fuel ? " selected" : ""}>${v}</option>`).join("")}</select></div>`}
              <textarea id="ed" rows="2" maxlength="300" placeholder="${T("Detaje (opsionale)")}">${esc(c.description || "")}</textarea>
              <div class="two"><button class="btn" type="submit">${T("Ruaj")}</button><button class="btn alt" type="button" id="editcancel">${T("Anulo")}</button></div></form>` : ""}
            <div class="photo-box"><div class="photo-grid">${(c.photos || []).map((p, i) => `<div class="ph">${framed(p, "", `data-view="${esc(c.id)}:${i}"`)}${i === 0 ? `<b class="cover">★</b>` : `<button type="button" class="mk" data-cover="${esc(c.id)}:${i}" title="${T("Bëje kryesore")}">☆</button>`}<button type="button" class="rm" data-delph="${esc(c.id)}:${i}" aria-label="${T("Fshij")}">×</button><button type="button" class="fx" data-frame="${esc(c.id)}:${i}">${T("Rregullo")}</button></div>`).join("")}</div>
              ${(c.photos || []).length < MAXPH ? `<label class="chip photo-add">${T("Shto foto")} (${(c.photos || []).length}/${MAXPH})<input type="file" accept="image/*" multiple hidden data-addph="${esc(c.id)}"></label>` : `<p class="hint">${T("Maksimumi: 10 foto")}</p>`}</div></div></details>`).join("")}
          <details class="svc svc-new" id="newcar"${db.cars.length ? "" : " open"}><summary><b>+ ${T("Shto makinë")}</b></summary><div class="svc-body"><form id="addcar">
            <input id="cn" placeholder="${T("Modeli (p.sh. Audi A4)")}" maxlength="40" required>
            ${stay() ? `<div class="two"><select id="cb" aria-label="${T("Lloji")}">${Object.entries(STAYTYPE).map(([v, t]) => `<option value="${v}">${T(t)}</option>`).join("")}</select><label class="dur-field">${T("Persona")}<input id="cs" type="number" min="1" max="30" value="4"></label></div>
            <div class="two"><label class="dur-field">${T("Dhoma")}<input id="cr" type="number" min="1" max="30" value="2"></label><label class="dur-field">${T("Shtretër")}<input id="cbd" type="number" min="1" max="40" value="2"></label></div>` : `<div class="two"><input id="cy" type="number" placeholder="${T("Viti")}" min="1990" max="2100" value="2022"><input id="cs" type="number" placeholder="${T("Vende")}" min="1" max="9" value="5"></div>
            <div class="two"><select id="cg"><option>Manual</option><option>Automatik</option></select><select id="cb"><option value="sedan">Sedan</option><option value="hatch">Hatchback</option><option value="suv">SUV</option></select></div>
            <div class="two"><select id="cf"><option>Naftë</option><option>Benzinë</option><option>Hibrid</option><option>Elektrike</option></select></div>`}
            <input id="cp" type="number" placeholder="${T("Çmimi për ditë")} (€)" min="1" required>
            <textarea id="cd" rows="2" maxlength="300" placeholder="${T("Detaje (opsionale)")}"></textarea>
            <label class="chip photo-add" style="display:block;margin:8px 0;text-align:center">${T("Shto foto të makinës")} (${T("deri në")} ${MAXPH}) <input id="cph" type="file" accept="image/*" multiple hidden></label><div id="cphn" class="hint"></div>
            <button class="btn" type="submit">${T("Shto makinën")} +</button></form></div></details>`,
        hrs: `<h2>${T("Orari dhe të dhënat")}</h2>
          <form id="fh" class="card">
            <h3 class="rent-h3">${T("Check-in dhe check-out (marrja dhe kthimi)")}</h3><p class="hint">${T("Klientët e shohin këtë orar kur rezervojnë dhe në konfirmim.")}</p>
            <div class="two"><label class="dur-field">${T("Ora e marrjes (check-in)")}<input id="hp1" type="time" value="${hm(db.pickup)}" required></label><label class="dur-field">${T("Ora e kthimit (check-out)")}<input id="hp2" type="time" value="${hm(db.ret)}" required></label></div>
            <h3 class="rent-h3">${T("Pushim")}</h3><label class="hint">${T("A ke nevojë për pushim? Blloko rezervimet për të gjitha makinat")}</label>
            <div class="two"><label class="dur-field">${T("Prej")}<input id="offa" type="date" min="${todayS()}" value="${todayS()}"></label><label class="dur-field">${T("Deri")}<input id="offz" type="date" min="${todayS()}" value="${todayS()}"></label></div>
            <button type="button" class="btn alt" id="addoff">${T("Shto pushimin")}</button><div id="offlist"></div>
            <label class="hint" for="buf">${T("Pauzë mes rezervimeve")}</label><select id="buf">${[0, 1, 2, 3, 5, 7].map(m => `<option value="${m}"${m === (db.buffer || 0) ? " selected" : ""}>${m ? m + " " + T("ditë") : T("Pa pauzë")}</option>`).join("")}</select>
            <p class="hint">${T("Klientët nuk mund ta rezervojnë makinën menjëherë para ose pas një rezervimi; makina lirohet pas pauzës.")}</p>
            <label class="hint" for="ad">${T("Adresa (klientët e shohin)")}</label><input id="ad" autocomplete="street-address" maxlength="120" placeholder="${T("Rruga, numri, qyteti")}" value="${esc(db.address || "")}">
            <label class="hint" for="ig">${T("Instagram (përdoruesi ose linku i profilit)")}</label><input id="ig" type="text" inputmode="url" maxlength="80" placeholder="@emri" value="${esc(db.instagram || "")}" autocapitalize="none">
            <label class="hint" for="mp">${T("Linku i Google Maps (klientët klikojnë adresën dhe hapet harta)")}</label><input id="mp" type="url" inputmode="url" maxlength="300" placeholder="https://maps.app.goo.gl/..." value="${esc(db.maps || "")}">
            <a class="btn alt" target="_blank" rel="noopener" href="https://www.google.com/maps">${T("Hap Google Maps për ta marrë linkun")}</a>
            <label class="hint">${T("Telefoni yt (klientët nuk e shohin)")}</label><input id="bp" type="tel" value="${esc(db.phone)}">
            <label class="hint">${T("Prefiksi i shtetit për WhatsApp")}</label><input id="cc" inputmode="numeric" value="${esc(db.cc || "383")}">
            <div class="err" id="fherr" role="alert"></div>
            <button class="btn" type="submit" id="saveall">${T("Ruaj të gjitha ndryshimet")}</button></form>`,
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
          <div class="chat-preview" id="chatprev" hidden><img id="chatprevimg" alt=""><button type="button" class="chip" id="chatprevx">${T("Hiq")}</button></div>
          <form id="chatform" class="chat-form"><textarea id="chatmsg" rows="2" maxlength="1000" placeholder="${T("Shkruaj mesazhin...")}"></textarea><label class="chip chat-photo" title="${T("Ngarko foto")}">${T("Foto")}<input type="file" id="chatfile" accept="image/*" hidden></label><button class="btn" id="chatsend">${T("Dërgo")}</button></form><div class="err" id="chaterr" role="alert"></div>`,
        link: `<h2>${T("Profili")}</h2>
          <div class="identity-profile"><label class="identity-upload" title="${T("Zgjidh foton")}">${db.photo ? `<img src="${esc(db.photo)}" alt="${esc(db.name)}">` : `<span class="initial">${esc([...db.name][0].toUpperCase())}</span>`}<span class="change">${T("Ndrysho")}</span><input type="file" id="photo" accept="image/*"></label>
            <div class="identity-copy"><small>${T("Emri i biznesit")}</small><input id="bname" class="identity-name" value="${esc(db.name)}" maxlength="50" autocomplete="organization" aria-label="${T("Emri i biznesit")}"><button class="btn" type="button" id="savename" disabled>${T("Ruaj emrin")}</button><div class="err" id="nameerr"></div></div></div>
          ${db.photo ? `<button class="btn alt" type="button" id="nophoto">${T("Hiq foton")}</button>` : ""}
          <h3 class="rent-h3">${T("Dizajni i faqes")}</h3><p class="hint">${T("Zgjidh si duket faqja jote për klientët.")}</p>
          <div class="themes">${[["green", "Jeshile", "#2fa56a", "#25282f"], ["blue", "Blu", "#3b82f6", "#25282f"], ["graphite", "Grafit", "#e8602c", "#25282f"]].map(([id, name, c1, c2]) => `<button type="button" data-theme-pick="${id}" aria-pressed="${(db.theme || "green") === id}"><i style="background:linear-gradient(135deg,${c1} 60%,${c2} 60%)"></i>${T(name)}</button>`).join("")}</div>
          <button type="button" class="btn" id="savetheme" disabled>${T("Ruaj dizajnin")}</button>
          <h3 class="rent-h3">${T("Linku yt për bio")}</h3><input id="url" readonly value="${esc(location.origin + "/rent/" + db.slug)}"><button class="btn" id="copy">${T("Kopjo linkun")}</button><a class="btn alt" href="${withLang("?c=" + (CUR_SLUG || ""))}">${T("Hape faqen")}</a>`
      }[page];
      const leftD = db.active_until ? Math.round((new Date(db.active_until + "T12:00") - new Date(todayS() + "T12:00")) / 864e5) : null;
      app.innerHTML = hero(esc(db.name), T("Paneli i biznesit") + (leftD !== null ? " · " + (leftD < 0 ? T("Abonimi ka skaduar") : T("Ditë të mbetura") + ": " + leftD) : "")) + `<main class="main booking panelx" data-at="${page}"><div class="wrap">
        <section id="notifs"></section>
        <nav class="pnav" aria-label="${T("Menyja")}">${PAGES.map(([id, t]) => `<button type="button" data-go="${id}" aria-pressed="${id === (isSub ? "more" : page)}">${navIco(id)}<span>${T(t)}</span>${id === "bk" && pend ? `<b class="count">${pend}</b>` : ""}${id === "more" && chatUnread ? `<b class="count">${chatUnread}</b>` : ""}</button>`).join("")}</nav>
        ${isSub ? `<button type="button" class="pback" data-go="more">‹ ${T("Më shumë")}</button>` : ""}
        ${leftD !== null && leftD < 0 ? `<section class="card"><div class="err">${T("Klientët nuk mund të rezervojnë derisa të paguhet abonimi (13€ në muaj).")}</div></section>` : db.blocked ? `<section class="card"><div class="err">${T("Llogaria është ndalur. Kontakto platformën.")}</div></section>` : ""}<section class="card">${body}</section>${page === "more" ? `<button type="button" class="btn alt" id="logout">${T("Dil")}</button>` : ""}</div></main>`;

      checkNew();
      if ($("notif")) $("notif").onclick = async () => {
        unlockAudio();
        if (canNotify() && Notification.permission === "default") await Notification.requestPermission();
        const on = canNotify() && Notification.permission === "granted";
        $("notif").textContent = "🔔 " + T(on ? "Njoftimet janë aktive · Provo" : "Aktivizo njoftimet");
        $("notifmsg").textContent = T(on ? "Njoftimet vijnë sa kohë paneli është i hapur." : "Shfletuesi nuk i lejon njoftimet këtu. Zëri dhe shiriti në faqe punojnë prapë.");
        beep(); if (on) systemNotify(T("Njoftimi provë"));
      };
      const act = async (fn, args, msg) => {
        try { await api(fn, { p_token: tok(), ...args }); await refresh(); await render(); toast(T(msg || "U krye ✓")); return true; }
        catch (e) { if (/Kyçu/.test(e.message)) { localStorage.removeItem(TKEY); auth(e.message); return false; } alert(T(e.message)); return false; }
      };
      const setPhotos = async (id, arr) => { PH[id] = arr; if (!(await act("rent_set_photos", { p_id: id, p_photos: arr }, "U ruajt ✓"))) { delete PH[id]; try { await refresh(); render(); } catch (e) {} } };
      const carOf = id => load().cars.find(c => c.id === id);
      app.querySelectorAll("[data-go]").forEach(el => el.onclick = () => { page = el.dataset.go; sessionStorage.setItem("rent_page", page); scrollTo(0, 0); render(); });
      app.querySelectorAll("[data-filter]").forEach(el => el.onclick = () => { bkFilter = el.dataset.filter; render(); });
      if ($("allpend")) $("allpend").onclick = () => { bkFilter = "pending"; page = "bk"; sessionStorage.setItem("rent_page", page); scrollTo(0, 0); render(); };
      app.querySelectorAll("[data-car]").forEach(el => el.ontoggle = () => { if (el.open) openCar = el.dataset.car; else if (openCar === el.dataset.car) openCar = null; });
      clearInterval(chatTimer);
      if ($("chatthread")) {
        const fmtAt = iso => { try { const d = new Date(iso); return d.toLocaleDateString("sv").slice(5) + " " + d.toTimeString().slice(0, 5); } catch (e) { return ""; } };
        const loadChat = async scroll => {
          const box = $("chatthread"); if (!box) return;
          try {
            const r = await api("rent_support_thread", { p_token: tok(), p_mark: true });
            const stick = scroll || box.scrollHeight - box.scrollTop - box.clientHeight < 40;
            box.innerHTML = r.messages.length ? r.messages.map(m => `<div class="msg ${m.from_admin ? "in" : "out"}">${m.image ? `<img class="chat-img" src="${esc(m.image)}" alt="">` : ""}${m.body ? `<span>${esc(m.body)}</span>` : ""}<small>${m.from_admin ? T("Admini") + " · " : ""}${esc(fmtAt(m.at))}</small></div>`).join("") : `<p class="hint">${T("Asnjë mesazh ende.")}</p>`;
            box.querySelectorAll(".chat-img").forEach(i => i.onclick = () => i.classList.toggle("big"));
            if (stick) box.scrollTop = box.scrollHeight;
          } catch (e) { box.innerHTML = `<p class="hint">${T("Mesazhet nuk u ngarkuan.")}</p>`; }
        };
        loadChat(true);
        chatTimer = setInterval(() => { if (document.hidden || !$("chatthread")) { if (!$("chatthread")) clearInterval(chatTimer); return; } loadChat(false); }, 5000);
        $("chatform").onsubmit = async e => {
          e.preventDefault(); const t = $("chatmsg").value.trim(); if (!t && !chatImg) return;
          $("chatsend").disabled = true; $("chaterr").textContent = "";
          try { await api("rent_support_send", { p_token: tok(), p_body: t, p_image: chatImg }); $("chatmsg").value = ""; chatImg = null; $("chatprev").hidden = true; await loadChat(true); }
          catch (x) { $("chaterr").textContent = T(x.message); }
          $("chatsend").disabled = false;
        };
        $("chatfile").onchange = async e => {
          const f = e.target.files[0]; e.target.value = ""; if (!f || !f.type.startsWith("image/")) return;
          try { chatImg = await shrinkWide(f); $("chatprevimg").src = chatImg; $("chatprev").hidden = false; $("chaterr").textContent = ""; }
          catch (x) { chatImg = null; $("chatprev").hidden = true; $("chaterr").textContent = T("Kjo foto nuk mund të lexohet."); }
        };
        $("chatprevx").onclick = () => { chatImg = null; $("chatprev").hidden = true; };
        $("chatmsg").onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("chatform").requestSubmit(); } };
      }
      app.querySelectorAll("button[data-ok]").forEach(el => el.onclick = () => act("rent_set_status", { p_id: el.dataset.ok, p_status: "approved" }, "Rezervimi u aprovua ✓"));
      app.querySelectorAll("a[data-ok]").forEach(el => el.addEventListener("click", () => setTimeout(() => act("rent_set_status", { p_id: el.dataset.ok, p_status: "approved" }, "Rezervimi u aprovua · po hapet WhatsApp"), 0)));
      app.querySelectorAll("[data-back]").forEach(el => el.onclick = () => act("rent_set_status", { p_id: el.dataset.back, p_status: "pending" }, "Rezervimi u kthye në pritje."));
      app.querySelectorAll("[data-no]").forEach(el => el.onclick = () => confirm(T("Ta anuloj rezervimin?")) && act("rent_set_status", { p_id: el.dataset.no, p_status: "cancelled" }, "Rezervimi u anulua."));
      app.querySelectorAll("[data-del]").forEach(el => el.onclick = () => confirm(T("Ta fshij?")) && act("rent_delete_booking", { p_id: el.dataset.del }, "Rezervimi u fshi."));
      app.querySelectorAll("[data-price]").forEach(el => el.onchange = () => { const v = +el.value, c = carOf(el.dataset.price); if (v > 0 && c) act("rent_update_car", { p_id: c.id, p_price: v, p_active: c.active }, "Çmimi u ruajt ✓"); });
      app.querySelectorAll("[data-toggle]").forEach(el => el.onclick = () => { const c = carOf(el.dataset.toggle); if (c) act("rent_update_car", { p_id: c.id, p_price: c.price, p_active: !c.active }, "Makina u përditësua ✓"); });
      app.querySelectorAll("[data-editcar]").forEach(el => el.onclick = () => { editCar = editCar === el.dataset.editcar ? null : el.dataset.editcar; render(); });
      if ($("editcancel")) $("editcancel").onclick = () => { editCar = null; render(); };
      app.querySelectorAll("[data-editform]").forEach(f => f.onsubmit = async e => { e.preventDefault(); const id = f.dataset.editform;
        const args = stay()
          ? { p_id: id, p_name: $("en").value.trim(), p_year: null, p_seats: +$("es").value || 2, p_gear: null, p_fuel: null, p_body: $("eb").value, p_description: $("ed").value.trim(), p_rooms: +$("er").value || 1, p_beds: +$("ebd").value || 1 }
          : { p_id: id, p_name: $("en").value.trim(), p_year: +$("ey").value || 2022, p_seats: +$("es").value || 5, p_gear: $("eg").value, p_fuel: $("ef").value, p_body: $("eb").value, p_description: $("ed").value.trim() };
        if (await act("rent_edit_car", args, "Makina u ruajt ✓")) editCar = null; });
      app.querySelectorAll("[data-delcar]").forEach(el => el.onclick = () => confirm(T("Ta fshij makinën bashkë me rezervimet e saj?")) && act("rent_delete_car", { p_id: el.dataset.delcar }, "Makina u fshi."));
      app.querySelectorAll("[data-delblk]").forEach(el => el.onclick = () => act("rent_delete_block", { p_id: el.dataset.delblk }, "Bllokimi u hoq."));
      app.querySelectorAll("[data-addph]").forEach(el => el.onchange = async () => {
        const id = el.dataset.addph, c = carOf(id), cur = (c.photos || []).slice();
        const files = [...el.files].filter(f => f.type.startsWith("image/")).slice(0, MAXPH - cur.length);
        if (!files.length) return; el.parentElement.firstChild.textContent = "...";
        const had = cur.length;
        for (const f of files) { try { cur.push(await shrink(f)); } catch (e) {} }
        if (cur.length === had) { alert(T("Kjo foto nuk mund të lexohet.")); return render(); }
        if (cur.length === had + 1) cur[had] = (await openFramer(cur[had])) || cur[had];
        setPhotos(id, cur);
      });
      app.querySelectorAll("[data-view]").forEach(el => el.onclick = () => { const [id, i] = el.dataset.view.split(":"); openViewer(carOf(id).photos, +i); });
      app.querySelectorAll("[data-frame]").forEach(el => el.onclick = async () => { const [id, i] = el.dataset.frame.split(":"), arr = (carOf(id).photos || []).slice(), n = await openFramer(arr[+i]); if (n && n !== arr[+i]) { arr[+i] = n; setPhotos(id, arr); } });
      app.querySelectorAll("[data-delph]").forEach(el => el.onclick = () => { const [id, i] = el.dataset.delph.split(":"), arr = (carOf(id).photos || []).slice(); arr.splice(+i, 1); setPhotos(id, arr); });
      app.querySelectorAll("[data-cover]").forEach(el => el.onclick = () => { const [id, i] = el.dataset.cover.split(":"), arr = (carOf(id).photos || []).slice(); arr.unshift(arr.splice(+i, 1)[0]); setPhotos(id, arr); });
      if ($("cph")) $("cph").onchange = () => { const n = Math.min($("cph").files.length, MAXPH); $("cphn").textContent = n ? "📷 " + n + " " + T("foto të zgjedhura") + ($("cph").files.length > MAXPH ? " · " + T("Maksimumi: 10 foto") : "") : ""; };
      if ($("addcar")) $("addcar").onsubmit = async e => { e.preventDefault(); const p = +$("cp").value; if (!(p > 0) || $("cn").value.trim().length < 2) return;
        const btn = e.submitter || $("addcar").querySelector("button[type=submit]"); if (btn) btn.disabled = true;
        const photos = []; for (const f of [...$("cph").files].filter(f => f.type.startsWith("image/")).slice(0, MAXPH)) { try { photos.push(await shrink(f)); } catch (x) {} }
        const carArgs = stay()
          ? { p_name: $("cn").value.trim(), p_year: null, p_seats: +$("cs").value || 2, p_gear: null, p_fuel: null, p_body: $("cb").value, p_price: p, p_photos: photos, p_description: $("cd").value.trim(), p_rooms: +$("cr").value || 1, p_beds: +$("cbd").value || 1 }
          : { p_name: $("cn").value.trim(), p_year: +$("cy").value || 2022, p_seats: +$("cs").value || 5, p_gear: $("cg").value, p_fuel: $("cf").value, p_body: $("cb").value, p_price: p, p_photos: photos, p_description: $("cd").value.trim() };
        const ok = await act("rent_save_car", carArgs, "Makina u shtua ✓");
        if (!ok && btn) btn.disabled = false; };
      const redraw = async () => { const y = scrollY; await render(); scrollTo(0, y); };
      app.querySelectorAll("[data-cal]").forEach(el => el.onclick = () => { calSel = el.dataset.cal; redraw(); });
      const mv = k => { calYM = [calYM[0] + Math.floor((calYM[1] + k) / 12), (calYM[1] + k + 12) % 12]; redraw(); };
      if ($("calprev")) { $("calprev").onclick = () => mv(-1); $("calnext").onclick = () => mv(1); }
      if ($("fh")) {
        let offs = (db.closed || []).map(r => ({ from: r.from, to: r.to }));
        const drawOffs = () => { $("offlist").innerHTML = offs.map((r, i) => `<div class="row"><span><b>${esc(short(r.from))} → ${esc(short(r.to))}</b></span><span class="acts"><button type="button" class="chip no" data-rmoff="${i}">${T("Fshij")}</button></span></div>`).join(""); $("offlist").querySelectorAll("[data-rmoff]").forEach(el => el.onclick = () => { offs.splice(+el.dataset.rmoff, 1); drawOffs(); }); };
        drawOffs();
        $("addoff").onclick = () => { const a = $("offa").value, z = $("offz").value; if (!a || !z || a > z) return alert(T("Kthimi duhet të jetë pas marrjes.")); const had = load().bookings.filter(b => b.status !== "cancelled" && overlaps(a, z, b.from, b.to));
          if (had.length && !confirm(T("Ke rezervime në këto data. Ato nuk anulohen vetë. Ta shtoj pushimin?") + "\n\n" + had.slice(0, 6).map(b => `${short(b.from)} → ${short(endD(b.to))} · ${b.client}`).join("\n"))) return;
          offs.push({ from: a, to: z }); drawOffs(); };
        $("fh").onsubmit = async e => { e.preventDefault(); const m = v => +v.slice(0, 2) * 60 + +v.slice(3, 5); if (!$("hp1").value || !$("hp2").value) return;
          $("saveall").disabled = true; $("fherr").textContent = "";
          try { await api("rent_set_times", { p_token: tok(), p_pickup: m($("hp1").value), p_return: m($("hp2").value) });
            await api("rent_save_settings", { p_token: tok(), p_phone: $("bp").value.trim(), p_cc: $("cc").value.trim(), p_closed: offs, p_buffer: +$("buf").value, p_address: $("ad").value.trim(), p_maps: $("mp").value.trim(), p_instagram: igUser($("ig").value) });
            await refresh(); await render(); toast(T("Ndryshimet u ruajtën ✓")); }
          catch (x) { $("saveall").disabled = false; $("fherr").textContent = T(x.message); } };
      }
      if (false && $("hrsform")) $("hrsform").onsubmit = e => { e.preventDefault(); const m = v => +v.slice(0, 2) * 60 + +v.slice(3, 5); if (!$("hp1").value || !$("hp2").value) return; act("rent_set_times", { p_pickup: m($("hp1").value), p_return: m($("hp2").value) }, "Orari u ruajt ✓"); };
      if ($("addblk")) $("addblk").onsubmit = e => { e.preventDefault(); const f = $("bf").value, t = $("bt").value; if (!f || !t || f > t) return alert(T("Kthimi duhet të jetë pas marrjes."));
        act("rent_add_block", { p_car: $("bc").value, p_from: f, p_to: t, p_note: $("bn").value.trim() }, "Datat u bllokuan ✓"); };
      app.querySelectorAll("[data-copy]").forEach(el => el.onclick = () => { try { navigator.clipboard.writeText(el.dataset.copy); } catch (e) {} toast(T("U kopjua ✓")); });
      if ($("copy")) $("copy").onclick = () => { $("url").select(); try { navigator.clipboard.writeText($("url").value); } catch (e) { document.execCommand("copy"); } $("copy").textContent = T("U kopjua ✓"); };
      let pickedTheme = db.theme || "green";
      app.querySelectorAll("[data-theme-pick]").forEach(el => el.onclick = () => { pickedTheme = el.dataset.themePick;   // dizajni ndryshon vetëm pasi të shtypet "Ruaj dizajnin"
        app.querySelectorAll("[data-theme-pick]").forEach(x => x.setAttribute("aria-pressed", x === el)); $("savetheme").disabled = pickedTheme === (db.theme || "green"); });
      if ($("savetheme")) $("savetheme").onclick = () => act("rent_set_theme", { p_theme: pickedTheme }, "Dizajni u ruajt ✓");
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
    app.innerHTML = `<header class="hero hero--page"><div class="wrap"><div class="top"><a class="top-login" href="${withLang("?panel")}">${T("Kyçu / Regjistrohu")}</a></div><div class="avatar" aria-hidden="true">R</div><h1>${T("Rent a Car dhe qira ditore")}</h1><p>${T("Linku yt i rezervimeve për bio. Rezervim me datë, pa telefonata.")}</p></div></header>
      <main class="main"><div class="wrap">
      <section class="card home-cta"><a class="btn" href="${withLang("?panel")}">${T("Kyçu / Regjistrohu")}</a></section>
      <section class="card"><h2>${T("Si funksionon")}</h2>
        <div class="row" style="cursor:default"><span><b>1 · ${T("Shton makinat ose vilat")}</b><small>${T("Foto (deri 10), çmimi për ditë ose natë dhe të dhënat e njësisë.")}</small></span></div>
        <div class="row" style="cursor:default"><span><b>2 · ${T("Klienti zgjedh datat")}</b><small>${T("Datat e marrjes dhe kthimit ose të qëndrimit. Çmimi total llogaritet vetë dhe asnjë njësi nuk rezervohet dy herë.")}</small></span></div>
        <div class="row" style="cursor:default"><span><b>3 · ${T("Ti aprovon me WhatsApp")}</b><small>${T("Çdo kërkesë vjen \"Në pritje\"; e aprovon me një klik.")}</small></span></div></section>
      </div></main>`;
  }
  if (qs.has("panel")) panel(); else if (qs.get("c")) client(); else home();
})();
