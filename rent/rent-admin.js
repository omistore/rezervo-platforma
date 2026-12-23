// Paneli i pronarit të platformës Rent a Car (administratori).
// Miraton kompanitë, kontrollon abonimin dhe sheh punën e tyre: flota, rezervimet, të ardhurat, marrjet/kthimet.
// Demo: lexon kompaninë nga localStorage (e njëjta që e menaxhon paneli ?panel).
(function () {
  const app = document.getElementById("app");
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TK = "rez_admin", api = window.rentApi, token = () => sessionStorage.getItem(TK);
  const iso = d => d.toLocaleDateString("sv");
  const today = () => iso(new Date());
  const addDays = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d); };
  const daysIn = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5) + 1;
  const overlap = (a1, a2, b1, b2) => a1 <= b2 && a2 >= b1;
  const MON = ["jan", "shk", "mar", "pri", "maj", "qer", "kor", "gus", "sht", "tet", "nën", "dhj"];
  const short = s => { const d = new Date(s + "T12:00:00"); return d.getDate() + " " + MON[d.getMonth()]; };
  const hero = sub => `<header class="hero"><div class="wrap"><h1>Admin <i>Rent a Car</i></h1><p>${sub}</p></div></header>`;
  let filter = "all", search = "", openChat = null, chatInfo = {};
  const resetLink = b => { let n = String(b.phone || "").replace(/\D/g, ""); if (n.startsWith("00")) n = n.slice(2); else if (n.startsWith("0")) n = "383" + n.slice(1); else if (n.length <= 9) n = "383" + n; return "https://wa.me/" + n + "?text=" + encodeURIComponent("Përshëndetje " + b.name + ", kodi juaj për fjalëkalim të ri është " + b.reset_code + ". Vlen 24 orë."); };
  const fmtAt = iso => { try { const d = new Date(iso); return d.toLocaleDateString("sv").slice(5) + " " + d.toTimeString().slice(0, 5); } catch (e) { return ""; } };

  function login(msg) {
    app.innerHTML = hero("Vetëm për pronarin e platformës") + `<main class="main"><div class="wrap"><form class="card" id="f">
      <input id="user" type="text" autocomplete="username" placeholder="Emri i përdoruesit" maxlength="64" required>
      <input id="pw" type="password" autocomplete="current-password" placeholder="Fjalëkalimi i adminit" required>
      <div class="err" role="alert">${esc(msg || "")}</div><button class="btn">Kyçu</button></form></div></main>`;
    $("f").onsubmit = async e => { e.preventDefault();
      try { const r = await api("admin_login", { p_username: $("user").value.trim(), p_password: $("pw").value }); sessionStorage.setItem(TK, r.token); render(); }
      catch (x) { login(x.message); } };
  }

  const state = b => b.blocked ? "blocked" : b.approved === false ? "pending" : b.active_until && b.active_until < today() ? "expired" : "active";
  const LABEL = { pending: "Pret miratim", active: "Aktiv", expired: "Skaduar", blocked: "I ndalur" };
  const BADGE = { pending: "", active: "approved", expired: "cancelled", blocked: "cancelled" };
  const daysLeft = b => b.active_until ? Math.round((new Date(b.active_until + "T12:00") - new Date(today() + "T12:00")) / 864e5) : null;
  const addMonth = b => { const base = b.active_until && b.active_until > today() ? b.active_until : today(); const d = new Date(base + "T12:00:00"); d.setMonth(d.getMonth() + 1); return iso(d); };
  function waLink(b) {
    let n = String(b.phone || "").replace(/\D/g, ""); if (n.startsWith("00")) n = n.slice(2); else if (n.startsWith("0")) n = "383" + n.slice(1); else if (n.length <= 9) n = "383" + n;
    const st = state(b), left = daysLeft(b);
    const text = st === "blocked" ? "llogaria juaj është ndalur. Na kontaktoni." : st === "expired" ? "abonimi juaj ka skaduar (13€ në muaj)." : st === "pending" ? "regjistrimi juaj u pranua dhe pret miratimin."
      : left !== null && left <= 3 ? "abonimi juaj skadon pas " + left + " ditësh (13€ në muaj)." : "llogaria juaj është aktive. Klientët mund të rezervojnë " + (b.kind === "stay" ? "akomodimet" : "makinat") + ".";
    return "https://wa.me/" + n + "?text=" + encodeURIComponent("Përshëndetje " + b.name + ", " + text);
  }

  // Statistika për një kompani (rezervimet e aprovuara japin të ardhurat; përdorimi = ditët e zëna nga 30 ditët e ardhshme).
  function stats(b) {
    const t = today(), end = addDays(t, 29), bk = b.bookings || [], car = id => b.cars.find(c => c.id === id);
    const act = bk.filter(x => x.status !== "cancelled"), ok = bk.filter(x => x.status === "approved"), pe = bk.filter(x => x.status === "pending");
    const val = x => { const c = car(x.carId); return c ? daysIn(x.from, x.to) * +c.price : 0; };
    const util = c => { let n = 0; for (let i = 0; i < 30; i++) { const d = addDays(t, i); if (ok.some(x => x.carId === c.id && overlap(d, d, x.from, x.to)) || (b.blocks || []).some(x => x.carId === c.id && overlap(d, d, x.from, x.to))) n++; } return Math.round(n / 30 * 100); };
    const fleet = b.cars.filter(c => c.active);
    return {
      total: bk.length, pending: pe.length, approved: ok.length, cancelled: bk.length - act.length,
      revenue: ok.reduce((s, x) => s + val(x), 0), potential: pe.reduce((s, x) => s + val(x), 0),
      pickups: ok.filter(x => x.from === t).length, returns: ok.filter(x => (b.kind === "stay" ? addDays(x.to, 1) : x.to) === t).length,
      out: ok.filter(x => overlap(t, t, x.from, x.to)).length,
      util: car => util(car), avgUtil: fleet.length ? Math.round(fleet.reduce((s, c) => s + util(c), 0) / fleet.length) : 0,
      days: ok.reduce((s, x) => s + daysIn(x.from, x.to), 0), _end: end
    };
  }
  const eur = n => (Math.round(n) + "").replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " €";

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
    let list; try { list = await api("rent_admin_list", { p_token: token() }); } catch (e) { sessionStorage.removeItem(TK); return login(e.message); }
    try { chatInfo = {}; (await api("rent_admin_support_summary", { p_token: token() })).forEach(c => chatInfo[c.slug] = c); } catch (e) {}
    const unreadChats = Object.values(chatInfo).reduce((a, c) => a + (+c.unread || 0), 0);
    const count = k => list.filter(b => state(b) === k).length;
    const S = list.map(stats);
    const sum = f => S.reduce((a, s) => a + f(s), 0);
    const soon = list.filter(b => state(b) === "active" && daysLeft(b) !== null && daysLeft(b) <= 3).length;
    const news = [[count("pending"), "kompani presin miratimin tënd"], [soon, "abonime skadojnë brenda 3 ditësh"], [count("expired"), "abonime kanë skaduar"],
      [unreadChats, "mesazhe të palexuara nga kompanitë"], [sum(s => s.pending), "kërkesa rezervimi presin aprovimin e kompanive"], [sum(s => s.pickups), "marrje makinash sot"], [sum(s => s.returns), "kthime makinash sot"]].filter(x => x[0]);
    let thread = []; if (openChat) { try { thread = await api("rent_admin_support_thread", { p_token: token(), p_slug: openChat }); } catch (e) { openChat = null; } }
    document.title = (count("pending") ? "(" + count("pending") + ") " : "") + "Admin · Rent a Car";

    app.innerHTML = hero(`${list.length} kompani · ${count("pending")} presin miratim · ${count("active")} aktive`) + `<main class="main"><div class="wrap">
      <section class="a-stats" aria-label="Përmbledhje">
        <div><b>${list.length}</b><small>Kompani</small></div>
        <div><b>${list.reduce((a, b) => a + b.cars.length, 0)}</b><small>Makina gjithsej</small></div>
        <div><b>${sum(s => s.total)}</b><small>Rezervime</small></div>
        <div><b>${eur(sum(s => s.revenue))}</b><small>Të ardhura të aprovuara</small></div>
        <div><b>${sum(s => s.out)}</b><small>Makina jashtë tani</small></div>
        <div><b>${S.length ? Math.round(S.reduce((a, s) => a + s.avgUtil, 0) / S.length) : 0}%</b><small>Përdorimi 30 ditë</small></div>
      </section>
      <section class="card" role="status"><h2>Njoftime</h2>${news.length ? news.map(x => `<p class="hint"><strong>${x[0]}</strong> ${x[1]}</p>`).join("") : `<p class="hint">Asgjë e re.</p>`}</section>
      <nav class="jump">${[["all", "Të gjitha"], ["pending", "Presin"], ["active", "Aktive"], ["expired", "Skaduara"], ["blocked", "Të ndalura"]].map(([k, t]) => `<button type="button" class="chip" data-filter="${k}" aria-pressed="${filter === k}">${t}</button>`).join("")}</nav>
      <input id="q" type="search" placeholder="Kërko me emër ose numër" value="${esc(search)}"><div id="list"></div>
      <a class="btn alt" href="../admin.html">← Admin Rezervation (saloni, berber…)</a>
      <button type="button" class="btn alt" id="out">Dil</button></div></main>`;

    const draw = () => {
      const q = search.toLowerCase(), shown = list.filter(b => (filter === "all" || state(b) === filter) && (b.name + " " + b.phone).toLowerCase().includes(q));
      $("list").innerHTML = shown.length ? shown.map(b => {
        const st = state(b), s = stats(b), left = daysLeft(b);
        const fleet = b.cars.map(c => { const u = s.util(c); return `<div class="a-car"><span><b>${esc(c.name)}</b><small>${b.kind === "stay" ? esc((c.rooms || "?") + " dhoma · " + c.seats + " persona") + " · " + (+c.price) + " €/natë" : esc(c.year) + " · " + esc(c.gear) + " · " + esc(c.fuel) + " · " + (+c.price) + " €/ditë"}${c.active ? "" : " · <em>çaktivizuar</em>"}</small></span>
          <span class="a-util" title="Përdorimi në 30 ditët e ardhshme"><i style="width:${u}%"></i><b>${u}%</b></span></div>`; }).join("");
        const next = (b.bookings || []).filter(x => x.status !== "cancelled" && x.to >= today()).sort((a, z) => a.from.localeCompare(z.from)).slice(0, 3)
          .map(x => `<small>${short(x.from)} → ${short(x.to)} · ${esc((b.cars.find(c => c.id === x.carId) || { name: "—" }).name)} · ${esc(x.client)} <em>${x.status === "pending" ? "në pritje" : "aprovuar"}</em></small>`).join("");
        return `<section class="card ${BADGE[st]}"><div class="head"><h2>${esc(b.name)}</h2><em class="badge">${LABEL[st]}</em></div><p class="hint"><b>${b.kind === "stay" ? "Vila / apartamente" : "Rent a Car"}</b></p>
          <p class="hint">${esc(b.phone)} · ${esc(b.country || "XK")}<br>Abonimi deri: <strong>${esc(b.active_until || "pa afat (demo)")}</strong>${left !== null ? ` (${left < 0 ? "skaduar" : left + " ditë"})` : ""}</p>
          ${b.reset_code ? `<p class="hint">🔑 Kodi për fjalëkalim të ri: <strong>${esc(b.reset_code)}</strong> · <a target="_blank" rel="noopener" href="${esc(resetLink(b))}">Dërgoje në WhatsApp</a></p>` : ""}<div class="a-mini"><div><b>${b.cars.length}</b><small>${b.kind === "stay" ? "akomodime" : "makina"}</small></div><div><b>${s.total}</b><small>rezervime</small></div><div><b>${s.pending}</b><small>në pritje</small></div><div><b>${eur(s.revenue)}</b><small>të ardhura</small></div></div>
          <p class="hint">Aprovuar ${s.approved} · anuluar ${s.cancelled} · ${b.kind === "stay" ? "net të rezervuara" : "ditë qiraje"} ${s.days} · potenciale në pritje ${eur(s.potential)}<br>Sot: ${s.pickups} ${b.kind === "stay" ? "mbërritje" : "marrje"} · ${s.returns} ${b.kind === "stay" ? "largime" : "kthime"} · ${s.out} ${b.kind === "stay" ? "të vendosur" : "jashtë"}</p>
          <h3 class="a-h3">${b.kind === "stay" ? "Akomodimet" : "Flota"}</h3>${fleet || `<p class="hint">${b.kind === "stay" ? "Asnjë akomodim." : "Asnjë makinë."}</p>`}
          ${next ? `<h3 class="a-h3">Rezervimet e ardhshme</h3><p class="hint a-next">${next}</p>` : ""}
          <div class="acts">${st === "pending" ? `<button type="button" class="chip ok" data-act="approve" data-s="${esc(b.slug)}" title="Miraton kompaninë; klientët mund të rezervojnë">Mirato</button>` : ""}
          ${b.blocked ? `<button type="button" class="chip ok" data-act="unblock" data-s="${esc(b.slug)}" title="Hap sërish rezervimet">Zhblloko</button>` : `<button type="button" class="chip no" data-act="block" data-s="${esc(b.slug)}" title="Ndalon rezervimet për këtë kompani">Ndalo</button>`}
          <button type="button" class="chip" data-act="month" data-s="${esc(b.slug)}" title="Zgjat abonimin me 1 muaj pasi të ketë paguar">+1 muaj (pagoi)</button>
          <a class="chip" target="_blank" rel="noopener" href="${esc(waLink(b))}" title="Hap WhatsApp me mesazhin gati">Njofto në WhatsApp</a>
          <button type="button" class="chip" data-chat="${esc(b.slug)}">Mesazhe${chatInfo[b.slug] && +chatInfo[b.slug].unread ? ` <b class="count">${+chatInfo[b.slug].unread}</b>` : ""}</button>
          <a class="chip" target="_blank" href="index.html?c=${esc(b.slug)}">Faqja e klientit</a></div>
          <div class="del-zone"><button type="button" class="btn-del" data-del="${esc(b.slug)}">Fshije biznesin</button></div>${openChat === b.slug ? `<div class="chat-thread" id="adminthread">${thread.length ? thread.map(m => `<div class="msg ${m.from_admin ? "out" : "in"}">${m.image ? `<img class="chat-img" src="${esc(m.image)}" alt="">` : ""}${m.body ? `<span>${esc(m.body)}</span>` : ""}<small>${esc(fmtAt(m.at))}</small></div>`).join("") : "<p class=\"hint\">Asnjë mesazh.</p>"}</div><form class="chat-form" id="areplyform"><textarea id="areply" rows="2" maxlength="1000" placeholder="Përgjigju..."></textarea><button class="btn">Dërgo</button></form><div class="err" id="areplyerr" role="alert"></div>` : ""}</section>`;
      }).join("") : `<p class="hint center">Asnjë kompani këtu.</p>`;
    };
    draw();
    $("q").oninput = () => { search = $("q").value; draw(); };
    app.querySelector("main").onclick = async e => {
      const el = e.target.closest("button"); if (!el) return;
      if (el.dataset.filter) { filter = el.dataset.filter; return render(); }
      if (el.dataset.chat) { openChat = openChat === el.dataset.chat ? null : el.dataset.chat; const y = scrollY; await render(); scrollTo(0, y); return; }
      if (el.dataset.del) { const bz = list.find(x => x.slug === el.dataset.del); if (bz) askDelete(bz, (bz.bookings || []).length, "rent_admin_delete_business"); return; }
      if (!el.dataset.act) return;
      const ask = { block: "Ta ndaloj këtë kompani? Klientët s'do të mund të rezervojnë.", month: "Ta zgjat abonimin me 1 muaj?" }[el.dataset.act];
      if (ask && !confirm(ask)) return;
      try { await api("rent_admin_action", { p_token: token(), p_slug: el.dataset.s, p_action: el.dataset.act }); const y = scrollY; await render(); scrollTo(0, y); }
      catch (x) { alert(x.message); }
    };
    if ($("areplyform")) $("areplyform").onsubmit = async e => { e.preventDefault(); const t = $("areply").value.trim(); if (!t) return;
      try { await api("rent_admin_support_reply", { p_token: token(), p_slug: openChat, p_body: t }); const y = scrollY; await render(); scrollTo(0, y); } catch (x) { $("areplyerr").textContent = x.message; } };
    const th = $("adminthread"); if (th) th.scrollTop = th.scrollHeight;
    $("out").onclick = async () => { const t = token(); sessionStorage.removeItem(TK); login(); try { await api("admin_logout", { p_token: t }); } catch (e) {} };
  }
  render();
})();
