/* ---------- Ereignisse an die Tabellen binden ---------- */
const HAPTIK = "[data-chk],[data-tkok],.day,.wk,[data-formstart],.fp,.mitem,.as-btn";
function waehle(tabelle, el) {
  for (const k in tabelle) {
    if (el.dataset[k] !== undefined) {
      tabelle[k](el, el.dataset[k]);
      return true;
    }
  }
  return false;
}
document.addEventListener("click", (e) => {
  const ziel = e.target;
  if (ziel.closest(HAPTIK)) haptic();
  const hinweis = ziel.closest("[data-cuetog]");
  if (hinweis) {
    toggleHint(hinweis.dataset.cuetog);
    return;
  }
  const knopf = ziel.closest("button,[data-pick]");
  if (knopf) {
    waehle(KLICK, knopf);
    return;
  }
  // Kopf einer Übung antippen öffnet das Mehr-Menü
  const kopf = ziel.closest(".exhead");
  const mehr = kopf && kopf.querySelector("[data-more]");
  if (mehr && ui.tab === "train" && ziel.closest(".exl")) openMore(mehr.dataset.more);
});
document.addEventListener("input", (e) => {
  if (e.target.dataset) waehle(EINGABE, e.target);
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "impfile") {
    if (t.files[0]) leseSicherung(t.files[0]);
    t.value = "";
    return;
  }
  if (t.dataset) waehle(AUSWAHL, t);
});
$("#sheetbg").addEventListener("click", closeSheet);
$("#ctxbg").addEventListener("click", () => {
  if (askFertig) askFertig(false);
});
window.addEventListener(
  "scroll",
  () => {
    document.body.classList.toggle("scrolled", scrollY > 96);
    if (document.body.classList.contains("navauf") && Math.abs(scrollY - navY) > 40) navOffen(false);
    requestAnimationFrame(updJump);
  },
  { passive: true },
);
window.addEventListener("pagehide", flush);

/* ---------- Diagramme: Finger auflegen und ziehen zeigt den Wert ---------- */
["pointerdown", "pointermove"].forEach((art) =>
  document.addEventListener(art, (e) => {
    const el = e.target.closest && e.target.closest("[data-dia]");
    if (el && (art === "pointerdown" || e.pointerType !== "mouse" || e.buttons)) diaZeig(el, e.clientX);
  }),
);
["pointerup", "pointercancel"].forEach((art) => document.addEventListener(art, () => document.querySelectorAll("[data-dia]").forEach(diaAus)));

/* ---------- Auffangnetz: Ein Programmfehler bleibt nicht unbemerkt ---------- */
function zeigePanne(e) {
  if ($("#panne") || !(e instanceof Error) || /NotAllowed|Abort|NotSupported/.test(e.name)) return;
  const el = document.createElement("div");
  el.id = "panne";
  el.setAttribute("role", "alertdialog");
  el.innerHTML = `<div class="card"><b>Da ist etwas schiefgegangen</b><p>Deine Eingaben liegen weiter auf diesem Gerät. Sichere sie am besten gleich und lade die App dann neu.</p><small>${esc(String(e.message).slice(0, 140))} · Version ${APPVER}</small>
    <button class="btn gold" data-act="export">Sicherung exportieren</button><button class="btn" data-act="neuladen">App neu laden</button><button class="btn" data-act="pannezu">Schließen</button></div>`;
  document.body.appendChild(el);
}
window.addEventListener("error", (e) => zeigePanne(e.error));
window.addEventListener("unhandledrejection", (e) => zeigePanne(e.reason));
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    flush();
    if (syncInfo().offen) abgleichen();
  } else {
    wake();
    tick();
    abgleichPlanen(800); // beim Zurückkommen holen, was das andere Gerät inzwischen gemacht hat
  }
});
window.addEventListener("online", () => syncInfo().offen && abgleichPlanen(1500));

