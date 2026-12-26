/* ---------- Einträge und Trainingszeit ---------- */
function lk(w, d, sid) {
  return w + "|" + gkTag(w, d) + "|" + sid;
}
/** Ist Tag d in dieser Woche im Ganzkörper-Tag aufgegangen, liegen seine Einträge beim Ganzkörper-Tag. */
function gkTag(w, d) {
  const m = st.wmerge[w];
  return m != null && d === m + 1 ? m : d;
}
function getLog(w, d, sid) {
  return st.log[lk(w, d, sid)];
}
function ensureLog(w, d, sid, n) {
  const k = lk(w, d, sid);
  if (!st.log[k]) st.log[k] = { sets: [] };
  const L = st.log[k];
  while (L.sets.length < n) L.sets.push({ kg: "", reps: "", rir: "", ok: false });
  return L;
}
function sessOf(w, d) {
  return st.sess[w + "|" + d];
}
/** Trainingszeit einer Einheit in ms ohne Pausen. s.p = Summe der Pausen in ms, s.ps = Beginn der laufenden Pause. */
function sessDauer(s) {
  const bis = s.e || s.ps || Date.now();
  return Math.max(0, new Date(bis) - new Date(s.s) - (s.p || 0));
}
/** Beendet eine laufende Pause und zählt sie zur Pausenzeit. */
function pauseEnde(s, bis = Date.now()) {
  if (!s || !s.ps) return;
  s.p = (s.p || 0) + Math.max(0, bis - new Date(s.ps));
  delete s.ps;
}
function sessDate(w, d) {
  const s = st.sess[w + "|" + d];
  const x = (s && s.s) || st.dates[w + "|" + d];
  return x ? new Date(x) : null;
}
function slotStarted(w, d, s) {
  const L = getLog(w, d, s.id);
  return !!(L && L.sets.some((z) => z.ok));
}
function started(w, d) {
  const dy = daysFor(w)[d];
  if (!dy) return false;
  return dy.slots.some((s) => {
    const L = getLog(w, d, s.id);
    return L && L.sets.some((z) => z.ok);
  });
}
function dayDone(w, d) {
  if (!_merk) return dayDoneRoh(w, d);
  const k = w + "|" + d;
  return _merk.tag[k] || (_merk.tag[k] = dayDoneRoh(w, d));
}
function dayDoneRoh(w, d) {
  const day = daysFor(w)[d];
  if (!day) return { all: 0, ok: 0, done: false };
  if (day.inGK != null) return dayDone(w, day.inGK);
  let all = 0,
    ok = 0;
  day.slots.forEach((s) => {
    if (!zaehlt(w, d, s) || (s.opt && !slotStarted(w, d, s))) return;
    const r = rx(s, w);
    const L = getLog(w, d, s.id);
    all += r.sets;
    if (L) ok += L.sets.slice(0, r.sets).filter((z) => z.ok).length;
  });
  const se = st.sess[w + "|" + d];
  return { all, ok, done: (all > 0 && ok >= all) || !!(se && se.e && ok > 0) };
}
function weekDone(w) {
  return (
    [0, 1, 2].every((d) => dayDone(w, d).done) &&
    (!started(w, 3) || dayDone(w, 3).done) &&
    (daysFor(w).length < 5 || !started(w, 4) || dayDone(w, 4).done)
  );
}
function currentWeek() {
  let last = 0;
  for (const k in st.log) {
    const w = +k.split("|")[0];
    if (w > last && st.log[k].sets.some((z) => z.ok)) last = w;
  }
  for (const k in st.sess) {
    const w = +k.split("|")[0];
    if (w > last) last = w;
  }
  if (!last) return calWeek();
  const done = [0, 1, 2].every((d) => dayDone(last, d).done) && (!started(last, 3) || dayDone(last, 3).done);
  return Math.min(NW, done ? last + 1 : last);
}
/** Tage seit dem letzten Training (Ende der letzten Einheit) – vor dem Zeitpunkt bis, sonst bis heute. */
function tageOhneTraining(bis = Date.now()) {
  let last = 0;
  for (const k in st.sess) {
    const t = new Date(st.sess[k].e || st.sess[k].s).getTime();
    if (t < bis && t > last) last = t;
  }
  return last ? (bis - last) / 864e5 : 0;
}
const PAUSE_TAGE = 8; // eine ganze Woche ohne Training = Pause
/** War die Einheit (w, d) die erste nach einer Pause? Dann zählt ein schwächeres Ergebnis bei Assistenzen nicht als Rückschritt. */
function nachPause(w, d) {
  if (st.comeback[w]) return true;
  const s = st.sess[w + "|" + d];
  return !!s && tageOhneTraining(new Date(s.s).getTime()) >= PAUSE_TAGE;
}
/** Soll vor dieser Einheit gefragt werden, wie es nach der Pause weitergeht? */
function pauseFrage(w, d) {
  if (started(w, d) || st.comeback[w] || w !== currentWeek()) return 0;
  const t = tageOhneTraining();
  return t >= PAUSE_TAGE ? Math.floor(t) : 0;
}
/** Block neu starten: wie viele Wochen des aktuellen Blocks schon hinter dir liegen (die werden wiederholt). */
function neustartWochen(w) {
  const z = planZeile(w),
    blk = WK[z - 1][0];
  return z - (WK.findIndex((r) => r[0] === blk) + 1);
}
function runningSess() {
  for (const k in st.sess) {
    const s = st.sess[k];
    if (s && s.s && !s.e) return k;
  }
  return null;
}
function curTarget() {
  const k = runningSess();
  if (!k) return null;
  const [w, d] = k.split("|").map(Number);
  return { w, d };
}
function sessionsAll() {
  const out = [];
  for (let w = 1; w <= NW; w++) {
    const DX = daysFor(w);
    for (let d = 0; d < DX.length; d++) {
      if (!started(w, d)) continue;
      const dt = sessDate(w, d),
        s = st.sess[w + "|" + d],
        dd = dayDone(w, d);
      out.push({
        w,
        d,
        tag: DX[d].pull ? "Pull" : DX[d].split ? "Push" : DX[d].tag,
        date: dt,
        dur: s && s.s && s.e ? sessDauer(s) : null,
        ok: dd.ok,
        all: dd.all,
        done: dd.done,
      });
    }
  }
  return out.sort((a, b) => (b.date || 0) - (a.date || 0));
}
function weekStreak() {
  const cw = currentWeek();
  let n = 0;
  for (let w = cw; w >= 1; w--) {
    if (weekDone(w)) n++;
    else if (w === cw) continue;
    else break;
  }
  return n;
}

