/* ---------- Satz abhaken, Vorausfüllen, Übungen und Orte ---------- */
/** Einen Satz weniger (nicht, wenn der letzte schon abgehakt ist). */
function satzWeniger(sid) {
  const r = rx(slotFor(ui.d, sid), ui.w);
  if (r.sets <= 1) return;
  const L = getLog(ui.w, ui.d, sid);
  if (L && L.sets[r.sets - 1] && L.sets[r.sets - 1].ok) {
    toast("Letzter Satz ist schon abgehakt");
    return;
  }
  st.setov[ui.w + "|" + sid] = r.sets - 1;
  if (L) L.sets.length = Math.min(L.sets.length, r.sets - 1);
  save();
  render();
}

function toggleSet(sid, i, kgDefault, force) {
  const slot = slotFor(ui.d, sid),
    r = rx(slot, ui.w);
  const L = ensureLog(ui.w, ui.d, sid, r.sets);
  const s = L.sets[i];
  s.ok = force ?? !s.ok;
  if (s.ok) ortFesthalten(ui.w, ui.d);
  ui.pop = s.ok ? sid + "|" + i : null;
  let prevBest = null;
  const isMain = slot.t === "TOP" && ["kb", "bd", "kh"].includes(slot.lift) && !W(ui.w).deload;
  if (s.ok && isMain) {
    const pb = bestMain(slot.lift, ui.w);
    prevBest = pb ? pb.e : null;
  }
  if (s.ok) {
    if (s.kg === "" && kgDefault != null) s.kg = String(kgDefault).replace(".", ",");
    if (s.reps === "" && /^\d+$/.test(String(r.reps))) s.reps = String(r.reps);
    if ((slot.t === "TOP" || slot.t === "VAR") && s.rir === "") s.rir = String(r.rirSaetze ? r.rirSaetze[i] ?? r.rir : r.rir).replace(".", ",");
    if (!slot.t && s.rir === "") s.rir = rirTxt(accRir(i, r.sets, W(ui.w)));
    if (!slot.t && r.setback) L.setback = true;
    L.name = exName(slot, ui.w);
    L.loc = locOf(ui.w, ui.d);
    if (!slot.t && i === 0) {
      const rp = parseInt(s.reps),
        kg = num(s.kg),
        rr = String(r.reps)
          .split("–")
          .map((x) => parseInt(x)),
        lo = rr[0],
        hi = rr[1] ?? rr[0],
        stp = stepFor(exName(slot, ui.w), locOf(ui.w, ui.d)),
        ri = num(s.rir);
      const key = ui.w + "|" + ui.d + "|" + sid;
      let nk = null,
        why = "";
      if (kg && stp > 0 && isFinite(rp)) {
        if (rp < lo || (ri != null && ri < 0.5 && rp <= lo)) {
          nk = Math.max(0, kg - (rp <= lo - 3 ? 2 : 1) * stp);
          why = `Satz 1 war schwer (${rp} Wdh.)`;
        } else if (rp >= hi + 2 || (ri != null && ri >= 3)) {
          nk = kg + stp;
          why = `Satz 1 war leicht (${rp} Wdh.${ri != null ? ", RIR " + fk(ri) : ""})`;
        }
      }
      if (nk != null) nk = aufRaster(nk, exName(slot, ui.w), locOf(ui.w, ui.d), nk > kg ? 1 : -1, kg);
      if (nk != null && r.sets > 1) ui.adj[key] = { kg: nk, why };
      else delete ui.adj[key];
    }
    const dk = ui.w + "|" + ui.d;
    if (!st.dates[dk]) st.dates[dk] = new Date().toISOString();
    if (!st.sess[dk]) st.sess[dk] = { s: new Date().toISOString(), e: null };
    else pauseEnde(st.sess[dk]); // wer einen Satz abhakt, trainiert wieder
    const ss = slot.t ? null : ssInfo(slot, ui.d);
    if (!(ss && ss.pos === 1)) startTimer(slotPause(slot), naechsterSatz(sid));
    else toast("Weiter: " + exName(ss.other, ui.w));
  }
  save();
  render();
  if (s.ok) zumNaechstenSatz();
  setTimeout(() => {
    ui.pop = null;
  }, 500);
  {
    const dk2 = ui.w + "|" + ui.d,
      se = st.sess[dk2],
      dd = dayDone(ui.w, ui.d);
    if (s.ok && se && !se.e && dd.all > 0 && dd.ok >= dd.all && !ui.asked[dk2]) {
      ui.asked[dk2] = true;
      setTimeout(() => {
        $("#sheet").innerHTML =
          `${blattKopf(`Alle Sätze geschafft`, `Möchtest du das Training beenden oder noch etwas dranhängen?`)}
      <button class="btn gold" data-sess="endnow">Training beenden</button><button class="btn" data-act="close">Weitermachen</button>`;
        showSheet();
      }, 400);
    }
  }
  if (s.ok && isMain) {
    const e = topE1(slot.lift, ui.w);
    const anyPrev = [...Array(NW)].some((_, k) => k + 1 !== ui.w && topE1(slot.lift, k + 1) != null);
    if (e != null && anyPrev && (prevBest == null || e > prevBest)) {
      showPR(exName(slot, ui.w), e);
      setTimeout(() => {
        const el = document.querySelector(`[data-slot="${sid}"] .e1`);
        if (el) el.classList.add("glow");
      }, 60);
    }
  }
}
function prefillRow(inp) {
  const host = inp.closest(".set");
  if (!host) return;
  const sid = inp.closest("[data-slot]").dataset.slot;
  const i = +host.dataset.i;
  const attr = "data-f";
  const slot = slotFor(ui.d, sid);
  if (!slot) return;
  const r = rx(slot, ui.w);
  const L = ensureLog(ui.w, ui.d, sid, r.sets);
  const s = L.sets[i];
  if (s.ok) return;
  const calibLast = isCalib(slot, ui.w) && i === r.sets - 1;
  const pv = prevSets(slot, ui.w, ui.d);
  const pr = pv && pv[i] ? parseInt(pv[i].reps) : NaN;
  const rng = String(r.reps)
    .split("–")
    .map((x) => parseInt(x));
  const vals = {
    kg: num(host.querySelector(`[${attr}=kg]`)?.placeholder),
    reps: /^\d+$/.test(String(r.reps)) ? +r.reps : isFinite(pr) ? Math.min(Math.max(pr, rng[0]), rng[1] ?? rng[0]) : rng[0],
    rir: slot.t === "BO" ? null : slot.t ? r.rir : accRir(i, r.sets, W(ui.w)),
  };
  if (calibLast) vals.reps = null;
  ["kg", "reps", "rir"].forEach((f) => {
    const el = host.querySelector(`[${attr}=${f}]`);
    if (!el || el.value !== "" || vals[f] == null || !isFinite(vals[f])) return;
    const v = String(vals[f]).replace(".", ",");
    el.value = v;
    s[f] = v;
  });
  save();
}
function applySwap(sid, name) {
  const w = ui.w,
    slot = slotFor(ui.d, sid),
    haupt = hauptPlatz(slot);
  if (haupt && !slot.ersatz && DAYS[ui.d].slots.some((s) => s.t && s.lift === slot.lift && slotStarted(w, ui.d, s))) return toast("Schon begonnen – überspringe den Rest und füge die andere Übung hinzu");
  if (haupt || ui.swapHeute) tauscheHeute(haupt || sid, name === (haupt ? D.MAIN[slot.lift] : exNameDauer(slot, w)) ? null : name);
  else {
    setSwap(sid, w, name);
    toast("Ab Woche " + w + ": " + nameText(name));
  }
  save();
  closeSheet();
  render();
}
/** Tausch nur für diese Woche; name = null: wieder wie im Plan. */
function tauscheHeute(sid, name) {
  const k = ui.w + "|" + sid;
  if (name) st.tausch[k] = name;
  else delete st.tausch[k];
  toast(name ? "Heute: " + nameText(name) : "Wieder wie im Plan");
}
function addExercise(name, g) {
  const G = ["Brust", "Latissimus", "Oberer Rücken", "Schulter vorne", "Quadrizeps", "Beinbeuger", "Gesäß"];
  const rt = G.includes(g) && /(LH|KH)\)/.test(name) ? "G" : "I";
  const s = { id: "x" + Date.now().toString(36), art: "Assistenz", g, ex: name, n: 2, rt, p: rt === "G" ? "2 min" : "1–1,5 min", from: ui.w };
  const day = DAYS[ui.d];
  if (day.gk || ui.addHeute) s.nur = ui.w;
  else if (!ui.addAlle) s.ort = day.studio ? studioVon(ui.w, ui.d) : "home";
  st.extra[ui.d] = (st.extra[ui.d] || []).concat([s]);
  if (prioOf(s) > prioWahl(ui.w, ui.d)) st.prio[s.id] = prioWahl(ui.w, ui.d); // sonst bliebe sie bei „Nur Prio 1“ unsichtbar
  save();
  closeSheet();
  render();
  toast(nameText(name) + " hinzugefügt");
  const karte = document.querySelector(`#app section.ex[data-slot="${s.id}"]`);
  if (karte) karte.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
}
function applyStudio(id) {
  const k = ui.w + "|" + ui.d;
  st.curStudio = id;
  st.studio[k] = true;
  st.studioId[k] = id;
  save();
  closeSheet();
  render();
  toast(studioName(id) + " · " + DAYS[ui.d].tag);
}
/** Neuer Zyklus: Was zuletzt im Plan stand (getauscht, hinzugefügt, entfernt), gilt dort von Woche 1 an. */
function planMitnehmen() {
  const ab1 = (listen) => {
    for (const id in listen) if (listen[id].length) listen[id] = [{ from: 1, name: listen[id].reduce((a, b) => (b.from >= a.from ? b : a)).name }];
  };
  ab1(st.swaps);
  for (const ort in st.swapsBy) ab1(st.swapsBy[ort]);
  for (const ort in st.extraSwaps) ab1(st.extraSwaps[ort]);
  for (const d in st.extra) st.extra[d] = st.extra[d].filter((x) => !x.nur).map((x) => (x.from ? { ...x, from: 1 } : x));
}
function startCycle() {
  const cy = st.cycle,
    vals = {};
  for (const l of ["kb", "bd", "kh"]) {
    const v = num($("#nc_" + l).value);
    if (!v) {
      toast("Bitte alle Startwerte eintragen");
      return;
    }
    vals[l] = v;
  }
  autoSicherung("Vor Zyklus " + (cy + 1));
  ergaenzeLogNamen(); // das Archiv braucht die Übungsnamen, bevor sich der Plan ändert
  const best = {};
  ["kb", "bd", "kh"].forEach((l) => {
    const b = bestMain(l);
    best[l] = b ? b.e : null;
  });
  st.archive.push({
    n: cy,
    start: st.set.start,
    end: iso(new Date()),
    start1RM: { kb: st.set.kb, bd: st.set.bd, kh: st.set.kh },
    best,
    sessions: sessionsAll().length,
    data: JSON.parse(
      JSON.stringify({
        log: st.log,
        sess: st.sess,
        notes: st.notes,
        dates: st.dates,
        ends: st.ends,
        form: st.form,
        skip: st.skip,
        tech: st.tech,
        wplan: st.wplan,
        endu: st.endu,
        wcfg: st.wcfg,
        studio: st.studio,
        studioId: st.studioId,
        setov: st.setov,
        wsplit: st.wsplit,
        wmerge: st.wmerge,
        prioWahl: st.prioWahl,
        comeback: st.comeback,
        fb: st.fb,
        tausch: st.tausch,
      }),
    ),
  });
  clearTraining();
  planMitnehmen();
  st.studio = {};
  st.studioId = {};
  st.hauptort = { ...st.hauptort, ab: 1 };
  Object.assign(st.set, vals, { kb2: null, bd2: null, kh2: null, kb3: null, bd3: null, kh3: null, start: $("#nc_start").value || iso(nextMonday()) });
  st.cycle = cy + 1;
  flush();
  closeSheet();
  ui.w = 1;
  ui.d = 0;
  ui.tab = "train";
  render();
  window.scrollTo(0, 0);
  toast("Zyklus " + (cy + 1) + " gestartet – viel Erfolg!");
}

