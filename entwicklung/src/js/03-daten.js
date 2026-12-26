/* ---------- Umwandlung alter Stände ---------- */

/** Schritte der Versionen bis 11.26.1, in der damaligen Reihenfolge. Nötig für den Import alter Sicherungen. */
function altSchritte(s, raw) {
  if (!s.mig14) {
    const nxt = (s.cycle || 1) + 1;
    ["Rumänisches Kreuzheben (LH)", "Rumänisches Kreuzheben (LH · Studio)"].forEach((n) => {
      s.repMax[n] = { max: 8, from: nxt };
    });
    s.mig14 = true;
  }
  delete s.trial; // Probelauf gibt es nicht mehr – ein laufender Probelauf wird zum normalen Plan
  s.mig13 = true;
  if (raw.bodyM == null) {
    // Körpergewicht früher je Woche, heute je Monat
    const start = new Date(s.set.start + "T00:00:00");
    for (let w = 0; w <= NW; w++) {
      const v = num(s.body[w]);
      if (!v || isNaN(start)) continue;
      const dt = new Date(start);
      dt.setDate(dt.getDate() + 7 * (Math.max(1, w) - 1) + (w === 0 ? 0 : 6));
      s.bodyM[monthKey(dt)] = String(v).replace(".", ",");
    }
  }
  if (!s.mig12) {
    const alt = "Fliegende (schräg; KH)",
      neu = "Fliegende (Schrägbank 20°; KH)";
    for (const k in s.swaps)
      s.swaps[k].forEach((x) => {
        if (x.name === alt) x.name = neu;
      });
    if (s.exnotes[alt]) {
      s.exnotes[neu] = s.exnotes[alt];
      delete s.exnotes[alt];
    }
    s.mig12 = true;
  }
  if (!s.mig11) {
    s.swaps = {};
    s.cfg = {};
    s.order = {};
    s.mig11 = true;
    s.mig10 = true;
  }
  if (!s.mig10) {
    s.swaps = {};
    s.cfg = {};
    s.order = {};
    s.mig10 = true;
    s.mig9 = true;
  }
  if (!s.mig9) {
    s.swaps = {};
    s.cfg = {};
    s.mig9 = true;
    s.mig8 = true;
  }
  if (!s.mig8) {
    s.swaps = {};
    s.cfg = {};
    s.set.tracked = D.TRACKED.slice();
    s.mig8 = true;
    s.mig7 = true;
  }
  if (!s.mig7) {
    s.set.tracked = s.set.tracked.map((n) => (n === "Schulterdrücken stehend (LH)" ? "Schulterdrücken sitzend (LH)" : n));
    s.mig7 = true;
  }
}

/** Datenformat 1 → 2 (Version 11.26.2). Ergänzt und ordnet um, löscht keine Trainingsdaten. */
function aufSchema2(s) {
  // Tausch-Listen der Studio-Plätze gehören zum jeweiligen Studio. Bisher lagen die des zuletzt
  // benutzten Studios in swaps – dadurch zeigten ältere Einheiten in einem anderen Studio falsche Übungen.
  const ziel = (s.swapsBy[s.curStudio] = {});
  for (const id of Object.keys(s.swaps)) {
    if (id in STUDIO_SLOT) {
      ziel[id] = s.swaps[id];
      delete s.swaps[id];
    }
  }
  // Reihenfolge des namenlosen Studios lag unter einem Schlüssel, den die App nicht mehr gelesen hat.
  for (const k of Object.keys(s.order)) {
    if (!/-studio$/.test(k)) continue;
    if (!s.order[k + "-std"]) s.order[k + "-std"] = s.order[k];
    delete s.order[k];
  }
}

/** Ein Eintrag ohne jede Eingabe: nur leere Satzzeilen, nichts abgehakt, sonst keine Angaben. */
function logLeer(L) {
  return !!L && Object.keys(L).every((k) => k === "sets") && Array.isArray(L.sets) && L.sets.every((z) => !z || (!z.ok && (z.kg ?? "") === "" && (z.reps ?? "") === "" && (z.rir ?? "") === ""));
}
/**
 * Datenformat 3: Leere Einträge fallen weg (frühere Versionen legten sie schon beim Ansehen an), und Trainings
 * im „Studio“ ohne Namen zählen zum einzigen benannten Studio – änderbar unter Einstellungen › Studios.
 */
function aufSchema3(s) {
  for (const k of Object.keys(s.log)) if (logLeer(s.log[k])) delete s.log[k];
  const ohneNamen = Object.keys(s.studio).some((k) => s.studio[k] && (s.studioId[k] || "std") === "std") || Object.values(s.log).some((L) => L.loc === "std");
  if (ohneNamen && s.studios.length === 1 && !s.ortWie.std) s.ortWie.std = s.studios[0].id;
}

