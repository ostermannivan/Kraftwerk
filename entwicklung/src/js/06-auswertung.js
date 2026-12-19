/* ---------- Bestwerte, Körpergewicht, Übungsstatistik ---------- */
function bestMain(lift, excludeW) {
  let b = null;
  for (let w = 1; w <= NW; w++) {
    if (w === excludeW || W(w).deload) continue;
    const e = topE1(lift, w);
    if (e != null && (!b || e > b.e)) {
      const [d, sid] = LIFTDAY[lift];
      const s = getLog(w, d, sid).sets[0];
      b = {
        e,
        w,
        kg: num(s.kg),
        reps: num(s.reps) ?? W(w)[{ bd: "bdt", kb: "kbt", kh: "kht" }[lift]],
        rir: num(s.rir) ?? W(w).top,
        date: sessDate(w, d),
      };
    }
  }
  return b;
}
/** Bestes geschätztes 1RM einer Zusatz-Rekord-Übung aus früheren Zyklen: { e, cy } oder null. */
function bestTrackedFrueher(name) {
  let b = null;
  (frueher().nach[name] || []).forEach((x) => {
    if ((WK[x.aw - 1] || [])[1] === "Deload") return;
    x.L.sets.forEach((z, i) => {
      const e = setE1(z, num(z.reps) ?? parseInt(z.reps), i === 0 ? 1.5 : i === x.L.sets.length - 1 ? 0 : 1);
      if (e != null && (!b || e > b.e)) b = { e, cy: x.cy };
    });
  });
  return b;
}
/** Übungen, die nur in früheren Zyklen vorkommen: Name, schwerstes Gewicht, letzter Eintrag. */
function uebungenFrueher(schonDa) {
  const m = {};
  const N = frueher().nach;
  for (const n in N)
    N[n].forEach((x) => {
      if (MAIN_NAMES.includes(n)) return;
      const name = isMachine(n) && x.loc !== "home" ? n + " · " + studioName(x.loc) : n;
      if (schonDa.has(name)) return;
      const kg = Math.max(...x.L.sets.filter((z) => z.ok && num(z.kg) != null).map((z) => num(z.kg)));
      if (!isFinite(kg)) return;
      const e = m[name] || (m[name] = { name, best: 0, last: kg, cy: x.cy });
      if (kg > e.best) e.best = kg;
    });
  return Object.values(m).sort((a, b) => a.name.localeCompare(b.name));
}
function bestTracked(name) {
  let b = null,
    first = null;
  for (let w = 1; w <= NW; w++) {
    if (W(w).deload) continue;
    const DX = daysFor(w);
    for (let d = 0; d < DX.length; d++)
      for (const s of DX[d].slots) {
        if (s.t || exName(s, w) !== name) continue;
        const L = getLog(w, d, s.id);
        if (!L) continue;
        const r = rx(s, w);
        L.sets.forEach((z, i) => {
          const reps = num(z.reps) ?? parseInt(String(z.reps).split(/[\/·]/)[0]);
          const e = setE1(z, reps, accRir(i, L.sets.length, W(w)));
          if (e == null) return;
          if (first == null) first = e;
          if (!b || e > b.e) b = { e, w, kg: num(z.kg), reps, rir: num(z.rir) ?? r.rir, date: sessDate(w, d) };
        });
      }
  }
  if (b) b.first = first;
  return b;
}
function bodyMonths() {
  const s = startDate(),
    e = weekDate(NW, 6),
    out = [];
  const d = new Date(s.getFullYear(), s.getMonth(), 1);
  const now = new Date();
  while (d <= e || d <= now) {
    out.push(monthKey(d));
    d.setMonth(d.getMonth() + 1);
    if (out.length > 24) break;
  }
  return out;
}
function bodyNow() {
  const ks = Object.keys(st.bodyM)
    .filter((k) => num(st.bodyM[k]))
    .sort();
  return ks.length ? num(st.bodyM[ks[ks.length - 1]]) : null;
}
function exStats() {
  const m = {};
  for (const k in st.log) {
    const [w, d, sid] = k.split("|");
    const slot = slotFor(+d, sid);
    if (!slot) continue;
    const L0 = st.log[k];
    let name = canon(L0.name) || exName(slot, +w);
    if (!name) continue;
    const lo = L0.loc || locOf(+w, +d);
    if (isMachine(name) && lo !== "home") name += " · " + studioName(lo);
    st.log[k].sets.forEach((z) => {
      const kg = num(z.kg);
      if (!z.ok || kg == null) return;
      const e = m[name] || (m[name] = { name, g: slot.g, weeks: {}, best: 0, n: 0 });
      e.n++;
      const cur = e.weeks[w];
      if (!cur || kg > cur.kg) e.weeks[w] = { kg, reps: z.reps };
      if (kg > e.best) e.best = kg;
    });
  }
  return Object.values(m).sort((a, b) => GROUPS.indexOf(a.g) - GROUPS.indexOf(b.g) || a.name.localeCompare(b.name));
}

