/* ---------- Zahlen und Datum ---------- */
const num = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const x = parseFloat(String(v).replace(",", "."));
  return isFinite(x) ? x : null;
};
const f1 = (x) => (x == null ? "–" : x.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const fk = (x) => (x == null ? "–" : x.toLocaleString("de-DE", { maximumFractionDigits: 2 }));
const rnd = (x) => Math.round(x / st.set.round) * st.set.round;
const mmss = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
function startDate() {
  const d = new Date(st.set.start + "T00:00:00");
  return isNaN(d) ? new Date() : d;
}
function weekDate(w, add = 0) {
  const d = startDate();
  d.setDate(d.getDate() + 7 * (w - 1) + add);
  return d;
}
const dshort = (d) => d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
function calWeek() {
  const diff = Math.floor((new Date() - startDate()) / 864e5);
  return Math.max(1, Math.min(NW, Math.floor(diff / 7) + 1));
}
const monthTxt = (dt) => dt.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
function fmtDur(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0") + " min";
}
function fmtClock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    x = s % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0");
}
function relDay(dt) {
  if (!dt) return "–";
  const a = new Date();
  a.setHours(0, 0, 0, 0);
  const b = new Date(dt);
  b.setHours(0, 0, 0, 0);
  const n = Math.round((a - b) / 864e5);
  return n === 0
    ? "heute"
    : n === 1
      ? "gestern"
      : n < 7
        ? "vor " + n + " Tagen"
        : b.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
}
function nextMonday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
  return d;
}

/* ---------- Plan einer Woche ---------- */
function pct(reps, rir) {
  reps = Math.max(1, Math.min(12, Math.floor(reps)));
  rir = Math.max(0, Math.min(6, Math.floor(rir * 2) / 2));
  return S[2 * (reps - 1) + Math.round(rir * 2)] / 100;
}
/** Nach einer Pause neu gestartete Blöcke: je Eintrag die Woche, ab der wiederholt wird, und wie viele Wochen. */
function neustarts() {
  return Object.entries(st.comeback)
    .filter(([, e]) => e.art === "block" && e.k > 0)
    .map(([w, e]) => ({ w: +w, k: e.k }))
    .sort((a, b) => a.w - b.w);
}
/** Welche Zeile des Plans gilt für Trainingswoche w? Ohne Neustart dieselbe, sonst um die wiederholten Wochen verschoben. */
function planZeile(w) {
  return w - neustarts().reduce((n, e) => n + (w >= e.w ? e.k : 0), 0);
}
function setzePlanLaenge() {
  NW = WK.length + neustarts().reduce((n, e) => n + e.k, 0);
}
function W(w) {
  const z = planZeile(w),
    r = WK[z - 1];
  const b = BLK[r[0]];
  // Wochen, die vor 12.26.3 trainiert wurden, behalten ihre damaligen RIR-Vorgaben (bis 4) und werden nicht gekappt
  const alt = !!st.rirAlt && st.rirAlt.cy === st.cycle && w < st.rirAlt.w;
  const P = { block: r[0], phase: r[1], top: alt ? RIR_ALT[z - 1][0] : r[2], bo: r[3], vr: alt ? RIR_ALT[z - 1][1] : r[4], acc: r[5], rmax: alt ? 9 : RIR_MAX, deload: r[1] === "Deload", ...b, ...(UEBERGANG[st.cycle] || {})[w] };
  P.anlauf = neustarts().filter((e) => w >= e.w).length; // Blöcke vor und nach einem Neustart nicht vermischen
  const cb = st.comeback[w];
  if (cb && cb.art === "einstieg" && !P.deload) {
    // Wiedereinstieg nach einer Pause: Hauptübungen diese Woche leichter
    P.top = Math.min(5, P.top + 2);
    P.vr = Math.min(5, P.vr + 2);
    P.bo = Math.round((P.bo - 0.05) * 100) / 100;
    P.wieder = true;
  }
  return P;
}
let DAYS = [];
const VARIANTE = "uk2v"; // Platz der pausierten Kniebeuge – als einzige Hauptübung tauschbar
const _dc = {};
function daysFor(w) {
  const sp = st.wsplit[w],
    gk = st.wmerge[w];
  const key =
    w +
    "|" +
    (sp ?? "") +
    "|" +
    (gk ?? "") +
    "|" +
    JSON.stringify(st.prio).length +
    "|" +
    JSON.stringify(st.extra).length +
    "|" +
    JSON.stringify(st.order) +
    "|" +
    [0, 1, 2, 3].map((i) => (studioAn(w, i) ? studioVon(w, i) : 0)).join("|") +
    "|" +
    (varianteName(w) || "") +
    "|" +
    JSON.stringify(st.tausch);
  if (_dc[key]) return _dc[key];
  // Eigene Reihenfolge des Tages. Was sie nicht kennt, steht wie im Plan: Hauptübungen vorn, neue Übungen hinten.
  const ord = (key, list) => {
    const o = st.order[key];
    if (!o) return list;
    const rang = (s) => {
      const i = o.indexOf(s.ersatz || s.id);
      if (i >= 0) return i;
      const top = s.t === "BO" ? list.find((x) => x.t === "TOP" && x.lift === s.lift) : null;
      const stelle = top ? o.indexOf(top.id) : -1;
      return stelle >= 0 ? stelle + 0.5 : s.t || s.fest ? -1 : 999;
    };
    return [...list].sort((a, b) => rang(a) - rang(b));
  };
  const eigene = (i, stu) => extraFuer(w, i, stu);
  const out = BASE_DAYS.slice(0, 4).map((b, i) => {
    const stu = sp !== i && studioAn(w, i) && b.studio;
    const okey = sp === i ? b.id + "-push" : stu ? b.id + "-studio-" + studioVon(w, i) : b.id;
    return {
      id: b.id,
      okey,
      name: sp === i ? "Push" : b.name,
      tag: b.tag,
      optional: b.optional,
      split: sp === i,
      studio: stu,
      slots: ord(okey, [...hauptFuer(b, w), ...(sp === i ? b.push : stu ? b.studio : b.mix), ...eigene(i, stu)]),
    };
  });
  if (sp === 0 || sp === 2) {
    const b = BASE_DAYS[4];
    out.push({ id: b.id, okey: "pul", name: "Pull", tag: "PULL", pull: true, slots: ord("pul", [...b.mix, ...eigene(4, false)]) });
  }
  if (gk != null) {
    const stu = studioAn(w, gk);
    out[gk] = { ...out[gk], okey: "gk" + gk + (stu ? "-studio" : ""), name: "Ganzkörper", tag: "GK", optional: false, studio: stu, gk: [gk, gk + 1] };
    out[gk].slots = ord(out[gk].okey, ganzkoerper(w, gk, stu));
    out[gk + 1] = { ...out[gk + 1], inGK: gk, slots: [] };
  }
  return (_dc[key] = out);
}
/** Womit die pausierte Kniebeuge an UK2 in Woche w getauscht ist (am Ort dieses Tages) – null: wie im Plan. */
function varianteName(w) {
  const l = swapsOf(VARIANTE, w)
    .filter((s) => s.from <= w)
    .sort((a, b) => a.from - b.from);
  const n = l.length ? canon(l[l.length - 1].name) : null;
  return n && n !== D.MAIN.pkb ? n : null;
}
/**
 * Getauscht läuft der Platz wie eine Grundübung: Gewicht aus dem letzten Mal statt aus dem Kniebeuge-1RM, Steigerung über
 * die Wiederholungen. Der Platz bleibt derselbe (fest: immer dabei).
 */