/* ---------- Vorgaben: Gewicht, Sätze, Wiederholungen, RIR ---------- */
/** Bestes geschätztes 1RM aus den Topsets eines Blocks (ohne Deload). */
function blockBest(lift, blk) {
  const v = [];
  for (let w = 1; w <= NW; w++) if (W(w).block === blk && !W(w).deload) v.push(topE1(lift, w));
  const ok = v.filter((x) => x != null);
  return ok.length ? Math.max(...ok) : null;
}
/**
 * Rechen-1RM eines Blocks wie bei Rise'n'Grind: Block 1 = Startwert, danach das beste geschätzte 1RM des Vorblocks –
 * nur wenn es gestiegen ist (nie weniger als vorher) und höchstens 5 % mehr. Eigene Einträge in den Einstellungen gehen vor.
 */
function blockBase(lift, blk) {
  const s = st.set;
  if (blk === 1) return num(s[lift]);
  const eigen = num(s[lift + blk]);
  if (eigen != null) return eigen;
  const vor = blockBase(lift, blk - 1),
    best = blockBest(lift, blk - 1);
  return best == null || vor == null ? vor : Math.max(vor, Math.min(best, vor * 1.05));
}
function base1RM(lift, w) {
  const blk = W(w).block,
    s = st.set;
  if (lift === "pkb") return blockBase("kb", blk) * s.fpkb;
  if (lift === "pbd") return blockBase("bd", blk) * s.fpbd;
  return blockBase(lift, blk);
}
const isCalibW = (w) => w >= 1 && w <= NW && W(w).phase === "Peak" && !W(w).wieder;
const isCalib = (slot, w) => slot && slot.t === "BO" && !slot.opt && ["kb", "bd", "kh"].includes(slot.lift) && isCalibW(w);
/**
 * Geschätztes 1RM eines Satzes. leicht = { rmax, stufe } für Topset und Variante: In bewusst leichten Wochen ist die
 * eingeplante Reserve (stufe) größer als das, was sich eintragen lässt – eine eingetragene 3 zählt dann als diese Reserve.
 */
