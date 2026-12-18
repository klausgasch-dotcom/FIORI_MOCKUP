/*
 * Gemeinsame Shell für Launchpad und alle Apps:
 * Shell Bar, Benutzermenü (Kunde wechseln), AI-Assistent-Panel,
 * Dialog, Toast und Hilfsfunktionen.
 *
 * Einbinden (Pfade relativ zur Seite):
 *   <script src=".../config/launchpad.config.js"></script>
 *   <script src=".../assets/js/icons.js"></script>
 *   <script src=".../assets/js/shell.js"></script>
 *   FLP.initShell({ root: "../../", appTitle: "Meine App" });
 */
(function () {
  const CFG = window.FLP_CONFIG;
  const STORE_KEY = "flp.customer";

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function icon(name, cls = "") {
    const body = (window.FLP_ICONS || {})[name] || window.FLP_ICONS["layout-grid"];
    return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  /* Kundenprofile: aus config/launchpad.config.js, überlagert von im
     Browser bearbeiteten Profilen (localStorage). Im Browser angelegte
     Kunden stehen zusätzlich in "flp.customers.extra". */
  const OVERRIDE_KEY = (id) => "flp.custom." + id;
  const EXTRA_KEY = "flp.customers.extra";
  const readJson = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };
  const extraIds = () => readJson(EXTRA_KEY, []).filter((id) => !(id in CFG.customers) && localStorage.getItem(OVERRIDE_KEY(id)));
  function customerIds() { return [...Object.keys(CFG.customers), ...extraIds()]; }
  function customerData(id) { return readJson(OVERRIDE_KEY(id), null) || CFG.customers[id]; }

  function customerId() {
    const ids = customerIds();
    const fromUrl = new URLSearchParams(location.search).get("kunde");
    if (fromUrl && ids.includes(fromUrl)) { localStorage.setItem(STORE_KEY, fromUrl); return fromUrl; }
    const stored = localStorage.getItem(STORE_KEY);
    if (stored && ids.includes(stored)) return stored;
    return ids.includes(CFG.activeCustomer) ? CFG.activeCustomer : ids[0];
  }

  function customer() { const id = customerId(); return { id, ...structuredClone(customerData(id)) }; }
  function saveCustomer(c) {
    const { id, ...data } = c;
    try {
      localStorage.setItem(OVERRIDE_KEY(id), JSON.stringify(data));
    } catch (e) {
      const err = new Error("Der Browser-Speicher ist voll. Bitte Bilder verkleinern oder entfernen, oder die Konfiguration exportieren und Browser-Änderungen anderer Kunden zurücksetzen.");
      err.quota = true;
      throw err;
    }
    if (!(id in CFG.customers)) {
      const extra = readJson(EXTRA_KEY, []);
      if (!extra.includes(id)) localStorage.setItem(EXTRA_KEY, JSON.stringify([...extra, id]));
    }
  }
  function setActiveCustomer(id) { localStorage.setItem(STORE_KEY, id); }
  /* Basis-Kunde: zurück auf Konfigurationsdatei. Im Browser angelegter Kunde: wird gelöscht. */
  function resetCustomer(id) {
    localStorage.removeItem(OVERRIDE_KEY(id));
    localStorage.setItem(EXTRA_KEY, JSON.stringify(readJson(EXTRA_KEY, []).filter((x) => x !== id)));
  }
  function isCustomized(id) { return !!localStorage.getItem(OVERRIDE_KEY(id)); }
  function isBaseCustomer(id) { return id in CFG.customers; }
  /* Komplette Konfiguration inkl. Browser-Änderungen (für Export) */
  function effectiveConfig() {
    const customers = {};
    customerIds().forEach((id) => { customers[id] = customerData(id); });
    return { activeCustomer: customerId(), customers };
  }

  function allTiles(c = customer()) {
    return c.spaces.flatMap((sp) => sp.sections.flatMap((se) => se.tiles.map((t) => ({ ...t, space: sp.title, section: se.title }))));
  }
  function findTile(id) { return allTiles().find((t) => t.id === id); }

  /* ---------- Toast ---------- */
  let toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "toast"; document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2500);
  }

  /* ---------- Dialog ---------- */
  function dialog({ title, html, buttons = [{ text: "Schließen" }], wide = false, onOpen }) {
    const bd = document.createElement("div");
    bd.className = "dialog-backdrop open";
    bd.innerHTML = `<div class="dialog${wide ? " dialog--wide" : ""}" role="dialog" aria-modal="true"><div class="dialog__head">${esc(title)}</div><div class="dialog__body">${html}</div><div class="dialog__foot"></div></div>`;
    const foot = bd.querySelector(".dialog__foot");
    const onKey = (e) => { if (e.key === "Escape" && bd === document.querySelector(".dialog-backdrop:last-of-type")) close(); };
    const close = () => { bd.remove(); document.removeEventListener("keydown", onKey); };
    document.addEventListener("keydown", onKey);
    buttons.forEach((b, i) => {
      const btn = document.createElement("button");
      btn.className = "btn" + (b.emphasized || (i === 0 && buttons.length > 1) ? " btn--emph" : "") + (b.danger ? " btn--reject" : "");
      btn.textContent = b.text;
      btn.onclick = () => { if (b.onPress && b.onPress(bd) === false) return; close(); };
      foot.appendChild(btn);
    });
    bd.addEventListener("click", (e) => { if (e.target === bd) close(); });
    document.body.appendChild(bd);
    if (onOpen) onOpen(bd);
    bd.querySelector("input, select, textarea")?.focus();
    return close;
  }

  /* ---------- AI Assistent ---------- */
  const assistant = {
    responder: null,
    suggestions: ["Was kannst du?", "Zeige meine offenen Aufgaben"],
    setResponder(fn) { this.responder = fn; },
    setSuggestions(list) { this.suggestions = list; renderChips(); },
    open() { panel().classList.add("open"); panel().querySelector("input").focus(); },
    close() { panel().classList.remove("open"); },
    toggle() { panel().classList.contains("open") ? this.close() : this.open(); },
    say(text) { addMsg("bot", text); },
    ask(text) { send(text); }
  };

  let panelEl;
  function panel() {
    if (panelEl) return panelEl;
    const c = customer();
    const name = c.assistant?.name || "AI Assistent";
    panelEl = document.createElement("aside");
    panelEl.className = "sidepanel";
    panelEl.setAttribute("aria-label", name);
    panelEl.innerHTML = `
      <div class="sidepanel__head">${icon("sparkles")}<h2>${esc(name)}</h2>
        <button class="btn-icon" data-act="close" title="Schließen">${icon("x")}</button></div>
      <div class="sidepanel__body"></div>
      <div class="sidepanel__foot"><input class="input" placeholder="Nachricht eingeben …" />
        <button class="btn-icon btn-icon--ai" data-act="send" title="Senden">${icon("send")}</button></div>
      <div class="sidepanel__note">Mock-up: Antworten sind simuliert. AI-generierte Inhalte vor Verwendung prüfen.</div>`;
    document.body.appendChild(panelEl);
    const input = panelEl.querySelector("input");
    panelEl.querySelector('[data-act="close"]').onclick = () => assistant.close();
    panelEl.querySelector('[data-act="send"]').onclick = () => { send(input.value); input.value = ""; };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { send(input.value); input.value = ""; } });
    addMsg("bot", c.assistant?.greeting || "Hallo! Wie kann ich helfen?");
    renderChips();
    return panelEl;
  }
  function renderChips() {
    if (!panelEl) return;
    panelEl.querySelector(".chips")?.remove();
    const wrap = document.createElement("div");
    wrap.className = "chips";
    assistant.suggestions.forEach((s) => {
      const b = document.createElement("button"); b.className = "chip"; b.textContent = s; b.onclick = () => send(s); wrap.appendChild(b);
    });
    panelEl.querySelector(".sidepanel__body").appendChild(wrap);
  }
  function addMsg(who, text) {
    const body = panel().querySelector(".sidepanel__body");
    const m = document.createElement("div");
    m.className = "msg msg--" + who; m.textContent = text;
    const chips = body.querySelector(".chips");
    body.insertBefore(m, chips || null);
    body.scrollTop = body.scrollHeight;
    return m;
  }
  function defaultResponder(q) {
    const t = q.toLowerCase();
    if (t.includes("was kannst")) return "Ich kann Daten zusammenfassen, Auffälligkeiten erklären und Ihnen Vorschläge machen – hier im Mock-up mit simulierten Antworten.";
    if (t.includes("aufgabe")) return "Sie haben 3 offene Aufgaben:\n• 12 Rechnungen mit Abweichung prüfen\n• Freigabe Bestellung 4500012345\n• Lieferantenbewertung Q4 abschließen";
    return "Gute Frage! In der finalen Lösung würde ich hier auf Basis Ihrer Systemdaten antworten. (Simulierte Antwort im Mock-up)";
  }
  function send(text) {
    text = (text || "").trim(); if (!text) return;
    addMsg("user", text);
    const typing = addMsg("bot", "…");
    setTimeout(async () => {
      const r = assistant.responder ? await assistant.responder(text) : null;
      typing.textContent = r || defaultResponder(text);
    }, 600);
  }

  /* ---------- Benutzermenü ---------- */
  function openUserMenu(anchor, root) {
    let pop = document.getElementById("flp-usermenu");
    if (pop) { pop.remove(); return; }
    const c = customer();
    pop = document.createElement("div");
    pop.id = "flp-usermenu"; pop.className = "popover open";
    pop.innerHTML = `
      <div class="popover__head"><div class="avatar avatar--l">${esc(c.user.initials)}</div>
        <div><b>${esc(c.user.name)}</b><small>${esc(c.user.role || "")}</small></div></div>
      <div class="menu-label">Kunde / System wechseln</div>
      ${customerIds().map((id) => [id, customerData(id)]).map(([id, k]) => `
        <button class="menu-item ${id === c.id ? "selected" : ""}" data-kunde="${esc(id)}">${icon(id === c.id ? "check" : "landmark")}
          <span>${esc(k.name)}<br><small style="color:var(--text-muted);font-weight:400">${esc(k.system.id)} · Mandant ${esc(k.system.client)}</small></span></button>`).join("")}
      <div style="border-top:1px solid var(--border-light);margin:.25rem 0"></div>
      <button class="menu-item" data-act="about">${icon("info")}Über dieses Mock-up</button>
      <button class="menu-item" data-act="logout">${icon("log-out")}Abmelden</button>`;
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.top = r.bottom + 6 + "px";
    pop.style.right = Math.max(8, window.innerWidth - r.right) + "px";
    pop.addEventListener("click", (e) => {
      const k = e.target.closest("[data-kunde]");
      if (k) { localStorage.setItem(STORE_KEY, k.dataset.kunde); location.href = root + "index.html?kunde=" + encodeURIComponent(k.dataset.kunde); }
      const a = e.target.closest("[data-act]");
      if (a?.dataset.act === "about") { pop.remove(); dialog({ title: "Über dieses Mock-up", html: `<p>Workshop-Oberfläche für AI-Use-Cases im Fiori-Stil.</p><p>Kunde: <b>${esc(c.name)}</b><br>System: <b>${esc(c.system.id)}</b>, Mandant ${esc(c.system.client)} (${esc(c.system.environment)})</p><p>Alle Daten und AI-Antworten sind simuliert.</p>` }); }
      if (a?.dataset.act === "logout") { pop.remove(); toast("Im Mock-up nicht verfügbar"); }
    });
    setTimeout(() => document.addEventListener("click", function h(e) { if (!pop.contains(e.target) && e.target !== anchor) { pop.remove(); document.removeEventListener("click", h); } }), 0);
  }

  /* ---------- Shell Bar ---------- */
  function initShell(opts = {}) {
    const root = opts.root ?? "";
    const c = customer();
    document.title = (opts.appTitle ? opts.appTitle + " – " : "Startseite – ") + c.name;
    const logo = c.logoUrl
      ? `<img src="${esc(root + c.logoUrl)}" alt="${esc(c.name)}">`
      : `<span class="shellbar__logo-badge" style="background:${esc(c.brandColor || "#0a6ed1")}">${esc(c.logoText || c.name.slice(0, 2))}</span>`;
    const header = document.createElement("header");
    header.className = "shellbar";
    header.innerHTML = `
      ${opts.appTitle ? `<button class="btn-icon shellbar__back" data-act="back" title="Zurück">${icon("chevron-left")}</button>` : ""}
      <a class="shellbar__logo" href="${esc(root)}index.html" title="Startseite">${logo}<span class="shellbar__customer">${esc(c.name)}</span></a>
      <span class="shellbar__title">${esc(opts.appTitle || "Startseite")}</span>
      <span class="shellbar__spacer"></span>
      <label class="shellbar__search">${icon("search")}<input placeholder="Apps und Daten suchen" data-act="search"></label>
      <span class="shellbar__spacer"></span>
      <span class="shellbar__system" title="${esc(c.system.environment)}"><b>${esc(c.system.id)}</b> · ${esc(c.system.client)}</span>
      <button class="btn-icon btn-icon--ai" data-act="ai" title="${esc(c.assistant?.name || "AI Assistent")}">${icon("sparkles")}</button>
      <button class="btn-icon" data-act="notif" title="Benachrichtigungen">${icon("bell")}<span class="btn-icon__badge">3</span></button>
      <button class="avatar" data-act="user" title="${esc(c.user.name)}">${esc(c.user.initials)}</button>`;
    document.body.prepend(header);
    header.addEventListener("click", (e) => {
      const a = e.target.closest("[data-act]")?.dataset.act;
      if (a === "back") { history.length > 1 ? history.back() : (location.href = root + "index.html"); }
      if (a === "ai") assistant.toggle();
      if (a === "notif") toast("3 neue Benachrichtigungen (simuliert)");
      if (a === "user") openUserMenu(e.target.closest("[data-act]"), root);
    });
    const search = header.querySelector('[data-act="search"]');
    search.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      if (opts.onSearch) return opts.onSearch(search.value);
      location.href = root + "index.html?suche=" + encodeURIComponent(search.value);
    });
    return c;
  }

  /* Hilfsfunktion: Ziel-URL einer Kachel */
  /* Ungefährer Speicherbedarf aller Browser-Änderungen (Zeichen) */
  function storageUsage() {
    let n = 0;
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith("flp.")) n += k.length + (localStorage.getItem(k) || "").length; }
    return n;
  }

  function tileHref(t, root = "") {
    return t.url ? root + t.url : root + "apps/platzhalter/index.html?app=" + encodeURIComponent(t.id);
  }

  window.FLP = { icon, esc, customer, allTiles, findTile, initShell, toast, dialog, assistant, tileHref,
    saveCustomer, resetCustomer, isCustomized, isBaseCustomer, customerIds, setActiveCustomer, effectiveConfig, storageUsage };
})();
