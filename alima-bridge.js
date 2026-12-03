// Connects the Alima portal prototype (alima.html) to the Manex demo server.
// alima.html is the client's prototype, kept as delivered. This file runs after it and uses its
// globals (S, UI, MODAL, render, save, seed, migrate, migrate9, cust, staffById, t, b, toast, esc ...).
//
// What it adds:
//  1. Shared data: the portal state lives on the Manex server (/api/alima), so the customer app,
//     the customer office and the back office see the same orders, payments and messages across
//     windows. Writes carry the version they were based on; a stale write is refused and the
//     newer state is loaded instead of being overwritten.
//  2. Sign-in from Manex: a Manex operations session opens the back office as "Opérations Manex";
//     the Manex Alima shop session (AL-001) opens the customer app as Alimentation Maman Nzuzi.
//  3. PDF and CSV downloads in a normal browser (the prototype used the Claude artifact runtime).
//  4. The live "your rep is N stops away" card for the Manex-linked shop.
(() => {
  "use strict";
  const API = /^https?:$/.test(location.protocol) ? "/api/alima" : null;
  const params = new URLSearchParams(location.search);
  const embedded = window.top !== window;
  const MX = window.MX = { ver: 0, pushing: false, dirty: false, pending: null, ssoCust: null, ssoStaff: null, token: null, rep: null, deliveries: [], tick: 0 };
  const strip = (k, v) => k === "photoUrl" ? undefined : v;

  /* ---------- strings for the additions (other languages fall back to fr / en) ---------- */
  Object.assign(T.fr, {
    mx_rep_near: "{rep}, votre livreur Alima, est à {n} arrêts de chez vous",
    mx_rep_eta: "Arrivée prévue vers {t} · position en direct",
    mx_delivery_title: "Livraison Alima",
    mx_delivery_assigned: "Attribuée à {rep}",
    mx_delivery_onway: "{rep} est en route",
    mx_delivery_delivered: "Livrée par {rep}",
    mx_delivery_eta: "Arrivée estimée dans {n} min",
    mx_delivery_open: "Voir la commande",
    mx_delivery_demo: "Suivi de démonstration · messages WhatsApp simulés",
    mx_shop_account: "Créer un compte boutique ou se connecter par e-mail",
    mx_profile_details: "Informations de la boutique",
    mx_profile_sells: "Produits vendus",
    mx_profile_landmark: "Point de repère",
    mx_profile_location: "Coordonnées GPS",
    mx_wa_assigned: "Alima : votre commande {id} est attribuée à {rep}.",
    mx_wa_onway: "Alima : {rep} est en route avec votre commande {id}.",
    mx_wa_delivered: "Alima : votre commande {id} a été livrée par {rep}.",
    mx_conflict: "Données mises à jour depuis une autre session. Vérifiez, puis refaites votre dernière action si besoin.",
    mx_offline: "Serveur Manex injoignable : les changements restent sur cet appareil."
  });
  Object.assign(T.en, {
    mx_rep_near: "{rep}, your Alima delivery rep, is {n} stops away",
    mx_rep_eta: "Expected around {t} · live position",
    mx_delivery_title: "Alima delivery",
    mx_delivery_assigned: "Assigned to {rep}",
    mx_delivery_onway: "{rep} is on the way",
    mx_delivery_delivered: "Delivered by {rep}",
    mx_delivery_eta: "Estimated arrival in {n} min",
    mx_delivery_open: "View order",
    mx_delivery_demo: "Demo tracking · WhatsApp messages are simulated",
    mx_shop_account: "Create a shop account or sign in with email",
    mx_profile_details: "Shop information",
    mx_profile_sells: "Products sold",
    mx_profile_landmark: "Nearby landmark",
    mx_profile_location: "GPS location",
    mx_wa_assigned: "Alima: your order {id} is assigned to {rep}.",
    mx_wa_onway: "Alima: {rep} is on the way with your order {id}.",
    mx_wa_delivered: "Alima: your order {id} was delivered by {rep}.",
    mx_conflict: "Data was updated from another session. Check, then redo your last action if needed.",
    mx_offline: "Can't reach the Manex server: changes stay on this device."
  });

  // The existing prototype login stays available for its seeded sample shops; the
  // server-backed shop account path is also reachable when opening Alima directly.
  const originalLoginBody = loginBody;
  loginBody = function () {
    const body = originalLoginBody();
    if (params.get("seed") === "1" || !["client", "web"].includes(UI.view)) return body;
    return body + `<a class="mx-account-link" href="/?customer=1"${embedded ? ' target="_top"' : ''}>${esc(t("mx_shop_account"))}</a>`;
  };

  /* ---------- demo records that link Alima to Manex ---------- */
  function migrateManex() {
    let changed = false;
    if (!cust("C05")) {
      const line = (sku, qty) => { const p = prod(sku); return { sku, name: p.name, qty, price: p.price }; };
      const dates = (startAgo, n, gap) => Array.from({ length: n }, (_, i) => ago(Math.max(0, startAgo - i * gap)));
      S.customers.push({ id: "C05", shop: "Alimentation Maman Nzuzi", owner: "Nzuzi Makiese", city: "Kinshasa", commune: "Gombe, av. du Commerce",
        phone: "850000501", limit: 1500, lang: "fr", channel: "wa", country: "CD", bonus: 0,
        users: [{ name: "Nzuzi Makiese", phone: "850000501", role: "owner" }] });
      S.orders.push(
        { id: "ALM-" + (S.nextOrder++), cust: "C05", date: ago(34), lines: [line("HUI-12", 4), line("SUC-10", 6), line("SOD-24", 10), line("SAV-72", 2)],
          status: "active", step: 7, stepDates: dates(33, 8, 2), received: true, note: "", eta: ago(18) },
        { id: "ALM-" + (S.nextOrder++), cust: "C05", date: ago(8), lines: [line("RIZ-25", 5), line("TOM-48", 4), line("EAU-12", 15), line("LES-20", 3)],
          status: "active", step: 3, stepDates: dates(7, 4, 2), received: false, note: "", eta: ahead(6) });
      S.payments.push({ id: "P-" + (S.nextPay++), cust: "C05", date: ago(20), method: "m_mpesa", amount: 300, ref: "QHN4K8PL2", status: "ok", shot: true, verified: { by: "Finance", ref: "QHN4K8PL2" } });
      changed = true;
    }
    if (!staffById("MX1")) {
      S.staff.push({ id: "MX1", name: "Opérations Manex", email: "operations@manex.test", role: "admin", pw: null, active: true, last: null, fails: 0, sso: true });
      changed = true;
    }
    return changed;
  }
  const origMigrate9 = migrate9;
  // Runs after the prototype's own upgrade, including after "Restart demo"; MX.added says whether to save.
  migrate9 = function () { origMigrate9(); if (migrateManex()) MX.added = true; };

  /* ---------- local copy + server sync ---------- */
  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(S, strip)); } catch (e) {} };
  save = function () { persist(); push(); };

  async function push() {
    if (!API) return;
    if (MX.pushing) { MX.dirty = true; return; }
    MX.pushing = true;
    try {
      const r = await fetch(API, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ base: MX.ver, state: S }, strip) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 409) { MX.dirty = false; MX.pushing = false; adopt(j, true); return; }
      if (r.ok) MX.ver = j.version;
    } catch (e) { toast(esc(t("mx_offline"))); }
    MX.pushing = false;
    if (MX.dirty) { MX.dirty = false; push(); }
  }

  function settle() {
    if (UI.session && !cust(UI.session)) UI.session = null;
    if (UI.boUser && !staffById(UI.boUser)) UI.boUser = null;
    if (UI.orderId && !S.orders.some(o => o.id === UI.orderId)) UI.orderId = null;
    if (UI.parcelId && !(S.parcels || []).some(p => p.id === UI.parcelId)) UI.parcelId = null;
  }
  // Load a state from the server (j = {version, state}); a null state means the demo was reset.
  function adopt(j, conflict) {
    MX.ver = j.version;
    MX.added = false;
    if (j.state) { S = j.state; migrate(); migrate9(); persist(); if (MX.added) push(); }
    else { S = seed(); migrate(); migrate9(); persist(); push(); }
    settle(); render();
    if (conflict) toast(esc(t("mx_conflict")));
  }
  const busy = () => { const a = document.activeElement; return !!MODAL || MX.pushing || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.id !== "prodSearch" && a.id !== "logSearch"); };
  function tryApply() {
    if (busy()) return;
    if (MX.pending) { const j = MX.pending; MX.pending = null; if (j.version !== MX.ver) { MX.repDirty = false; adopt(j); return; } }
    if (MX.repDirty) { MX.repDirty = false; if (UI.tab === "home" || UI.tab === "orders" || UI.orderId) render(); }
  }

  async function poll() {
    if (!API) return;
    try {
      const r = await fetch(API + "?since=" + MX.ver, { cache: "no-store" });
      if (r.status === 200) { const j = await r.json(); if (j.version !== MX.ver) MX.pending = j; }
    } catch (e) {}
    tryApply();
    if (MX.token && ++MX.tick % 4 === 0) loadRep();
  }

  /* ---------- sign-in from Manex ---------- */
  async function sso() {
    let tok = null;
    try { tok = (JSON.parse(sessionStorage.getItem("manex-session") || "null") || {}).token || null; } catch (e) {}
    if (!tok || !API) return;
    try {
      const r = await fetch("/api/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "alima-sso", token: tok }) });
      if (!r.ok) return;
      const j = await r.json();
      if (j.staff && j.staff.id) {
        // Each Manex login opens the back office as that person; the record is created on first use.
        const d = j.staff; let u = staffById(d.id);
        if (!u) { u = { id: d.id, name: d.name, email: d.email, role: d.role, pw: null, active: true, last: null, fails: 0, sso: true }; S.staff.push(u); }
        else if (u.sso) { u.name = d.name; u.role = d.role; }
        if (u.active) { MX.ssoStaff = u.id; if (UI.boUser !== u.id) { UI.boUser = u.id; u.last = ago(0); logIt("l_signin", {}, u.name + " · " + b("r_" + u.role) + " · Manex"); save(); } }
      }
      if (j.customer && cust(j.customer)) {
        MX.ssoCust = j.customer; MX.token = tok;
        if (UI.view === "bo") UI.view = "client";
        if (UI.session !== j.customer) { UI.session = j.customer; UI.lang = cust(j.customer).lang || UI.lang; saveUi(); UI.tab = "home"; UI.orderId = null; logIt("l_cust_signin", { via: "Manex" }, cust(j.customer).shop); save(); }
        await loadRep();
      }
    } catch (e) {}
  }
  async function loadRep() {
    if (!MX.token) return;
    try {
      const r = await fetch("/api/portal?token=" + encodeURIComponent(MX.token), { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      const next = j.shop && j.shop.rep ? { rep: j.shop.rep, n: j.shop.stopsAway, eta: j.shop.eta } : null;
      const deliveries = Array.isArray(j.deliveries) ? j.deliveries : [];
      if (JSON.stringify(next) !== JSON.stringify(MX.rep) || JSON.stringify(deliveries) !== JSON.stringify(MX.deliveries)) { MX.rep = next; MX.deliveries = deliveries; MX.repDirty = true; }
      if (MX.repDirty && !busy()) { MX.repDirty = false; if (UI.tab === "home" || UI.tab === "orders" || UI.orderId) render(); }
    } catch (e) {}
  }
  // Signing out of the Manex-linked shop also ends the Manex shop session.
  document.addEventListener("click", e => {
    if (e.target.closest('[data-act="signout"]') && MX.ssoCust) { MX.ssoCust = null; MX.token = null; MX.rep = null; MX.deliveries = []; try { sessionStorage.removeItem("manex-session"); } catch (err) {} }
  }, true);

  /* ---------- live rep card on the customer home ---------- */
  const repCard = c => (MX.rep && c.id === MX.ssoCust)
    ? `<div class="mx-rep"><span class="mx-live" aria-hidden="true"></span><div><b>${esc(t("mx_rep_near", { rep: MX.rep.rep, n: MX.rep.n }))}</b><span>${esc(t("mx_rep_eta", { t: MX.rep.eta }))}</span></div></div>` : "";
  function deliveryCard(c, orderId) {
    if (!c || c.id !== MX.ssoCust) return "";
    const deliveries = MX.deliveries.filter(d => !orderId || d.id === orderId);
    if (!deliveries.length) return "";
    return `<section class="mx-deliveries"><div class="mx-deliveries-head"><b>${esc(t("mx_delivery_title"))}</b><span>${esc(t("mx_delivery_demo"))}</span></div>${deliveries.map(d => {
      const key = d.status === "delivered" ? "mx_delivery_delivered" : d.status === "on_the_way" ? "mx_delivery_onway" : "mx_delivery_assigned";
      return `<div class="mx-delivery"><div><strong>${esc(d.id)}</strong><span>${esc(t(key, {rep:d.rep || "Alima"}))}</span>${d.status === "on_the_way" && Number.isFinite(d.etaMin) ? `<small>${esc(t("mx_delivery_eta", {n:d.etaMin}))}</small>` : ""}</div>${orderId ? "" : `<button type="button" data-act="openOrder" data-id="${esc(d.id)}">${esc(t("mx_delivery_open"))}</button>`}</div>`;
    }).join("")}</section>`;
  }
  const origHome = cHome;
  cHome = function (c) {
    const html = origHome(c), card = repCard(c), deliveries = deliveryCard(c);
    if (!card && !deliveries) return html;
    const i = html.indexOf('<div class="truckline">');
    if (i >= 0 && card) { const j = html.indexOf("</div></div>", i) + 12; return html.slice(0, i) + `<div class="truckwrap">${card}${html.slice(i, j)}</div>` + deliveries + html.slice(j); }
    const n = html.indexOf("</nav>") + 6;
    return html.slice(0, n) + (card ? `<div class="truckwrap">${card}</div>` : "") + deliveries + html.slice(n);
  };
  const origOrder = cOrder;
  cOrder = function (c, o) { return origOrder(c, o) + (o ? deliveryCard(c, o.id) : ""); };
  const origAccount = cAccount;
  cAccount = function (c) {
    const html = origAccount(c);
    if (c.id !== MX.ssoCust || !(c.sells || c.landmark || c.lat != null)) return html;
    const names = UI.lang === "en" ? {alimentation:"Groceries",boissons:"Drinks",hygiene:"Personal care",menage:"Household goods",pharmacie:"Pharmacy",resto:"Restaurant",quincaillerie:"Hardware",autre:"Other"} : {alimentation:"Alimentation",boissons:"Boissons",hygiene:"Hygiène",menage:"Produits ménagers",pharmacie:"Pharmacie",resto:"Restaurant",quincaillerie:"Quincaillerie",autre:"Autre"};
    const rows = [];
    if (Array.isArray(c.sells) && c.sells.length) rows.push(`<div><span>${esc(t("mx_profile_sells"))}</span><b>${esc(c.sells.map(k => names[k] || k).join(", "))}</b></div>`);
    if (c.landmark) rows.push(`<div><span>${esc(t("mx_profile_landmark"))}</span><b>${esc(c.landmark)}</b></div>`);
    if (c.lat != null && c.lng != null) rows.push(`<div><span>${esc(t("mx_profile_location"))}</span><b>${esc(Number(c.lat).toFixed(5))}, ${esc(Number(c.lng).toFixed(5))}</b></div>`);
    const card = `<section class="card mx-profile"><h2>${esc(t("mx_profile_details"))}</h2>${rows.join("")}</section>`;
    const end = html.indexOf("</section>") + "</section>".length;
    return end >= "</section>".length ? html.slice(0, end) + card + html.slice(end) : html + card;
  };

  /* ---------- shops hidden from Manex ---------- */
  Object.assign(T.fr, { mx_shop_off: "Ce compte boutique est désactivé. Contactez Alima." });
  Object.assign(T.en, { mx_shop_off: "This shop account is disabled. Please contact Alima." });
  Object.assign(B.fr, { l_mx_shop_add: "Boutique ajoutée depuis Manex : {shop}", l_mx_shop_edit: "Boutique modifiée depuis Manex : {shop}", l_mx_shop_hide: "Boutique masquée depuis Manex : {shop}", l_mx_shop_show: "Boutique réactivée depuis Manex : {shop}", mx_hidden: "Masquée" });
  Object.assign(B.en, { l_mx_shop_add: "Shop added from Manex: {shop}", l_mx_shop_edit: "Shop updated from Manex: {shop}", l_mx_shop_hide: "Shop hidden from Manex: {shop}", l_mx_shop_show: "Shop shown again from Manex: {shop}", mx_hidden: "Hidden" });
  const origHandle = handleForm;
  handleForm = function (fid) {
    let c = null;
    if (fid === "phoneForm") { const ph = ((document.getElementById("loginPhone") || {}).value || "").replace(/\D/g, "").replace(/^243/, "").replace(/^0/, ""); c = S.customers.find(x => x.users.some(u => u.phone === ph)); if (c) UI.loginPhone = ph; }
    if (fid === "webEmailForm") { const hit = custUserByEmail(((document.getElementById("webEmail") || {}).value || "").trim().toLowerCase()); c = hit && hit.c; }
    if (c && c.active === false) { UI.loginErr = t("mx_shop_off"); render(); return; }
    return origHandle(fid);
  };
  const origCustomers = boCustomers9;
  boCustomers9 = function () {
    let html = origCustomers();
    S.customers.filter(c => c.active === false).forEach(c => { const a = `<tr><td><b>${esc(c.shop)}</b>`; html = html.replace(a, `<tr class="mx-off"><td><b>${esc(c.shop)}</b> <span class="pill bad">${esc(b("mx_hidden"))}</span>`); });
    return html;
  };

  /* ---------- PDFs in the Manex colours ---------- */
  pdfHead = function (doc, title, number, dateIso, extra) {
    const W = doc.internal.pageSize.getWidth();
    doc.setFillColor(17, 17, 16); doc.rect(0, 0, W, 26, "F"); doc.setFillColor(106, 59, 245); doc.rect(0, 26, W, 1.6, "F");
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(20); doc.text("ALIMA", 14, 16.5);
    doc.setFillColor(203, 242, 74); doc.circle(14 + doc.getTextWidth("ALIMA") + 1.8, 15.6, 1.1, "F");
    doc.setFontSize(10); doc.setFont("helvetica", "normal"); doc.text(pz(title), W - 14, 12, { align: "right" });
    doc.setFont("courier", "bold"); doc.text(pz(number), W - 14, 18.5, { align: "right" });
    doc.setTextColor(17, 17, 16); doc.setFont("helvetica", "normal"); doc.setFontSize(9.5);
    doc.text("Date : " + pd(dateIso), W - 14, 36, { align: "right" });
    if (extra) doc.text(pz(extra), W - 14, 41, { align: "right" });
  };

  /* ---------- downloads in a normal browser ---------- */
  offerFile = async function (filename, make) {
    toast(esc(t("dl_busy")));
    let blob;
    try { blob = await make(); } catch (e) { toast(esc(t("dl_unavail"))); return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = filename; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast(esc(t("downloaded", { f: filename })));
  };

  /* ---------- Manex look: violet / lime / ink, Geist, soft cards, always light ---------- */
  document.documentElement.setAttribute("data-theme", "light");
  const font = document.createElement("link");
  font.rel = "stylesheet"; font.href = "https://fonts.googleapis.com/css2?family=Geist:wght@300..700&family=Geist+Mono:wght@400;500&display=swap";
  document.head.appendChild(font);
  const css = document.createElement("style");
  css.textContent = `
    :root,:root[data-theme="light"]{
      --bg:#fff;--surface:#f5f5f2;--surface-2:#fff;--ink:#111110;--muted:#7d7d76;--line:#e6e6e1;--line-strong:#d8d8d2;
      --brand:#111110;--on-brand:#fff;--accent:#6a3bf5;--on-accent:#fff;
      --gold:#5126e0;--gold-soft:#6a3bf5;--gold-wash:#f3f0ff;
      --ok:#3f7a00;--ok-wash:#effbc9;--warn:#b86e00;--warn-wash:#fff3d6;--bad:#e0383e;--bad-wash:#fdeceb;
      --wa:#1f8a4c;--wa-wash:#e9f8ef;--focus:#6a3bf5;--shadow:0 1px 2px #0000000a,0 12px 32px #0000000d;
      --f-display:"Geist",Inter,system-ui,sans-serif;--f-body:"Geist",Inter,system-ui,sans-serif;--f-mono:"Geist Mono",ui-monospace,Menlo,Consolas,monospace;
      --r:20px;--lime:#cbf24a;--lime-ink:#253200;color-scheme:light}
    body{-webkit-font-smoothing:antialiased}
    h1,h2,h3{font-stretch:normal;letter-spacing:-.02em}
    h1{font-weight:400;font-size:1.8rem;letter-spacing:-.035em}
    h2,h3{font-weight:500}
    .eyebrow{font-weight:500;letter-spacing:.08em}
    .mono{font-family:var(--f-mono)}
    /* top bar */
    .demo{background:#fff;color:var(--ink);border-bottom:1px solid var(--line)}
    .demo-in{padding:10px 20px}
    .seal{border:0!important;background:var(--ink);color:#fff!important;border-radius:11px;position:relative;font-family:var(--f-display);font-weight:600}
    .seal::after{content:"";position:absolute;right:4px;bottom:4px;width:5px;height:5px;border-radius:50%;background:var(--lime)}
    .brand b{font-stretch:normal;font-weight:700;letter-spacing:.1em}
    .chip-proto{border:1px solid var(--line);color:var(--muted);opacity:1;font-weight:500}
    .switch{background:var(--surface);border-radius:999px;padding:4px}
    .switch button{border-radius:999px;opacity:1;color:var(--muted);font-weight:500;padding:7px 14px}
    .switch button[aria-pressed="true"]{background:#fff;color:var(--ink);box-shadow:0 1px 2px #0000000f}
    .demo select,.demo-reset,.mx-back{border:1px solid var(--line)!important;color:var(--ink)!important;background:#fff!important;border-radius:999px!important;opacity:1;padding:6px 12px;font-weight:500}
    /* controls */
    .btn{border-radius:999px;font-weight:500;border-color:var(--line);background:#fff}
    .btn:hover{border-color:var(--line-strong)}
    .btn.primary,.btn.gold{background:var(--accent);border-color:var(--accent);color:#fff}
    .btn.primary:hover,.btn.gold:hover{background:#5126e0;border-color:#5126e0}
    .btn.ghost{background:transparent;border-color:transparent}
    .btn.danger{background:#fff}
    .seg button{border-radius:999px;border-color:var(--line);font-weight:500;background:#fff}
    .seg button[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:#fff}
    input[type=text],input[type=password],input[type=tel],input[type=number],input[type=search],input[type=date],select,textarea{background:#fff;border:1px solid var(--line);border-radius:14px}
    input:focus,select:focus,textarea:focus{outline:none;border-color:#ddd4ff;box-shadow:0 0 0 4px #f3f0ff}
    .prefix span{border-color:var(--line);border-radius:14px}
    .link{color:var(--gold)}
    /* cards and lists */
    .card,.list,.tw,.quick>*,.stats div,.tile,.ocard,.wside,.announce,.offer,.aging div{border:0;border-radius:var(--r)}
    .card,.list,.tw,.quick>*,.stats div,.tile,.ocard,.wside,.announce{background:var(--surface)}
    .tile:hover,.quick>*:hover{box-shadow:0 0 0 1px #ddd4ff}
    .li:hover,.inv:hover{background:#ffffffb3}
    .announce{border-left:0;background:var(--gold-wash)}
    .offer{background:#fff;border:1px dashed #cdbfff}
    .qi{background:#fff;color:var(--accent);border-radius:12px}
    .qi.wa{background:#fff;color:var(--wa)}
    .truckline{background:var(--gold-wash);border-radius:var(--r)}
    .truckline svg{color:var(--accent)}
    /* hero: ink with a violet glow, like the Manex sign-in */
    .hero{background:radial-gradient(120% 120% at 100% 0%,#3a1fa3 0%,#1a1033 42%,#111110 78%);border-bottom:0;border-radius:24px;color:#fff}
    .hero .eyebrow{color:var(--lime);opacity:1}
    .hero .big{font-family:var(--f-display);font-stretch:normal;font-weight:300;font-size:2.4rem;letter-spacing:-.045em}
    .hero .btn.gold{background:var(--lime);border-color:var(--lime);color:var(--lime-ink)}
    .hero .btn.gold:hover{background:#bfe63a;border-color:#bfe63a}
    .herobtn{border-color:#ffffff40!important}
    .meter{background:#ffffff26}.meter i{background:var(--lime)}
    .app-top{background:var(--ink)}
    .topbtn{border-color:#ffffff33}
    .topbtn[aria-current="page"]{background:var(--lime);color:var(--lime-ink);border-color:var(--lime)}
    .phone{background:#fff}
    @media (min-width:620px){.phone{border:1px solid var(--line);border-radius:34px;box-shadow:0 24px 60px #0000001a}}
    .tabbar{background:#fff}
    .tabbar button[aria-current="page"] svg{color:var(--accent)}
    /* pills: ink-on-lime for good, violet for moving, amber waiting, red problems */
    .pill{font-weight:500;padding:3px 10px}
    .pill.confirmed{background:#eeeeea;color:var(--ink)}
    .pill.transit{background:var(--gold-wash);color:var(--gold)}
    .pill.delivered,.pill.ok{background:var(--ok-wash);color:var(--ok)}
    .pill.neutral{background:#fff;border-color:var(--line)}
    /* tracking */
    .tl li.done::before{background:var(--accent)}
    .tl li.done .dot{background:var(--accent);border-color:var(--accent);color:#fff}
    .mini-tl i.done{background:var(--accent)}.mini-tl i.now{background:var(--lime)}
    .bar{background:#fff}.bar i{background:var(--accent)}
    .stars,.star.on{color:#f5b544}
    .tier,.quote b,.stats b,.tile b,.wshop b,.app-top .who b,.wl-brand h1{font-stretch:normal}
    .tier-gold{color:#b88a00}
    .stats b{font-weight:400;letter-spacing:-.02em}
    .tile b{font-weight:300;font-size:2.2rem;letter-spacing:-.045em}
    .quote{background:var(--gold-wash);border-radius:var(--r)}.quote b{font-weight:400;letter-spacing:-.03em}
    .doc{background:#fff;border-color:var(--line);border-radius:14px}.doc .ic{border-radius:6px}
    .cartbar{border-radius:999px}
    /* back office */
    .bo-nav button[aria-current="page"]{border-bottom-color:var(--accent)}
    .ctab th,.stmt th{background:transparent}
    .ctab td,.ctab th,.stmt td,.stmt th{border-bottom-color:var(--line)}
    .ctab tr:hover td{background:#ffffffb3}
    .ctab input{border-radius:10px}
    .note{background:var(--surface);border:0;border-radius:14px}
    .empty{background:var(--surface);border:0;border-radius:var(--r)}
    .steps-h span{background:#fff;border-color:var(--line)}
    .steps-h span.done{background:var(--gold-wash)}
    .steps-h span.now{background:var(--accent);color:#fff}
    tr.mx-off td{opacity:.6}
    .auth.card{border-radius:24px}
    /* sign-in */
    .login .mark,.wl-brand .mark{border:0;background:var(--ink);color:#fff;border-radius:16px}
    .wl-brand{background:radial-gradient(120% 120% at 100% 0%,#3a1fa3 0%,#1a1033 42%,#111110 78%);border-bottom:0;border-radius:24px}
    .wl-brand .mark{background:#ffffff1a}
    .wl-list svg{color:var(--lime)}
    .demo-shops button{border-radius:14px;border-color:var(--line);background:#fff}
    .demo-shops button:hover{border-color:#ddd4ff}
    /* dialogs and documents */
    .scrim{background:#11111066}
    .sheet{background:#fff;border-radius:24px}
    .paper .ph{border-bottom-color:var(--accent)}.paper .ph b{color:var(--ink);font-stretch:normal}
    .paper .tot td{border-top-color:var(--ink)}
    .toast{border-radius:14px}
    [style*="font:800"]{font-weight:400!important;font-stretch:normal!important;letter-spacing:-.03em}
    /* Manex additions */
    .mx-back{text-decoration:none;font-size:.86rem}
    .truckwrap{display:flex;flex-direction:column;gap:10px;min-width:0}
    .whome>.truckwrap{grid-area:truck;align-self:start}
    .mx-rep{display:flex;gap:12px;align-items:center;background:var(--ok-wash);border-radius:var(--r);padding:12px 14px}
    .mx-rep b{display:block;font-size:.94rem;font-weight:500} .mx-rep span:not(.mx-live){font-size:.82rem;color:var(--muted)}
    .mx-deliveries{background:#f2edff;border:1px solid #e0d6ff;border-radius:var(--r);padding:15px;margin:14px 0;color:#272032}
    .mx-deliveries-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
    .mx-deliveries-head b{font-size:.95rem}.mx-deliveries-head span{color:#766b88;font-size:.72rem}
    .mx-delivery{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-top:1px solid #e3dcf4}
    .mx-delivery strong,.mx-delivery span,.mx-delivery small{display:block}.mx-delivery strong{font-size:.8rem;color:#7250ce}.mx-delivery span{font-size:.9rem;font-weight:600;margin-top:3px}.mx-delivery small{color:#766b88;margin-top:3px}
    .mx-delivery button{background:#fff;border:1px solid #ded3ff;border-radius:999px;color:#5e37c8;padding:8px 12px;cursor:pointer;white-space:nowrap;font:inherit;font-size:.78rem;font-weight:600}
    .mx-account-link{display:block;text-align:center;color:#6335d6;font-weight:700;font-size:.9rem;text-decoration:underline;text-underline-offset:3px;margin-top:16px;padding:8px}
    .mx-profile h2{margin:0 0 8px;font-size:1rem}.mx-profile div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid var(--line);font-size:.85rem}.mx-profile span{color:var(--muted)}.mx-profile b{text-align:right;font-weight:600}
    .mx-live{width:10px;height:10px;border-radius:50%;background:var(--ok);flex:none;animation:mx-pulse 1.8s infinite}
    @keyframes mx-pulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--ok) 45%,transparent)}100%{box-shadow:0 0 0 10px transparent}}`;
  document.body.appendChild(css);   // after the prototype's own styles, so these win


  /* ---------- link back to Manex (not needed when shown inside Manex) ---------- */
  if (!embedded && API) {
    const a = document.createElement("a");
    a.className = "mx-back"; a.href = "index.html"; a.textContent = "← Manex";
    a.addEventListener("click", () => { if (MX.ssoCust) { try { sessionStorage.removeItem("manex-session"); } catch (e) {} } });
    const bar = document.querySelector(".demo-in"); if (bar) bar.insertBefore(a, bar.firstChild);
  }

  /* ---------- start ---------- */
  (async function boot() {
    const v = params.get("view"); if (["client", "web", "bo"].includes(v)) UI.view = v;
    if (API) {
      try {
        const r = await fetch(API, { cache: "no-store" });
        const j = await r.json();
        MX.ver = j.version; MX.added = false;
        if (j.state) { S = j.state; migrate(); migrate9(); persist(); if (MX.added) push(); }
        else { S = seed(); migrate(); migrate9(); persist(); push(); }
      } catch (e) { migrateManex(); toast(esc(t("mx_offline"))); }
    } else migrateManex();
    if (params.get("seed") !== "1") await sso();   // a hidden seeding load signs no one in
    settle(); render();
    if (API) setInterval(poll, 2500);
  })();
})();