function setE1(set, defReps, defRir, leicht) {
  const kg = num(set.kg);
  if (!kg) return null;
  const r = num(set.reps) ?? num(defReps);
  let q = num(set.rir) ?? num(defRir);
  if (leicht && q != null && q >= leicht.rmax && leicht.stufe > q) q = leicht.stufe;
  if (!r || q == null) return null;
  return Math.round((kg / pct(r, q)) * 10) / 10;
}
function topE1(lift, w) {
  const [d, sid] = LIFTDAY[lift];
  const L = getLog(w, d, sid);
  if (!L || !L.sets[0]) return null;
  const P = W(w);
  const reps = lift === "pkb" ? P.pkr : P[{ bd: "bdt", kb: "kbt", kh: "kht", pbd: "pbt" }[lift]];
  const rir = lift === "pkb" ? P.vr : P.top;
  return setE1(L.sets[0], reps, rir, { rmax: P.rmax, stufe: lift === "pkb" ? rirVerlauf(P.vr, L.sets.length)[0] : P.top });
}
function fbAdj(block) {
  const f = st.fb[block];
  return f && f.use !== false && f.adj ? f.adj : 0;
}
function formAdj(w, d) {
  const f = st.form[w + "|" + d];
  return f != null && f <= 2 ? 1 : 0;
}
function fbCalc(f) {
  if (!f || !f.a || f.a.filter((x) => x != null).length < 4) return null;
  const s = f.a.reduce((acc, oi, qi) => acc + FBQ[qi][1][oi][1], 0);
  return s >= 2 ? 1 : s <= -2 ? -1 : 0;
}
function rx(slot, w) {
  return _merk ? gemerkt("rx", slot, w, rxRoh) : rxRoh(slot, w);
}
function rxRoh(slot, w) {
  const P = W(w),
    red = P.deload ? 1 : 0;
  if (slot.t === "TOP") {
    const reps = P[{ bd: "bdt", kb: "kbt", kh: "kht", pbd: "pbt" }[slot.lift]];
    const stufe = P.top + formAdj(w, gkTag(w, planTag(slot.id))); // Laststufe; über RIR_MAX heißt: bewusst leichter
    const p = pct(reps, stufe);
    const a = anpassung(slot, w, base1RM(slot.lift, w));
    return { sets: 1, reps, rir: Math.min(P.rmax, stufe), stufe, leicht: stufe > P.rmax, pct: p, kg: rnd(a.ref * p), planKg: rnd(base1RM(slot.lift, w) * p), anpassung: a.vw, formUp: stufe > P.top };
  }
  const ov = st.setov[w + "|" + slot.id];
  if (slot.t === "VAR") {
    // Gleiches Gewicht in allen Sätzen: Der Ziel-RIR gilt für den letzten Satz, davor je Satz 0,5 mehr (Ermüdung).
    const sets = ov ?? Math.max(1, P.pks - red),
      stufen = rirVerlauf(P.vr, sets);
    const p = pct(P.pkr, stufen[0]);
    const a = anpassung(slot, w, base1RM("pkb", w));
    return { sets, reps: P.pkr, rir: Math.min(P.rmax, P.vr), rirSaetze: stufen.map((v) => Math.min(P.rmax, v)), stufen, leicht: stufen[0] > P.rmax, pct: p, kg: rnd(a.ref * p), planKg: rnd(base1RM("pkb", w) * p), anpassung: a.vw };
  }
  if (slot.t === "BO") {
    const k = { bd: ["bdb", "bds"], bdh: ["bdhr", "bdhs"], kb: ["kbb", "kbs", "kbo"], kh: ["khb", "khs"], pbd: ["pbb", "pbs"] }[slot.rk || slot.lift];
    const e = topE1(slot.lift, w);
    const basis = e ?? base1RM(slot.lift, w);
    // Dynamische Anpassung: Wer in der Vorwoche mehr geschafft hat als vorgegeben, bekommt mehr – nie weniger als das Topset ergibt.
    const vw = P.deload ? null : backoffVorwoche(slot, w, k);
    const ref = vw && vw.ref > basis ? vw.ref : basis;
    const p = P.bo + (slot.plus || 0);
    return {
      sets: ov ?? Math.max(1, P[k[1]] - red) + (P.deload || slot.opt ? 0 : st.boAdd[slot.lift] || 0),
      reps: P[k[0]],
      pct: p,
      kg: rnd(ref * p),
      vorwoche: ref === basis ? null : vw,
      optSatz: !P.deload && !slot.gk && ov == null && P[k[2]] ? 1 : 0, // laut Vorlage möglicher zusätzlicher Satz
    };
  }
  const c = st.cfg[slot.id] || {};
  const nm = exName(slot, w);
  const sb = nm && stalled(nm, w) ? 1 : 0;
  return {
    setback: !!sb,
    sets: ov ?? Math.min(slot.cap ?? 9, Math.max(1, (c.n ?? slot.n) - red + fbAdj(P.block)) + sb),
    reps: capReps(nm && st.set.tracked.includes(nm) ? "6–8" : slot.rt === "I" ? P.ri : P.rg, nm),
    rir: P.acc,
  };
}
/**
 * Backoff-Leistung der letzten trainierten Woche desselben Blocks: Waren alle vorgegebenen Sätze mit den vorgegebenen
 * Wiederholungen geschafft, ergibt das leichteste geschaffte Gewicht geteilt durch den damaligen Anteil eine Bezugsgröße
 * für diese Woche. Beispiel: 90 kg statt 87,5 kg bei 72 % → Bezug 125 kg → bei 74 % diese Woche 92,5 kg.
 */
