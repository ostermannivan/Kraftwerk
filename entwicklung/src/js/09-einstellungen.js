/* ---------- Einstellungen ---------- */
/** Gruppe wie in den iPhone-Einstellungen: Titel darüber, Karte, Erklärung klein darunter. */
const gruppe = (titel, inhalt, fuss = "", cls = "") => `<section class="igrp ${cls}"><h3>${titel}</h3><div class="karte">${inhalt}</div>${fuss ? `<p class="fuss">${fuss}</p>` : ""}</section>`;
function vBody() {
  let h = "";
  const ms = bodyMonths();
  const vals = ms.map((k, i) => [i, num(st.bodyM[k])]).filter((v) => v[1]);
  if (vals.length >= 2) {
    const a = vals[0][1],
      b = vals[vals.length - 1][1];
    h += `<div class="row"><div class="l">Veränderung<small>${f1(a)} kg → ${f1(b)} kg</small></div><div class="r"><b>${(b - a >= 0 ? "+" : "") + f1(b - a)}</b><small>kg</small></div></div>`;
    h += `<div class="diakarte">${chartBody(vals, ms.length - 1, ms)}</div>`;
  }
  let prev = null;
  ms.forEach((k) => {
    const v = num(st.bodyM[k]);
    const dl = v && prev ? v - prev : null;
    if (v) prev = v;
    const [y, mo] = k.split("-");
    h += `<div class="frow"><span>${new Date(+y, +mo - 1, 1).toLocaleDateString("de-DE", { month: "long", year: "numeric" })}${dl != null ? `<small>${(dl >= 0 ? "+" : "") + f1(dl)} kg</small>` : ""}</span>
    <input inputmode="decimal" data-bodym="${k}" value="${esc(st.bodyM[k] ?? "")}" placeholder="kg"></div>`;
  });
  return gruppe("Körpergewicht", h, "Einmal im Monat, morgens nüchtern – für Relativkraft und DOTS-Punkte. Mit einem Kurzbefehl kommt der Wert auch aus Apple Health.", "form");
}
function chartBody(vals, nx, ms) {
  nx = nx || NW;
  const Wd = 340,
    Hd = 140,
    px = 30,
    py = 12;
  let mn = Math.min(...vals.map((v) => v[1])) - 1,
    mx = Math.max(...vals.map((v) => v[1])) + 1;
  const X = (i) => px + (i * (Wd - px - 8)) / Math.max(1, nx),
    Y = (v) => py + (Hd - 2 * py) * (1 - (v - mn) / (mx - mn));
  let g = `<svg class="chart" viewBox="0 0 ${Wd} ${Hd}" role="img" aria-label="Gewichtsverlauf">`;
  [mn + 1, (mn + mx) / 2, mx - 1].forEach((v) => {
    g += `<line x1="${px}" x2="${Wd - 8}" y1="${Y(v)}" y2="${Y(v)}" stroke="#38383A"/><text x="${px - 4}" y="${Y(v) + 4}" fill="#8D8D93" font-size="10" text-anchor="end">${Math.round(v)}</text>`;
  });
  g += `<polyline fill="none" stroke="var(--gold)" stroke-width="2" points="${vals.map(([w, v]) => X(w) + "," + Y(v)).join(" ")}"/>`;
  vals.forEach(([w, v]) => {
    g += `<circle cx="${X(w)}" cy="${Y(v)}" r="3" fill="var(--gold2)"/>`;
  });
  return diagramm(g + `</svg>`, {
    b: Wd,
    x: vals.map((v) => X(v[0])),
    t: vals.map(([i]) => new Date(+ms[i].split("-")[0], +ms[i].split("-")[1] - 1, 1).toLocaleDateString("de-DE", { month: "long", year: "numeric" })),
    s: [{ c: "var(--gold)", n: "Körpergewicht", y: vals.map((v) => Y(v[1])), v: vals.map((v) => f1(v[1])) }],
  });
}
function vStudios() {
  const list = st.studios;
  const ohne = Object.keys(st.studio).filter((k) => st.studio[k] && (st.studioId[k] || "std") === "std").length;
  const imStudio = st.hauptort.art === "studio",
    besuche = studioBesuche(),
    mehrere = list.length > 1;
  const info = (id) => {
    const b = besuche[id];
    return b ? `${b.n} ${b.n === 1 ? "Besuch" : "Besuche"} · zuletzt ${new Date(b.zuletzt).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })}` : "noch kein Besuch";
  };
  const zuordnen =
    ohne && list.length
      ? gruppe(
          "Ohne Namen",
          `<div class="frow sel"><span>Zählt zu</span><select data-ortwie="std"><option value="">keinem – getrennt führen</option>${list.map((s) => `<option value="${s.id}" ${st.ortWie.std === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></div>`,
          `${ohne === 1 ? "1 Einheit lief" : ohne + " Einheiten liefen"} im „Studio“ ohne Namen. Gewichte und Verlauf davon zählen zum gewählten Studio.`,
        )
      : "";
  return `<section class="igrp"><h3>Hauptort</h3>
   <div class="seg zwei" role="group" aria-label="Hauptort"><button class="${imStudio ? "" : "on"}" data-hauptort="home" aria-pressed="${!imStudio}">Homegym</button><button class="${imStudio ? "on" : ""}" data-hauptort="studio" aria-pressed="${imStudio}">Studio</button></div>
   <p class="fuss">Offene Trainings stehen von selbst auf <b>${imStudio ? esc(studioName(hauptStudio())) : "Homegym"}</b>. Einen einzelnen Tag stellst du unten in der Trainingsansicht um.</p></section>
  ${gruppe(
    mehrere ? "Studios – deine Rangliste" : "Studios",
    `${list
     .map(
       (s, i) =>
         `<div class="row studiorow">${mehrere ? `<b class="rang ${i ? "" : "eins"}">${i + 1}</b>` : ""}<div class="l">${esc(s.name)}<small>${info(s.id)}</small></div>${mehrere ? `<button class="chip x" data-studiorang="${s.id}|-1" ${i ? "" : "disabled"} aria-label="${esc(s.name)} nach oben">↑</button><button class="chip x" data-studiorang="${s.id}|1" ${i < list.length - 1 ? "" : "disabled"} aria-label="${esc(s.name)} nach unten">↓</button>` : ""}<button class="chip x" data-studiodel="${s.id}" aria-label="${esc(s.name)} entfernen">✕</button></div>`,
     )
     .join("")}
   ${mehrere && studiosNachBesuchen().some((s, i) => s !== list[i]) ? `<button class="btn" data-act="studiosort">Nach Besuchen sortieren</button>` : ""}
   <div class="newrow"><input id="newStudio2" placeholder="Neues Studio"><button class="chip on" data-act="studioadd">Anlegen</button></div>`,
    `${mehrere ? "Platz 1 ist dein Haupt-Studio, die Auswahl beim Training folgt dieser Reihenfolge. " : ""}Maschinen führen pro Studio eigene Gewichte, Hinweise und eine eigene Geräteliste.`,
  )}${
    list.length
      ? gruppe(
          "25-kg-Scheiben",
          list.map((s) => `<div class="frow"><span>${esc(s.name)}</span><button class="toggle ${s.s25 ? "on" : ""}" data-scheiben="${s.id}" aria-label="${esc(s.name)} hat 25-kg-Scheiben"></button></div>`).join(""),
          "Ohne 25er wärmst du dich in 20er-Schritten auf: 60 · 100 · 140 kg. Im Homegym gilt der Aufwärm-Start aus „Plan & Zyklus“.",
          "form",
        )
      : ""
  }${zuordnen}`;
}
function vCycles() {
  const cy = st.cycle;
  let h = `<div class="row"><div class="l">Zyklus ${cy}<small>Woche 1 ab ${new Date(st.set.start + "T00:00:00").toLocaleDateString("de-DE")}</small></div></div>
   ${[2, 3]
     .filter((nb) => st.fb[nb] && st.fb[nb].sent)
     .map((nb) => {
       const f = st.fb[nb];
       return `<div class="row"><div class="l">Block-Feedback Block ${nb}<small>${f.use !== false && f.adj ? (f.adj > 0 ? "+1" : "−1") + " Satz je Assistenzübung" : "Volumen wie geplant"}</small></div><button class="chip" data-fbreopen="${nb}">Ändern</button></div>`;
     })
     .join("")}`;
  st.archive
    .slice()
    .reverse()
    .forEach((a) => {
      h += `<div class="row"><div class="l">Zyklus ${a.n}<small>${new Date(a.start + "T00:00:00").toLocaleDateString("de-DE")} – ${new Date(a.end + "T00:00:00").toLocaleDateString("de-DE")} · ${a.sessions} Einheiten</small></div>
     <div class="r"><small style="font-size:12px;color:var(--silver)">KB ${fk(a.start1RM.kb)} → ${a.best.kb ? f1(a.best.kb) : "–"} · BD ${fk(a.start1RM.bd)} → ${a.best.bd ? f1(a.best.bd) : "–"} · KH ${fk(a.start1RM.kh)} → ${a.best.kh ? f1(a.best.kh) : "–"}</small></div></div>`;
    });
  return gruppe("Zyklus", h + `<button class="btn" data-act="cycle">Nächsten Zyklus starten</button>`);
}
function locModeRow(name) {
  const b = baseOf(name);
  if (!isFree(b)) return "";
  const split = st.locMode[b] === "split";
  return `<div class="frow sel"><span>Homegym & Studio<small>Gewichte freier Übungen</small></span><select data-locmode="${esc(b)}"><option value="shared" ${split ? "" : "selected"}>gemeinsam</option><option value="split" ${split ? "selected" : ""}>getrennt</option></select></div>`;
}

/** Link in der Übungsauswahl, der ausgeblendete Übungen des aktuellen Ortes zurückholt. */
function unhideRow() {
  const n = hidList().length;
  return n ? `<button class="linkbtn" data-act="unhide">${n} ausgeblendete ${n === 1 ? "Übung" : "Übungen"} wieder einblenden</button>` : "";
}

/* ---------- Einstellungen: Liste und vier Unterseiten ---------- */
/** Stoppuhr als Strichsymbol (statt des bunten Emojis). */
const UHR = `<svg class="uhr" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4l2.5 2.5M9 2h6M12 2v3M20 13a8 8 0 1 1-16 0 8 8 0 0 1 16 0z"/></svg>`;
const SYM = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const PFEIL_R = `<svg viewBox="0 0 9 15" aria-hidden="true"><path d="M1.5 1.5L7.5 7.5 1.5 13.5"/></svg>`;
const CHEV = `<span class="chev">${PFEIL_R}</span>`;
const PFEIL_U = `<svg class="pfu" viewBox="0 0 14 9" aria-hidden="true"><path d="M1.5 1.5L7 7l5.5-5.5"/></svg>`;
const PFEIL_L = `<svg viewBox="0 0 12 20" aria-hidden="true"><path d="M10 2L2 10l8 8"/></svg>`;
// Name, Symbol, Untertitel, Farbe der Kachel
const SEITEN = [
  ["Training", UHR, "Hinweise, Display, Ton, Zusatz-Rekorde", "orange"],
  ["Plan & Zyklus", SYM('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'), "Startwerte, Pause, Zyklus", "blau"],
  ["Ziele & Körpergewicht", SYM('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8" fill="#fff"/>'), "Ziel-1RM, Gewichtsverlauf", "rot"],
  ["Studios", SYM('<path d="M3.5 11L12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>'), "Hauptort, Rangliste, Geräte", "gruen"],
  ["Daten & Abgleich", SYM('<path d="M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4"/>'), "Automatische Sicherung, iPad, Export", "grau"],
];
function setInput(k, lab, sub, ph = "") {
  const s = st.set;
  return `<div class="frow"><span>${lab}${sub ? `<small>${sub}</small>` : ""}</span><input inputmode="decimal" data-set="${k}" value="${esc(typeof s[k] === "number" ? String(s[k]).replace(".", ",") : (s[k] ?? ""))}" placeholder="${esc(ph)}"></div>`;
}
function secPause() {
  const liste = Object.entries(st.comeback)
    .filter(([, e]) => e.art !== "normal")
    .sort((a, b) => b[0] - a[0]);
  const name = { einstieg: "Wiedereinstieg", block: "Block neu gestartet" };
  const aufhebbar = (w) => !Object.keys(st.sess).some((k) => +k.split("|")[0] >= +w && new Date(st.sess[k].s) >= new Date(st.comeback[w].am));
  return gruppe(
    "Pause · Krankheit",
    `${liste.map(([w, e]) => `<div class="frow"><span>Woche ${w} · ${name[e.art]}${e.art === "block" ? ` (+${e.k} ${e.k === 1 ? "Woche" : "Wochen"})` : ""}<small>eingetragen am ${dshort(new Date(e.am))}</small></span>${aufhebbar(w) ? `<button class="chip" data-comebackaus="${w}">Aufheben</button>` : ""}</div>`).join("")}
   <button class="btn" data-act="pausesheet">Pause eintragen</button>`,
    `Nach ${PAUSE_TAGE} Tagen ohne Training fragt die App von selbst.`,
    "form",
  );
}
function secStartwerte() {
  const s = st.set;
  return gruppe(
    "Startwerte",
    `<div class="frow"><span>Startdatum<small>ein Montag</small></span><input type="date" data-set="start" value="${esc(s.start)}"></div>
   ${setInput("kb", "1RM Kniebeuge", "kg")}${setInput("bd", "1RM Bankdrücken", "kg")}${setInput("kh", "1RM Kreuzheben", "kg")}
   <div class="frow"><span>Dein Name<small>für die Begrüßung</small></span><input data-set="name" value="${esc(s.name || "")}" placeholder="optional"></div>`,
    "",
    "form",
  );
}
function secRechen1RM() {
  const auto = (l, b) => {
    const best = blockBest(l, b - 1);
    return best == null ? "noch offen" : f1(Math.round(blockBase(l, b) * 10) / 10) + " (bestes im Block " + (b - 1) + ": " + f1(Math.round(best * 10) / 10) + ")";
  };
  return gruppe(
    "Rechen-1RM Block 2 & 3",
    `${setInput("kb2", "Kniebeuge Block 2", "automatisch: " + auto("kb", 2), "auto")}${setInput("bd2", "Bankdrücken Block 2", "automatisch: " + auto("bd", 2), "auto")}${setInput("kh2", "Kreuzheben Block 2", "automatisch: " + auto("kh", 2), "auto")}
   ${setInput("kb3", "Kniebeuge Block 3", "automatisch: " + auto("kb", 3), "auto")}${setInput("bd3", "Bankdrücken Block 3", "automatisch: " + auto("bd", 3), "auto")}${setInput("kh3", "Kreuzheben Block 3", "automatisch: " + auto("kh", 3), "auto")}
   ${setInput("fpkb", "Faktor pausierte Kniebeuge", "Anteil vom Kniebeuge-1RM")}${setInput("fpbd", "Faktor pausiertes Bankdrücken", "Anteil vom Bank-1RM")}
   ${setInput("round", "Rundung", "kleinster Gewichtsschritt in kg")}${setInput("wustart", "Aufwärm-Start", "kg – z. B. Stange + 2 × 25 kg")}`,
    "Leer lassen heißt automatisch: dein bestes geschätztes 1RM aus den Topsets des Vorblocks – nur wenn es gestiegen ist, höchstens + 5 %.",
    "form",
  );
}
function secZiele() {
  return gruppe(
    "Ziel-1RM",
    `${[
     ["goalkb", "Kniebeuge"],
     ["goalbd", "Bankdrücken"],
     ["goalkh", "Kreuzheben"],
   ]
     .map(
       ([k, l]) =>
         `<div class="frow"><span>${l}</span><input inputmode="decimal" data-set="${k}" value="${esc(st.set[k] ?? "")}" placeholder="kg"></div>`,
     )
     .join("")}
   <div class="frow"><span>Zieldatum</span><input type="date" data-set="goaldate" value="${esc(st.set.goaldate || "")}"></div>`,
    "Ohne Zieldatum gilt das Ende von Woche 15.",
    "form",
  );
}
function secZusatzRekorde() {
  const zeile = (i) =>
    `<button class="exrow" data-trackpick="${i}" aria-label="Zusatz-Rekord ${i + 1} ändern"><div><b>${st.set.tracked[i] ? nameHtml(st.set.tracked[i]) : `<span class="leer">Übung wählen</span>`}</b></div><div class="r">${CHEV}</div></button>`;
  return gruppe("Zusatz-Rekorde", [0, 1, 2, 3].map(zeile).join(""), "Bestwerte dieser Übungen stehen unter Fortschritt.");
}
function secImTraining() {
  const s = st.set;
  return gruppe(
    "Im Training",
    `<div class="frow"><span>Technik-Hinweise</span><button class="toggle ${s.hideHints ? "" : "on"}" data-toggle="hideHints" aria-label="Technik-Hinweise anzeigen"></button></div>
   <div class="frow"><span>Display immer wach halten</span><button class="toggle ${s.wake ? "on" : ""}" data-toggle="wake" aria-label="Display wach halten"></button></div>
   <div class="frow"><span>Ton am Pausenende</span><button class="toggle ${s.sound ? "on" : ""}" data-toggle="sound" aria-label="Ton am Pausenende"></button></div>`,
    "Einzelne Hinweise blendest du aus, indem du darauf tippst. Während eines Trainings bleibt das Display immer an.",
    "form",
  );
}
function secSicherung() {
  return gruppe(
    "Sicherung als Datei",
    `<button class="btn" data-act="export">Sicherung exportieren</button>
   <button class="btn" data-act="import">Sicherung importieren</button><input type="file" id="impfile" accept="application/json,.json" hidden>
   <button class="btn" data-act="csv">Trainingsdaten als CSV (für Excel)</button>`,
    "Zum Aufheben außerhalb der App, z. B. in iCloud Drive.",
  );
}
/** Selten gebraucht: aufgeklappt nur auf Wunsch. */
function erweitert(k, inhalt) {
  return `<button class="linkbtn mehrzu erw" data-mehr="${k}">${ui.mehr[k] ? "Erweitert ausblenden" : "Erweitert …"}</button>${ui.mehr[k] ? inhalt : ""}`;
}
function secGefahr() {
  return gruppe(
    "Zurücksetzen",
    `<button class="btn" data-act="cfgreset">Sätze & Supersätze zurücksetzen</button>
   <button class="btn danger" data-act="reset">Alle Trainingsdaten löschen</button>`,
  );
}
const SEITE = {
  Training: () => secImTraining() + secZusatzRekorde(),
  "Plan & Zyklus": () => secStartwerte() + secPause() + vCycles() + erweitert("plan", secRechen1RM()),
  "Ziele & Körpergewicht": () => secZiele() + vBody(),
  Studios: () => vStudios(),
  "Daten & Abgleich": () => secAbgleich() + secAutoSicherung() + secSicherung() + erweitert("daten", secGefahr()),
};
function vSet() {
  const g = ui.sgPage;
  if (g)
    return `<button class="iosback" data-sgp="">${PFEIL_L}Einstellungen</button><header class="top"><div class="weekhead"><h2 class="${g.length > 18 ? "lang" : ""}">${esc(g)}</h2></div></header><div class="iospage">${SEITE[g]()}</div>`;
  return `<header class="top"><div class="brand"><h1>Kraftwerk</h1></div><div class="weekhead"><h2>Einstellungen</h2><div class="sub">${esc(syncZeile())}</div></div></header>
  <div class="ioslist">${SEITEN.map(([n, ico, sub, farbe]) => `<button class="iosrow" data-sgp="${esc(n)}"><i class="ico c-${farbe}">${ico}</i><span><b>${esc(n)}</b><small>${sub}</small></span><em>${PFEIL_R}</em></button>`).join("")}</div>
  <div class="about"><span>Über Kraftwerk</span><small>15-Wochen-Powerbuilding · Version ${APPVER}</small><button class="linkbtn" data-act="selftest">Selbsttest</button></div>`;
}

/** Zeichnet die gewählte Ansicht neu. Ansichten lesen den Zustand nur – geschrieben wird ausschließlich in der Bedienung. */
const ANSICHT = { train: () => vTrain(), rec: () => vProg(), set: () => vSet() };
let lastView = "";
function render() {
  if (verschiebt) {
    verschiebt.offen = true; // nachholen, sobald die Übung losgelassen ist
    return;
  }
  _merk = { ex: new Map(), rx: new Map(), tag: {} };
  try {
    zeichne();
  } finally {
    _merk = null;
  }
}
function zeichne() {
  buildDays();
  const app = $("#app");
  const view = ui.tab + "|" + ui.w + "|" + ui.d;
  if (view !== lastView) {
    app.classList.remove("enter");
    void app.offsetWidth;
    app.classList.add("enter");
    lastView = view;
    document.body.classList.remove("navauf");
  }
  document.querySelectorAll("nav.tabs button").forEach((b) => b.classList.toggle("sel", b.dataset.tab === ui.tab));
  app.innerHTML = ANSICHT[ui.tab]();
  if (ui.slideDir) {
    app.classList.remove("slide-l", "slide-r");
    void app.offsetWidth;
    app.classList.add("slide-" + ui.slideDir);
    ui.slideDir = null;
  }
  if (ui.tab === "train") {
    const s = document.querySelector(".wk.sel");
    // nur waagerecht rollen: scrollIntoView würde die Seite zurück nach oben ziehen
    if (s) s.parentNode.scrollLeft = s.offsetLeft - s.parentNode.offsetLeft - (s.parentNode.clientWidth - s.offsetWidth) / 2;
  }
}
/* ==========================================================================
   5 · OBERFLÄCHE
   Kleine Bausteine, die Ansichten und Bedienung gemeinsam nutzen:
   Blatt von unten, Bestätigung, Rückgängig, Hinweis-Einblendung, Haptik.
   ========================================================================== */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

let toastT = null;
function toast(t) {
  const el = $("#toast");
  el.textContent = t;
  el.classList.add("show");
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove("show"), Math.max(1800, 55 * String(t).length));
}
function haptic() {
  try {
    if (navigator.vibrate) navigator.vibrate(12);
    document.getElementById("hapt").click(); // iOS: ein Schalter-Element löst die leichte Haptik aus
  } catch (e) {}
}

