/* ---------- Aktionen, die von mehreren Stellen ausgelöst werden ---------- */
function removeExercise(sid) {
  snapUndo("Übung entfernt");
  setSwap(sid, ui.w, null);
  save();
  closeSheet();
  render();
  showUndo();
}
function skipExercise(sid) {
  st.skip[ui.w + "|" + ui.d + "|" + sid] = true;
  save();
}
/** Schließt die laufende Einheit ab und zeigt die Abschluss-Karte. */
function finishSession() {
  const s = st.sess[ui.w + "|" + ui.d];
  if (s) {
    pauseEnde(s);
    s.e = new Date().toISOString();
  }
  flush();
  autoSicherung(`Nach dem Training · Woche ${ui.w} · ${DAYS[ui.d].tag}`);
  abgleichPlanen(1500);
}
/** Satzpausen-Leiste ausblenden. */
function timerAus() {
  clearInterval(tInt);
  $("#timer").classList.remove("show");
}
/** Display darf wieder ausgehen – außer es soll immer an bleiben. */
function displayFrei() {
  if (!wl || wachNoetig()) return;
  wl.release();
  wl = null;
}
function afterFinish() {
  timerAus();
  displayFrei();
  showDone(ui.w, ui.d);
}
const FRAGE_BEENDEN = "Training beenden? Nicht abgehakte Sätze werden einfach ausgelassen.";
function toggleHint(key) {
  if (st.hintHide[key]) delete st.hintHide[key];
  else st.hintHide[key] = true;
  save();
  render();
}


/* ==========================================================================
   Aktionstabellen
   Jedes bedienbare Element trägt ein data-Attribut; dessen Name wählt hier die Aktion,
   sein Wert ist das Argument v. Nur hier (und in den Funktionen darüber) wird der Zustand geändert.
   ========================================================================== */

let navY = 0;
function navOffen(an) {
  document.body.classList.toggle("navauf", an);
  navY = scrollY;
}