/* ---------- Pausen-Pille mit Ton ---------- */
let tEnd = 0,
  tTot = 0,
  tInt = null,
  actx = null;
function setAudioType(ty) {
  try {
    if (navigator.audioSession) navigator.audioSession.type = ty;
  } catch (e) {}
}
let actxIdle = null;
function ensureCtx() {
  try {
    setAudioType("ambient");
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === "suspended") actx.resume();
  } catch (e) {}
}
function releaseCtx() {
  clearTimeout(actxIdle);
  actxIdle = setTimeout(() => {
    try {
      if (actx && actx.state === "running") actx.suspend();
    } catch (e) {}
    setAudioType("ambient");
  }, 2500);
}
function beep() {
  if (!st.set.sound) return;
  try {
    setAudioType("transient");
    ensureCtx();
    [0, 0.28, 0.56].forEach((o) => {
      const g = actx.createGain(),
        osc = actx.createOscillator();
      osc.frequency.value = 988;
      osc.type = "sine";
      g.gain.setValueAtTime(0.0001, actx.currentTime + o);
      g.gain.exponentialRampToValueAtTime(0.8, actx.currentTime + o + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + o + 0.22);
      osc.connect(g).connect(actx.destination);
      osc.start(actx.currentTime + o);
      osc.stop(actx.currentTime + o + 0.25);
    });
    releaseCtx();
  } catch (e) {}
}
function startTimer(sec, label) {
  if (!sec) return;
  if (st.set.sound) {
    ensureCtx();
    releaseCtx();
  }
  tTot = sec;
  tEnd = Date.now() + sec * 1000;
  $("#tlbl").textContent = label;
  $("#timer").classList.add("show");
  $("#timer").classList.remove("end");
  clearInterval(tInt);
  tInt = setInterval(tick, 250);
  tick();
}
function tick() {
  if (!$("#timer").classList.contains("show")) return;
  // Nach Ablauf zählt die Uhr weiter: „−0:23“ heißt 23 Sekunden über der geplanten Pause
  const r = Math.round((tEnd - Date.now()) / 1000),
    a = Math.abs(r);
  $("#tval").textContent = (r < 0 ? "−" : "") + Math.floor(a / 60) + ":" + String(a % 60).padStart(2, "0");
  $("#tbar").style.width = 100 * Math.min(1, 1 - Math.max(0, r) / tTot) + "%";
  if (r <= 0 && !$("#timer").classList.contains("end")) {
    $("#timer").classList.add("end");
    $("#tlbl").textContent = "Pause vorbei – nächster Satz";
    beep();
    setTimeout(beep, 900);
    try {
      navigator.vibrate && navigator.vibrate([300, 150, 300]);
    } catch (e) {}
    const f = $("#flash");
    f.classList.remove("on");
    void f.offsetWidth;
    f.classList.add("on");
  }
}
setAudioType("ambient");

