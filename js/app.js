/* =========================================================
   Lindsey Street District — app logic
   ========================================================= */
(function () {
  "use strict";

  /* ---------- tiny helpers ---------- */
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (str) =>
    String(str).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Business → page slug. MUST match the slug() in build.py (same algorithm).
  const slug = (name) =>
    String(name).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  /* ---------- approximate geocoding along W Lindsey St ----------
     The district runs roughly east-west along W Lindsey Street.
     We interpolate longitude from the street number and nudge
     latitude by side-of-street + a deterministic jitter so pins
     that share an address don't stack. Positions are APPROXIMATE
     and meant to show relative location; add explicit lat/lng to
     a business in data.js to pin it exactly. */
  function hashStr(s) {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h;
  }
  function approxCoords(b) {
    if (typeof b.lat === "number" && typeof b.lng === "number") {
      // Geocoded (U.S. Census). Units in the same building share an address point,
      // so nudge each by up to ~10 m (deterministic per name) to keep every pin clickable.
      const h = hashStr(b.name);
      return [b.lat + ((h % 100) / 100 - 0.5) * 0.00018,
              b.lng + ((Math.floor(h / 100) % 100) / 100 - 0.5) * 0.00022];
    }
    const a = String(b.address || "");
    const m = a.match(/(\d{3,4})/);
    if (!m) return null;
    const n = Math.min(Math.max(parseInt(m[1], 10), 700), 2400);
    // Lindsey corridor: number 800 -> lng -97.4520, number 2320 -> lng -97.4790
    let lng = -97.4520 - (n - 800) * (0.0270 / 1520);
    let lat = 35.2045 + (n % 2 === 0 ? -0.00075 : 0.00075);
    // cross-street corrections for non-Lindsey addresses
    const low = a.toLowerCase();
    if (low.includes("mcgee")) lng = -97.4640;
    else if (low.includes("24th")) lng = -97.4726;
    else if (low.includes("berry")) lng = -97.4585;
    // deterministic jitter to de-stack shared addresses
    const h = hashStr(b.name);
    lat += ((h % 100) / 100 - 0.5) * 0.0010;
    lng += ((Math.floor(h / 100) % 100) / 100 - 0.5) * 0.0010;
    return [lat, lng];
  }

  /* ---------- state ---------- */
  let activeCat = "all";
  let query = "";

  /* ---------- mobile nav ---------- */
  const toggle = $(".nav-toggle");
  const links = $(".nav-links");
  if (toggle && links) {
    toggle.addEventListener("click", () => {
      const open = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    links.addEventListener("click", (e) => {
      if (e.target.tagName === "A") links.classList.remove("open");
    });
  }

  /* ---------- SVG icons ---------- */
  const icon = {
    pin:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 12-9 12s-9-5-9-12a9 9 0 0 1 18 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3-8.6A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  };

  /* ---------- directory rendering ---------- */
  const grid = $("#dirGrid");

  function matches(b) {
    const inCat = activeCat === "all" || b.category === activeCat;
    if (!inCat) return false;
    if (!query) return true;
    const hay = (b.name + " " + b.desc + " " + (b.address || "")).toLowerCase();
    return hay.includes(query);
  }

  // Prefilled "claim your listing" link → the submit page (B2B lead capture).
  function claimHref(b) {
    const cat = CATEGORIES[b.category];
    const p = new URLSearchParams({ business: b.name });
    if (cat) p.set("category", cat.label);
    if (b.address) p.set("address", b.address);
    return "submit?" + p.toString();
  }

  function cardHTML(b) {
    const cat = CATEGORIES[b.category] || { label: b.category, emoji: "📍" };
    const links = [];
    if (b.website)   links.push(`<a href="${esc(b.website)}" target="_blank" rel="noopener">Website ↗</a>`);
    if (b.instagram) links.push(`<a href="${esc(b.instagram)}" target="_blank" rel="noopener">Instagram ↗</a>`);
    if (b.facebook)  links.push(`<a href="${esc(b.facebook)}" target="_blank" rel="noopener">Facebook ↗</a>`);
    if (b.address)   links.push(`<a href="https://maps.google.com/?q=${encodeURIComponent(b.address)}" target="_blank" rel="noopener">Directions ↗</a>`);

    const meta = [];
    if (b.address) meta.push(`<div class="row">${icon.pin}<span>${esc(b.address)}${b.center ? ` · ${esc(b.center)}` : ""}</span></div>`);
    if (b.phone)   meta.push(`<div class="row">${icon.phone}<a href="tel:${esc(b.phone.replace(/[^0-9+]/g,""))}">${esc(b.phone)}</a></div>`);
    if (b.hours)   meta.push(`<div class="row">${icon.clock}<span>${esc(b.hours)}</span></div>`);

    return `
      <article class="card${b.featured ? " card--featured" : ""}">
        <div class="card-top">
          <span class="card-cat">${esc(cat.label)}</span>
          ${b.featured ? '<span class="card-fav">★ Local Favorite</span>' : ""}
          <span class="cat-emoji" aria-hidden="true">${cat.emoji}</span>
        </div>
        <div class="card-body">
          <h3><a class="card-name" href="biz/${slug(b.name)}">${esc(b.name)}</a></h3>
          <p class="card-desc">${esc(b.desc || "")}</p>
          <div class="card-meta">${meta.join("")}</div>
          ${links.length ? `<div class="card-links">${links.join("")}</div>` : ""}
          <a class="card-claim" href="${claimHref(b)}">Own this business? Claim &amp; update ↗</a>
        </div>
      </article>`;
  }

  function render() {
    if (!grid) return;
    const list = BUSINESSES.filter(matches);
    grid.innerHTML = list.length
      ? list.map(cardHTML).join("")
      : `<p class="empty">No spots match that yet — try another category or search.</p>`;
    const countEl = $("#dirCount");
    if (countEl) countEl.textContent = list.length;
  }

  /* ---------- filter chips ---------- */
  const filterBar = $("#filters");
  if (filterBar) {
    const cats = ["all", ...Object.keys(CATEGORIES)];
    filterBar.innerHTML = cats.map((c) => {
      const label = c === "all" ? "All" : CATEGORIES[c].label;
      const emoji = c === "all" ? "✦" : CATEGORIES[c].emoji;
      return `<button class="chip" data-cat="${c}" aria-pressed="${c === "all"}">${emoji} ${label}</button>`;
    }).join("");
    filterBar.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      activeCat = btn.dataset.cat;
      $$(".chip", filterBar).forEach((c) => c.setAttribute("aria-pressed", c === btn));
      render();
    });
  }

  /* ---------- search ---------- */
  const search = $("#dirSearch");
  if (search) {
    search.addEventListener("input", () => {
      query = search.value.trim().toLowerCase();
      render();
    });
  }

  // Initial paint. If the grid was pre-rendered into static HTML (SEO build),
  // leave it in place and just sync the count; otherwise render from JS.
  if (grid) {
    if (grid.childElementCount === 0) render();
    else { const cc = $("#dirCount"); if (cc) cc.textContent = BUSINESSES.filter(matches).length; }
  }

  /* ---------- featured "Local Favorites" row ---------- */
  const featuredGrid = $("#featuredGrid");
  if (featuredGrid) {
    const feats = BUSINESSES.filter((b) => b.featured);
    if (!feats.length) {
      const sec = $("#featured");
      if (sec) sec.hidden = true;
    } else if (featuredGrid.childElementCount === 0) {
      featuredGrid.innerHTML = feats.map(cardHTML).join("");
    }
  }

  /* ---------- SEO: emit an ItemList of the directory ---------- */
  try {
    if (document.getElementById("ld-itemlist")) throw 0; // already pre-rendered
    const items = BUSINESSES.map((b, i) => {
      const item = { "@type": "LocalBusiness", name: b.name };
      if (b.address) item.address = { "@type": "PostalAddress", streetAddress: b.address.replace(/, Norman, OK$/, ""), addressLocality: "Norman", addressRegion: "OK" };
      if (b.phone) item.telephone = b.phone;
      if (b.website) item.url = b.website;
      return { "@type": "ListItem", position: i + 1, item };
    });
    const ld = {
      "@context": "https://schema.org", "@type": "ItemList",
      name: "Lindsey Street District Business Directory",
      numberOfItems: items.length, itemListElement: items,
    };
    const s = document.createElement("script");
    s.type = "application/ld+json";
    s.id = "ld-itemlist";
    s.textContent = JSON.stringify(ld);
    document.head.appendChild(s);
  } catch (e) { /* non-critical / already pre-rendered */ }

  /* ---------- back-to-top button ---------- */
  const toTop = $("#toTop");
  if (toTop) {
    const onScroll = () => toTop.classList.toggle("show", window.scrollY > 900);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  /* ---------- submit page: prefill from ?business/category/address (claim flow) ---------- */
  {
    const sf = $("#submitForm");
    if (sf) {
      const params = new URLSearchParams(location.search);
      const biz = params.get("business");
      const setVal = (id, key) => { const el = document.getElementById(id); const v = params.get(key); if (el && v) el.value = v; };
      setVal("bizname", "business");
      setVal("address", "address");
      const catv = params.get("category");
      const catSel = document.getElementById("category");
      if (catSel && catv) Array.from(catSel.options).forEach((o) => { if (o.value === catv || o.text === catv) catSel.value = o.value; });
      const note = $("#claimNote");
      if (note && (biz || params.get("featured"))) {
        note.hidden = false;
        if (biz) note.innerHTML = `You're claiming / updating <strong>${esc(biz)}</strong>. Confirm the details below and we'll verify and update the listing.`;
      }
    }
  }

  /* ---------- stats ---------- */
  const totalEl = $("#statTotal");
  if (totalEl) totalEl.textContent = BUSINESSES.length + "+";
  const investCountEl = $("#investCount");
  if (investCountEl) investCountEl.textContent = BUSINESSES.length;
  const catEl = $("#statCats");
  if (catEl) catEl.textContent = Object.keys(CATEGORIES).length;

  /* ---------- events ---------- */
  const eventsEl = $("#eventsList");
  if (eventsEl && typeof EVENTS !== "undefined") {
    // Only show events dated today or later; events without a `date` are evergreen.
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const upcoming = EVENTS
      .filter((ev) => !ev.date || new Date(ev.date + "T00:00:00") >= today)
      .sort((a, b) => (a.date || "9999-12-31").localeCompare(b.date || "9999-12-31"));
    if (upcoming.length) {
      eventsEl.innerHTML = upcoming.map((ev) => `
      <div class="event">
        <div class="date"><div class="m">${esc(ev.month)}</div><div class="d">${esc(ev.day)}</div></div>
        <div>
          <div class="when">${esc(ev.when)}</div>
          <h3>${esc(ev.title)}</h3>
          <p>${esc(ev.desc)}</p>
        </div>
      </div>`).join("");
    } else {
      // Nothing scheduled → honest "follow for events" state (never shows stale dates).
      eventsEl.innerHTML = `<p class="events-empty">Nothing on the calendar this minute — follow <a href="https://www.instagram.com/lindseystreetdistrict" target="_blank" rel="noopener">@lindseystreetdistrict</a> to catch the next block party, sidewalk stroll, or live-music night as it's announced.</p>`;
      const intro = $("#eventsIntro");
      if (intro) intro.textContent = "We post block parties, sidewalk strolls, live music, and seasonal happenings as they're planned. Follow along so you never miss a good time.";
    }
  }

  /* ---------- district deals (email-unlock incentive) ---------- */
  const hasDeals = (typeof DEALS !== "undefined") && DEALS.length > 0;
  const dealsGrid = $("#dealsGrid");
  if (dealsGrid && hasDeals) {
    dealsGrid.innerHTML = DEALS.map((d) => `
      <article class="deal-card">
        <span class="deal-tag">Deal</span>
        <h3>${esc(d.offer)}</h3>
        <div class="deal-biz">${esc(d.business)}</div>
        ${d.details ? `<p class="deal-details">${esc(d.details)}</p>` : ""}
        ${d.expires ? `<div class="deal-exp">Valid through ${esc(d.expires)}</div>` : ""}
      </article>`).join("");
  }
  const dealsWrap = $("#dealsWrap");
  function dealsAreUnlocked() { try { return localStorage.getItem("lsd_deals") === "1"; } catch { return false; } }
  function unlockDeals() {
    if (!hasDeals) return;                 // nothing to reveal in "coming soon" mode
    try { localStorage.setItem("lsd_deals", "1"); } catch {}
    if (dealsWrap) dealsWrap.classList.remove("is-locked");
  }
  if (!hasDeals) {
    // No approved offers yet → honest "coming soon" state (still captures emails).
    const set = (id, html) => { const el = $("#" + id); if (el) el.innerHTML = html; };
    set("dealsIntro", "Local deals are coming to the district. Join the Lindsey List and you'll be first to get them — plus new openings and events.");
    set("dealsIcon", "👀");
    set("dealsHeading", "Deals dropping soon");
    set("dealsSub", "Be first in line — subscribe and we'll email you the moment district deals drop.");
    set("dealsSuccess", "<strong>You're on the list! 🎉</strong> We'll email you the moment deals drop.");
    const btn = dealsWrap && dealsWrap.querySelector('form button[type="submit"]');
    if (btn) btn.textContent = "Notify Me";
  } else if (dealsWrap && dealsAreUnlocked()) {
    // Returning subscribers see deals already unlocked (no flash of locked state).
    dealsWrap.classList.remove("is-locked");
  }

  /* ---------- gated market report (investor / landlord magnet) ----------
     The reveal is real corridor intelligence derived from the directory
     (tenant mix, counts); the deep ATLAS metrics are the hook to talk to GRID. */
  const reportBody = $("#reportBody");
  const reportWrap = $("#reportWrap");
  function reportUnlocked() { try { return localStorage.getItem("lsd_report") === "1"; } catch { return false; } }
  function unlockReport() {
    try { localStorage.setItem("lsd_report", "1"); } catch {}
    if (reportWrap) reportWrap.classList.remove("is-locked");
  }
  if (reportBody) {
    // Point the CTA at whichever commercial section exists on this page
    // (#space on the homepage, #inquire on /invest).
    const inquireHref = $("#inquire") ? "#inquire" : "#space";
    const counts = {};
    BUSINESSES.forEach((b) => { counts[b.category] = (counts[b.category] || 0) + 1; });
    const rows = Object.keys(CATEGORIES)
      .map((k) => ({ label: CATEGORIES[k].label, emoji: CATEGORIES[k].emoji, n: counts[k] || 0 }))
      .filter((r) => r.n > 0)
      .sort((a, b) => b.n - a.n);
    const max = rows.length ? rows[0].n : 1;
    const centers = new Set(BUSINESSES.map((b) => b.center).filter(Boolean)).size;
    const mix = rows.map((r) => `
      <div class="mix-row">
        <div class="mix-label">${r.emoji} ${esc(r.label)}</div>
        <div class="mix-track"><div class="mix-bar" style="width:${Math.round((r.n / max) * 100)}%"></div></div>
        <div class="mix-count">${r.n}</div>
      </div>`).join("");
    reportBody.innerHTML = `
      <div class="report-glance">
        <div class="rg"><div class="rg-num">${BUSINESSES.length}</div><div class="rg-lbl">Businesses tracked</div></div>
        <div class="rg"><div class="rg-num">${rows.length}</div><div class="rg-lbl">Categories</div></div>
        <div class="rg"><div class="rg-num">${centers}</div><div class="rg-lbl">Shopping centers</div></div>
        <div class="rg"><div class="rg-num">~1.5<span>mi</span></div><div class="rg-lbl">Corridor length</div></div>
      </div>
      <h3 class="report-sub">Tenant mix on Lindsey Street</h3>
      <div class="mix">${mix}</div>
      <div class="report-more">
        <strong>The full GRID report adds:</strong> asking lease rates, vacancy &amp; absorption, rent benchmarks, and recent lease &amp; sale comps from ATLAS.
        <a class="btn btn--teal" href="${inquireHref}">Request the full report →</a>
      </div>`;
    if (reportWrap && reportUnlocked()) reportWrap.classList.remove("is-locked");
  }

  /* ---------- map (Leaflet) ----------
     Deferred until the map scrolls near the viewport — building the tile layer
     and 100+ markers up front loads a lot of images the visitor may never see. */
  const mapEl = $("#map");
  if (mapEl && window.L) {
    const initMap = () => {
      const map = L.map("map", { scrollWheelZoom: false }).setView(MAP_CONFIG.center, MAP_CONFIG.zoom);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      const pins = [];
      BUSINESSES.forEach((b) => {
        const c = approxCoords(b);
        if (!c) return;
        const cat = CATEGORIES[b.category] || { emoji: "📍", label: "" };
        const mk = L.marker(c).addTo(map);
        mk.bindPopup(
          `<strong>${esc(b.name)}</strong><br>${cat.emoji} ${esc(cat.label)}` +
          (b.address ? `<br><span style="color:#6f655c">${esc(b.address)}</span>` : "")
        );
        pins.push(c);
      });
      if (pins.length > 1) map.fitBounds(pins, { padding: [40, 40] });
      map.on("click", () => map.scrollWheelZoom.enable());
    };
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries, obs) => {
        if (entries.some((e) => e.isIntersecting)) { obs.disconnect(); initMap(); }
      }, { rootMargin: "400px" });
      io.observe(mapEl);
    } else {
      initMap();
    }
  }

  /* ---------- market data (snapshot tiles, report charts, home stat) ----------
     One fetch of /api/market (Pages Function: ATLAS live if configured, else the
     committed public-records snapshot). Falls back to /data/market.json for local
     preview. Everything is labeled with its source + date; nothing is invented. */
  const fmtMoney = (n) => n >= 1e6 ? "$" + (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? "$" + Math.round(n / 1e3) + "K" : "$" + n;
  const monthName = (ym) => {
    const [y, m] = ym.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleString("en-US", { month: "short" }) + " " + y;
  };
  const getJSON = (u) => fetch(u, { headers: { accept: "application/json" } })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const needsMarket = $("#marketGrid") || $("#reportBody") || $("#homeStat") || $("#growthStat");
  const marketReady = needsMarket
    ? getJSON("/api/market").then((d) => (d && d.stats && d.stats.length ? d : getJSON("/data/market.json")))
    : Promise.resolve(null);

  // 1) snapshot tiles (Lease Space section + /invest)
  const marketGrid = $("#marketGrid");
  if (marketGrid) {
    const renderMarket = (d) => {
      marketGrid.innerHTML = (d.stats || []).map((s) => `
        <div class="market-tile${String(s.value ?? "").length > 8 ? " is-long" : ""}">
          <div class="market-value">${s.value == null || s.value === "" ? "—" : esc(String(s.value))}<span class="market-unit">${esc(s.unit || "")}</span></div>
          <div class="market-label">${esc(s.label)}</div>
        </div>`).join("");
      const note = $("#marketNote"); if (note) note.textContent = d.note || "";
      const per = $("#marketPeriod");
      if (per) per.textContent = d.source === "live" ? "Live · ATLAS" : d.period ? (d.periodLabel || "Public records") + " · " + d.period : "Powered by ATLAS";
      const wrap = $("#market"); if (wrap) wrap.classList.toggle("is-live", d.source === "live" || d.source === "snapshot");
    };
    renderMarket({ stats: [1, 2, 3, 4].map(() => ({ label: "Loading…", unit: "", value: null })), note: "" });
    marketReady.then((d) => { if (d && d.stats && d.stats.length) renderMarket(d); });
  }

  // 2) report: property-type $/sq ft + monthly permit value (single-series charts)
  marketReady.then((d) => {
    const body = $("#reportBody");
    if (!body || !d || !d.propertyTypes || !d.permitsMonthly || !d.permitsMonthly.length) return;
    const maxP = Math.max(...d.propertyTypes.map((t) => t.ppsf));
    const types = d.propertyTypes.map((t) => `
      <div class="mix-row" title="${esc(t.label)}: $${t.ppsf}/sq ft median · ${t.sales12} sales in last 12 mo">
        <div class="mix-label">${esc(t.label)}</div>
        <div class="mix-track"><div class="mix-bar" style="width:${Math.round((t.ppsf / maxP) * 100)}%"></div></div>
        <div class="mix-count">$${t.ppsf}</div>
      </div>`).join("");
    const pm = d.permitsMonthly;
    const maxV = Math.max(...pm.map((m) => m.valuation), 1);
    const peak = pm.reduce((a, b) => (b.valuation > a.valuation ? b : a), pm[0]);
    const cols = pm.map((m) => {
      const tip = `${monthName(m.month)} · ${m.permits} permits · ${fmtMoney(m.valuation)}`;
      return `<div class="col" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(tip)}">
        ${m === peak ? `<span class="col-val">${fmtMoney(m.valuation)}</span>` : ""}
        <span class="col-bar" style="height:${Math.max(2, Math.round((m.valuation / maxV) * 100))}%"></span>
        <span class="col-x">${monthName(m.month).split(" ")[0]}</span></div>`;
    }).join("");
    const table = `<table class="sr-only"><caption>Norman commercial permits by month</caption>
      <tr><th>Month</th><th>Permits</th><th>Value</th></tr>${pm.map((m) =>
        `<tr><td>${monthName(m.month)}</td><td>${m.permits}</td><td>${fmtMoney(m.valuation)}</td></tr>`).join("")}</table>`;
    const html = `
      <div class="report-market">
        <h3 class="report-sub">Cleveland County commercial sales — median $/sq ft</h3>
        <div class="mix">${types}</div>
        <p class="report-src">Public sale records, trailing 36 months.</p>
        <h3 class="report-sub" style="margin-top:1.6rem">Norman commercial construction — permitted value by month</h3>
        <div class="cols" role="img" aria-label="Monthly permitted commercial construction value in Norman, ${monthName(pm[0].month)} to ${monthName(pm[pm.length - 1].month)}">${cols}</div>
        ${table}
        <p class="report-src">City of Norman commercial permits through ${monthName(d.permitsLatestMonth || pm[pm.length - 1].month)} (latest published). Hover a bar for details.</p>
      </div>`;
    const more = body.querySelector(".report-more");
    if (more) more.insertAdjacentHTML("beforebegin", html); else body.insertAdjacentHTML("beforeend", html);
  });

  // 3) "Live Here": real Norman home-price context
  marketReady.then((d) => {
    const el = $("#homeStat");
    if (!el || !d || !d.homes) return;
    const h = d.homes, chg = ((h.median2026 - h.median2025) / h.median2025) * 100;
    el.innerHTML = `<strong>${fmtMoney(h.median2026)}</strong> median home sale in Norman (${esc(h.label)}, ${h.sales2026.toLocaleString()} sales) — ${chg >= 0 ? "up" : "down"} ${Math.abs(chg).toFixed(1)}% from ${fmtMoney(h.median2025)} in 2025.`
      + (d.nearby ? ` Right off the corridor (${esc(d.nearby.where)}), ${d.nearby.sales} homes sold in ${d.nearby.year} for ${fmtMoney(d.nearby.low)}–${fmtMoney(d.nearby.high)}.` : "")
      + ` <span class="report-src">Public sale records.</span>`;
    el.hidden = false;
  });

  // 4) /invest: where Norman is growing (tracked development activity)
  marketReady.then((d) => {
    const el = $("#growthStat");
    if (!el || !d || !d.growth) return;
    const g = d.growth;
    el.innerHTML = `<strong>${fmtMoney(g.investment)}</strong> in tracked development across ${g.parcels} parcels makes <strong class="plain">${esc(g.area)}</strong> Norman's #1 growth area, more than the other ${g.areasTracked - 1} tracked areas combined (${fmtMoney(g.othersCombined)}). Lindsey Street runs west from campus to I-35, the doorstep of West Norman. <span class="report-src">Tracked development activity, ${esc(d.period || "")}.</span>`;
    el.hidden = false;
  });

  /* ---------- footer year ---------- */
  const yr = $("#year");
  if (yr) yr.textContent = new Date().getFullYear();

  /* ---------- lead capture → GRID Real Estate (ATLAS) ----------
     Every business that lists, and every space/commercial inquiry, becomes a
     tagged lead in GRID's CRM. Lindsey Street is a prime commercial corridor,
     so the district directory doubles as a top-of-funnel for GRID's commercial
     real estate + property management business. */
  const LEAD_ENDPOINT = "https://portal.thegridre.com/api/public/contact/submit";
  const GRID_SITE_KEY = "150d6505d2c0416481881cf6e24f6937";
  // A form that doesn't go through says so under the form and gives the phone.
  function showFormError(f, err) {
    let p = f.querySelector(".form-error");
    if (!p) { p = document.createElement("p"); p.className = "form-error"; p.setAttribute("role", "alert"); f.append(p); }
    p.textContent = ((err && err.userMessage) || "That didn't go through. Please try again.") + " Or call or text ";
    const a = document.createElement("a");
    a.href = "tel:4053101221"; a.textContent = "(405) 310-1221";
    p.append(a, ".");
  }
  document.addEventListener("submit", (e) => { const p = e.target.querySelector && e.target.querySelector(".form-error"); if (p) p.remove(); }, true);

  async function postLead(payload) {
    const res = await fetch(LEAD_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ site: "Lindsey District", site_key: GRID_SITE_KEY, ...payload }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => null);
      const err = new Error("lead not accepted");
      err.userMessage = (d && d.error) || "";
      throw err;
    }
    // Which form, never who: no name/email/phone/address goes to Meta or Google.
    const kind = payload.form_type || payload.interest || "contact";
    try { window.gtag && window.gtag("event", "generate_lead", { form_type: kind, site_name: location.hostname }); } catch {}
    try { window.fbq && window.fbq("track", "Lead", { content_name: kind }); } catch {}
  }

  // Anti-bot: stamp render time on every lead form at load, and read the decoy +
  // timing fields back out at submit. The GRID endpoint drops a lead when the
  // decoy field is non-empty OR the form posts <1.5s after it rendered.
  $$('input[name="form_rendered_at"]').forEach((hp) => { if (!hp.value) hp.value = Date.now(); });
  function trapFields(f) {
    const out = { form_rendered_at: (f.querySelector('input[name="form_rendered_at"]') || {}).value || "" };
    const gotcha = f.querySelector('input[name="_gotcha"]');
    if (gotcha) {
      out._gotcha = gotcha.value || "";          // submitForm: decoy is _gotcha (it has a real "website" field)
    } else {
      const web = f.querySelector('input[name="website"]');
      if (web) out.website = (web.value || "").trim();
    }
    // Cloudflare Turnstile (3rd anti-spam layer). Cloudflare injects a hidden
    // input[name="cf-turnstile-response"] into the form; forward it to GRID,
    // which verifies fail-open so a missing/empty token never blocks a real lead.
    out.cf_turnstile_response = (f.querySelector('[name="cf-turnstile-response"]') || {}).value || "";
    return out;
  }

  // "List your business" — a directory signup is also a warm commercial contact.
  const form = $("#submitForm");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      const d = Object.fromEntries(new FormData(form).entries());
      if (btn) { btn.disabled = true; btn.textContent = "Submitting…"; }
      try {
        await postLead({
          ...trapFields(form),
          lead_type: "directory",
          interest: "business-listing",
          subject: "Lindsey District directory listing",
          name: d.business_name,
          email: d.email,
          phone: d.phone,
          address: d.address,
          message: [
            d.category && `Category: ${d.category}`,
            d.shopping_center && `Center: ${d.shopping_center}`,
            d.website && `Web: ${d.website}`,
            d.instagram && `IG: ${d.instagram}`,
            d.description,
          ].filter(Boolean).join(" · "),
        });
        const ok = $("#formSuccess");
        if (ok) { ok.hidden = false; ok.scrollIntoView({ behavior: "smooth", block: "center" }); }
        form.reset();
        if (btn) btn.textContent = "Submitted ✓";
      } catch (err) {
        if (btn) { btn.disabled = false; btn.textContent = "Submit Listing"; }
        showFormError(form, err);
      }
    });
  }

  // "Space on Lindsey" — GRID commercial real estate lead capture (tenant /
  // landlord-seller / investor), routed by intent.
  const sform = $("#spaceForm");
  if (sform) {
    sform.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = sform.querySelector('button[type="submit"]');
      const d = Object.fromEntries(new FormData(sform).entries());
      const intent = d.intent || "";
      const leadType = /own|list|lease out|sell|landlord/i.test(intent) ? "seller" : "buyer";
      if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }
      try {
        await postLead({
          ...trapFields(sform),
          lead_type: leadType,
          interest: "commercial",
          subject: "Lindsey Street commercial inquiry",
          name: d.name,
          email: d.email,
          phone: d.phone,
          sms_consent: d.sms_consent || "",
          message: [
            intent && `Interest: ${intent}`,
            d.business && `Business/property: ${d.business}`,
            d.message,
          ].filter(Boolean).join(" · "),
        });
        const ok = $("#spaceSuccess");
        if (ok) { ok.hidden = false; ok.scrollIntoView({ behavior: "smooth", block: "center" }); }
        sform.reset();
        if (btn) btn.textContent = "Sent ✓";
      } catch (err) {
        if (btn) { btn.disabled = false; btn.textContent = "Get in touch"; }
        showFormError(sform, err);
      }
    });
  }

  // "Live in the district" — residential renter/buyer capture. Rent intents
  // route as renter leads, buy intents as buyer leads.
  const lform = $("#liveForm");
  if (lform) {
    lform.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = lform.querySelector('button[type="submit"]');
      const d = Object.fromEntries(new FormData(lform).entries());
      const buying = /buy/i.test(d.intent || "");
      if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }
      try {
        await postLead({
          ...trapFields(lform),
          lead_type: buying ? "buyer" : "renter",
          interest: buying ? "buying" : "renting",
          subject: "Live in Lindsey District inquiry",
          name: d.name,
          email: d.email,
          phone: d.phone,
          sms_consent: d.sms_consent || "",
          message: [
            d.intent && `Looking to: ${d.intent}`,
            d.beds && `Beds: ${d.beds}`,
            d.message,
          ].filter(Boolean).join(" · "),
        });
        const ok = $("#liveSuccess");
        if (ok) { ok.hidden = false; ok.scrollIntoView({ behavior: "smooth", block: "center" }); }
        lform.reset();
        if (btn) btn.textContent = "Sent ✓";
      } catch (err) {
        if (btn) { btn.disabled = false; btn.textContent = "Find my place"; }
        showFormError(lform, err);
      }
    });
  }

  // "Let GRID run the back office" — apartment community / property-owner PM
  // pitch. The lead is a management prospect (seller-side) for GRID.
  const mform = $("#manageForm");
  if (mform) {
    mform.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = mform.querySelector('button[type="submit"]');
      const d = Object.fromEntries(new FormData(mform).entries());
      if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }
      try {
        await postLead({
          ...trapFields(mform),
          lead_type: "seller",
          interest: "property-management",
          subject: "Apartment / property management inquiry",
          name: d.name,
          email: d.email,
          phone: d.phone,
          message: [
            d.community && `Community/property: ${d.community}`,
            d.units && `Units: ${d.units}`,
            d.message,
          ].filter(Boolean).join(" · "),
        });
        const ok = $("#manageSuccess");
        if (ok) { ok.hidden = false; ok.scrollIntoView({ behavior: "smooth", block: "center" }); }
        mform.reset();
        if (btn) btn.textContent = "Sent ✓";
      } catch (err) {
        if (btn) { btn.disabled = false; btn.textContent = "Request a proposal"; }
        showFormError(mform, err);
      }
    });
  }

  // "Get the Lindsey List" — consumer newsletter capture. Builds an owned
  // audience (deals + events) and lands in the CRM tagged as a newsletter
  // subscriber. One handler serves every .js-newsletter form on the page.
  $$("form.js-newsletter").forEach((nf) => {
    nf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = nf.querySelector('input[type="email"]');
      const email = (input && input.value || "").trim();
      // Atlas turns away a sign-up with no name, so ask for one.
      const nameInput = nf.querySelector('input[name="name"]');
      const name = (nameInput && nameInput.value || "").trim();
      if (nameInput && !name) { nameInput.focus(); return; }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        if (input) input.focus();
        return;
      }
      const interest = nf.dataset.interest || "newsletter";
      const subjects = { deals: "Lindsey List — deals unlock", "market-report": "Lindsey Street market report request" };
      const btn = nf.querySelector('button[type="submit"]');
      const original = btn ? btn.textContent : "";
      if (btn) { btn.disabled = true; btn.textContent = "Subscribing…"; }
      try {
        await postLead({
          ...trapFields(nf),
          lead_type: interest === "market-report" ? "investor" : "newsletter",
          interest: interest,
          subject: subjects[interest] || "Lindsey List signup",
          name: name,
          email: email,
          message: "Via lindseydistrict.com" + (interest !== "newsletter" ? " (" + interest + ")" : ""),
        });
        const ok = nf.parentElement && nf.parentElement.querySelector(".form-success");
        if (ok) ok.hidden = false;
        nf.reset();
        nf.hidden = true;
        // Reveal whatever this form gates.
        if (nf.dataset.unlock === "report") { if (typeof unlockReport === "function") unlockReport(); }
        else unlockDeals();
      } catch (err) {
        if (btn) { btn.disabled = false; btn.textContent = original || "Subscribe"; }
        showFormError(nf, err);
      }
    });
  });
})();