function varianteFuer(s, w) {
  if (s.id !== VARIANTE || !varianteName(w)) return s;
  return { id: s.id, art: s.art, g: s.g, ex: s.ex, n: 3, rt: "G", p: s.p, fest: true };
}
/**
 * Ersatz für eine Hauptübung, wenn das Gerät besetzt ist: gilt nur in dieser Woche und steht an einem eigenen Platz.
 * So zählen die Sätze nicht als Topset, und nächste Woche rechnet der Plan mit der echten Hauptübung weiter.
 */
const ersatzFuer = (sid) => (/^(ok|uk)\dte$/.test(sid) ? sid.slice(0, -1) : null);
const ersatzPlatz = (top, name, n) => ({ id: top.id + "e", art: "Ersatz", g: top.g, ex: name, n, rt: "G", p: "3 min", fest: true, ersatz: top.id, lift: top.lift });
/** Platz des Topsets, wenn der Platz zu einer nicht dauerhaft tauschbaren Hauptübung gehört (Topset, Backoff oder ihr Ersatz), sonst null. */
function hauptPlatz(slot) {
  if (slot.ersatz) return slot.ersatz;
  if (!slot.t || slot.id === VARIANTE) return null;
  return BASE_DAYS[planTag(slot.id)].main.find((x) => x.t === "TOP").id;
}
// Womit sich eine Hauptübung am ehesten ersetzen lässt, das Ähnlichste zuerst
const BANK_ERSATZ = {
  Studio: ["Bankdrücken (KH · Studio)", "Bankdrücken (Multipresse)", "Brustpresse (Hantelscheiben; Maschine)", "Brustpresse (Maschine)", "Schrägbankdrücken (30°; KH · Studio)", "Dips (Zusatzgewicht; KG)"],
  Homegym: ["Bankdrücken (KH)", "Floor Press (LH)", "Schrägbankdrücken (30°; LH)", "Schrägbankdrücken (30°; KH)"],
};
const ERSATZ = {
  bd: BANK_ERSATZ,
  pbd: BANK_ERSATZ,
  kb: {
    Studio: ["Hackenschmidt-Kniebeuge (Maschine)", "Kniebeuge (Multipresse)", "Pendulum Squat (Maschine)", "V-Squat (Maschine)", "Belt Squat (Maschine)", "Beinpresse (45°; Maschine)", "Beinpresse (Maschine)"],
    Homegym: ["Frontkniebeuge (LH)", "Bulgarian Split Squat (KH)", "Bulgarian Split Squat (LH)", "Goblet Squat (KH)"],
  },
  kh: {
    Studio: ["Kreuzheben (Trap-Bar)", "Rumänisches Kreuzheben (LH · Studio)", "Rumänisches Kreuzheben (Multipresse)", "Rumänisches Kreuzheben (KH · Studio)", "Hip Thrust (Maschine)", "Rückenstrecker (beinbeugerbetont; Hyperextension)"],
    Homegym: ["Rumänisches Kreuzheben (LH)", "Kreuzheben (Sumo; LH)", "Rumänisches Kreuzheben (KH)", "Hip Thrust (LH)"],
  },
};
// Gleiche Bewegung = gute Alternative, wenn das Gerät besetzt ist
const BEWEGUNG = [/latzug|klimmz/i, /überzüge|pullover/i, /\brow\b|rudern/i, /seitheben|y-raise/i, /reverse|rear delt|face pull|w-raise/i, /flieg|flys|butterfly|crossover/i, /bankdr|brustpresse|brustdr|press \(|dips|liegest/i, /überkopf|stirndr/i, /trizeps|kickback/i, /curls/i, /schulterdr|press\b/i, /beinbeuger|nordic|glute-ham/i, /rumän|kreuzheben|good morning|rückenstrecker/i, /hip thrust|glute|pull-through/i, /split|ausfall|step-up|pistol/i, /beinstrecker|sissy/i, /knieb|squat|hacken|beinpresse/i, /waden/i, /adduk/i, /abduk/i, /crunch|beinheben|knieheben|toes/i];
const bewegung = (n) => BEWEGUNG.findIndex((x) => x.test(n));
// Grober Anteil am 1RM der Hauptübung – nur für ein erstes Startgewicht (Kurzhanteln: je Hand)
const ANTEIL = [
  [/^Bankdrücken \(Multipresse/, "bd", 0.9],
  [/^Bankdrücken \(KH/, "bd", 0.38],
  [/^Schrägbankdrücken \(30°; LH/, "bd", 0.8],
  [/^Schrägbankdrücken \(30°; KH/, "bd", 0.33],
  [/^Floor Press/, "bd", 0.9],
  [/^Kniebeuge \(Multipresse/, "kb", 0.85],
  [/^Frontkniebeuge \(LH/, "kb", 0.78],
  [/^Kreuzheben \(Trap-Bar/, "kh", 0.95],
  [/^Kreuzheben \(Sumo/, "kh", 0.9],
  [/^Rumänisches Kreuzheben \((LH|Multipresse)/, "kh", 0.65],
];
/** Startgewicht für eine nie trainierte Ersatzübung, vorsichtig mit RIR 3 gerechnet – oder null. */
function richtwert(name, w, loc) {
  const a = ANTEIL.find(([x]) => x.test(name));
  if (!a) return null;
  const [lo, hi] = String(W(w).rg).split("–").map(Number),
    kg = blockBase(a[1], W(w).block) * a[2] * pct(hi || lo, 3),
    r = studioRaster(name, loc) || 2.5;
  return Math.floor(kg / r) * r;
}
/** Hauptübungen eines Tages in Woche w – mit getauschter Variante und dem Ersatz dieser Woche. */
function hauptFuer(b, w) {
  const top = b.main.find((x) => x.t === "TOP"),
    name = top && st.tausch[w + "|" + top.id];
  if (!name) return b.main.map((x) => varianteFuer(x, w));
  const saetze = 1 + W(w)[{ bd: "bds", kb: "kbs", kh: "khs", pbd: "pbs" }[top.lift]];
  return [ersatzPlatz(top, name, saetze), ...b.main.filter((x) => x.lift !== top.lift).map((x) => varianteFuer(x, w))];
}
/**
 * Ganzkörper aus Tag a und a+1 bei wenig Zeit: zuerst Kniebeuge oder Kreuzheben, dann Bankdrücken (normal oder pausiert),
 * jeweils mit allen Pflichtsätzen, danach die Kniebeuge-Variante, falls sie dazugehört. Dazu Grundübungen (Priorität 1–2)
 * beider Tage im Wechsel, zuerst mit je 2 Sätzen, bei Luft bis zur Satzzahl eines normalen Trainings mit ihren vollen Sätzen.
 * Isolation, Optionales und die Zusatzsätze entfallen – außer, was für diesen Tag selbst hinzugefügt wurde. Für Studio und Homegym jeweils aus der passenden Übungsliste.
 */
function ganzkoerper(w, a, stu) {
  const teile = [a, a + 1].map((i) => {
    const b = BASE_DAYS[i];
    return { main: hauptFuer(b, w).filter((x) => !x.opt), rest: [...(stu ? b.studio : b.mix), ...extraFuer(w, i, stu)].filter((x) => !x.opt && !x.nur && exName(x, w) != null) };
  });
  const satz = (x) => rx(x, w).sets;
  const normal = teile.map((t) => [...t.main, ...t.rest].reduce((n, x) => n + satz(x), 0));
  const ziel = Math.round((normal[0] + normal[1]) / 2);
  const stelle = (x) => (x.id === VARIANTE ? 2 : ["kb", "kh"].includes(x.lift) ? 0 : 1);
  const out = [...teile[0].main, ...teile[1].main].sort((x, y) => stelle(x) - stelle(y)).map((x) => ({ ...x, gk: true }));
  let n = out.reduce((k, x) => k + satz(x), 0);
  const pool = [];
  const g = teile.map((t) => t.rest.filter((x) => prioOf(x) <= 2));
  for (let i = 0; i < Math.max(g[0].length, g[1].length); i++) [g[0][i], g[1][i]].forEach((x) => x && pool.push({ ...x, cap: 2, gk: true }));
  pool.forEach((x) => {
    const k = satz(x);
    if (n + k <= ziel) {
      out.push(x);
      n += k;
    }
  });
  // Noch Luft bis zur Satzzahl eines Trainings: Grundübungen bekommen ihre vollen Sätze zurück.
  out.forEach((x) => {
    if (!x.cap) return;
    const voll = rx({ ...x, cap: null }, w).sets;
    const mehr = Math.min(voll - satz(x), ziel - n);
    if (mehr > 0) {
      x.cap += mehr;
      n += mehr;
    }
  });
  // Was du für heute selbst dazunimmst, steht immer dahinter – egal wie viele Sätze es schon sind
  return [...out, ...extraFuer(w, a, stu).filter((x) => x.nur === w)];
}
/** Reihenfolge der Tagesreiter: Pull-Tag hinter seinem Push-Tag, ein im Ganzkörper aufgegangener Tag entfällt. */
function tagFolge(w) {
  const sp = st.wsplit[w];
  const f = daysFor(w).length === 5 ? (sp === 0 ? [0, 4, 1, 2, 3] : [0, 1, 2, 4, 3]) : [0, 1, 2, 3];
  return f.filter((i) => daysFor(w)[i].inGK == null);
}
/** Eigene Übungen eines Tages, die an diesem Ort gelten (ohne Ort = überall); „nur heute“ Hinzugefügtes nur in seiner Woche. */
function extraFuer(w, i, stu) {
  const ort = stu ? studioVon(w, gkTag(w, i)) : "home";
  return (st.extra[i] || []).filter((x) => (!x.ort || x.ort === ort) && (x.nur == null || x.nur === w));
}
function buildDays() {
  setzePlanLaenge();
  _frueher = null;
  for (const k in _dc) delete _dc[k];
  DAYS = daysFor(ui.w);
}

/* ---------- Übungen, Orte, Hinweise ---------- */
const isFree = (n) => /[(;,]\s*(LH|KH|SZ|KG)(\s*·\s*Studio)?\)$/.test(n || "");
function baseOf(n) {
  const m = String(n || "").match(/^(.*) · Studio\)$/);
  return m ? m[1] + ")" : n;
}
function canon(n) {
  if (!n) return n;
  const b = baseOf(n);
  const c = b !== n && isFree(b) && !(st.locMode[b] === "split") ? b : n;
  return st.namen[c] || c;
}
/** Ursprünglicher Name einer umbenannten Übung (für Bibliothek, Gerät und Gewichtsschritte), sonst der Name selbst. */
function urName(n) {
  if (!n) return n;
  for (const k in st.namen) if (st.namen[k] === n && libRoh(k)) return k;
  return n;
}
const isMachine = (n) => /Maschine/.test(n || "") || /Maschine/.test(urName(n) || "");
/** Das Studio auf Platz 1 der Rangliste. */
const hauptStudio = () => (st.studios[0] || {}).id || "std";
/**
 * Findet die Einheit im Studio statt? Ausdrücklich gewählte und begonnene Einheiten haben einen festen Eintrag (true/false).
 * Ohne Eintrag gilt der Hauptort – aber nie für schon Trainiertes und nicht für Push/Pull-Tage (die gibt es nur im Homegym).
 */
function studioAn(w, d) {
  const k = w + "|" + d,
    v = st.studio[k];
  if (v !== undefined) return !!v;
  const h = st.hauptort;
  return h.art === "studio" && w >= h.ab && d < 4 && st.wsplit[w] !== d && !st.sess[k] && !st.dates[k];
}
const studioVon = (w, d) => (st.studio[w + "|" + d] ? st.studioId[w + "|" + d] || "std" : hauptStudio());
/** Hält den Ort einer Einheit fest, sobald sie beginnt – spätere Änderungen an Hauptort oder Rangliste lassen sie dann in Ruhe. */
function ortFesthalten(w, d) {
  const k = w + "|" + d;
  if (st.studio[k] !== undefined) return;
  const an = studioAn(w, d);
  if (an) st.studioId[k] = hauptStudio();
  st.studio[k] = an;
}
/** Verworfene Einheit: Entspricht ihr Ort dem Hauptort, folgt sie ihm wieder von selbst. */
function ortLoesen(w, d) {
  const k = w + "|" + d,
    ort = locOf(w, d);
  if (ort !== (st.hauptort.art === "studio" ? hauptStudio() : "home")) return;
  delete st.studio[k];
  delete st.studioId[k];
}
/** Hauptort umstellen: gilt ab der aktuellen Woche für alles, was noch nicht begonnen ist. */
function setzeHauptort(art) {
  const ab = currentWeek();
  for (const k in st.log) {
    const [w, d] = k.split("|").map(Number);
    if (w >= ab && st.log[k].sets.some((z) => z.ok)) ortFesthalten(w, d);
  }
  st.hauptort = { art, ab };
}
/** Besuche je Studio über alle Zyklen: { id: { n, zuletzt } } */
function studioBesuche() {
  const out = {};
  [...st.archive.map((a) => a.data || {}), st].forEach((D) => {
    for (const k in D.studio || {}) {
      const tag = ((D.sess || {})[k] || {}).s || (D.dates || {})[k];
      if (!D.studio[k] || !tag) continue;
      const id = ortGleich((D.studioId || {})[k] || "std"),
        t = new Date(tag).getTime();
      const b = out[id] || (out[id] = { n: 0, zuletzt: 0 });
      b.n++;
      b.zuletzt = Math.max(b.zuletzt, t);
    }
  });
  return out;
}
/** Studios nach Zahl der Besuche, bei Gleichstand bleibt die bisherige Reihenfolge. */
function studiosNachBesuchen() {
  const b = studioBesuche(),
    n = (s) => (b[s.id] || { n: 0 }).n;
  return [...st.studios].sort((x, y) => n(y) - n(x));
}
function locOf(w, d) {
  return studioAn(w, d) ? studioVon(w, d) : "home";
}
/** Ort, unter dem Gewichte und Verlauf geführt werden: Ein Studio kann einem anderen gleichgestellt sein. */
function ortGleich(loc) {
  const z = st.ortWie[loc];
  return z && st.studios.some((x) => x.id === z) ? z : loc;
}
function studioName(id) {
  id = ortGleich(id || "std");
  if (!id || id === "std") return "Studio";
  const s = st.studios.find((x) => x.id === id);
  return s ? s.name : "Studio";
}
const GERAET = { LH: "Langhantel", KH: "Kurzhantel", SZ: "SZ-Stange", KG: "Körpergewicht" };
/** Name zum Anzeigen: „High Row (einarmig; Maschine)“ → ["High Row", "Einarmig · Maschine"]. Gespeichert wird immer der volle Name. */
function nameTeile(name) {
  const m = String(name || "").match(/^([^()]+?)\s*\(([^()]*)\)\s*(?:·\s*(.+))?$/);
  if (!m) return [String(name || ""), ""];
  const t = m[2]
    .split(/\s*[;·]\s*/)
    .filter(Boolean)
    .map((x) => GERAET[x] || x)
    .join(" · ");
  return [m[1], [t.charAt(0).toUpperCase() + t.slice(1), m[3]].filter(Boolean).join(" · ")];
}
/** Name mit Ausführung als Text: „Kniebeuge · Langhantel“. */
const nameText = (name) => nameTeile(name).filter(Boolean).join(" · ");
/** Übungsname als HTML: Name groß, Ausführung und Gerät klein dahinter – oder darunter, wenn es nicht in die Zeile passt. */
function nameHtml(name) {
  const [n, z] = nameTeile(name);
  return z ? `<span class="nz"><span>${esc(n)}</span> <small>${esc(z)}</small></span>` : esc(n);
}
function libRoh(name) {
  for (const g of GROUPS) {
    const e = LIB[g].find((x) => x.n === name);
    if (e) return { ...e, g };
  }
  const c = st.custom.find((x) => x.n === name);
  return c ? { ...c, o: "eigene", h: "" } : null;
}
function libEntry(name) {
  const e = libRoh(name);
  if (e) return e;
  const u = urName(name);
  return u !== name ? { ...libRoh(u), n: name } : null;
}
/** Benennt eine Übung überall um: Anzeige, Verlauf, Hinweise, Einstellungen. Gespeicherte Sätze bleiben unverändert. */
function umbenennen(alt, neu) {
  for (const k in st.namen) if (st.namen[k] === alt) st.namen[k] = neu;
  st.namen[alt] = neu;
  for (const k in st.namen) if (st.namen[k] === k) delete st.namen[k];
  // nach Namen gespeicherte Einstellungen mitnehmen (was der neue Name schon hat, bleibt)
  const zieh = (o) => {
    for (const k of Object.keys(o)) {
      const m = k === alt ? neu : k.startsWith(alt + "@") ? neu + k.slice(alt.length) : null;
      if (m == null) continue;
      if (o[m] == null) o[m] = o[k];
      delete o[k];
    }
  };
  [st.hints, st.exnotes, st.repMax, st.locMode, st.groupOv, st.hintHide].forEach((o) => o && zieh(o));
  const tausch = (a) => a.forEach((x, i) => x === alt && (a[i] = neu));
  tausch(st.set.tracked);
  st.set.tracked = [...new Set(st.set.tracked)];
  tausch(st.hiddenEx);
  Object.values(st.hiddenBy).forEach(tausch);
}
function exPrimary(name, slot) {
  if (st.groupOv[name]) return st.groupOv[name];
  const e = libEntry(name);
  if (e && e.g) return e.g;
  const c = st.custom.find((x) => x.n === name);
  return c ? c.g : slot.g;
}
function isSmall(name) {
  const e = libEntry(name);
  return !!(e && SMALL.includes(e.g)) || st.custom.some((c) => c.n === name && SMALL.includes(c.g));
}
/**
 * Gewichtsschritt einer Übung. loc: Ort der Einheit ("home" oder Studio-ID). Im Studio gibt es nur volle Raster:
 * Maschinen in 5-kg-Stufen, Kurzhanteln in 2-kg-Stufen (20, 22, 24 …). Ohne loc gilt das Homegym.
 */
function stepFor(name, loc) {
  const roh = name;
  name = urName(name);
  if (/KG\)/.test(name)) return 0;
  const r = studioRaster(roh, loc);
  if (r) return r;
  if (isSmall(name)) return 1.25;
  return /Kabel/.test(name) ? 1.25 : 2.5;
}
/** Feste Gewichtsstufen im Studio: 5 kg an Maschinen, 2 kg bei Kurzhanteln – sonst 0 (kein festes Raster). */
function studioRaster(name, loc) {
  if (!loc || loc === "home") return 0;
  if (isMachine(name)) return 5;
  if (/\bKH\b/.test(urName(name))) return 2;
  return 0;
}
/**
 * Setzt ein Gewicht auf das Studio-Raster. richtung: +1 nächste Stufe über alt, −1 nächste darunter, 0 nächstgelegene
 * (bei Gleichstand die leichtere). Ohne Raster bleibt das Gewicht, wie es ist.
 */
function aufRaster(kg, name, loc, richtung, alt) {
  const r = studioRaster(name, loc);
  if (!r || kg == null) return kg;
  const eps = 1e-9;
  if (richtung > 0) return Math.floor(alt / r + eps) * r + r;
  if (richtung < 0) return Math.max(0, Math.ceil(alt / r - eps) * r - r);
  const u = Math.floor(kg / r + eps) * r,
    o = u + r;
  return kg - u <= o - kg + eps ? u : o;
}
function capReps(rg, name) {
  const c = st.repMax[name];
  if (!c || (c.from && st.cycle < c.from)) return rg;
  const m = String(rg)
    .split("–")
    .map((x) => parseInt(x));
  const mx = c.max;
  if (m.length === 1) return isFinite(m[0]) && m[0] > mx ? String(mx) : rg;
  if (m[1] <= mx) return rg;
  const span = m[1] - m[0];
  return Math.max(1, mx - span) + "–" + mx;
}
function noteKey(name, w, d) {
  const l = locOf(w, d);
  return isMachine(name) && l !== "home" ? name + "@" + l : name;
}
function hintText(name, w, d) {
  const k = noteKey(name, w, d);
  if (st.hints[k] != null) return st.hints[k];
  const lib = libEntry(name);
  return [lib && lib.h, st.exnotes[k] || st.exnotes[name]].filter(Boolean).join("\n");
}
/** Übungen einer Gruppe für einen Ort. Im Studio zusätzlich alle Kurz-/Langhantel-, SZ- und Körpergewichtsübungen aus dem Homegym. */
function ortsListe(g, loc) {
  const passt = (o, n) => o === loc || (loc === "Studio" && o === "Homegym" && isFree(n));
  return [
    ...dedupeN((LIB[g] || []).filter((e) => passt(e.o, e.n)).map((e) => ({ ...e, n: canon(e.n), o: loc }))),
    ...st.custom.filter((x) => x.g === g && passt(x.o || "Homegym", x.n)).map((x) => ({ n: x.n, o: "eigene" })),
  ];
}
function dedupeN(a) {
  const s = new Set();
  return a.filter((e) => (s.has(e.n) ? false : (s.add(e.n), true)));
}
/** Plan-Platz → Tag, für alle Plätze der Studio-Varianten. */
const STUDIO_SLOT = {};
BASE_DAYS.forEach((b, d) => (b.studio || []).forEach((s) => (STUDIO_SLOT[s.id] = d)));

/**
 * Tausch-Liste eines Platzes in Woche w. Studio-Plätze gehören zu dem Studio, in dem an diesem Tag
 * trainiert wurde – so behalten ältere Einheiten ihre Übungen, auch wenn später ein anderes Studio dazukommt.
 */
function swapOrt(sid, w) {
  if (sid === VARIANTE) return locOf(w, gkTag(w, 3)); // je Ort: Hackenschmidt gibt es nur im Studio
  if (STUDIO_SLOT[sid] === undefined) return null;
  const d = gkTag(w, STUDIO_SLOT[sid]);
  return studioAn(w, d) ? studioVon(w, d) : st.curStudio;
}
/** Plan-Platz → Tag, an dem er im Plan steht – auch wenn er in einer Ganzkörper-Woche am anderen Tag dran ist. */
const PLATZ_TAG = {};
BASE_DAYS.forEach((b, d) => [...b.main, ...b.mix, ...(b.push || []), ...(b.studio || [])].forEach((s) => (PLATZ_TAG[s.id] = PLATZ_TAG[s.id] ?? d)));
const planTag = (sid) => PLATZ_TAG[sid] ?? PLATZ_TAG[ersatzFuer(sid)] ?? extraTag(sid);
/** Tag einer selbst hinzugefügten Übung (sonst undefined). */
function extraTag(sid) {
  for (const d in st.extra) if ((st.extra[d] || []).some((x) => x.id === sid)) return +d;
}
function swapsOf(sid, w) {
  const xd = extraTag(sid);
  if (xd !== undefined) {
    // Eigene Übung: frühere Einträge galten überall, neue nur am Ort, an dem trainiert wird
    const hier = (st.extraSwaps[locOf(w, gkTag(w, xd))] || {})[sid] || [];
    return [...(st.swaps[sid] || []), ...hier].sort((a, b) => a.from - b.from);
  }
  const ort = swapOrt(sid, w);
  return (ort === null ? st.swaps[sid] : (st.swapsBy[ort] || {})[sid]) || [];
}
/** Trägt ab Woche w eine andere Übung ein (name = null: Übung entfernt). */
function setSwap(sid, w, name) {
  delete st.tausch[w + "|" + sid];
  const xd = extraTag(sid);
  if (xd !== undefined) {
    const o = locOf(w, gkTag(w, xd)),
      l = st.extraSwaps[o] || (st.extraSwaps[o] = {});
    l[sid] = (l[sid] || []).filter((x) => x.from < w).concat([{ from: w, name }]);
    return;
  }
  const ort = swapOrt(sid, w);
  const liste = ort === null ? st.swaps : st.swapsBy[ort] || (st.swapsBy[ort] = {});
  liste[sid] = (liste[sid] || []).filter((s) => s.from < w).concat([{ from: w, name }]);
}

/** Sätze eines Platzes zum Anzeigen – aufgefüllt auf n Zeilen, ohne etwas zu speichern. */
function logView(w, d, sid, n) {
  const L = getLog(w, d, sid) || { sets: [] };
  const sets = L.sets.slice();
  while (sets.length < n) sets.push({ kg: "", reps: "", rir: "", ok: false });
  return { ...L, sets };
}

/** Ausgeblendete Übungen am Ort des gewählten Tages (lesen). */
function hidList() {
  const l = locOf(ui.w, ui.d);
  return l === "home" ? st.hiddenEx : st.hiddenBy[l] || st.hiddenEx;
}
/** … dieselbe Liste zum Ändern: Ein Studio bekommt beim ersten Ändern seine eigene Liste. */
function hidListEdit() {
  const l = locOf(ui.w, ui.d);
  if (l === "home") return st.hiddenEx;
  return st.hiddenBy[l] || (st.hiddenBy[l] = st.hiddenEx.slice());
}

/** Wählt in Woche w den ersten offenen Pflichttag. */
function gotoWeek(w) {
  ui.w = w;
  ui.d = 0;
  for (let d = 0; d < 3; d++) {
    if (!dayDone(w, d).done) {
      ui.d = d;
      break;
    }
  }
}
/** Tag beim Start: der erste offene Pflichttag. */
function pickDay() {
  for (let d = 0; d < 3; d++) {
    if (!dayDone(ui.w, d).done) {
      ui.d = d;
      return;
    }
  }
  ui.d = started(ui.w, 3) ? 3 : 0;
}
/**
 * Zwischenspeicher für einen Bildaufbau. Ansichten ändern den Zustand nicht, deshalb darf dort jedes Ergebnis
 * wiederverwendet werden. Außerhalb von render() ist er aus – dann wird immer frisch gerechnet.
 */
let _merk = null;
function gemerkt(fach, slot, w, rechne) {
  let a = _merk[fach].get(slot);
  if (!a) _merk[fach].set(slot, (a = {}));
  return w in a ? a[w] : (a[w] = rechne(slot, w));
}
function exName(slot, w) {
  return _merk ? gemerkt("ex", slot, w, exNameRoh) : exNameRoh(slot, w);
}
/** Was ohne den Tausch „nur heute“ auf dem Platz steht. */
function exNameDauer(slot, w) {
  return exNameRoh({ ...slot, id: slot.id, dauer: true }, w);
}
function exNameRoh(slot, w) {
  if ((slot.from && w < slot.from) || (slot.nur && w !== slot.nur)) return null;
  const heute = st.tausch[w + "|" + slot.id];
  if (heute && !slot.t && !slot.dauer) return canon(heute);
  const list = swapsOf(slot.id, w)
    .filter((s) => s.from <= w)
    .sort((a, b) => a.from - b.from);
  return canon(list.length ? list[list.length - 1].name : slot.ex);
}
function slotFor(d, sid) {
  const cur = (DAYS[d] || { slots: [] }).slots.find((s) => s.id === sid);
  if (cur) return cur;
  // Nicht im gerade gezeigten Plan (andere Woche, anderer Ort, Ganzkörper): am Tag suchen, zu dem der Platz gehört
  const t = planTag(sid),
    b = BASE_DAYS[t];
  if (!b) return null;
  const fuer = ersatzFuer(sid);
  if (fuer) return ersatzPlatz(b.main.find((s) => s.id === fuer), null, 3);
  return [...b.main, ...b.mix, ...(b.push || []), ...(b.studio || []), ...(st.extra[t] || [])].find((s) => s.id === sid);
}
function posOf(slot) {
  const d = planTag(slot.id),
    b = BASE_DAYS[d];
  const acc = b.push && b.push.includes(slot) ? b.push : b.studio && b.studio.includes(slot) ? b.studio : b.mix;
  return [...b.main, ...acc, ...(st.extra[d] || [])].findIndex((s) => s.id === slot.id) + 1;
}
/** Priorität eines Plan-Platzes: Hauptübungen 1, Grundübungen 2, Isolation und Optionales 3 – oder wie selbst festgelegt. */
function prioOf(s) {
  return st.prio[s.id] ?? ((s.t && !s.opt) || s.fest || s.nur ? 1 : s.opt || s.rt === "I" ? 3 : 2);
}
const prioWahl = (w, d) => st.prioWahl[w + "|" + d] ?? 3;
/** Gilt die Übung heute? Nicht entfernt, nicht übersprungen, optionale nur eingeblendet, Priorität gewählt – Begonnenes gilt immer. */
function zaehlt(w, d, s, wahl = prioWahl(w, d)) {
  if (exName(s, w) == null || isSkipped(w, d, s.id)) return false;
  if (slotStarted(w, d, s)) return true;
  return (!s.opt || !!ui.opt[w + "|" + d]) && prioOf(s) <= wahl;
}
function visSlots(d, w) {
  w = w ?? ui.w;
  const day = DAYS[d];
  return day ? day.slots.filter((s) => zaehlt(w, d, s)) : [];
}
/** Geschätzte Trainingsdauer in Minuten: je Satz 45 s Arbeit, dazwischen die Pause, je Übung 1,5 min Wechsel, Aufwärmen 5 min. */
function dauer(w, d, wahl) {
  let sek = 0;
  (daysFor(w)[d] || { slots: [] }).slots.forEach((s) => {
    if (!zaehlt(w, d, s, wahl) || (s.opt && !slotStarted(w, d, s))) return;
    const n = rx(s, w).sets;
    sek += n * 45 + (n - 1) * slotPause(s) + 90 + (s.t === "TOP" || s.t === "VAR" ? 300 : 0);
  });
  return Math.round(sek / 60);
}
function ssInfo(slot, d) {
  const sl = visSlots(d),
    i = sl.indexOf(slot);
  if (i < 0) return null;
  const nx = sl[i + 1],
    pv = sl[i - 1];
  const me = (st.cfg[slot.id] || {}).ss && nx && !nx.t;
  const prev = pv && !pv.t && (st.cfg[pv.id] || {}).ss;
  return me ? { pos: 1, other: nx } : prev ? { pos: 2, other: pv } : null;
}
/**
 * Die sichtbaren Übungen eines Tages in Blöcken, die man als Ganzes verschiebt: Hauptübung mit ihren Backoffs, Supersatz,
 * einzelne Übung.
 */
function bloecke(d) {
  const out = [];
  let paar = null;
  visSlots(d).forEach((s) => {
    const vor = out[out.length - 1],
      letzter = vor && vor[vor.length - 1];
    if (paar === s || (s.t && letzter && letzter.t && letzter.lift === s.lift)) {
      vor.push(s);
      paar = null;
      return;
    }
    const ss = s.t ? null : ssInfo(s, d);
    paar = ss && ss.pos === 1 ? ss.other : null;
    out.push([s]);
  });
  return out;
}
/** Setzt den Block an Stelle von auf Stelle nach und merkt sich die Reihenfolge des Tages. Ausgeblendete behalten ihre Nachbarn. */
function verschiebeBlock(d, von, nach) {
  const day = DAYS[d],
    bl = bloecke(d);
  if (von === nach || !bl[von] || !bl[nach]) return false;
  const paare = new Set(bl.filter((b) => b.length === 2 && !b[0].t).map((b) => b[0].id));
  const zug = bl[von].map((s) => s.id),
    ids = day.slots.map((s) => s.id).filter((id) => !zug.includes(id));
  const ziel = bl[nach].map((s) => s.id);
  ids.splice(nach < von ? ids.indexOf(ziel[0]) : ids.indexOf(ziel[ziel.length - 1]) + 1, 0, ...zug);
  st.order[day.okey] = ids.map((id) => ersatzFuer(id) || id);
  buildDays();
  // Wer vorher keinen Supersatz-Partner hatte, bekommt durch das Verschieben nicht plötzlich einen
  if (!day.gk)
    visSlots(d).forEach((s) => {
      const c = st.cfg[s.id];
      if (c && c.ss && !paare.has(s.id)) c.ss = false;
    });
  save();
  return true;
}
const isSkipped = (w, d, sid) => !!st.skip[w + "|" + d + "|" + sid];