/* ---------- Display wach halten ---------- */
let wl = null;
/** Display anlassen: immer (Einstellung) oder während eines laufenden, nicht pausierten Trainings. */
function wachNoetig() {
  const k = runningSess();
  return st.set.wake || !!(k && !st.sess[k].ps);
}
async function wake() {
  if (!wachNoetig() || !("wakeLock" in navigator)) return;
  try {
    wl = await navigator.wakeLock.request("screen");
  } catch (e) {}
}

/** Beschriftung der Pausenleiste: was als Nächstes kommt. */
function naechsterSatz(jetzt) {
  const nx = satzFolge().find(([sid, i]) => {
    const L = getLog(ui.w, ui.d, sid);
    return !(L && L.sets[i] && L.sets[i].ok);
  });
  if (!nx) return "Pause";
  if (nx[0] === jetzt) return "Pause · danach Satz " + (nx[1] + 1);
  return "Pause · danach " + nameTeile(exName(slotFor(ui.d, nx[0]), ui.w))[0];
}
/** Nach dem Abhaken sanft zum nächsten offenen Satz rollen, wenn er nicht gut sichtbar ist. */
function zumNaechstenSatz() {
  setTimeout(() => {
    const el = curRowEl();
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 150 || r.bottom > innerHeight - 190)
      el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  }, 260);
}

