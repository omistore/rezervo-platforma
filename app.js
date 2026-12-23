(function () {
  const { api, DEMO, today, nowMin } = window.DATA;
  const { T, lang, WA, niceIn } = window.I18N;
  const CUR = { XK: "€", AL: " L", TR: " ₺", DE: "€", EU: "€" };
  const LANG_OF = { XK: "sq", AL: "sq", TR: "tr", DE: "de", EU: "en" };
  const saved = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const qs = new URLSearchParams(location.search);
  const forced = qs.has("demo") ? "&demo=1" : "";
  const app = document.getElementById("app");
  const $ = id => document.getElementById(id);
  const toast = msg => { let t = document.getElementById("toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); document.body.appendChild(t); } t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 3400); };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = n => String(n).padStart(2, "0");
  const hm = m => pad(Math.floor(m / 60)) + ":" + pad(m % 60);
  // Lista e orëve çdo 30 minuta, në formatin 24-orësh.
  const timeSelect = (id, val) => {
    const all = [...new Set([...Array(48)].map((_, i) => i * 30).concat(val))].sort((a, b) => a - b);
    return `<select id="${id}" aria-label="${T("Ora")}">${all.map(m => `<option${m === val ? " selected" : ""}>${hm(m)}</option>`).join("")}</select>`;
  };
  // Vetëm linke të Google Maps; teksti përreth linkut (kur ngjitet nga "Share") hiqet.
  const MAPS = /^https:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/|share\.google\/|maps\.google\.com\/|(www\.)?google\.com\/maps)/;
  // Instagram: pranon @emri, emri ose linkun e profilit; ruhet vetëm emri i përdoruesit.
  const igUser = s => { s = String(s || "").trim(); const m = s.match(/instagram\.com\/([A-Za-z0-9._]{1,30})/i); if (m) s = m[1]; s = s.replace(/^@/, ""); return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s : ""; };
  const mapsLink = s => { const u = (String(s || "").match(/https:\/\/\S+/) || [""])[0]; return MAPS.test(u) ? u : ""; };
  const THEMES = [["emerald", "Kryesore", "#1f4535", "#e9d3ae"], ["midnight", "Grafit", "#1b1d22", "#e8c9a0"], ["pink", "Pink Sweet", "#c2366f", "#ffd1e1"]];
  const applyTheme = t => document.documentElement.dataset.theme = THEMES.some(x => x[0] === t) ? t : "emerald";
  const toM = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const DN = window.I18N.days, DS = window.I18N.short, MN = window.I18N.months;
  const nice = s => niceIn(lang, s);
  const nameOf = s => (lang === "en" && s.name_en) || (lang === "tr" && s.name_tr) || (lang === "de" && s.name_de) || s.name;
  const MIN = lang === "tr" ? "dk" : "min";
  const price = (s, cur) => s.price === null || s.price === undefined ? "" : +s.price + cur;
  const FLAGS = {
    sq: `<img src="albania.jpg" alt="">`,
    en: `<svg viewBox="0 0 60 40" aria-hidden="true" focusable="false"><rect width="60" height="40" fill="#012169"/><path d="M0 0l60 40M60 0L0 40" stroke="#fff" stroke-width="10"/><path d="M0 0l60 40M60 0L0 40" stroke="#c8102e" stroke-width="4"/><path d="M30 0v40M0 20h60" stroke="#fff" stroke-width="14"/><path d="M30 0v40M0 20h60" stroke="#c8102e" stroke-width="7"/></svg>`,
    tr: `<img src="tukr.jpg" alt="">`,
    de: `<svg viewBox="0 0 60 40" aria-hidden="true" focusable="false"><rect width="60" height="13.34" fill="#000"/><rect y="13.33" width="60" height="13.34" fill="#dd0000"/><rect y="26.66" width="60" height="13.34" fill="#ffce00"/></svg>`
  };
  const langs = () => `<div class="lang-switch">
    <button type="button" class="lang-toggle" data-lang-toggle aria-label="${T("Ndrysho gjuhën")}" title="${T("Ndrysho gjuhën")}" aria-expanded="false">
      <span class="menu-lines" aria-hidden="true"><i></i><i></i><i></i></span>
    </button>
    <nav class="lang-menu" aria-label="${T("Zgjidh gjuhën")}" hidden>${[["sq", "Shqip"], ["en", "English"], ["tr", "Türkçe"], ["de", "Deutsch"]].map(([k, name]) => `<button type="button" data-lang="${k}" lang="${k}" aria-label="${name}" title="${name}" aria-pressed="${k === lang}"><span class="flag-icon">${FLAGS[k]}</span></button>`).join("")}</nav>
  </div>`;
  const withLang = url => `${url}${url.endsWith("?") ? "" : "&"}lang=${encodeURIComponent(lang)}`;
  document.documentElement.lang = lang;
  app.addEventListener("click", e => {
    const toggle = e.target.closest("[data-lang-toggle]");
    if (toggle) {
      const menu = toggle.parentElement.querySelector(".lang-menu");
      const open = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(open));
      menu.hidden = !open;
      return;
    }
    const language = e.target.closest("[data-lang]");
    if (language) { window.I18N.set(language.dataset.lang); return; }
    app.querySelectorAll("[data-lang-toggle][aria-expanded=true]").forEach(button => {
      button.setAttribute("aria-expanded", "false");
      button.parentElement.querySelector(".lang-menu").hidden = true;
    });
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    app.querySelectorAll("[data-lang-toggle][aria-expanded=true]").forEach(button => {
      button.setAttribute("aria-expanded", "false");
      button.parentElement.querySelector(".lang-menu").hidden = true;
      button.focus();
    });
  });
  const hero = (title, sub, mark, photo, booking = false, homeLogin = false) => `<header class="hero hero--booking${booking ? "" : " hero--page"}">${DECOR}<div class="wrap"><div class="top">${homeLogin ? `<a class="top-login" href="${withLang("?panel")}">${T("Kyçu / Regjistrohu")}</a>` : `<a class="brand" href="${withLang("?" + forced.slice(1))}">Rezervation</a>`}${langs()}</div>${photo ? `<img class="avatar" src="${esc(photo)}" alt="">` : mark ? `<div class="avatar" aria-hidden="true">${esc([...mark][0].toUpperCase())}</div>` : ""}<h1>${title}</h1><p>${sub}</p></div></header>`;
  const note = DEMO ? `<p class="hint center">${T("Version demo: të dhënat ruhen vetëm në këtë shfletues.")}</p>` : "";

  /* ---------- Ballina ---------- */
  const homeIcons = () => ({
    salon: svg('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.100 15.900M14.500 14.500 20 20M8.100 8.100 12 12"/>'),
    rent: svg('<path d="M5 17H3v-5l2-5.500h11l3 5.500 2 1v4h-2M9 17h6M4 12h15"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>'),
    key: svg('<circle cx="7.500" cy="15.500" r="4.500"/><path d="M10.700 12.300 20 3M16 7l3 3M13.500 9.500l2 2"/>')
  });
  // Shembulli te telefoni i ballinës: vetëm pamje, nuk dërgon asgjë.
  function homeDemo() {
    const DARK = { bg: "#1b1d22", card: "#25282f", soft: "#2e323b", ink: "#f4f4f5", mute: "#a9aeb8", line: "#3d424e", off: "#8d929c", on: "#1b1d22", font: "Manrope,system-ui,sans-serif" };
    const THEME = {
      salon: [{ name: "Kryesore", sw: "#1f4535,#e9d3ae", bg: "#f7f3ec", card: "#fffdf9", soft: "#e9efe4", ink: "#1f2a24", mute: "#5b665f", line: "#ddd2bd", off: "#6f756f", main: "#1f4535", on: "#f7f1e6", price: "#1f4535", font: "Fraunces,Georgia,serif" },
        { ...DARK, name: "Grafit", sw: "#1b1d22,#e8c9a0", main: "#e8c9a0", price: "#e8c9a0" },
        { name: "Pink Sweet", sw: "#a83d6c,#f3bfd2", bg: "#fff3f8", card: "#fffafd", soft: "#fde0eb", ink: "#40202d", mute: "#7a5b6a", line: "#efcfdd", off: "#86697a", main: "#a83d6c", on: "#fff8fb", price: "#a83d6c", font: "Fraunces,Georgia,serif" }],
      rent: [{ ...DARK, name: "Jeshile", sw: "#25282f,#2fa56a", main: "#3dbb7b", price: "#62d099" }, { ...DARK, name: "Blu", sw: "#25282f,#3b82f6", main: "#5b9bff", price: "#84b4ff" }, { ...DARK, name: "Grafit", sw: "#25282f,#e8602c", main: "#f0703c", price: "#f58a5e" }]
    };
    const day = n => { const d = new Date(today() + "T12:00"); d.setDate(d.getDate() + n); return d; };
    const next = [...Array(9)].map((_, i) => day(i + 1)), work = next.filter(d => d.getDay() !== 0).slice(0, 4), span8 = next.slice(0, 8);
    const HRS = [9, 10, 11, 12, 13, 14, 15, 16, 17].map(h => pad(h) + ":00"), BUSY = [[0, 3, 6], [1, 2, 7], [0, 4, 5, 8], [3, 7]];
    const SVC = [["Manikyr klasik", 45, 20], ["Manikyr me xhel", 75, 30]], CARS = [["Veturë automatike", 35, [5, 6]], ["Veturë manuale", 30, [3, 4]]];
    const st = { kind: "salon", th: { salon: 0, rent: 0 }, svc: 0, day: 0, hour: 1, car: 0, from: 0, to: 2, step: "idle" };
    const label = d => d.getDate() + " " + MN[d.getMonth()];
    const draw = () => {
      const rent = st.kind === "rent", t = THEME[st.kind][st.th[st.kind]], focus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
      const btn = (cls, k, on, off, html) => `<button type="button" class="${cls}" data-k="${k}" aria-pressed="${on}"${off ? " disabled" : ""}>${html}</button>`;
      const dayHtml = d => `<small>${DS[d.getDay()]}</small><b>${d.getDate()}</b>`;
      const total = (st.to - st.from + 1) * CARS[st.car][1] + "€";
      const range = st.from === st.to ? label(span8[st.from]) : label(span8[st.from]) + " – " + label(span8[st.to]);
      const when = rent ? range + " · " + total : nice(work[st.day].toLocaleDateString("sv")) + " · " + HRS[st.hour];
      app.querySelectorAll("[data-kind]").forEach(el => el.setAttribute("aria-pressed", el.dataset.kind === st.kind));
      app.querySelectorAll("[data-for]").forEach(el => el.hidden = el.dataset.for !== st.kind);
      $("hthemes").innerHTML = THEME[st.kind].map((h, i) => { const [x, y] = h.sw.split(","); return btn("ht", "t" + i, h === t, false, `<i style="background:linear-gradient(135deg,${x} 60%,${y} 60%)"></i>${T(h.name)}`); }).join("");
      const scr = $("hscreen");
      Object.entries(t).forEach(([k, v]) => { if (k !== "name" && k !== "sw") scr.style.setProperty("--p-" + k, v); });
      scr.innerHTML = `<div class="hp-top"><i>${rent ? "AR" : "SA"}</i><span><b>${rent ? "Aria Rent" : "Studio Aria"}</b><small>${T("Shembull")}</small></span></div>`
        + (rent ? `<p>${T("Zgjidh veturën")}</p>${CARS.map(([n, e], i) => btn("hp-row", "c" + i, st.car === i, false, `<span><b>${T(n)}</b></span><strong>${e}€ / ${T("ditë")}</strong>`)).join("")}
          <p>${T("Marrja dhe kthimi")}</p><div class="hp-days">${span8.map((d, i) => { const off = CARS[st.car][2].includes(i); return btn("hp-c", "r" + i, !off && i >= st.from && i <= st.to, off, dayHtml(d)); }).join("")}</div>`
        : `<p>${T("Zgjidh shërbimin")}</p>${SVC.map(([n, m, e], i) => btn("hp-row", "s" + i, st.svc === i, false, `<span><b>${T(n)}</b><small>${m} ${T("min")}</small></span><strong>${e}€</strong>`)).join("")}
          <p>${T("Kur dëshironi të vini?")}</p><div class="hp-days">${work.map((d, i) => btn("hp-c", "d" + i, st.day === i, false, dayHtml(d))).join("")}</div>
          <div class="hp-hours">${HRS.map((h, i) => btn("hp-c", "h" + i, st.hour === i, BUSY[st.day].includes(i), h)).join("")}</div>`)
        + `<button type="button" class="hp-go" data-k="go">${st.step === "idle" ? T("Rezervo") + " · " + (rent ? total : HRS[st.hour]) : T("U dërgua ✓")}</button>`;
      $("hnote").innerHTML = `<span><b>${T(st.step === "idle" ? "Provoje si klient" : st.step === "sent" ? "Kërkesë e re për ty" : "Aprovuar")}${st.step === "ok" ? " ✓" : ""}</b><small>${st.step === "idle" ? T("Zgjidh dhe prek Rezervo.") : (rent ? "Arben" : "Ana") + ", " + esc(when)}</small></span>${st.step === "sent" ? `<button type="button" data-k="ok">${T("Aprovo")}</button>` : ""}`;
      if (focus) { const el = app.querySelector(`[data-k="${focus}"]`); if (el) el.focus({ preventScroll: true }); }
    };
    app.querySelector(".hstage").onclick = e => {
      const el = e.target.closest("[data-k]"); if (!el) return;
      const k = el.dataset.k, i = +k.slice(1);
      if (k === "go") { if (st.step === "idle") st.step = "sent"; }
      else if (k === "ok") st.step = "ok";
      else if (k[0] === "t") st.th[st.kind] = i;
      else {
        st.step = "idle";
        if (k[0] === "s") st.svc = i;
        if (k[0] === "h") st.hour = i;
        if (k[0] === "d") { st.day = i; if (BUSY[i].includes(st.hour)) st.hour = HRS.findIndex((_, j) => !BUSY[i].includes(j)); }
        if (k[0] === "c") { st.car = i; st.from = 0; st.to = 2; }
        if (k[0] === "r") {
          if (st.from === st.to && i > st.from && !CARS[st.car][2].some(o => o > st.from && o < i)) st.to = i; else st.from = st.to = i;
        }
      }
      draw();
    };
    app.querySelectorAll("[data-kind]").forEach(el => el.onclick = () => { st.kind = el.dataset.kind; st.step = "idle"; draw(); });
    draw();
  }

  function home() {
    applyTheme();
    const HOME_ICONS = homeIcons();
    const both = (salon, rent) => `<span data-for="salon">${salon}</span><span data-for="rent" hidden>${rent}</span>`;
    const start = cls => `<a class="hbtn ${cls}" data-for="salon" href="${withLang("?panel&new")}">${T("Provo 10 ditë falas")}</a><a class="hbtn ${cls}" data-for="rent" href="rent/${withLang("?panel")}" hidden>${T("Provo 10 ditë falas")}</a>`;
    const steps = l => `<ol class="hsteps">${l.map(([t, d], i) => `<li><i>${i + 1}</i><span><b>${t}</b><small>${d}</small></span></li>`).join("")}</ol>`;
    app.innerHTML = `<div class="nhome"><header class="hwrap htop"><a class="hlogo" href="${withLang("?" + forced.slice(1))}"><i aria-hidden="true">R</i><span>Rezervation<em>.org</em></span></a>
        <div class="hright">${langs().replace(/<span class="menu-lines"[\s\S]*?<\/span>/, `<span class="hlang">${lang.toUpperCase()} ▾</span>`)}<a class="hlogin" href="${withLang("?panel")}">${T("Kyçu")}</a></div></header>
      <main><section class="hwrap hhero"><div class="hcopy">
          <div role="group" aria-label="${T("Çfarë biznesi ke?")}"><p class="hq">${T("Çfarë biznesi ke?")}</p><div class="hkinds">
            ${[["salon", "Sallon bukurie", "Thonj, flokë, berber"], ["rent", "Rent", "Makina, vila, apartamente"]].map(([k, t, d]) => `<button type="button" data-kind="${k}" aria-pressed="${k === "salon"}">${HOME_ICONS[k]}<b>${T(t)}</b><small>${T(d)}</small></button>`).join("")}</div></div>
          <h1>${T("Klientët rezervojnë vetë. Ti vetëm aprovon.")}</h1>
          <p class="hlead">${T("Vendose linkun në bio të Instagramit dhe prano rezervime 24 orë, pa telefonata.")}</p>
          <div class="hcta">${start("")}<a class="hbtn alt" data-for="salon" href="${withLang("?b=studio-aria&demo=1")}">${T("Shih si e sheh klienti")}</a></div>
          <p class="hprice"><b>${T("Pastaj 13€ në muaj.")}</b> ${T("Pa kartë, pa detyrim.")}</p></div>
        <div class="hstage"><div class="hstage-in"><p class="hq">${T("Zgjidh dizajnin e faqes")}</p><div class="hthemes" id="hthemes"></div>
          <div class="hphone"><div><div class="hscreen"><u aria-hidden="true"></u><div id="hscreen"></div></div></div></div>
          <div class="hnote" id="hnote" aria-live="polite"></div></div></div></section>
      <section class="hband"><div class="hwrap hcols"><div><h2>${T("Si rezervon klienti?")}</h2>${steps([
          [T("Klikon linkun në bio"), both(T("I sheh shërbimet, çmimet dhe orarin tënd."), T("I sheh veturat, çmimet dhe ditët e lira."))],
          [both(T("Zgjedh shërbimin dhe orën"), T("Zgjedh veturën dhe datat")), both(T("Oraret e zëna nuk mund t'i zgjedhë."), T("Ditët e zëna nuk mund t'i zgjedhë."))],
          [T("Lë emrin dhe telefonin"), T("Kërkesa të vjen menjëherë në panel.")]])}</div>
        <div><h2>${T("Çfarë bën ti")}</h2>${steps([
          [both(T("Vendos shërbimet dhe orarin"), T("Shton makinat dhe çmimet")), T("Bllokon edhe ditët kur je pushim.")],
          [T("E ngjit linkun në bio"), T("Me emrin, foton dhe ngjyrat e biznesit tënd.")],
          [T("Aprovon dhe konfirmon"), T("Mesazhi për WhatsApp është gati, ti vetëm e dërgon.")]])}</div></div></section>
      <section class="hwrap hfaq"><h2>${T("Pyetje të shpeshta")}</h2><div>${[
          ["A duhet klienti të hapë llogari?", "Jo. Mjafton emri dhe numri i telefonit."], ["Çfarë ndodh pas 10 ditëve?", "Nëse të kryen punë, vazhdon me 13€ në muaj. Nëse jo, nuk paguan asgjë."],
          ["Po nëse kam biznes tjetër?", "Klinikat dhe trajnimet zgjedhin terminet me orë. Pajisjet me qira zgjedhin rezervimet me ditë."],
          ["A mund ta refuzoj një rezervim?", "Po. Çdo kërkesë pret derisa ti ta aprovosh ose ta anulosh."], ["A duhet t'i tregoj çmimet?", "Jo. Për shërbimet, çmimin mund ta vendosësh ose ta lësh bosh."]
        ].map(([q, x], i) => `<details${i < 2 ? " open" : ""}><summary>${T(q)}</summary><p>${T(x)}</p></details>`).join("")}</div></section>
      <section class="hend"><h2>${T("10 ditë falas, pastaj 13€ në muaj")}</h2><p>${T("Nëse nuk të kryen punë, nuk ke asnjë detyrim.")}</p>${start("sand")}
        <a class="hdemo" data-for="salon" href="${withLang("?panel&demo=1")}">${T("Provoje panelin demo")}</a></section></main>
      <footer class="hwrap hfoot"><nav aria-label="${T("Llojet e rezervimeve")}"><a href="/rezervime-online-saloni/">${T("Sallone")}</a><a href="/rezervime-online-berber/">${T("Berberë")}</a><a href="/rezervime-online-thonj/">${T("Thonj")}</a><a href="/rezervime-online-rent-a-car/">Rent a car</a></nav>
        <a href="mailto:rezervation.org@gmail.com">rezervation.org@gmail.com</a><a class="hkey" href="admin.html" aria-label="Admin" title="Admin">${HOME_ICONS.key}</a></footer></div>`;
    homeDemo();
  }

  /* ---------- Faqja e klientit ---------- */
  // Zbukurimet dhe ikonat e faqes së klientit (SVG, pa skedarë shtesë).
  const svg = (body, vb = "0 0 24 24") => `<svg viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  // Ikonat që biznesi zgjedh për shërbimet: çelësi → [emri, vizatimi].
  const ICONS = {
    scissors: ["Prerje", svg('<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M8 15L18 4M16 15L6 4"/>')],
    comb: ["Krehër", svg('<g transform="rotate(-38 12 12)"><rect x="2" y="7" width="20" height="4.5" rx="1.5" fill="currentColor"/><path d="M4 12v6M6.7 12v6M9.4 12v6M12 12v6M14.6 12v6M17.3 12v6M20 12v6"/></g>')],
    dryer: ["Fën", svg('<circle cx="9" cy="9" r="6"/><circle cx="9" cy="9" r="2"/><path d="M14 6h7v6h-7M8 15l1 6h4l-1-6"/>')],
    curl: ["Ondulim", svg('<path d="M7 3c5 3-5 6 0 9s-5 6 0 9M12 3c5 3-5 6 0 9s-5 6 0 9M17 3c5 3-5 6 0 9s-5 6 0 9"/>')],
    razor: ["Berber", svg('<path d="M3 8l13-4 1 4-13 4zM15 8l-3 4M12 12l7 8a1.8 1.8 0 002.5-2.5L15 11"/>')],
    mustache: ["Mjekër", svg('<path d="M12 11c-2-3-5-2-6 0s-2 3-4 2c1 4 7 5 10 1 3 4 9 3 10-1-2 1-3 0-4-2s-4-3-6 0z"/>')],
    face: ["Fytyrë", svg('<path d="M6 10c0-4 2.500-7 6-7s6 3 6 7c0 3 .5 5 2 6M6 10c0 3-.5 5-2 6M7.500 10c3 0 5.500-1.500 6.500-3.500.5 2 2 3 3 3.500M7.500 10.500c0 4 2 7 4.500 7s4.500-3 4.500-7M9.500 12h1M13.500 12h1M10.500 14.800c1 .6 2 .6 3 0M9 21c1-1 1.500-2 1.500-3.700M15 21c-1-1-1.500-2-1.500-3.700"/>')],
    spa: ["Masazh / Spa", svg('<path d="M12 20c-5 0-9-3-10-8 4 0 8 1 10 5 2-4 6-5 10-5-1 5-5 8-10 8zM12 17c-3-3-4-8 0-13 4 5 3 10 0 13z"/>')],
    nail: ["Thonj", svg('<path d="M9 3h6v7H9zM7 13c0-2 1-3 3-3h4c2 0 3 1 3 3v6c0 1-1 2-2 2H9c-1 0-2-1-2-2zM10 14v4"/>')],
    lipstick: ["Grim", svg('<path d="M9 11V5l6-2v8M8 11h8v4H8zM7 15h10v6H7z"/>')],
    lashes: ["Qerpikë", svg('<path d="M3 10c5 6 13 6 18 0M5 12.500l-2 3M9 14.500l-1 3.500M15 14.500l1 3.500M19 12.500l2 3"/>')],
    tooth: ["Dentist", svg('<path d="M8 3C5 3 4 5.500 4 8c0 3 2 4 2.500 8 .3 3 1 5 2 5 1.500 0 1-6 3.500-6s2 6 3.500 6c1 0 1.700-2 2-5 .5-4 2.500-5 2.500-8 0-2.500-1-5-4-5-2 0-2.500 1-4 1s-2-1-4-1z"/>')],
    medical: ["Klinikë", svg('<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>')],
    gym: ["Trajnim", svg('<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>')],
    car: ["Auto", svg('<path d="M5 16H3v-5l2-5h14l2 5v5h-2M3 11h18M9 16h6"/><circle cx="7" cy="16" r="2"/><circle cx="17" cy="16" r="2"/>')],
    wrench: ["Servis", svg('<path d="M15 3a6 6 0 00-5.500 8L3 17.500 6.500 21l6.500-6.500A6 6 0 0021 9l-4 4-4-1-1-4 4-4a6 6 0 00-1-1z"/>')],
    camera: ["Fotografi", svg('<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>')],
    paw: ["Kafshë", svg('<circle cx="5" cy="11" r="2"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="6" r="2"/><circle cx="19" cy="11" r="2"/><path d="M12 11c-3 0-6 5-5 8s4 1 5 1 4 2 5-1-2-8-5-8z"/>')],
    brush: ["Pastrim / Ngjyrë", svg('<path d="M14 4l6 6-7 4-3-3zM10 11c-3 0-4 2-4 4s-1 4-3 5c4 1 10 0 10-6"/>')],
    star: ["Tjetër", svg('<path d="M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z"/>')]
  };
  // Pa zgjedhje: ylli (te demoja, tri ikonat me radhë).
  const iconOf = (s, i, slug) => ICONS[s.icon] ? s.icon : slug === "biznesi-demo" ? ["scissors", "comb", "face"][i % 3] : "star";
  const iconPicker = (current, id) => `<details class="picker" data-picker="${esc(id)}" data-icon="${current}"><summary><i class="ico">${ICONS[current][1]}</i><span>${T("Ikona")}: <b>${T(ICONS[current][0])}</b></span></summary>
    <div class="icons">${Object.entries(ICONS).map(([k, [n, art]]) => `<button type="button" data-pick="${k}" aria-pressed="${k === current}">${art}<small>${T(n)}</small></button>`).join("")}</div></details>`;
  const CLOCK = svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>');
  const CALENDAR = svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7.500 14h.01M12 14h.01M16.500 14h.01M7.500 17.500h.01M12 17.500h.01"/>');
  const leaf = (x, y, r, s) => `<path transform="translate(${x} ${y}) rotate(${r}) scale(${s})" d="M0 0C14-13 40-14 62 0C40 13 14 13 0 0Z"/>`;
  const DECOR = `<svg class="decor" viewBox="0 0 420 220" preserveAspectRatio="none" aria-hidden="true">
      <path class="blob" d="M0 0H92C130 34 96 70 132 112C158 144 120 190 70 220H0Z"/>
      <path class="wave1" d="M420 52C362 70 372 138 326 165C290 186 250 184 205 220H420Z"/>
      <path class="wave2" d="M420 112C385 126 385 164 342 183C312 196 285 198 250 220H420Z"/>
    </svg><svg class="plant" viewBox="0 0 120 190" aria-hidden="true">
      <path class="stem" d="M-4 186C18 150 26 100 30 40M14 150C45 160 70 172 112 189"/>
      ${leaf(29, 66, -90, 1)}${leaf(27, 92, -36, 1.25)}${leaf(24, 122, -18, 1.3)}${leaf(20, 140, 14, 1.05)}${leaf(26, 90, -128, .9)}${leaf(20, 128, -122, .8)}
    </svg>`;

  async function booking(slug) {
    let biz;
    try { biz = await api("get_business", { p_slug: slug }); }
    catch (e) { app.innerHTML = hero(T("Na vjen keq"), esc(T(e.message))); return; }
    let ig = ""; try { ig = igUser(await api("get_instagram", { p_slug: slug })); } catch (e) {}
    let buf = 0; try { buf = Math.max(0, Math.min(120, +(await api("get_buffer", { p_slug: slug })) || 0)); } catch (e) {}
    let staff = []; try { const r = await api("get_staff", { p_slug: slug }); if (Array.isArray(r)) staff = r; } catch (e) {}
    applyTheme(biz.theme);
    const want = LANG_OF[biz.country];
    if (want && want !== lang && !qs.has("lang") && !saved("rez_lang")) return window.I18N.use(want);
    document.title = biz.name + " · " + T("Rezervo");
    const cur = CUR[biz.country] || "€";
    if (!biz.active) { app.innerHTML = hero(esc(biz.name), T("Rezervimet online nuk janë aktive për momentin.")); return; }

    const days = [...Array(30)].map((_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i); return d; })
      .map(d => ({ d, s: d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) }))
      .filter(x => biz.hours[x.d.getDay()] && !biz.closed.includes(x.s));
    let svc = null, date = days[0] && days[0].s, time = null, busy = [], req = 0, sending = false, stf = null;
    const elig = () => svc ? staff.filter(x => !Array.isArray(x.services) || x.services.includes(svc.id)) : [];

    app.innerHTML = hero(esc(biz.name), T("Rezervo në 3 hapa"), biz.name, biz.photo, true) +
      `<main class="main booking"><div class="wrap">
      ${ig ? `<a class="addr ig" target="_blank" rel="noopener" href="https://www.instagram.com/${esc(ig)}/" title="${T("Hap profilin e biznesit në Instagram")}">📷 @${esc(ig)} · ${T("Shiko në Instagram")}</a>` : ""}
      ${biz.address || mapsLink(biz.maps) ? `<a class="addr" target="_blank" rel="noopener" href="${esc(mapsLink(biz.maps) || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(biz.address))}">📍 ${esc(biz.address || T("Hape në Google Maps"))}</a>` : ""}
      <div class="booking-grid">
      <section class="card" id="c1"><h2><span>1</span>${T("Cilin shërbim dëshironi ta kryeni?")}</h2><div id="svcs"></div><p class="hint">${T("Platforma nuk merr pagesë nga klientët; biznesi i cakton çmimet e shërbimeve dhe paguan abonimin.")}</p></section>
      <section class="card off" id="c2"><h2><span>2</span>${T("Kur dëshironi të vini?")}</h2><div class="body">
        <div id="stf"></div><div class="days" id="days"></div><div class="hint" id="lbl"></div><div class="slots" id="slots"></div></div></section>
      <form class="card off" id="c3" novalidate><h2><span>3</span>${T("Emri dhe telefoni")}</h2><div class="body">
        <input id="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px">
        <input id="nm" autocomplete="name" placeholder="${T("Emri yt")}" maxlength="40">
        <input id="ph" type="tel" autocomplete="tel" placeholder="${T("Numri yt (WhatsApp)")} +383 44 123 456" maxlength="20">
        <input id="ig" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${T("Instagram (opsionale)")} @emri" maxlength="40">
        <div class="hint">${T("Biznesi mund të të shkruajë në WhatsApp për këtë rezervim.")}</div>
        <div class="err" id="err"></div></div></form>
      </div>
      ${note}</div></main>
      <div class="bar"><div class="wrap"><div id="sum" aria-live="polite"></div><button type="button" class="btn alt" id="back" hidden>← ${T("Kthehu")}</button><button type="button" class="btn" id="go"></button></div></div>`;
    let view = 1; // hapi aktual: 1 shërbimi, 2 data/ora, 3 emri
    const stepEl = () => $(["c1", "c2", "c3"][view - 1]);

    function draw() {
      $("sum").innerHTML = svc ? `<b>${[esc(nameOf(svc)), price(svc, cur)].filter(Boolean).join(" · ")}</b>${time === null ? T("Zgjidh ditën dhe orën") : `<span class="when">${CALENDAR}${esc(nice(date))} • ${hm(time)}</span>`}` : `<b>${T("Zgjidh shërbimin")}</b>`;
      $("go").disabled = view === 1 ? !svc : !(svc && time !== null);
      $("go").innerHTML = view < 3 ? `${T("Vazhdo")} <span aria-hidden="true">→</span>` : `${T("Rezervo")} <span aria-hidden="true">→</span>`;
      $("back").hidden = view === 1;
      app.querySelector(".bar").classList.toggle("ready", !!(svc && time !== null));
      $("svcs").innerHTML = biz.services.length ? biz.services.map((s, i) =>
        `<button type="button" class="row" data-s="${esc(s.id)}" aria-pressed="${svc === s}"><i class="ico">${ICONS[iconOf(s, i, slug)][1]}</i><span><b>${esc(nameOf(s))}</b>${s.description ? `<small class="service-description">${esc(T(s.description))}</small>` : ""}<small class="dur">${CLOCK}${+s.dur} ${MIN}</small></span><span class="p">${price(s, cur)}</span></button>`).join("")
        : `<p class="hint">${T("Ende nuk ka shërbime.")}</p>`;
      $("days").innerHTML = days.map(x => `<button type="button" class="day" data-d="${x.s}" aria-pressed="${date === x.s}"><small>${DS[x.d.getDay()]}</small><b>${x.d.getDate()}</b><small class="month">${MN[x.d.getMonth()]}</small></button>`).join("");
      $("stf").innerHTML = staff.length && svc ? `<div class="hint">${T("Punëtori")}</div><div class="days">${[["", T("Çdo punëtor")], ...elig().map(x => [x.id, x.name])].map(([id, nm]) => `<button type="button" class="day" data-st="${esc(id)}" aria-pressed="${(stf || "") === id}"><b>${esc(nm)}</b></button>`).join("")}</div>` : "";
      $("c2").classList.toggle("off", !svc);
      $("c3").classList.toggle("off", !time);
      if (!date) { $("slots").innerHTML = `<div class="hint full">${T("Nuk ka data të lira.")}</div>`; return; }
      if (!svc) return;
      const h = biz.hours[new Date(date + "T12:00").getDay()];
      let out = "", any = false;
      const slotSet = (lo, hi, bs) => {
        const isFree = m => m >= lo && m + svc.dur <= hi && !bs.some(b => b.start < m + svc.dur + buf && m < b.start + b.dur + buf);
        const set = new Set();
        // Orët ecin me hapin e kohëzgjatjes së shërbimit; pas një rezervimi vazhdojnë nga fundi i tij (+buffer).
        for (let m = lo; m + svc.dur <= hi;) {
          const hit = bs.find(b => b.start < m + svc.dur + buf && m < b.start + b.dur + buf);
          if (hit) { m = Math.max(m + 1, hit.start + hit.dur + buf); continue; }
          set.add(m);
          m += svc.dur;
        }
        // Gjithashtu: ora që mbaron pikërisht para rezervimit tjetër (+buffer), që boshllëku të mbushet mirë.
        bs.forEach(b => { const m = b.start - buf - svc.dur; if (isFree(m)) set.add(m); });
        return set;
      };
      let starts;
      if (!staff.length) starts = slotSet(h[0], h[1], busy);
      else {
        // Me punëtorë: secili ka orarin dhe terminet e veta; një orë ofrohet nëse të paktën një punëtor është i lirë.
        starts = new Set();
        const dow = new Date(date + "T12:00").getDay();
        elig().filter(x => !stf || x.id === stf).forEach(x => {
          const w = Array.isArray(x.hours) ? x.hours[dow] : h;
          if (!w) return;
          slotSet(Math.max(h[0], w[0]), Math.min(h[1], w[1]), busy.filter(b => !b.staff || b.staff === x.id)).forEach(m => starts.add(m));
        });
      }
      [...starts].sort((a, b) => a - b).forEach(m => {
        if (date === today() && m <= nowMin() + 30) return;
        any = true;
        out += `<button type="button" class="sl" data-m="${m}" aria-pressed="${time === m}">${hm(m)}</button>`;
      });
      $("lbl").textContent = nice(date);
      $("slots").innerHTML = any ? out : `<div class="hint full">${T("Kjo ditë është e plotë. Zgjidh një tjetër.")}</div>`;
    }
    async function refresh() {
      const mine = ++req;
      $("slots").innerHTML = "";
      if (date && svc) {
        try { const r = await api(staff.length ? "get_busy2" : "get_busy", { p_slug: slug, p_date: date }); if (mine !== req) return; busy = r; }
        catch (e) { $("slots").innerHTML = `<div class="err full">${esc(T(e.message))}</div>`; return; }
      }
      draw();
    }

    app.querySelector("main").addEventListener("click", e => {
      const b = e.target.closest("button[type=button]"); if (!b) return;
      if (b.dataset.s) { svc = biz.services.find(s => s.id === b.dataset.s); time = null; if (stf && !elig().some(x => x.id === stf)) stf = null; draw(); refresh(); }
      else if ("st" in b.dataset) { stf = b.dataset.st || null; time = null; draw(); }
      else if (b.dataset.d) { date = b.dataset.d; time = null; draw(); refresh(); }
      else if (b.dataset.m) { time = +b.dataset.m; draw(); }
    });
    const goStep = n => { view = n; draw(); const el = stepEl(); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); };
    $("back").onclick = () => goStep(Math.max(1, view - 1));
    $("go").onclick = () => { if (view < 3) goStep(view + 1); else $("c3").requestSubmit(); };
    $("c3").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); $("c3").requestSubmit(); } });
    $("c3").addEventListener("submit", async e => {
      e.preventDefault();
      const name = $("nm").value.trim(), phone = $("ph").value.trim(), err = $("err");
      if (name.length < 2) { err.textContent = T("Shkruaj emrin."); return; }
      if (phone.replace(/\D/g, "").length < 8) { err.textContent = T("Shkruaj numrin e telefonit."); return; }
      if (!/^(\+|00)\s*[1-9]/.test(phone)) { err.textContent = T("Shto hyrjen e shtetit para numrit, p.sh. +383, +355 ose +386."); $("ph").focus(); return; }
      const igRaw = $("ig").value.trim(), igv = igUser(igRaw);
      if (igRaw && !igv) { err.textContent = T("Instagram nuk është i saktë."); $("ig").focus(); return; }
      if (time === null || $("hp").value || sending) return;
      sending = true; $("go").disabled = true; err.textContent = "";
      try {
        await api(staff.length ? "book_staff" : "book", { p_slug: slug, p_date: date, p_start: time, p_service: svc.id, ...(staff.length ? { p_staff: stf } : {}), p_name: name, p_phone: phone, p_lang: lang, ...(igv ? { p_instagram: igv } : {}) });
        app.innerHTML = hero(T("U dërgua ✓"), esc(biz.name)) + `<main class="main"><div class="wrap"><section class="card center">
          <h2 class="mid">${esc(nameOf(svc))}</h2><p>${esc(nice(date))} · <b>${hm(time)}</b></p><p>${T("Mezi presim t'ju takojmë")}, ${esc(name)}!</p><p class="hint">${T("Biznesi do ta konfirmojë rezervimin.")}</p>
          <a class="btn" href="?b=${encodeURIComponent(slug)}${forced}">${T("Rezervim tjetër")}</a></section></div></main>`;
        scrollTo(0, 0);
      } catch (x) { sending = false; err.textContent = T(x.message); $("go").disabled = false; time = null; refresh(); }
    });
    draw();
  }

  // E pret foton katrore dhe e zvogëlon (320px JPEG), që të mbetet e lehtë.
  async function shrink(file) {
    const img = await createImageBitmap(file), side = Math.min(img.width, img.height);
    const c = document.createElement("canvas"); c.width = c.height = 320;
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 320, 320);
    g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 320, 320);
    return c.toDataURL("image/jpeg", 0.82);
  }

  /* ---------- Paneli i biznesit ---------- */
  const TK = "rez_token" + (DEMO ? "_demo" : "");
  const getT = () => sessionStorage.getItem(TK);

  // Dy skeda të ndara: "Kyçu" dhe "Regjistrohu" (&new në adresë), secila me një buton të vetin.
  function auth(msg) {
    applyTheme();
    const isNew = new URLSearchParams(location.search).has("new");
    const tab = (on, id, label) => `<button type="button" id="${id}" aria-pressed="${on}">${T(label)}</button>`;
    app.innerHTML = hero(T("Paneli <i>i biznesit</i>"), T(isNew ? "Regjistro biznesin tënd" : "Kyçu në llogarinë tënde")) +
      `<main class="main"><div class="wrap"><form class="card" id="f" novalidate>
      <div class="tabs">${tab(!isNew, "tabin", "Kyçu")}${tab(isNew, "tabnew", "Regjistrohu")}</div>
      ${isNew ? `<p class="hint center">${T("10 ditë falas")}. ${T("Pastaj 13€ në muaj.")} ${T("Pas provës, nëse nuk ju kryen punë, nuk keni asnjë detyrim pagese.")}</p>
      <label class="hint" for="co">${T("Shteti")}</label><select id="co"><option value="XK">${T("Kosovë")}</option><option value="AL">${T("Shqipëri")}</option><option value="TR">${T("Turqi")}</option><option value="DE">${T("Gjermani")}</option><option value="EU">${T("Evropë")}</option></select>` : ""}
      ${isNew ? `<input id="n" placeholder="${T("Emri i biznesit")}" autocomplete="organization" maxlength="50">` : ""}
      <input id="tel" type="${!isNew && DEMO ? "text" : "tel"}" placeholder="${T(isNew ? "Telefoni i biznesit" : DEMO ? "Telefoni ose emri demo" : "Telefoni i biznesit")}" autocomplete="username" maxlength="40">
      <input id="pw" type="password" placeholder="${T("Fjalëkalimi (së paku 8 shenja)")}" autocomplete="${isNew ? "new-password" : "current-password"}" maxlength="72">
      ${isNew ? `<input id="pw2" type="password" placeholder="${T("Përsërit fjalëkalimin")}" autocomplete="new-password" maxlength="72">` : ""}
      <label class="hint show"><input type="checkbox" id="see"> ${T("Shfaq fjalëkalimin")}</label>
      <div class="err" id="err" role="alert">${esc(T(msg || ""))}</div>
      <button class="btn">${T(isNew ? "Regjistro biznesin" : "Kyçu")}</button>
      ${!isNew ? `<button type="button" class="link" id="forgot">${T("Kam harruar fjalëkalimin")}</button>` : ""}
      ${DEMO && !isNew ? `<button type="button" class="btn alt" id="demoin">${T("Hyr në demo (Driteza Nails)")}</button>` : ""}</form>${note}</div></main>`;

    const go = on => {
      const u = new URL(location.href);
      on ? u.searchParams.set("new", "") : u.searchParams.delete("new");
      history.replaceState(null, "", u.href);
      const tel = $("tel").value; auth(); $("tel").value = tel;
    };
    $("tabin").onclick = () => go(false);
    $("tabnew").onclick = () => go(true);
    $("see").onchange = () => { $("pw").type = $("see").checked ? "text" : "password"; if ($("pw2")) $("pw2").type = $("pw").type; };
    if (isNew) {
      const savedCountry = saved("rez_co");
      $("co").value = savedCountry && LANG_OF[savedCountry] === lang ? savedCountry : (lang === "tr" ? "TR" : lang === "de" ? "DE" : "XK");
      $("co").onchange = () => {
        try { localStorage.setItem("rez_co", $("co").value); } catch (e) {}
        const want = LANG_OF[$("co").value];
        if (want !== lang) window.I18N.set(want);
      };
    }

    // pas hyrjes, paneli kalon në gjuhën e shtetit të biznesit
    const finishEnter = async token => {
      const u = new URL(location.href); u.searchParams.delete("new"); history.replaceState(null, "", u.href);
      const own = await api("owner_data", { p_token: token }), want = LANG_OF[own.country];
      if (want && want !== lang) window.I18N.set(want); else panel();
    };
    // Pas regjistrimit: ekrani me të dhënat e hyrjes, që biznesi t'i ruajë (kopjim ose foto).
    const saveCreds = (token, name, phone, password) => {
      app.innerHTML = hero(T("Paneli <i>i biznesit</i>"), T("Ruaji të dhënat e hyrjes")) +
        `<main class="main"><div class="wrap"><section class="card creds">
        <div class="creds-warn" role="alert">⚠️ ${T("Fjalëkalimi nuk mund të rikuperohet. As ne nuk e shohim. Nëse e harron, mund të vendosësh vetëm një të ri me kod, dhe vetëm me numrin e telefonit.")}</div>
        <div class="row"><span><small>${T("Biznesi")}</small><b>${esc(name)}</b></span></div>
        <button type="button" class="row" data-copy="${esc(phone)}"><span><small>${T("Emri i përdoruesit (telefoni)")}</small><b>${esc(phone)}</b></span><em class="badge">${T("Prek për ta kopjuar")}</em></button>
        <button type="button" class="row" data-copy="${esc(password)}"><span><small>${T("Fjalëkalimi")}</small><b id="credpw">${esc(password)}</b></span><em class="badge">${T("Prek për ta kopjuar")}</em></button>
        <div class="creds-acts"><button type="button" class="btn" id="credcopy">📋 ${T("Kopjo të gjitha")}</button><button type="button" class="btn alt" id="credimg">${T("Ruaje si foto")}</button></div>
        <label class="hint show"><input type="checkbox" id="credok"> ${T("I kam ruajtur të dhënat")}</label>
        <button type="button" class="btn" id="credgo" disabled>${T("Vazhdo te paneli")} →</button></section>${note}</div></main>`;
      app.querySelectorAll("[data-copy]").forEach(el => el.onclick = async () => { try { await navigator.clipboard.writeText(el.dataset.copy); toast(T("U kopjua ✓")); } catch (e) { toast(T("Nuk u kopjua. Bëj foto të ekranit.")); } });
      $("credok").onchange = () => { $("credgo").disabled = !$("credok").checked; };
      $("credcopy").onclick = async () => {
        const txt = `${name}\n${T("Emri i përdoruesit (telefoni)")}: ${phone}\n${T("Fjalëkalimi")}: ${password}`;
        try { await navigator.clipboard.writeText(txt); toast(T("U kopjua ✓")); } catch (e) { toast(T("Nuk u kopjua. Bëj foto të ekranit.")); }
      };
      $("credimg").onclick = () => {
        const c = document.createElement("canvas"), W = 900, H = 520; c.width = W; c.height = H;
        const g = c.getContext("2d");
        g.fillStyle = "#fffdf9"; g.fillRect(0, 0, W, H); g.fillStyle = "#1f4535"; g.fillRect(0, 0, W, 16);
        g.fillStyle = "#1f2a24"; g.font = "600 40px Georgia,serif"; g.fillText(name.slice(0, 34), 50, 90);
        g.fillStyle = "#6f776f"; g.font = "600 22px sans-serif"; g.fillText(T("Emri i përdoruesit (telefoni)"), 50, 160);
        g.fillStyle = "#1f2a24"; g.font = "700 38px sans-serif"; g.fillText(phone, 50, 210);
        g.fillStyle = "#6f776f"; g.font = "600 22px sans-serif"; g.fillText(T("Fjalëkalimi"), 50, 275);
        g.fillStyle = "#1f2a24"; g.font = "700 38px monospace"; g.fillText(password, 50, 325);
        g.fillStyle = "#b45309"; g.font = "600 19px sans-serif"; g.fillText("⚠ " + T("Fjalëkalimi nuk mund të rikuperohet."), 50, 400);
        g.fillStyle = "#6f776f"; g.font = "16px sans-serif"; g.fillText(location.origin === "null" ? "" : location.origin, 50, 470);
        const a = document.createElement("a"); a.href = c.toDataURL("image/png"); a.download = "te-dhenat-e-hyrjes.png"; a.click();
        toast(T("Fotoja u ruajt ✓"));
      };
      $("credgo").onclick = () => finishEnter(token).catch(x => toast(T(x.message)));
    };
    const enter = async (kind, args) => {
      try {
        const r = await api(kind, args);
        sessionStorage.setItem(TK, r.token);
        if (kind === "register") return saveCreds(r.token, args.p_name, args.p_phone, args.p_password);
        await finishEnter(r.token);
      }
      catch (x) { const e = $("err"); if (e) e.textContent = T(x.message); }
    };
    if ($("forgot")) $("forgot").onclick = () => forgot();
    if ($("demoin")) $("demoin").onclick = () => enter("demo_login", {});
    $("f").onsubmit = e => {
      e.preventDefault();
      const p_phone = $("tel").value.trim(), p_password = $("pw").value;
      const bad = m => { $("err").textContent = T(m); };
      const p_name = isNew ? $("n").value.trim() : "";
      if (isNew && p_name.length < 3) return bad("Emri i biznesit duhet të ketë 3 deri 50 shkronja.");
      if (p_phone.replace(/\D/g, "").length < 8) return bad("Shkruaj telefonin e biznesit.");
      if (p_password.length < 8) return bad("Fjalëkalimi duhet së paku 8 shenja.");
      if (!isNew) return enter("login", { p_phone, p_password });
      if ($("pw2").value !== p_password) { $("pw2").focus(); return bad("Fjalëkalimet nuk përputhen."); }
      enter("register", { p_name, p_password, p_phone, p_country: $("co").value });
    };
  }

  // Fjalëkalimi i harruar: emri + numri → kod 6-shifror → fjalëkalim i ri.
  function forgot(phone = "", sent = null) {
    app.innerHTML = hero(T("Paneli <i>i biznesit</i>"), T("Fjalëkalim i ri")) +
      `<main class="main"><div class="wrap"><form class="card" id="f" novalidate>
      ${sent ? `<p class="hint">${sent.demo_code ? T("Demo: kodi yt është") + " <b>" + esc(sent.demo_code) + "</b>" : T(window.CONFIG.SMS ? "Nëse numri përputhet, do ta marrësh kodin me SMS." : "Nëse numri përputhet, do ta marrësh kodin në WhatsApp.")}</p>
      <input id="code" inputmode="numeric" autocomplete="one-time-code" placeholder="${T("Kodi 6-shifror")}" maxlength="6">
      <input id="pw" type="password" autocomplete="new-password" placeholder="${T("Fjalëkalimi i ri (së paku 8 shenja)")}" maxlength="72">
      <input id="pw2" type="password" autocomplete="new-password" placeholder="${T("Përsërit fjalëkalimin")}" maxlength="72">`
      : `<input id="tel" type="tel" autocomplete="tel" placeholder="${T("Telefoni i biznesit")}" maxlength="20">`}
      <div class="err" id="err" role="alert"></div>
      <button class="btn">${T(sent ? "Ruaj fjalëkalimin" : "Merr kodin")}</button>
      <button type="button" class="btn alt" id="back">${T("Kthehu te kyçja")}</button></form>${note}</div></main>`;
    $("back").onclick = () => auth();
    $("f").onsubmit = async e => {
      e.preventDefault();
      try {
        if (!sent) {
          const tel = $("tel").value.trim();
          if (tel.replace(/\D/g, "").length < 8) return void ($("err").textContent = T("Shkruaj telefonin e biznesit."));
          const r = await api("request_reset", { p_phone: tel });
          // në demo, pa përputhje s'ka kod për ta treguar
          if (DEMO && !r.demo_code) return void ($("err").textContent = T("Ky numër nuk gjendet."));
          forgot(tel, r);
        } else {
          if ($("pw2").value !== $("pw").value) return void ($("err").textContent = T("Fjalëkalimet nuk përputhen."));
          const r = await api("reset_password", { p_phone: phone, p_code: $("code").value.trim(), p_password: $("pw").value });
          sessionStorage.setItem(TK, r.token); panel();
        }
      } catch (x) { $("err").textContent = T(x.message); }
    };
  }

  // Kur ndërron dita, paneli rifreskohet vetë që "Agjenda sot" të tregojë ditën e re.
  // Faqet me formularë nuk preken, që të mos humbin ndryshimet e paruajtura.
  let shownDay = null;
  const newDay = () => {
    const list = $("seca") && $("secb");
    if (list && shownDay !== today() && (!$("seca").hidden || !$("secb").hidden)) { shownDay = today(); panel(); }
  };
  setInterval(newDay, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) newDay(); });
  /* ---------- Njoftimi për rezervim të ri (punon sa paneli është i hapur) ---------- */
  const baseTitle = document.title, alerted = new Set();
  let audio = null;
  const seenKey = slug => "rez_seen_" + slug;
  const readSeen = slug => { try { return JSON.parse(localStorage.getItem(seenKey(slug))); } catch (e) { return null; } };
  const writeSeen = (slug, ids) => { try { localStorage.setItem(seenKey(slug), JSON.stringify(ids.slice(-500))); } catch (e) {} };
  const beep = () => {
    if (!audio) return;
    [0, .25].forEach(t => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = 880; g.gain.value = .2; o.connect(g).connect(audio.destination);
      o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .15);
    });
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  };
  // Zëri lejohet nga shfletuesi vetëm pas një klikimi.
  const unlockAudio = () => {
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) {}
  };
  document.addEventListener("click", unlockAudio);
  const canNotify = () => "Notification" in window && window.isSecureContext;
  const systemNotify = async body => {
    if (!canNotify() || Notification.permission !== "granted") return;
    const title = T("Rezervim i ri");
    try {
      const reg = await navigator.serviceWorker.register("sw.js");
      await navigator.serviceWorker.ready;
      await reg.showNotification(title, { body, tag: "rezervim" });
    } catch (e) { try { new Notification(title, { body, tag: "rezervim" }); } catch (x) {} }
  };
  // Lista e njoftimeve qëndron lart te paneli: rezervimet e fundit dhe para sa kohe janë bërë.
  let notifOpen = false, notifFresh = [];
  // Zgjedhjet e panelit që mbahen pas çdo rifreskimi.
  let panelFilter = "pending", openSvc = null, calKeep = null;
  const showFilter = () => {
    app.querySelectorAll("[data-filter]").forEach(el => el.setAttribute("aria-pressed", el.dataset.filter === panelFilter));
    app.querySelectorAll("[data-flist]").forEach(el => el.hidden = el.dataset.flist !== panelFilter);
  };
  const NAV = {
    seca: svg('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400"/>'),
    secb: svg('<path d="M4 13 6.500 5h11L20 13v6H4zM4 13h5l1 2.500h4l1-2.500h5"/>'), cal: CALENDAR, more: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    fs: svg('<path d="M4 4h8l8 8-8 8-8-8zM8.500 8.500h.01"/>'), fh: CLOCK, fb: svg('<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>'),
    prof: svg('<circle cx="12" cy="8.500" r="3.800"/><path d="M4.500 20c1-4 4-5.500 7.500-5.500s6.500 1.500 7.500 5.500"/>'), chat: svg('<path d="M4 5h16v11H10l-4 4v-4H4z"/>')
  };
  // Data dhe ora kur ka ardhur njoftimi.
  const came = iso => {
    const d = new Date(iso);
    return d.getDate() + " " + MN[d.getMonth()] + " · " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  };
  const recent = b => b.bookings.filter(x => x.kind !== "block" && (!x.is_demo || x.test) && x.created_at)
    .sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at)).slice(0, 10);
  function checkNew(b) {
    const box = $("notifs"); if (!box) return;
    const list = recent(b);
    let seen = readSeen(b.slug);
    if (!seen) { seen = list.map(x => x.id); writeSeen(b.slug, seen); }
    const fresh = list.filter(x => !x.is_demo && !seen.includes(x.id));
    if (notifOpen && fresh.length) { notifFresh = notifFresh.concat(fresh.map(x => x.id)); writeSeen(b.slug, seen.concat(fresh.map(x => x.id))); }
    const count = notifOpen ? 0 : fresh.length;
    document.title = (count ? "(" + count + ") " : "") + baseTitle;
    box.innerHTML = `<button type="button" id="notifhead" aria-expanded="${notifOpen}"><span>🔔 ${T("Njoftimet")}</span>${count ? `<b class="count">${count}</b>` : ""}<small>${list.length ? esc(came(list[0].created_at)) : ""}</small><i aria-hidden="true">${notifOpen ? "▲" : "▼"}</i></button>` +
      (notifOpen ? `<div class="nlist">${list.length ? list.map(x => `<button type="button" class="row${notifFresh.includes(x.id) ? " fresh" : ""}" data-notif="${esc(x.id)}"><span><b>${esc(x.client)} — ${esc(x.service)}</b><small>${esc(nice(x.date))} · ${hm(x.start)}</small><small class="when">${esc(came(x.created_at))}</small></span></button>`).join("") : `<p class="hint">${T("Ende asnjë rezervim.")}</p>`}</div>` : "");
    $("notifhead").onclick = () => {
      notifOpen = !notifOpen;
      notifFresh = notifOpen ? fresh.map(x => x.id) : [];
      if (notifOpen) writeSeen(b.slug, seen.concat(notifFresh));
      checkNew(b);
    };
    box.querySelectorAll("[data-notif]").forEach(el => el.onclick = () => { panelFilter = "all"; showFilter(); app.querySelector('[data-go="secb"]').click(); });
    const unheard = fresh.filter(x => !alerted.has(x.id));
    if (!unheard.length) return;
    unheard.forEach(x => alerted.add(x.id));
    beep();
    systemNotify(unheard[0].client + " · " + nice(unheard[0].date) + " · " + hm(unheard[0].start));
  }
  setInterval(async () => {
    if (!getT() || !$("seca")) return;
    let b;
    try { b = await api("owner_data", { p_token: getT() }); } catch (e) { return; }
    if ($("seca")) checkNew(b);
  }, 30000);
  async function panel() {
    if (!getT() || new URLSearchParams(location.search).has("new")) return auth();
    let b;
    try { b = await api("owner_data", { p_token: getT() }); }
    catch (e) { sessionStorage.removeItem(TK); return auth(e.message); }
    let ig = ""; try { ig = igUser(await api("get_instagram", { p_slug: b.slug })); } catch (e) {}
    let buf = 0; try { buf = Math.max(0, Math.min(120, +(await api("get_buffer", { p_slug: b.slug })) || 0)); } catch (e) {}
    let staffList = null; try { const r = await api("owner_staff", { p_token: getT() }); if (Array.isArray(r)) staffList = r; } catch (e) {}
    let chatUnread = 0; try { chatUnread = +(await api("support_thread", { p_token: getT(), p_mark: false })).unread || 0; } catch (e) {}
    const link = location.origin === "null" ? location.href.split("?")[0] : location.origin + location.pathname.replace(/index\.html$/, "");
    // Online (domain real): linku i shkurtër /emri. Lokalisht ose në demo mbetet ?b=emri.
    const shortOk = /^https?:$/.test(location.protocol) && !/^(localhost|127\.|\[::1\])/.test(location.hostname) && !forced;
    const url = shortOk ? link + b.slug : link + "?b=" + b.slug + forced;
    const wa = p => { let d = p.replace(/\D/g, ""); if (p.trim().startsWith("+")) return d; if (d.startsWith("00")) return d.slice(2); if (d.startsWith("0")) return b.cc + d.slice(1); return d; };
    const cur = CUR[b.country] || "€";
    const left = b.active_until ? Math.round((new Date(b.active_until + "T12:00") - new Date(today() + "T12:00")) / 864e5) : null;
    const all = b.bookings.slice().sort((x, y) => x.date.localeCompare(y.date) || x.start - y.start);
    const list = all.filter(x => x.kind !== "block"), blocks = all.filter(x => x.kind === "block");
    const demoBookings = list.filter(x => x.is_demo).length;

    const STATUS = { pending: "Në pritje", approved: "Aprovuar", cancelled: "Anuluar" };
    const waUrl = x => "https://wa.me/" + wa(x.phone || "") + "?text=" + encodeURIComponent((WA[x.lang] || WA.sq)(x.client, b.name, niceIn(x.lang, x.date), hm(x.start), STATUS[x.status] ? x.status : "pending", x.service));
    const stName = id => { const m = (staffList || []).find(y => y.id === id); return m ? m.name : ""; };
    const phoneLink = x => (x.staff_id && stName(x.staff_id) ? `<small>👤 ${esc(stName(x.staff_id))}</small>` : "") + (x.phone ? `<small>📞 <a class="tel" target="_blank" rel="noopener" href="${esc(waUrl(x))}">${esc(x.phone)}</a></small>` : "")
      + (igUser(x.instagram) ? `<small>📷 <a class="tel" target="_blank" rel="noopener" href="https://www.instagram.com/${esc(igUser(x.instagram))}/">@${esc(igUser(x.instagram))}</a></small>` : "");
    const staffCard = (x, i) => {
      const own = !!(x && Array.isArray(x.hours)), sel = !x || !Array.isArray(x.services) ? null : x.services;
      const body = `<div class="svc-body"><input data-sf="name" value="${esc(x ? x.name : "")}" maxlength="40" placeholder="${T("Emri i punëtorit")}" aria-label="${T("Emri i punëtorit")}">
        <label class="hint"><input type="checkbox" data-sf="own" ${own ? "checked" : ""}> ${T("Orar i veçantë (përndryshe si orari i biznesit)")}</label>
        <div data-sf="hours" ${own ? "" : "hidden"}>${[1, 2, 3, 4, 5, 6, 0].map(d => { const h = own ? x.hours[d] : b.hours[d]; return `<div class="hrow"><label><input type="checkbox" data-sf="on${d}" ${h ? "checked" : ""}> ${DN[d]}</label>${timeSelect("sfo" + i + "_" + d, h ? h[0] : 540)}${timeSelect("sfz" + i + "_" + d, h ? h[1] : 1020)}</div>`; }).join("")}</div>
        <div class="hint">${T("Shërbimet që i kryen")}</div>
        ${b.services.map(s => `<label class="hint"><input type="checkbox" data-sf-svc="${esc(s.id)}" ${!sel || sel.includes(s.id) ? "checked" : ""}> ${esc(nameOf(s))}</label>`).join("")}
        <div class="service-actions"><button type="button" class="chip" data-sfsave="${i}">${T("Ruaj")}</button>${x ? `<button type="button" class="chip service-delete" data-sfdel="${esc(x.id)}">${T("Fshij")}</button>` : ""}</div></div>`;
      return x ? `<details class="svc" data-sfcard="${i}"><summary><b>${esc(x.name)}</b></summary>${body}</details>` : `<div data-sfcard="n">${body}</div>`;
    };
    const bookingRow = x => {
      const st = STATUS[x.status] ? x.status : "pending", id = esc(x.id);
      const pend = st === "pending";
      const waBtn = st === "cancelled" ? (x.phone ? `<a class="chip" target="_blank" rel="noopener" href="${esc(waUrl(x))}">WhatsApp</a>` : "")
        : `<a class="chip wa${pend ? " main-act" : ""}" target="_blank" rel="noopener" data-conf="${id}" title="${pend ? T("Aprovon rezervimin dhe hap WhatsApp-in me mesazhin gati.") : T("Hap WhatsApp-in me mesazhin e konfirmimit gati.")}" href="${esc(waUrl({ ...x, status: "approved" }))}">${pend ? "✓ " + T("Aprovo me WhatsApp") : T("Dërgo konfirmimin në WhatsApp (opsionale)")}</a>`;
      const actions = `<span class="acts">${waBtn}
        ${pend ? `<button type="button" class="chip ok" data-ok="${id}" title="${T("Aprovon rezervimin; klienti nuk njoftohet vetë.")}">${T("Aprovo")}</button>` : ""}
        ${st === "cancelled" ? `<button type="button" class="chip ok" data-back="${id}" title="${T("Kthen rezervimin në pritje.")}">${T("Rikthe")}</button>` : `<button type="button" class="chip no" data-no="${id}" title="${T("Anulon rezervimin; ora ose datat lirohen.")}">${T("Anulo")}</button>`}
        <details class="more-acts"><summary aria-label="${T("Më shumë")}">⋯</summary><button type="button" class="chip no" data-delb="${id}" title="${T("Fshin rezervimin përgjithmonë.")}">${T("Fshij")}</button></details></span>`;
      return `<div class="row bk ${st}"><span><b>${esc(nice(x.date))} · ${hm(x.start)}</b>
        <small>${esc(x.client)} — ${esc(x.service)}</small>${phoneLink(x)}</span><em class="badge">${x.is_demo ? T("Shembull") + " · " : ""}${T(STATUS[st])}</em>
        ${actions}</div>`;
    };

    applyTheme(b.theme);
    shownDay = today();
    const notifyOn = canNotify() && Notification.permission === "granted";
    // Agjenda: vetëm terminet e aprovuara për sot, sipas orës.
    const agenda = list.filter(x => x.status === "approved" && x.date === today());
    const agendaRow = x => `<div class="row bk approved"><span><b>${hm(x.start)} – ${hm(x.start + x.dur)}</b>
      <small>${esc(x.client)} — ${esc(x.service)}</small>${phoneLink(x)}</span><em class="badge">${x.is_demo ? T("Shembull") + " · " : ""}${T("Aprovuar")}</em></div>`;

    // Sa rezervime ka për sot (pa të anuluarat).
    const todays = list.filter(x => x.date === today());
    const isPend = x => (STATUS[x.status] ? x.status : "pending") === "pending";
    const todayPend = todays.filter(isPend), nextPend = list.filter(x => isPend(x) && x.date > today()), pendCount = todayPend.length + nextPend.length;
    // Rezervimet: ato që vijnë janë të parat; të kaluarat poshtë, më e reja e para.
    const bookingList = pick => {
      const l = list.filter(pick), next = l.filter(x => x.date >= today()), past = l.filter(x => x.date < today()).reverse();
      return (next.length ? next.map(bookingRow).join("") : `<p class="hint">${T(list.length ? "Këtu nuk ka rezervime të ardhshme." : "Ende asnjë rezervim.")}</p>`)
        + (past.length ? `<h3 class="sub">${T("Të kaluara")} <b class="count quiet">${past.length}</b></h3>` + past.map(bookingRow).join("") : "");
    };
    const FILTERS = [["pending", "Në pritje", isPend], ["approved", "Aprovuar", x => x.status === "approved"], ["all", "Të gjitha", () => true]];

    app.innerHTML = hero(esc(b.name), left === null ? T("Paneli i biznesit") : left < 0 ? T("Abonimi ka skaduar") : T("Ditë të mbetura") + ": " + left, b.name, b.photo) +
      `<main class="main panelx"><div class="wrap">
      ${left !== null && left < 0 ? `<section class="card"><div class="err">${T("Klientët nuk mund të rezervojnë derisa të paguhet abonimi (13€ në muaj).")}</div></section>` : ""}
      ${left !== null && left <= 7 && window.CONFIG.BANK_IBAN ? `<section class="card"><h2>${T("Paguaj me bankë")}</h2>
        ${[["Marrësi", window.CONFIG.BANK_NAME || "—"], ["IBAN", window.CONFIG.BANK_IBAN || "—"], ["Shuma", "13 €"], ["Përshkrimi", b.name + " " + b.phone]].map(([k, v]) => `<div class="row"><span><small>${T(k)}</small><b>${esc(v)}</b></span></div>`).join("")}
        <p class="hint">${T("Abonimi aktivizohet pasi të arrijë pagesa në bankë.")}</p></section>` : left !== null && left <= 7 ? `<section class="card"><h2>${T("Rinovo abonimin")}</h2><p class="hint">${T("Shkruaji adminit te Ndihmë dhe ai të dërgon llogarinë bankare për pagesën (13€ në muaj).")}</p><button type="button" class="btn" data-go="chat">${T("Hap Ndihmë")}</button></section>` : ""}
      ${b.blocked ? `<section class="card"><div class="err">${T("Llogaria është ndalur. Kontakto platformën.")}</div></section>` : b.approved === false ? `<section class="card"><p class="hint center">${T("Biznesi pret miratimin. Klientët do të mund të rezervojnë pasi të miratohet.")}</p></section>` : ""}
      <section id="notifs"></section>
      <nav class="pnav" aria-label="${T("Menyja")}">${[["seca", "Sot"], ["secb", "Rezervimet"], ["cal", "Kalendari"], ["more", "Më shumë"]].map(([id, t]) => `<button type="button" data-go="${id}"><i aria-hidden="true">${NAV[id]}</i><span>${T(t)}</span>${id === "secb" && pendCount ? `<b class="count">${pendCount}</b>` : ""}${id === "more" && chatUnread ? `<b class="count" data-chatbadge>${chatUnread}</b>` : ""}</button>`).join("")}</nav>
      <button type="button" class="pback" id="pback" data-go="more" hidden>‹ ${T("Më shumë")}</button>
      <section data-page="more" class="card pmore" id="more"><h2>${T("Më shumë")}</h2>${[["fs", "Shërbimet", "Emri, koha dhe çmimi"], ["fh", "Orari", "Ditët e punës, pushimet, adresa dhe Instagrami"], ["fb", "Blloko orar", "Orë që nuk je i lirë"], ...(staffList ? [["fst", "Punëtorët", "Orari dhe shërbimet e secilit"]] : []), ["prof", "Profili", "Emri, fotoja, dizajni dhe linku"], ["chat", "Ndihmë", "Na shkruaj për çdo problem"]].map(([id, t, d]) => `<button type="button" class="mrow" data-go="${id}"><i aria-hidden="true">${NAV[id] || NAV.prof}</i><span><b>${T(t)}</b><small>${T(d)}</small></span>${id === "chat" && chatUnread ? `<b class="count" data-chatbadge>${chatUnread}</b>` : ""}<em aria-hidden="true">›</em></button>`).join("")}</section>
      <section data-page="seca" class="card" id="seca"><p class="hint">${esc(nice(today()))} ${today().slice(0, 4)}</p>
        ${todayPend.length ? `<h2>${T("Presin aprovimin")} <b class="count">${todayPend.length}</b></h2>${todayPend.map(bookingRow).join("")}` : ""}
        ${nextPend.length ? `<button type="button" class="btn alt" id="nextpend">${T("Kërkesa për ditët tjera")}: ${nextPend.length}</button>` : ""}
        ${todayPend.length ? `<h3 class="sub">${T("Agjenda sot")}</h3>` : `<h2>${T("Agjenda sot")}</h2>`}
        ${agenda.length ? agenda.map(agendaRow).join("") : `<p class="hint">${T("Nuk ka termine të aprovuara për sot.")}</p>`}
        <div class="notif-box"><button type="button" class="btn alt" id="notif">🔔 ${T(notifyOn ? "Njoftimet janë aktive · Provo" : "Aktivizo njoftimet")}</button><p class="hint" id="notifmsg">${T("Njoftimet vijnë sa kohë paneli është i hapur.")}</p></div></section>

      <section data-page="prof" class="card identity-card"><h2>${T("Identiteti i biznesit")}</h2>
        <div class="identity-profile">
          <label class="identity-upload" title="${T("Zgjidh foton")}">
            ${b.photo ? `<img src="${esc(b.photo)}" alt="${esc(b.name)}">` : `<span class="initial">${esc([...b.name][0].toUpperCase())}</span>`}
            <span class="change">${T("Ndrysho")}</span>
            <input type="file" id="photo" accept="image/*">
          </label>
          <div class="identity-copy"><small>${T("Emri i biznesit")}</small><input id="bname" class="identity-name" value="${esc(b.name)}" maxlength="50" autocomplete="organization" aria-label="${T("Emri i biznesit")}">
            <button class="btn" type="button" id="savename" disabled>${T("Ruaj emrin")}</button><div class="err" id="nameerr"></div></div>
        </div>
        ${b.photo ? `<div class="identity-actions"><button class="btn alt" id="nophoto">${T("Hiq foton")}</button><button class="btn" type="button" id="choosephoto">${T("Zgjidh foton")}</button></div>` : `<div class="identity-actions"><span></span><button class="btn" type="button" id="choosephoto">${T("Zgjidh foton")}</button></div>`}</section>

      <section data-page="prof" class="card"><h2>${T("Dizajni i faqes")}</h2><p class="hint">${T("Zgjidh si duket faqja jote për klientët.")}</p>
        <div class="themes">${THEMES.map(([id, name, c1, c2]) => `<button type="button" data-theme-pick="${id}" aria-pressed="${(b.theme || "emerald") === id}"><i style="background:linear-gradient(135deg,${c1} 60%,${c2} 60%)"></i>${T(name)}</button>`).join("")}</div>
        <button type="button" class="btn" id="savetheme" disabled>${T("Ruaj dizajnin")}</button></section>

      <section data-page="prof" class="card"><h2>${T("Linku yt për bio")}</h2>
        <input id="url" readonly value="${esc(url)}">
        <button class="btn" id="copy">${T("Kopjo linkun")}</button><a class="btn alt" href="${esc(url)}" target="_blank">${T("Hape faqen")}</a></section>

      <section data-page="chat" class="card chat-card" id="chat"><h2>${T("Ke nevojë për ndihmë?")}</h2><p class="hint">${T("Na shkruaj problemin dhe, nëse do, ngarko një foto ose screenshot që ta shohim. Të përgjigjemi këtu.")}</p>
        <div class="chat-thread" id="chatthread" aria-live="polite"></div>
        <div class="chat-preview" id="chatprev" hidden><img id="chatprevimg" alt=""><button type="button" class="chip" id="chatprevx">${T("Hiq")}</button></div>
        <form id="chatform" class="chat-form"><textarea id="chatmsg" rows="2" maxlength="1000" placeholder="${T("Shkruaj problemin...")}"></textarea><label class="chip chat-photo" title="${T("Ngarko foto")}">${T("Foto")}<input type="file" id="chatfile" accept="image/*" hidden></label><button class="btn" id="chatsend">${T("Dërgo")}</button></form><div class="err" id="chaterr" role="alert"></div></section>
      <section data-page="cal" class="card" id="cal"><h2>${T("Kalendari")}</h2><p class="hint">${T("Prek një ditë për të parë terminet.")}</p><div class="cal-nav"><button type="button" class="chip" id="calprev" aria-label="‹">‹</button><b id="caltitle"></b><button type="button" class="chip" id="calnext" aria-label="›">›</button></div><div class="cal-grid" id="calgrid"></div>
        <p class="hint cal-legend"><i class="cal-key free"></i>${T("E lirë")} <i class="cal-key busy"></i>${T("E zënë")} <i class="cal-key off"></i>${T("Pushim")}</p><div id="caldet"></div></section>
      <section data-page="secb" class="card" id="secb"><h2>${T("Rezervimet")}</h2>${demoBookings ? `<p class="hint">${T("Këto janë rezervime shembull. Detajet e klientëve nuk shfaqen; në demo disa orare mund të duken të zëna.")}</p><button type="button" class="btn alt" id="cleardemo">${T("Hiq rezervimet shembull")}</button>` : ""}
        <div class="pfilter" role="group" aria-label="${T("Rezervimet")}">${FILTERS.map(([id, t]) => `<button type="button" data-filter="${id}">${T(t)}</button>`).join("")}</div>
        ${FILTERS.map(([id, , pick]) => `<div data-flist="${id}" hidden>${bookingList(pick)}</div>`).join("")}</section>

      <form data-page="fs" class="card" id="fs"><h2>${T("Shërbimet dhe çmimet")}</h2><p class="hint">${T("Platforma nuk merr pagesë nga klientët; biznesi i cakton çmimet e shërbimeve dhe paguan abonimin.")}</p>${b.services.map((s, i) => `<details class="svc" data-svc="${esc(s.id)}"${openSvc === s.id ? " open" : ""}><summary><i class="ico">${ICONS[iconOf(s, i, b.slug)][1]}</i><span><b>${esc(nameOf(s))}</b><small>${+s.dur} ${T("min")}</small></span><strong>${s.price === null || s.price === undefined || s.price === "" ? "" : esc(s.price) + esc(cur.trim())}</strong></summary><div class="service-edit">
        <input data-service-name="${esc(s.id)}" value="${esc(nameOf(s))}" maxlength="60" aria-label="${T("Emri i shërbimit")}">
        ${iconPicker(iconOf(s, i, b.slug), s.id)}
        <label class="dur-field">${T("Kohëzgjatja (minuta)")}<input data-service-dur="${esc(s.id)}" type="number" min="15" max="480" step="15" value="${+s.dur}"></label>
        <label class="dur-field">${T("Çmimi (opsional)")} ${cur.trim()}<input data-service-price="${esc(s.id)}" type="number" min="0" step="0.5" value="${s.price === null || s.price === undefined ? "" : esc(s.price)}" placeholder="${T("p.sh.")} 10"></label>
        <label class="service-detail-field">${T("Detajet e shërbimit (opsionale)")}<textarea data-service-description="${esc(s.id)}" maxlength="300" rows="2" placeholder="${T("Përshkruaj çfarë përfshihet")}">${esc(s.description || "")}</textarea></label>
        <div class="service-actions"><button type="button" class="chip service-save" data-eds="${esc(s.id)}">${T("Ruaj")}</button><button type="button" class="chip service-delete" data-dels="${esc(s.id)}">${T("Fshij")}</button></div>
      </div></details>`).join("")}
        <details class="svc svc-new"${b.services.length ? "" : " open"}><summary><b>+ ${T("Shto shërbimin")}</b></summary><div class="svc-body">
        <input id="sn" placeholder="${T("Emri i shërbimit")}" required maxlength="60">
        ${iconPicker("star", "new")}
        <label class="service-detail-field">${T("Detajet e shërbimit (opsionale)")}<textarea id="sdesc" maxlength="300" rows="2" placeholder="${T("Përshkruaj çfarë përfshihet")}"></textarea></label>
        <div class="two"><label class="dur-field">${T("Kohëzgjatja (minuta)")}<input id="sd" type="number" min="15" max="480" step="15" placeholder="${T("p.sh.")} 30" required></label><label class="dur-field">${T("Çmimi (opsional)")} ${cur.trim()}<input id="sp" type="number" min="0" step="0.5" placeholder="${T("p.sh.")} 10"></label></div>
        <button class="btn">${T("Shto shërbimin")}</button></div></details></form>

      <form data-page="fh" class="card" id="fh"><h2>${T("Orari dhe të dhënat")}</h2>
        ${[1, 2, 3, 4, 5, 6, 0].map(d => { const h = b.hours[d]; return `<div class="hrow"><label><input type="checkbox" id="on${d}" ${h ? "checked" : ""}> ${DN[d]}</label>
          ${timeSelect("o" + d, h ? h[0] : 540)}${timeSelect("z" + d, h ? h[1] : 1020)}</div>`; }).join("")}
        <label class="hint">${T("A ke nevojë për pushim? Blloko terminet")}</label><input id="cl" type="hidden" value="${esc(b.closed.join(", "))}">
        ${[["a", "Prej"], ["z", "Deri"]].map(([p, t]) => `<small class="hint">${T(t)}</small><div class="offdate">
          <select id="off-${p}d" aria-label="${T(t)} – ${T("Data")}">${[...Array(31)].map((_, i) => `<option value="${i + 1}"${i + 1 === +today().slice(8) ? " selected" : ""}>${i + 1}</option>`).join("")}</select>
          <select id="off-${p}m" aria-label="${T(t)} – ${T("Muaji")}">${MN.map((m, i) => `<option value="${i + 1}"${i + 1 === +today().slice(5, 7) ? " selected" : ""}>${m}</option>`).join("")}</select>
          <select id="off-${p}y" aria-label="${T(t)} – ${T("Viti")}">${[0, 1, 2].map(i => `<option>${+today().slice(0, 4) + i}</option>`).join("")}</select>
        </div>`).join("")}
        <button type="button" class="btn alt" id="addoff">${T("Shto pushimin")}</button>
        <div id="offlist"></div>
        <label class="hint" for="buf">${T("Pauzë mes termineve")}</label><select id="buf">${[0, 5, 10, 15, 20, 30, 45, 60].map(m => `<option value="${m}"${m === buf ? " selected" : ""}>${m ? m + " " + T("min") : T("Pa pauzë")}</option>`).join("")}</select>
        <p class="hint">${T("Klientët nuk mund të rezervojnë menjëherë para ose pas një termini; ora lirohet pas pauzës.")}</p>
        <label class="hint" for="ad">${T("Adresa (klientët e shohin)")}</label><input id="ad" autocomplete="street-address" maxlength="120" placeholder="${T("Rruga, numri, qyteti")}" value="${esc(b.address || "")}">
        <label class="hint" for="ig">${T("Instagram (përdoruesi ose linku i profilit)")}</label><input id="ig" type="text" inputmode="url" maxlength="80" placeholder="@driteza.nails" value="${esc(ig)}" autocapitalize="none">
        <label class="hint" for="mp">${T("Linku i Google Maps (klientët klikojnë adresën dhe hapet harta)")}</label><input id="mp" type="url" inputmode="url" maxlength="300" placeholder="https://maps.app.goo.gl/..." value="${esc(b.maps || "")}">
        <a class="btn alt" target="_blank" rel="noopener" href="https://www.google.com/maps">${T("Hap Google Maps për ta marrë linkun")}</a>
        <label class="hint">${T("Telefoni yt (klientët nuk e shohin)")}</label><input id="bp" type="tel" value="${esc(b.phone)}">
        <label class="hint">${T("Prefiksi i shtetit për WhatsApp")}</label><input id="cc" inputmode="numeric" value="${esc(b.cc)}"></form>

      <form data-page="fb" class="card" id="fb"><h2>${T("Blloko një orar")}</h2><p class="hint">${T("Për rezervimet që i merr vetë ose kur s'je i lirë.")}</p>
        <select id="bd" aria-label="${T("Data")}">${[...Array(60)].map((_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i); const v = d.toLocaleDateString("sv"); return `<option value="${v}">${esc(nice(v))}</option>`; }).join("")}</select>
        <div class="two"><label class="dur-field">${T("Prej orës")}<select id="bs">${[...Array(96)].map((_, i) => `<option value="${i * 15}"${i === 36 ? " selected" : ""}>${hm(i * 15)}</option>`).join("")}</select></label>
          <label class="dur-field">${T("Sa zgjat")}<select id="bl">${[15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360, 480].map(m => `<option value="${m}"${m === 60 ? " selected" : ""}>${m < 60 ? m + " " + T("min") : Math.floor(m / 60) + " " + T("orë") + (m % 60 ? " " + m % 60 + " " + T("min") : "")}</option>`).join("")}<option value="all">${T("Gjithë ditën")}</option></select></label></div>
        <p class="blk-info" id="bi" role="status" aria-live="polite"></p>
        <button class="btn" id="bgo">${T("Blloko")}</button>
        ${blocks.map(x => `<div class="row"><span><b>${esc(nice(x.date))}</b><small>${hm(x.start)} – ${hm(x.start + x.dur)}</small></span><button type="button" class="chip" data-delb="${esc(x.id)}">${T("Fshij")}</button></div>`).join("")}</form>
      ${staffList ? `<section data-page="fst" class="card" id="fst"><h2>${T("Punëtorët")}</h2><p class="hint">${T("Shto punëtorët, orarin e secilit dhe shërbimet që i kryejnë. Dy klientë mund ta rezervojnë të njëjtën orë nëse janë dy punëtorë të lirë.")}</p>
        ${staffList.map((x, i) => staffCard(x, i)).join("")}
        <details class="svc svc-new"${staffList.length ? "" : " open"}><summary><b>+ ${T("Shto punëtor")}</b></summary>${staffCard(null, "n")}</details></section>` : ""}
      <button data-page="fh" class="btn" id="saveall" form="fh">${T("Ruaj të gjitha ndryshimet")}</button>
      <button data-page="more" class="btn alt" id="out">${T("Dil")}</button><div class="err center" id="err"></div>${note}</div></main>`;

    const run = async (fn, args) => {
      try {
        await api(fn, { p_token: getT(), ...args });
        const y = scrollY, draft = fn === "save_settings" ? [] : [...$("fh").elements].filter(el => el.id).map(el => [el.id, el.type === "checkbox" ? el.checked : el.value]);
        await panel();
        toast(T(fn === "set_status" ? ({ approved: "Rezervimi u aprovua ✓", cancelled: "Rezervimi u anulua.", pending: "Rezervimi u kthye në pritje." }[args.p_status] || "U krye ✓") : ({ delete_booking: "Rezervimi u fshi.", save_service: "Shërbimi u shtua ✓", update_service: "Shërbimi u ruajt ✓", delete_service: "Shërbimi u fshi.", add_block: "Orari u bllokua ✓", save_settings: "Ndryshimet u ruajtën ✓" }[fn] || "U krye ✓")));
        draft.forEach(([id, v]) => { const el = $(id); if (el) el[el.type === "checkbox" ? "checked" : "value"] = v; });
        $("cl").dispatchEvent(new Event("input"));
        scrollTo(0, y);
        return true;
      }
      catch (x) { alert(T(x.message)); return false; }
    };
    let themePick = b.theme || "emerald";
    app.querySelectorAll("[data-theme-pick]").forEach(el => el.onclick = () => {
      themePick = el.dataset.themePick;
      app.querySelectorAll("[data-theme-pick]").forEach(x => x.setAttribute("aria-pressed", x === el));
      $("savetheme").disabled = themePick === (b.theme || "emerald");
    });
    $("savetheme").onclick = () => run("set_theme", { p_theme: themePick });
    $("photo").onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      try { await run("set_photo", { p_photo: await shrink(file) }); }
      catch (x) { alert(T("Kjo foto nuk mund të lexohet.")); }
    };
    $("bname").oninput = () => { const v = $("bname").value.trim(); $("savename").disabled = v === b.name || v.length < 3; $("nameerr").textContent = v.length && v.length < 3 ? T("Emri i biznesit duhet të ketë 3 deri 50 shkronja.") : ""; };
    $("bname").onkeydown = e => { if (e.key === "Enter" && !$("savename").disabled) $("savename").click(); };
    $("savename").onclick = () => { const v = $("bname").value.trim(); if (v.length >= 3) run("set_name", { p_name: v }); };
    if ($("nophoto")) $("nophoto").onclick = () => run("set_photo", { p_photo: null });
    if ($("choosephoto")) $("choosephoto").onclick = () => $("photo").click();
    $("copy").onclick = async () => {
      $("url").select();
      let ok = false;
      try { await navigator.clipboard.writeText(url); ok = true; }
      catch (e) { ok = document.execCommand("copy"); } // shfletues të vjetër ose pa https
      if (ok) $("copy").textContent = T("U kopjua ✓");
    };
    $("notif").onclick = async () => {
      unlockAudio(); beep();
      if (canNotify() && Notification.permission === "default") await Notification.requestPermission();
      const on = canNotify() && Notification.permission === "granted";
      $("notif").textContent = "🔔 " + T(on ? "Njoftimet janë aktive · Provo" : "Aktivizo njoftimet");
      $("notifmsg").textContent = T(on ? "Njoftimet vijnë sa kohë paneli është i hapur." : "Shfletuesi nuk i lejon njoftimet këtu. Zëri dhe shiriti në faqe punojnë sa paneli është i hapur.");
      if (on) systemNotify(T("Kështu do të duket njoftimi."));
    };
    $("out").onclick = async () => {
      notifOpen = false; panelFilter = "pending"; openSvc = calKeep = null; try { sessionStorage.removeItem("rez_page"); } catch (e) {} document.title = baseTitle; try { await api("logout", { p_token: getT() }); } catch (e) {} sessionStorage.removeItem(TK); auth(); };
    if ($("cleardemo")) $("cleardemo").onclick = () => confirm(T("T'i fshij të gjitha rezervimet shembull?")) && run("clear_demo_bookings", {});
    // Çdo seksion është faqe më vete; faqja e zgjedhur mbahet mend edhe pas rifreskimit.
    // Biseda me adminin e platformës.
    const fmtAt = iso => { try { const d = new Date(iso); return d.toLocaleDateString("sv").slice(5) + " " + d.toTimeString().slice(0, 5); } catch (e) { return ""; } };
    let chatTimer = 0;
    async function loadChat(scroll) {
      const box = $("chatthread"); if (!box) return;
      try {
        const r = await api("support_thread", { p_token: getT(), p_mark: true });
        const stick = scroll || box.scrollHeight - box.scrollTop - box.clientHeight < 40;
        box.innerHTML = r.messages.length ? r.messages.map(m => `<div class="msg ${m.from_admin ? "in" : "out"}">${m.image ? `<img class="chat-img" src="${esc(m.image)}" alt="">` : ""}${m.body ? `<span>${esc(m.body)}</span>` : ""}<small>${m.from_admin ? T("Rezervation") + " · " : ""}${esc(fmtAt(m.at))}</small></div>`).join("") : `<p class="hint">${T("Ende nuk ka mesazhe.")}</p>`;
        box.querySelectorAll(".chat-img").forEach(i => i.onclick = () => i.classList.toggle("big"));
        if (stick) box.scrollTop = box.scrollHeight;
        app.querySelectorAll("[data-chatbadge]").forEach(x => x.remove());
      } catch (e) { box.innerHTML = `<p class="hint">${T("Mesazhet nuk u ngarkuan.")}</p>`; }
      clearInterval(chatTimer);
      chatTimer = setInterval(() => { if (!document.hidden && $("chatthread") && !$("chat").hidden) loadChat(false); else if (!$("chatthread")) clearInterval(chatTimer); }, 5000);
    }
    // Foto për problemin: zvogëlohet në shfletues (maks. 1000px, JPEG) para dërgimit.
    let chatImg = null;
    const shrinkWide = async file => {
      const bmp = await createImageBitmap(file), k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      for (const q of [0.78, 0.65, 0.5, 0.38]) { const u = c.toDataURL("image/jpeg", q); if (u.length <= 280000) return u; }
      throw new Error("Foto");
    };
    $("chatfile").onchange = async e => {
      const f = e.target.files[0]; e.target.value = ""; if (!f) return;
      try { chatImg = await shrinkWide(f); $("chatprevimg").src = chatImg; $("chatprev").hidden = false; $("chaterr").textContent = ""; }
      catch (x) { chatImg = null; $("chatprev").hidden = true; $("chaterr").textContent = T("Kjo foto nuk mund të lexohet."); }
    };
    $("chatprevx").onclick = () => { chatImg = null; $("chatprev").hidden = true; };
    $("chatform").onsubmit = async e => {
      e.preventDefault();
      const t = $("chatmsg").value.trim(); if (!t && !chatImg) return;
      $("chatsend").disabled = true; $("chaterr").textContent = "";
      try { await api("support_send", { p_token: getT(), p_body: t, p_image: chatImg }); $("chatmsg").value = ""; chatImg = null; $("chatprev").hidden = true; await loadChat(true); }
      catch (x) { $("chaterr").textContent = T(x.message); }
      $("chatsend").disabled = false;
    };
    $("chatmsg").onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("chatform").requestSubmit(); } };
    const showPage = id => {
      try { sessionStorage.setItem("rez_page", id); } catch (e) {}
      app.querySelectorAll("[data-page]").forEach(el => el.hidden = el.dataset.page !== id);
      const sub = ["fs", "fh", "fb", "fst", "prof", "chat"].includes(id);
      app.querySelectorAll(".pnav [data-go]").forEach(el => el.setAttribute("aria-pressed", el.dataset.go === (sub ? "more" : id)));
      $("pback").hidden = !sub;
      app.querySelector(".panelx").dataset.at = id;
      if (id === "chat") loadChat(true);
    };
    app.querySelectorAll("[data-go]").forEach(el => el.onclick = () => { showPage(el.dataset.go); scrollTo(0, 0); });
    app.querySelectorAll("[data-filter]").forEach(el => el.onclick = () => { panelFilter = el.dataset.filter; showFilter(); });
    showFilter();
    if ($("nextpend")) $("nextpend").onclick = () => { panelFilter = "pending"; showFilter(); showPage("secb"); scrollTo(0, 0); };
    app.querySelectorAll("[data-svc]").forEach(el => el.ontoggle = () => { if (el.open) openSvc = el.dataset.svc; else if (openSvc === el.dataset.svc) openSvc = null; });
    // Një fushë e pavlefshme brenda një shërbimi të mbyllur duhet të hapet, që shfletuesi ta tregojë gabimin.
    $("fs").addEventListener("invalid", e => { const d = e.target.closest("details.svc"); if (d) d.open = true; }, true);
    if (staffList) {
      const rows = () => app.querySelectorAll("#fst [data-sfcard]");
      rows().forEach(card => {
        const own = card.querySelector('[data-sf="own"]'), hrs = card.querySelector('[data-sf="hours"]');
        own.onchange = () => { hrs.hidden = !own.checked; };
      });
      app.querySelectorAll("[data-sfsave]").forEach(btn => btn.onclick = () => {
        const i = btn.dataset.sfsave, card = btn.closest("[data-sfcard]"), g = k => card.querySelector('[data-sf="' + k + '"]');
        const name = g("name").value.trim(); if (!name) return alert(T("Shkruaj emrin e punëtorit."));
        let hours = null;
        if (g("own").checked) {
          hours = [0, 1, 2, 3, 4, 5, 6].map(d => g("on" + d).checked ? [toM($("sfo" + i + "_" + d).value), toM($("sfz" + i + "_" + d).value)] : null);
          if (hours.some(h => h && !(h[0] < h[1]))) return alert(T("Kontrollo orarin: hapja duhet të jetë para mbylljes."));
        }
        const ids = [...card.querySelectorAll("[data-sf-svc]")], on = ids.filter(c => c.checked).map(c => c.dataset.sfSvc);
        if (!on.length) return alert(T("Zgjidh të paktën një shërbim."));
        run("staff_save", { p_id: i === "n" ? null : staffList[+i].id, p_name: name, p_hours: hours, p_services: on.length === ids.length ? null : on });
      });
      app.querySelectorAll("[data-sfdel]").forEach(btn => btn.onclick = () => { if (confirm(T("Ta fshij këtë punëtor?"))) run("staff_delete", { p_id: btn.dataset.sfdel }); });
    }
    showPage(sessionStorage.getItem("rez_page") || "seca");
    const bindActs = root => {
      root.querySelectorAll("[data-back]").forEach(el => el.onclick = () => run("set_status", { p_id: el.dataset.back, p_status: "pending" }));
      root.querySelectorAll("[data-ok]").forEach(el => el.onclick = () => run("set_status", { p_id: el.dataset.ok, p_status: "approved" }));
      // Konfirmimi është opsional. Nëse termini ishte në pritje, dërgimi e aprovon edhe atë.
      root.querySelectorAll("[data-conf]").forEach(el => el.onclick = () => {
        const x = list.find(y => y.id === el.dataset.conf);
        if (x && x.status !== "approved") toast(T("Rezervimi u aprovua · po hapet WhatsApp"));
        if (x && x.status !== "approved") setTimeout(() => run("set_status", { p_id: x.id, p_status: "approved" }), 0);
      });
      root.querySelectorAll("[data-no]").forEach(el => el.onclick = () => confirm(T("Ta anuloj rezervimin?")) && run("set_status", { p_id: el.dataset.no, p_status: "cancelled" }));
      root.querySelectorAll("[data-delb]").forEach(el => el.onclick = () => confirm(T("Ta fshij?")) && run("delete_booking", { p_id: el.dataset.delb }));
    };
    // Kalendari: 4 javë; ngjyra sipas rezervimeve të ditës; prek një ditë për detaje.
    (() => {
      const box = $("calgrid"), det = $("caldet"); if (!box) return;
      const t0 = today();
      let sel = calKeep || t0, ym = [+sel.slice(0, 4), +sel.slice(5, 7) - 1];
      const monthCells = () => { const first = new Date(ym[0], ym[1], 1, 12), n = new Date(ym[0], ym[1] + 1, 0, 12).getDate(), lead = (first.getDay() + 6) % 7, total = Math.ceil((lead + n) / 7) * 7;
        return [...Array(total)].map((_, i) => { const d = new Date(first); d.setDate(1 - lead + i); return d.toLocaleDateString("sv"); }); };
      const info = s => { const dow = new Date(s + "T12:00").getDay(), bk = list.filter(x => x.date === s && x.status !== "cancelled");
        return { bk, off: !b.hours[dow] || b.closed.includes(s), pend: bk.filter(x => x.status === "pending").length, bl: blocks.filter(x => x.date === s) }; };
      const draw = () => {
        $("caltitle").textContent = `${MN[ym[1]]} ${ym[0]}`;
        box.innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => `<b class="cal-h">${DS[d]}</b>`).join("") + monthCells().map(s => {
          const i = info(s), cls = (s < t0 ? "past " : "") + (+s.slice(5, 7) - 1 !== ym[1] ? "other " : "") + (s === t0 ? "today " : "") + (i.off ? "off" : i.pend ? "pend" : i.bk.length ? "busy" : "free"), dn = +s.slice(8);
          return `<button type="button" class="cal-d ${cls}" data-cal="${s}" aria-pressed="${s === sel}" aria-label="${esc(nice(s))}"><span>${dn}</span>${dn === 1 ? `<small>${MN[+s.slice(5, 7) - 1].slice(0, 3)}</small>` : ""}${i.bk.length ? `<i>${i.bk.length}</i>` : ""}</button>`; }).join("");
        const i = info(sel), all = list.filter(x => x.date === sel && x.kind !== "block").sort((a, c) => a.start - c.start);
        det.innerHTML = `<h3>${esc(nice(sel))} ${sel.slice(0, 4)}</h3>` + (i.off ? `<p class="hint">${T("Pushim")}</p>` : "")
          + i.bl.map(x => `<p class="hint">⛔ ${hm(x.start)} – ${hm(x.start + x.dur)}</p>`).join("")
          + (all.length ? all.map(bookingRow).join("") : i.off ? "" : `<p class="hint">${T("Asnjë rezervim këtë ditë.")}</p>`);
        bindActs(det);
        box.querySelectorAll("[data-cal]").forEach(el => el.onclick = () => { sel = calKeep = el.dataset.cal; draw(); });
      };
      const move = k => { ym = [ym[0] + Math.floor((ym[1] + k) / 12), (ym[1] + k + 12) % 12]; draw(); };
      $("calprev").onclick = () => move(-1); $("calnext").onclick = () => move(1);
      draw();
    })();
    checkNew(b);
    bindActs(app);
    app.querySelectorAll("[data-dels]").forEach(el => el.onclick = () => confirm(T("Ta fshij shërbimin?")) && run("delete_service", { p_id: el.dataset.dels }));
    // Ditët e pushimit ruhen si 2027-01-31, por shfaqen si "31 janar 2027".
    const offDays = () => $("cl").value.split(",").map(s => s.trim()).filter(Boolean);
    const dayNum = s => Date.parse(s) / 864e5;
    const isoDay = n => new Date(n * 864e5).toISOString().slice(0, 10);
    const words = s => `${+s.slice(8)} ${MN[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
    const showOff = () => {
      const ranges = [];
      offDays().sort().forEach(s => {
        const last = ranges[ranges.length - 1];
        if (last && dayNum(s) - dayNum(last[1]) === 1) last[1] = s; else ranges.push([s, s]);
      });
      $("offlist").innerHTML = ranges.map(([a, z]) => `<div class="row"><b>${esc(a === z ? words(a) : words(a) + " – " + words(z))}</b><button type="button" class="chip" data-off="${esc(a + "|" + z)}">${T("Fshij")}</button></div>`).join("");
      $("offlist").querySelectorAll("[data-off]").forEach(el => el.onclick = () => { const [a, z] = el.dataset.off.split("|"); setOff(offDays().filter(s => s < a || s > z)); });
    };
    const setOff = days => { $("cl").value = [...new Set(days)].sort().join(", "); $("saveall").textContent = T("Ruaj të gjitha ndryshimet"); showOff(); };
    const picked = p => {
      const d = +$("off-" + p + "d").value, m = +$("off-" + p + "m").value, y = +$("off-" + p + "y").value;
      return new Date(y, m - 1, d).getDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
    };
    $("addoff").onclick = () => {
      const a = picked("a"), z = picked("z");
      if (!a || !z) return alert(T("Kjo datë nuk ekziston."));
      const n = dayNum(z) - dayNum(a) + 1;
      if (n < 1) return alert(T("Data e fundit duhet të jetë pas datës së parë."));
      if (n > 200 || new Set(offDays().concat([...Array(n)].map((_, i) => isoDay(dayNum(a) + i)))).size > 200) return alert(T("Mund të ruhen më së shumti 200 ditë pushimi."));
      const had = list.filter(x => x.date >= a && x.date <= z && x.status !== "cancelled" && (!x.is_demo || x.test));
      if (had.length && !confirm(T("Ke rezervime në këto data. Ato nuk anulohen vetë. Ta shtoj pushimin?") + "\n\n" + had.slice(0, 6).map(x => `${nice(x.date)} ${hm(x.start)} · ${x.client}`).join("\n"))) return;
      setOff(offDays().concat([...Array(n)].map((_, i) => isoDay(dayNum(a) + i))));
    };
    $("cl").oninput = showOff;
    showOff();
    const newIcon = () => app.querySelector('[data-picker="new"]').dataset.icon;
    app.querySelectorAll("[data-pick]").forEach(el => el.onclick = () => {
      const box = el.closest(".picker");
      box.dataset.icon = el.dataset.pick;
      box.querySelector("summary .ico").innerHTML = ICONS[el.dataset.pick][1];
      box.querySelector("summary b").textContent = T(ICONS[el.dataset.pick][0]);
      box.querySelectorAll("[data-pick]").forEach(x => x.setAttribute("aria-pressed", x === el));
      box.open = false;
      // te shërbimet ekzistuese ruhet menjëherë
      if (box.dataset.picker !== "new") app.querySelector(`[data-eds="${CSS.escape(box.dataset.picker)}"]`).click();
    });
    app.querySelectorAll("[data-eds]").forEach(el => el.onclick = () => {
      const id = el.dataset.eds;
      const name = app.querySelector(`[data-service-name="${CSS.escape(id)}"]`).value.trim();
      const dur = +app.querySelector(`[data-service-dur="${CSS.escape(id)}"]`).value;
      const priceValue = app.querySelector(`[data-service-price="${CSS.escape(id)}"]`).value;
      const description = app.querySelector(`[data-service-description="${CSS.escape(id)}"]`).value.trim();
      if (name.length < 2) { alert(T("Emri i shërbimit duhet të ketë së paku 2 shkronja.")); return; }
      if (!Number.isFinite(dur) || dur < 15 || dur > 480) { alert(T("Zgjidh kohëzgjatjen nga 15 deri 480 minuta.")); return; }
      run("update_service", { p_id: id, p_icon: app.querySelector(`[data-picker="${CSS.escape(id)}"]`).dataset.icon, p_name: name, p_dur: dur, p_price: priceValue === "" ? null : +priceValue, p_description: description });
    });
    $("fs").onsubmit = e => { e.preventDefault(); run("save_service", { p_icon: newIcon(), p_name: $("sn").value.trim(), p_dur: +$("sd").value, p_price: $("sp").value === "" ? null : +$("sp").value, p_description: $("sdesc").value.trim() }); };
    $("mp").onchange = () => { $("mp").value = mapsLink($("mp").value) || $("mp").value.trim(); };
    // Bllokimi: fillimi + kohëzgjatja. Përplasja me një klient tregohet para se të preket "Blloko".
    const blockSpan = () => {
      const h = b.hours[new Date($("bd").value + "T12:00").getDay()], all = $("bl").value === "all";
      return all ? (h ? [h[0], h[1]] : [0, 1440]) : [+$("bs").value, +$("bs").value + +$("bl").value];
    };
    const blockInfo = () => {
      const d = $("bd").value, [s, z] = blockSpan(), hits = all.filter(x => x.date === d && x.status !== "cancelled" && (!x.is_demo || x.test) && x.start < z && s < x.start + x.dur);
      const cl = hits.filter(x => x.kind !== "block"), late = z > 1440, gone = d === today() && z <= nowMin();
      $("bs").disabled = $("bl").value === "all";
      $("bi").className = "blk-info" + (hits.length || late || gone ? " bad" : "");
      $("bi").innerHTML = cl.length ? `${T("Ke klient në këtë kohë")}: <b>${cl.map(x => esc(x.client) + " " + hm(x.start) + " – " + hm(x.start + x.dur)).join(", ")}</b>`
        : hits.length ? T("Kjo kohë është bllokuar tashmë.") : late ? T("Bllokimi duhet të mbarojë brenda ditës.") : gone ? T("Kjo orë ka kaluar.")
        : `${T("Bllokohet")}: <b>${esc(nice(d))}, ${hm(s)} – ${z === 1440 ? "24:00" : hm(z)}</b>`;
      $("bgo").disabled = !!(hits.length || late || gone);
    };
    ["bd", "bs", "bl"].forEach(id => $(id).onchange = blockInfo);
    blockInfo();
    $("fb").onsubmit = e => { e.preventDefault(); const [p_start, p_end] = blockSpan(); run("add_block", { p_date: $("bd").value, p_start, p_end }); };
    $("fh").onsubmit = async e => {
      e.preventDefault();
      const hours = [0, 1, 2, 3, 4, 5, 6].map(d => $("on" + d).checked ? [toM($("o" + d).value), toM($("z" + d).value)] : null);
      if (hours.some(h => h && !(h[0] < h[1]))) return alert(T("Kontrollo orarin: hapja duhet të jetë para mbylljes."));
      const closed = $("cl").value.split(",").map(s => s.trim()).filter(Boolean);
      if (closed.some(s => !/^\d{4}-\d{2}-\d{2}$/.test(s))) return alert(T("Datat shkruaji si 2027-01-31."));
      const igRaw = $("ig").value.trim(), igNew = igUser(igRaw);
      if (igRaw && !igNew) return alert(T("Shkruaj përdoruesin e Instagram-it, p.sh. @driteza.nails"));
      if (igNew !== ig && !await run("set_instagram", { p_instagram: igNew })) return;
      if (+$("buf").value !== buf && !await run("set_buffer", { p_buffer: +$("buf").value })) return;
      const maps = mapsLink($("mp").value);
      if ($("mp").value.trim() && !maps) return alert(T("Ky nuk është link i Google Maps."));
      // nëse ka një shërbim të shkruar por të pashtuar, ruhet edhe ai
      if ($("sn").value.trim()) {
        if (!$("fs").checkValidity()) { showPage("fs"); $("fs").reportValidity(); return; }
        if (!await run("save_service", { p_icon: newIcon(), p_name: $("sn").value.trim(), p_dur: +$("sd").value, p_price: $("sp").value === "" ? null : +$("sp").value, p_description: $("sdesc").value.trim() })) return;
      }
      if (await run("save_settings", { p_phone: $("bp").value.trim(), p_cc: $("cc").value.replace(/\D/g, ""), p_hours: hours, p_closed: closed, p_address: $("ad").value.trim(), p_maps: maps })) $("saveall").textContent = T("U ruajt ✓");
    };
  }

  // Linku i shkurtër: https://domaini.com/emri-i-biznesit (Vercel e shërben index.html, shih vercel.json).
  const pathSlug = /\.github\.io$/.test(location.hostname) ? undefined : (/^\/((?!rent\/?$)[a-z0-9][a-z0-9-]{1,60})\/?$/.exec(location.pathname) || [])[1];
  if (qs.get("b")) booking(qs.get("b"));
  else if (pathSlug && !qs.has("panel")) booking(pathSlug);
  else if (qs.has("panel")) panel();
  else home();
})();
