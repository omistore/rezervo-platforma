// Paneli i pronarit të platformës: miraton bizneset dhe sheh punën e tyre (vetëm numra, jo të dhëna klientësh).
(function () {
  const { api, DEMO, today } = window.DATA;
  const app = document.getElementById("app");
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TK = "rez_admin" + (DEMO ? "_demo" : "");
  const token = () => sessionStorage.getItem(TK);
  const hero = sub => `<header class="hero"><div class="wrap"><h1>Admin <i>Rezervation</i></h1><p>${sub}</p></div></header>`;
  let filter = "all", search = "", openChat = null, lastRent = null, rentErr = "";
  const fmtAt = iso => { try { const d = new Date(iso); return d.toLocaleDateString("sv").slice(5) + " " + d.toTimeString().slice(0, 5); } catch (e) { return ""; } };

  function login(msg) {
    app.innerHTML = hero("Vetëm për pronarin e platformës") + `<main class="main"><div class="wrap"><form class="card" id="f">
      <input id="user" type="text" autocomplete="username" placeholder="Emri i përdoruesit" value="admin" maxlength="64" required>
      <input id="pw" type="password" autocomplete="current-password" placeholder="Fjalëkalimi i adminit" required>
      <div class="err" role="alert">${esc(msg || "")}</div><button class="btn">Kyçu</button>
      </form></div></main>`;
    $("f").onsubmit = async e => {
      e.preventDefault();
      try { const r = await api("admin_login", { p_username: $("user").value.trim(), p_password: $("pw").value }); sessionStorage.setItem(TK, r.token); render(); }
      catch (x) { login(x.message); }
    };
  }

  const state = b => b.blocked ? "blocked" : !b.approved ? "pending" : b.active_until && b.active_until < today() ? "expired" : "active";
  const LABEL = { pending: "Pret miratim", active: "Aktiv", expired: "Skaduar", blocked: "I ndalur" };
  const BADGE = { pending: "", active: "approved", expired: "cancelled", blocked: "cancelled" };

  const daysLeft = b => b.active_until ? Math.round((new Date(b.active_until + "T12:00") - new Date(today() + "T12:00")) / 864e5) : null;

  // Njoftimi për biznesin: hapet WhatsApp me mesazhin gati; e dërgon vetë pronari.
  function waLink(b) {
    let n = String(b.phone).replace(/\D/g, "");
    if (n.startsWith("00")) n = n.slice(2); else if (n.startsWith("0")) n = ({ XK: "383", AL: "355", TR: "90", DE: "49", EU: "" }[b.country] ?? "383") + n.slice(1);
    const st = state(b), left = daysLeft(b), tr = b.country === "TR", de = b.country === "DE";
    const text = st === "blocked" ? (de ? "dein Konto wurde gesperrt. Bitte kontaktiere uns." : tr ? "hesabınız durduruldu. Bizimle iletişime geçin." : "llogaria juaj është ndalur. Na kontaktoni.")
      : st === "expired" ? (de ? "dein Abonnement ist abgelaufen (13€ pro Monat)." : tr ? "aboneliğiniz sona erdi (ayda 13€)." : "abonimi juaj ka skaduar (13€ në muaj).")
      : st === "pending" ? (de ? "deine Registrierung ist eingegangen und wartet auf Freigabe." : tr ? "kaydınız alındı, onay bekliyor." : "regjistrimi juaj u pranua dhe pret miratimin.")
      : left !== null && left <= 3 ? (de ? "dein Abonnement läuft in " + left + " Tagen ab (13€ pro Monat)." : tr ? "aboneliğiniz " + left + " gün sonra bitiyor (ayda 13€)." : "abonimi juaj skadon pas " + left + " ditësh (13€ në muaj).")
      : (de ? "dein Konto ist aktiv. Kunden können Termine buchen." : tr ? "hesabınız aktif. Müşteriler randevu alabilir." : "llogaria juaj është aktive. Klientët mund të rezervojnë.");
    return "https://wa.me/" + n + "?text=" + encodeURIComponent((de ? "Hallo " : tr ? "Merhaba " : "Përshëndetje ") + b.name + ", " + text);
  }

  // Fshirja e një biznesi: dritare konfirmimi (jo confirm() i shfletuesit). "Po, fshije" çaktivizohet gjatë fshirjes.
  function toast(t) { const d = document.createElement("div"); d.className = "toast"; d.setAttribute("role", "status"); d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }
  function askDelete(b, total, fn) {
    const active = !!(b.active_until && b.active_until >= today());
    const bg = document.createElement("div"); bg.className = "modal-bg"; let busy = false;
    bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="dtitle"><h2 id="dtitle">A je i sigurt?</h2>
      <p class="dname">${esc(b.name)}</p>
      <p class="hint">${+total} rezervime · abonimi deri: ${esc(b.active_until || "pa afat")}</p>
      ${active ? `<p class="warn">Kujdes: ky biznes e ka abonimin aktiv.</p>` : ""}
      <p class="hint">Biznesi dhe të gjitha rezervimet e tij fshihen përgjithmonë. Kjo nuk kthehet mbrapsht.</p>
      <div class="err" id="derr" role="alert"></div>
      <div class="modal-acts"><button type="button" class="btn alt" id="dno">Anulo</button><button type="button" class="btn btn-danger" id="dyes">Po, fshije</button></div></div>`;
    const close = () => { document.removeEventListener("keydown", onKey); bg.remove(); };
    const onKey = e => { if (e.key === "Escape" && !busy) close(); };
    document.addEventListener("keydown", onKey);
    document.body.appendChild(bg);
    const no = bg.querySelector("#dno"), yes = bg.querySelector("#dyes"), err = bg.querySelector("#derr");
    no.focus();
    no.onclick = () => { if (!busy) close(); };
    bg.onclick = e => { if (e.target === bg && !busy) close(); };
    yes.onclick = async () => {
      if (busy) return; busy = true; yes.disabled = true; no.disabled = true; err.textContent = ""; yes.textContent = "Po fshihet...";
      try {
        await api(fn, { p_token: token(), p_slug: b.slug });
        close(); toast("Biznesi u fshi"); const y = scrollY; await render(); scrollTo(0, y);
      } catch (x) { busy = false; yes.disabled = false; no.disabled = false; yes.textContent = "Po, fshije"; err.textContent = x.message || "Gabim. Provo përsëri."; }
    };
  }

  async function render() {
    if (!token()) return login();
    let list;
    try { list = await api("admin_list", { p_token: token() }); }
    catch (e) { sessionStorage.removeItem(TK); return login(e.message); }
    // Rent a Car ruhet në tabela të veçanta, por shfaqet në të njëjtën listë (me shenjën "Rent a Car").
    rentErr = "";
    if (!DEMO) {
      try {
        let rent;
        try { rent = await api("rent_admin_list", { p_token: token() }); }
        catch (e1) { await new Promise(r => setTimeout(r, 600)); rent = await api("rent_admin_list", { p_token: token() }); }
        lastRent = rent;
      } catch (e) { rentErr = e.message || "gabim"; }
      try {
        const rent = lastRent || [];
        list = list.concat(rent.map(b => { const bk = b.bookings || [], n = s => bk.filter(x => x.status === s).length;
          return { ...b, rent: true, services: (b.cars || []).map(c => c.name), total: bk.length, pending: n("pending"), done: n("approved"), cancelled: n("cancelled") }; }))
          .sort((a, z) => String(z.created || "").localeCompare(String(a.created || "")));
      } catch (e) {}
    }
    let convs = []; try { convs = await api("admin_support_summary", { p_token: token() }); } catch (e) {}
    const unreadMsgs = convs.reduce((n, c) => n + (+c.unread || 0), 0);
    let thread = []; if (openChat) { try { thread = await api("admin_support_thread", { p_token: token(), p_slug: openChat }); } catch (e) { openChat = null; } }
    const count = k => list.filter(b => state(b) === k).length;
    const soon = list.filter(b => state(b) === "active" && daysLeft(b) !== null && daysLeft(b) <= 3).length;
    const news = [[unreadMsgs, "mesazhe të reja nga bizneset"], [count("pending"), "biznese presin miratimin tënd"], [soon, "abonime skadojnë brenda 3 ditësh"], [count("expired"), "abonime kanë skaduar"]].filter(x => x[0]);
    document.title = (count("pending") + unreadMsgs ? "(" + (count("pending") + unreadMsgs) + ") " : "") + "Admin · Rezervation";

    app.innerHTML = hero(`${list.length} biznese · ${count("pending")} presin miratim · ${count("active")} aktive`) +
      `<main class="main"><div class="wrap">
      ${rentErr ? `<section class="card" role="alert"><p class="err">Rent a Car nuk u ngarkua${lastRent ? " (po shfaqen të dhënat e fundit)" : ""}: ${esc(rentErr)}</p></section>` : ""}
      <section class="card" role="status"><h2>Njoftime</h2>${news.length ? news.map(x => `<p class="hint"><strong>${x[0]}</strong> ${x[1]}</p>`).join("") : `<p class="hint">Asgjë e re.</p>`}</section>
      <section class="card" id="msgs"><h2>Mesazhe${unreadMsgs ? ` <b class="count">${unreadMsgs}</b>` : ""}</h2>
        ${openChat ? `<div class="head"><b>${esc((convs.find(c => c.slug === openChat) || (list.find(b => b.slug === openChat)) || {}).name || openChat)}</b><button type="button" class="chip" id="chatclose">← Kthehu</button></div>
          <div class="chat-thread" id="adminthread">${thread.length ? thread.map(m => `<div class="msg ${m.from_admin ? "out" : "in"}">${m.image ? `<img class="chat-img" src="${esc(m.image)}" alt="">` : ""}${m.body ? `<span>${esc(m.body)}</span>` : ""}<small>${esc(fmtAt(m.at))}</small></div>`).join("") : '<p class="hint">Asnjë mesazh.</p>'}</div>
          <form id="areplyform" class="chat-form"><textarea id="areply" rows="2" maxlength="1000" placeholder="Shkruaj përgjigjen..."></textarea><button class="btn">Dërgo</button></form><div class="err" id="areplyerr"></div>`
        : convs.length ? convs.map(c => `<button type="button" class="row" data-chat="${esc(c.slug)}"><span><b>${esc(c.name)}</b><small>${esc(String(c.last_body || "").slice(0, 60))}</small></span>${+c.unread ? `<em class="badge">${+c.unread} të reja</em>` : ""}</button>`).join("") : '<p class="hint">Asnjë mesazh ende.</p>'}</section>
      <nav class="jump">${[["all", "Të gjitha"], ["pending", "Presin"], ["active", "Aktive"], ["expired", "Skaduara"], ["blocked", "Të ndalura"]].map(([k, t]) => `<button type="button" class="chip" data-filter="${k}" aria-pressed="${filter === k}">${t}</button>`).join("")}</nav>
      <input id="q" type="search" placeholder="Kërko me emër ose numër" value="${esc(search)}">
      <div id="list"></div>
      <a class="btn alt" href="rent/admin.html">Mesazhet e Rent a Car →</a>
      <button type="button" class="btn alt" id="out">Dil</button></div></main>`;

    function draw() {
      const q = search.toLowerCase();
      const shown = list.filter(b => (filter === "all" || state(b) === filter) && (b.name + " " + b.phone).toLowerCase().includes(q));
      $("list").innerHTML = shown.length ? shown.map(b => {
        const st = state(b), s = esc(b.slug), k = b.rent ? "rent" : "";
        return `<section class="card ${BADGE[st]}"><div class="head"><h2>${esc(b.name)}${b.rent ? ` <small>🚗 Rent a Car</small>` : ""}</h2><em class="badge">${LABEL[st]}</em></div>
          <p class="hint">${esc(b.phone)} · ${esc(b.country)}${b.created ? " · regjistruar " + esc(b.created) : ""}<br>
          Abonimi deri: <strong>${esc(b.active_until || "pa afat (demo)")}</strong></p>
          ${b.rent && b.reset_code ? `<p class="hint">🔑 Kodi për fjalëkalim të ri: <strong>${esc(b.reset_code)}</strong></p>` : ""}
          <p class="hint">${b.rent ? "Makina" : "Shërbime"}: ${b.services.length ? b.services.map(esc).join(", ") : "asnjë"}<br>
          Rezervime: <strong>${+b.total}</strong> · në pritje ${+b.pending} · aprovuar ${+b.done} · anuluar ${+b.cancelled}</p>
          <div class="acts">${!b.approved && !b.blocked ? `<button type="button" class="chip ok" data-act="approve" data-s="${s}" data-k="${k}">Mirato</button>` : ""}
          ${b.blocked ? `<button type="button" class="chip ok" data-act="unblock" data-s="${s}" data-k="${k}">Zhblloko</button>` : `<button type="button" class="chip no" data-act="block" data-s="${s}" data-k="${k}">Ndalo</button>`}
          <button type="button" class="chip" data-act="month" data-s="${s}" data-k="${k}">+1 muaj (pagoi)</button>
          <a class="chip" target="_blank" rel="noopener" href="${esc(waLink(b))}">Njofto në WhatsApp</a>
          <a class="chip" target="_blank" href="${b.rent ? "rent/index.html?c=" : "index.html?b="}${encodeURIComponent(b.slug)}">Hape faqen</a></div>
          <div class="del-zone"><button type="button" class="btn-del" data-del="${s}" data-k="${k}">Fshije biznesin</button></div></section>`;
      }).join("") : `<p class="hint center">Asnjë biznes këtu.</p>`;
    }
    draw();
    $("q").oninput = () => { search = $("q").value; draw(); };
    const bindImgs = () => $("adminthread") && $("adminthread").querySelectorAll(".chat-img").forEach(i => i.onclick = () => i.classList.toggle("big"));
    if ($("adminthread")) { $("adminthread").scrollTop = $("adminthread").scrollHeight; bindImgs(); }
    if ($("chatclose")) $("chatclose").onclick = () => { openChat = null; render(); };
    if ($("areplyform")) {
      $("areplyform").onsubmit = async e => {
        e.preventDefault(); const t = $("areply").value.trim(); if (!t) return;
        try { await api("admin_support_reply", { p_token: token(), p_slug: openChat, p_body: t }); render(); } catch (x) { $("areplyerr").textContent = x.message; }
      };
      $("areply").onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("areplyform").requestSubmit(); } };
    }
    app.querySelector("main").onclick = async e => {
      const el = e.target.closest("button"); if (!el) return;
      if (el.dataset.chat) { openChat = el.dataset.chat; return render(); }
      if (el.dataset.filter) { filter = el.dataset.filter; return render(); }
      if (el.dataset.del) { const bz = list.find(x => x.slug === el.dataset.del && !!x.rent === (el.dataset.k === "rent")); if (bz) askDelete(bz, bz.total, bz.rent ? "rent_admin_delete_business" : "admin_delete_business"); return; }
      if (!el.dataset.act) return;
      const ask = { block: "Ta ndaloj këtë biznes? Klientët s'do të mund të rezervojnë.", month: "Ta zgjat abonimin me 1 muaj?" }[el.dataset.act];
      if (ask && !confirm(ask)) return;
      try { await api(el.dataset.k === "rent" ? "rent_admin_action" : "admin_action", { p_token: token(), p_slug: el.dataset.s, p_action: el.dataset.act }); const y = scrollY; await render(); scrollTo(0, y); }
      catch (x) { alert(x.message); }
    };
    $("out").onclick = async () => { const t = token(); sessionStorage.removeItem(TK); login(); try { await api("admin_logout", { p_token: t }); } catch (e) {} };
  }
  setInterval(async () => {
    const box = $("adminthread"); if (!box || !openChat || !token() || document.hidden) return;
    try {
      const th = await api("admin_support_thread", { p_token: token(), p_slug: openChat });
      const html = th.map(m => `<div class="msg ${m.from_admin ? "out" : "in"}">${m.image ? `<img class="chat-img" src="${esc(m.image)}" alt="">` : ""}${m.body ? `<span>${esc(m.body)}</span>` : ""}<small>${esc(fmtAt(m.at))}</small></div>`).join("");
      if (box.dataset.n !== String(th.length)) { box.innerHTML = html || '<p class="hint">Asnjë mesazh.</p>'; box.dataset.n = String(th.length); box.scrollTop = box.scrollHeight; bindImgs(); }
    } catch (e) {}
  }, 5000);
  render();
  // rifreskim çdo minutë, që regjistrimet e reja të shfaqen vetë (jo derisa po shkruan)
  setInterval(() => { if (token() && !document.hidden && !["q", "areply"].includes(document.activeElement?.id)) { const y = scrollY; render().then(() => scrollTo(0, y)); } }, 60000);
})();