/* ---------- „Aktueller Satz“-Knopf und laufende Uhr ---------- */
function curRowEl() {
  const q = satzFolge();
  const nx = q.find(([sid, i]) => {
    const L = getLog(ui.w, ui.d, sid);
    return !(L && L.sets[i] && L.sets[i].ok);
  });
  return nx ? document.querySelector(`[data-slot="${nx[0]}"] .set[data-i="${nx[1]}"]`) : null;
}
function updJump() {
  const b = document.getElementById("jumpset");
  if (!b) return;
  const tg = curTarget();
  let show = false;
  if (tg && ui.tab === "train") {
    if (tg.w !== ui.w || tg.d !== ui.d) show = true;
    else {
      const el = curRowEl();
      if (el) {
        const r = el.getBoundingClientRect();
        show = r.bottom < 120 || r.top > innerHeight - 150;
        b.textContent = r.top > innerHeight - 150 ? "↓ Aktueller Satz" : "↑ Aktueller Satz";
      }
    }
  }
  if (tg && (tg.w !== ui.w || tg.d !== ui.d)) b.textContent = "↩ Zum laufenden Training";
  b.classList.toggle("show", show);
  b.style.bottom = "";
}
setInterval(updJump, 600);
setInterval(() => {
  document.querySelectorAll("[data-clock]").forEach((el) => {
    const s = st.sess[el.dataset.clock];
    if (s && !s.e) el.textContent = fmtClock(sessDauer(s));
    else el.removeAttribute("data-clock");
  });
}, 1000);