/* ---------- Blatt nach unten ziehen (schließen) oder hochziehen (volle Höhe) ---------- */
(function () {
  const sh = $("#sheet"),
    bg = $("#sheetbg");
  let start = null, // { x, y, oben } beim Aufsetzen des Fingers
    art = null, // "zieh": Blatt folgt dem Finger · "roll": Inhalt rollt · "quer": seitliches Wischen
    dy = 0,
    tempo = 0, // px je ms, nach unten positiv
    vor = null;
  const loslassen = () => {
    sh.style.transition = sh.style.transform = "";
    bg.style.transition = bg.style.opacity = "";
    start = art = null;
  };
  sh.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length > 1 || e.target.closest("input,textarea,select")) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, oben: sh.scrollTop <= 0 };
      art = null;
      dy = tempo = 0;
      vor = { y: start.y, t: e.timeStamp };
    },
    { passive: true },
  );
  // nicht passiv: Beim Ziehen darf iOS den Inhalt nicht gleichzeitig federn lassen oder die Seite dahinter rollen
  sh.addEventListener(
    "touchmove",
    (e) => {
      if (!start) return;
      const x = e.touches[0].clientX,
        y = e.touches[0].clientY;
      dy = y - start.y;
      if (!art) {
        if (!dy && x === start.x) return;
        art = Math.abs(x - start.x) > Math.abs(dy) ? "quer" : dy > 0 && start.oben ? "zieh" : "roll";
      }
      if (e.cancelable && (art === "zieh" || (art === "roll" && sh.scrollHeight <= sh.clientHeight))) e.preventDefault();
      if (art !== "zieh") return;
      if (e.timeStamp > vor.t) tempo = (y - vor.y) / (e.timeStamp - vor.t);
      vor = { y, t: e.timeStamp };
      const weg = Math.max(0, dy);
      sh.style.transition = bg.style.transition = "none";
      sh.style.transform = `translateY(${weg}px)`;
      bg.style.opacity = String(1 - Math.min(1, weg / sh.offsetHeight));
    },
    { passive: false },
  );
  sh.addEventListener(
    "touchend",
    (e) => {
      if (!start) return;
      if (e.timeStamp - vor.t > 90) tempo = 0; // Finger stand vor dem Loslassen still
      const zu = art === "zieh" && (dy > 110 || (dy > 24 && tempo > 0.5)),
        hoch = art === "roll" && dy < -40 && sh.classList.contains("half");
      loslassen();
      if (zu) closeSheet();
      else if (hoch) {
        sh.classList.remove("half");
        sh.classList.add("full");
      }
    },
    { passive: true },
  );
  sh.addEventListener("touchcancel", () => start && loslassen(), { passive: true });
})();

/** Springt zur nächsten offenen Satzzeile der laufenden Einheit. */
function jumpToCurrentSet() {
  const tg = curTarget();
  if (!tg) return;
  if (tg.w !== ui.w || tg.d !== ui.d) {
    ui.w = tg.w;
    ui.d = tg.d;
    ui.tab = "train";
    render();
  }
  setTimeout(() => {
    const el = curRowEl();
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("flash");
      setTimeout(() => el.classList.remove("flash"), 1600);
    }
    updJump();
  }, 60);
}

/* ---------- Tippfelder: beim Antippen vorausfüllen, Knöpfe ausblenden solange die Tastatur offen ist ---------- */
document.addEventListener("focusin", (e) => {
  const el = e.target;
  if (el.matches && el.matches("input[data-f],input[data-ff]")) {
    document.body.classList.add("typing");
    prefillRow(el);
    setTimeout(() => {
      try {
        el.select();
      } catch (_) {}
    }, 30);
  }
});
document.addEventListener("focusout", (e) => {
  setTimeout(() => {
    if (!document.activeElement || !document.activeElement.matches("input,textarea")) document.body.classList.remove("typing");
  }, 150);
});


/* ---------- Gesten ---------- */
/**
 * Übung gedrückt halten und verschieben: Nach kurzem Halten klappt der Tag zu einer kompakten Liste zusammen, in der die
 * gehaltene Übung unter dem Finger liegt. Am oberen und unteren Rand rollt die Liste weiter.
 */
