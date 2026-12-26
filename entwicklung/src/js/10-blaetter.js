/* ---------- Blatt von unten ---------- */
/** Zeigt das Blatt mit seinem aktuellen Inhalt. Hohe Blätter starten in halber Höhe und lassen sich hochziehen. */
function showSheet() {
  const sh = $("#sheet");
  if (!sh.classList.contains("show")) {
    // Höhe festlegen, solange das Blatt noch unten außerhalb liegt – sonst ändert sie sich mitten im Hochfahren
    sh.style.transition = "none";
    sh.style.transform = "";
    sh.classList.remove("half", "full");
    sh.classList.toggle("half", sh.scrollHeight > innerHeight * 0.62);
    sh.scrollTop = 0;
    void sh.offsetHeight;
    sh.style.transition = "";
  }
  sh.classList.add("show");
  $("#sheetbg").classList.add("show");
}
function openSheet(html) {
  $("#sheet").innerHTML = html;
  showSheet();
}
function closeSheet() {
  ui.exdOpen = false;
  $("#sheet").classList.remove("show"); // Höhe (half/full) bleibt bis zum nächsten Öffnen, damit das Blatt beim Wegfahren nicht wächst
  $("#sheetbg").classList.remove("show");
}
/** Plan-Platz, zu dem das offene Blatt „Übung anpassen“ gehört. */
const sheetSid = () => $("#sheet").dataset.sid;

/* ---------- Bestätigung als Aktionsblatt ---------- */
let askFertig = null;
/**
 * Fragt nach, bevor etwas Unumkehrbares passiert. Text „Frage? Erläuterung.“ –
 * die Frage wird zur Überschrift und (wenn kurz genug) zur Beschriftung des Knopfs.
 */
function ask(msg) {
  return new Promise((antwort) => {
    const q = String(msg);
    const title = q.split("?")[0] + "?";
    const rest = q.includes("?") ? q.slice(q.indexOf("?") + 1).trim() : "";
    const danger = /lösch|entfern|zurücksetz|verwerf/i.test(q);
    const label = title.replace(/^(Wirklich |Neuen |Neues )/, "").replace(/\?$/, "");
    const a = $("#acts");
    a.innerHTML = `<div class="as-card"><div class="as-msg"><b>${esc(title)}</b>${rest ? `<span>${esc(rest)}</span>` : ""}</div><button class="as-btn ${danger ? "red" : "gold"}" data-as="ok">${esc(label.length < 34 ? label : "Bestätigen")}</button></div><div class="as-card"><button class="as-btn" data-as="no">Abbrechen</button></div>`;
    a.classList.add("show");
    $("#ctxbg").classList.add("show");
    askFertig = (ok) => {
      askFertig = null;
      a.classList.remove("show");
      $("#ctxbg").classList.remove("show");
      antwort(ok);
    };
  });
}

/* ---------- Rückgängig ---------- */
let _undo = null,
  _undoT = null;
/** Merkt sich den Zustand vor einer löschenden Aktion. */
function snapUndo(label) {
  _undo = { s: JSON.stringify(st), label };
}
function showUndo() {
  if (!_undo) return;
  const u = $("#undo");
  u.querySelector("span").textContent = _undo.label;
  u.classList.add("show");
  clearTimeout(_undoT);
  _undoT = setTimeout(() => {
    u.classList.remove("show");
    _undo = null;
  }, 5000);
}
function undo() {
  if (!_undo) return;
  st = JSON.parse(_undo.s);
  _undo = null;
  save();
  render();
  $("#undo").classList.remove("show");
  toast("Wiederhergestellt");
}

/* ---------- Zustand der Oberfläche (wird nicht gespeichert) ---------- */
const ui = {
  tab: "train", // train | rec | set
  mehr: {}, // aufgeklappte Abschnitte der Übersicht
  w: 1, // gewählte Woche
  d: 0, // gewählter Tag
  opt: {}, // eingeblendete optionale Übungen je Tag
  adj: {}, // Vorschlag „restliche Sätze mit … kg“ je Platz
  volPick: {}, // gewählte Option je Volumen-Vorschlag
  asked: {}, // „Alle Sätze geschafft“ wurde für diese Einheit schon gefragt
  ctxCard: null, // Übungskarte, zu der das Kontextmenü offen ist
};