function backoffVorwoche(slot, w, k) {
  const P = W(w),
    d = LIFTDAY[slot.lift][0];
  for (let v = w - 1; v >= 1; v--) {
    const Pv = W(v);
    if (Pv.block !== P.block || Pv.anlauf !== P.anlauf) return null;
    if (Pv.deload) continue;
    const L = getLog(v, d, slot.id);
    if (!L || !L.sets.some((z) => z.ok)) continue;
    const soll = st.setov[v + "|" + slot.id] ?? Pv[k[1]];
    const saetze = L.sets.slice(0, soll);
    if (saetze.length < soll || !saetze.every((z) => z.ok && num(z.kg) && (num(z.reps) ?? Pv[k[0]]) >= Pv[k[0]])) return null;
    const kg = Math.min(...saetze.map((z) => num(z.kg)));
    return { ref: kg / (Pv.bo + (slot.plus || 0)), w: v, kg, reps: Pv[k[0]] };
  }
  return null;
}
/**
 * Topset und Variante nach der Vorwoche richten: Aus den Sätzen der letzten Woche desselben Blocks (Gewicht, Wdh., RIR)
 * ergibt sich ein geschätztes 1RM (Mittel über die Sätze). Lag es unter dem Plan, wird nicht gesteigert;
 * lag es darüber, darf es bis + 5 % über den Plan gehen. Nie unter 90 % des Plans (Tippfehler, Ausreißer).
 */