let verschiebt = null; // läuft gerade ein Verschieben? (render() wartet so lange)
(function () {
  const HALTEN = 420,
    HOEHE = 60,
    SCHRITT = 68,
    RAND = 96;
  let warte = null,
    sx = 0,
    sy = 0,
    fx = 0,
    fy = 0;
  const abbruch = () => {
    clearTimeout(warte);
    warte = null;
  };
  const name = (b) => (b[0].t ? nameHtml(exName(b[0], ui.w)) : b.map((s) => nameHtml(exName(s, ui.w))).join(" + "));
  const unter = (b) =>
    b[0].t ? b.map((s) => esc(s.art)).join(" + ") : b.length > 1 ? "Supersatz" : `${rx(b[0], ui.w).sets} × ${esc(String(rx(b[0], ui.w).reps))} · ${esc(exPrimary(exName(b[0], ui.w), b[0]))}`;
  function start(karte) {
    const sid = karte.dataset.slot || (karte.querySelector("[data-slot]") || { dataset: {} }).dataset.slot,
      bl = bloecke(ui.d),
      von = bl.findIndex((b) => b.some((s) => s.id === sid));
    if (von < 0 || bl.length < 2) return;
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    const el = document.createElement("div");
    el.id = "ordnen";
    el.innerHTML = bl.map((b, i) => `<div class="orow ${i === von ? "zug" : ""}"><div><b>${name(b)}</b><small>${unter(b)}</small></div><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg></div>`).join("");
    document.body.appendChild(el);
    const v = (verschiebt = { el, reihen: [...el.children], von, nach: von, d: ui.d, oben: fy - HOEHE / 2 - von * SCHRITT, bewegt: false, y0: fy, zeit: 0, bild: 0, offen: false });
    lege(v);
    void el.offsetHeight;
    el.classList.add("an");
    haptic();
    const lauf = (t) => {
      if (verschiebt !== v) return;
      const dt = Math.min(40, t - (v.zeit || t));
      v.zeit = t;
      if (v.bewegt) rolle(v, dt);
      lege(v);
      v.bild = requestAnimationFrame(lauf);
    };
    v.bild = requestAnimationFrame(lauf);
  }
  /** Am Rand weiterrollen, bis die erste bzw. letzte Übung zu sehen ist – schneller, je näher der Finger am Rand ist. */
  function rolle(v, dt) {
    const unten = innerHeight - RAND,
      ende = v.oben + v.reihen.length * SCHRITT;
    if (fy < RAND + 40 && v.oben < RAND) v.oben = Math.min(RAND, v.oben + dt * 0.012 * (RAND + 40 - fy));
    else if (fy > unten - 40 && ende > unten) v.oben = Math.max(v.oben - (ende - unten), v.oben - dt * 0.012 * (fy - unten + 40));
  }
  function lege(v) {
    const nach = Math.max(0, Math.min(v.reihen.length - 1, Math.round((fy - HOEHE / 2 - v.oben) / SCHRITT)));
    if (nach !== v.nach) {
      v.nach = nach;
      haptic();
    }
    v.reihen.forEach((r, i) => {
      if (i === v.von) {
        r.style.transform = `translate3d(0,${fy - HOEHE / 2}px,0) scale(1.03)`;
        return;
      }
      const platz = i > v.von && i <= v.nach ? i - 1 : i < v.von && i >= v.nach ? i + 1 : i;
      if (r.dataset.p !== String(platz)) {
        // Platz gewechselt: kurz weich nachrücken, sonst der Liste ohne Verzug folgen
        if (r.dataset.p !== undefined) {
          r.style.transition = "transform .22s cubic-bezier(.2,.8,.2,1)";
          clearTimeout(r._t);
          r._t = setTimeout(() => (r.style.transition = ""), 230);
        }
        r.dataset.p = platz;
      }
      r.style.transform = `translate3d(0,${v.oben + platz * SCHRITT}px,0)`;
    });
  }
  function ende(fertig) {
    const v = verschiebt;
    cancelAnimationFrame(v.bild);
    const r = v.reihen[v.von],
      nach = fertig ? v.nach : v.von;
    r.style.transition = "transform .2s cubic-bezier(.2,.8,.2,1)";
    r.style.transform = `translate3d(0,${v.oben + nach * SCHRITT}px,0)`;
    v.el.classList.add("ab");
    setTimeout(() => {
      verschiebt = null;
      const sid = bloecke(v.d)[v.von][0].id,
        neu = nach !== v.von && verschiebeBlock(v.d, v.von, nach);
      if (neu || v.offen) render();
      if (neu) {
        const karte = document.querySelector(`#app section.ex[data-slot="${sid}"], #app section.ex:has([data-slot="${sid}"])`);
        if (karte) scrollTo(0, Math.max(0, scrollY + karte.getBoundingClientRect().top - innerHeight * 0.25));
      }
      v.el.classList.remove("an");
      setTimeout(() => v.el.remove(), 240);
    }, 200);
  }
  document.addEventListener(
    "touchstart",
    (e) => {
      abbruch();
      if (verschiebt || e.touches.length > 1 || ui.tab !== "train") return;
      const karte = e.target.closest("#app section.ex:not(.skipped)");
      if (!karte || e.target.closest("input,button,textarea,select,[data-sw]")) return;
      sx = fx = e.touches[0].clientX;
      sy = fy = e.touches[0].clientY;
      warte = setTimeout(() => {
        warte = null;
        start(karte);
      }, HALTEN);
    },
    { passive: true },
  );
  // nicht passiv: Während des Verschiebens darf die Seite nicht mitrollen
  document.addEventListener(
    "touchmove",
    (e) => {
      if (!warte && !verschiebt) return;
      fx = e.touches[0].clientX;
      if (warte) {
        if (Math.hypot(fx - sx, e.touches[0].clientY - sy) > 9) abbruch();
        else fy = e.touches[0].clientY;
        return;
      }
      if (e.cancelable) e.preventDefault();
      fy = e.touches[0].clientY;
      if (Math.abs(fy - verschiebt.y0) > 12) verschiebt.bewegt = true;
    },
    { passive: false },
  );
  document.addEventListener(
    "touchend",
    (e) => {
      abbruch();
      if (!verschiebt || verschiebt.el.classList.contains("ab")) return;
      e.preventDefault(); // sonst öffnet das Loslassen das Mehr-Menü
      ende(verschiebt.bewegt);
    },
    { passive: false },
  );
  document.addEventListener("touchcancel", () => {
    abbruch();
    if (verschiebt && !verschiebt.el.classList.contains("ab")) ende(false);
  });
  document.addEventListener("contextmenu", (e) => {
    if (e.target.closest("#app section.ex")) e.preventDefault();
  });
})();
// Training: seitlich wischen = Tag wechseln
(function () {
  let sx = null,
    sy = 0,
    t0 = 0;
  document.getElementById("app").addEventListener(
    "touchstart",
    (e) => {
      if (ui.tab !== "train" || e.target.closest("input,textarea,select,[data-sw],.weeks,.days,.rhnav,#ctx")) {
        sx = null;
        return;
      }
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      t0 = Date.now();
    },
    { passive: true },
  );
  document.getElementById("app").addEventListener(
    "touchend",
    (e) => {
      if (sx == null) return;
      const dx = e.changedTouches[0].clientX - sx,
        dy = e.changedTouches[0].clientY - sy;
      sx = null;
      if (verschiebt) return;
      if (Math.abs(dx) < 80 || Math.abs(dx) < Math.abs(dy) * 2 || Date.now() - t0 > 700) return;
      const disp = tagFolge(ui.w);
      const k = disp.indexOf(ui.d);
      const nk = k + (dx < 0 ? 1 : -1);
      if (nk < 0 || nk >= disp.length) return;
      ui.d = disp[nk];
      ui.slideDir = dx < 0 ? "l" : "r";
      render();
      window.scrollTo(0, 0);
    },
    { passive: true },
  );
})();
// Zeile nach links wischen = Löschen-Knopf
let swEl = null,
  swX = 0,
  swY = 0,
  swMoved = false,
  swBlock = 0;