/** data-act="…": Aktionen ohne Argument. */
const AKTION = {
  /** Kopfzeile antippen: Wochen und Tage erscheinen darunter – bis zur Auswahl, zum nächsten Tipp oder zum Weiterscrollen. */
  navauf() {
    navOffen(!document.body.classList.contains("navauf"));
  },
  pausesheet() {
    const w = currentWeek();
    if (st.comeback[w]) {
      toast("Für Woche " + w + " ist schon etwas eingetragen");
      return;
    }
    openSheet(`${blattKopf(`Pause eintragen`, `Krank, stressig, keine Zeit? Wähle, wie es ab Woche ${w} weitergeht. Assistenzen laufen normal weiter – ein schwächeres erstes Mal zählt nicht als Rückschritt.`)}${pauseOptionen(w)}`);
  },  prioblatt() {
    openPrio();
  },
  onboard() {
    st.onboarded = true;
    save();
    ui.w = currentWeek();
    ui.d = 0;
    render();
    toast("Los geht’s – viel Erfolg!");
  },
  close() {
    closeSheet();
    render();
  },
  addex() {
    openAdd();
  },
  donex() {
    $("#done").classList.remove("show");
  },
  selftest() {
    openSelftest();
  },
  // Sicherung
  export() {
    doExport();
  },
  async syncan() {
    const repo = $("#syncRepo").value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/+$/, ""),
      token = $("#syncToken").value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return toast("Repository bitte als name/repository angeben");
    if (!token) return toast("Bitte den Zugangsschlüssel einfügen");
    const c = { repo, token };
    toast("Verbinde …");
    try {
      await ghRepoPruefen(c);
    } catch (e) {
      return toast(String(e.message || e));
    }
    try {
      localStorage.setItem(KEY_SYNC, JSON.stringify(c));
      localStorage.removeItem(KEY_BASIS);
      localStorage.removeItem(KEY_SYNCINFO);
    } catch (e) {}
    const r = await abgleichen({
      frage: (rn) =>
        ask(`Stand von GitHub übernehmen? Dort liegen ${Object.keys(rn.sess || {}).length} Einheiten. „Abbrechen“ führt beide Stände zusammen – bei Unterschieden gilt dieses Gerät. Dein jetziger Stand wird vorher automatisch gesichert.`),
    });
    render();
    toast(r === "geholt" ? "Verbunden – Stand von GitHub übernommen" : r === "ok" ? "Verbunden – Stand hochgeladen" : r === "offline" ? "Verbunden – Abgleich, sobald Internet da ist" : "Verbunden, aber: " + (syncInfo().fehler || "Fehler"));
  },
  async syncjetzt() {
    const r = await abgleichen();
    toast(r === "geholt" ? "Neuer Stand vom anderen Gerät geholt" : r === "ok" ? "Alles abgeglichen" : r === "offline" ? "Kein Internet – später erneut" : "Abgleich fehlgeschlagen");
    render();
  },
  async syncaus() {
    if (!(await ask("Abgleich auf diesem Gerät beenden? Deine Daten bleiben hier und auf GitHub erhalten, der Schlüssel wird von diesem Gerät entfernt."))) return;
    try {
      [KEY_SYNC, KEY_BASIS, KEY_SYNCINFO].forEach((k) => localStorage.removeItem(k));
    } catch (e) {}
    clearTimeout(syncT);
    render();
    toast("Abgleich beendet");
  },
  neuladen() {
    flush();
    location.reload();
  },
  pannezu() {
    $("#panne")?.remove();
  },
  import() {
    $("#impfile").click();
  },
  csv() {
    doCsv();
  },
  bksnooze() {
    st.backupSnooze = iso(new Date());
    save();
    render();
  },
  async cfgreset() {
    if (!(await ask("Satzzahlen und Supersätze auf den Ausgangsplan zurücksetzen?"))) return;
    st.cfg = {};
    save();
    render();
    toast("Plan zurückgesetzt");
  },
  async reset() {
    if (!(await ask("Wirklich alle Trainingseinträge und Notizen löschen? Startwerte und Körpergewicht bleiben erhalten."))) return;
    autoSicherung("Vor dem Löschen");
    clearTraining();
    st.swaps = {};
    st.swapsBy = { [st.curStudio]: {} };
    save();
    render();
    toast("Trainingsdaten gelöscht");
  },
  // Zyklus
  cycle() {
    openCycle();
  },
  async cyclego() {
    if (await ask("Neuen Zyklus starten? Die Trainingsdaten des aktuellen Zyklus werden archiviert.")) startCycle();
  },
  // Studios und Übungsauswahl
  studionew() {
    addStudio($("#newStudio"), true);
  },
  studiosort() {
    st.studios = studiosNachBesuchen();
    save();
    render();
    toast("Nach Besuchen sortiert");
  },
  studioadd() {
    addStudio($("#newStudio2"), false);
  },
  unhide() {
    const l = locOf(ui.w, ui.d);
    if (l === "home") st.hiddenEx = [];
    else st.hiddenBy[l] = [];
    save();
    reopenPicker();
    toast("Ausgeblendete Übungen wiederhergestellt");
  },
};
function addStudio(inp, anwenden) {
  const n = inp.value.trim();
  if (!n) return;
  const id = "s" + Date.now().toString(36);
  st.studios.push({ id, name: n });
  save();
  if (anwenden) applyStudio(id);
  else render();
}

