// Paneli i pronarit të platformës Rent a Car (administratori).
// Miraton kompanitë, kontrollon abonimin dhe sheh punën e tyre: flota, rezervimet, të ardhurat, marrjet/kthimet.
// Demo: lexon kompaninë nga localStorage (e njëjta që e menaxhon paneli ?panel).
(function () {
  const app = document.getElementById("app");
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const KEY = "rez_rent_demo_v2", TK = "rez_rent_admin_demo";
  const iso = d => d.toLocaleDateString("sv");
  const today = () => iso(new Date());
  const addDays = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d); };
  const daysIn = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5) + 1;
  const overlap = (a1, a2, b1, b2) => a1 <= b2 && a2 >= b1;
  const MON = ["jan", "shk", "mar", "pri", "maj", "qer", "kor", "gus", "sht", "tet", "nën", "dhj"];
  const short = s => { const d = new Date(s + "T12:00:00"); return d.getDate() + " " + MON[d.getMonth()]; };
  const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.cars) return d; } catch (e) {} return null; };
  const save = d => localStorage.setItem(KEY, JSON.stringify(d));
  const hero = sub => `<header class="hero"><div class="wrap"><h1>Admin <i>Rent a Car</i></h1><p>${sub}</p></div></header>`;
  let filter = "all", search = "";
  // DEMO_ONLY: ky admin lexon të dhëna nga shfletuesi dhe ka fjalëkalim demo. Në publik punon vetëm me ?demo=1; admini real do të lidhet me bazën e të dhënave.
  const DEMO = new URLSearchParams(location.search).has("demo");

  function login(msg) {
    app.innerHTML = hero("Vetëm për pronarin e platformës") + `<main class="main"><div class="wrap"><form class="card" id="f">
      <input id="user" type="text" autocomplete="username" placeholder="Emri i përdoruesit" value="admin" maxlength="64" required>
      <input id="pw" type="password" autocomplete="current-password" placeholder="Fjalëkalimi i adminit" required>
      <div class="err" role="alert">${esc(msg || "")}</div><button class="btn">Kyçu</button></form></div></main>`;
    $("f").onsubmit = e => { e.preventDefault();
      if ($("user").value.trim() !== "admin" || $("pw").value !== "admin1234") return login("Emri i përdoruesit ose fjalëkalimi është gabim.");
      sessionStorage.setItem(TK, "1"); render(); };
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
      : left !== null && left <= 3 ? "abonimi juaj skadon pas " + left + " ditësh (13€ në muaj)." : "llogaria juaj është aktive. Klientët mund të rezervojnë makinat.";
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
      pickups: ok.filter(x => x.from === t).length, returns: ok.filter(x => x.to === t).length,
      out: ok.filter(x => overlap(t, t, x.from, x.to)).length,
      util: car => util(car), avgUtil: fleet.length ? Math.round(fleet.reduce((s, c) => s + util(c), 0) / fleet.length) : 0,
      days: ok.reduce((s, x) => s + daysIn(x.from, x.to), 0), _end: end
    };
  }
  const eur = n => (Math.round(n) + "").replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " €";

  function render() {
    if (!sessionStorage.getItem(TK)) return login();
    const db = load(), list = db ? [db] : [];
    const count = k => list.filter(b => state(b) === k).length;
    const S = list.map(stats);
    const sum = f => S.reduce((a, s) => a + f(s), 0);
    const soon = list.filter(b => state(b) === "active" && daysLeft(b) !== null && daysLeft(b) <= 3).length;
    const news = [[count("pending"), "kompani presin miratimin tënd"], [soon, "abonime skadojnë brenda 3 ditësh"], [count("expired"), "abonime kanë skaduar"],
      [sum(s => s.pending), "kërkesa rezervimi presin aprovimin e kompanive"], [sum(s => s.pickups), "marrje makinash sot"], [sum(s => s.returns), "kthime makinash sot"]].filter(x => x[0]);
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
      <button type="button" class="btn alt" id="reset">Rikthe të dhënat e demos</button>
      <button type="button" class="btn alt" id="out">Dil</button></div></main>`;

    const draw = () => {
      const q = search.toLowerCase(), shown = list.filter(b => (filter === "all" || state(b) === filter) && (b.name + " " + b.phone).toLowerCase().includes(q));
      $("list").innerHTML = shown.length ? shown.map(b => {
        const st = state(b), s = stats(b), left = daysLeft(b);
        const fleet = b.cars.map(c => { const u = s.util(c); return `<div class="a-car"><span><b>${esc(c.name)}</b><small>${esc(c.year)} · ${esc(c.gear)} · ${esc(c.fuel)} · ${+c.price} €/ditë${c.active ? "" : " · <em>çaktivizuar</em>"}</small></span>
          <span class="a-util" title="Përdorimi në 30 ditët e ardhshme"><i style="width:${u}%"></i><b>${u}%</b></span></div>`; }).join("");
        const next = (b.bookings || []).filter(x => x.status !== "cancelled" && x.to >= today()).sort((a, z) => a.from.localeCompare(z.from)).slice(0, 3)
          .map(x => `<small>${short(x.from)} → ${short(x.to)} · ${esc((b.cars.find(c => c.id === x.carId) || { name: "—" }).name)} · ${esc(x.client)} <em>${x.status === "pending" ? "në pritje" : "aprovuar"}</em></small>`).join("");
        return `<section class="card ${BADGE[st]}"><div class="head"><h2>${esc(b.name)}</h2><em class="badge">${LABEL[st]}</em></div>
          <p class="hint">${esc(b.phone)} · ${esc(b.country || "XK")}<br>Abonimi deri: <strong>${esc(b.active_until || "pa afat (demo)")}</strong>${left !== null ? ` (${left < 0 ? "skaduar" : left + " ditë"})` : ""}</p>
          <div class="a-mini"><div><b>${b.cars.length}</b><small>makina</small></div><div><b>${s.total}</b><small>rezervime</small></div><div><b>${s.pending}</b><small>në pritje</small></div><div><b>${eur(s.revenue)}</b><small>të ardhura</small></div></div>
          <p class="hint">Aprovuar ${s.approved} · anuluar ${s.cancelled} · ditë qiraje ${s.days} · potenciale në pritje ${eur(s.potential)}<br>Sot: ${s.pickups} marrje · ${s.returns} kthime · ${s.out} jashtë</p>
          <h3 class="a-h3">Flota</h3>${fleet || `<p class="hint">Asnjë makinë.</p>`}
          ${next ? `<h3 class="a-h3">Rezervimet e ardhshme</h3><p class="hint a-next">${next}</p>` : ""}
          <div class="acts">${st === "pending" ? `<button type="button" class="chip ok" data-act="approve" title="Miraton kompaninë; klientët mund të rezervojnë">Mirato</button>` : ""}
          ${b.blocked ? `<button type="button" class="chip ok" data-act="unblock" title="Hap sërish rezervimet">Zhblloko</button>` : `<button type="button" class="chip no" data-act="block" title="Ndalon rezervimet për këtë kompani">Ndalo</button>`}
          <button type="button" class="chip" data-act="month" title="Zgjat abonimin me 1 muaj pasi të ketë paguar">+1 muaj (pagoi)</button>
          <a class="chip" target="_blank" rel="noopener" href="${esc(waLink(b))}" title="Hap WhatsApp me mesazhin gati">Njofto në WhatsApp</a>
          <a class="chip" target="_blank" href="index.html?c=demo&demo=1">Faqja e klientit</a>
          <a class="chip" target="_blank" href="index.html?panel&demo=1">Paneli i kompanisë</a></div></section>`;
      }).join("") : `<p class="hint center">Asnjë kompani këtu. Hap njëherë panelin (?panel&demo=1) që të krijohet demoja.</p>`;
    };
    draw();
    $("q").oninput = () => { search = $("q").value; draw(); };
    app.querySelector("main").onclick = e => {
      const el = e.target.closest("button"); if (!el) return;
      if (el.dataset.filter) { filter = el.dataset.filter; return render(); }
      if (el.id === "reset") { if (confirm("Ta rikthej demon? Të gjitha rezervimet dhe makinat e demos fshihen.")) { localStorage.removeItem(KEY); render(); } return; }
      if (!el.dataset.act) return;
      const ask = { block: "Ta ndaloj këtë kompani? Klientët s'do të mund të rezervojnë.", month: "Ta zgjat abonimin me 1 muaj?" }[el.dataset.act];
      if (ask && !confirm(ask)) return;
      const d = load(), a = el.dataset.act;
      if (a === "approve") d.approved = true; else if (a === "block") d.blocked = true; else if (a === "unblock") d.blocked = false; else if (a === "month") d.active_until = addMonth(d);
      save(d); render();
    };
    $("out").onclick = () => { sessionStorage.removeItem(TK); login(); };
  }
  if (!DEMO) { app.innerHTML = hero("Paneli i pronarit") + `<main class="main"><div class="wrap"><section class="card"><p class="hint center">Ky admin është ende në version demo dhe nuk është i hapur për publikun.<br>Kur të lidhet me bazën e të dhënave, do të kërkojë hyrje të sigurt.</p></section></div></main>`; return; }
  render();
})();
