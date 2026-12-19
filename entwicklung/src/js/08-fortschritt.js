/* ---------- Fortschritt ---------- */
function vProg() {
  const seg = ui.ptab || "over";
  let h = `<header class="top"><div class="brand"><h1>Kraftwerk</h1></div><div class="weekhead"><h2>Fortschritt</h2></div></header>
   <div class="seg">${[
     ["over", "Übersicht"],
     ["vol", "Volumen"],
     ["ex", "Übungen"],
     ["hist", "Verlauf"],
   ]
     .map(([k, l]) => `<button class="${seg === k ? "on" : ""}" data-ptab="${k}">${l}</button>`)
     .join("")}</div>`;
  if (seg === "ex") return h + vExList();
  if (seg === "hist") return h + vHistory();
  if (seg === "vol") return h + vVolume();
  const all = sessionsAll(),
    alt = frueher().einheiten;
  const tot = [...all, ...alt].reduce((a, s) => a + (s.dur || 0), 0);
  const cw = currentWeek();
  h += `<div class="stats"><div><b>${weekStreak()}</b><span>Wochen-Serie</span></div><div><b>${all.length + alt.length}</b><span>Einheiten</span></div><div><b>${tot ? (Math.round((tot / 36e5) * 10) / 10).toLocaleString("de-DE") : "–"}</b><span>Stunden</span></div></div>`;
  if (alt.length) h += `<p class="lead small" style="margin:8px 2px 0">Einheiten und Stunden über alle Zyklen · davon ${all.length} in Zyklus ${st.cycle}</p>`;
  const rw = rueckWoche();
  if (rw) h += `<button class="exrow rbrow" data-rueck="${rw}"><div><b>Wochenrückblick</b><span>Woche ${rw} · ${weekDone(rw) ? "abgeschlossen" : "läuft noch"}</span></div><div class="r"><em>ansehen ›</em></div></button>`;
  const per = [...Array(NW)].map((_, i) => all.filter((s) => s.w === i + 1).length);
  const mx = Math.max(4, ...per);
  h += `<div class="sec"><h3>Konstanz</h3><p class="lead small">Einheiten pro Woche · Ø ${(per.slice(0, cw).reduce((a, b) => a + b, 0) / cw).toLocaleString("de-DE", { maximumFractionDigits: 1 })}</p>
   <div class="bars">${per.map((n, i) => `<div class="bar ${i + 1 === cw ? "now" : ""} ${W(i + 1).deload ? "dl" : ""}"><i style="height:${(n / mx) * 100}%"></i><b>${n || ""}</b><span>${i + 1}</span></div>`).join("")}</div></div>`;
  h += vCalendar();
  h += vGoals();
  h += vCalib();
  return h + vRec();
}
function vCalendar() {
  const byDay = {};
  sessionsAll().forEach((s) => {
    if (!s.date) return;
    const k = iso(s.date);
    (byDay[k] = byDay[k] || []).push(s);
  });
  const s0 = startDate(),
    now = new Date();
  const m = new Date(s0.getFullYear(), s0.getMonth(), 1);
  const kopf = `<div class="sec"><h3>Kalender</h3><p class="lead small">Gold: Training · ✓ grün: Woche komplett</p>`;
  const monate = [];
  let h = "";
  while (m <= now) {
    const y = m.getFullYear(),
      mo = m.getMonth(),
      days = new Date(y, mo + 1, 0).getDate(),
      off = (new Date(y, mo, 1).getDay() + 6) % 7;
    h += `<div class="cal"><b>${m.toLocaleDateString("de-DE", { month: "long", year: "numeric" })}</b><div class="calg">${["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((x) => `<span class="cw">${x}</span>`).join("")}<span class="cw"></span>`;
    let col = 0;
    const endRow = (monday) => {
      const wk = Math.floor((monday - s0) / 6048e5) + 1;
      const inPlan = wk >= 1 && wk <= NW;
      h += `<span class="wkst ${inPlan && weekDone(wk) ? "full" : ""}">${inPlan ? (weekDone(wk) ? "✓" : "W" + wk) : ""}</span>`;
    };
    for (let k = 0; k < off; k++) {
      h += "<span></span>";
      col++;
    }
    for (let dd = 1; dd <= days; dd++) {
      const dt = new Date(y, mo, dd),
        k = iso(dt),
        ss = byDay[k];
      h += `<span class="cd ${ss ? "on" : ""} ${k === iso(now) ? "today" : ""}">${dd}${ss ? `<i></i>` : ""}</span>`;
      col++;
      if (col === 7) {
        const mon = new Date(y, mo, dd - 6);
        endRow(mon);
        col = 0;
      }
    }
    if (col > 0) {
      const mon = new Date(y, mo, days - col + 1);
      for (let k = col; k < 7; k++) h += "<span></span>";
      endRow(mon);
    }
    monate.push(h + `</div></div>`);
    h = "";
    m.setMonth(m.getMonth() + 1);
  }
  const mehr = monate.length - 1;
  return kopf + (ui.mehr.kal ? monate : monate.slice(-1)).join("") + (mehr > 0 ? mehrKnopf("kal", mehr === 1 ? "Vormonat anzeigen" : `${mehr} frühere Monate anzeigen`) : "") + `</div>`;
}
/** Kleiner Umschalter „mehr / weniger“ für lange Abschnitte der Übersicht. */
function mehrKnopf(k, text) {
  return `<button class="linkbtn mehrzu" data-mehr="${k}">${ui.mehr[k] ? "Weniger anzeigen" : text}</button>`;
}
function vGoals() {
  const L = [
    ["kb", "Kniebeuge"],
    ["bd", "Bankdrücken"],
    ["kh", "Kreuzheben"],
  ];
  let h = `<div class="sec"><h3>Ziele & Prognose</h3>`;
  L.forEach(([l, n]) => {
    const g = goalInfo(l);
    if (!g.pts.length) {
      h += `<div class="goal"><b>${n}</b><span class="muted">Prognose ab dem ersten Topset${g.goal ? " · Ziel " + fk(g.goal) + " kg" : ""}</span></div>`;
      return;
    }
    h += `<div class="goal"><div class="gh"><b>${n}</b><span>aktuell ≈ ${f1(g.cur)} kg${g.goal ? ` · Ziel ${fk(g.goal)} kg` : ""}</span></div>`;
    if (g.goal) {
      const prog = Math.max(0, Math.min(100, (g.cur / g.goal) * 100));
      h += `<div class="gbar"><i style="width:${prog}%"></i></div>`;
    }
    h += `<div class="glines">`;
    h +=
      g.perWk != null
        ? `<div>Tempo bisher <b>${(g.perWk >= 0 ? "+" : "") + f1(g.perWk)} kg/Woche</b> · Prognose Ende W${NW}: <b>${f1(g.fcEnd)} kg</b></div>`
        : `<div class="muted">Prognose wird ab 3 Wochen mit Topset aussagekräftig.</div>`;
    if (g.goal && g.need > 0) {
      h += `<div>Nötig bis ${g.tgt.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" })}: <b>+${f1(g.needWk)} kg/Woche</b> (${g.pct.toFixed(2).replace(".", ",")} %/Woche) · <span class="${g.rating[1]}">${g.rating[0]}</span></div>`;
      h += `<div class="muted">Bei deinem Tempo: ${g.etaTrend ? "≈ " + monthTxt(g.etaTrend) : "noch offen"} · bei üblichem Tempo für Fortgeschrittene (≈1 %/Monat): ≈ ${monthTxt(g.etaRef)}</div>`;
      if (g.pct > 0.25) {
        const on = st.boAdd[l];
        h += `<div class="gadj"><span>Mögliche Anpassung:</span>
        <button class="chip ${on ? "on" : ""}" data-boadd="${l}">${on ? "✓ " : ""}+1 Backoff-Satz ${n}</button></div>
        <div class="muted small">${l === "kh" ? "Und: UK2 jede Woche machen – Kreuzheben nur alle zwei Wochen reicht für dieses Ziel kaum." : l === "kb" ? "Und: an UK2 die pausierte Kniebeuge konsequent mitnehmen – das ist deine zweite Kniebeuge-Einheit." : "Und: Trizeps-Assistenz schwer halten, das pausierte Bankdrücken nicht auslassen."}</div>`;
      }
    } else if (g.goal) h += `<div class="gain">Ziel erreicht – Zeit für ein neues.</div>`;
    h += `</div></div>`;
  });
  return (
    h +
    `<p class="lead small">Die Einschätzung vergleicht das nötige Tempo mit typischen Werten: bis ≈0,25 %/Woche realistisch, bis 0,5 % ambitioniert. Je stärker du wirst, desto langsamer geht es – das ist normal.</p></div>`
  );
}
function vCalib() {
  const res = calibResults();
  let h = `<div class="sec"><h3>RIR-Kalibrierung</h3>`;
  if (!res.length)
    return (
      h +
      `<p class="lead small">In den Peak-Wochen (W4, W9, W14) machst du den letzten Backoff-Satz von Kniebeuge, Bankdrücken und Kreuzheben als Maximal-Satz. Die App vergleicht das mit deiner RIR-Angabe im Topset.</p></div>`
    );
  const juengste = Math.max(...res.map((x) => x.w));
  const alte = res.some((x) => x.w < juengste);
  res
    .slice()
    .sort((a, b) => b.w - a.w)
    .filter((x) => ui.mehr.kalib || x.w === juengste)
    .forEach((x) => {
    const v =
      x.diff >= 2
        ? ["zu vorsichtig", "Im Topset war mehr drin – du kannst die RIR mutiger angeben.", "gold"]
        : x.diff <= -2
          ? ["zu optimistisch", "Die Reserve war kleiner als gedacht – im Topset lieber etwas konservativer schätzen.", "neg"]
          : ["passt", "Deine Schätzung ist gut kalibriert.", "gain"];
    h += `<div class="goal"><div class="gh"><b>${x.n} · W${x.w}</b><span class="${v[2]}">${v[0]}</span></div><div class="glines"><div>Backoff ${fk(x.kg)} kg: erwartet ≈ ${x.pred} Wdh., geschafft <b>${x.act}</b> (${x.diff >= 0 ? "+" : ""}${x.diff})</div><div class="muted">${v[1]}</div></div></div>`;
    });
  return h + `<p class="lead small">Aussagekräftig nur, wenn der letzte Backoff-Satz wirklich bis ans Limit ging.</p>` + (alte ? mehrKnopf("kalib", "Frühere Peak-Wochen anzeigen") : "") + `</div>`;
}
function vRec() {
  const L = [
    ["kb", "Kniebeuge"],
    ["bd", "Bankdrücken"],
    ["kh", "Kreuzheben"],
  ];
  let h = `<div class="sec"><h3>Bestwerte</h3><div class="plaques">${L.map(([k, n]) => {
    const b = bestMain(k),
      start = st.set[k],
      dlt = b ? b.e - start : 0;
    const alt = bestFrueher(k);
    return `<div class="plaque"><span>${n}</span><b>${b ? f1(b.e) : "–"}</b><em>${b ? `<i class="${dlt >= 0 ? "gain" : "neg"}">${(dlt >= 0 ? "+" : "") + f1(dlt)}</i> seit Start` : "noch offen"}${alt ? `<br>Zyklus ${alt.cy}: ${f1(alt.e)}` : ""}</em><small>${b && b.date ? new Date(b.date).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" }) : b ? "W" + b.w : ""}</small></div>`;
  }).join("")}</div>`;
  h += `<div class="plaqnote">e1RM in kg aus dem besten Topset</div>`;
  let total = 0;
  L.forEach(([k]) => {
    const b = bestMain(k);
    total += b ? b.e : st.set[k];
  });
  h += `</div>`;
  h += `<div class="sec"><h3>Verlauf</h3>${chartE1()}</div>`;
  h += `<div class="sec"><h3>Zusatz-Rekorde</h3><p class="lead">e1RM aus dem besten Satz. Übungen wählst du in den Einstellungen.</p>`;
  st.set.tracked.forEach((n) => {
    const b = bestTracked(n),
      alt = bestTrackedFrueher(n);
    h += `<div class="row"><div class="l">${esc(n)}<small>${b ? `${f1(b.kg)} kg × ${b.reps} @ RIR ${fk(b.rir)} · W${b.w}` : "noch keine Einträge"}${alt ? ` · Zyklus ${alt.cy}: ${f1(alt.e)}` : ""}</small></div><div class="r"><b>${b ? f1(b.e) : "–"}</b><small>${b ? `<span class="${b.e - b.first >= 0 ? "gain" : "neg"}">${(b.e - b.first >= 0 ? "+" : "") + f1(b.e - b.first)} kg</span> seit erster Messung` : "e1RM in kg"}</small></div></div>`;
  });
  h += `</div>`;
  const bw = bodyNow();
  const dots = bw ? (total * 500) / (-307.75076 + 24.0900756 * bw - 0.1918759221 * bw ** 2 + 0.0007391293 * bw ** 3 - 0.000001093 * bw ** 4) : null;
  h += `<div class="sec"><h3>Total & Relativkraft</h3>
   <div class="row"><div class="l">Total<small>Kniebeuge + Bankdrücken + Kreuzheben (ohne Eintrag: Start-1RM)</small></div><div class="r"><b>${f1(total)}</b><small>kg</small></div></div>
   <div class="row"><div class="l">Total ÷ Körpergewicht<small>${bw ? "bei " + f1(bw) + " kg" : "Körpergewicht unter Einstellungen eintragen"}</small></div><div class="r"><b>${bw ? (total / bw).toLocaleString("de-DE", { maximumFractionDigits: 2 }) : "–"}</b><small>× Körpergewicht</small></div></div>
   <div class="row"><div class="l">DOTS-Punkte<small>Vergleichswert über Gewichtsklassen hinweg</small></div><div class="r"><b>${dots ? Math.round(dots) : "–"}</b><small>Punkte</small></div></div></div>`;
  return h;
}
function chartE1() {
  const series = [
    ["kb", "var(--gold)", "Kniebeuge"],
    ["bd", "var(--silver)", "Bankdrücken"],
    ["kh", "var(--bronze)", "Kreuzheben"],
  ];
  const pts = {};
  let min = Infinity,
    max = -Infinity;
  series.forEach(([k]) => {
    let last = st.set[k];
    pts[k] = [last];
    for (let w = 1; w <= NW; w++) {
      const e = W(w).deload ? null : topE1(k, w);
      if (e != null) last = e;
      pts[k].push(last);
    }
    pts[k].forEach((v) => {
      min = Math.min(min, v);
      max = Math.max(max, v);
    });
  });
  series.forEach(([k]) => {
    const gl = num(st.set["goal" + k]);
    if (gl) max = Math.max(max, gl);
  });
  min = Math.floor((min - 5) / 10) * 10;
  max = Math.ceil((max + 5) / 10) * 10;
  const Wd = 340,
    Hd = 180,
    px = 30,
    py = 12;
  const X = (i) => px + (i * (Wd - px - 8)) / NW,
    Y = (v) => py + (Hd - 2 * py) * (1 - (v - min) / (max - min || 1));
  let g = `<svg class="chart" viewBox="0 0 ${Wd} ${Hd}" role="img" aria-label="e1RM-Verlauf">`;
  for (let v = min; v <= max; v += Math.max(10, Math.round((max - min) / 40) * 10)) {
    g += `<line x1="${px}" x2="${Wd - 8}" y1="${Y(v)}" y2="${Y(v)}" stroke="#262A31" stroke-width="1"/><text x="${px - 4}" y="${Y(v) + 4}" fill="#8A8D94" font-size="10" text-anchor="end">${v}</text>`;
  }
  [5, 10].forEach((w) => {
    g += `<line x1="${X(w)}" x2="${X(w)}" y1="${py}" y2="${Hd - py}" stroke="#7F9CB8" stroke-opacity=".35" stroke-dasharray="3 3"/>`;
  });
  series.forEach(([k, c]) => {
    const gl = num(st.set["goal" + k]);
    if (gl)
      g += `<line x1="${px}" x2="${Wd - 8}" y1="${Y(gl)}" y2="${Y(gl)}" stroke="${c}" stroke-opacity=".7" stroke-dasharray="2 4"/><text x="${Wd - 10}" y="${Y(gl) - 4}" fill="${c}" font-size="9.5" text-anchor="end">Ziel ${fk(gl)}</text>`;
  });
  series.forEach(([k, c]) => {
    g += `<polyline fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" points="${pts[k].map((v, i) => X(i) + "," + Y(v)).join(" ")}"/><circle cx="${X(pts[k].length - 1)}" cy="${Y(pts[k][pts[k].length - 1])}" r="3.5" fill="${c}"/>`;
  });
  g += `<text x="${X(0)}" y="${Hd - 1}" fill="#8A8D94" font-size="10">Start</text><text x="${X(NW)}" y="${Hd - 1}" fill="#8A8D94" font-size="10" text-anchor="end">W${NW}</text></svg>`;
  return g + `<div class="legend">${series.map(([k, c, n]) => `<span><i style="background:${c}"></i>${n}</span>`).join("")}</div>`;
}
function vVolume() {
  const w = ui.w,
    { plan, done } = weekVolume(w);
  let h = `<p class="lead small">Woche ${w}: geplante Sätze je Muskelgruppe (mitarbeitende Muskeln zählen halb). Hell = schon erledigt, Rahmen = Zielbereich.</p>`;
  Object.entries(TARGET).forEach(([mu, [lo, hi]]) => {
    const v = plan[mu] || 0,
      dn = done[mu] || 0,
      mx = 24;
    const st_ = v < lo ? "low" : v > hi ? "high" : "ok";
    h += `<div class="vrow"><div class="vl">${mu}</div><div class="vbar"><span class="vt" style="left:${(lo / mx) * 100}%;width:${((hi - lo) / mx) * 100}%"></span><i class="${st_}" style="width:${Math.min(100, (v / mx) * 100)}%"></i><em style="width:${Math.min(100, (dn / mx) * 100)}%"></em></div>
      <div class="vn ${st_}">${fk(v)}</div></div>`;
  });
  const sg = volSuggestions(w);
  h += `<div class="sec"><h3>Vorschläge</h3>${
    sg.length
      ? sg
          .map((x) => {
            const key = x.mu + "|" + x.dir;
            const pick = ui.volPick[key] ?? 0;
            const c = x.cands[Math.min(pick, x.cands.length - 1)];
            return `<div class="vsug"><b>${esc(x.mu)}: ${fk(x.v)} → ${fk(x.v + x.dir)} Sätze</b><span>${x.dir > 0 ? "unter" : "über"} dem Zielbereich (${x.lo}–${x.hi}). Wähle, wo ${x.dir > 0 ? "ein Satz dazukommt" : "ein Satz wegfällt"}:</span>
      <div class="vopts">${x.cands.map((o, k) => `<button class="vopt ${k === pick ? "on" : ""}" data-volpick="${esc(key)}|${k}"><b>${esc(o.tag)}</b> ${esc(o.n)}<em>${o.n0} → ${o.n0 + x.dir} Sätze · Tag ${o.tot} → ${o.tot + x.dir}${x.dir > 0 && o.tot + 1 > 20 ? " · über 20" : ""}${o.opt ? " · optionaler Tag" : ""}</em></button>`).join("")}</div>
      <div class="vbtn"><button class="chip on" data-volok="${c.s.id}|${x.dir}">Übernehmen</button><button class="chip" data-volno="${esc(key)}">Ablehnen</button></div></div>`;
          })
          .join("")
      : `<p class="lead small">Alle Muskelgruppen liegen im Zielbereich – nichts zu tun.</p>`
  }</div>`;
  return h;
}
/** Übungen, die in diesem Zyklus noch nicht dran waren – mit dem Stand aus früheren Zyklen. */
function vExFrueher(schonDa) {
  const alt = uebungenFrueher(schonDa);
  if (!alt.length) return "";
  return (
    `<div class="grp">Aus früheren Zyklen</div>` +
    alt.map((e) => `<div class="exrow"><div><b>${esc(e.name)}</b><span>Zyklus ${e.cy} · zuletzt ${fk(e.last)} kg</span></div><div class="r"><b>${fk(e.best)}</b><em>Bestwert</em></div></div>`).join("")
  );
}
function vExList() {
  const ex = exStats();
  if (!ex.length) return vExFrueher(new Set()) || `<p class="lead" style="margin-top:16px">Sobald du Sätze abhakst, erscheinen hier deine Übungen mit Verlauf.</p>`;
  let g0 = "",
    h = "";
  ex.forEach((e) => {
    if (e.g !== g0) {
      h += `<div class="grp">${esc(e.g)}</div>`;
      g0 = e.g;
    }
    const ws = Object.keys(e.weeks)
      .map(Number)
      .sort((a, b) => a - b);
    const first = e.weeks[ws[0]].kg,
      last = e.weeks[ws[ws.length - 1]].kg;
    const d = last - first;
    h += `<button class="exrow" data-exd="${esc(e.name)}"><div><b>${esc(e.name)}</b><span>${ws.length} ${ws.length === 1 ? "Woche" : "Wochen"} · zuletzt ${fk(last)} kg</span></div><div class="r"><b>${fk(e.best)}</b><em class="${d > 0 ? "gain" : ""}">${d > 0 ? "+" + fk(d) : d < 0 ? fk(d) : "±0"} kg</em></div></button>`;
  });
  return h + vExFrueher(new Set(ex.map((e) => e.name)));
}
/** Einheiten früherer Zyklen: nur zum Nachlesen, je Zyklus eine Gruppe. */
function vHistoryFrueher() {
  let cy = null,
    h = "";
  frueher().einheiten.forEach((s) => {
    if (s.cy !== cy) {
      h += `<div class="grp">Zyklus ${s.cy}</div>`;
      cy = s.cy;
    }
    h += `<div class="exrow"><div><b>${esc(s.tag)} · Woche ${s.w}${s.ort !== "home" ? " · " + esc(studioName(s.ort)) : ""}</b><span>${s.date.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "2-digit" })}${s.dur ? " · " + fmtDur(s.dur) : ""}</span></div></div>`;
  });
  return h;
}
function vHistory() {
  const all = sessionsAll();
  if (!all.length) return vHistoryFrueher() || `<p class="lead" style="margin-top:16px">Abgeschlossene Einheiten erscheinen hier – antippen zum Ansehen.</p>`;
  let m0 = "",
    h = "";
  all.forEach((s) => {
    const m = s.date ? s.date.toLocaleDateString("de-DE", { month: "long", year: "numeric" }) : "Ohne Datum";
    if (m !== m0) {
      h += `<div class="grp">${esc(m)}</div>`;
      m0 = m;
    }
    h += `<button class="exrow" data-sess-open="${s.w}|${s.d}"><div><b>${esc(s.tag)} · Woche ${s.w}${st.studio[s.w + "|" + s.d] ? " · " + esc(studioName(locOf(s.w, s.d))) : ""}</b><span>${s.date ? s.date.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" }) : ""}${s.dur ? " · " + fmtDur(s.dur) : ""}</span></div>
      <div class="r"><b class="${s.done ? "gain" : ""}">${s.done ? "✓" : s.ok + "/" + s.all}</b></div></button>`;
  });
  return h + vHistoryFrueher();
}