/** data-sess="…": Trainingszeit der gewählten Einheit. */
const EINHEIT = {
  start() {
    openStartForm();
  },
  async end() {
    const k = ui.w + "|" + ui.d;
    if (!st.sess[k]) return;
    if (!started(ui.w, ui.d)) {
      delete st.sess[k];
      ortLoesen(ui.w, ui.d);
      flush();
      render();
      toast("Training verworfen – keine Sätze erledigt");
      return;
    }
    if (!(await ask(FRAGE_BEENDEN))) return;
    finishSession();
    render();
    afterFinish();
  },
  endnow() {
    finishSession();
    closeSheet();
    render();
    afterFinish();
  },
  async discard() {
    if (!(await ask("Trainingszeit dieser Einheit zurücksetzen? Eingetragene Sätze bleiben erhalten."))) return;
    delete st.sess[ui.w + "|" + ui.d];
    flush();
    render();
    toast("Trainingszeit zurückgesetzt");
  },
  resume() {
    const s = st.sess[ui.w + "|" + ui.d];
    if (s && s.e) {
      // Die Zeit seit dem Beenden war kein Training
      s.p = (s.p || 0) + Math.max(0, Date.now() - new Date(s.e));
      s.e = null;
    }
    save();
    render();
    wake();
  },
  pause() {
    const s = st.sess[ui.w + "|" + ui.d];
    if (!s || s.e) return;
    haptic();
    if (s.ps) {
      pauseEnde(s);
      wake();
    } else {
      s.ps = new Date().toISOString();
      timerAus();
      displayFrei();
    }
    save();
    render();
  },
};


