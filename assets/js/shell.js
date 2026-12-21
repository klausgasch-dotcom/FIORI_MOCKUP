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

  /* Speicherort: "team" (Supabase, siehe assets/js/team.js) oder "local" (nur dieser Browser).
     Team-Daten werden in "flp.team.<id>" zwischengespeichert, damit Seiten sofort laden. */
  const MODE_KEY = "flp.storage";
  const TEAM_KEY = (id) => "flp.team." + id;
  const TEAM_IDS = "flp.team.ids";
  const teamEnabled = () => !!(CFG.teamStorage && CFG.teamStorage.url && CFG.teamStorage.key);
  const storageMode = () => (teamEnabled() ? (localStorage.getItem(MODE_KEY) === "local" ? "local" : "team") : "local");
  const modeChosen = () => !!localStorage.getItem(MODE_KEY);
  function setStorageMode(m) { localStorage.setItem(MODE_KEY, m); }

  function customerIds() {
    const base = Object.keys(CFG.customers);
    const more = storageMode() === "team" ? readJson(TEAM_IDS, []) : extraIds();
    return [...base, ...more.filter((id) => !base.includes(id))];
  }
  function customerData(id) {
    if (storageMode() === "team") return (!modeChosen() && readJson(OVERRIDE_KEY(id), null)) || readJson(TEAM_KEY(id), null) || CFG.customers[id];
    return readJson(OVERRIDE_KEY(id), null) || CFG.customers[id];
  }
  function localDraft(id) { return readJson(OVERRIDE_KEY(id), null); }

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
    if (teamEnabled() && storageMode() === "team" && modeChosen()) { saveTeamCache(id, data, true); return; }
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
    if (teamEnabled() && !modeChosen()) setTimeout(() => askStorageModeAfterSave(id), 0);
  }
  /* Team-Zwischenspeicher schreiben; pending=true merkt die Übertragung zum Server vor */
  function saveTeamCache(id, data, pending) {
    try { localStorage.setItem(TEAM_KEY(id), JSON.stringify(data)); }
    catch (e) { const err = new Error("Der Browser-Zwischenspeicher ist voll. Bitte große Bilder entfernen."); err.quota = true; throw err; }
    const ids = readJson(TEAM_IDS, []);
    if (!ids.includes(id)) localStorage.setItem(TEAM_IDS, JSON.stringify([...ids, id]));
    if (pending) { localStorage.setItem("flp.teampending." + id, "1"); window.FLP.team?.push(id); }
  }
  /* Beim ersten Speichern (Team-Speicher konfiguriert, noch kein Ort gewählt) nachfragen */
  let askingMode = false;
  function askStorageModeAfterSave(id) {
    if (askingMode || !teamEnabled() || modeChosen()) return;
    askingMode = true;
    dialog({
      title: "Wo sollen Änderungen gespeichert werden?",
      html: `<p>Deine Änderung ist vorerst in diesem Browser gesichert.</p>
        <p><b>Team-Speicher</b>: für alle sichtbar, die das Launchpad öffnen. Bearbeiten erfordert eine Anmeldung per E-Mail (nur freigegebene Adressen).</p>
        <p><b>Nur dieser Browser</b>: privater Entwurf, später über das Speicher-Menü oben veröffentlichbar.</p>
        <p style="color:var(--text-muted)">Der Speicherort lässt sich jederzeit über das Symbol in der Kopfleiste wechseln.</p>`,
      buttons: [
        { text: "Team-Speicher", onPress: () => { setStorageMode("team"); const d = localDraft(id); if (d) { saveTeamCache(id, d, true); resetCustomer(id); } askingMode = false; updateStorageChip(); window.dispatchEvent(new Event("flp:storagemode")); } },
        { text: "Nur dieser Browser", onPress: () => { setStorageMode("local"); askingMode = false; updateStorageChip(); window.dispatchEvent(new Event("flp:storagemode")); } }
      ]
    });
  }
  function setActiveCustomer(id) { localStorage.setItem(STORE_KEY, id); }
  /* Basis-Kunde: zurück auf Konfigurationsdatei. Im Browser angelegter Kunde: wird gelöscht. */
  function resetCustomer(id) {
    if (storageMode() === "team" && modeChosen() && !(id in CFG.customers)) {
      localStorage.removeItem(TEAM_KEY(id));
      localStorage.setItem(TEAM_IDS, JSON.stringify(readJson(TEAM_IDS, []).filter((x) => x !== id)));
      window.FLP.team?.deleteCustomer(id);
      return;
    }
    localStorage.removeItem(OVERRIDE_KEY(id));
    localStorage.setItem(EXTRA_KEY, JSON.stringify(readJson(EXTRA_KEY, []).filter((x) => x !== id)));
  }
  function isCustomized(id) { return storageMode() === "team" && modeChosen() ? !(id in CFG.customers) : !!localStorage.getItem(OVERRIDE_KEY(id)); }
  function isBaseCustomer(id) { return id in CFG.customers; }
  /* Komplette Konfiguration inkl. Browser-Änderungen (für Export) */
  function effectiveConfig() {
    const customers = {};
    customerIds().forEach((id) => { customers[id] = customerData(id); });
    return { activeCustomer: customerId(), ...(CFG.teamStorage ? { teamStorage: CFG.teamStorage } : {}), customers };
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
      ${teamEnabled() ? `<button class="shellbar__storage" data-act="storage"></button>` : ""}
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
      if (a === "storage") { const el = e.target.closest("[data-act]"); window.FLP.team ? window.FLP.team.openMenu(el) : toast("Team-Speicher wird geladen …"); }
    });
    window.FLP.root = root;
    updateStorageChip();
    if (teamEnabled()) loadScripts([root + "assets/vendor/supabase.js", root + "assets/js/team.js"]);
    const search = header.querySelector('[data-act="search"]');
    search.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      if (opts.onSearch) return opts.onSearch(search.value);
      location.href = root + "index.html?suche=" + encodeURIComponent(search.value);
    });
    return c;
  }

  function loadScripts(list) {
    const [first, ...rest] = list; if (!first) return;
    const sc = document.createElement("script"); sc.src = first;
    sc.onload = () => loadScripts(rest);
    sc.onerror = () => { const chip = document.querySelector(".shellbar__storage"); if (chip) { chip.dataset.state = "offline"; chip.title = "Team-Speicher nicht erreichbar"; } };
    document.head.appendChild(sc);
  }
  /* Anzeige des Speicherorts in der Kopfleiste; team.js ergänzt den Sync-Status */
  function updateStorageChip(state) {
    const chip = document.querySelector(".shellbar__storage"); if (!chip) return;
    const team = storageMode() === "team";
    if (state) chip.dataset.state = state;
    const st = chip.dataset.state || "";
    const label = team ? { pending: "Team · wird gespeichert", offline: "Team · offline", error: "Team · nicht gespeichert" }[st] || "Team" : "Nur dieser Browser";
    chip.innerHTML = icon(team ? (st === "offline" || st === "error" ? "cloud-off" : "cloud") : "hard-drive") + `<span>${label}</span>`;
    chip.title = team ? "Speicherort: Team-Speicher (für alle sichtbar)" : "Speicherort: nur dieser Browser";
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
    saveCustomer, resetCustomer, isCustomized, isBaseCustomer, customerIds, setActiveCustomer, effectiveConfig, storageUsage,
    teamEnabled, storageMode, setStorageMode, modeChosen, saveTeamCache, localDraft, updateStorageChip, readJson, config: CFG };
})();