/* ---------- Homes near Lindsey: home value (seller) + new listings (buyer) ----------
   Instant estimate from GRID's Atlas (read-only), then the full report + monthly
   value updates (contact/submit form_type 'home_value'); new listings & sales
   (form_type 'buyer'). Phones get a sticky Call / Text / home-value bar; one
   gentle slide-in after half the page, at most once a week, never on load.
   Copy rule (fair housing): homes and places only. */
(function () {
  const hvForm = document.getElementById("hvForm");
  if (!hvForm) return;
  const ATLAS = "https://portal.thegridre.com";
  const SITE_KEY = "150d6505d2c0416481881cf6e24f6937";
  const NBHD = "Lindsey Street District";
  const WEEK = 7 * 864e5, SLIDE_KEY = "grid-slidein-closed", SENT_KEY = "grid-lead-sent";
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const money = (n) => "$" + Math.round(Number(n) || 0).toLocaleString("en-US");
  const first = (n) => (n || "").trim().split(/\s+/)[0] || "";
  // Phone comes from the Atlas brokerage stamp in the footer (build.py).
  const telA = document.querySelector('.footer-brokerage a[href^="tel:"]');
  const phoneShown = telA ? telA.textContent.trim() : "";
  const digits = telA ? telA.getAttribute("href").replace(/\D/g, "") : "";
  const e164 = digits.length === 10 ? "1" + digits : digits;
  const talk = phoneShown ? ` Rather talk now? Call or text <a href="tel:+${e164}">${esc(phoneShown)}</a>.` : "";

  document.querySelectorAll('#home-value input[name="form_rendered_at"], #homes input[name="form_rendered_at"]').forEach((i) => { if (!i.value) i.value = Date.now(); });
  function guards(f) {
    return {
      website: ((f.querySelector('input[name="website"]') || {}).value || "").trim(),
      form_rendered_at: (f.querySelector('input[name="form_rendered_at"]') || {}).value || "",
      cf_turnstile_response: (f.querySelector('[name="cf-turnstile-response"]') || {}).value || "",
    };
  }
  async function send(payload) {
    const body = { site: "Lindsey District", site_key: SITE_KEY, neighborhood: NBHD, ...payload };
    Object.keys(body).forEach((k) => { if (body[k] === "" || body[k] == null) delete body[k]; });
    try {
      const r = await fetch(ATLAS + "/api/public/contact/submit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => null);
      return { ok: r.ok && !!(d && d.ok), error: (d && d.error) || "" };
    } catch { return { ok: false, error: "" }; }
  }
  function tracked(kind) {
    try { window.gtag && window.gtag("event", "generate_lead", { form_type: kind, site_name: location.hostname }); } catch {}
    try { window.fbq && window.fbq("track", "Lead", { content_name: kind }); } catch {}
    try { localStorage.setItem(SENT_KEY, String(Date.now())); } catch {}
    const si = document.querySelector(".slidein"); if (si) si.remove();
  }

  // ---- home value ----
  const addr = document.getElementById("hvAddr"), result = document.getElementById("hvResult");
  const lead = document.getElementById("hvLead"), thanks = document.getElementById("hvThanks");
  let lastAddr = "", lastEst = null;
  function basis(e) {
    const area = e.subdivision || "the area";
    if (e.newConstruction) return `This looks like a newer home the county hasn't fully recorded, so the estimate leans on its recent sale and nearby ${esc(area)} sales.`;
    if (e.method === "comps") return `Based on ${e.compCount || "recent"} recorded ${e.compCount === 1 ? "sale" : "sales"} in and around ${esc(area)}.`;
    if (e.method === "similar") return `${esc(area)} has had few recent sales, so this also draws on similar nearby neighborhoods.`;
    return "Recent sales nearby are thin, so this leans on the county's assessed value.";
  }
  async function estimate(a) {
    a = (a || "").trim();
    if (a.length < 5) { addr.focus(); return; }
    lastAddr = a; addr.value = a; lastEst = null;
    const btn = hvForm.querySelector("button"); btn.disabled = true; btn.textContent = "Checking sales…";
    result.hidden = false; result.innerHTML = "<p class='hv-basis' style='margin:0'>Checking recent recorded sales…</p>";
    try {
      const r = await fetch(ATLAS + "/api/public/home-value/estimate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address: a }) });
      if (!r.ok) throw new Error("estimate " + r.status); // busy / rate-limited: not a "no match"
      const d = await r.json();
      if (d && d.ok && d.matched && d.estimate && d.estimate.mid) {
        const e = (lastEst = d.estimate);
        try { window.gtag && window.gtag("event", "home_value_estimate", { site_name: location.hostname }); } catch {}
        try { window.fbq && window.fbq("trackCustom", "HomeValueEstimate"); } catch {}
        const chips = [e.beds && e.beds + " bd", e.baths && e.baths + " ba", e.sqft && Number(e.sqft).toLocaleString() + " sq ft", e.yearBuilt && "built " + e.yearBuilt].filter(Boolean);
        result.innerHTML = `<div class="eyebrow" style="margin:0">Instant estimate</div>
          <div class="hv-nums"><div><small>Low</small><b>${money(e.low)}</b></div><div class="mid"><small>Most likely</small><b>${money(e.mid)}</b></div><div><small>High</small><b>${money(e.high)}</b></div></div>
          ${chips.length ? `<div class="hv-chips">${chips.map((c) => `<span>${esc(c)}</span>`).join("")}</div>` : ""}
          <p class="hv-basis">${basis(e)} An automated estimate, not an appraisal: it can't see updates or condition.</p>`;
        document.getElementById("hvLeadTitle").textContent = "Get the full report, plus a monthly update on its value";
      } else {
        result.innerHTML = "<p class='hv-basis' style='margin:0'>We couldn't match that address to county records automatically. Add your details and a GRID agent will prepare the estimate by hand.</p>";
        document.getElementById("hvLeadTitle").textContent = "Get your home's value from a GRID agent";
      }
    } catch {
      result.innerHTML = "<p class='hv-basis' style='margin:0'>The estimator didn't answer just now. Add your details and a GRID agent will send your home's value.</p>";
      document.getElementById("hvLeadTitle").textContent = "Get your home's value from a GRID agent";
    }
    btn.disabled = false; btn.textContent = "Get my estimate";
    thanks.hidden = true; lead.hidden = false;
    try { lead.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch {}
  }
  hvForm.addEventListener("submit", (e) => { e.preventDefault(); estimate(addr.value); });
  const hvPhone = lead.querySelector('input[name="phone"]'), hvSms = lead.querySelector(".hv-sms");
  hvPhone.addEventListener("input", () => { hvSms.hidden = hvPhone.value.replace(/\D/g, "").length < 10; });
  lead.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(lead).entries());
    const err = lead.querySelector(".hv-err");
    const name = (f.name || "").trim(), email = (f.email || "").trim(), phone = (f.phone || "").trim();
    if (!name || (!email && !phone)) { err.textContent = "Add your name and an email or phone."; err.hidden = false; return; }
    const btn = lead.querySelector('button[type="submit"]'); btn.disabled = true; btn.textContent = "Sending…"; err.hidden = true;
    const est = lastEst ? `Instant estimate shown: ${money(lastEst.low)} to ${money(lastEst.high)} (most likely ${money(lastEst.mid)}).` : "No instant estimate matched; prepare one by hand.";
    const res = await send({ ...guards(lead), form_type: "home_value", property_address: lastAddr, name, email, phone,
      sms_consent: phone && f.sms_consent ? true : "", interest: "Home value / selling near Lindsey Street", message: est });
    btn.disabled = false; btn.textContent = "Send me the full report";
    if (!res.ok) { err.textContent = (res.error || "That didn't go through.") + (phoneShown ? ` Or call ${phoneShown}.` : ""); err.hidden = false; return; }
    tracked("home_value");
    lead.reset(); lead.hidden = true;
    thanks.innerHTML = `<strong>Thanks${name ? ", " + esc(first(name)) : ""}. Your report is being prepared.</strong> A GRID Real Estate agent will review ${esc(lastAddr)} against the latest nearby sales and reach out within one business day${phone ? " by phone or text" : ""}${email ? `, with the full report to ${esc(email)}` : ""}.${email ? " You'll also get a short monthly update on its value by email; unsubscribe anytime." : ""}${talk}<br><a href="#homes">Planning a move? Get new listings &amp; sales near Lindsey &rarr;</a>`;
    thanks.hidden = false;
  });

  // ---- buyer ----
  const bf = document.getElementById("buyForm"), bThanks = document.getElementById("buyThanks");
  if (bf) {
    const split = (v) => {
      v = (v || "").trim();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { email: v };
      const d = v.replace(/\D/g, "");
      return d.length === 10 || (d.length === 11 && d[0] === "1") ? { phone: v } : null;
    };
    const c = bf.querySelector('input[name="contact"]'), bs = bf.querySelector(".buy-sms");
    c.addEventListener("input", () => { const s = split(c.value); bs.hidden = !(s && s.phone); });
    bf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(bf).entries());
      const err = bf.querySelector(".buy-err"), name = (f.name || "").trim(), ct = split(f.contact);
      if (!name || !ct) { err.textContent = "Add your name and an email or a 10-digit mobile number."; err.hidden = false; return; }
      const btn = bf.querySelector('button[type="submit"]'); btn.disabled = true; btn.textContent = "Sending…"; err.hidden = true;
      const res = await send({ ...guards(bf), form_type: "buyer", name, email: ct.email || "", phone: ct.phone || "",
        sms_consent: ct.phone && f.sms_consent ? true : "", price_range: f.price_range, beds: f.beds, timeframe: f.timeframe,
        preapproved: f.preapproved, also_selling: f.also_selling ? "yes" : "", desired_move_in: f.timeframe,
        interest: ["Homes near Lindsey Street", f.price_range, f.beds && f.beds + " beds"].filter(Boolean).join(" · "),
        message: ["Asked: new listings and sales near Lindsey Street", f.preapproved && "Pre-approved: " + f.preapproved, f.also_selling && "Also has a home to sell."].filter(Boolean).join("\n") });
      btn.disabled = false; btn.textContent = "Send me listings";
      if (!res.ok) { err.textContent = (res.error || "That didn't go through.") + (phoneShown ? ` Or call ${phoneShown}.` : ""); err.hidden = false; return; }
      tracked("buyer");
      bf.hidden = true;
      bThanks.innerHTML = `<strong>You're on the list${name ? ", " + esc(first(name)) : ""}.</strong> New listings and sales near Lindsey Street will go to ${esc(ct.email || ct.phone)}. A GRID Real Estate agent will also reach out within one business day to ask what you're looking for, so the homes we send fit your search.${talk}<br><a href="#home-value">Own a home now? See what it's worth &rarr;</a>`;
      bThanks.hidden = false;
    });
  }

  // ---- phones: sticky Call / Text / home value ----
  if (e164) {
    const bar = document.createElement("nav");
    bar.className = "lead-bar"; bar.setAttribute("aria-label", "Contact GRID Real Estate");
    bar.innerHTML = `<a href="tel:+${e164}">Call</a><a href="sms:+${e164}">Text</a><a class="primary" href="#home-value">My home's value</a>`;
    document.body.appendChild(bar); document.body.classList.add("has-lead-bar");
    const on = () => bar.classList.toggle("is-on", window.scrollY > 320);
    on(); window.addEventListener("scroll", on, { passive: true });
  }

  // ---- one gentle slide-in ----
  const recent = (k) => { try { return Date.now() - Number(localStorage.getItem(k) || 0) < WEEK; } catch { return true; } };
  if (!recent(SLIDE_KEY) && !recent(SENT_KEY)) {
    let box = null;
    // Never cover a form: wait while one is on screen, and step aside when one scrolls in,
    // unless they are typing in this box.
    const formOnScreen = () => [...document.querySelectorAll("form")].some((f) => {
      if (box && box.contains(f)) return false;
      const r = f.getBoundingClientRect();
      return r.height > 0 && r.top < innerHeight && r.bottom > 0;
    });
    const onScroll = () => {
      if (box) { if (!box.contains(document.activeElement)) box.style.display = formOnScreen() ? "none" : ""; return; }
      const h = document.documentElement.scrollHeight - innerHeight;
      if (h <= 0 || scrollY / h < 0.5 || formOnScreen()) return;
      if (recent(SENT_KEY)) return;
      box = document.createElement("aside");
      box.className = "slidein"; box.setAttribute("aria-label", "What's your home near Lindsey Street worth?");
      box.innerHTML = `<button class="x" type="button" aria-label="Close">&times;</button><h3>What's your home near Lindsey Street worth?</h3><p>Instant estimate from recorded county sales.</p>
        <form><input name="address" aria-label="Your street address" placeholder="Your street address" autocomplete="street-address"><button class="btn btn--red" type="submit">Go</button></form>
        <a class="alt" href="#homes">Or get new listings &amp; sales near Lindsey</a>`;
      document.body.appendChild(box);
      const close = () => { window.removeEventListener("scroll", onScroll); box.remove(); try { localStorage.setItem(SLIDE_KEY, String(Date.now())); } catch {} };
      box.querySelector(".x").addEventListener("click", close);
      box.querySelector(".alt").addEventListener("click", close);
      box.querySelector("form").addEventListener("submit", (e) => {
        e.preventDefault();
        const a = box.querySelector("input").value.trim();
        if (a.length < 5) return;
        close();
        document.getElementById("home-value").scrollIntoView({ behavior: "smooth", block: "start" });
        estimate(a);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
  }
})();
