/*
 * Light-Editor für Inhaltsseiten (Text, Bilder, Tabellen, Hinweise).
 * - Einfügen per Copy & Paste (Word, Web, PowerPoint, Screenshots)
 * - Bilder werden verkleinert und als Data-URL in der Seite gespeichert
 * - Alles wird beim Einfügen und beim Anzeigen bereinigt (keine Skripte, keine Fremd-Styles)
 *
 *   const ed = FLP_EDITOR.create(containerEl, html, { onChange });
 *   ed.getHTML();  ed.isDirty();  ed.destroy();
 *   FLP_EDITOR.sanitize(html)  -> sicheres HTML zum Anzeigen
 */
(function () {
  const { icon, esc } = FLP;

  /* ---------- Bereinigung ---------- */
  const DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "META", "LINK", "TITLE", "HEAD", "SVG", "MATH", "FORM", "INPUT", "BUTTON", "SELECT", "TEXTAREA", "VIDEO", "AUDIO", "CANVAS", "TEMPLATE", "NOSCRIPT", "XML"]);
  const MAP = { B: "STRONG", I: "EM", DIV: "P", H4: "H3", H5: "H3", H6: "H3", TH: "TH", SECTION: "P", ARTICLE: "P", HEADER: "P", FOOTER: "P" };
  const ALLOWED = new Set(["P", "BR", "H1", "H2", "H3", "STRONG", "EM", "U", "S", "A", "UL", "OL", "LI", "BLOCKQUOTE", "HR", "IMG", "FIGURE", "FIGCAPTION", "TABLE", "THEAD", "TBODY", "TR", "TD", "TH", "ASIDE", "CODE", "PRE", "SUB", "SUP"]);
  const CLASSES = { ASIDE: ["note", "note--info", "note--ai", "note--critical"], IMG: ["img--s", "img--m", "img--l"] };

  const safeUrl = (u, img) => {
    u = (u || "").trim();
    if (img && /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(u)) return u;
    if (/^https?:\/\//i.test(u)) return u;
    if (!img && /^(mailto:|#)/i.test(u)) return u;
    // relativ, z. B. assets/… (Bilder nur mit Bild-Dateiendung)
    if (!u.startsWith("//") && (img ? /^[\w./-]+\.(png|jpe?g|gif|webp|svg)$/i : /^[\w./?=&#-]+$/).test(u)) return u;
    return null;
  };

  function cleanNode(node, doc) {
    [...node.childNodes].forEach((ch) => {
      if (ch.nodeType === 8) { ch.remove(); return; }            // Kommentare
      if (ch.nodeType !== 1) return;                             // Text behalten
      let tag = ch.tagName.toUpperCase().replace(/^O:/, "XML");
      if (DROP.has(tag) || tag.includes(":")) { ch.remove(); return; }
      cleanNode(ch, doc);
      // fett/kursiv aus Inline-Styles (Google Docs, Word) übernehmen
      const st = (ch.getAttribute("style") || "").toLowerCase();
      if (tag === "SPAN" && /font-weight:\s*(bold|[6-9]00)/.test(st)) tag = "STRONG";
      else if (tag === "SPAN" && /font-style:\s*italic/.test(st)) tag = "EM";
      tag = MAP[tag] || tag;
      if (!ALLOWED.has(tag)) { ch.replaceWith(...ch.childNodes); return; } // auspacken
      const el = doc.createElement(tag);
      if (tag === "A") { const h = safeUrl(ch.getAttribute("href")); if (!h) { ch.replaceWith(...ch.childNodes); return; } el.setAttribute("href", h); el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener"); }
      if (tag === "IMG") { const s = safeUrl(ch.getAttribute("src"), true); if (!s) { ch.remove(); return; } el.setAttribute("src", s); if (ch.getAttribute("alt")) el.setAttribute("alt", ch.getAttribute("alt")); }
      if (tag === "TD" || tag === "TH") ["colspan", "rowspan"].forEach((a) => { const v = parseInt(ch.getAttribute(a), 10); if (v > 1 && v < 50) el.setAttribute(a, v); });
      (CLASSES[tag] ? (ch.getAttribute("class") || "").split(/\s+/).filter((c) => CLASSES[tag].includes(c)) : []).forEach((c) => el.classList.add(c));
      el.append(...ch.childNodes);
      ch.replaceWith(el);
    });
  }

  function sanitize(html) {
    const doc = new DOMParser().parseFromString(`<body>${html || ""}</body>`, "text/html");
    cleanNode(doc.body, doc);
    // leere Absätze aus Word-Einfügungen reduzieren
    doc.body.querySelectorAll("p").forEach((p) => { if (!p.textContent.trim() && !p.querySelector("img,br")) p.remove(); });
    // leere Absätze am Ende entfernen
    let last = doc.body.lastElementChild;
    while (last && last.tagName === "P" && !last.textContent.trim() && !last.querySelector("img")) { last.remove(); last = doc.body.lastElementChild; }
    return doc.body.innerHTML;
  }

  /* ---------- Bilder ---------- */
  const MAX_PX = 1600;
  function compressImage(blobOrUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = typeof blobOrUrl === "string" ? blobOrUrl : URL.createObjectURL(blobOrUrl);
      img.onload = () => {
        const scale = Math.min(1, MAX_PX / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
        const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
        const ctx = cv.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        // Transparenz erkennen -> PNG behalten, sonst JPEG (deutlich kleiner)
        let transparent = false;
        try { const d = ctx.getImageData(0, 0, w, h).data; for (let i = 3; i < d.length; i += 4 * 16) if (d[i] < 250) { transparent = true; break; } } catch { /* ignorieren */ }
        let out;
        if (transparent) out = cv.toDataURL("image/png");
        else {
          const cv2 = document.createElement("canvas"); cv2.width = w; cv2.height = h;
          const c2 = cv2.getContext("2d"); c2.fillStyle = "#fff"; c2.fillRect(0, 0, w, h); c2.drawImage(cv, 0, 0);
          out = cv2.toDataURL("image/jpeg", 0.85);
        }
        if (typeof blobOrUrl !== "string") URL.revokeObjectURL(url);
        resolve(out);
      };
      img.onerror = () => reject(new Error("Bild konnte nicht gelesen werden"));
      img.src = url;
    });
  }
  const kb = (s) => Math.round(s.length * 0.75 / 1024);

  /* ---------- Editor ---------- */
  function create(container, html, { onChange } = {}) {
    container.innerHTML = `
      <div class="rte">
        <div class="rte__toolbar" role="toolbar" aria-label="Formatierung">
          <select class="select rte__block" title="Absatzformat">
            <option value="p">Text</option><option value="h1">Überschrift 1</option><option value="h2">Überschrift 2</option>
            <option value="h3">Überschrift 3</option><option value="blockquote">Zitat</option>
          </select>
          <span class="rte__sep"></span>
          ${btn("bold", "bold", "Fett (Strg+B)")}${btn("italic", "italic", "Kursiv (Strg+I)")}${btn("underline", "underline", "Unterstrichen (Strg+U)")}
          <span class="rte__sep"></span>
          ${btn("ul", "list", "Aufzählung")}${btn("ol", "list-ordered", "Nummerierte Liste")}
          <span class="rte__sep"></span>
          ${btn("link", "link", "Link")}${btn("image", "image", "Bild einfügen")}${btn("table", "table", "Tabelle einfügen")}
          ${btn("note", "info", "Hinweisbox")}${btn("hr", "minus", "Trennlinie")}
          <span class="rte__sep"></span>
          <span class="rte__imgtools" hidden>
            ${btn("img-s", "image-s", "Bild klein")}${btn("img-m", "image-m", "Bild mittel")}${btn("img-l", "image-l", "Bild volle Breite")}${btn("img-del", "trash-2", "Bild entfernen")}
            <span class="rte__sep"></span>
          </span>
          ${btn("clear", "remove-formatting", "Formatierung entfernen")}${btn("undo", "undo-2", "Rückgängig (Strg+Z)")}${btn("redo", "redo-2", "Wiederholen (Strg+Y)")}
        </div>
        <div class="rte__area richtext" contenteditable="true" spellcheck="true" data-placeholder="Inhalt hier eingeben oder per Copy & Paste einfügen (Text, Bilder, Tabellen) …"></div>
        <div class="rte__status"></div>
      </div>`;
    function btn(cmd, ic, title) {
      const labels = { "image-s": "S", "image-m": "M", "image-l": "L" };
      return `<button type="button" class="btn-icon" data-cmd="${cmd}" title="${esc(title)}" aria-label="${esc(title)}">${labels[ic] ? `<b style="font-size:.75rem">${labels[ic]}</b>` : icon(ic)}</button>`;
    }

    const area = container.querySelector(".rte__area");
    const toolbar = container.querySelector(".rte__toolbar");
    const blockSel = container.querySelector(".rte__block");
    const imgTools = container.querySelector(".rte__imgtools");
    const status = container.querySelector(".rte__status");
    area.innerHTML = sanitize(html);
    const initial = area.innerHTML;
    let selectedImg = null;
    document.execCommand("defaultParagraphSeparator", false, "p");

    const changed = () => { updateStatus(); onChange && onChange(); };
    function updateStatus() {
      const imgs = area.querySelectorAll("img");
      const size = area.innerHTML.length;
      status.textContent = `${imgs.length} Bild(er) · ca. ${Math.max(1, Math.round(size / 1024))} KB · Bilder werden automatisch verkleinert`;
    }
    const exec = (c, v = null) => { area.focus(); document.execCommand(c, false, v); changed(); };
    const insertHTML = (h) => exec("insertHTML", h);
    // Block (Hinweis, Tabelle, Linie) hinter dem aktuellen Absatz einfügen; Inhalt mit data-focus markieren.
    // (execCommand("insertHTML") würde Blöcke in den laufenden Absatz verschmelzen.)
    function insertBlock(h) {
      area.focus();
      const sel = window.getSelection();
      let node = sel.rangeCount && area.contains(sel.anchorNode) ? sel.anchorNode : area.lastChild;
      while (node && node.parentNode !== area) node = node.parentNode;
      const tpl = document.createElement("template"); tpl.innerHTML = h;
      const nodes = [...tpl.content.childNodes];
      if (node && node.nodeName === "P" && !node.textContent.trim() && !node.querySelector("img")) node.replaceWith(...nodes);
      else if (node) node.after(...nodes);
      else area.append(...nodes);
      const el = area.querySelector("[data-focus]");
      const r = document.createRange();
      if (el) { el.removeAttribute("data-focus"); r.selectNodeContents(el); }
      else { r.selectNodeContents(nodes[nodes.length - 1]); r.collapse(true); }
      sel.removeAllRanges(); sel.addRange(r);
      changed();
    }

    async function insertImages(files) {
      const imgs = [...files].filter((f) => f.type.startsWith("image/"));
      for (const f of imgs) {
        try { const src = await compressImage(f); insertHTML(`<img src="${src}" alt="${esc(f.name || "Bild")}" class="img--l">`); FLP.toast(`Bild eingefügt (${kb(src)} KB)`); }
        catch (e) { FLP.toast(e.message); }
      }
    }
    // große eingefügte Data-URL-Bilder nachträglich verkleinern
    async function shrinkInlineImages() {
      for (const img of area.querySelectorAll('img[src^="data:"]')) {
        if (img.dataset.ok || img.src.length < 300 * 1024) { img.dataset.ok = 1; continue; }
        try { img.src = await compressImage(img.src); } catch { /* belassen */ }
        img.dataset.ok = 1;
      }
      area.querySelectorAll("img[data-ok]").forEach((i) => i.removeAttribute("data-ok"));
      changed();
    }

    function selectImg(img) {
      area.querySelectorAll("img.is-selected").forEach((i) => i.classList.remove("is-selected"));
      selectedImg = img; imgTools.hidden = !img;
      if (img) img.classList.add("is-selected");
    }

    toolbar.addEventListener("mousedown", (e) => { if (e.target.closest("[data-cmd]")) e.preventDefault(); }); // Auswahl behalten
    toolbar.addEventListener("click", (e) => {
      const cmd = e.target.closest("[data-cmd]")?.dataset.cmd; if (!cmd) return;
      switch (cmd) {
        case "bold": case "italic": case "underline": case "undo": case "redo": exec(cmd); break;
        case "ul": exec("insertUnorderedList"); break;
        case "ol": exec("insertOrderedList"); break;
        case "hr": insertBlock("<hr><p><br></p>"); break;
        case "clear": exec("removeFormat"); exec("unlink"); break;
        case "note": insertBlock(`<aside class="note note--info"><p data-focus>Hinweis …</p></aside><p><br></p>`); break;
        case "table": insertBlock(`<table><thead><tr><th data-focus>Spalte 1</th><th>Spalte 2</th><th>Spalte 3</th></tr></thead><tbody>${"<tr><td><br></td><td><br></td><td><br></td></tr>".repeat(2)}</tbody></table><p><br></p>`); break;
        case "link": {
          const sel = window.getSelection(); const range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
          FLP.dialog({
            title: "Link einfügen",
            html: `<div class="field"><label>Adresse</label><input class="input" style="width:100%" name="u" placeholder="https://…"></div>`,
            buttons: [{ text: "Einfügen", onPress: (el) => {
              const u = safeUrl(el.querySelector("input").value);
              if (!u) return false;
              area.focus(); if (range) { sel.removeAllRanges(); sel.addRange(range); }
              if (range && !range.collapsed) exec("createLink", u); else insertHTML(`<a href="${esc(u)}">${esc(u)}</a>`);
            } }, { text: "Abbrechen" }]
          });
          break;
        }
        case "image": {
          const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.multiple = true;
          const sel = window.getSelection(); const range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
          inp.onchange = () => { area.focus(); if (range) { sel.removeAllRanges(); sel.addRange(range); } insertImages(inp.files); };
          inp.click(); break;
        }
        case "img-s": case "img-m": case "img-l":
          if (selectedImg) { selectedImg.classList.remove("img--s", "img--m", "img--l"); selectedImg.classList.add(cmd.replace("img-", "img--")); changed(); } break;
        case "img-del": if (selectedImg) { selectedImg.remove(); selectImg(null); changed(); } break;
      }
    });
    blockSel.addEventListener("change", () => { exec("formatBlock", "<" + blockSel.value + ">"); });

    area.addEventListener("input", changed);
    area.addEventListener("click", (e) => selectImg(e.target.tagName === "IMG" ? e.target : null));
    area.addEventListener("keydown", (e) => {
      if (selectedImg && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); selectedImg.remove(); selectImg(null); changed(); return; }
      // Tab in Tabellen: nächste/vorige Zelle, am Ende neue Zeile
      const cell = e.key === "Tab" && window.getSelection().anchorNode?.parentElement?.closest("td,th");
      if (cell && area.contains(cell)) {
        e.preventDefault();
        const cells = [...cell.closest("table").querySelectorAll("th,td")];
        let next = cells[cells.indexOf(cell) + (e.shiftKey ? -1 : 1)];
        if (!next && !e.shiftKey) {
          const row = cell.closest("tr"), tr = document.createElement("tr");
          tr.innerHTML = "<td><br></td>".repeat(row.children.length);
          (cell.closest("tbody") || cell.closest("table")).appendChild(tr); next = tr.firstChild; changed();
        }
        if (next) { const r = document.createRange(); r.selectNodeContents(next); const sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(r); }
      }
    });
    document.addEventListener("selectionchange", function onSel() {
      if (!document.body.contains(area)) { document.removeEventListener("selectionchange", onSel); return; }
      const v = (document.queryCommandValue("formatBlock") || "p").toLowerCase().replace(/[<>]/g, "");
      if (area.contains(window.getSelection().anchorNode)) blockSel.value = ["h1", "h2", "h3", "blockquote"].includes(v) ? v : "p";
    });

    area.addEventListener("paste", (e) => {
      const cd = e.clipboardData; if (!cd) return;
      const files = [...cd.files].filter((f) => f.type.startsWith("image/"));
      const html = cd.getData("text/html");
      e.preventDefault();
      if (html) { insertHTML(sanitize(html)); shrinkInlineImages(); }
      else if (files.length) insertImages(files);
      else {
        const text = cd.getData("text/plain");
        insertHTML(text.split(/\r?\n\r?\n/).map((p) => `<p>${esc(p).replace(/\r?\n/g, "<br>")}</p>`).join(""));
      }
    });
    area.addEventListener("dragover", (e) => { if ([...e.dataTransfer.types].includes("Files")) e.preventDefault(); });
    area.addEventListener("drop", (e) => {
      const files = [...(e.dataTransfer?.files || [])];
      if (!files.length) return;
      e.preventDefault();
      const pos = document.caretRangeFromPoint?.(e.clientX, e.clientY);
      if (pos) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(pos); }
      insertImages(files);
    });

    updateStatus();
    return {
      getHTML: () => { selectImg(null); return sanitize(area.innerHTML); },
      isDirty: () => area.innerHTML.replace(/ class="is-selected"| is-selected/g, "") !== initial,
      focus: () => area.focus()
    };
  }

  window.FLP_EDITOR = { create, sanitize, compressImage };
})();
