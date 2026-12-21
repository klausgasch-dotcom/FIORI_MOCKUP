/*
 * Launchpad: Darstellung der Bereiche/Kacheln und Bearbeitungsmodus.
 * Änderungen im Bearbeitungsmodus werden pro Kunde im Browser
 * (localStorage) gespeichert und können als launchpad.config.js
 * exportiert werden.
 */
(function () {
  const { icon, esc } = FLP;
  const MATURITY = { idee: "Idee", mockup: "Mock-up", mvp: "MVP", live: "Live" };
  const KNOWN_APPS = ["apps/rechnungspruefung/index.html", "apps/_vorlage/index.html"];

  let filter = new URLSearchParams(location.search).get("suche") || "";
  let editing = sessionStorage.getItem("flp.editing") === "1";
  let dragId = null;

  const c = FLP.initShell({ root: "", onSearch: (q) => { filter = q; render(); } });
  const searchInput = document.querySelector('[data-act="search"]');
  searchInput.value = filter;
  searchInput.addEventListener("input", () => { filter = searchInput.value; render(); });

  const $editbar = document.getElementById("editbar");
  const $spacebar = document.getElementById("spacebar");
  const $page = document.getElementById("page");

  /* ---------- Hilfsfunktionen ---------- */
  const uid = (base) => {
    const slug = String(base || "kachel").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .replace(/[^a-z0-9]+/g, "-").slice(0, 30).replace(/^-+|-+$/g, "") || "kachel";
    const ids = new Set(FLP.allTiles(c).map((t) => t.id));
    let id = slug, n = 2;
    while (ids.has(id)) id = slug + "-" + n++;
    return id;
  };
  function save() {
    // Inhaltsseiten gelöschter Kacheln (auch über Abschnitt/Bereich) entfernen
    if (c.pages) { const ids = new Set(FLP.allTiles(c).map((t) => t.id)); Object.keys(c.pages).forEach((k) => { if (!ids.has(k)) delete c.pages[k]; }); }
    try { FLP.saveCustomer(c); }
    catch (e) { FLP.dialog({ title: "Speichern nicht möglich", html: `<p>${esc(e.message)}</p>` }); }
    render();
  }
  const hasPage = (id) => !!c.pages?.[id]?.html;
  /* Symbole, die nur für den Editor gedacht sind, nicht in der Kachel-Icon-Auswahl zeigen */
  const UI_ICONS = new Set(["bold", "italic", "underline", "list", "list-ordered", "link", "minus", "remove-formatting", "undo-2", "redo-2", "chevron-left", "chevron-down", "x", "ellipsis", "grip-vertical", "log-out", "arrow-left"]);
  function activeSpace() {
    const id = (location.hash.match(/space=([^&]+)/) || [])[1];
    return c.spaces.find((s) => s.id === decodeURIComponent(id || "")) || c.spaces[0];
  }
  function locate(tileId) {
    for (const sp of c.spaces) for (const se of sp.sections) {
      const idx = se.tiles.findIndex((t) => t.id === tileId);
      if (idx >= 0) return { space: sp, section: se, idx, tile: se.tiles[idx] };
    }
    return null;
  }
  const confirmDialog = (title, text, okText, onOk) =>
    FLP.dialog({ title, html: `<p>${text}</p>`, buttons: [{ text: okText, onPress: onOk }, { text: "Abbrechen" }] });
  function promptDialog(title, label, value, onOk) {
    FLP.dialog({
      title, html: `<div class="field"><label class="required">${esc(label)}</label><input class="input" style="width:100%" name="v" value="${esc(value || "")}"></div>`,
      onOpen: (el) => el.querySelector("input").addEventListener("keydown", (e) => { if (e.key === "Enter") el.querySelector(".btn--emph").click(); }),
      buttons: [{ text: "OK", onPress: (el) => { const v = el.querySelector("input").value.trim(); if (!v) return false; onOk(v); } }, { text: "Abbrechen" }]
    });
  }

  /* ---------- Kachel-HTML ---------- */
  function tileHtml(t, { edit = false } = {}) {
    const k = t.kpi && t.kpi.value !== "" && t.kpi.value != null ? t.kpi : null;
    const trend = k?.trend ? `<span style="display:inline-flex;${k.trend === "down" ? "transform:scaleY(-1)" : ""}">${icon("trending-up")}</span>` : "";
    const body = k
      ? `<div class="tile__kpi state-${esc(k.state || "neutral")}"><span class="tile__kpi-value">${esc(k.value)}</span>${trend}<span class="tile__kpi-unit">${esc(k.unit || "")}</span></div>`
      : icon(t.icon, "tile__icon");
    const maturity = t.status ? `<span class="maturity maturity--${esc(t.status)}">${MATURITY[t.status] || esc(t.status)}</span>` : "";
    const cls = `tile ${t.size === "2x1" ? "tile--wide" : ""} ${t.ai ? "tile--ai" : ""} ${t.hidden ? "is-hidden" : ""}`;
    const badge = t.hidden && edit ? `<span class="tile__hidden-flag" title="Ausgeblendet">${icon("eye-off")}</span>`
      : t.ai ? `<span class="tile__ai" title="AI-Use-Case">${icon("sparkles")}</span>` : "";
    const editBtns = edit ? `<span class="tile__edit">
        <button class="btn-icon" data-tact="edit" title="Bearbeiten">${icon("pencil")}</button>
        <button class="btn-icon" data-tact="copy" title="Duplizieren">${icon("copy")}</button>
        <button class="btn-icon" data-tact="delete" title="Löschen">${icon("trash-2")}</button></span>` : "";
    return `
      <a class="${cls}" href="${esc(FLP.tileHref(t))}" title="${esc(t.description || t.title)}" data-tile="${esc(t.id)}" ${edit ? 'draggable="true"' : ""}>
        ${badge}
        <div class="tile__title">${esc(t.title)}</div>
        ${t.subtitle ? `<div class="tile__subtitle">${esc(t.subtitle)}</div>` : ""}
        <div class="tile__body">${body}</div>
        <div class="tile__footer"><span>${esc(t.info || "")}</span>${maturity}</div>
        ${editBtns}
      </a>`;
  }

  /* ---------- Rendering ---------- */
  function render() {
    const q = filter.trim().toLowerCase();
    const active = activeSpace();
    document.body.classList.toggle("editing", editing);

    // Bearbeitungsleiste
    $editbar.hidden = !editing;
    if (editing) {
      $editbar.innerHTML = `
        <span class="editbar__text">${icon("pencil")}<span><b>Bearbeitungsmodus</b> – ${FLP.storageMode() === "team" && FLP.modeChosen()
          ? "Änderungen werden im Team-Speicher gespeichert und sind für alle sichtbar"
          : "Änderungen werden in diesem Browser gespeichert" + (FLP.isCustomized(c.id) ? " (abweichend von der Konfigurationsdatei)" : "")}.</span></span>
        <button class="btn btn--ghost" data-eact="customer">${icon("landmark")} Kunde &amp; System</button>
        <button class="btn btn--ghost" data-eact="newcustomer">${icon("plus")} Neuer Kunde</button>
        <button class="btn btn--ghost" data-eact="export">${icon("download")} Exportieren</button>
        <button class="btn btn--ghost" data-eact="import">${icon("upload")} Importieren</button>
        <button class="btn btn--ghost" data-eact="reset" ${FLP.isCustomized(c.id) ? "" : "disabled"} ${FLP.storageMode() === "team" && FLP.modeChosen() && FLP.isBaseCustomer(c.id) ? "hidden" : ""}>${icon("rotate-ccw")} ${FLP.isBaseCustomer(c.id) ? "Zurücksetzen" : "Kunde löschen"}</button>
        <button class="btn btn--emph" data-eact="done">Fertig</button>`;
    }

    // Bereiche
    $spacebar.style.display = q ? "none" : "";
    $spacebar.innerHTML = c.spaces.map((s) =>
      `<button class="spacebar__tab ${s === active ? "active" : ""}" data-space="${esc(s.id)}" ${editing && s === active ? 'title="Bereich bearbeiten"' : ""}>${esc(s.title)}${editing && s === active ? icon("pencil") : ""}</button>`).join("")
      + (editing ? `<button class="spacebar__tab" data-eact="addspace" title="Bereich hinzufügen">${icon("plus")} Bereich</button>` : "")
      + `<span class="spacebar__end">${editing ? "" : `<button class="btn btn--ghost" data-eact="edit">${icon("pencil")} Bearbeiten</button>`}</span>`;

    // Abschnitte
    let html;
    if (q) {
      const hits = FLP.allTiles(c).filter((t) => !t.hidden && [t.title, t.subtitle, t.description, t.section].join(" ").toLowerCase().includes(q));
      html = `<section class="section"><h2 class="section__title">Suchergebnisse für „${esc(filter)}“ (${hits.length})</h2>
        <div class="tiles">${hits.map((t) => tileHtml(t)).join("") || `<span style="color:var(--text-muted)">Keine Treffer</span>`}</div></section>`;
    } else if (!active) {
      html = `<div class="illustrated"><h2>Keine Bereiche vorhanden</h2>${editing ? "" : `<button class="btn btn--emph" data-eact="edit">Bearbeiten</button>`}</div>`;
    } else {
      html = active.sections.map((s, si) => {
        const tiles = editing ? s.tiles : s.tiles.filter((t) => !t.hidden);
        if (!editing && !tiles.length) return "";
        const head = editing
          ? `<div class="section__head"><h2 class="section__title">${esc(s.title)}</h2>
              <button class="btn-icon" data-sact="rename" data-sec="${si}" title="Umbenennen">${icon("pencil")}</button>
              <button class="btn-icon" data-sact="up" data-sec="${si}" title="Nach oben" ${si === 0 ? "disabled" : ""}><span style="display:inline-flex;transform:rotate(180deg)">${icon("chevron-down")}</span></button>
              <button class="btn-icon" data-sact="down" data-sec="${si}" title="Nach unten" ${si === active.sections.length - 1 ? "disabled" : ""}>${icon("chevron-down")}</button>
              <button class="btn-icon" data-sact="delete" data-sec="${si}" title="Abschnitt löschen">${icon("trash-2")}</button></div>`
          : `<h2 class="section__title">${esc(s.title)}</h2>`;
        const add = editing ? `<button class="tile tile--add" data-sact="addtile" data-sec="${si}">${icon("plus")}Kachel hinzufügen</button>` : "";
        return `<section class="section">${head}<div class="tiles" data-sec="${si}">${tiles.map((t) => tileHtml(t, { edit: editing })).join("")}${add}</div></section>`;
      }).join("");
      if (editing) html += `<div class="add-section"><button class="btn" data-sact="addsection">${icon("folder-plus")} Abschnitt hinzufügen</button></div>`;
    }
    $page.innerHTML = html;
  }

  /* ---------- Kachel-Editor ---------- */
  function sectionOptions(selected) {
    return c.spaces.map((sp, a) => sp.sections.map((se, b) =>
      `<option value="${a}:${b}" ${selected === se ? "selected" : ""}>${esc(sp.title)} › ${esc(se.title)}</option>`).join("")).join("");
  }

  function openTileEditor(tileId, targetSection) {
    const loc = tileId ? locate(tileId) : null;
    const t = loc ? structuredClone(loc.tile) : { title: "", icon: "sparkles", status: "idee", ai: true };
    const section = loc ? loc.section : targetSection;
    const k = t.kpi || {};
    const sel = (name, opts, val) => `<select class="select" name="${name}">${opts.map(([v, l]) => `<option value="${v}" ${String(val ?? "") === v ? "selected" : ""}>${l}</option>`).join("")}</select>`;

    const html = `
      <div class="tile-editor">
        <form class="form" onsubmit="return false">
          <div class="field full"><label class="required">Titel</label><input class="input" name="title" value="${esc(t.title)}" maxlength="60"></div>
          <div class="field full"><label>Untertitel</label><input class="input" name="subtitle" value="${esc(t.subtitle || "")}"></div>
          <div class="field full"><label>Icon</label><div class="iconpicker">${Object.keys(FLP_ICONS).filter((n) => !UI_ICONS.has(n)).map((n) =>
            `<button type="button" data-icon="${n}" title="${n}" class="${n === t.icon ? "selected" : ""}">${icon(n)}</button>`).join("")}</div></div>
          <div class="field"><label>Reifegrad</label>${sel("status", [["", "–"], ["idee", "Idee"], ["mockup", "Mock-up"], ["mvp", "MVP"], ["live", "Live"]], t.status)}</div>
          <div class="field"><label>Größe</label>${sel("size", [["1x1", "Standard (1×1)"], ["2x1", "Breit (2×1)"]], t.size || "1x1")}</div>
          <div class="field"><label class="check"><input type="checkbox" name="ai" ${t.ai ? "checked" : ""}> AI-Use-Case</label></div>
          <div class="field"><label class="check"><input type="checkbox" name="hidden" ${t.hidden ? "checked" : ""}> Ausblenden</label></div>
          <fieldset><legend>Kennzahl (optional – ersetzt das Icon)</legend>
            <div class="field"><label>Wert</label><input class="input" name="kpiValue" value="${esc(k.value ?? "")}"></div>
            <div class="field"><label>Einheit</label><input class="input" name="kpiUnit" value="${esc(k.unit || "")}"></div>
            <div class="field"><label>Farbe</label>${sel("kpiState", [["neutral", "Neutral"], ["good", "Gut (grün)"], ["critical", "Kritisch (orange)"], ["error", "Fehler (rot)"]], k.state || "neutral")}</div>
            <div class="field"><label>Trend</label>${sel("kpiTrend", [["", "–"], ["up", "Steigend"], ["down", "Fallend"]], k.trend)}</div>
          </fieldset>
          <div class="field full"><label>Fußzeile</label><input class="input" name="info" value="${esc(t.info || "")}"></div>
          <div class="field full"><label>Beschreibung (Tooltip &amp; Platzhalter)</label><textarea class="input" name="description">${esc(t.description || "")}</textarea></div>
          <div class="field"><label>Ziel-App (leer = eigene Inhaltsseite)</label><input class="input" name="url" list="flp-apps" value="${esc(t.url || "")}" placeholder="apps/…/index.html">
            <datalist id="flp-apps">${KNOWN_APPS.map((a) => `<option value="${a}">`).join("")}</datalist></div>
          <div class="field" style="align-self:end">${loc && !t.url
            ? `<a class="btn" href="apps/platzhalter/index.html?app=${encodeURIComponent(t.id)}&bearbeiten=1">${icon("file-pen-line")} Inhaltsseite ${hasPage(t.id) ? "bearbeiten" : "gestalten"}</a>`
            : `<span style="color:var(--text-muted);font-size:.8125rem">Ohne Ziel-App lässt sich nach dem Speichern eine eigene Seite gestalten.</span>`}</div>
          <div class="field"><label>Abschnitt</label><select class="select" name="section">${sectionOptions(section)}</select></div>
          <div class="field"><label>ID (für Verlinkung)</label><input class="input" name="id" value="${esc(t.id || "")}" placeholder="wird automatisch vergeben"></div>
        </form>
        <div class="tile-editor__preview"><div class="tile-editor__label">Vorschau</div><div data-preview></div></div>
      </div>`;

    function read(el) {
      const f = el.querySelector("form");
      const v = (n) => f.elements[n].value.trim();
      const out = { id: v("id"), title: v("title") };
      if (v("subtitle")) out.subtitle = v("subtitle");
      out.icon = el.querySelector(".iconpicker .selected")?.dataset.icon || "sparkles";
      if (v("size") === "2x1") out.size = "2x1";
      if (v("kpiValue")) out.kpi = { value: v("kpiValue"), unit: v("kpiUnit"), state: v("kpiState"), ...(v("kpiTrend") ? { trend: v("kpiTrend") } : {}) };
      if (v("info")) out.info = v("info");
      if (v("status")) out.status = v("status");
      if (f.elements.ai.checked) out.ai = true;
      if (f.elements.hidden.checked) out.hidden = true;
      if (v("url")) out.url = v("url");
      if (v("description")) out.description = v("description");
      return { tile: out, section: v("section") };
    }
    const preview = (el) => {
      const { tile } = read(el);
      el.querySelector("[data-preview]").innerHTML = tileHtml({ ...tile, title: tile.title || "Titel", id: "preview" });
    };

    FLP.dialog({
      title: loc ? "Kachel bearbeiten" : "Neue Kachel",
      wide: true,
      html,
      onOpen: (el) => {
        el.querySelector(".iconpicker").addEventListener("click", (e) => {
          const b = e.target.closest("[data-icon]"); if (!b) return;
          el.querySelectorAll(".iconpicker .selected").forEach((x) => x.classList.remove("selected"));
          b.classList.add("selected"); preview(el);
        });
        el.querySelector("form").addEventListener("input", () => preview(el));
        el.querySelector(".iconpicker .selected")?.scrollIntoView({ block: "nearest" });
        preview(el);
      },
      buttons: [
        { text: loc ? "Übernehmen" : "Hinzufügen", onPress: (el) => {
          const { tile, section } = read(el);
          const titleInput = el.querySelector('[name="title"]');
          el.querySelector(".field-error")?.remove();
          if (!tile.title) { titleInput.insertAdjacentHTML("afterend", `<div class="field-error">Bitte einen Titel eingeben.</div>`); titleInput.focus(); return false; }
          const idTaken = tile.id && FLP.allTiles(c).some((x) => x.id === tile.id && x.id !== loc?.tile.id);
          if (!tile.id || idTaken) tile.id = uid(tile.title);
          if (loc && loc.tile.id !== tile.id && c.pages?.[loc.tile.id]) { c.pages[tile.id] = c.pages[loc.tile.id]; delete c.pages[loc.tile.id]; }
          const [a, b] = section.split(":").map(Number);
          const target = c.spaces[a].sections[b];
          if (loc && loc.section === target) loc.section.tiles[loc.idx] = tile;
          else { if (loc) loc.section.tiles.splice(loc.idx, 1); target.tiles.push(tile); }
          save();
          FLP.toast(loc ? "Kachel gespeichert" : "Kachel hinzugefügt");
        } },
        { text: "Abbrechen" }
      ]
    });
  }

  /* ---------- Kunde & System ---------- */
  function openCustomerEditor() {
    const f = (label, name, val, extra = "") => `<div class="field ${extra}"><label>${label}</label><input class="input" name="${name}" value="${esc(val ?? "")}"></div>`;
    FLP.dialog({
      title: "Kunde & System",
      wide: true,
      html: `<form class="form" onsubmit="return false">
          ${f("Kundenname", "name", c.name, "full")}
          ${f("Logo-Kürzel", "logoText", c.logoText)}
          <div class="field"><label>Logo-Farbe</label><input class="input" type="color" name="brandColor" value="${esc(c.brandColor || "#0a6ed1")}" style="padding:.125rem;width:100%"></div>
          ${f("Logo-Bild (Pfad oder URL, optional)", "logoUrl", c.logoUrl, "full")}
          <fieldset><legend>System</legend>
            ${f("System-ID", "sysId", c.system?.id)}${f("Mandant", "sysClient", c.system?.client)}${f("Umgebung", "sysEnv", c.system?.environment, "full")}
          </fieldset>
          <fieldset><legend>Benutzer</legend>
            ${f("Name", "userName", c.user?.name)}${f("Initialen", "userInitials", c.user?.initials)}${f("Rolle", "userRole", c.user?.role, "full")}
          </fieldset>
          ${f("Name des AI-Assistenten", "aiName", c.assistant?.name, "full")}
          <div class="field full"><label>Begrüßung des AI-Assistenten</label><textarea class="input" name="aiGreeting">${esc(c.assistant?.greeting || "")}</textarea></div>
        </form>`,
      buttons: [
        { text: "Speichern", onPress: (el) => {
          const v = (n) => el.querySelector(`[name="${n}"]`).value.trim();
          if (!v("name")) return false;
          Object.assign(c, {
            name: v("name"), logoText: v("logoText"), logoUrl: v("logoUrl"), brandColor: v("brandColor"),
            system: { id: v("sysId"), client: v("sysClient"), environment: v("sysEnv") },
            user: { name: v("userName"), initials: v("userInitials") || v("userName").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(), role: v("userRole") },
            assistant: { name: v("aiName") || "AI Assistent", greeting: v("aiGreeting") }
          });
          FLP.saveCustomer(c);
          location.reload(); // Shell Bar mit neuen Daten aufbauen
        } },
        { text: "Abbrechen" }
      ]
    });
  }

  function openNewCustomer() {
    FLP.dialog({
      title: "Neuen Kunden anlegen",
      html: `<form class="form" onsubmit="return false">
          <div class="field full"><label class="required">Kundenname</label><input class="input" name="name" placeholder="z. B. Beispiel GmbH"></div>
          <div class="field full"><label class="check"><input type="checkbox" name="copy" checked> Bereiche und Kacheln von „${esc(c.name)}“ übernehmen</label></div>
        </form>`,
      buttons: [
        { text: "Anlegen", onPress: (el) => {
          const name = el.querySelector('[name="name"]').value.trim();
          if (!name) return false;
          let id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "kunde";
          const ids = FLP.customerIds(); let n = 2; const base = id;
          while (ids.includes(id)) id = base + "-" + n++;
          const initials = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
          const copy = el.querySelector('[name="copy"]').checked;
          FLP.saveCustomer({
            id, name, logoText: initials, logoUrl: "", brandColor: "#0a6ed1",
            system: { ...c.system }, user: { ...c.user }, assistant: { ...c.assistant },
            spaces: copy ? structuredClone(c.spaces) : [{ id: "start", title: "Mein Startbereich", sections: [{ title: "AI Use Cases", tiles: [] }] }]
          });
          FLP.setActiveCustomer(id);
          location.href = "index.html?kunde=" + encodeURIComponent(id);
        } },
        { text: "Abbrechen" }
      ]
    });
  }

  /* ---------- Export / Import ---------- */
  function exportConfig() {
    const cfg = FLP.effectiveConfig();
    const text = `/*\n * Launchpad-Konfiguration – exportiert am ${new Date().toLocaleString("de-DE")}.\n` +
      ` * Diese Datei ersetzt config/launchpad.config.js. Feldbeschreibung siehe README.md.\n */\n` +
      `window.FLP_CONFIG = ${JSON.stringify(cfg, null, 2)};\n`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
    a.download = "launchpad.config.js";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    FLP.dialog({ title: "Konfiguration exportiert", html: `<p>Die Datei <b>launchpad.config.js</b> wurde heruntergeladen.</p>
      <p>Damit die Änderungen dauerhaft und für alle gelten, die Datei im Projekt unter <code>config/launchpad.config.js</code> ersetzen.
      Danach können die Browser-Änderungen mit „Zurücksetzen“ verworfen werden.</p>` });
  }

  function importConfig() {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".js,.json";
    inp.onchange = async () => {
      const text = await inp.files[0].text();
      let cfg;
      try {
        if (text.trim().startsWith("{")) cfg = JSON.parse(text);
        else { const w = {}; new Function("window", text)(w); cfg = w.FLP_CONFIG; }
        if (!cfg?.customers) throw new Error("keine Kunden gefunden");
      } catch (e) { FLP.dialog({ title: "Import fehlgeschlagen", html: `<p>Die Datei konnte nicht gelesen werden (${esc(e.message)}).</p>` }); return; }
      const ids = Object.keys(cfg.customers);
      confirmDialog("Konfiguration importieren", `${ids.length} Kundenprofil(e) gefunden: <b>${ids.map(esc).join(", ")}</b>.<br>Gleichnamige Profile in diesem Browser werden überschrieben.`, "Importieren", () => {
        ids.forEach((id) => FLP.saveCustomer({ id, ...cfg.customers[id] }));
        location.reload();
      });
    };
    inp.click();
  }

  /* ---------- Ereignisse ---------- */
  function setEditing(on) { editing = on; sessionStorage.setItem("flp.editing", on ? "1" : "0"); if (on) { filter = ""; searchInput.value = ""; } render(); }

  document.addEventListener("click", (e) => {
    const eact = e.target.closest("[data-eact]")?.dataset.eact;
    if (eact === "edit") setEditing(true);
    if (eact === "done") { setEditing(false); FLP.toast("Änderungen gespeichert"); }
    if (eact === "customer") openCustomerEditor();
    if (eact === "newcustomer") openNewCustomer();
    if (eact === "export") exportConfig();
    if (eact === "import") importConfig();
    if (eact === "reset") {
      const base = FLP.isBaseCustomer(c.id);
      confirmDialog(base ? "Zurücksetzen" : "Kunde löschen",
        base ? `Alle Änderungen an „${esc(c.name)}“ in diesem Browser verwerfen und die Konfigurationsdatei verwenden?`
             : `Den im Browser angelegten Kunden „${esc(c.name)}“ endgültig löschen?`,
        base ? "Zurücksetzen" : "Löschen",
        () => { FLP.resetCustomer(c.id); location.href = "index.html" + (base ? "?kunde=" + encodeURIComponent(c.id) : ""); });
    }
    if (eact === "addspace") promptDialog("Bereich hinzufügen", "Titel", "", (title) => {
      const ids = new Set(c.spaces.map((s) => s.id)); let id = uid(title); while (ids.has(id)) id += "-x";
      c.spaces.push({ id, title, sections: [{ title: "Neuer Abschnitt", tiles: [] }] });
      save(); location.hash = "space=" + encodeURIComponent(id);
    });
  });

  $spacebar.addEventListener("click", (e) => {
    const b = e.target.closest("[data-space]"); if (!b) return;
    const sp = c.spaces.find((s) => s.id === b.dataset.space);
    if (editing && sp === activeSpace()) {
      FLP.dialog({
        title: "Bereich bearbeiten",
        html: `<div class="field"><label class="required">Titel</label><input class="input" style="width:100%" name="v" value="${esc(sp.title)}"></div>`,
        buttons: [
          { text: "Übernehmen", onPress: (el) => { const v = el.querySelector("input").value.trim(); if (!v) return false; sp.title = v; save(); } },
          { text: "Bereich löschen", danger: true, onPress: () => {
            if (c.spaces.length === 1) { FLP.toast("Der letzte Bereich kann nicht gelöscht werden"); return false; }
            confirmDialog("Bereich löschen", `Bereich „${esc(sp.title)}“ mit allen Kacheln löschen?`, "Löschen", () => {
              c.spaces.splice(c.spaces.indexOf(sp), 1); location.hash = ""; save();
            });
          } },
          { text: "Abbrechen" }
        ]
      });
      return;
    }
    location.hash = "space=" + encodeURIComponent(b.dataset.space);
  });

  $page.addEventListener("click", (e) => {
    if (!editing) return;
    const sact = e.target.closest("[data-sact]");
    const sections = activeSpace()?.sections || [];
    if (sact) {
      e.preventDefault();
      const si = Number(sact.dataset.sec), s = sections[si];
      switch (sact.dataset.sact) {
        case "addtile": openTileEditor(null, s); break;
        case "rename": promptDialog("Abschnitt umbenennen", "Titel", s.title, (v) => { s.title = v; save(); }); break;
        case "up": sections.splice(si - 1, 0, sections.splice(si, 1)[0]); save(); break;
        case "down": sections.splice(si + 1, 0, sections.splice(si, 1)[0]); save(); break;
        case "delete": confirmDialog("Abschnitt löschen", `Abschnitt „${esc(s.title)}“${s.tiles.length ? ` mit ${s.tiles.length} Kachel(n)` : ""} löschen?`, "Löschen", () => { sections.splice(si, 1); save(); }); break;
        case "addsection": promptDialog("Abschnitt hinzufügen", "Titel", "", (v) => { sections.push({ title: v, tiles: [] }); save(); }); break;
      }
      return;
    }
    const tileEl = e.target.closest("[data-tile]");
    if (!tileEl) return;
    e.preventDefault(); // im Bearbeitungsmodus nicht navigieren
    const id = tileEl.dataset.tile;
    const act = e.target.closest("[data-tact]")?.dataset.tact || "edit";
    const loc = locate(id);
    if (act === "edit") openTileEditor(id);
    if (act === "copy") {
      const copy = { ...structuredClone(loc.tile), title: loc.tile.title + " (Kopie)" };
      copy.id = uid(copy.title);
      if (hasPage(loc.tile.id)) c.pages[copy.id] = structuredClone(c.pages[loc.tile.id]);
      loc.section.tiles.splice(loc.idx + 1, 0, copy); save();
    }
    if (act === "delete") confirmDialog("Kachel löschen", `Kachel „${esc(loc.tile.title)}“${hasPage(id) ? " inklusive ihrer Inhaltsseite" : ""} löschen?`, "Löschen", () => {
      loc.section.tiles.splice(loc.idx, 1); if (c.pages) delete c.pages[id]; save();
    });
  });

  /* Drag & Drop zum Sortieren und Verschieben zwischen Abschnitten */
  const clearDrop = () => $page.querySelectorAll(".drop-before, .drop-target").forEach((x) => x.classList.remove("drop-before", "drop-target"));
  $page.addEventListener("dragstart", (e) => {
    const t = e.target.closest?.("[data-tile]"); if (!t || !editing) return;
    dragId = t.dataset.tile; t.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId);
  });
  $page.addEventListener("dragend", () => { dragId = null; clearDrop(); $page.querySelector(".dragging")?.classList.remove("dragging"); });
  $page.addEventListener("dragover", (e) => {
    const box = e.target.closest(".tiles"); if (!dragId || !box) return;
    e.preventDefault(); clearDrop();
    box.classList.add("drop-target");
    const over = e.target.closest("[data-tile]");
    if (over && over.dataset.tile !== dragId) over.classList.add("drop-before");
  });
  $page.addEventListener("drop", (e) => {
    const box = e.target.closest(".tiles"); if (!dragId || !box) return;
    e.preventDefault();
    const over = e.target.closest("[data-tile]")?.dataset.tile;
    const src = locate(dragId);
    const target = activeSpace().sections[Number(box.dataset.sec)];
    const [tile] = src.section.tiles.splice(src.idx, 1);
    const idx = over && over !== dragId ? target.tiles.findIndex((t) => t.id === over) : -1;
    if (idx >= 0) target.tiles.splice(idx, 0, tile); else target.tiles.push(tile);
    dragId = null; save();
  });

  window.addEventListener("hashchange", render);
  window.addEventListener("flp:storagemode", render);
  render();
})();
