/*
 * Team-Speicher (Supabase): Kundenprofile, Kacheln und Inhaltsseiten für alle gemeinsam.
 * Wird von shell.js automatisch geladen, wenn in config/launchpad.config.js
 * "teamStorage" gesetzt ist.
 *
 * Datenmodell (Supabase, siehe supabase/flp_team_storage.sql):
 *   flp_customers (id, data jsonb, version)              Kundenprofil ohne Seiten
 *   flp_pages     (customer_id, tile_id, html, version)  Inhaltsseiten
 *   Bucket flp-images                                    Bilder der Inhaltsseiten
 * Lesen: alle. Schreiben: nur angemeldete, in flp_editors freigegebene E-Mail-Adressen.
 *
 * Ablauf: Seiten zeigen sofort den Zwischenspeicher (localStorage "flp.team.<id>"),
 * danach wird der Server-Stand geladen. Speichern schreibt zuerst den Zwischenspeicher
 * und überträgt dann nur die Änderungen (mit Versionsprüfung gegen Überschreiben).
 */
(function () {
  const { icon, esc, toast, dialog } = FLP;
  const cfg = FLP.config.teamStorage;
  const BASE = FLP.config.customers;
  const TEAM_KEY = (id) => "flp.team." + id;
  const REMOTE_KEY = (id) => "flp.teamremote." + id;
  const PENDING_KEY = (id) => "flp.teampending." + id;
  const BUCKET = "flp-images";

  const sb = window.supabase.createClient(cfg.url, cfg.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit", storageKey: "flp-auth" }
  });

  let session = null, isEditor = false, lastSync = null, loginOpen = false;
  let chain = Promise.resolve();
  const read = (k, fb) => FLP.readJson(k, fb);
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  /* JSON mit sortierten Schlüsseln, damit Vergleiche unabhängig von der Reihenfolge sind */
  function canon(v) {
    if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
    if (v && typeof v === "object") return "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
    return JSON.stringify(v ?? null);
  }
  const chip = (state) => FLP.updateStorageChip(state);
  const busy = () => !!document.querySelector(".dialog-backdrop") || !!(window.FLP_BUSY && window.FLP_BUSY());
  const pendingIds = () => Object.keys(localStorage).filter((k) => k.startsWith("flp.teampending.")).map((k) => k.slice(16));

  /* ---------- Laden ---------- */
  async function pull({ silent = false } = {}) {
    const [cRes, pRes] = await Promise.all([
      sb.from("flp_customers").select("id,data,version,updated_at,updated_by"),
      sb.from("flp_pages").select("customer_id,tile_id,html,version,updated_at,updated_by").order("tile_id")
    ]);
    if (cRes.error || pRes.error) { chip("offline"); if (!silent) console.warn("Team-Speicher:", cRes.error || pRes.error); return false; }

    const remote = {};
    cRes.data.forEach((r) => { remote[r.id] = { v: r.version, data: r.data, by: r.updated_by, pages: {} }; });
    pRes.data.forEach((p) => {
      remote[p.customer_id] = remote[p.customer_id] || { v: null, data: null, pages: {} };
      remote[p.customer_id].pages[p.tile_id] = { html: p.html, updated: p.updated_at, v: p.version, by: p.updated_by };
    });

    const pending = pendingIds();
    const ids = new Set([...Object.keys(remote), ...pending]);
    let changed = false;
    for (const id of ids) {
      if (pending.includes(id)) continue; // lokale, noch nicht übertragene Änderung hat Vorrang
      const r = remote[id];
      write(REMOTE_KEY(id), r);
      const base = r.data || BASE[id];
      if (!base) continue;
      const pages = {};
      Object.entries(r.pages).forEach(([t, p]) => { pages[t] = { html: p.html, updated: p.updated }; });
      const view = { ...structuredClone(base), pages };
      const before = read(TEAM_KEY(id), null);
      if (!before || canon(before) !== canon(view)) { changed = changed || !!before || !!r.data || Object.keys(pages).length > 0; FLP.saveTeamCache(id, view, false); }
    }
    // remote gelöschte Kunden/Seiten aus dem Zwischenspeicher entfernen
    read("flp.team.ids", []).forEach((id) => {
      if (!ids.has(id)) { localStorage.removeItem(TEAM_KEY(id)); localStorage.removeItem(REMOTE_KEY(id)); changed = true; }
    });
    write("flp.team.ids", [...ids].filter((id) => remote[id]?.data || BASE[id] || pending.includes(id)));

    lastSync = new Date();
    chip(pendingIds().length ? "pending" : "ok");
    if (changed && FLP.storageMode() === "team") notifyChange();
    return true;
  }

  function notifyChange() {
    if (busy()) { toast("Neue Änderungen im Team-Speicher – nach dem Bearbeiten Seite neu laden"); return; }
    location.reload();
  }

  /* ---------- Bilder ---------- */
  async function uploadDataUrl(dataUrl, customerId) {
    const m = dataUrl.match(/^data:(image\/(png|jpe?g|gif|webp));base64,(.*)$/i);
    if (!m) return null;
    const bin = atob(m[3]); const buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const ext = m[2].toLowerCase().replace("jpeg", "jpg");
    const path = `${customerId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await sb.storage.from(BUCKET).upload(path, new Blob([buf], { type: m[1] }), { contentType: m[1], cacheControl: "31536000" });
    if (error) throw new Error("Bild-Upload fehlgeschlagen: " + error.message);
    return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }
  async function externalizeImages(html, customerId) {
    const found = [...new Set(html.match(/data:image\/[a-z]+;base64,[A-Za-z0-9+/=]+/gi) || [])];
    for (const d of found) { const url = await uploadDataUrl(d, customerId); if (url) html = html.split(d).join(url); }
    return html;
  }

  /* ---------- Speichern ---------- */
  const queued = new Set(), inConflict = new Set();
  function push(id) {
    if (queued.has(id) || inConflict.has(id)) return chain; // doppelte Übertragungen vermeiden
    queued.add(id);
    chain = chain.then(() => { queued.delete(id); return pushNow(id); }).catch((e) => { chip("error"); toast(e.message || String(e)); });
    return chain;
  }

  async function pushNow(id) {
    if (!localStorage.getItem(PENDING_KEY(id))) return;
    chip("pending");
    if (!session) { chip("error"); askLogin("Zum Speichern im Team-Speicher bitte anmelden. Die Änderung bleibt bis dahin in diesem Browser vorgemerkt."); return; }
    if (!isEditor) { chip("error"); dialog({ title: "Keine Schreibrechte", html: `<p>Die E-Mail-Adresse <b>${esc(session.user.email)}</b> ist für den Team-Speicher nicht freigegeben. Die Änderung bleibt in diesem Browser vorgemerkt.</p>` }); return; }

    const local = read(TEAM_KEY(id), null);
    if (!local) { localStorage.removeItem(PENDING_KEY(id)); return; }
    const snap = read(REMOTE_KEY(id), null) || { v: null, data: null, pages: {} };
    const { pages = {}, ...data } = local;

    // 1. Bilder hochladen und im Zwischenspeicher ersetzen
    let replaced = false;
    for (const [t, p] of Object.entries(pages)) {
      if (/data:image\//i.test(p.html)) { p.html = await externalizeImages(p.html, id); replaced = true; }
    }
    if (replaced) { FLP.saveTeamCache(id, { ...data, pages }, false); window.dispatchEvent(new Event("flp:teamcache")); }

    // 2. Kundenprofil
    const base = BASE[id];
    if (snap.v == null) {
      if (!base || canon(data) !== canon(base)) {
        const { error } = await sb.from("flp_customers").insert({ id, data, version: 1 });
        if (error) { if (error.code === "23505") return conflict(id, "Kundenprofil"); throw new Error("Speichern fehlgeschlagen: " + error.message); }
        snap.v = 1; snap.data = data;
      }
    } else if (canon(data) !== canon(snap.data)) {
      const { data: rows, error } = await sb.from("flp_customers").update({ data, version: snap.v + 1 }).eq("id", id).eq("version", snap.v).select("version");
      if (error) throw new Error("Speichern fehlgeschlagen: " + error.message);
      if (!rows.length) return conflict(id, "Kundenprofil");
      snap.v = rows[0].version; snap.data = data;
    }

    // 3. Inhaltsseiten (nur geänderte)
    snap.pages = snap.pages || {};
    for (const [t, p] of Object.entries(pages)) {
      const r = snap.pages[t];
      if (r && r.html === p.html) continue;
      if (!r) {
        const { error } = await sb.from("flp_pages").insert({ customer_id: id, tile_id: t, html: p.html, version: 1 });
        if (error) { if (error.code === "23505") return conflict(id, "Seite „" + t + "“"); throw new Error("Seite speichern fehlgeschlagen: " + error.message); }
        snap.pages[t] = { html: p.html, v: 1, updated: p.updated };
      } else {
        const { data: rows, error } = await sb.from("flp_pages").update({ html: p.html, version: r.v + 1 }).eq("customer_id", id).eq("tile_id", t).eq("version", r.v).select("version");
        if (error) throw new Error("Seite speichern fehlgeschlagen: " + error.message);
        if (!rows.length) return conflict(id, "Seite „" + t + "“");
        snap.pages[t] = { html: p.html, v: rows[0].version, updated: p.updated };
      }
    }
    for (const t of Object.keys(snap.pages)) {
      if (pages[t]) continue;
      const { error } = await sb.from("flp_pages").delete().eq("customer_id", id).eq("tile_id", t);
      if (error) throw new Error("Seite löschen fehlgeschlagen: " + error.message);
      delete snap.pages[t];
    }

    write(REMOTE_KEY(id), snap);
    localStorage.removeItem(PENDING_KEY(id));
    lastSync = new Date();
    chip(pendingIds().length ? "pending" : "ok");
  }

  function conflict(id, what) {
    chip("error");
    if (inConflict.has(id)) return;
    inConflict.add(id);
    dialog({
      title: "Gleichzeitige Änderung",
      html: `<p>${esc(what)} wurde inzwischen von jemand anderem im Team-Speicher geändert.</p>
        <p><b>Team-Stand laden</b> verwirft deine letzte Änderung.<br><b>Meine Version speichern</b> überschreibt die Änderung der anderen Person.</p>`,
      buttons: [
        { text: "Team-Stand laden", onPress: async () => { inConflict.delete(id); localStorage.removeItem(PENDING_KEY(id)); await pull({ silent: true }); location.reload(); } },
        { text: "Meine Version speichern", onPress: async () => { await refreshVersions(id); inConflict.delete(id); push(id); } }
      ]
    });
  }
  // Versionsnummern auf den Serverstand setzen (Inhalte im Snapshot bleiben), damit ein erneuter Push überschreibt
  async function refreshVersions(id) {
    const snap = read(REMOTE_KEY(id), null) || { v: null, data: null, pages: {} };
    const [{ data: c }, { data: ps }] = await Promise.all([
      sb.from("flp_customers").select("version,data").eq("id", id),
      sb.from("flp_pages").select("tile_id,version,html").eq("customer_id", id)
    ]);
    if (c?.length) { snap.v = c[0].version; if (snap.data == null) snap.data = {}; } else { snap.v = null; }
    snap.pages = snap.pages || {};
    (ps || []).forEach((p) => { snap.pages[p.tile_id] = { ...(snap.pages[p.tile_id] || { html: null }), v: p.version }; });
    Object.keys(snap.pages).forEach((t) => { if (!(ps || []).some((p) => p.tile_id === t)) delete snap.pages[t]; });
    write(REMOTE_KEY(id), snap);
  }

  async function deleteCustomer(id) {
    if (!session || !isEditor) { askLogin("Zum Löschen im Team-Speicher bitte anmelden."); return; }
    await sb.from("flp_pages").delete().eq("customer_id", id);
    const { error } = await sb.from("flp_customers").delete().eq("id", id);
    if (error) toast("Löschen fehlgeschlagen: " + error.message);
    localStorage.removeItem(REMOTE_KEY(id)); localStorage.removeItem(PENDING_KEY(id));
  }

  /* ---------- Anmeldung ---------- */
  async function refreshAuth(s) {
    session = s || null;
    isEditor = false;
    if (session) { const { data } = await sb.rpc("flp_is_editor"); isEditor = data === true; }
  }

  function askLogin(reason) {
    if (loginOpen) return; loginOpen = true;
    const redirect = location.protocol.startsWith("http") ? location.origin + location.pathname + location.search : undefined;
    const close = dialog({
      title: "Anmelden – Team-Speicher",
      html: `${reason ? `<p>${esc(reason)}</p>` : ""}
        <div data-step="1"><div class="field"><label>E-Mail-Adresse</label><input class="input" style="width:100%" type="email" name="email" autocomplete="email"></div>
          <p style="color:var(--text-muted);font-size:.8125rem">Du erhältst eine E-Mail mit Anmelde-Link. Nur freigegebene Adressen können bearbeiten.</p></div>
        <div data-step="2" hidden><div class="strip strip--info">${icon("mail")}<span>E-Mail wurde gesendet. Den Link darin öffnen – oder, falls die E-Mail einen Code enthält, ihn hier eingeben.</span></div>
          <div class="field" style="margin-top:1rem"><label>Code (optional)</label><input class="input" style="width:100%" name="code" inputmode="numeric" autocomplete="one-time-code"></div></div>
        <div class="field-error" data-err hidden></div>`,
      buttons: [
        { text: "Weiter", onPress: (el) => { step(el); return false; } },
        { text: "Abbrechen", onPress: () => { loginOpen = false; } }
      ]
    });
    async function step(el) {
      const err = el.querySelector("[data-err]"); err.hidden = true;
      const fail = (m) => { err.textContent = m; err.hidden = false; };
      const email = el.querySelector('[name="email"]').value.trim().toLowerCase();
      if (!el.querySelector('[data-step="2"]').hidden) {
        const code = el.querySelector('[name="code"]').value.trim();
        if (!code) return fail("Bitte den Link in der E-Mail öffnen oder den Code eingeben.");
        const { error } = await sb.auth.verifyOtp({ email, token: code, type: "email" });
        if (error) return fail("Code ungültig oder abgelaufen.");
        loginOpen = false; close(); return;
      }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Bitte eine gültige E-Mail-Adresse eingeben.");
      const { data: ok, error: e1 } = await sb.rpc("flp_can_sign_in", { p_email: email });
      if (e1) return fail("Team-Speicher nicht erreichbar.");
      if (!ok) return fail("Diese E-Mail-Adresse ist für das Bearbeiten nicht freigegeben.");
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, shouldCreateUser: true } });
      if (error) return fail("E-Mail konnte nicht gesendet werden: " + error.message);
      el.querySelector('[data-step="1"]').hidden = true;
      el.querySelector('[data-step="2"]').hidden = false;
      el.querySelector(".dialog__foot .btn--emph").textContent = "Mit Code anmelden";
    }
  }

  /* ---------- Menü in der Kopfleiste ---------- */
  function openMenu(anchor) {
    let pop = document.getElementById("flp-storagemenu");
    if (pop) { pop.remove(); return; }
    const c = FLP.customer();
    const team = FLP.storageMode() === "team";
    const draft = FLP.localDraft(c.id);
    pop = document.createElement("div");
    pop.id = "flp-storagemenu"; pop.className = "popover open storage-menu";
    pop.innerHTML = `
      <div class="menu-label">Speicherort für Änderungen</div>
      <button class="menu-item ${team ? "selected" : ""}" data-m="team">${icon(team ? "check" : "cloud")}<span>Team-Speicher<small>Für alle sichtbar, die das Launchpad öffnen</small></span></button>
      <button class="menu-item ${team ? "" : "selected"}" data-m="local">${icon(team ? "hard-drive" : "check")}<span>Nur dieser Browser<small>Privater Entwurf, später veröffentlichbar</small></span></button>
      <div style="border-top:1px solid var(--border-light);margin:.25rem 0"></div>
      ${draft ? `<button class="menu-item" data-m="publish">${icon("cloud-upload")}<span>Entwurf veröffentlichen<small>Browser-Entwurf von „${esc(c.name)}“ in den Team-Speicher übernehmen</small></span></button>` : ""}
      ${session
        ? `<div class="menu-label">Angemeldet als ${esc(session.user.email)}${isEditor ? "" : " – keine Schreibrechte"}</div>
           ${isEditor ? `<button class="menu-item" data-m="members">${icon("users")}<span>Team verwalten<small>Bearbeiter per E-Mail hinzufügen oder entfernen</small></span></button>` : ""}
           <button class="menu-item" data-m="logout">${icon("log-out")}Abmelden</button>`
        : `<button class="menu-item" data-m="login">${icon("log-in")}<span>Anmelden<small>Zum Bearbeiten des Team-Speichers</small></span></button>`}
      <div class="storage-menu__status">${pendingIds().length ? `${pendingIds().length} Kundenprofil(e) mit noch nicht übertragenen Änderungen` : lastSync ? `Synchronisiert ${lastSync.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}` : "Noch nicht synchronisiert"}</div>`;
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.top = r.bottom + 6 + "px";
    pop.style.right = Math.max(8, window.innerWidth - r.right) + "px";
    pop.addEventListener("click", async (e) => {
      const m = e.target.closest("[data-m]")?.dataset.m; if (!m) return;
      pop.remove();
      if (m === "team" && !(team && FLP.modeChosen())) { FLP.setStorageMode("team"); location.reload(); }
      if (m === "local" && (team || !FLP.modeChosen())) {
        FLP.setStorageMode("local");
        // ohne vorhandenen Entwurf mit dem aktuellen Team-Stand beginnen
        FLP.customerIds().forEach((id) => { if (!FLP.localDraft(id) && localStorage.getItem(TEAM_KEY(id))) localStorage.setItem("flp.custom." + id, localStorage.getItem(TEAM_KEY(id))); });
        location.reload();
      }
      if (m === "publish") publishDraft(c.id);
      if (m === "login") askLogin();
      if (m === "members") openTeamDialog();
      if (m === "logout") { await sb.auth.signOut(); toast("Abgemeldet"); }
    });
    setTimeout(() => document.addEventListener("click", function h(ev) { if (!pop.contains(ev.target) && !anchor.contains(ev.target)) { pop.remove(); document.removeEventListener("click", h); } }), 0);
  }

  /* ---------- Team verwalten ---------- */
  function openTeamDialog() {
    if (!session || !isEditor) { askLogin("Zum Verwalten des Teams bitte anmelden."); return; }
    const me = session.user.email.toLowerCase();
    const appUrl = location.protocol.startsWith("http") ? location.origin + location.pathname.replace(/apps\/.*$/, "") : "";
    dialog({
      title: "Team verwalten",
      wide: true,
      html: `
        <p style="margin-top:0">Personen im Team dürfen Kacheln, Kundenprofile und Inhaltsseiten im Team-Speicher bearbeiten.
          Lesen kann jeder, der das Launchpad öffnet.</p>
        <form class="team-add" onsubmit="return false">
          <input class="input" type="email" name="email" placeholder="vorname.nachname@firma.de" autocomplete="off" aria-label="E-Mail-Adresse">
          <label class="check"><input type="checkbox" name="invite" checked> Einladung per E-Mail senden</label>
          <button class="btn btn--emph" data-t="add">${icon("plus")} Hinzufügen</button>
        </form>
        <div class="field-error" data-err hidden></div>
        <div class="table-wrap" style="margin-top:1rem"><table class="table">
          <thead><tr><th>E-Mail</th><th>Hinzugefügt</th><th></th></tr></thead>
          <tbody data-list><tr><td colspan="3" style="color:var(--text-muted)">Wird geladen …</td></tr></tbody>
        </table></div>
        <p style="color:var(--text-muted);font-size:.8125rem">Die Einladung ist eine Anmelde-E-Mail mit Link zum Launchpad${appUrl ? ` (${esc(appUrl)})` : ""}.
          Der kostenlose E-Mail-Versand von Supabase erlaubt nur wenige E-Mails pro Stunde – alternativ den Link selbst weitergeben;
          die Person meldet sich dann über „Team → Anmelden“ an.</p>`,
      onOpen: (el) => {
        const list = el.querySelector("[data-list]");
        const err = el.querySelector("[data-err]");
        const fail = (m) => { err.textContent = m; err.hidden = !m; };
        async function load() {
          const { data, error } = await sb.rpc("flp_list_editors");
          if (error) { list.innerHTML = `<tr><td colspan="3">${esc(error.message)}</td></tr>`; return; }
          list.innerHTML = data.map((r) => `
            <tr style="cursor:default"><td><b>${esc(r.email)}</b>${r.email === me ? ' <span class="tag tag--info">Du</span>' : ""}</td>
              <td>${new Date(r.added_at).toLocaleDateString("de-DE")}${r.added_by ? `<span class="table__sub">von ${esc(r.added_by)}</span>` : ""}</td>
              <td style="text-align:right;white-space:nowrap">
                <button class="btn btn--ghost" data-t="invite" data-e="${esc(r.email)}" title="Anmelde-E-Mail senden">${icon("mail")}</button>
                ${r.email === me ? "" : `<button class="btn btn--ghost" data-t="remove" data-e="${esc(r.email)}" title="Aus dem Team entfernen">${icon("trash-2")}</button>`}
              </td></tr>`).join("");
        }
        async function invite(email) {
          const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: appUrl ? appUrl + "index.html" : undefined, shouldCreateUser: true } });
          if (error) { fail("Einladung konnte nicht gesendet werden: " + error.message); return false; }
          toast("Einladung an " + email + " gesendet"); return true;
        }
        el.addEventListener("click", async (e) => {
          const b = e.target.closest("[data-t]"); if (!b) return;
          fail("");
          if (b.dataset.t === "add") {
            const inp = el.querySelector('[name="email"]');
            const email = inp.value.trim().toLowerCase();
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { fail("Bitte eine gültige E-Mail-Adresse eingeben."); inp.focus(); return; }
            b.disabled = true;
            const { error } = await sb.rpc("flp_add_editor", { p_email: email });
            b.disabled = false;
            if (error) { fail(error.message); return; }
            inp.value = "";
            toast(email + " zum Team hinzugefügt");
            if (el.querySelector('[name="invite"]').checked) await invite(email);
            load();
          }
          if (b.dataset.t === "invite") { b.disabled = true; await invite(b.dataset.e); b.disabled = false; }
          if (b.dataset.t === "remove") {
            if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.innerHTML = "Wirklich entfernen?"; b.classList.add("btn--reject"); return; }
            const { error } = await sb.rpc("flp_remove_editor", { p_email: b.dataset.e });
            if (error) { fail(error.message); return; }
            toast(b.dataset.e + " entfernt"); load();
          }
        });
        el.querySelector('[name="email"]').addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); el.querySelector('[data-t="add"]').click(); } });
        load();
      },
      buttons: [{ text: "Schließen" }]
    });
  }

  function publishDraft(id) {
    if (!session || !isEditor) { askLogin("Zum Veröffentlichen bitte anmelden."); return; }
    const draft = FLP.localDraft(id);
    dialog({
      title: "Entwurf veröffentlichen",
      html: `<p>Der Browser-Entwurf ersetzt den Stand im Team-Speicher für <b>${esc(draft.name)}</b> (Kacheln, Kunde & System, Inhaltsseiten). Bilder werden hochgeladen.</p>`,
      buttons: [{ text: "Veröffentlichen", onPress: async () => {
        await refreshVersions(id);
        FLP.setStorageMode("team");
        FLP.saveTeamCache(id, draft, true);
        await chain;
        if (!localStorage.getItem(PENDING_KEY(id))) { localStorage.removeItem("flp.custom." + id); toast("Entwurf veröffentlicht"); setTimeout(() => location.reload(), 800); }
      } }, { text: "Abbrechen" }]
    });
  }

  /* ---------- Start ---------- */
  FLP.team = { push, pull, openMenu, openTeamDialog, deleteCustomer, askLogin, uploadDataUrl, client: sb, get session() { return session; }, get isEditor() { return isEditor; } };

  sb.auth.onAuthStateChange((event, s) => {
    setTimeout(async () => {
      await refreshAuth(s);
      if (event === "SIGNED_IN") { toast(isEditor ? "Angemeldet – Änderungen werden im Team-Speicher gespeichert" : "Angemeldet, aber ohne Schreibrechte"); loginOpen = false; document.querySelector(".dialog-backdrop")?.remove(); }
      if (session && isEditor) pendingIds().forEach(push);
    }, 0);
  });

  (async () => {
    const { data } = await sb.auth.getSession();
    await refreshAuth(data.session);
    if (session && isEditor) { pendingIds().forEach(push); await chain; }
    await pull();
    let last = Date.now();
    const again = () => { if (document.visibilityState === "visible" && Date.now() - last > 15000) { last = Date.now(); pull({ silent: true }); } };
    document.addEventListener("visibilitychange", again);
    setInterval(again, 60000);
  })();
})();