/* ---------- Wochenrückblick ---------- */
/** Woche für den Rückblick: die letzte abgeschlossene, sonst die letzte mit einer Einheit. */
function rueckWoche() {
  const ws = [...new Set(sessionsAll().map((s) => s.w))].sort((a, b) => b - a);
  return ws.find((w) => weekDone(w)) || ws[0] || 0;
}
/** Zahlen einer Woche: Einheiten, Hauptübungen, Rekorde, Sätze je Muskelgruppe und was stockt. Liest nur. */
function rueckblick(w) {
  const P = W(w);
  const sess = sessionsAll().filter((s) => s.w === w);
  let saetze = 0;
  const namen = new Set();
  daysFor(w).forEach((day, d) =>
    day.slots.forEach((s) => {
      const L = getLog(w, d, s.id),
        n = L ? L.sets.filter((z) => z.ok).length : 0;
      saetze += n;
      if (n && !s.t) namen.add(exName(s, w));
    }),
  );
  const haupt = P.deload
    ? []
    : [
        ["kb", "Kniebeuge"],
        ["bd", "Bankdrücken"],
        ["kh", "Kreuzheben"],
      ].map(([l, n]) => {
        const e = topE1(l, w);
        let vor = null,
          best = null,
          seither = 0;
        for (let x = w - 1; x >= 1; x--) {
          if (W(x).deload) continue;
          const v = topE1(l, x);
          if (v == null) continue;
          if (!vor) vor = { e: v, w: x };
          if (!best || v > best.e) best = { e: v, w: x };
        }
        if (best) for (let x = best.w + 1; x <= w; x++) if (!W(x).deload && topE1(l, x) != null) seither++;
        const alt = bestFrueher(l);
        const [d, sid] = LIFTDAY[l];
        return { n, e, z: e != null ? getLog(w, d, sid).sets[0] : null, vor, best, rekord: e != null && !!best && e > best.e && (!alt || e > alt.e), stockt: e != null && !!best && e <= best.e && seither >= 3 };
      });
  const rekorde = haupt.filter((x) => x.rekord).map((x) => [x.n, "e1RM " + f1(x.e) + " kg"]);
  exStats().forEach((x) => {
    const frueh = Object.keys(x.weeks)
      .map(Number)
      .filter((k) => k < w);
    const jetzt = x.weeks[w];
    if (!jetzt || !frueh.length || MAIN_NAMES.includes(x.name)) return;
    const bisher = Math.max(...frueh.map((k) => x.weeks[k].kg));
    if (jetzt.kg > bisher) rekorde.push([x.name, fk(jetzt.kg) + " kg · +" + fk(jetzt.kg - bisher)]);
  });
  const stockt = haupt.filter((x) => x.stockt).map((x) => [x.n, "seit Woche " + x.best.w + " kein neuer Bestwert"]);
  if (!P.deload)
    namen.forEach((n) => {
      if (!n || stepFor(n) === 0) return;
      const h = history(n, w + 1);
      if (h.length >= 3 && h[0].kg > 0 && h[0].kg === h[1].kg && h[1].kg === h[2].kg && h[0].last <= h[2].last && !h.some((x) => x.setback || x.pause)) stockt.push([n, "drei Wochen " + fk(h[0].kg) + " kg ohne mehr Wiederholungen"]);
    });
  const vol = weekVolume(w).done;
  return { P, sess, saetze, haupt, rekorde, stockt, vol, dauer: sess.reduce((a, x) => a + (x.dur || 0), 0), offen: [0, 1, 2].filter((d) => !dayDone(w, d).done).map((d) => daysFor(w)[d].tag) };
}

/* ---------- Volumen je Muskelgruppe ---------- */
function weekVolume(w) {
  const plan = {},
    done = {};
  const add = (o, k, v) => {
    o[k] = (o[k] || 0) + v;
  };
  daysFor(w).forEach((day, d) => {
    day.slots.forEach((s) => {
      const n = exName(s, w);
      if (!n || isSkipped(w, d, s.id)) return;
      if (s.opt && !slotStarted(w, d, s)) return;
      const r = rx(s, w),
        pm = exPrimary(n, s),
        sec = D.SEC[n] || [],
        L = getLog(w, d, s.id),
        k = L ? L.sets.filter((z) => z.ok).length : 0;
      add(plan, pm, r.sets);
      sec.forEach((x) => add(plan, x, r.sets * 0.5));
      add(done, pm, k);
      sec.forEach((x) => add(done, x, k * 0.5));
    });
  });
  return { plan, done };
}
function volSuggestions(w) {
  const { plan } = weekVolume(w),
    out = [];
  const P = W(w);
  if (P.deload) return out;
  Object.entries(TARGET).forEach(([mu, [lo, hi]]) => {
    const v = plan[mu] || 0;
    const dir = v < lo ? 1 : v > hi ? -1 : 0;
    if (!dir) return;
    if (st.volNo[mu + "|" + dir]) return;
    const cands = [];
    daysFor(w).forEach((day, d) => {
      if (d > 3) return;
      const tot = dayDone(w, d).all;
      day.slots.forEach((s) => {
        const n = exName(s, w);
        if (s.t || !n || s.opt) return;
        if (exPrimary(n, s) !== mu) return;
        const n0 = (st.cfg[s.id] || {}).n ?? s.n;
        if (dir > 0 && n0 >= 4) return;
        if (dir < 0 && n0 <= 1) return;
        cands.push({ s, d, n, n0, tag: day.tag, tot, opt: !!day.optional });
      });
    });
    cands.sort((a, b) => (dir > 0 ? a.opt - b.opt || a.tot - b.tot || a.n0 - b.n0 : b.tot - a.tot || b.n0 - a.n0));
    if (cands.length) out.push({ mu, dir, v, lo, hi, cands: cands.slice(0, 5) });
  });
  return out;
}

