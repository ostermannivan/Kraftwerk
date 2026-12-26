/* ---------- Training ---------- */
function vTrain() {
  if (!st.onboarded) return vWelcome();
  const w = ui.w,
    P = W(w),
    d = ui.d,
    day = DAYS[d];
  const from = weekDate(w),
    to = weekDate(w, 6);
  const coreDone = [0, 1, 2].filter((x) => dayDone(w, x).done).length;
  const ss0 = sessOf(w, d);
  if (ss0 && !ss0.e) return vTrainLaeuft(w, d);
  let h = `<header class="top"><div class="brand"><h1>Kraftwerk</h1><span class="today">${dshort(from)} – ${dshort(to)}</span></div>${plateRing(coreDone)}
   <div class="weekhead"><h2><button class="wkpick" data-wkpick="1">Woche ${w} <i>▾</i></button>${P.deload ? ' <span class="dl">Deload</span>' : ""}</h2>
   <div class="sub">${st.cycle > 1 ? "Zyklus " + st.cycle + " · " : ""}Block ${P.block} – ${P.deload ? "Erholung" : P.phase}${studioAn(w, d) && !DAYS[d].split && !DAYS[d].pull ? ` <span class="trialpill studio">${esc(studioName(locOf(w, d)))}</span>` : ""}</div></div>
</header>`;
  const laeuft = runBanner(w, d);
  if (laeuft) h += laeuft.replace("stickclock", "stickclock fest");
  h +=
    `<div class="navslim"><div class="ns-in"><button class="ns-t" data-act="navauf" aria-label="Woche und Tag wählen">${esc(DAYS[d].pull ? "Pull" : DAYS[d].split ? "Push" : DAYS[d].tag)} · Woche ${w}${PFEIL_U}</button>${laeuft}</div></div><div class="navfull"><div class="weeks">` +
    WK.map((r, i) => {
      const x = i + 1;
      return `<button class="wk ${x === w ? "sel" : ""} ${weekDone(x) ? "done" : ""} ${x === currentWeek() ? "now" : ""}" data-week="${x}" aria-label="Woche ${x}">${x}</button>`;
    }).join("") +
    `</div>`;
  const sp_ = st.wsplit[w];
  const disp = tagFolge(w);
  h +=
    `<div class="days" style="grid-template-columns:repeat(${disp.length},1fr)">` +
    disp
      .map((i) => [DAYS[i], i])
      .map(([dd, i]) => {
        const s = dayDone(w, i);
        const opt = dd.optional && !started(w, i) && i !== d;
        const lab = dd.pull ? "Pull" : dd.split ? "Push" : dd.tag;
        const sub = dd.gk ? dd.gk.map((i) => BASE_DAYS[i].tag).join("+") : dd.pull || dd.split ? (DAYS[sp_] || {}).tag || "" : "";
        return `<button class="day ${i === d ? "sel" : ""} ${s.done ? "done" : ""} ${opt ? "optx" : ""}" data-day="${i}"><b>${lab}</b><span>${s.done ? "✓ " + ((d_) => (d_ ? d_.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }) : ""))(sessDate(w, i)) : s.ok ? s.ok + "/" + s.all : (dd.optional ? "optional" : sub || "offen")}</span></button>`;
      })
      .join("") +
    `</div></div>`;
  if (P.deload && (w === 5 || w === 10)) h += vFeedback(P.block + 1);
  if (day.optional && !started(w, d)) h += `<p class="lead small">Optionaler Tag – zählt erst, sobald du den ersten Satz abhakst.</p>`;
  if (day.pull) h += `<p class="lead small">Zusätzliche Pull-Einheit dieser Woche.</p>`;
  if (st.comeback[w] && st.comeback[w].art !== "normal")
    h += `<p class="lead small pausehinweis">${st.comeback[w].art === "einstieg" ? "Wiedereinstieg nach der Pause: Hauptübungen diese Woche leichter (mehr Reserve, Backoff −5 %)." : `Block ${W(w).block} nach der Pause neu gestartet – der Plan ist ${st.comeback[w].k} ${st.comeback[w].k === 1 ? "Woche" : "Wochen"} länger.`}</p>`;
  if (day.gk) h += `<p class="lead small">${day.gk.map((i) => BASE_DAYS[i].tag).join(" und ")} dieser Woche zusammengelegt: erst ${esc(D.MAIN[day.gk.includes(3) ? "kh" : "kb"].replace(/ \(.*/, ""))}, dann Bankdrücken, danach die Grundübungen.</p>`;
  const canPlace = !day.pull && !day.split && BASE_DAYS[d].studio;
  if (weekDone(NW))
    h += `<div class="cyclecard"><b>Zyklus ${st.cycle} geschafft.</b><span>Bereit für die nächste Runde mit neuen Startwerten?</span><button class="chip on" data-act="cycle">Nächsten Zyklus starten</button></div>`;
  h += vBackupNote();
  h += vPauseKarte(w, d);
  h += vStatus(w, d);
  h += vSession(w, d);
  h += vUebungen(w, d);
  h += vSessionFoot(w, d);
  return h + vEinheit(w, d, canPlace);
}
/** Unter den Übungen: was sich an dieser Einheit umstellen lässt – Ort, Zusammenlegen, Aufteilen. */
function vEinheit(w, d, canPlace) {
  const day = DAYS[d],
    sp = st.wsplit[w],
    gk = st.wmerge[w],
    offen = !started(w, d),
    z = [];
  const zeile = (attr, titel, sub) => z.push(`<button class="frow" ${attr}><span>${titel}<small>${sub}</small></span>${CHEV}</button>`);
  if (canPlace && offen) {
    if (studioAn(w, d)) {
      zeile('data-place="home"', "Im Homegym trainieren", "statt " + esc(studioName(locOf(w, d))));
      if (st.studios.length > 1) zeile('data-place="studio"', "Anderes Studio wählen", `${st.studios.length} Studios`);
    } else zeile('data-place="studio"', "Im Studio trainieren", "mit den Geräten dort");
  }
  if (day.gk && offen) zeile('data-wmerge="off"', "Ganzkörper aufheben", `wieder ${day.gk.map((i) => BASE_DAYS[i].tag).join(" und ")} einzeln`);
  if (sp == null && gk == null && d <= 2 && offen && !started(w, d + 1)) zeile(`data-wmerge="${d}"`, "Zu Ganzkörper zusammenlegen", `weniger Zeit: ${BASE_DAYS[d].tag} und ${BASE_DAYS[d + 1].tag} in einem Training`);
  if ((d === 0 || d === 2) && gk == null) {
    if (sp === d) zeile('data-wsplit="off"', "Push/Pull aufheben", `wieder ein Training ${BASE_DAYS[d].tag}`);
    else zeile(`data-wsplit="${d}"`, "In Push und Pull aufteilen", `mehr Zeit: ${BASE_DAYS[d].tag} auf zwei Tage`);
  }
  return z.length ? `<div class="einheit">${gruppe("Diese Einheit", z.join(""))}</div>` : "";
}
/** Während das Training läuft: schlichter Kopf (Einheit, Sätze, Uhr, Beenden) und die Übungen – sonst nichts. */
function vTrainLaeuft(w, d) {
  const s = sessOf(w, d),
    dd = dayDone(w, d),
    day = DAYS[d];
  const rest = dd.all ? Math.max(0, Math.round((dauer(w, d, prioWahl(w, d)) * (dd.all - dd.ok)) / dd.all)) : 0;
  const titel = (day.pull ? "Pull" : day.split ? "Push" : day.tag) + " · Woche " + w;
  return `<div class="runhead ${s.ps ? "steht" : ""}"><button class="rh-l" data-act="navauf" aria-label="${esc(titel)} – Woche und Tag wählen"><b>${esc(titel)}${PFEIL_U}</b><span>${s.ps ? `Pause seit ${new Date(s.ps).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}` : `${dd.ok} / ${dd.all} Sätze${dd.ok < dd.all ? ` · noch ${rest} min` : ""}`}</span></button>
    <b class="clock" data-clock="${w}|${d}">${fmtClock(sessDauer(s))}</b><button class="rund pausek" data-sess="pause" aria-label="${s.ps ? "Training fortsetzen" : "Training pausieren"}">${s.ps ? ICON_WEITER : ICON_PAUSE}</button><button class="rund pausek" data-sess="end" aria-label="Training beenden">${ICON_STOPP}</button>
    <i class="rhbar" style="width:${dd.all ? (100 * dd.ok) / dd.all : 0}%"></i></div>
    <div class="navfull rhnav"><button class="rhw" data-week="${w - 1}" ${w <= 1 ? "disabled" : ""} aria-label="Vorige Woche">‹</button><button class="rhw cur" data-wkpick="1">W${w}</button><button class="rhw" data-week="${w + 1}" ${w >= NW ? "disabled" : ""} aria-label="Nächste Woche">›</button>
    <span class="rhsep"></span>${tagFolge(w)
      .map((i) => {
        const x = DAYS[i],
          dn = dayDone(w, i);
        return `<button class="rhd ${i === d ? "cur" : ""} ${dn.done ? "done" : ""}" data-day="${i}">${esc(x.pull ? "Pull" : x.split ? "Push" : x.tag)}</button>`;
      })
      .join("")}</div>${vUebungen(w, d)}`;
}
/** Die Übungen eines Tages, mit optionalen Übungen, Supersätzen, Notizen. */
function vUebungen(w, d) {
  const day = DAYS[d];
  let h = "";
  const ok_ = ui.opt[w + "|" + d];
  let optShown = false;
  const weg = (x) => exName(x, w) != null && !isSkipped(w, d, x.id) && !slotStarted(w, d, x) && prioOf(x) > prioWahl(w, d);
  const aus = day.slots.filter((x) => weg(x) && !x.opt);
  const sichtbar = visSlots(d, w);
  const imSupersatz = new Set();
  day.slots.forEach((slot) => {
    if (weg(slot) || imSupersatz.has(slot.id)) return;
    const ss = slot.t ? null : ssInfo(slot, d);
    if (ss && ss.pos === 1 && sichtbar[sichtbar.indexOf(slot) + 1] === ss.other && sichtbar.includes(slot)) {
      imSupersatz.add(ss.other.id);
      h += vSuperset(slot, ss.other, w, d);
      return;
    }
    if (slot.opt && exName(slot, w) != null && !ok_ && !slotStarted(w, d, slot)) {
      if (!optShown) {
        const opt = day.slots.filter((s) => s.opt && exName(s, w) != null && !weg(s));
        const was = opt.every((s) => s.t) ? opt.map((s) => s.art).join(", ") : opt.length + " optionale Beinübungen";
        h += `<button class="optbtn" data-opt="1">+ ${esc(was)}${opt.every((s) => s.t) ? " (optional)" : ""}</button>`;
        optShown = true;
      }
      return;
    }
    if (slot.opt && ok_ && !optShown) {
      h += `<button class="optbtn on" data-opt="0">Optionale Übungen ausblenden</button>`;
      optShown = true;
    }
    h += vSlot(slot, w, d);
  });
  if (aus.length) h += `<p class="ausinfo">Heute ausgeblendet: ${aus.map((x) => esc(exName(x, w)) + " · P" + prioOf(x)).join(", ")}</p>`;
  h += `<button class="addex" data-act="addex">+ Übung hinzufügen</button>`;
  const nk = w + "|" + d;
  h += `<div class="sec note"><h3>Notizen</h3><textarea data-note="${nk}" placeholder="Technik, Schlaf, Besonderheiten …">${esc(st.notes[nk] || "")}</textarea></div>`;
  h += `<p class="quote">${esc(D.QUOTES[(w * 4 + d) % D.QUOTES.length])}</p>`;
  return h;
}
function vWelcome() {
  const s = st.set;
  return `<header class="top"><div class="brand"><h1>Kraftwerk</h1></div><div class="weekhead"><h2>Willkommen</h2>
   <div class="sub">15 Wochen Powerbuilding: drei feste Tage mit Bankdrücken, Kniebeuge und pausiertem Bankdrücken – Kreuzheben als optionaler vierter Tag.</div></div></header>
   <div class="sec form"><h3>Deine Startwerte</h3><p class="lead">Echtes 1RM oder aus einem harten 3–5er-Satz geschätzt. Im Zweifel lieber etwas tiefer.</p>
   <div class="frow"><span>Startdatum<small>ein Montag</small></span><input type="date" data-set="start" value="${esc(s.start)}"></div>
   <div class="frow"><span>1RM Bankdrücken<small>kg</small></span><input inputmode="decimal" data-set="bd" value="${fk(s.bd)}"></div>
   <div class="frow"><span>1RM Kniebeuge<small>kg</small></span><input inputmode="decimal" data-set="kb" value="${fk(s.kb)}"></div>
   <div class="frow"><span>1RM Kreuzheben<small>kg</small></span><input inputmode="decimal" data-set="kh" value="${fk(s.kh)}"></div>
   <div class="frow"><span>Aufwärm-Start<small>kg – erster Aufwärmsatz</small></span><input inputmode="decimal" data-set="wustart" value="${fk(s.wustart)}"></div>
   <div class="frow"><span>Dein Name<small>optional, für die Begrüßung</small></span><input data-set="name" value="${esc(s.name || "")}" style="text-align:left"></div>
   <button class="btn gold" data-act="onboard">Plan starten</button>
   <p class="lead small" style="margin-top:12px">Alles lässt sich später unter „Einstellungen“ ändern. Deine Daten bleiben nur auf diesem Gerät.</p></div>`;
}
function vFeedback(nb) {
  const f = st.fb[nb] || { a: [null, null, null, null], use: true };
  const adj = fbCalc(f);
  if (f.sent) return "";
  let h = `<section class="fb"><div class="fbtop"><h3>Block-Feedback</h3><button class="linkbtn" data-fbsend="${nb}|0">Ausblenden</button></div><p class="lead">Vier kurze Fragen zu Block ${nb - 1}. Daraus stellt der Plan das Assistenzvolumen für Block ${nb} ein.</p>`;
  FBQ.forEach((q, qi) => {
    h += `<div class="fbq"><span>${q[0]}</span><div class="chips cwrap">${q[1].map((o, oi) => `<button class="chip ${f.a[qi] === oi ? "on" : ""}" data-fb="${nb}|${qi}|${oi}">${o[0]}</button>`).join("")}</div></div>`;
  });
  if (adj != null) {
    const txt =
      adj > 0
        ? "+1 Satz je Assistenzübung – du verträgst mehr."
        : adj < 0
          ? "−1 Satz je Assistenzübung – Erholung geht vor."
          : "Volumen halten – passt so.";
    h += `<div class="fbres"><b>${txt}</b>${f.a[2] === 2 ? "<br><span class='muted'>Bei deutlichen Beschwerden: betroffene Übung über „⋯“ tauschen.</span>" : ""}</div>
    <div class="fbbtns"><button class="btn gold" data-fbsend="${nb}|1">Für Block ${nb} übernehmen</button><button class="btn" data-fbsend="${nb}|0">Ohne Anpassung weiter</button></div>`;
  }
  return h + `</section>`;
}
function vBackupNote() {
  const now = new Date(),
    today = iso(now);
  if (st.backupSnooze === today) return "";
  // Mit funktionierendem Abgleich liegt ohnehin eine Kopie auf GitHub – dann keine Erinnerung
  const sy = syncInfo();
  if (syncDaten() && sy.zuletzt && !sy.fehler && now - new Date(sy.zuletzt) < 8 * 864e5) return "";
  const last = st.lastBackup ? new Date(st.lastBackup) : null;
  const days = last ? Math.floor((now - last) / 864e5) : null;
  const due =
    (now.getDay() === 0 && (!last || iso(last) !== today) && (days == null || days >= 1)) ||
    (days != null && days > 8) ||
    (days == null && Object.keys(st.log).length > 0 && now.getDay() === 0);
  if (!due) return "";
  return `<div class="bknote"><div><b>${now.getDay() === 0 ? "Sonntag – Zeit für die Sicherung" : "Deine Sicherung ist überfällig"}</b><span>${last ? "Letzte Sicherung vor " + days + (days === 1 ? " Tag" : " Tagen") : "Noch keine Sicherung"} · am besten in iCloud Drive speichern</span></div>
    <div class="bkbtns"><button class="chip on" data-act="export">Jetzt sichern</button><button class="chip" data-act="bksnooze">Später</button></div></div>`;
}
function vStatus(w, d) {
  const last = sessionsAll()[0];
  return `<div class="status"><div><span>Zuletzt trainiert</span><b>${last ? relDay(last.date) + " · " + esc(last.tag) : "noch nie – los geht’s"}</b></div>${vDauer(w, d)}</div>`;
}
/** Nach einer längeren Pause: Wie geht es weiter? (Wiedereinstieg, Block neu starten, normal weiter) */
function pauseOptionen(w) {
  const k = neustartWochen(w),
    P = W(w);
  return `<button class="mitem" data-comeback="einstieg"><span class="mi">↘</span><span class="mt"><b>Wiedereinstieg</b><small>Woche ${w}: Kniebeuge, Bank, Kreuzheben leichter (mehr Reserve, Backoff −5 %)</small></span></button>
    ${k > 0 ? `<button class="mitem" data-comeback="block"><span class="mi">↺</span><span class="mt"><b>Block ${P.block} neu starten</b><small>ab Woche ${w} wieder „Einstieg“ · Plan wird ${k} ${k === 1 ? "Woche" : "Wochen"} länger</small></span></button>` : ""}
    <button class="mitem" data-comeback="normal"><span class="mi">→</span><span class="mt"><b>Normal weiter</b><small>wie geplant</small></span></button>`;
}
function vPauseKarte(w, d) {
  const t = pauseFrage(w, d);
  if (!t) return "";
  return `<div class="pausekarte"><b>${t} Tage ohne Training</b><p>Nach einer Pause ist die Kraft oft nicht ganz da. Wie willst du weitermachen? Assistenzen laufen in jedem Fall normal weiter – ein schwächeres erstes Mal zählt nicht als Rückschritt.</p>${pauseOptionen(w)}</div>`;
}
const PRIONAME = { 3: "Alle Übungen", 2: "Prio 1 + 2", 1: "Nur Prio 1" };
function vSession(w, d) {
  return sessOf(w, d) ? "" : `<button class="btn gold startbtn" data-sess="start">▶  Training starten</button>`;
}
/** Dezente Zeile im Status: geschätzte Dauer und Auswahl – antippen öffnet „Schaffst du heute alle Übungen?“. */
function vDauer(w, d) {
  const s = sessOf(w, d);
  if (s && s.e) return "";
  const wahl = prioWahl(w, d);
  return `<button class="durchip ${wahl < 3 ? "on" : ""}" data-act="prioblatt">ca. ${dauer(w, d, wahl)} min · ${PRIONAME[wahl]} ▾</button>`;
}
function openPrio() {
  const w = ui.w,
    d = ui.d,
    wahl = prioWahl(w, d);
  const zahl = (p) => DAYS[d].slots.filter((x) => zaehlt(w, d, x, p) && !(x.opt && !slotStarted(w, d, x))).length;
  $("#sheet").innerHTML = `${blattKopf(`Schaffst du heute alle Übungen?`, `Bei wenig Zeit nur die wichtigsten – der Tag gilt dann trotzdem als geschafft.`)}
   ${[3, 2, 1].map((p) => `<button class="opt ${p === wahl ? "cur" : ""}" data-pwahl="${p}"><span class="n">${PRIONAME[p]}</span><span class="h">${zahl(p)} Übungen · ca. ${dauer(w, d, p)} min</span></button>`).join("")}
   <p class="small" style="margin-top:14px">Priorität einer Übung ändern: über „⋯“ an der Übung.</p>`;
  showSheet();
}
function vSessionFoot(w, d) {
  const s = sessOf(w, d);
  if (!s) return "";
  if (!s.e) return `<button class="linkbtn" data-sess="discard">Trainingszeit zurücksetzen</button>`;
  const ds = new Date(s.s),
    de = new Date(s.e);
  const tf = (x) => x.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  return `<div class="donefoot"><span>✓ Abgeschlossen am ${ds.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" })} · ${tf(ds)}–${tf(de)} Uhr · ${fmtDur(sessDauer(s))}${s.p >= 6e4 ? ` + ${fmtDur(s.p)} Pause` : ""}${st.studio[w + "|" + d] ? " · " + esc(studioName(locOf(w, d))) : ""}</span><button class="linkbtn" data-sess="resume">Training fortsetzen</button><button class="linkbtn" data-sess="discard">Zeit zurücksetzen</button></div>`;
}
function runBanner(w, d) {
  const k = runningSess();
  if (!k || k === w + "|" + d) return "";
  const [rw, rd] = k.split("|").map(Number);
  return `<div class="stickclock"><span>W${rw} · ${esc((daysFor(rw)[rd] || {}).tag || "")}</span><b class="clock" data-clock="${k}">${fmtClock(sessDauer(st.sess[k]))}</b><button class="chip" data-jump="${rw}|${rd}">Zurück</button></div>`;
}
function plateRing(n) {
  const R = 25,
    C = 2 * Math.PI * R,
    seg = C / 3,
    gap = 5;
  let arcs = "";
  for (let k = 0; k < 3; k++) {
    const on = k < n;
    arcs += `<circle cx="32" cy="32" r="${R}" fill="none" stroke="${on ? (n === 3 ? "var(--sage)" : "var(--gold)") : "var(--s3)"}" stroke-width="6" stroke-linecap="butt"
      stroke-dasharray="${seg - gap} ${C - seg + gap}" stroke-dashoffset="${-k * seg}" transform="rotate(-90 32 32)"/>`;
  }
  return `<div class="plate" aria-label="${n} von 3 Einheiten diese Woche"><svg viewBox="0 0 64 64">${arcs}<circle cx="32" cy="32" r="16" fill="none" stroke="var(--line)" stroke-width="1"/></svg><b>${n}<i>/3</i></b></div>`;
}
const ICON_PAUSE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.5v13M15.5 5.5v13"/></svg>`;
const ICON_STOPP = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>`;
const ICON_WEITER = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>`;
const ICON_MEHR = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>`;
/** Alles, was eine Übungskarte zum Zeichnen braucht – einmal berechnet. */
function slotDaten(slot, w, d) {
  const name = exName(slot, w),
    r = rx(slot, w),
    P = W(w),
    main = !!slot.t,
    L = logView(w, d, slot.id, r.sets);
  const lt = main ? null : lastTime(name, w, d, slot.id);
  const sug = main ? null : suggest(name, lt, r.reps, w, d);
  const richt = slot.ersatz && !sug ? richtwert(name, w, locOf(w, d)) : null;
  return { slot, name, r, P, main, L, lt, sug, richt, showRir: slot.t !== "BO", vorher: lastInfo(slot, w, d) };
}
/** Was beim letzten Mal in diesem Satz gemacht wurde – klein unter der Satzzeile. */
function zuletztSatz(k, i) {
  const z = k.vorher && k.vorher.sets[i];
  if (!z || num(z.kg) == null) return "";
  return `<div class="prevln">zuletzt ${fk(num(z.kg))} × ${esc(z.reps || "–")}${z.rir !== "" && z.rir != null ? " @" + esc(z.rir) : ""}</div>`;
}
/** Kopf einer Übung: Art, Name, eine Zeile Sätze · RIR · Pause · zuletzt, darunter Hinweise und Anpassungen je eine Zeile. */
function slotKopf(k, w, d, opt = {}) {
  const { slot, name, r, P, main } = k;
  const mehr = r.leicht || (!main && P.deload && P.acc > P.rmax) ? " oder mehr" : ""; // bewusst leichter als RIR 3
  const jeSatz = r.rirSaetze && r.sets > 1 && new Set(r.rirSaetze).size > 1;
  const rirInfo = slot.t === "BO" ? "" : jeSatz ? `RIR ${r.rirSaetze.map(fk).join(" · ")}${mehr}` : main ? `RIR ${fk(r.rir)}${mehr}` : P.deload ? `RIR ${fk(accRir(0, r.sets, P))}${mehr}` : r.sets > 1 ? "RIR 1–2 → 0" : "RIR 1";
  const pause = opt.pause ?? esc(pauseTxt(slot));
  const meta = [`<b>${r.sets} × ${esc(String(r.reps))}</b>`, rirInfo, pause && `${UHR}${pause}`].filter(Boolean).join(" · ");
  const zeilen = [];
  if (slot.ersatz) zeilen.push(`<div class="info gold">heute statt ${esc(nameText(D.MAIN[slot.lift]))}</div>`);
  else if (st.tausch[w + "|" + slot.id]) zeilen.push(`<div class="info gold">nur heute getauscht</div>`);
  if (r.vorwoche) zeilen.push(`<div class="info up">↑ angepasst – in Woche ${r.vorwoche.w} ${fk(r.vorwoche.kg)} kg × ${r.vorwoche.reps} geschafft</div>`);
  if (r.anpassung && r.kg !== r.planKg)
    zeilen.push(
      r.kg < r.planKg
        ? `<div class="info down">↓ angepasst – in Woche ${r.anpassung.w} RIR ${esc(r.anpassung.planRir)} nicht gehalten (${r.anpassung.rirs.map(esc).join(" · ")}) · Plan wären ${fk(r.planKg)} kg</div>`
        : `<div class="info up">↑ angepasst – in Woche ${r.anpassung.w} stärker als geplant (RIR ${r.anpassung.rirs.map(esc).join(" · ")}) · Plan wären ${fk(r.planKg)} kg</div>`,
    );
  if (slot.t === "TOP" || slot.t === "VAR")
    zeilen.push(`<div class="info">Aufwärmen ${warmups(r.kg, locOf(w, d))
      .map(([g, n]) => (typeof g === "number" ? fk(g) : g) + " × " + n)
      .join(" · ")}</div>`);
  if (!main) {
    const s = k.sug,
      lt = k.lt;
    if (!s && k.richt) zeilen.push(`<div class="info">Richtwert ${fk(k.richt)} kg${/\bKH\b/.test(name) ? " je Hantel" : ""} – vorsichtig herantasten.</div>`);
    else if (!s) zeilen.push(`<div class="info">Gewicht finden: mit einem leichten ersten Satz herantasten, dann so steigern, dass die Ziel-RIR passt.</div>`);
    else if (s.setback) zeilen.push(`<div class="info down">↓ Neuer Anlauf mit ${fk(s.kg)} kg – drei Wochen ohne Fortschritt</div>`);
    else if (s.umgerechnet) zeilen.push(`<div class="info">Neuer Zyklus: ${fk(s.kg)} kg – umgerechnet aus ${fk(lt.kg)} kg × ${lt.first} am Ende von Zyklus ${lt.alt}</div>`);
    else if (lt && s.kg > lt.kg) zeilen.push(`<div class="info gold">↑ +${fk(s.kg - lt.kg)} kg – letztes Mal ${lt.last || lt.first} Wdh. geschafft</div>`);
    else if (lt && s.kg < lt.kg) zeilen.push(`<div class="info down">↓ ${fk(s.kg)} kg – ${s.reduziert ? `letztes Mal ${fk(lt.kg)} kg nicht für alle Sätze geschafft` : "letztes Mal zu schwer"}</div>`);
  }
  return `<div class="exl"><div class="kind">${opt.nr ? `<span class="exno">${opt.nr}</span>` : ""}${esc(opt.art ?? slot.art)} · ${esc(main ? slot.g : exPrimary(name, slot))}</div>
   <div class="exname">${opt.tag ? `<span class="sstag ${opt.tag}">${opt.tag}</span>` : ""}${nameHtml(name)}</div>
   <div class="exmeta">${meta}</div>${zeilen.join("")}${hintHtml(name, w, d)}</div>
   <button class="mehr" data-more="${slot.id}" aria-label="Mehr zu ${esc(name)}">${ICON_MEHR}</button>`;
}
/** Eine Satzzeile: kg · Wdh. · RIR (Kurzwahl) · Haken. Vorgaben stehen grau als Platzhalter, der Haken übernimmt sie. */
function satzZeile(k, w, d, i, tag) {
  const { slot, r, P, main, L, sug, showRir } = k;
  const s = L.sets[i];
  const kph = main ? f1(r.kg).replace(",0", "") : sug ? fk(sug.kg) : k.richt ? fk(k.richt) : "–";
  const rt = slot.t === "VAR" ? r.rirSaetze[i] ?? r.rir : slot.t === "TOP" ? r.rir : main ? null : accRir(i, r.sets, P);
  const rirPh = rt != null ? rirTxt(rt) : "";
  return `<div class="swrap" data-sw="set|${slot.id}|${i}"${tag ? ` data-slot="${slot.id}"` : ""}><div class="swin"><div class="set ${showRir ? "hasrir" : ""} ${s.ok ? "ok" : ""} ${ui.pop === slot.id + "|" + i ? "pop" : ""}" data-i="${i}">
      <div class="no">${tag ? `<span class="sstag ${tag}">${tag}</span>` : i + 1}</div>
      <input class="cell" inputmode="decimal" enterkeyhint="next" data-f="kg" value="${esc(s.kg)}" placeholder="${esc(kph)}" aria-label="Gewicht Satz ${i + 1}">
      <input class="cell" inputmode="numeric" enterkeyhint="next" data-f="reps" value="${esc(s.reps)}" placeholder="${isCalib(slot, w) && i === r.sets - 1 ? "max" : esc(String(r.reps))}" aria-label="Wiederholungen Satz ${i + 1}">
      ${showRir ? `<button class="cell rirb ${s.rir === "" || s.rir == null ? "ph" : ""}" data-rirpick="${slot.id}|${i}" aria-label="RIR Satz ${i + 1}">${esc(s.rir !== "" && s.rir != null ? s.rir : rirPh)}</button>` : ""}
      <button class="chk" data-chk="${i}" aria-label="Satz ${i + 1} erledigt">${s.ok ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ""}</button>${zuletztSatz(k, i)}</div></div>
      <button class="swdel" data-del="set|${slot.id}|${i}">Löschen</button></div>`;
}
const satzKopf = (rir) => `<div class="sethead ${rir ? "hasrir" : ""}"><span>#</span><span>kg</span><span>Wdh.</span>${rir ? "<span>RIR</span>" : ""}<span></span></div>`;
/** Hinweis „Satz 1 war schwer/leicht – restliche Sätze mit …?“ und Kalibrierung. */
function slotHinweise(k, w, d) {
  const { slot, L } = k;
  let h = "";
  const ak = ui.adj[w + "|" + d + "|" + slot.id];
  if (ak && !L.sets.slice(1).every((z) => z.ok))
    h += `<div class="adjbox"><span>${esc(k.name)}: ${esc(ak.why)} – restliche Sätze mit <b>${fk(ak.kg)} kg</b>?</span><div><button class="chip on" data-adjok="${slot.id}">Übernehmen</button><button class="chip" data-adjno="${slot.id}">Nein</button></div></div>`;
  if (isCalib(slot, w))
    h += `<div class="calib">Kalibrierung: letzter Backoff-Satz so viele saubere Wiederholungen wie möglich (RIR 0). So prüft die App, wie genau deine RIR-Schätzungen sind.</div>`;
  return h;
}
function slotTechnik(k, w, d) {
  const { slot, name, P, main } = k;
  let h = "";
  if (!main && !P.deload && (slot.rt === "I" || (libEntry(name) && ["Schulter seitlich", "Schulter hinten", "Bizeps", "Trizeps", "Waden", "Bauch"].includes(libEntry(name).g))))
    h += vTech(slot, w, d);
  if (slot.t === "TOP" || slot.t === "VAR" || (!main && st.set.tracked.includes(name))) h += `<div class="e1" data-e1="${slot.id}">${e1Text(slot, w, d)}</div>`;
  return h;
}
function nrText(slot, w, d) {
  const vis = visSlots(d, w),
    i = vis.indexOf(slot) + 1;
  return `${String(i).padStart(2, "0")}<i>/${String(vis.length).padStart(2, "0")}</i>`;
}
function vSlot(slot, w, d) {
  const name = exName(slot, w);
  if (name == null) return "";
  if (isSkipped(w, d, slot.id))
    return `<section class="ex skipped"><div class="skiprow"><div><span class="kind">${esc(slot.art)} · heute übersprungen</span><b>${esc(name)}</b></div><button class="chip" data-unskip="${slot.id}">Doch machen</button></div></section>`;
  const k = slotDaten(slot, w, d),
    dd = k.L.sets.slice(0, k.r.sets);
  const zustand = dd.length && dd.every((z) => z.ok) ? "fertig" : dd.some((z) => z.ok) ? "aktiv" : "";
  let h = `<section class="ex ${slot.t === "TOP" ? "main" : ""} ${zustand}" data-slot="${slot.id}"><div class="exhead">${slotKopf(k, w, d, { nr: nrText(slot, w, d) })}</div>`;
  h += slotHinweise(k, w, d);
  h += `<div class="sets">${satzKopf(k.showRir)}`;
  for (let i = 0; i < k.r.sets; i++) h += satzZeile(k, w, d, i);
  h += `</div>`;
  if (k.r.optSatz) h += `<div class="setbtns"><button class="addset" data-addset="${slot.id}">+ ${k.r.sets + 1}. Satz (optional)</button></div>`;
  return h + slotTechnik(k, w, d) + `</section>`;
}
/** Supersatz als eine Karte: die Sätze beider Übungen in der Reihenfolge, in der sie gemacht werden (A, B, A, B …). */
function vSuperset(a, b, w, d) {
  const ka = slotDaten(a, w, d),
    kb = slotDaten(b, w, d);
  const alle = [...ka.L.sets.slice(0, ka.r.sets), ...kb.L.sets.slice(0, kb.r.sets)];
  const zustand = alle.length && alle.every((z) => z.ok) ? "fertig" : alle.some((z) => z.ok) ? "aktiv" : "";
  const vis = visSlots(d, w);
  const nr = `${String(vis.indexOf(a) + 1).padStart(2, "0")}–${String(vis.indexOf(b) + 1).padStart(2, "0")}<i>/${String(vis.length).padStart(2, "0")}</i>`;
  let h = `<section class="ex ss2 ${zustand}"><div class="sskopf"><span class="exno">${nr}</span>Supersatz · direkt weiter, dann ${esc(pauseTxt(b))}</div>
    <div class="exhead">${slotKopf(ka, w, d, { tag: "A", art: "Supersatz", pause: "" })}</div>
    <div class="exhead">${slotKopf(kb, w, d, { tag: "B", art: "Supersatz", pause: "" })}</div>`;
  h += slotHinweise(ka, w, d) + slotHinweise(kb, w, d);
  h += `<div class="sets">${satzKopf(true)}`;
  for (let i = 0; i < Math.max(ka.r.sets, kb.r.sets); i++) {
    if (i < ka.r.sets) h += satzZeile(ka, w, d, i, "A");
    if (i < kb.r.sets) h += satzZeile(kb, w, d, i, "B");
  }
  h += `</div>`;
  return h + slotTechnik(ka, w, d) + slotTechnik(kb, w, d) + `</section>`;
}
function hintHtml(name, w, d) {
  if (st.set.hideHints) return "";
  const h = hintText(name, w, d);
  if (!h) return "";
  const hk = noteKey(name, w, d);
  if (st.hintHide[hk]) return `<button class="cuefold" data-cuetog="${esc(hk)}">↳ Hinweise einblenden</button>`;
  return h
    ? `<div class="cue" data-cuetog="${esc(hk)}" role="button" aria-label="Hinweise ausblenden">${h
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => "↳ " + esc(x))
        .join("<br>")}</div>`
    : "";
}
function vTech(slot, w, d) {
  const k = w + "|" + d + "|" + slot.id,
    tk = st.tech[k];
  if (!tk)
    return `<div class="techrow"><span>Letzter Satz extra:</span><button class="chip" data-tech="drop|${slot.id}">Drop-Satz</button><button class="chip" data-tech="myo|${slot.id}">Myo-Reps</button></div>`;
  let h = `<div class="techbox"><div class="th"><b>${TECH[tk.type][0]}</b><button class="linkbtn" data-tech="off|${slot.id}">entfernen</button></div><p>${TECH[tk.type][1]}</p>`;
  tk.e.forEach((z, j) => {
    h += `<div class="set tset ${z.ok ? "ok" : ""}"><div class="no">${tk.type === "drop" ? "D" : "M" + (j + 1)}</div>
      <input class="cell" inputmode="decimal" data-tk="${slot.id}|${j}|kg" value="${esc(z.kg)}" placeholder="${esc(z.pkg || "–")}">
      <input class="cell" inputmode="numeric" data-tk="${slot.id}|${j}|reps" value="${esc(z.reps)}" placeholder="${tk.type === "drop" ? "max" : "3–5"}">
      <button class="chk" data-tkok="${slot.id}|${j}">${z.ok ? "✓" : ""}</button></div>`;
  });
  return h + `</div>`;
}
function e1Text(slot, w, d) {
  const r = rx(slot, w),
    L = getLog(w, d, slot.id),
    gross = slot.t === "TOP" && ["kb", "bd", "kh"].includes(slot.lift);
  const rek = gross ? bestMain(slot.lift, w) : null;
  const rekText = rek ? ` · Rekord ${f1(rek.e)} kg` : "";
  // Vor dem Satz bei Kniebeuge, Bank und Kreuzheben: was es bedeutet, wenn die Vorgabe geschafft wird
  const ziel = () => {
    if (!gross || !r.kg) return "";
    const e = Math.round((r.kg / pct(r.reps, r.stufe)) * 10) / 10;
    return `Geschafft → e1RM <b>${f1(e)} kg</b>${rek && e > rek.e ? ` <span class="pr">· wäre neuer Rekord</span>` : rekText}`;
  };
  if (!L) return ziel();
  let best = null;
  L.sets.forEach((s, i) => {
    const e = setE1(s, slot.t ? r.reps : parseInt(String(s.reps).split(/[\/·]/)[0]), slot.t ? r.rir : accRir(i, L.sets.length, W(w)), slot.t ? { rmax: W(w).rmax, stufe: r.stufen ? r.stufen[i] ?? r.stufen[0] : r.stufe } : null);
    if (e != null && (best == null || e > best)) best = e;
  });
  if (best == null) return ziel();
  const pr = gross ? (rek == null || best > rek.e ? ` <span class="pr">· neuer Rekord</span>` : rekText) : "";
  return `e1RM heute <b>${f1(best)} kg</b>${pr}`;
}