/** Antippen: data-Attribut → Aktion(Element, Wert). */
const KLICK = {
  autozurueck(t, i) {
    autoZurueck(+i);
  },
  async rename(t, alt) {
    const neu = $("#renameIn").value.trim().replace(/\s+/g, " ");
    if (!neu || neu === alt) return;
    if (MAIN_NAMES.includes(neu)) return toast("So heißt schon eine Hauptübung");
    const gibts = libEntry(neu) || exStats().some((e) => e.name === neu);
    if (gibts && !(await ask(`„${neu}“ gibt es schon. Zusammenführen? Beide Übungen laufen dann unter diesem Namen, auch ihr Verlauf.`))) return;
    snapUndo("Übung umbenannt");
    umbenennen(alt, neu);
    save();
    render();
    openAnpassen(sheetSid());
    toast("Umbenannt in „" + neu + "“");
  },
  act(t, v) {
    if (AKTION[v]) AKTION[v](t);
  },
  sess(t, v) {
    if (EINHEIT[v]) EINHEIT[v](t);
  },
  as(t, v) {
    if (askFertig) askFertig(v === "ok");
  },

  /* --- Navigation --- */
  tab(t, v) {
    ui.tab = v;
    render();
    window.scrollTo(0, 0);
  },
  week(t, v) {
    if (t.closest(".weeks.locked")) {
      toast("Während des Trainings ist die Woche fest");
      return;
    }
    gotoWeek(+v);
    navOffen(false);
    render();
    window.scrollTo(0, 0);
  },
  wkpick() {
    openWeekPick();
  },
  weekgo(t, v) {
    closeSheet();
    gotoWeek(+v);
    render();
    window.scrollTo(0, 0);
  },
  day(t, v) {
    ui.d = +v;
    navOffen(false);
    render();
    window.scrollTo({ top: 0 });
  },
  jump(t, v) {
    const [w, d] = v.split("|").map(Number);
    closeSheet();
    ui.tab = "train";
    ui.w = w;
    ui.d = d;
    render();
    window.scrollTo(0, 0);
  },
  ptab(t, v) {
    ui.ptab = v;
    render();
  },
  sgp(t, v) {
    ui.sgPage = v || null;
    ui.slideDir = ui.sgPage ? "l" : "r";
    render();
    window.scrollTo(0, 0);
  },
  exd(t, v) {
    openExDetail(v);
  },
  ziel(t, l) {
    openSheet(zielBlatt(l));
  },
  wert(t, v) {
    openSheet({ kalib: kalibBlatt, zusatz: zusatzBlatt, total: totalBlatt }[v]());
  },
  mehr(t, k) {
    ui.mehr[k] = !ui.mehr[k];
    render();
  },
  rueck(t, w) {
    $("#done").classList.remove("show");
    openRueckblick(+w);
  },
  trackpick(t, i) {
    openTrack(+i);
  },
  trackg(t, v) {
    const k = v.indexOf("|");
    openTrack(+v.slice(0, k), v.slice(k + 1));
  },
  trackset(t, v) {
    const k = v.indexOf("|"),
      arr = [...st.set.tracked];
    arr[+v.slice(0, k)] = v.slice(k + 1);
    st.set.tracked = arr.filter(Boolean);
    save();
    closeSheet();
    render();
  },
  sessOpen(t, v) {
    const [w, d] = v.split("|").map(Number);
    openSessDetail(w, d);
  },
  opt(t, v) {
    ui.opt[ui.w + "|" + ui.d] = v === "1";
    render();
  },

  /* --- Einheit starten, Ort, Split --- */
  formstart(t, v) {
    const k = ui.w + "|" + ui.d;
    if (+v) st.form[k] = +v;
    else delete st.form[k];
    ortFesthalten(ui.w, ui.d);
    st.sess[k] = { s: new Date().toISOString(), e: null };
    save();
    closeSheet();
    render();
    wake();
  },
  place(t, v) {
    const k = ui.w + "|" + ui.d;
    if (started(ui.w, ui.d)) {
      toast("Erst möglich, wenn noch kein Satz abgehakt ist");
      return;
    }
    if (v === "studio") {
      openStudioPick();
      return;
    }
    if (st.hauptort.art === "studio") st.studio[k] = false;
    else delete st.studio[k];
    delete st.studioId[k];
    save();
    render();
    toast("Homegym-Variante");
  },
  studiopick(t, v) {
    if (!started(ui.w, ui.d)) applyStudio(v);
  },
  hauptort(t, v) {
    if (v === st.hauptort.art) return;
    setzeHauptort(v);
    save();
    render();
    toast("Hauptort: " + (v === "studio" ? studioName(hauptStudio()) : "Homegym"));
  },
  studiorang(t, v) {
    const [id, um] = v.split("|"),
      i = st.studios.findIndex((s) => s.id === id),
      j = i + +um;
    if (i < 0 || j < 0 || j >= st.studios.length) return;
    const l = st.studios.slice();
    [l[i], l[j]] = [l[j], l[i]];
    st.studios = l;
    save();
    render();
  },
  async studiodel(t, v) {
    if (!(await ask("Studio entfernen? Bisherige Einträge bleiben im Verlauf."))) return;
    st.studios = st.studios.filter((s) => s.id !== v);
    for (const k in st.ortWie) if (st.ortWie[k] === v) delete st.ortWie[k];
    save();
    render();
  },
  wsplit(t, v) {
    if (v === "off") delete st.wsplit[ui.w];
    else st.wsplit[ui.w] = +v;
    save();
    buildDays();
    if (ui.d >= DAYS.length) ui.d = 0;
    render();
    toast(st.wsplit[ui.w] != null ? "Woche " + ui.w + ": Push + Pull" : "Split aufgehoben");
  },

  wmerge(t, v) {
    if (v === "off") delete st.wmerge[ui.w];
    else st.wmerge[ui.w] = +v;
    save();
    buildDays();
    if (DAYS[ui.d].inGK != null) ui.d = DAYS[ui.d].inGK;
    render();
    toast(st.wmerge[ui.w] != null ? "Woche " + ui.w + ": Ganzkörper" : "Wieder getrennte Einheiten");
  },

  addheute(t, v) {
    ui.addHeute = !!v;
    openAdd(ui.addg);
  },
  swapheute(t, v) {
    ui.swapHeute = !!v;
    openSwap(sheetSid());
  },
  tauschweg(t, sid) {
    tauscheHeute(sid, null);
    save();
    closeSheet();
    render();
  },
  scheiben(t, id) {
    const s = st.studios.find((x) => x.id === id);
    if (s.s25) delete s.s25;
    else s.s25 = true;
    save();
    render();
  },
  addort(t, v) {
    ui.addAlle = v === "alle";
    openAdd(ui.addg);
  },

  /* --- Nach einer Pause --- */
  comebackaus(t, w) {
    ui.w = +w;
    KLICK.comeback(t, "aus");
    toast("Aufgehoben");
  },
  comeback(t, art) {
    const w = currentWeek();
    if (st.comeback[w] && art !== "aus") return;
    if (art === "aus") delete st.comeback[ui.w];
    else st.comeback[w] = { art, am: new Date().toISOString(), ...(art === "block" ? { k: neustartWochen(w) } : {}) };
    closeSheet();
    save();
    buildDays();
    if (art !== "aus") {
      ui.w = w;
      toast(art === "einstieg" ? "Wiedereinstieg: Hauptübungen diese Woche leichter" : art === "block" ? "Block neu gestartet" : "Normal weiter");
    }
    render();
  },


  /* --- RIR per Kurzwahl --- */
  rirpick(t, v) {
    const [sid, i] = v.split("|"),
      slot = slotFor(ui.d, sid),
      r = rx(slot, ui.w),
      L = getLog(ui.w, ui.d, sid),
      cur = L && L.sets[+i] ? num(L.sets[+i].rir) : null;
    const plan = slot.t === "VAR" ? r.rirSaetze[+i] ?? r.rir : slot.t === "TOP" ? r.rir : accRir(+i, r.sets, W(ui.w));
    const gekappt = W(ui.w).rmax === RIR_MAX; // ab 12.26.3: mehr als 3 lässt sich nicht schätzen – „3+“ heißt 3 oder mehr
    const werte = gekappt ? [0, 0.5, 1, 1.5, 2, 2.5, 3] : [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6];
    const an = cur ?? (typeof plan === "number" ? plan : null);
    openSheet(`${blattKopf(`RIR · Satz ${+i + 1}`, `${esc(exName(slot, ui.w))} – wie viele Wiederholungen wären noch gegangen? Plan: ${esc(rirTxt(plan))}`)}
      <div class="rirpick">${werte.map((x) => `<button class="${x === an ? "on" : ""}" data-rirset="${sid}|${i}|${x}">${x === 6 ? "6+" : gekappt && x === RIR_MAX ? "3+" : fk(x)}</button>`).join("")}</div>
      ${cur != null ? `<button class="btn" data-rirset="${sid}|${i}|">Eintrag löschen</button>` : ""}`);
  },
  rirset(t, v) {
    const [sid, i, x] = v.split("|"),
      L = ensureLog(ui.w, ui.d, sid, rx(slotFor(ui.d, sid), ui.w).sets);
    L.sets[+i].rir = x === "" ? "" : String(x).replace(".", ",");
    save();
    closeSheet();
    render();
  },

  /* --- Prioritäten --- */
  pwahl(t, v) {
    if (+v === 3) delete st.prioWahl[ui.w + "|" + ui.d];
    else st.prioWahl[ui.w + "|" + ui.d] = +v;
    save();
    closeSheet();
    render();
  },


  /* --- Sätze --- */
  chk(t, v) {
    const sid = t.closest("[data-slot]").dataset.slot;
    const ph = num(t.closest(".set").querySelector("[data-f=kg]").placeholder);
    toggleSet(sid, +v, ph);
  },
  addset(t, sid) {
    st.setov[ui.w + "|" + sid] = rx(slotFor(ui.d, sid), ui.w).sets + 1;
    save();
    render();
  },

  adjok(t, sid) {
    const key = ui.w + "|" + ui.d + "|" + sid,
      a = ui.adj[key];
    if (!a) return;
    const L = ensureLog(ui.w, ui.d, sid, rx(slotFor(ui.d, sid), ui.w).sets);
    L.sets.forEach((z, j) => {
      if (j > 0 && !z.ok) z.kg = String(a.kg).replace(".", ",");
    });
    delete ui.adj[key];
    save();
    render();
    toast("Restliche Sätze: " + fk(a.kg) + " kg");
  },
  adjno(t, sid) {
    delete ui.adj[ui.w + "|" + ui.d + "|" + sid];
    render();
  },
  tech(t, v) {
    const [ty, sid] = v.split("|"),
      k = ui.w + "|" + ui.d + "|" + sid;
    if (ty === "off") delete st.tech[k];
    else {
      const slot = slotFor(ui.d, sid),
        r = rx(slot, ui.w),
        L = ensureLog(ui.w, ui.d, sid, r.sets);
      const nm = exName(slot, ui.w),
        stp = Math.max(stepFor(nm, locOf(ui.w, ui.d)), 1.25);
      const ls = [...L.sets].reverse().find((z) => num(z.kg) != null);
      const base = ls ? num(ls.kg) : num(suggest(nm, lastTime(nm, ui.w, ui.d, sid), r.reps, ui.w, ui.d)?.kg);
      const dk = base ? Math.max(0, Math.round((base * 0.75) / stp) * stp) : null;
      const fmt = (x) => (x == null ? "" : String(x).replace(".", ","));
      st.tech[k] =
        ty === "drop"
          ? { type: "drop", e: [{ kg: "", reps: "", ok: false, pkg: fmt(dk) }] }
          : { type: "myo", e: [0, 1, 2].map(() => ({ kg: "", reps: "", ok: false, pkg: fmt(base) })) };
    }
    save();
    render();
  },
  tkok(t, v) {
    const [sid, j] = v.split("|"),
      tk = st.tech[ui.w + "|" + ui.d + "|" + sid],
      z = tk.e[+j];
    z.ok = !z.ok;
    if (z.ok && z.kg === "") z.kg = z.pkg || "";
    save();
    render();
    if (z.ok && tk.type === "myo" && +j < tk.e.length - 1) startTimer(15, "Myo-Reps · 5 Atemzüge");
  },

  /* --- Übung anpassen --- */



  setn(t, v) {
    const sid = sheetSid();
    st.cfg[sid] = Object.assign(st.cfg[sid] || {}, { n: +v });
    save();
    openAnpassen(sid);
    render();
  },
  ss() {
    const sid = sheetSid(),
      c = st.cfg[sid] || {};
    c.ss = !c.ss;
    st.cfg[sid] = c;
    save();
    openAnpassen(sid);
    render();
  },
  move(t, v) {
    const sid = sheetSid(),
      i = bloecke(ui.d).findIndex((b) => b.some((s) => s.id === sid));
    if (!verschiebeBlock(ui.d, i, i + +v)) return;
    render();
    openAnpassen(sid);
    toast(+v < 0 ? "Nach oben verschoben" : "Nach unten verschoben");
  },
  pick(t, name) {
    applySwap(sheetSid(), name);
  },
  addcustom() {
    const n = $("#customName").value.trim();
    if (!n) return;
    const sid = sheetSid();
    registerCustom(n, slotFor(ui.d, sid).g);
    applySwap(sid, n);
  },
  addg(t, g) {
    openAdd(g);
  },
  addpick(t, name) {
    addExercise(name, ui.addg);
  },
  addcustom2() {
    const n = $("#customName2").value.trim();
    if (!n) return;
    registerCustom(n, ui.addg);
    addExercise(n, ui.addg);
  },
  skip(t, sid) {
    skipExercise(sid);
    closeSheet();
    render();
  },
  unskip(t, sid) {
    delete st.skip[ui.w + "|" + ui.d + "|" + sid];
    save();
    render();
  },
  del(t, v) {
    if (v.startsWith("lib|")) {
      // Übung aus der Auswahl nehmen: eigene werden gelöscht, eingebaute an diesem Ort ausgeblendet
      const n = v.slice(4),
        ci = st.custom.findIndex((c) => c.n === n);
      if (ci >= 0) st.custom.splice(ci, 1);
      else if (!hidList().includes(n)) hidListEdit().push(n);
      save();
      reopenPicker();
      return;
    }
    const [kind, sid, i] = v.split("|");
    if (kind === "ex") {
      removeExercise(sid);
      return;
    }
    snapUndo("Satz gelöscht");
    const r = rx(slotFor(ui.d, sid), ui.w),
      L = ensureLog(ui.w, ui.d, sid, r.sets);
    L.sets.splice(+i, 1);
    st.setov[ui.w + "|" + sid] = Math.max(0, r.sets - 1);
    save();
    render();
    showUndo();
  },
  hintreset(t, key) {
    delete st.hints[key];
    save();
    closeSheet();
    render();
  },
  more(t, sid) {
    openMore(sid);
  },
  /** Schritt im Mehr-Menü: eine Seite weiter (Hinweise, Tauschen, Einstellungen) oder zurück zum Menü. */
  blatt(t, v) {
    const [a, sid] = v.split("|");
    if (a === "menu") blattWechsel(() => openMore(sid), -1);
    else blattWechsel(() => ({ hint: openHints, swap: openSwap, opt: openAnpassen })[a](sid), 1);
  },
  /** „−“ und „+“ im Mehr-Menü: Sätze nur in dieser Woche. */
  satz(t, v) {
    const [a, sid] = v.split("|");
    if (a === "mehr") KLICK.addset(t, sid);
    else satzWeniger(sid);
    openMore(sid);
  },

  /* --- Block-Feedback, Ziele, Volumen --- */
  fb(t, v) {
    const [nb, qi, oi] = v.split("|").map(Number);
    const f = st.fb[nb] || { a: [null, null, null, null], use: true };
    f.a[qi] = oi;
    f.adj = fbCalc(f);
    st.fb[nb] = f;
    save();
    render();
  },
  fbsend(t, v) {
    const [nb, use] = v.split("|").map(Number);
    const f = (st.fb[nb] = st.fb[nb] || { a: [null, null, null, null], use: true });
    f.use = use === 1;
    f.sent = true;
    save();
    render();
    toast(
      use === 1 && f.adj
        ? "Block " + nb + ": " + (f.adj > 0 ? "+1" : "−1") + " Satz je Assistenzübung"
        : "Block " + nb + ": Volumen bleibt wie geplant",
    );
  },
  fbreopen(t, v) {
    const nb = +v;
    if (st.fb[nb]) st.fb[nb].sent = false;
    save();
    ui.tab = "train";
    ui.w = nb === 2 ? 5 : 10;
    ui.d = 0;
    render();
    window.scrollTo(0, 0);
  },
  boadd(t, l) {
    if (st.boAdd[l]) delete st.boAdd[l];
    else st.boAdd[l] = 1;
    save();
    render();
    if ($("#sheet").classList.contains("show")) openSheet(zielBlatt(l));
    toast(st.boAdd[l] ? "+1 Backoff-Satz ab sofort" : "Backoff-Sätze wieder wie geplant");
  },
  volok(t, v) {
    const [sid, dir] = v.split("|");
    let sl = null;
    for (let d = 0; d < 5 && !sl; d++) sl = slotFor(d, sid);
    if (!sl) return;
    const c = st.cfg[sid] || {};
    c.n = Math.max(1, (c.n ?? sl.n) + +dir);
    st.cfg[sid] = c;
    save();
    render();
    toast("Sätze angepasst – gilt ab jetzt für alle Wochen");
  },
  volpick(t, v) {
    const k = v.lastIndexOf("|");
    ui.volPick[v.slice(0, k)] = +v.slice(k + 1);
    render();
  },
  volno(t, key) {
    st.volNo[key] = true;
    save();
    render();
  },

  /* --- Einstellungen --- */
  toggle(t, k) {
    st.set[k] = !st.set[k];
    save();
    if (k === "wake") {
      if (st.set.wake) wake();
      else displayFrei();
    }
    render();
  },

  /* --- Pausen-Pille --- */
  timer(t, v) {
    if (v === "plus") {
      tEnd += 30000;
      tTot += 30;
      $("#timer").classList.remove("end");
      tick();
    } else timerAus();
  },
  jumpset() {
    jumpToCurrentSet();
  },
  undo() {
    undo();
  },
};
/** Merkt eine frei eingegebene Übung als eigene Übung der Muskelgruppe g am aktuellen Ort. */
function registerCustom(n, g) {
  const hl = hidList();
  if (hl.includes(n)) {
    const e = hidListEdit();
    e.splice(e.indexOf(n), 1);
  }
  if (!st.custom.find((c) => c.n === n) && !libEntry(n)) st.custom.push({ n, g, o: DAYS[ui.d].studio ? "Studio" : "Homegym" });
}