/** RIR je Satz bei gleichem Gewicht: letzter Satz = Ziel, davor je 0,5 mehr – z. B. Ziel 2 bei 3 Sätzen: 3 · 2,5 · 2. */
const rirVerlauf = (ziel, n) => [...Array(n)].map((_, i) => ziel + (n - 1 - i) * 0.5);
function vorwocheE1(slot, w) {
  const P = W(w),
    d = planTag(slot.id);
  for (let v = w - 1; v >= 1; v--) {
    const Pv = W(v);
    if (Pv.block !== P.block || Pv.anlauf !== P.anlauf) return null;
    if (Pv.deload || exName(slot, v) !== exName(slot, w)) continue; // in der Woche war etwas anderes dran
    const L = getLog(v, d, slot.id);
    const ss = L ? L.sets.filter((z) => z.ok && num(z.kg) != null) : [];
    if (!ss.length) continue;
    const planReps = slot.t === "VAR" ? Pv.pkr : null;
    // Plan-RIR je Satz; spätere Sätze werden um die eingeplante Ermüdung bereinigt, damit „wie geplant“ genau den Plan ergibt
    const planSaetze = slot.t === "VAR" ? rirVerlauf(Pv.vr, L.sets.length) : [Pv.top];
    const e1 = ss.map((z) => {
      const i = L.sets.indexOf(z),
        plan = planSaetze[i] ?? planSaetze[planSaetze.length - 1],
        mehr = planSaetze[0] - plan;
      // eingetragen wird höchstens RIR_MAX: War mehr Reserve eingeplant, zählt eine eingetragene 3 als die geplante
      const q = num(z.rir),
        rir = q == null || (q >= Pv.rmax && plan > q) ? plan : q;
      return num(z.kg) / pct(num(z.reps) ?? planReps ?? 1, rir + mehr);
    });
    const zeig = (x) => fk(Math.min(Pv.rmax, x));
    return { e: e1.reduce((a, b) => a + b, 0) / e1.length, w: v, rirs: ss.map((z) => (z.rir === "" || z.rir == null ? zeig(planSaetze[L.sets.indexOf(z)] ?? planSaetze[0]) : z.rir)), planRir: planSaetze.map(zeig).join(" · ") };
  }
  return null;
}
function anpassung(slot, w, plan) {
  if (W(w).deload || !plan) return { ref: plan, vw: null };
  const vw = vorwocheE1(slot, w);
  if (!vw) return { ref: plan, vw: null };
  // kleine Abweichungen (unter 1,5 %) sind Rundung – dann gilt der Plan
  const ref = Math.abs(vw.e - plan) < plan * 0.015 ? plan : Math.max(plan * 0.9, Math.min(vw.e, plan * 1.05));
  return { ref, vw: { ...vw, richtung: ref < plan ? "down" : ref > plan ? "up" : "" } };
}
function accRir(i, n, P) {
  if (P.deload) return Math.min(P.rmax, P.acc);
  if (n === 1) return 1;
  if (i === 0) return 1.5;
  if (i === n - 1) return 0;
  return 1;
}
const rirTxt = (v) => (v === 1.5 ? "1–2" : fk(v));
function slotPause(slot) {
  const c = st.cfg[slot.id] || {};
  return c.ps != null ? c.ps : pauseSec(slot.p);
}
function pauseTxt(slot) {
  const c = st.cfg[slot.id] || {};
  return c.ps != null ? mmss(c.ps) + " min" : String(slot.p || "");
}
function pauseSec(p) {
  if (!p || /direkt/.test(p)) return 0;
  const m = String(p)
    .replace(",", ".")
    .match(/[\d.]+/);
  return m ? Math.round(parseFloat(m[0]) * 60) : 0;
}
/**
 * Aufwärmen im Studio ohne 25-kg-Scheiben: Stange + 2 × 20 (60 kg), dann je Schritt ein Scheibenpaar mehr – möglichst 20er,
 * also 60 · 100 · 140 –, der letzte Aufwärmsatz bleibt gut 6 % unter dem Zielgewicht. Umgesteckt wird dabei nichts.
 */
function warmupsStudio(kg) {
  const steps = [60];
  for (let s = 60, p; steps.length < 5 && (p = [20, 15, 10].find((x) => s + 2 * x <= kg * 0.94)); ) steps.push((s += 2 * p));
  const reps = [5, 3, 2, 1, 1];
  return steps.map((s, k) => [s, reps[k]]);
}
/** Hat der Ort 25-kg-Scheiben? Homegym ja, Studios nur mit Häkchen in den Einstellungen. */
const hat25 = (loc) => !loc || loc === "home" || !!(st.studios.find((x) => x.id === ortGleich(loc)) || {}).s25;
function warmPlates(kg) {
  const S0 = num(st.set.wustart) ?? 70;
  const R = (kg - S0) / 2;
  const big = [];
  let rest = R,
    cap = R >= 45 ? 20 : 15;
  if (kg > 150 && rest >= 25) {
    big.push(25);
    rest -= 25;
    cap = 15;
  }
  for (let k = big.length; k < 3; k++) {
    if (rest < 10) break;
    const a = Math.min(cap, Math.floor(rest / 5) * 5);
    if (a < 10) break;
    big.push(a);
    rest -= a;
    cap = Math.min(a, 15);
  }
  return { S0, R, big };
}
function warmups(kg, loc) {
  if (!hat25(loc) && kg > 65) return warmupsStudio(kg);
  const { S0, R, big } = warmPlates(kg);
  if (kg <= S0 + 5)
    return [
      ["Stange", 10],
      [rnd(kg * 0.6), 5],
      [rnd(kg * 0.8), 3],
    ];
  const steps = [S0];
  let cum = 0,
    hit = false;
  big.forEach((a) => {
    cum += a;
    if (cum < R - 0.01) steps.push(S0 + 2 * cum);
    else hit = true;
  });
  if (hit && kg - 10 > steps[steps.length - 1]) steps.push(kg - 10);
  const reps = [5, 3, 2, 1, 1];
  return steps.map((s, k) => [s, reps[k]]);
}

/* ---------- Frühere Zyklen ---------- */
let _frueher = null;
/**
 * Was aus früheren Zyklen im Archiv liegt, neueste zuerst: Übungseinträge je Übungsname und alle Einheiten.
 * Wird nur gelesen – das Archiv selbst bleibt, wie es beim Zyklus-Start abgelegt wurde.
 */