/* ---------- Fokus-Modus und Abschluss ---------- */
function showDone(w, d) {
  const s = sessOf(w, d),
    dd = dayDone(w, d);
  const day = daysFor(w)[d];
  const top = day.slots.find((x) => x.t === "TOP");
  const e = top ? topE1(top.lift, w) : null;
  const pr =
    top &&
    e != null &&
    ["kb", "bd", "kh"].includes(top.lift) &&
    (() => {
      const b = bestMain(top.lift, w);
      return !b || e > b.e;
    })();
  const o = $("#done");
  o.innerHTML = `<div class="card"><div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52"/><path d="M38 62 l15 15 l30 -32"/></svg></div>
    <div class="t1">Einheit geschafft</div><div class="t2">${esc(day.pull ? "Pull" : day.split ? "Push" : day.tag)} · Woche ${w}</div>
    <div class="vals"><div><b>${s ? fmtDur(sessDauer(s)) : "–"}</b><span>Dauer</span></div><div><b>${dd.ok}/${dd.all}</b><span>Sätze</span></div>${e != null ? `<div><b>${f1(e)}</b><span>${pr ? "e1RM · Rekord" : "e1RM kg"}</span></div>` : ""}</div>
    ${bilanz(w, d, pr ? { name: exName(top, w), e } : null)}
    ${weekDone(w) ? `<button class="btn" data-rueck="${w}">Wochenrückblick ansehen</button>` : ""}<button class="btn" data-act="donex">Schließen</button></div>`;
  o.classList.remove("show");
  void o.offsetWidth;
  o.classList.add("show");
}
/** Bilanz: neuer Rekord und welche Übungen beim nächsten Mal mehr Gewicht bekommen. */
function bilanz(w, d, rekord) {
  const hoch = [];
  if (w < NW)
    daysFor(w)[d].slots.forEach((slot) => {
      if (slot.t) return;
      const name = exName(slot, w),
        L = getLog(w, d, slot.id);
      if (name == null || !L || !L.sets.some((z) => z.ok)) return;
      const heute = Math.max(...L.sets.filter((z) => z.ok && num(z.kg) != null).map((z) => num(z.kg)));
      const s = suggest(name, lastTime(name, w + 1, d, slot.id), rx(slot, w).reps, w + 1, d);
      if (s && isFinite(heute) && s.kg > heute && !s.setback) hoch.push([name, s.kg - heute]);
    });
  if (!rekord && !hoch.length) return "";
  return `<div class="dlist">${rekord ? `<h4>Rekord</h4><div><span>${esc(rekord.name)}</span><b class="gold">e1RM ${f1(rekord.e)} kg</b></div>` : ""}${
    hoch.length ? `<h4>Nächstes Mal steigern</h4>${hoch.map(([n, k]) => `<div><span>${nameHtml(n)}</span><b>+${fk(k)} kg</b></div>`).join("")}` : ""
  }</div>`;
}
function showPR(name, e) {
  $("#prv").textContent = f1(e) + " kg";
  $("#prn").textContent = name + " · e1RM";
  const p = $("#pr");
  p.classList.remove("show");
  void p.offsetWidth;
  p.classList.add("show");
  setTimeout(() => p.classList.remove("show"), 2700);
}

