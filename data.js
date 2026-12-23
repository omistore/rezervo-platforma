// Shtresa e të dhënave: api(emri, argumentet). Me Supabase thërret funksionet te schema.sql,
// pa Supabase (ose me ?demo=1) i imiton ato në localStorage.
(function () {
  const C = window.CONFIG || {};
  const qs = new URLSearchParams(location.search);
  const DEMO = qs.has("demo") || !C.SUPABASE_URL || !C.SUPABASE_KEY;

  const slugify = s => String(s).toLowerCase().replace(/ë/g, "e").replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

  async function remote(fn, args) {
    const path = fn === "request_reset" && C.SMS ? "/functions/v1/send-reset-sms" : "/rest/v1/rpc/" + fn;
    const r = await fetch(C.SUPABASE_URL.replace(/\/$/, "") + path, {
      method: "POST",
      headers: { apikey: C.SUPABASE_KEY, Authorization: "Bearer " + C.SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(args)
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error((j && j.message) || "Gabim në lidhje.");
    if (j && j.error) throw new Error(j.error);
    return j;
  }

  /* ---------- DEMO ---------- */
  const KEY = "rez_demo_v6";
  const COUNTRY = { XK: "383", AL: "355", TR: "90", DE: "49", EU: "" };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function sampleBookings() {
    const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv"); };
    return [
      { offset: 1, start: 600, dur: 30, service: "Prerje flokësh (shembull)", status: "pending" },
      { offset: 2, start: 690, dur: 60, service: "Trajtim (shembull)", status: "approved" },
      { offset: 3, start: 780, dur: 45, service: "Konsultë (shembull)", status: "pending" },
      { offset: 4, start: 900, dur: 30, service: "Shërbim (shembull)", status: "cancelled" }
    ].map((x, i) => ({
      id: uid(), kind: "booking", is_demo: true, status: x.status, date: day(x.offset),
      start: x.start, dur: x.dur, service: x.service, price: null,
      client: "Klient shembull " + (i + 1), phone: "", lang: "sq"
    }));
  }
  // Vetëm demo: pas çdo kyçjeje biznesi ka 3 rezervime prove për sot, "Në pritje".
  // is_demo: nuk ua zënë orët klientëve; test: lejohet të fshihen një nga një.
  function testBookings(b) {
    b.bookings = b.bookings.filter(x => !x.test).concat([
      ["Filan Fisteku", 600, "Manikyr klasik", "044000001"],
      ["Filane Fisteku", 720, "Manikyr me xhel", "044000002"],
      ["Test Klienti", 840, "Dekorim nail art", "044000003"]
    ].map(([client, start, service, phone]) => ({
      id: uid(), created_at: new Date().toISOString(), kind: "booking", is_demo: true, test: true, status: "pending", date: today(),
      start, dur: 30, service, price: null, client, phone, lang: "sq"
    })));
    return { token: b.slug };
  }
  function seed() {
    const sv = (name, name_en, name_tr, name_de, dur, price, description, icon) => ({ id: uid(), name, name_en, name_tr, name_de, dur, price, description, icon });
    const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv"); };
    const demoServices = [
      sv("Manikyr klasik", "Classic manicure", "Klasik manikür", "Klassische Maniküre", 45, 20, "Përgatitje, formësim dhe lyerje me manikyr klasik.", "nail"),
      sv("Manikyr me xhel", "Gel manicure", "Jel manikür", "Gel-Maniküre", 75, 30, "Përgatitje e thonjve dhe aplikim i manikyrit me xhel.", "nail"),
      sv("Dekorim nail art", "Nail art", "Tırnak tasarımı", "Nageldesign", 30, 10, "Dekorim i personalizuar i një ose disa thonjve.", "nail"),
      sv("Zgjatje thonjsh me xhel", "Gel nail extensions", "Jel tırnak uzatma", "Gel-Nagelverlängerung", 90, 45, "Zgjatje dhe formësim i thonjve me xhel.", "nail"),
      sv("Heqje e xhelit", "Gel removal", "Jel çıkarma", "Gel entfernen", 30, 10, "Heqje e sigurt e xhelit dhe kujdes për thonjtë.", "brush")
    ];
    const bk = (n, start, dur, service, client, status) => ({
      id: uid(), kind: "booking", is_demo: true, demo_busy: true, status,
      date: day(n), start, dur, service, client, phone: "", lang: "sq"
    });
    const aria = {
      name: "Driteza Nails", slug: "studio-aria", pass: "demo1234", phone: "044000000", country: "XK", cc: "383",
      photo: "driteza-nails-logo.svg", address: "Rruga Shembull 12, Prishtinë",
      hours: [null, [540, 1140], [540, 1140], [540, 1140], [540, 1140], [540, 1200], [600, 960]], closed: [],
      services: demoServices.map(s => ({ ...s })),
      bookings: [
        bk(1, 600, 45, "Manikyr klasik", "Klienti A.", "pending"),
        bk(1, 720, 75, "Manikyr me xhel", "Klienti B.", "approved"),
        bk(1, 900, 30, "Dekorim nail art", "Klienti C.", "pending"),
        bk(2, 660, 90, "Zgjatje thonjsh me xhel", "Klienti D.", "approved")
      ]
    };
    return { "studio-aria": aria, "biznesi-demo": {
      name: "Driteza Nails", slug: "biznesi-demo", pass: "demo1234", phone: "044000001", country: "XK", cc: "383",
      hours: [null, [540, 1140], [540, 1140], [540, 1140], [540, 1140], [540, 1140], [540, 1140]],
      photo: "driteza-nails-logo.svg", address: "Rruga Shembull 12, Prishtinë", closed: [], bookings: [],
      services: demoServices.map(s => ({ ...s }))
    } };
  }
  const trialEnd = () => { const d = new Date(); d.setDate(d.getDate() + 10); return d.toLocaleDateString("sv"); };
  function load() {
    let db;
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    if (!db || typeof db !== "object" || Array.isArray(db)) db = seed();
    delete db.admin; // llogaria e vjetër "admin"; admini i platformës është te admin.html
    const studio = db["studio-aria"];
    if (studio) {
      if (studio.name === "Studio Aria") studio.name = "Driteza Nails";
      if (!studio.photo || studio.photo === "studio-aria-logo.svg") studio.photo = "driteza-nails-logo.svg";
      if (!studio.address) studio.address = "Rruga Shembull 12, Prishtinë";
      const oldStudioServices = [
        ["Prerje flokësh", 30, 8], ["Ngjyrosje", 90, 35],
        ["Trajtim fytyre", 60, 25], ["Konsultë", 30, null]
      ];
      const previousStudioServices = [
        ["Prerje dhe stilim flokësh", 45, 15, "Larje, prerje dhe stilim sipas dëshirës."],
        ["Ngjyrosje flokësh", 90, 40, "Konsultim për tonin dhe ngjyrosje profesionale."],
        ["Manikyr klasik", 45, 20, "Formësim, limim dhe lyerje e thonjve."],
        ["Grim për event", 60, 30, "Grim i përshtatur për evente dhe raste të veçanta."],
        ["Pastrim dhe hidratim fytyre", 60, 30, "Pastrim i butë dhe hidratim i fytyrës."]
      ];
      if (Array.isArray(studio.services) &&
          ((studio.services.length === oldStudioServices.length &&
            studio.services.every((s, i) => s.name === oldStudioServices[i][0] && s.dur === oldStudioServices[i][1] && s.price === oldStudioServices[i][2])) ||
           (studio.services.length === previousStudioServices.length &&
            studio.services.every((s, i) => s.name === previousStudioServices[i][0] && s.dur === previousStudioServices[i][1] &&
              s.price === previousStudioServices[i][2] && (!s.description || s.description === previousStudioServices[i][3]))))) {
        studio.services = seed()["studio-aria"].services;
      }
      const oldClients = ["Klienti A.", "Klienti B.", "Klienti C.", "Klienti D."];
      const oldBookingServices = {
        "Trajtim fytyre": ["Manikyr klasik", 45],
        "Pastrim dhe hidratim fytyre": ["Manikyr klasik", 45],
        "Ngjyrosje": ["Manikyr me xhel", 75],
        "Ngjyrosje flokësh": ["Manikyr me xhel", 75],
        "Prerje flokësh": ["Dekorim nail art", 30],
        "Prerje dhe stilim flokësh": ["Dekorim nail art", 30],
        "Grim për event": ["Zgjatje thonjsh me xhel", 90]
      };
      (Array.isArray(studio.bookings) ? studio.bookings : []).forEach(b => {
        if (oldClients.includes(b.client) && (b.phone === "044000000" || b.is_demo)) {
          b.is_demo = true;
          b.demo_busy = true;
          b.phone = "";
          b.status = b.status || "pending";
          if (oldBookingServices[b.service]) {
            [b.service, b.dur] = oldBookingServices[b.service];
          }
        }
      });
      const activeDemo = (Array.isArray(studio.bookings) ? studio.bookings : []).filter(b => b.is_demo && b.demo_busy);
      if (activeDemo.length && activeDemo.every(b => b.date < today())) {
        const demoDay = offset => {
          const d = new Date();
          d.setDate(d.getDate() + offset);
          return d.toLocaleDateString("sv");
        };
        activeDemo.sort((a, b) => a.start - b.start).forEach((b, i) => { b.date = demoDay(i < 3 ? 1 : 2); });
      }
    }
    const demoBusiness = db["biznesi-demo"];
    if (demoBusiness) {
      if (demoBusiness.name === "Biznesi Demo") demoBusiness.name = "Driteza Nails";
      if (!demoBusiness.photo || demoBusiness.photo === "studio-aria-logo.svg") demoBusiness.photo = "driteza-nails-logo.svg";
      if (!demoBusiness.address) demoBusiness.address = "Rruga Shembull 12, Prishtinë";
    }
    const oldDemoNames = ["Shërbimi 1 (p.sh. thonj)", "Shërbimi 2 (p.sh. grim)", "Shërbimi 3 (p.sh. prerje flokësh)"];
    const revisedDemoServices = [
      ["Prerje dhe stilim flokësh", 45, 15, "Larje, prerje dhe stilim sipas dëshirës."],
      ["Ngjyrosje flokësh", 90, 40, "Konsultim për tonin dhe ngjyrosje profesionale."],
      ["Manikyr klasik", 45, 20, "Formësim, limim dhe lyerje e thonjve."],
      ["Grim për event", 60, 30, "Grim i përshtatur për evente dhe raste të veçanta."],
      ["Pastrim dhe hidratim fytyre", 60, 30, "Pastrim i butë dhe hidratim i fytyrës."]
    ];
    if (demoBusiness && Array.isArray(demoBusiness.services) &&
        ((demoBusiness.services.length === oldDemoNames.length &&
          demoBusiness.services.every((s, i) => s.name === oldDemoNames[i])) ||
         (demoBusiness.services.length === revisedDemoServices.length &&
          demoBusiness.services.every((s, i) => s.name === revisedDemoServices[i][0] &&
            s.dur === revisedDemoServices[i][1] && s.price === revisedDemoServices[i][2] &&
            (!s.description || s.description === revisedDemoServices[i][3]))))) {
      demoBusiness.services = seed()["biznesi-demo"].services;
    }
    // Vetëm demo: biznes prove "Admin" (online përdoret databaza, jo ky kod).
    if (!db["admin-demo"]) db["admin-demo"] = { name: "Admin", slug: "admin-demo", pass: "admin1234", phone: "044000002", country: "XK", cc: "383", hours: seed()["biznesi-demo"].hours, closed: [], bookings: [], services: [] };
    return db;
  }
  const fail = m => { throw new Error(m); };
  const overlaps = (b, date, start, dur) => b.status !== "cancelled" && b.date === date && b.start < start + dur && start < b.start + b.dur;

  const tail = p => String(p).replace(/\D/g, "").slice(-8);
  const byPhone = (db, p) => tail(p).length === 8 ? Object.values(db).find(b => tail(b.phone) === tail(p)) : null;
  const local = {
    register(db, { p_name, p_password, p_phone, p_country }) {
      const slug = slugify(p_name);
      if (slug.length < 3) fail("Emri i biznesit duhet të ketë 3 deri 50 shkronja.");
      if (db[slug]) fail("Ky emër është i zënë.");
      if (p_password.length < 8) fail("Fjalëkalimi duhet së paku 8 shenja.");
      if (byPhone(db, p_phone)) fail("Ky numër telefoni është i regjistruar.");
      db[slug] = { name: p_name.trim(), slug, pass: p_password, phone: p_phone, country: p_country, cc: COUNTRY[p_country] ?? "383", active_until: trialEnd(), approved: false, created: today(), hours: seed()["biznesi-demo"].hours, closed: [], bookings: sampleBookings(), services: [] };
      return testBookings(db[slug]);
    },
    login(db, { p_phone, p_password }) {
      const b = byPhone(db, p_phone);
      if (!b || b.pass !== p_password) fail("Numri ose fjalëkalimi është gabim.");
      return testBookings(b);
    },
    request_reset(db, { p_phone }) {
      const b = byPhone(db, p_phone);
      if (!b) return {};
      if (!b.reset || b.reset.until < Date.now()) b.reset = { code: String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0"), until: Date.now() + 864e5, tries: 0 };
      return { demo_code: b.reset.code }; // në demo s'ka SMS, kodi shfaqet në ekran
    },
    reset_password(db, { p_phone, p_code, p_password }) {
      const b = byPhone(db, p_phone), r = b && b.reset;
      if (p_password.length < 8) fail("Fjalëkalimi duhet së paku 8 shenja.");
      if (!r || r.until < Date.now() || r.tries >= 5) fail("Kodi është gabim ose ka skaduar.");
      if (r.code !== p_code) { r.tries++; return { error: "Kodi është gabim ose ka skaduar." }; }
      b.pass = p_password; delete b.reset;
      return testBookings(b);
    },
    // vetëm demo: butoni "Hyr në demo" punon edhe pasi ndryshohet fjalëkalimi provë
    demo_login(db) {
      if (!db["studio-aria"]) db["studio-aria"] = seed()["studio-aria"];
      return testBookings(db["studio-aria"]);
    },
    logout() { return {}; },
    get_business(db, { p_slug }) {
      const b = db[p_slug] || fail("Ky biznes nuk ekziston.");
      return { name: b.name, address: b.address || "", theme: b.theme || "emerald", maps: b.maps || "", photo: b.photo || null, slug: b.slug, active: b.approved !== false && !b.blocked && (!b.active_until || b.active_until >= today()), country: b.country, services: b.services, hours: b.hours, closed: b.closed };
    },
    get_busy(db, { p_slug, p_date }) {
      const b = db[p_slug] || fail("Ky biznes nuk ekziston.");
      return b.bookings.filter(x => (!x.is_demo || x.demo_busy) && x.date === p_date && x.status !== "cancelled").map(x => ({ start: x.start, dur: x.dur }));
    },
    book(db, { p_slug, p_date, p_start, p_service, p_name, p_phone, p_lang, p_instagram }) {
      const b = db[p_slug] || fail("Ky biznes nuk ekziston.");
      if (b.approved === false || b.blocked || (b.active_until && b.active_until < today())) fail("Rezervimet nuk janë aktive.");
      const s = b.services.find(x => x.id === p_service) || fail("Shërbimi nuk ekziston.");
      const day = new Date(p_date + "T12:00").getDay(), h = b.hours[day];
      if (!h || b.closed.includes(p_date) || p_start < h[0] || p_start + s.dur > h[1]) fail("Kjo orë nuk është e lirë.");
      if (p_date < today() || (p_date === today() && p_start <= nowMin())) fail("Kjo orë ka kaluar.");
      if (b.bookings.some(x => (!x.is_demo || x.demo_busy) && overlaps({ ...x, start: x.start - (b.buffer || 0), dur: x.dur + 2 * (b.buffer || 0) }, p_date, p_start, s.dur))) fail("Kjo orë sapo u zu.");
      b.bookings.push({ id: uid(), created_at: new Date().toISOString(), kind: "booking", status: "pending", date: p_date, start: p_start, dur: s.dur, service: s.name, price: s.price, client: p_name, phone: p_phone, lang: p_lang, instagram: p_instagram || "" });
      return {};
    },
    demo_pay(db, { p_token }) { // vetëm demo: imiton pagesën
      const b = db[p_token] || fail("Kyçu sërish.");
      const d = new Date((b.active_until && b.active_until > today() ? b.active_until : today()) + "T12:00");
      d.setMonth(d.getMonth() + 1); b.active_until = d.toLocaleDateString("sv");
      return {};
    },
    admin_login(db, { p_username, p_password }) { // vetëm demo
      if (p_username !== "admin" || p_password !== "admin1234") fail("Emri i përdoruesit ose fjalëkalimi është gabim.");
      return { token: "demo-admin" };
    },
    admin_list(db, { p_token }) {
      if (p_token !== "demo-admin") fail("Kyçu sërish.");
      return Object.values(db).map(b => {
        const bk = b.bookings.filter(x => x.kind !== "block" && !x.is_demo), n = s => bk.filter(x => (x.status || "pending") === s).length;
        return { name: b.name, slug: b.slug, phone: b.phone, country: b.country, created: b.created || null, active_until: b.active_until || null,
          approved: b.approved !== false, blocked: !!b.blocked, services: b.services.map(s => s.name),
          total: bk.length, pending: n("pending"), done: n("approved"), cancelled: n("cancelled") };
      });
    },
    // ---- Biseda biznes <-> admin (demo: ruhet te biznesi, b.support) ----
    support_send(db, { p_token, p_body, p_image }) {
      const b = db[p_token] || fail("Kyçu sërish."), t = String(p_body || "").trim(), im = p_image || null;
      if (t.length > 1000 || (t.length < 1 && !im)) fail("Shkruaj një mesazh ose shto një foto.");
      (b.support = b.support || []).push({ from_admin: false, body: t, image: im, at: new Date().toISOString(), rb: true, ra: false });
      return {};
    },
    support_thread(db, { p_token, p_mark }) {
      const b = db[p_token] || fail("Kyçu sërish."), m = b.support || [];
      const unread = m.filter(x => x.from_admin && !x.rb).length;
      if (p_mark !== false) m.forEach(x => { if (x.from_admin) x.rb = true; });
      return { unread: p_mark !== false ? 0 : unread, messages: m.slice(-100).map(x => ({ from_admin: x.from_admin, body: x.body, image: x.image || null, at: x.at })) };
    },
    admin_support_summary(db, { p_token }) {
      if (p_token !== "demo-admin") fail("Kyçu sërish.");
      return Object.values(db).filter(b => (b.support || []).length).map(b => {
        const m = b.support, last = m[m.length - 1];
        return { name: b.name, slug: b.slug, unread: m.filter(x => !x.from_admin && !x.ra).length, last_body: last.body, last_at: last.at };
      }).sort((a, c) => c.unread - a.unread || (a.last_at < c.last_at ? 1 : -1));
    },
    admin_support_thread(db, { p_token, p_slug }) {
      if (p_token !== "demo-admin") fail("Kyçu sërish.");
      const b = db[p_slug] || fail("Ky biznes nuk ekziston.");
      (b.support || []).forEach(x => { if (!x.from_admin) x.ra = true; });
      return (b.support || []).slice(-200).map(x => ({ from_admin: x.from_admin, body: x.body, image: x.image || null, at: x.at }));
    },
    admin_support_reply(db, { p_token, p_slug, p_body }) {
      if (p_token !== "demo-admin") fail("Kyçu sërish.");
      const b = db[p_slug] || fail("Ky biznes nuk ekziston."), t = String(p_body || "").trim();
      if (t.length < 1 || t.length > 1000) fail("Mesazhi duhet të ketë 1 deri 1000 shenja.");
      (b.support = b.support || []).push({ from_admin: true, body: t, at: new Date().toISOString(), rb: false, ra: true });
      return {};
    },
    admin_action(db, { p_token, p_slug, p_action }) {
      if (p_token !== "demo-admin") fail("Kyçu sërish.");
      const b = db[p_slug] || fail("Ky biznes nuk ekziston.");
      if (p_action === "approve") b.approved = true;
      if (p_action === "block") b.blocked = true;
      if (p_action === "unblock") b.blocked = false;
      if (p_action === "month") {
        const d = new Date((b.active_until && b.active_until > today() ? b.active_until : today()) + "T12:00");
        d.setMonth(d.getMonth() + 1); b.active_until = d.toLocaleDateString("sv");
      }
      return {};
    },
    admin_delete_business(db, { p_token, p_slug }) {
      if (p_token !== "demo-admin") fail("Kyçu sërish.");
      if (!db[p_slug]) fail("Ky biznes nuk ekziston.");
      delete db[p_slug];
      return {};
    },
    owner_data(db, { p_token }) {
      const b = db[p_token] || fail("Kyçu sërish.");
      if (b.bookings.some(x => x.test && x.date < today())) testBookings(b);
      const { pass, ...rest } = b;
      return { ...rest, active_until: b.active_until || null, bookings: b.bookings.filter(x => x.date >= today()) };
    },
    save_settings(db, { p_token, p_phone, p_cc, p_hours, p_closed, p_address, p_maps }) {
      if (tail(p_phone).length < 8) fail("Shkruaj telefonin e biznesit.");
      const other = byPhone(db, p_phone);
      if (other && other.slug !== p_token) fail("Ky numër telefoni është i regjistruar.");
      Object.assign(db[p_token] || fail("Kyçu sërish."), { phone: p_phone, cc: p_cc, hours: p_hours, closed: p_closed, address: p_address, maps: p_maps });
      return {};
    },
    get_buffer(db, { p_slug }) { return (db[p_slug] || {}).buffer || 0; },
    set_buffer(db, { p_token, p_buffer }) { const n = +p_buffer; if (!(n >= 0 && n <= 120)) fail("Të dhëna të pavlefshme."); (db[p_token] || fail("Kyçu sërish.")).buffer = n; return {}; },
    get_instagram(db, { p_slug }) { return (db[p_slug] || {}).instagram || ""; },
    set_instagram(db, { p_token, p_instagram }) { (db[p_token] || fail("Kyçu sërish.")).instagram = String(p_instagram || "").slice(0, 30); return {}; },
    set_theme(db, { p_token, p_theme }) {
      (db[p_token] || fail("Kyçu sërish.")).theme = p_theme;
      return {};
    },
    set_name(db, { p_token, p_name }) {
      const n = String(p_name || "").trim();
      if (n.length < 3 || n.length > 50) fail("Emri i biznesit duhet të ketë 3 deri 50 shkronja.");
      (db[p_token] || fail("Kyçu sërish.")).name = n;
      return {};
    },
    set_photo(db, { p_token, p_photo }) {
      (db[p_token] || fail("Kyçu sërish.")).photo = p_photo;
      return {};
    },
    save_service(db, { p_token, p_name, p_dur, p_price, p_icon, p_description }) {
      if (String(p_description || "").length > 300) fail("Detajet e shërbimit duhet të jenë deri në 300 shenja.");
      (db[p_token] || fail("Kyçu sërish.")).services.push({ id: uid(), name: p_name, dur: p_dur, price: p_price, icon: p_icon, description: String(p_description || "").trim() });
      return {};
    },
    update_service(db, { p_token, p_id, p_name, p_dur, p_price, p_icon, p_description }) {
      const b = db[p_token] || fail("Kyçu sërish.");
      const s = b.services.find(x => x.id === p_id) || fail("Shërbimi nuk ekziston.");
      if (String(p_description || "").length > 300) fail("Detajet e shërbimit duhet të jenë deri në 300 shenja.");
      Object.assign(s, { name: p_name.trim(), dur: p_dur, price: p_price, icon: p_icon, description: String(p_description || "").trim() });
      return {};
    },
    delete_service(db, { p_token, p_id }) {
      const b = db[p_token] || fail("Kyçu sërish.");
      b.services = b.services.filter(x => x.id !== p_id);
      return {};
    },
    add_block(db, { p_token, p_date, p_start, p_end }) {
      const b = db[p_token] || fail("Kyçu sërish.");
      if (p_end <= p_start) fail("Ora e mbarimit duhet të jetë pas fillimit.");
      const hit = b.bookings.filter(x => x.date === p_date && x.status !== "cancelled" && (!x.is_demo || x.test) && x.start < p_end && p_start < x.start + x.dur);
      if (hit.some(x => x.kind !== "block")) fail("Ke një rezervim në këtë kohë. Anuloje atë së pari ose zgjidh orë tjetër.");
      if (hit.length) fail("Kjo kohë është bllokuar tashmë.");
      b.bookings.push({ id: uid(), kind: "block", date: p_date, start: p_start, dur: p_end - p_start });
      return {};
    },
    set_status(db, { p_token, p_id, p_status }) {
      const b = db[p_token] || fail("Kyçu sërish.");
      const x = b.bookings.find(x => x.id === p_id);
      if (!x) return {};
      // rikthimi i një të anuluari: vetëm nëse ora është ende e lirë
      if (!x.is_demo && x.status === "cancelled" && b.bookings.some(o => o !== x && !o.is_demo && overlaps(o, x.date, x.start, x.dur))) fail("Kjo orë është zënë ndërkohë.");
      x.status = p_status;
      return {};
    },
    delete_booking(db, { p_token, p_id }) {
      const b = db[p_token] || fail("Kyçu sërish.");
      b.bookings = b.bookings.filter(x => x.id !== p_id);
      return {};
    },
    clear_demo_bookings(db, { p_token }) {
      const b = db[p_token] || fail("Kyçu sërish.");
      b.bookings = b.bookings.filter(x => !x.is_demo);
      return {};
    }
  };

  async function api(fn, args) {
    if (!DEMO) return remote(fn, args);
    const db = load();
    const out = local[fn](db, args);
    localStorage.setItem(KEY, JSON.stringify(db));
    if (out.error) throw new Error(out.error);
    return JSON.parse(JSON.stringify(out));
  }

  window.DATA = { api, DEMO, slugify, today, nowMin };
})();