/** Tippen in Feldern: data-Attribut → Aktion(Feld, Wert des Attributs). */
const EINGABE = {
  suche(t) {
    sucheUebung(t.value);
  },
  f(t, feld) {
    // Satzzeile in der Liste
    const sid = t.closest("[data-slot]").dataset.slot,
      slot = slotFor(ui.d, sid),
      r = rx(slot, ui.w);
    ensureLog(ui.w, ui.d, sid, r.sets).sets[+t.closest(".set").dataset.i][feld] = t.value;
    save();
    const e1 = document.querySelector(`[data-e1="${sid}"]`);
    if (e1) e1.innerHTML = e1Text(slot, ui.w, ui.d);
    if (slot.t !== "TOP") return;
    // Das Backoff-Gewicht hängt vom Topset ab – Zahl und Platzhalter sofort nachführen
    DAYS[ui.d].slots
      .filter((s) => s.t === "BO")
      .forEach((bo) => {
        const rb = rx(bo, ui.w);
        document.querySelectorAll(`[data-slot="${bo.id}"] [data-f=kg]`).forEach((i) => (i.placeholder = f1(rb.kg).replace(",0", "")));
      });
  },
  tk(t, v) {
    const [sid, j, feld] = v.split("|"),
      tk = st.tech[ui.w + "|" + ui.d + "|" + sid];
    if (tk) {
      tk.e[+j][feld] = t.value;
      save();
    }
  },
  note(t, key) {
    st.notes[key] = t.value;
    save();
  },
  hintedit(t, key) {
    st.hints[key] = t.value;
    save();
  },
  bodym(t, monat) {
    st.bodyM[monat] = t.value;
    save();
  },
  set(t, k) {
    if (k === "start" || k === "goaldate") st.set[k] = t.value;
    else if (k === "name") st.set.name = t.value.trim();
    else if ((k.endsWith("2") || k.endsWith("3")) && t.value.trim() === "") st.set[k] = null;
    else st.set[k] = num(t.value) ?? st.set[k];
    save();
  },
};