document.addEventListener(
  "click",
  (e) => {
    if (Date.now() - swBlock < 350 && !e.target.closest(".swdel")) {
      e.stopPropagation();
      e.preventDefault();
    }
  },
  true,
);
document.addEventListener(
  "touchstart",
  (e) => {
    const el = e.target.closest("[data-sw]");
    document.querySelectorAll(".swrap.open").forEach((o) => {
      if (o !== el) o.classList.remove("open");
    });
    if (!el || e.target.closest(".swdel")) {
      swEl = null;
      return;
    }
    swEl = el;
    swX = e.touches[0].clientX;
    swY = e.touches[0].clientY;
    swMoved = false;
  },
  { passive: true },
);
document.addEventListener(
  "touchmove",
  (e) => {
    if (!swEl) return;
    const dx = e.touches[0].clientX - swX,
      dy = e.touches[0].clientY - swY;
    if (!swMoved && Math.abs(dy) > Math.abs(dx)) {
      swEl = null;
      return;
    }
    if (Math.abs(dx) > 8) {
      swMoved = true;
      const base = swEl.classList.contains("open") ? -100 : 0;
      swEl.querySelector(".swin").style.transition = "none";
      swEl.querySelector(".swin").style.transform = `translateX(${Math.min(0, Math.max(-110, base + dx))}px)`;
    }
  },
  { passive: true },
);
document.addEventListener("touchend", (e) => {
  if (!swEl) return;
  const inner = swEl.querySelector(".swin");
  inner.style.transition = "";
  inner.style.transform = "";
  if (swMoved) {
    swBlock = Date.now();
    const dx = e.changedTouches[0].clientX - swX;
    const open = swEl.classList.contains("open");
    swEl.classList.toggle("open", open ? dx < 40 : dx < -50);
  }
  swEl = null;
});
/* ==========================================================================
   7 · SELBSTTEST
   Einstellungen → Über Kraftwerk → Selbsttest. Prüft Zustand, Umwandlung, Rechenkern,
   Plan, alle Ansichten und die Aktionstabellen – ohne etwas zu verändern.
   ========================================================================== */