function frueher() {
  if (_frueher) return _frueher;
  const nach = {},
    einheiten = [];
  st.archive.forEach((a) => {
    const D = a.data || {};
    const ortVon = (k) => ((D.studio || {})[k] ? (D.studioId || {})[k] || "std" : "home");
    for (const k in D.log || {}) {
      const L = D.log[k];
      if (!L || !L.name || !Array.isArray(L.sets) || !L.sets.some((z) => num(z.kg) != null)) continue;
      const [w, d, sid] = k.split("|");
      const s = (D.sess || {})[w + "|" + d],
        tag = (s && s.s) || (D.dates || {})[w + "|" + d];
      const name = canon(L.name);
      (nach[name] || (nach[name] = [])).push({ x: 0, di: +d, L, cy: a.n, aw: +w, sid, loc: L.loc || ortVon(w + "|" + d), tm: tag ? new Date(tag).getTime() : 0 });
    }
    for (const k in D.sess || {}) {
      const s = D.sess[k];
      if (!s || !s.s) continue;
      const [w, d] = k.split("|").map(Number);
      einheiten.push({ cy: a.n, w, d, tag: (D.wsplit || {})[w] === d ? "Push" : TAGS[d] === "PULL" ? "Pull" : TAGS[d] || "", date: new Date(s.s), dur: s.e ? sessDauer(s) : null, ort: ortVon(k) });
    }
  });
  for (const n in nach) nach[n].sort((p, q) => q.cy - p.cy || q.aw - p.aw || q.tm - p.tm);
  einheiten.sort((p, q) => q.date - p.date);
  return (_frueher = { nach, einheiten });
}
/** Bestes geschätztes 1RM einer Hauptübung aus früheren Zyklen: { e, cy } oder null. */
function bestFrueher(lift) {
  let b = null;
  st.archive.forEach((a) => {
    const e = a.best && a.best[lift];
    if (e && (!b || e > b.e)) b = { e, cy: a.n };
  });
  return b;
}