/**
 * Datenformat 4: RIR-Vorgaben höchstens 3. Wochen, in denen schon Sätze abgehakt sind, behalten ihre alten Vorgaben –
 * gemerkt wird nur, ab welcher Woche dieses Zyklus die neuen gelten. An den Trainings selbst ändert sich nichts.
 */
function aufSchema4(s) {
  let letzte = 0;
  for (const k in s.log) if (s.log[k].sets.some((z) => z.ok)) letzte = Math.max(letzte, parseInt(k));
  s.rirAlt = letzte ? { cy: s.cycle, w: letzte + 1 } : null;
}

/**
 * Bis 12.26.17 verschwand im Ganzkörper alles, was man dort hinzufügte, wurde aber trotzdem gespeichert – und wäre
 * ab der nächsten Woche mehrfach am normalen Tag aufgetaucht. Diese nie gezeigten, nie trainierten Einträge fallen weg.
 * Erkannt am Zeitpunkt in der Kennung: angelegt am Tag des Ganzkörpertrainings, für genau diese Woche.
 */
function raeumeGanzkoerper(s) {
  const tag = (t) => iso(new Date(t));
  for (const d in s.extra)
    s.extra[d] = s.extra[d].filter((x) => {
      const w = x.from,
        se = s.sess[w + "|" + d];
      if (!w || x.nur || s.wmerge[w] !== +d || !se || !se.s || tag(se.s) !== tag(parseInt(String(x.id).slice(1), 36))) return true;
      if (Object.keys(s.log).some((k) => k.endsWith("|" + x.id))) return true;
      for (const o in s.extraSwaps) delete s.extraSwaps[o][x.id];
      return false;
    });
}

/** Macht aus einem beliebigen gespeicherten Stand (auch sehr alten Sicherungen) einen vollständigen aktuellen Zustand. */
function normalize(raw) {
  raw = raw && typeof raw === "object" ? raw : {};
  const leer = DEF();
  const s = Object.assign(DEF(), JSON.parse(JSON.stringify(raw)));
  s.set = Object.assign(leer.set, s.set);
  for (const k in leer) if (s[k] == null && leer[k] != null) s[k] = leer[k];
  const schema = raw.schema || 1;
  if (schema < 2) {
    altSchritte(s, raw);
    aufSchema2(s);
  }
  if (schema < 3) aufSchema3(s);
  if (schema < 4) aufSchema4(s);
  if (!s.onboarded && Object.keys(s.log).some((k) => s.log[k].sets.some((z) => z.ok))) s.onboarded = true;
  raeumeGanzkoerper(s);
  s.schema = SCHEMA;
  return s;
}

/** Prüft, dass die Umwandlung nichts verloren hat: Diese Felder müssen danach inhaltlich gleich sein. */
const GESCHUETZT = [
  "sess",
  "notes",
  "form",
  "dates",
  "skip",
  "tech",
  "wplan",
  "endu",
  "custom",
  "extra",
  "studios",
  "studio",
  "studioId",
  "hints",
  "exnotes",
  "setov",
  "cfg",
  "fb",
  "archive",
  "bodyM",
  "wsplit",
  "repMax",
];
function pruefeUmwandlung(raw, s) {
  if (raw.extra && raw.wmerge && raw.sess && raw.log) {
    raw = JSON.parse(JSON.stringify({ extraSwaps: {}, ...raw }));
    raeumeGanzkoerper(raw);
  }
  const fehler = [];
  const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const rlog = raw.log || {};
  for (const k in rlog) {
    if (!s.log[k]) {
      if (!logLeer(rlog[k])) fehler.push("Sätze " + k); // nur Einträge ohne jede Eingabe dürfen fehlen
    } else if (!gleich(rlog[k].sets, s.log[k].sets)) fehler.push("Sätze " + k);
  }
  if (!raw.mig14 && !raw.schema) return fehler; // sehr alte Sicherungen: frühere Versionen haben Plan-Anpassungen bewusst zurückgesetzt
  GESCHUETZT.forEach((f) => {
    if (raw[f] != null && !gleich(raw[f], s[f])) fehler.push("Feld " + f);
  });
  const cur = (s.swapsBy || {})[s.curStudio] || {};
  for (const id in raw.swaps || {}) if (!gleich(raw.swaps[id], s.swaps[id] || cur[id])) fehler.push("Tausch " + id);
  for (const o in raw.swapsBy || {}) if (o !== s.curStudio && !gleich(raw.swapsBy[o], s.swapsBy[o])) fehler.push("Tausch-Liste " + o);
  if (raw.set) for (const k in raw.set) if (!gleich(raw.set[k], s.set[k])) fehler.push("Einstellung " + k);
  return fehler;
}