function selfTest() {
  const errs = [];
  let n = 0;
  const ok = (c, msg) => {
    n++;
    if (!c) errs.push(msg);
  };
  const versuch = (name, fn) => {
    try {
      fn();
    } catch (e) {
      errs.push(name + ": " + e.message);
    }
  };
  const vorher = JSON.stringify(st);
  const uiVorher = { tab: ui.tab, w: ui.w, d: ui.d, ptab: ui.ptab, sgPage: ui.sgPage };
  let html = "";

  versuch("Zustand", () => {
    const leer = DEF();
    for (const k in leer) ok(st[k] != null || leer[k] == null, "Zustand: Feld „" + k + "“ fehlt");
    ok(st.schema === SCHEMA, "Datenformat " + st.schema + " statt " + SCHEMA);
    ok(JSON.stringify(JSON.parse(vorher)) === vorher, "Zustand nicht speicherbar");
    ok(JSON.stringify(normalize(JSON.parse(vorher))) === vorher, "Zustand ändert sich beim erneuten Laden");
    for (const k in st.log) ok(Array.isArray(st.log[k].sets) && k.split("|").length === 3, "Eintrag " + k + " beschädigt");
    ok(!umwandlungFehler.length, "Umwandlung beim Start: " + umwandlungFehler.join(", "));
  });

  versuch("Kopie vor der Umwandlung", () => {
    let text = null;
    try {
      text = localStorage.getItem(KEY_KOPIE);
    } catch (e) {}
    if (!text) return;
    const raw = JSON.parse(text);
    const f = pruefeUmwandlung(raw, normalize(raw));
    ok(!f.length, "Umwandlung der Kopie vor 11.26.2 verliert Daten: " + f.slice(0, 5).join(", "));
  });

  versuch("Umwandlung alter Sicherungen", () => {
    const alt = {
      v: 1,
      set: { start: "2026-01-05", kb: 100, bd: 80, kh: 120 },
      log: { "1|0|ok1t": { sets: [{ kg: "60", reps: "5", rir: "3", ok: true }] } },
      body: { 1: "80,5" },
      studio: { "2|0": true },
      swaps: { sa1_0: [{ from: 2, name: "Latzug (Maschine)" }], ok1r0: [{ from: 1, name: "Latzug (breit; Kabel)" }] },
      order: { "ok1-studio": ["sa1_1", "sa1_0"] },
      mig7: true,
      mig8: true,
      mig9: true,
      mig10: true,
      mig11: true,
      mig12: true,
    };
    const s = normalize(alt);
    ok(s.log["1|0|ok1t"].sets[0].kg === "60" && s.onboarded, "Alte Sicherung: Sätze gehen verloren");
    ok(s.bodyM["2026-01"] === "80,5", "Alte Sicherung: Körpergewicht wird nicht übernommen");
    ok(s.swapsBy.std.sa1_0 && !s.swaps.sa1_0 && s.swaps.ok1r0, "Alte Sicherung: Tausch-Listen falsch einsortiert");
    ok(s.order["ok1-studio-std"] && !s.order["ok1-studio"], "Alte Sicherung: Studio-Reihenfolge fehlt");
    ok(JSON.stringify(normalize(s)) === JSON.stringify(s), "Umwandlung ist nicht stabil");
    ok(JSON.stringify(normalize({})) === JSON.stringify(normalize(normalize({}))), "Leerer Zustand ist nicht stabil");
  });

  versuch("Rechenkern", () => {
    ok(pct(1, 0) === 1 && Math.abs(pct(5, 2) - 0.811) < 1e-9 && Math.abs(pct(12, 6) - 0.518) < 1e-9, "Prozent-Tabelle (Wdh./RIR) verändert");
    ok(setE1({ kg: "100", reps: "5", rir: "2" }) === 123.3, "e1RM-Formel verändert");
    ok(pauseSec("3–4 min") === 180 && pauseSec("1,5 min") === 90 && pauseSec("direkt weiter") === 0, "Pausen werden falsch gelesen");
    ok(capReps("8–10", "__keine__") === "8–10", "Wiederholungsbereich verändert");
    ok(num("82,5") === 82.5 && num("") === null && fk(82.5) === "82,5" && f1(100) === "100,0", "Zahlen-Eingabe/-Ausgabe");
    ok(fbCalc({ a: [0, 0, 0, 0] }) === 1 && fbCalc({ a: [3, 1, 0, 1] }) === -1, "Block-Feedback rechnet falsch");
    [70, 95, 120, 150, 155, 185, 230].forEach((k) => {
      const wu = warmups(k);
      ok(
        wu.length >= 1 && wu.every((x, i) => i === 0 || typeof x[0] !== "number" || x[0] > (typeof wu[i - 1][0] === "number" ? wu[i - 1][0] : 0)),
        "Aufwärmen bei " + k + " kg nicht aufsteigend",
      );
      const { S0, big } = warmPlates(k);
      if (k > S0 + 5)
        ok(
          wu.every((x) => typeof x[0] !== "number" || x[0] <= k),
          "Aufwärmen bei " + k + " kg schwerer als das Zielgewicht",
        );
      if (k > 150 && S0 === 70 && (k - S0) / 2 >= 25) ok(big[0] === 25 && wu[1][0] === 120, "Aufwärmen über 150 kg beginnt nicht mit 70 → 120");
    });
  });

  versuch("Gewichtsvorschlag", () => {
    const n = "Schulterdrücken (sitzend; LH)";
    const lt = (kg, oben, reduziert) => ({ kg, first: oben[0], last: oben[oben.length - 1], min: Math.min(...oben), reduziert });
    ok(suggest(n, lt(62.5, [7], true), "6–8").kg === 60, "Gewicht im 2. Satz reduziert, 1. Satz unter Zielbereich → muss leichter werden");
    ok(suggest(n, lt(62.5, [8], true), "6–8").kg === 62.5, "Gewicht reduziert, 1. Satz im Ziel → gleich bleiben");
    ok(suggest(n, lt(60, [8, 8], false), "6–8").kg === 62.5, "alle Sätze am oberen Ende → steigern");
    ok(suggest(n, lt(60, [7, 6], false), "6–8").kg === 60, "im Zielbereich → gleich bleiben");
  });

  versuch("Prioritäten und Dauer", () => {
    for (let w = 1; w <= NW; w++)
      daysFor(w).forEach((day, d) => {
        day.slots.forEach((s) => ok([1, 2, 3].includes(prioOf(s)), `W${w} ${day.tag}: Priorität von ${s.id} ungültig`));
        ok(day.slots.filter((s) => s.t && !s.opt).every((s) => prioOf(s) === 1 || st.prio[s.id]), `W${w} ${day.tag}: Hauptübung nicht Prio 1`);
        const m = [1, 2, 3].map((p) => dauer(w, d, p));
        ok(m[0] <= m[1] && m[1] <= m[2] && m[2] < 180, `W${w} ${day.tag}: Dauer unplausibel (${m.join("/")} min)`);
      });
    [0, 1, 2].forEach((m) =>
      [false, true].forEach((stu) => {
        const g = ganzkoerper(8, m, stu),
          haupt = [m, m + 1].flatMap((i) => BASE_DAYS[i].main.filter((x) => !x.opt).map((x) => x.id));
        ok(["kb", "kh"].includes(g[0].lift) && ["bd", "pbd"].includes(g[2].lift), `Ganzkörper ${BASE_DAYS[m].tag}+${BASE_DAYS[m + 1].tag}: beginnt nicht mit Kniebeuge oder Kreuzheben und dann Bankdrücken`);
        ok(haupt.every((id) => g.some((x) => x.id === id)), `Ganzkörper ${BASE_DAYS[m].tag}+${BASE_DAYS[m + 1].tag}: Hauptübung fehlt`);
        ok(g.every((x) => !x.opt && (x.t || prioOf(x) <= 2)), `Ganzkörper ${BASE_DAYS[m].tag}+${BASE_DAYS[m + 1].tag}: Isolation oder Optionales enthalten`);
        ok(new Set(g.map((x) => x.id)).size === g.length, `Ganzkörper ${BASE_DAYS[m].tag}+${BASE_DAYS[m + 1].tag}: Übung doppelt`);
      }),
    );
    for (const w in st.wmerge) ok([0, 1, 2].includes(st.wmerge[w]) && st.wsplit[w] == null, "Ganzkörper Woche " + w + " ungültig oder zusammen mit Push/Pull");
    for (const k in st.prioWahl) ok([1, 2, 3].includes(st.prioWahl[k]), "gespeicherte Auswahl „Schaffst du heute alles?“ ungültig: " + k);
  });

  versuch("Plan", () => {
    ok(currentWeek() >= 1 && currentWeek() <= NW, "Aktuelle Woche außerhalb des Plans");
    ["kb", "bd", "kh"].forEach((l) =>
      [2, 3].forEach((b) => {
        if (num(st.set[l + b]) != null) return;
        const v = blockBase(l, b - 1),
          n = blockBase(l, b);
        ok(n >= v && n <= v * 1.05 + 0.01, `Rechen-1RM ${l} Block ${b}: ${n} – muss zwischen ${v} und + 5 % liegen`);
      }),
    );
    for (let w = 1; w <= NW; w++) if (st.cycle > 1 || w > 6) ok(W(w).pbt === { 1: 4, 2: 3, 3: 2 }[W(w).block], `W${w}: OK2-Topset-Wiederholungen passen nicht zu Block ${W(w).block} (4 · 3 · 2)`);
    ok(NW === WK.length + neustarts().reduce((n, e) => n + e.k, 0) && planZeile(NW) === WK.length && W(NW).deload && W(NW).block === 3, "Planlänge nach Block-Neustart stimmt nicht");
    for (let w = 1; w <= NW; w++)
      daysFor(w).forEach((day) =>
        day.slots
          .filter((x) => x.t === "VAR")
          .forEach((x) => {
            const r = rx(x, w);
            ok(r.rirSaetze.length === r.sets && r.rirSaetze[r.sets - 1] === r.rir && r.rirSaetze.every((v, i) => i === 0 || v <= r.rirSaetze[i - 1]) && r.stufen.every((v, i) => i === 0 || v < r.stufen[i - 1]), `W${w}: RIR-Verlauf der Variante falsch`);
          }),
      );
    ok(["home", "studio"].includes(st.hauptort.art) && st.hauptort.ab >= 1, "Hauptort ungültig");
    const orte = ["home", "std", ...st.studios.map((x) => x.id)];
    for (const d in st.extra) (st.extra[d] || []).forEach((x) => ok(!x.ort || orte.includes(x.ort), `Eigene Übung ${x.ex}: unbekannter Ort ${x.ort}`));
    // Abgleich: Zusammenführen pro Eintrag, Schlüssel nie im Zustand
    {
      const b = { log: { a: 1, b: 2 }, x: 1 },
        l = { log: { a: 1, b: 3, c: 9 }, x: 1 },
        r = { log: { a: 5, b: 2 }, x: 2 };
      ok(gleichJ(zusammenfuehren(b, l, r), { log: { a: 5, b: 3, c: 9 }, x: 2 }), "Abgleich: Änderungen beider Geräte werden nicht zusammengeführt");
      ok(gleichJ(zusammenfuehren(b, { log: { a: 1 }, x: 1 }, b), { log: { a: 1 }, x: 1 }), "Abgleich: Löschen auf einem Gerät geht verloren");
      ok(gleichJ(zusammenfuehren(b, { log: { a: 7, b: 2 }, x: 1 }, { log: { a: 8, b: 2 }, x: 1 }), { log: { a: 7, b: 2 }, x: 1 }), "Abgleich: Bei Gleichzeitigkeit gewinnt nicht dieses Gerät");
      ok(festJSON({ b: 1, a: [2, { d: 1, c: 2 }] }) === festJSON({ a: [2, { c: 2, d: 1 }], b: 1 }), "Abgleich: Reihenfolge der Felder verfälscht den Vergleich");
      ok(!/github_pat_|ghp_/.test(JSON.stringify(st)), "Zugangsschlüssel steht im Zustand – er darf nicht in Sicherungen landen");
      ok(autoListe().length <= AUTO_MAX && autoListe().every((x) => x.t && x.daten), "Automatische Sicherungen unvollständig");
    }
    for (const k in st.namen) ok(typeof st.namen[k] === "string" && st.namen[k].trim() && st.namen[k] !== k && !(st.namen[k] in st.namen) && !MAIN_NAMES.includes(k), `Umbenennung „${k}“ ungültig oder verkettet`);
    for (const k in st.ortWie) ok(st.studios.some((x) => x.id === st.ortWie[k]), `Studio-Gleichstellung ${k} zeigt auf ein Studio, das es nicht mehr gibt`);
    // Frühere Zyklen: Jeder archivierte Eintrag mit Gewicht und Namen ist für „zuletzt“ erreichbar, das Archiv bleibt lesbar
    const altN = Object.values(frueher().nach).reduce((a, l) => a + l.length, 0);
    const altSoll = st.archive.reduce((a, z) => a + Object.values((z.data || {}).log || {}).filter((L) => L && L.name && Array.isArray(L.sets) && L.sets.some((x) => num(x.kg) != null)).length, 0);
    ok(altN === altSoll, `Archiv: ${altN} von ${altSoll} Einträgen früherer Zyklen lesbar`);
    st.archive.forEach((z) => ok(z.n >= 1 && z.n < st.cycle && z.data && typeof z.data.log === "object", "Archiv: Zyklus " + z.n + " unvollständig"));
    // Wochenrückblick: jede Woche lässt sich auswerten, die Summen passen zu den Einheiten
    for (let w = 1; w <= NW; w++) {
      const r = rueckblick(w);
      ok(r.sess.length === sessionsAll().filter((x) => x.w === w).length && r.saetze >= 0 && r.haupt.every((x) => !x.rekord || (x.e != null && x.e > x.best.e)), `Wochenrückblick W${w}: Zahlen passen nicht`);
    }
    for (const w in st.comeback) ok(["einstieg", "block", "normal"].includes(st.comeback[w].art) && (st.comeback[w].art !== "block" || st.comeback[w].k >= 1), "Pausen-Eintrag Woche " + w + " ungültig");
    [0, 5, 10].forEach((a) => {
      const top = WK.slice(a, a + 4).map((r) => r[2]),
        v = WK.slice(a, a + 4).map((r) => r[4]);
      ok(top[0] === RIR_MAX && top.every((x, i) => !i || x < top[i - 1]), `Topset Block ${a / 5 + 1}: RIR startet nicht bei ${RIR_MAX} oder fällt nicht jede Woche`);
      ok(v[0] + 1 === RIR_MAX && v[3] < v[0] && v.every((x, i) => !i || x <= v[i - 1]), `Variante Block ${a / 5 + 1}: erster Satz nicht bei RIR ${RIR_MAX} oder Reserve steigt im Block`);
    });
    // Ab der Umstellung zeigt keine Vorgabe mehr als RIR 3 – auch nicht im Deload, beim Wiedereinstieg oder bei schwacher Tagesform
    for (let w = 1; w <= NW; w++) {
      const P = W(w);
      if (P.rmax !== RIR_MAX) continue;
      daysFor(w).forEach((day) =>
        day.slots.forEach((s) => {
          const r = rx(s, w);
          const gezeigt = s.t === "BO" ? [] : s.t === "VAR" ? r.rirSaetze : s.t === "TOP" ? [r.rir] : [...Array(r.sets)].map((_, i) => accRir(i, r.sets, P));
          ok(gezeigt.every((x) => x <= RIR_MAX), `W${w} ${s.id}: RIR-Vorgabe über ${RIR_MAX}`);
          if (s.t === "TOP" || s.t === "VAR") ok(r.leicht === (s.t === "VAR" ? r.stufen[0] : r.stufe) > RIR_MAX, `W${w} ${s.id}: „oder mehr“ passt nicht zur Laststufe`);
        }),
      );
    }
    ok(!st.rirAlt || (st.rirAlt.cy >= 1 && st.rirAlt.w >= 2), "Merker für alte RIR-Vorgaben ungültig");
    for (let w = 1; w <= NW; w++) {
      const DX = daysFor(w);
      ok(DX.length >= 4, "Woche " + w + ": Tage fehlen");
      DX.forEach((day, d) => {
        const ids = new Set();
        day.slots.forEach((s) => {
          ok(!ids.has(s.id), `W${w} ${day.tag}: Platz ${s.id} doppelt`);
          ids.add(s.id);
          try {
            const nm = exName(s, w);
            if (nm == null) return;
            const r = rx(s, w);
            ok(r.sets >= 1 && r.sets <= 12, `W${w} ${day.tag} ${nm}: Satzzahl ${r.sets}`);
            if (s.t) ok(isFinite(r.kg) && r.kg > 0, `W${w} ${day.tag} ${nm}: Gewicht fehlt`);
            ok(!!String(r.reps), `W${w} ${nm}: Wdh. fehlen`);
            ok(slotPause(s) >= 0, `W${w} ${nm}: Pause fehlt`);
          } catch (e) {
            errs.push(`W${w} ${day.tag}: ${e.message}`);
          }
        });
        const dd = dayDone(w, d);
        ok(dd.ok <= dd.all || dd.all === 0, `W${w} ${day.tag}: mehr Sätze erledigt als geplant`);
      });
    }
    for (const k in st.sess) {
      const [w, d] = k.split("|").map(Number);
      ok(sessDate(w, d) instanceof Date && !isNaN(sessDate(w, d)), "Trainingszeit " + k + " ohne Datum");
    }
  });


  versuch("Ansichten", () => {
    const zeichne = (name, min, fn) => {
      try {
        const h = fn();
        ok(typeof h === "string" && h.length > min, name + " leer");
        html += h;
      } catch (e) {
        errs.push(name + ": " + e.message);
      }
    };
    for (let w = 1; w <= NW; w++) {
      ui.w = w;
      buildDays();
      DAYS.forEach((day, d) => {
        ui.d = d;
        zeichne(`Training W${w} ${day.tag}`, 500, vTrain);
      });
    }
    ui.w = uiVorher.w;
    ui.d = uiVorher.d;
    buildDays();
    ["over", "vol", "ex", "hist"].forEach((p) => {
      ui.ptab = p;
      zeichne("Fortschritt/" + p, 100, vProg);
    });
    [null, ...SEITEN.map((x) => x[0])].forEach((p) => {
      ui.sgPage = p;
      zeichne("Einstellungen/" + (p || "Liste"), 200, vSet);
    });
    zeichne("Willkommen", 300, vWelcome);
  });

  versuch("Aktionstabellen", () => {
    // Jedes bedienbare Element der Ansichten muss eine Aktion haben – sonst gäbe es Knöpfe ohne Funktion.
    const camel = (s) => s.replace(/-([a-z])/g, (m, c) => c.toUpperCase());
    const passiv = ["cuetog", "i", "slot", "clock"];
    const fehlend = new Set();
    for (const m of html.matchAll(/<(button|input|textarea|select)\b([^>]*)>/g)) {
      const tab = m[1] === "button" ? KLICK : m[1] === "select" ? AUSWAHL : EINGABE;
      for (const a of m[2].matchAll(/\sdata-([a-z-]+)(?:="([^"]*)")?/g)) {
        const k = camel(a[1]);
        if (passiv.includes(k)) continue;
        if (!tab[k]) fehlend.add(m[1] + " data-" + a[1]);
        else if (k === "act" && !AKTION[a[2]]) fehlend.add("Aktion " + a[2]);
        else if (k === "sess" && !EINHEIT[a[2]]) fehlend.add("Einheit " + a[2]);
      }
    }
    ok(fehlend.size === 0, "Ohne Aktion: " + [...fehlend].join(", "));
  });

  Object.assign(ui, uiVorher);
  buildDays();
  ok(JSON.stringify(st) === vorher, "Ansichten oder Prüfungen haben den Zustand verändert");

  const saetze = Object.values(st.log).reduce((a, L) => a + L.sets.filter((z) => z.ok).length, 0);
  const info = `Version ${APPVER} · Datenformat ${st.schema} · ${Object.keys(st.sess).length} Einheiten · ${saetze} Sätze · ${Math.round(vorher.length / 1024)} KB`;
  return { n, errs, info };
}
/* ==========================================================================
   8 · START
   ========================================================================== */