/* ---------- Letztes Mal und Vorschläge ---------- */
function exposures(name, w, d, sid) {
  const out = [];
  const curS = sessDate(w, d);
  const cutoff = curS ? curS.getTime() : Infinity;
  // Beinübungen laufen je Beintag getrennt weiter (UK1 mit UK1). Es zählt der Tag im Plan, nicht der im Ganzkörper.
  const tag = (sid && planTag(sid)) ?? d,
    legDay = tag === 1 || tag === 3;
  for (let x = w; x >= 1; x--) {
    const DX = daysFor(x);
    for (let di = 0; di < DX.length; di++) {
      if (x === w && di === d) continue;
      for (const s of DX[di].slots) {
        if (s.t || (legDay && (planTag(s.id) ?? di) !== tag)) continue;
        const L = getLog(x, di, s.id);
        if (!L || (canon(L.name) || exName(s, x)) !== name || !L.sets.some((z) => num(z.kg) != null)) continue;
        if (isMachine(name) && ortGleich(L.loc || locOf(x, di)) !== ortGleich(locOf(w, d))) continue;
        const dt = sessDate(x, di);
        const tm = dt ? dt.getTime() : null;
        if (x === w && (tm == null || tm >= cutoff)) continue;
        out.push({ x, di, L, tm: tm ?? x * 10 + di });
      }
    }
    if (out.length >= 2 && out.some((o) => o.x < w)) break;
  }
  out.sort((a, b) => b.x - a.x || b.tm - a.tm);
  // Im neuen Zyklus noch nichts (oder erst einmal) gemacht: weiter mit dem, was im Zyklus davor zuletzt lief
  if (out.length < 2)
    for (const e of frueher().nach[name] || []) {
      if (legDay && (planTag(e.sid) ?? e.di) !== tag) continue;
      if (isMachine(name) && ortGleich(e.loc) !== ortGleich(locOf(w, d))) continue;
      out.push(e);
      if (out.length >= 2) break;
    }
  return out;
}
function lastTime(name, w, d, sid) {
  const e = exposures(name, w, d, sid)[0];
  if (!e) return null;
  const done = e.L.sets.filter((z) => num(z.kg) != null);
  const kg = Math.max(...done.map((z) => num(z.kg)));
  // Bewertet werden nur die Sätze mit dem höchsten Gewicht. Wurde danach leichter weitergemacht,
  // war das Gewicht für alle Sätze zu schwer – das zählt nicht als geschafft.
  const oben = done.filter((z) => num(z.kg) === kg);
  return {
    w: e.x,
    alt: e.cy || 0, // aus einem früheren Zyklus (Nummer), sonst 0
    same: e.x === w,
    nachPause: e.cy ? false : nachPause(e.x, e.di),
    rir: num(oben[0].rir),
    kg,
    reps: done
      .map((z) => z.reps)
      .filter(Boolean)
      .join(" · "),
    first: parseInt(oben[0].reps),
    last: parseInt(oben[oben.length - 1].reps),
    min: Math.min(...oben.map((z) => parseInt(z.reps) || 0)),
    reduziert: oben.length < done.length,
  };
}
function history(name, w) {
  const out = [];
  for (let x = w - 1; x >= 1 && out.length < 3; x--) {
    if (W(x).deload) continue;
    const DX = daysFor(x);
    let hit = null;
    for (let di = 0; di < DX.length && !hit; di++)
      for (const s of DX[di].slots) {
        if (s.t || exName(s, x) !== name) continue;
        const L = getLog(x, di, s.id);
        if (L && L.sets.some((z) => num(z.kg) != null)) {
          const dn = L.sets.filter((z) => num(z.kg) != null),
            kg = Math.max(...dn.map((z) => num(z.kg))),
            oben = dn.filter((z) => num(z.kg) === kg);
          hit = { kg, last: parseInt(oben[oben.length - 1].reps) || 0, setback: !!L.setback, pause: nachPause(x, di) };
          break;
        }
      }
    if (hit) out.push(hit);
  }
  return out;
}
function stalled(name, w) {
  if (W(w).deload || stepFor(name) === 0) return false;
  const h = history(name, w);
  if (h.length < 3) return false;
  return h[0].kg > 0 && h[0].kg === h[1].kg && h[1].kg === h[2].kg && h[0].last <= h[2].last && !h.some((x) => x.setback || x.pause);
}
function lastInfo(slot, w, d) {
  const name = exName(slot, w);
  if (slot.t) {
    d = planTag(slot.id);
    for (let x = w - 1; x >= 1; x--) {
      if ((W(x).deload && !W(w).deload) || exName(slot, x) !== name) continue;
      const L = getLog(x, d, slot.id);
      if (L && L.sets.some((z) => num(z.kg) != null)) return { sets: L.sets };
    }
    const alt = hauptFrueher(d, slot);
    return alt ? { sets: alt } : null;
  }
  const e = exposures(name, w, d, slot.id)[0];
  return e ? { sets: e.L.sets } : null;
}
function prevSets(slot, w, d) {
  const name = exName(slot, w);
  if (slot.t) {
    d = planTag(slot.id);
    for (let x = w - 1; x >= 1; x--) {
      const L = getLog(x, d, slot.id);
      if (exName(slot, x) === name && L && L.sets.some((z) => num(z.kg) != null)) return L.sets;
    }
    return hauptFrueher(d, slot);
  }
  const e = exposures(name, w, d, slot.id)[0];
  return e ? e.L.sets : null;
}
/** Letzter Eintrag eines Plan-Platzes der Hauptübungen in früheren Zyklen (ohne Deload-Wochen). */
function hauptFrueher(d, slot) {
  for (let i = st.archive.length - 1; i >= 0; i--) {
    const { log = {}, wmerge = {} } = st.archive[i].data || {};
    for (let x = 30; x >= 1; x--) {
      if ((WK[x - 1] || [])[1] === "Deload") continue;
      const L = log[x + "|" + (wmerge[x] != null && d === wmerge[x] + 1 ? d - 1 : d) + "|" + slot.id];
      if (L && (!L.name || canon(L.name) === canon(slot.ex)) && L.sets.some((z) => num(z.kg) != null)) return L.sets;
    }
  }
  return null;
}
/**
 * Erste Einheit im neuen Zyklus: Lief die Übung zuletzt mit weniger Wiederholungen (späterer Block),
 * wird das Gewicht über das geschätzte 1RM auf den neuen Wiederholungsbereich umgerechnet.
 */