/* ---------- Ziele, Prognose, RIR-Kalibrierung, Zyklus ---------- */
function liftSeries(l) {
  const pts = [];
  for (let w = 1; w <= NW; w++) {
    if (W(w).deload) continue;
    const e = topE1(l, w);
    if (e != null) pts.push([w, e, W(w).phase === "Einstieg" ? 0.5 : 1]);
  }
  return pts;
}
function linTrend(pts) {
  if (pts.length < 2) return null;
  const sw = pts.reduce((a, q) => a + q[2], 0),
    mx = pts.reduce((a, q) => a + q[0] * q[2], 0) / sw,
    my = pts.reduce((a, q) => a + q[1] * q[2], 0) / sw;
  let a = 0,
    b = 0;
  pts.forEach(([x, y, g]) => {
    a += g * (x - mx) * (y - my);
    b += g * (x - mx) ** 2;
  });
  const s = b ? a / b : 0;
  return { s, c: my - s * mx };
}
function goalInfo(l) {
  const key = { kb: "goalkb", bd: "goalbd", kh: "goalkh" }[l];
  const goal = num(st.set[key]);
  const pts = liftSeries(l);
  if (!pts.length) return { goal, pts };
  const tr = linTrend(pts),
    lastW = pts[pts.length - 1][0];
  const cur = tr && pts.length >= 3 ? tr.c + tr.s * lastW : Math.max(...pts.slice(-2).map((q) => q[1]));
  const endW = weekDate(NW, 6),
    tgt = st.set.goaldate ? new Date(st.set.goaldate + "T12:00:00") : endW;
  const weeksLeft = Math.max(1, (tgt - new Date()) / 6048e5);
  const fcEnd = tr && pts.length >= 3 ? tr.c + tr.s * NW : null;
  const perWk = tr && pts.length >= 3 ? tr.s : null;
  if (!goal) return { goal, pts, cur, fcEnd, perWk };
  const need = Math.max(0, goal - cur),
    needWk = need / weeksLeft,
    pct = (needWk / cur) * 100;
  const rating =
    need <= 0
      ? ["erreicht", "gain"]
      : pct <= 0.25
        ? ["realistisch", "gain"]
        : pct <= 0.5
          ? ["ambitioniert, aber machbar", "gold"]
          : pct <= 0.8
            ? ["sehr ambitioniert", "neg"]
            : ["im Zeitraum unrealistisch", "neg"];
  const etaTrend = perWk && perWk > 0 && need > 0 ? new Date(Date.now() + (need / perWk) * 6048e5) : null;
  const etaRef = need > 0 ? new Date(Date.now() + (Math.log(goal / cur) / Math.log(1.0025)) * 6048e5) : null;
  return { goal, pts, cur, fcEnd, perWk, need, needWk, pct, rating, tgt, etaTrend, etaRef };
}
function calibResults() {
  const out = [];
  for (let w = 1; w <= NW; w++) {
    if (!isCalibW(w)) continue;
    [
      ["kb", "Kniebeuge", 1, "uk1b"],
      ["bd", "Bankdrücken", 0, "ok1b"],
      ["kh", "Kreuzheben", 3, "uk2b"],
    ].forEach(([l, n, d, sid]) => {
      const eT = topE1(l, w),
        L = getLog(w, d, sid);
      if (!eT || !L) return;
      const z = [...L.sets].reverse().find((x) => x.ok && num(x.kg) && parseInt(x.reps));
      if (!z) return;
      const kg = num(z.kg),
        act = parseInt(z.reps);
      let pred = 0;
      for (let k = 1; k <= 20; k++) {
        if (eT * pct(k, 0) >= kg) pred = k;
      }
      const diff = act - pred;
      out.push({ w, n, kg, act, pred, diff });
    });
  }
  return out;
}
function cycleProposal() {
  const o = {};
  ["kb", "bd", "kh"].forEach((l) => {
    let best = null;
    for (let w = NW; w >= 1; w--) {
      if (W(w).deload) continue;
      const e = topE1(l, w);
      if (e != null && (best == null || e > best)) best = e;
      if (best != null && w <= NW - 4) break;
    }
    o[l] = best != null ? Math.floor(best / 2.5) * 2.5 : num(st.set[l]);
  });
  return o;
}

/* ==========================================================================
   4 · ANSICHTEN
   Erzeugen HTML aus dem Zustand. Ansichten lesen nur – jede Änderung läuft über die Bedienung (Bereich 6).
   ========================================================================== */