/** Ältere Einträge kannten Übungsname und Ort noch nicht. Sie werden einmalig aus dem Plan der jeweiligen Woche ergänzt. */
function ergaenzeLogNamen() {
  for (const k in st.log) {
    const L = st.log[k];
    if (L.name || !L.sets.some((z) => z.ok || num(z.kg) != null)) continue;
    const [w, d, sid] = k.split("|");
    const slot = slotFor(+d, sid);
    const name = slot ? exName(slot, +w) : null;
    if (name == null) continue;
    L.name = name;
    L.loc = locOf(+w, +d);
  }
}

/* ---------- Laden, Übernehmen, Speichern ---------- */

let st = DEF();
let umwandlungFehler = [];

/** Übernimmt einen gelesenen Stand als aktuellen Zustand (Start und Import). */
function uebernimm(raw) {
  const alt = (raw.schema || 1) < SCHEMA;
  st = normalize(raw);
  setzePlanLaenge();
  umwandlungFehler = pruefeUmwandlung(raw, st);
  if (alt) ergaenzeLogNamen();
}

function ladeZustand() {
  let text = null,
    raw = null;
  try {
    text = localStorage.getItem(KEY);
  } catch (e) {}
  if (text) {
    try {
      raw = JSON.parse(text);
    } catch (e) {
      try {
        localStorage.setItem(KEY_DEFEKT, text);
      } catch (e2) {}
    }
  }
  if (raw && (raw.schema || 1) < SCHEMA) {
    // Vor der einmaligen Umwandlung: unveränderte Kopie des alten Zustands ablegen – je Ausgangsformat unter eigenem Schlüssel
    const kopie = (raw.schema || 1) < 2 ? KEY_KOPIE : raw.schema < 3 ? KEY_KOPIE3 : KEY_KOPIE4;
    try {
      if (!localStorage.getItem(kopie)) localStorage.setItem(kopie, text);
    } catch (e) {}
  }
  uebernimm(raw || {});
  if (raw && (raw.schema || 1) < SCHEMA && !umwandlungFehler.length) flush();
}

let saveT = null,
  _gespeichert = null;
/** Schreibt den Zustand sofort. still = vom Abgleich selbst, löst keinen neuen Abgleich aus. */
function flush(still) {
  clearTimeout(saveT);
  const text = JSON.stringify(st);
  try {
    localStorage.setItem(KEY, text);
  } catch (e) {
    toast("Speichern nicht möglich – Speicher voll?");
  }
  if (!still && _gespeichert !== null && text !== _gespeichert) nachSpeichern();
  _gespeichert = text;
}
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(flush, 150);
}

/** Liest eine Sicherungsdatei ein. Rückgabe: true, wenn sie übernommen wurde. */
function importiere(text) {
  let d;
  try {
    d = JSON.parse(text);
  } catch (e) {
    return false;
  }
  if (!d || typeof d !== "object" || !d.set || !d.log || (d.schema || 1) > SCHEMA) return false;
  uebernimm(d);
  flush();
  return true;
}

/** Gewicht aus Apple Health: Ein Kurzbefehl öffnet die App mit ?kg=83,4 – der Wert landet im aktuellen Monat. */
function uebernimmHealthGewicht() {
  try {
    const q = new URLSearchParams(location.search);
    const v = num(q.get("kg") || q.get("gewicht"));
    if (!v || v <= 30 || v >= 300) return;
    const txt = String(Math.round(v * 10) / 10).replace(".", ",");
    st.bodyM[monthKey(new Date())] = txt;
    flush();
    history.replaceState(null, "", location.pathname);
    setTimeout(() => toast("Gewicht aus Health übernommen: " + txt + " kg"), 1200);
  } catch (e) {}
}

/** Löscht die Trainingsdaten eines Zyklus – Plan-Anpassungen, Übungen und Hinweise bleiben. */
function clearTraining() {
  st.wplan = {};
  st.endu = {};
  st.wcfg = {};
  st.tech = {};
  st.skip = {};
  st.log = {};
  st.dates = {};
  st.ends = {};
  st.notes = {};
  st.sess = {};
  st.form = {};
  st.setov = {};
  st.fb = {};
  st.wsplit = {};
  st.wmerge = {};
  st.prioWahl = {};
  st.comeback = {};
  st.tausch = {};
}

/* ==========================================================================
   3 · BERECHNUNG
   Alles, was aus Plan und Zustand Zahlen macht. Diese Funktionen lesen nur –
   sie ändern weder den Zustand noch die Anzeige.
   ========================================================================== */

