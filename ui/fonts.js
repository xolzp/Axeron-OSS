(() => {
  const key = "axeron.ui.font";
  const builtins = new Map([["system", ""], ["inter", "Inter"], ["manrope", "Manrope"],
    ["lora", "Lora"], ["mono", "JetBrains Mono"]]);
  const root = document.documentElement;
  const byId = id => document.getElementById(id);
  const select = byId("uiFont");
  const sites = byId("siteFont");
  const siteKey = "axeron.ui.siteFont";
  let db, face, current = "system", revision = 0;

  function database() {
    return db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open("AxeronFonts", 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore("names");
        req.result.createObjectStore("files");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function transaction(stores, mode, run) {
    const connection = await database();
    return new Promise((resolve, reject) => {
      const tx = connection.transaction(stores, mode);
      const request = run(...stores.map(name => tx.objectStore(name)));
      tx.oncomplete = () => resolve(request?.result);
      tx.onabort = () => reject(tx.error);
    });
  }

  async function apply(id, loaded) {
    const token = ++revision;
    let family = builtins.get(id);
    if (family === undefined) {
      if (!loaded) {
        const bytes = await transaction(["files"], "readonly", files => files.get(id));
        if (!bytes) throw Error("Missing font");
        loaded = await new FontFace("Axeron Custom", bytes).load();
      }
      family = "Axeron Custom";
    } else if (family) family += " Variable";
    if (token !== revision) return;
    if (face) document.fonts.delete(face);
    face = loaded;
    if (face) document.fonts.add(face);
    if (family) root.style.setProperty("--ax-font", '"' + family + '", "Segoe UI", sans-serif');
    else root.style.removeProperty("--ax-font");
    current = id;
    if (sites?.checked) await updateSites();
  }

  async function updateSites() {
    const value = !sites.checked ? null : builtins.has(current) ? current :
      await transaction(["files"], "readonly", files => files.get(current));
    window.browserX.send("siteFont", value ?? null);
  }

  const sizeKey = "axeron.ui.fontSize";
  const pageKey = "axeron.ui.pageTextSize";
  const slider = byId("uiTextSize"), pageSize = byId("pageTextSize");
  function renderSize(value) {
    const percent = Number.isInteger(value) && value >= 85 && value <= 130 && value % 5 === 0 ? value : 100;
    root.style.fontSize = percent + "%";
    if (!slider) return;
    slider.value = String(percent);
    slider.setAttribute("aria-valuetext", percent + "%");
    byId("uiTextValue").textContent = percent + "%";
    byId("uiTextReset").disabled = percent === 100;
  }
  renderSize(Number(localStorage.getItem(sizeKey)));
  if (slider) {
    slider.oninput = () => renderSize(slider.valueAsNumber);
    slider.onchange = () => localStorage.setItem(sizeKey, slider.value);
    byId("uiTextReset").onclick = () => {
      renderSize(100);
      localStorage.removeItem(sizeKey);
    };
    pageSize.add(new Option(tr("Як на сайті"), "0"));
    for (let px = 12; px <= 24; px++) pageSize.add(new Option(px + " px", String(px)));
    const savedSize = Number(localStorage.getItem(pageKey));
    if (Number.isInteger(savedSize) && savedSize >= 12 && savedSize <= 24) {
      pageSize.value = String(savedSize);
      window.browserX.send("pageTextSize", savedSize);
    }
    pageSize.onchange = () => {
      localStorage.setItem(pageKey, pageSize.value);
      window.browserX.send("pageTextSize", Number(pageSize.value));
    };
  } else {
    window.addEventListener("storage", e => {
      if (!e.key || e.key === sizeKey) renderSize(Number(e.newValue));
    });
  }

  const saved = () => localStorage.getItem(key) || "system";
  if (!select) {
    const sync = () => apply(saved()).catch(() => apply("system"));
    window.addEventListener("storage", e => { if (!e.key || e.key === key) sync(); });
    sync();
    return;
  }

  sites.checked = localStorage.getItem(siteKey) === "1";
  sites.onchange = () => perform(async () => {
    await updateSites();
    localStorage.setItem(siteKey, sites.checked ? "1" : "0");
  });
  const add = byId("fontAdd"), remove = byId("fontRemove"), reset = byId("fontReset");
  const input = byId("fontFile"), status = byId("fontStatus");
  for (const [id, name] of builtins) select.add(new Option(name || tr("Системний (Segoe UI)"), id));
  let confirming = false;
  function buttons(busy) {
    sites.disabled = select.disabled = add.disabled = remove.disabled = busy;
    reset.disabled = busy || current === "system";
    select.value = current;
    remove.hidden = builtins.has(current);
    confirming = false;
    remove.textContent = tr("Видалити шрифт");
  }
  async function perform(action) {
    buttons(true);
    status.textContent = "";
    try { await action(); }
    catch { status.textContent = tr("Не вдалося завантажити або зберегти шрифт."); }
    finally { buttons(false); }
  }
  async function choose(id, loaded) {
    await apply(id, loaded);
    localStorage.setItem(key, id);
  }

  select.onchange = () => {
    const id = select.value;
    perform(() => choose(id));
  };
  reset.onclick = () => perform(() => choose("system"));
  add.onclick = () => { buttons(false); input.click(); };
  input.onchange = () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    perform(async () => {
      if (!/\.(ttf|otf|woff2?)$/i.test(file.name) || !file.size || file.size > 16 * 1024 * 1024) {
        status.textContent = tr("Виберіть файл TTF, OTF, WOFF або WOFF2 до 16 МБ.");
        return;
      }
      const bytes = await file.arrayBuffer();
      const hash = await crypto.subtle.digest("SHA-256", bytes);
      const id = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
      const loaded = await new FontFace("Axeron Custom", bytes).load();
      if (![...select.options].some(o => o.value === id)) {
        await transaction(["names", "files"], "readwrite", (names, files) => {
          names.put(file.name, id);
          files.put(bytes, id);
        });
        select.add(new Option(file.name, id));
      }
      await choose(id, loaded);
    });
  };
  remove.onclick = () => {
    if (builtins.has(current)) return;
    if (!confirming) {
      confirming = true;
      remove.textContent = tr("Підтвердити видалення");
      return;
    }
    perform(async () => {
      const id = current, option = select.selectedOptions[0];
      await transaction(["names", "files"], "readwrite", (names, files) => {
        names.delete(id);
        files.delete(id);
      });
      option.remove();
      await choose("system");
    });
  };
  perform(async () => {
    const id = saved();
    if (builtins.has(id)) await apply(id);
    await transaction(["names"], "readonly", names => {
      const request = names.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        select.add(new Option(cursor.value, cursor.key));
        cursor.continue();
      };
    });
    if (!builtins.has(id)) {
      try { await apply(id); }
      catch (error) { await choose("system"); throw error; }
    }
  });
})();