/* ---------- Blätter ---------- */
/** Übungen, die eine Kniebeugebewegung nachahmen – dafür zuerst vorgeschlagen. */
const KNIEBEUGE = /knieb|squat|hackenschmidt|beinpresse/i;
function openSwap(sid) {
  const d = ui.d,
    slot = slotFor(d, sid),
    w = ui.w,
    cur = exName(slot, w);
  const loc = DAYS[d].studio ? "Studio" : "Homegym";
  const alle = ortsListe(slot.g, loc).filter((e) => !hidList().includes(e.n) || e.n === cur);
  // Bei der Kniebeuge-Variante stehen Übungen mit Kniebeugebewegung oben
  const variante = sid === VARIANTE,
    beuge = (e) => !variante || KNIEBEUGE.test(e.n),
    list = alle.filter((e) => beuge(e) && !(variante && e.n === D.MAIN.kb)),
    rest = alle.filter((e) => !beuge(e));
  // Reihenfolge: Plan, beidbeinige Kniebeugen und ihre Maschinen, Beinpressen, einbeinige Formen
  const rang = (e) => (e.n === slot.ex ? 0 : /beinpresse/i.test(e.n) ? 2 : /split|goblet|cyclist|sissy|pistol/i.test(e.n) ? 4 : isMachine(e.n) || /Multipresse/.test(e.n) ? 1 : 3);
  if (variante) list.sort((a, b) => rang(a) - rang(b));
  const zeile = (e) => `<div class="swrap" data-sw="lib|${esc(e.n)}"><div class="swin"><button class="opt ${e.n === cur ? "cur" : ""}" data-pick="${esc(e.n)}"><span class="n">${nameHtml(e.n)}</span>${e.n === slot.ex ? `<span class="o">Plan</span>` : ""}</button></div><button class="swdel" data-del="lib|${esc(e.n)}">Löschen</button></div>`;
  const auswahl = `${list.map(zeile).join("")}${rest.length ? `<div class="addlbl">Weitere Übungen für ${esc(slot.g)}</div>${rest.map(zeile).join("")}` : ""}
   ${unhideRow()}<div class="addrow"><input id="customName" placeholder="Eigene Übung (${esc(slot.g)} · ${loc})"><button data-addcustom="1">Hinzufügen</button></div>`;
  ui.sheetCtx = ["swap", sid];
  $("#sheet").dataset.sid = sid;
  const hier = DAYS[d].studio ? studioName(studioVon(w, d)) : "Homegym";
  const fuss = !variante
    ? ""
    : `Nur für ${esc(hier)}. Getauscht richtet sich das Gewicht danach, was du beim letzten Mal geschafft hast.${loc === "Studio" ? "" : " Maschinen wie Hackenschmidt erscheinen, wenn der Tag auf Studio steht."}`;
  openSheet(`${blattKopf("Übung tauschen", `${esc(slot.g)} · gilt ab Woche ${w}`, sid)}${fuss ? `<p class="fuss oben">${fuss}</p>` : ""}${auswahl}`);
}
/** Seltene Einstellungen einer Übung, die für alle Wochen gelten. */
function openAnpassen(sid) {
  const d = ui.d,
    slot = slotFor(d, sid),
    w = ui.w,
    cur = exName(slot, w),
    c = st.cfg[sid] || {},
    n = c.n ?? slot.n;
  const sl = visSlots(d),
    next = sl[sl.indexOf(slot) + 1],
    max = st.repMax[cur],
    bl = bloecke(d),
    platz = bl.findIndex((b) => b.includes(slot));
  $("#sheet").dataset.sid = sid;
  openSheet(`${blattKopf("Einstellungen", nameHtml(cur), sid)}
   <div class="karte">
   <div class="frow"><span>Sätze<small>in jeder normalen Woche</small></span>${schritte("setn", [n > 1 ? n - 1 : null, n < 6 ? n + 1 : null], n, "Satz")}</div>
   <div class="frow sel"><span>Höchstens Wdh.${max && max.from > st.cycle ? `<small>ab Zyklus ${max.from}</small>` : ""}</span><select data-repsel="${esc(cur)}">${[0, 5, 6, 8, 10, 12, 15]
     .map((x) => `<option value="${x}" ${(x === 0 ? !max : max && max.max === x) ? "selected" : ""}>${x || "frei"}</option>`)
     .join("")}</select></div>
   ${next && !next.t ? `<div class="frow"><span>Supersatz<small>mit ${esc(exName(next, w))}</small></span><button class="toggle ${c.ss ? "on" : ""}" data-ss="1" aria-label="Supersatz"></button></div>` : ""}
   ${platz < 0 ? "" : `<div class="frow"><span>Reihenfolge<small>oder Übung gedrückt halten</small></span>${schritte("move", [platz > 0 ? -1 : null, platz < bl.length - 1 ? 1 : null], null, "Reihenfolge")}</div>`}
   </div>
   <div class="karte">
   <div class="frow sel"><span>Muskelgruppe</span><select data-grpsel="${esc(cur)}">${GROUPS.map((g) => `<option value="${esc(g)}" ${exPrimary(cur, slot) === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></div>
   ${locModeRow(cur)}
   ${MAIN_NAMES.includes(cur) ? "" : `<div class="frow name"><input id="renameIn" value="${esc(cur)}" autocapitalize="sentences" aria-label="Name der Übung"><button class="linkbtn" data-rename="${esc(cur)}">Umbenennen</button></div>`}
   </div>`);
}
/** Kopf eines Blatts: Titel, Unterzeile, rundes Schließen-Kreuz; mit sid führt der Pfeil zurück ins Mehr-Menü der Übung. */
const blattKopf = (titel, unter, sid) =>
  `<div class="grab"></div><div class="blattkopf">${sid ? `<button class="rund" data-blatt="menu|${sid}" aria-label="Zurück">${PFEIL_L}</button>` : ""}<div><h3>${titel}</h3><p>${unter}</p></div><button class="rund" data-act="close" aria-label="Schließen"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg></button></div>`;
/** Zwei Knöpfe nebeneinander wie der iOS-Stepper: „− 3 +“ oder „↑ ↓“ (ohne Zahl). null = gesperrt. */
const schritte = (akt, [ab, auf], zahl, was) => {
  const k = (v, name, d) => `<button data-${akt}="${v ?? ""}" ${v == null ? "disabled" : ""} aria-label="${name}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></button>`;
  return zahl == null
    ? `<div class="schritte">${k(ab, was + " nach oben", "M12 19V5M6 11l6-6 6 6")}${k(auf, was + " nach unten", "M12 5v14M6 13l6 6 6-6")}</div>`
    : `<div class="schritte">${k(ab, was + " weniger", "M6 12h12")}<b>${zahl}</b>${k(auf, was + " mehr", "M12 6v12M6 12h12")}</div>`;
};
/** Wechselt den Inhalt des offenen Blatts: neuer Inhalt schiebt sich herein, die Höhe fährt mit. */
function blattWechsel(zeige, richtung) {
  const sh = $("#sheet"),
    alt = sh.offsetHeight;
  sh.classList.remove("half", "full");
  zeige();
  sh.scrollTop = 0;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const neu = sh.offsetHeight,
    kurve = { duration: 320, easing: "cubic-bezier(.32,.72,0,1)" };
  if (neu !== alt) sh.animate([{ height: alt + "px" }, { height: neu + "px" }], kurve);
  [...sh.children].forEach((el) => el.className !== "grab" && el.animate([{ opacity: 0, transform: `translateX(${richtung * 36}px)` }, { opacity: 1, transform: "none" }], kurve));
}
function openAdd(g) {
  g = g || ui.addg || "Brust";
  ui.addg = g;
  const loc = DAYS[ui.d].studio ? "Studio" : "Homegym";
  const list = ortsListe(g, loc).filter((e) => !hidList().includes(e.n));
  ui.sheetCtx = ["add", g];
  const hier = DAYS[ui.d].studio ? studioName(studioVon(ui.w, ui.d)) : "Homegym";
  $("#sheet").innerHTML = `<div class="grab"></div><h3>Übung hinzufügen</h3><p>Zu „${esc(DAYS[ui.d].name)}“ ab Woche ${ui.w}.</p>
   <div class="addlbl">Gilt für</div><div class="chips cwrap addort"><button class="chip ${ui.addAlle ? "" : "on"}" data-addort="hier">Nur ${esc(hier)}</button><button class="chip ${ui.addAlle ? "on" : ""}" data-addort="alle">Homegym und alle Studios</button></div><div class="addlbl">Muskelgruppe</div>
   <div class="chips cwrap">${GROUPS.map((x) => `<button class="chip ${x === g ? "on" : ""}" data-addg="${esc(x)}">${esc(x)}</button>`).join("")}</div>
   <div style="margin-top:10px">${list.map((e) => `<div class="swrap" data-sw="lib|${esc(e.n)}"><div class="swin"><button class="opt" data-addpick="${esc(e.n)}"><span class="n">${nameHtml(e.n)}</span><span class="o">${esc(e.o)}</span></button></div><button class="swdel" data-del="lib|${esc(e.n)}">Löschen</button></div>`).join("")}</div>
   ${unhideRow()}<div class="addrow"><input id="customName2" placeholder="Eigene Übung (${esc(g)} · ${loc})"><button data-addcustom2="1">Hinzufügen</button></div>
   <button class="btn" data-act="close">Abbrechen</button>`;
  showSheet();
}
/** Auswahl einer Übung für einen Zusatz-Rekord: nach Muskelgruppe, schon trainierte Übungen zuerst. */
function openTrack(i, g) {
  g = g || ui.trkg || (libEntry(st.set.tracked[i]) || {}).g || "Brust";
  ui.trkg = g;
  const trainiert = new Set(exStats().map((e) => e.name));
  const liste = dedupeN([...(LIB[g] || []).map((e) => ({ n: canon(e.n) })), ...st.custom.filter((x) => x.g === g).map((x) => ({ n: x.n }))])
    .map((e) => e.n)
    .filter((n) => !MAIN_NAMES.includes(n) && (n === st.set.tracked[i] || !st.set.tracked.includes(n)))
    .sort((a, b) => trainiert.has(b) - trainiert.has(a));
  openSheet(`<div class="grab"></div><h3>Zusatz-Rekord ${i + 1}</h3><p>Für diese Übung führt die App ein geschätztes 1RM.</p>
   <div class="chips cwrap">${GROUPS.map((x) => `<button class="chip ${x === g ? "on" : ""}" data-trackg="${i}|${esc(x)}">${esc(x)}</button>`).join("")}</div>
   <div style="margin-top:10px">${liste.map((n) => `<button class="opt ${n === st.set.tracked[i] ? "cur" : ""}" data-trackset="${i}|${esc(n)}"><span class="n">${nameHtml(n)}</span>${trainiert.has(n) ? `<span class="o">trainiert</span>` : ""}</button>`).join("")}</div>
   ${st.set.tracked[i] ? `<button class="btn" data-trackset="${i}|">Keinen Zusatz-Rekord an dieser Stelle</button>` : ""}<button class="btn" data-act="close">Abbrechen</button>`);
  $("#sheet").scrollTop = 0;
}
function openRueckblick(w) {
  const r = rueckblick(w),
    ws = [...new Set(sessionsAll().map((s) => s.w))].sort((a, b) => a - b),
    vor = ws.filter((x) => x < w).pop(),
    nach = ws.find((x) => x > w);
  const tage = r.sess
    .map((s) => s.date)
    .filter(Boolean)
    .sort((a, b) => a - b);
  const dm = (dt) => dt.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
  const zeit = tage.length ? " · " + (tage.length > 1 && dm(tage[0]) !== dm(tage[tage.length - 1]) ? dm(tage[0]) + " – " : "") + dm(tage[tage.length - 1]) : "";
  const liste = (zeilen, leer) => (zeilen.length ? `<div class="dlist">${zeilen.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join("")}</div>` : `<p class="lead small">${leer}</p>`);
  const haupt = r.haupt
    .map((x) => {
      const dv = x.e != null && x.vor ? x.e - x.vor.e : null;
      return `<div class="row rbh"><div class="l">${x.n}<small>${
        x.e == null ? "diese Woche kein Topset" : `${fk(num(x.z.kg))} kg × ${esc(x.z.reps || "–")}${x.z.rir !== "" && x.z.rir != null ? " @ RIR " + esc(x.z.rir) : ""}${x.rekord ? " · neuer Bestwert" : x.best ? ` · Bestwert ${f1(x.best.e)} in Woche ${x.best.w}` : ""}`
      }</small></div><div class="r"><b>${x.e != null ? f1(x.e) : "–"}</b><small>${dv == null ? "e1RM in kg" : `<span class="${dv >= 0 ? "gain" : "neg"}">${(dv >= 0 ? "+" : "−") + f1(Math.abs(dv))}</span> zu Woche ${x.vor.w}`}</small></div></div>`;
    })
    .join("");
  const vol = Object.entries(TARGET)
    .map(([mu, [lo, hi]]) => {
      const v = r.vol[mu] || 0;
      return `<div class="${v < lo ? "unter" : v > hi ? "ueber" : ""}"><span>${esc(mu)}</span><b>${fk(v)}</b><i>${lo}–${hi}</i></div>`;
    })
    .join("");
  openSheet(`<div class="grab"></div><h3>Wochenrückblick</h3><p>Woche ${w} · ${r.P.deload ? "Deload" : "Block " + r.P.block + " · " + esc(r.P.phase)}${zeit}</p>
   <div class="rbnav">${vor ? `<button class="chip" data-rueck="${vor}">‹ Woche ${vor}</button>` : "<span></span>"}${nach ? `<button class="chip" data-rueck="${nach}">Woche ${nach} ›</button>` : ""}</div>
   <div class="stats"><div><b>${r.sess.length}</b><span>Einheiten</span></div><div><b>${r.dauer ? (Math.round((r.dauer / 36e5) * 10) / 10).toLocaleString("de-DE") : "–"}</b><span>Stunden</span></div><div><b>${r.saetze}</b><span>Sätze</span></div></div>
   ${r.offen.length ? `<p class="lead small" style="margin-top:8px">Noch offen: ${r.offen.map(esc).join(", ")}</p>` : ""}
   <div class="grp">Hauptübungen · geschätztes 1RM</div>${r.P.deload ? `<p class="lead small">Deload-Woche: bewusst leichter, zählt nicht für Bestwerte.</p>` : haupt}
   <div class="grp">Rekorde</div>${liste(r.rekorde, "Diese Woche kein neuer Bestwert.")}
   <div class="grp">Stockt</div>${r.stockt.length ? r.stockt.map(([a, b]) => `<div class="row"><div class="l">${esc(a)}<small>${esc(b)}</small></div></div>`).join("") : `<p class="lead small">Nichts – alles bewegt sich.</p>`}
   <div class="grp">Erledigte Sätze je Muskelgruppe</div><div class="rbvol">${vol}</div><p class="lead small" style="margin-top:6px">Rechts der Zielbereich pro Woche. Mitarbeitende Muskeln zählen halb.</p>
   <button class="btn" data-act="close">Schließen</button>`);
  $("#sheet").scrollTop = 0;
}
function openWeekPick() {
  const cw = currentWeek();
  $("#sheet").innerHTML = `<div class="grab"></div><h3>Woche wählen</h3><p>Zum Ansehen oder Nachtragen – dein laufendes Training bleibt erhalten.</p>
   ${WK.map((r, i) => {
     const x = i + 1,
       dl = r[1] === "Deload",
       n = [0, 1, 2].filter((d) => dayDone(x, d).done).length;
     return `<button class="opt ${x === ui.w ? "cur" : ""}" data-weekgo="${x}"><span class="n">Woche ${x} · ${dl ? "Deload" : "Block " + r[0] + " · " + r[1]}${x === cw ? ' <span class="muted">· aktuell</span>' : ""}</span><span class="o ${weekDone(x) ? "gain" : ""}">${dshort(weekDate(x))} · ${n}/3</span></button>`;
   }).join("")}
   <button class="btn" data-act="close">Schließen</button>`;
  showSheet();
}
function openStudioPick() {
  const list = st.studios;
  $("#sheet").innerHTML =
    `<div class="grab"></div><h3>Wo trainierst du heute?</h3><p>Maschinen haben pro Studio eigene Gewichte, Hinweise und Geräteliste.</p>
   ${list.map((s) => `<button class="opt" data-studiopick="${s.id}"><span class="n">${esc(s.name)}</span>${s.id === st.curStudio ? `<span class="o">zuletzt</span>` : ""}</button>`).join("")}
   <div class="newrow"><input id="newStudio" placeholder="Neues Studio, z. B. FitX Nordhorn"><button class="chip on" data-act="studionew">Anlegen</button></div>
   ${list.length ? "" : `<button class="btn" data-studiopick="std">Ohne Namen weiter</button>`}<button class="btn" data-act="close">Abbrechen</button>`;
  showSheet();
}
function openCycle() {
  const pr = cycleProposal(),
    cy = st.cycle;
  $("#sheet").innerHTML =
    `<div class="grab"></div><h3>Zyklus ${cy + 1} starten</h3><p>Neue Startwerte aus deinen besten e1RMs (abgerundet). Übungsauswahl, Reihenfolge, Satzzahlen, Notizen und Ziele bleiben. Die Trainingsdaten von Zyklus ${cy} werden archiviert.</p>
   <div class="form">${[
     ["kb", "Kniebeuge"],
     ["bd", "Bankdrücken"],
     ["kh", "Kreuzheben"],
   ]
     .map(
       ([l, n]) =>
         `<div class="frow"><span>${n}<small>bisher ${fk(num(st.set[l]))} kg</small></span><input inputmode="decimal" id="nc_${l}" value="${fk(pr[l])}"></div>`,
     )
     .join("")}
   <div class="frow"><span>Start Woche 1</span><input type="date" id="nc_start" value="${iso(nextMonday())}"></div></div>
   <button class="btn gold" data-act="cyclego">Zyklus ${cy + 1} starten</button><button class="btn" data-act="close">Abbrechen</button>`;
  showSheet();
}
function openExDetail(name) {
  const e = exStats().find((x) => x.name === name);
  if (!e) return;
  const ws = Object.keys(e.weeks)
    .map(Number)
    .sort((a, b) => a - b);
  const vals = ws.map((w) => e.weeks[w].kg);
  const mn = Math.min(...vals),
    mx = Math.max(...vals);
  const Wd = 340,
    Hd = 150,
    px = 34,
    py = 14;
  const X = (w) => px + ((w - 1) * (Wd - px - 10)) / (NW - 1),
    Y = (v) => py + (Hd - 2 * py) * (1 - (v - mn) / (mx - mn || 1));
  let g = `<svg class="chart" viewBox="0 0 ${Wd} ${Hd}">`;
  [...new Set([mn, mx])].forEach((v) => {
    g += `<line x1="${px}" x2="${Wd - 8}" y1="${Y(v)}" y2="${Y(v)}" stroke="#38383A"/><text x="${px - 4}" y="${Y(v) + 4}" fill="#8D8D93" font-size="10" text-anchor="end">${fk(v)}</text>`;
  });
  g +=
    `<polyline fill="none" stroke="var(--gold)" stroke-width="2" points="${ws.map((w) => X(w) + "," + Y(e.weeks[w].kg)).join(" ")}"/>` +
    ws.map((w) => `<circle cx="${X(w)}" cy="${Y(e.weeks[w].kg)}" r="3.5" fill="var(--gold2)"/>`).join("");
  g += `<text x="${px}" y="${Hd - 1}" fill="#8D8D93" font-size="10">W1</text><text x="${Wd - 8}" y="${Hd - 1}" fill="#8D8D93" font-size="10" text-anchor="end">W${NW}</text></svg>`;
  $("#sheet").innerHTML = `<div class="grab"></div><h3>${nameHtml(name)}</h3><p>${esc(e.g)} · Bestwert ${fk(e.best)} kg · ${e.n} Sätze</p>${diagramm(g, { b: Wd, x: ws.map(X), t: ws.map((w) => "Woche " + w + (W(w).deload ? " · Deload" : "")), s: [{ c: "var(--gold)", n: name, y: ws.map((w) => Y(e.weeks[w].kg)), v: ws.map((w) => fk(e.weeks[w].kg) + (e.weeks[w].reps ? " × " + e.weeks[w].reps : "")) }] })}
   <div style="margin-top:8px">${ws
     .slice()
     .reverse()
     .map(
       (w) =>
         `<div class="row"><div class="l">Woche ${w}${W(w).deload ? " · Deload" : ""}</div><div class="r"><b style="font-size:18px">${fk(e.weeks[w].kg)} kg</b><small>× ${esc(e.weeks[w].reps || "–")}</small></div></div>`,
     )
     .join("")}</div>
   ${locModeRow(name) ? `<div class="exdloc">${locModeRow(name)}</div>` : ""}<button class="btn" data-act="close">Schließen</button>`;
  ui.exd = name;
  ui.exdOpen = true;
  showSheet();
}
function openSessDetail(w, d) {
  const day = daysFor(w)[d];
  const s = st.sess[w + "|" + d],
    dt = sessDate(w, d),
    fv = st.form[w + "|" + d];
  let h = `<div class="grab"></div><h3>${esc(day.pull ? "Pull" : day.split ? "Push" : day.tag)} · Woche ${w}</h3><p>${dt ? dt.toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "long" }) : ""}${s && s.e ? " · " + fmtDur(new Date(s.e) - new Date(s.s)) : ""}${fv ? " · Form " + fv : ""}</p>`;
  day.slots.forEach((sl) => {
    const L = getLog(w, d, sl.id);
    if (!L || !L.sets.some((z) => z.ok)) return;
    h += `<div class="row"><div class="l">${nameHtml(exName(sl, w))}<small>${esc(sl.art)}</small></div><div class="r" style="max-width:55%"><small style="font-size:13px;color:var(--silver)">${L.sets
      .filter((z) => z.ok)
      .map((z) => (z.kg || "–") + " × " + (z.reps || "–"))
      .join(" · ")}</small></div></div>`;
  });
  const nt = st.notes[w + "|" + d];
  if (nt) h += `<p style="margin-top:12px;color:var(--silver)">✎ ${esc(nt)}</p>`;
  h += `<button class="btn gold" data-jump="${w}|${d}">Zur Einheit springen</button><button class="btn" data-act="close">Schließen</button>`;
  $("#sheet").innerHTML = h;
  showSheet();
}
/** „⋯“ an der Übung (oder Kopf antippen): oben, was man ändert, dann Unterseiten, unten Weglassen und Entfernen. */
function openMore(sid) {
  const slot = slotFor(ui.d, sid);
  if (!slot) return;
  const w = ui.w,
    main = !!slot.t,
    nm = exName(slot, w),
    n = rx(slot, w).sets,
    ps = (st.cfg[sid] || {}).ps,
    p = prioOf(slot);
  const zeile = (a, titel) => `<button class="frow" data-blatt="${a}|${sid}"><span>${titel}</span>${CHEV}</button>`;
  const wahl = (titel, akt, liste, an) => `<div class="frow sel"><span>${titel}</span><select data-${akt}="${sid}">${liste.map(([v, x]) => `<option value="${v}" ${v === an ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></div>`;
  const pausen = [60, 90, 120, 150, 180, 210, 240, 300].map((s) => [s, mmss(s) + " min"]);
  openSheet(`${blattKopf(nameHtml(nm), `${esc(slot.art)} · ${esc(main ? slot.g : exPrimary(nm, slot))}`)}
    <div class="karte">
    ${slot.t === "TOP" ? "" : `<div class="frow"><span>Sätze<small>nur Woche ${w}</small></span>${schritte("satz", [n > 1 ? "weniger|" + sid : null, "mehr|" + sid], n, "Satz")}</div>`}
    ${wahl("Pause", "pausesel", [["plan", slot.p ? `Plan (${slot.p})` : "Plan"], ...pausen], ps ?? "plan")}
    ${wahl("Priorität", "priosel", [[1, "1 · immer"], [2, "2 · mittel"], [3, "3 · zuerst weg"]], p)}
    </div>
    <div class="karte">
    ${main && sid !== VARIANTE ? "" : zeile("swap", "Übung tauschen")}
    ${zeile("hint", "Hinweise")}
    ${main ? "" : zeile("opt", "Einstellungen")}
    </div>
    <div class="karte">
    <button class="btn" data-skip="${sid}">Heute überspringen</button>
    ${main || slot.fest ? "" : `<button class="btn danger" data-del="ex|${sid}">Ab Woche ${w} entfernen</button>`}
    </div>`);
}

/* ==========================================================================
   6 · BEDIENUNG
   Alles, was auf Tippen, Eingaben und Gesten reagiert. Nur hier wird der Zustand geändert.
   ========================================================================== */