ladeZustand();
uebernimmHealthGewicht();
buildDays();
ui.w = currentWeek();
try {
  pickDay();
} catch (e) {}
buildDays();

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

/* Start-Animation mit Begrüßung. Sie beginnt erst, wenn die App fertig gezeichnet ist – vorher ruckelten die ersten Bilder. */
const RUHE = 2500; // ms nach Beginn: Alles steht still, bis der Startbildschirm ausblendet – Zeit für Abgleich und Sicherung
function starten(danach) {
  const sp = $("#splash");
  if (!sp) return danach();
  const h = new Date().getHours();
  const gruss = h < 11 ? "Guten Morgen" : h < 17 ? "Hallo" : h < 22 ? "Guten Abend" : "Späte Einheit";
  const name = (st.set.name || "").trim();
  $("#spw").innerHTML = "KRAFTWERK"
    .split("")
    .map((c, i) => `<span style="animation-delay:${i * 70}ms">${c}</span>`)
    .join("");
  $("#spg").textContent = gruss + (name ? ", " + name : "") + ".";
  if (st.onboarded) $("#spd").textContent = "Woche " + ui.w + " · " + DAYS[ui.d].tag + (W(ui.w).deload ? " · Deload" : "");
  // iOS meldet die Höhe anfangs um die Statusleiste zu klein und korrigiert sie kurz darauf – mit der festen Bildschirmhöhe springt nichts
  if (matchMedia("(display-mode: standalone)").matches && innerHeight > innerWidth) sp.style.height = Math.max(screen.height, innerHeight) + "px";
  const zeigen = () => document.body.classList.remove("startet"),
    weg = () => {
      zeigen();
      sp.remove();
    };
  document.body.classList.add("startet");
  sp.addEventListener("click", weg);
  const los = () => {
    sp.classList.add("los");
    setTimeout(() => {
      zeigen();
      danach();
    }, RUHE);
    setTimeout(weg, 3600);
  };
  // Das Standbild, das iOS beim Öffnen zeigt (start-*.png), ist schwarz wie dieser Hintergrund – der Schriftzug erscheint daraus
  requestAnimationFrame(() => requestAnimationFrame(los));
}

render();
starten(() => {
  autoSicherungTaeglich();
  abgleichPlanen(0);
});
wake();
if (umwandlungFehler.length) setTimeout(() => toast("Umwandlung auffällig – bitte Selbsttest öffnen"), 3600);