/* ---------- Sicherung und CSV ---------- */
async function shareFile(name, text, type, title = name) {
  const blob = new Blob([text], { type });
  try {
    const file = new File([blob], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return true;
    }
  } catch (e) {
    if (e && e.name === "AbortError") return false; // Teilen-Menü abgebrochen
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
  return true;
}
function doCsv() {
  const rows = [["Woche", "Tag", "Pos", "Übung", "Satz", "kg", "Wdh", "RIR", "erledigt", "Datum"]];
  const recs = [];
  Object.keys(st.log).forEach((k) => {
    const [w, d, sid] = k.split("|");
    const slot = slotFor(+d, sid);
    if (!slot || exName(slot, +w) == null) return;
    const pos = posOf(slot);
    const dt = sessDate(+w, +d);
    const ds = dt ? iso(dt) : "";
    st.log[k].sets.forEach((z, i) => {
      if (z.kg === "" && z.reps === "" && !z.ok) return;
      recs.push([+w, +d, pos, i + 1, [w, (daysFor(+w)[+d] || {}).tag || TAGS[+d], pos, exName(slot, +w), i + 1, z.kg, z.reps, z.rir, z.ok ? "ja" : "nein", ds]]);
    });
  });
  recs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]).forEach((r) => rows.push(r[4]));
  const csv = "\ufeff" + rows.map((r) => r.map((v) => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(";")).join("\r\n");
  shareFile("kraftwerk-training-" + iso(new Date()) + ".csv", csv, "text/csv");
}
async function doExport() {
  flush();
  const jetzt = new Date().toISOString();
  const fertig = await shareFile("kraftwerk-sicherung-" + iso(new Date()) + ".json", JSON.stringify({ ...st, lastBackup: jetzt }), "application/json", "Kraftwerk-Sicherung");
  if (!fertig) return toast("Sicherung abgebrochen – nichts gespeichert");
  // Erst jetzt gilt die Sicherung als gemacht
  st.lastBackup = jetzt;
  flush();
  if (ui.tab === "train") render();
}
/* ---------- Kleine Blätter, die direkt aus der Bedienung geöffnet werden ---------- */
function openHints(sid) {
  const sl = slotFor(ui.d, sid),
    nm = exName(sl, ui.w),
    hk = noteKey(nm, ui.w, ui.d);
  openSheet(`${blattKopf("Hinweise", nameHtml(nm) + (hk !== nm ? " · " + esc(studioName(locOf(ui.w, ui.d))) : ""), sid)}
     <div class="karte"><textarea class="exnotein" rows="6" data-hintedit="${esc(hk)}" placeholder="z. B. Sitz Stufe 8 · Griffbreite · Technik-Fokus …">${esc(hintText(nm, ui.w, ui.d))}</textarea>
     ${st.hints[hk] != null ? `<button class="btn" data-hintreset="${esc(hk)}">Standard-Hinweis wiederherstellen</button>` : ""}</div>
     <p class="fuss">Technik und eigene Notizen. Jede Zeile steht einzeln unter der Übung.</p>`);
}
function openStartForm() {
  openSheet(`${blattKopf(`Wie fühlst du dich heute?`, `Schlaf und Energie`)}
      <div class="formpick">${FORM.map((f, i) => `<button class="fp" data-formstart="${i + 1}"><b>${i + 1}</b><span>${f[0]}</span></button>`).join("")}</div>
      <p class="quote">${esc(D.QUOTES[(ui.w * 4 + ui.d) % D.QUOTES.length])}</p>
      <button class="btn" data-formstart="0">Ohne Angabe starten</button>`);
}
function openSelftest() {
  const r = selfTest();
  openSheet(
    `${blattKopf(`Selbsttest`, `${r.n} Prüfungen · ${r.errs.length ? r.errs.length + " Auffälligkeiten" : "alles in Ordnung"}`)}${r.errs
      .slice(0, 20)
      .map((x) => `<div class="row"><div class="l">${esc(x)}</div></div>`)
      .join("")}<p class="small">${esc(r.info)}</p>`,
  );
}
/** Öffnet das zuletzt gezeigte Auswahl-Blatt neu (nach Ändern der Übungsliste). */
function reopenPicker() {
  const c = ui.sheetCtx || [];
  if (c[0] === "swap") openSwap(c[1]);
  else openAdd(c[1]);
}