function zyklusStart(name, lt, range) {
  const pr = String(range)
    .split("–")
    .map((x) => parseInt(x));
  const lo = pr[0],
    hi = pr[1] ?? pr[0],
    schritt = stepFor(name);
  if (!lt.alt || !schritt || !lt.first || lt.first >= lo) return null;
  const e = lt.kg / pct(lt.first, lt.rir ?? 1);
  const kg = Math.floor((e * pct(Math.round((lo + hi) / 2), 2)) / schritt) * schritt;
  return kg > 0 && kg < lt.kg ? { kg, d: "umgerechnet", umgerechnet: true } : null;
}
function suggest(name, lt, range, w, d) {
  if (!lt) return null;
  const um = zyklusStart(name, lt, range);
  if (um) return um;
  let v = suggestRoh(name, lt, range, w, d);
  // Im Studio auf die festen Stufen der Maschine bzw. der Kurzhanteln setzen
  if (v && w) {
    const loc = locOf(w, d ?? ui.d);
    const ri = v.kg > lt.kg ? 1 : v.kg < lt.kg ? -1 : 0;
    const kg = aufRaster(v.kg, name, loc, ri, lt.kg);
    if (kg !== v.kg) {
      const dk = kg - lt.kg;
      v = { ...v, kg, d: dk > 0 ? "+" + fk(dk) : dk < 0 ? "−" + fk(-dk) : "±0", raster: true };
    }
  }
  // Erste Einheit nach einer Pause: schwächer ist erlaubt – kein Rückschritt, kein neuer Anlauf
  if (lt.nachPause && v && v.kg < lt.kg) return { kg: lt.kg, d: "±0 · nach der Pause" };
  return v;
}
function suggestRoh(name, lt, range, w, d) {
  const loc = w ? locOf(w, d ?? ui.d) : null;
  if (w && stalled(name, w)) {
    const st_ = stepFor(name, loc);
    return { kg: Math.floor((lt.kg * 0.9) / st_) * st_, d: "Setback −10 %", setback: true };
  }
  const pr = String(range)
    .split("–")
    .map((x) => parseInt(x));
  const lo = pr[0],
    hi = pr[1] ?? pr[0];
  const st_ = stepFor(name, loc);
  if (st_ > 0 && lt.reduziert)
    return lt.first >= hi ? { kg: lt.kg, d: "±0 · alle Sätze mit diesem Gewicht schaffen" } : { kg: Math.max(0, lt.kg - st_), d: "−" + fk(st_) + " · letztes Mal nicht alle Sätze geschafft", reduziert: true };
  if (isSmall(name) && st_ > 0) {
    const ok = (x) => x && x.min >= hi;
    const ex = exposures(name, w, d ?? ui.d);
    const p2 = ex[1]
      ? (() => {
          const dn = ex[1].L.sets.filter((z) => num(z.kg) != null);
          return { kg: Math.max(...dn.map((z) => num(z.kg))), min: Math.min(...dn.map((z) => parseInt(z.reps) || 0)) };
        })()
      : null;
    if (ok(lt) && p2 && p2.kg === lt.kg && ok(p2)) return { kg: lt.kg + st_, d: "+" + fk(st_) };
    if (ok(lt)) return { kg: lt.kg, d: "±0 · noch einmal bestätigen" };
    if (lt.first < lo) return { kg: Math.max(0, lt.kg - st_), d: "−" + fk(st_) };
    return { kg: lt.kg, d: "±0" };
  }
  if (st_ > 0 && lt.last >= hi) return { kg: lt.kg + st_, d: "+" + fk(st_) };
  if (st_ > 0 && lt.first < lo) return { kg: Math.max(0, lt.kg - st_), d: "−" + fk(st_) };
  return { kg: lt.kg, d: "±0" };
}
/** Reihenfolge aller Sätze des Tages, Supersätze verschränkt. */
function satzFolge() {
  const w = ui.w,
    d = ui.d,
    day = DAYS[d];
  const q = [];
  const shown = visSlots(d, w);
  for (let k = 0; k < shown.length; k++) {
    const s = shown[k],
      n = rx(s, w).sets;
    const ss = s.t ? null : ssInfo(s, d);
    if (ss && ss.pos === 1 && shown[k + 1] === ss.other) {
      const o = shown[k + 1],
        m = rx(o, w).sets;
      for (let i = 0; i < Math.max(n, m); i++) {
        if (i < n) q.push([s.id, i]);
        if (i < m) q.push([o.id, i]);
      }
      k++;
    } else for (let i = 0; i < n; i++) q.push([s.id, i]);
  }
  return q;
}