/** Auswahlfelder: data-Attribut → Aktion(Feld, Wert des Attributs). */
const AUSWAHL = {
  pausesel(t, sid) {
    const c = (st.cfg[sid] = st.cfg[sid] || {});
    if (t.value === "plan") delete c.ps;
    else c.ps = +t.value;
    save();
    render();
  },
  priosel(t, sid) {
    st.prio[sid] = +t.value;
    save();
    render();
  },
  locmode(t, name) {
    if (t.value === "split") st.locMode[name] = "split";
    else delete st.locMode[name];
    save();
    render();
    toast(t.value === "split" ? "Studio wird getrennt geführt" : "Homegym & Studio teilen sich die Gewichte");
    if (ui.exdOpen) openExDetail(canon(ui.exd));
    else if ($("#sheet").classList.contains("show")) openAnpassen(sheetSid());
  },
  grpsel(t, name) {
    const g = t.value,
      le = libEntry(name);
    if (le && le.g === g) delete st.groupOv[name];
    else st.groupOv[name] = g;
    save();
    render();
    toast("Muskelgruppe: " + g);
  },
  repsel(t, name) {
    const max = +t.value,
      alt = st.repMax[name];
    if (!max) delete st.repMax[name];
    else st.repMax[name] = { max, from: alt && alt.from > st.cycle ? alt.from : 0 };
    save();
    render();
    toast(max ? "Höchstens " + max + " Wdh. pro Satz" : "Wiederholungen wieder frei");
  },
  ortwie(t, von) {
    if (t.value) st.ortWie[von] = t.value;
    else delete st.ortWie[von];
    save();
    render();
  },
};
function leseSicherung(datei) {
  const fr = new FileReader();
  fr.onload = () => {
    autoSicherung("Vor dem Import");
    if (!importiere(fr.result)) {
      toast("Keine lesbare Kraftwerk-Sicherung (oder aus einer neueren Version)");
      return;
    }
    buildDays();
    ui.w = currentWeek();
    pickDay();
    render();
    toast("Sicherung importiert");
  };
  fr.readAsText(datei);
}

