// Prüfungen für Kraftwerk. Aufruf aus dem Repository:
//   node entwicklung/test/pruefen.js [sicherung.json]
// Ohne Sicherung läuft alles mit einem leeren Stand; mit einer echten Sicherung zusätzlich der Vergleich, dass sich
// Vorgaben und Fortschritt gegenüber der zuletzt hochgeladenen Version (git HEAD) nicht ungewollt ändern.
// Persönliche Sicherungen gehören NICHT ins Repository – nur als Pfad übergeben.
// Braucht: Node, Playwright und Chrome (PLAYWRIGHT bzw. CHROME als Umgebungsvariablen, sonst Standardorte).
const fs = require("fs"),
  path = require("path"),
  http = require("http"),
  os = require("os"),
  { execSync } = require("child_process");
const { chromium } = require(process.env.PLAYWRIGHT || (fs.existsSync("/opt/npm-tools/node_modules/playwright") ? "/opt/npm-tools/node_modules/playwright" : "playwright"));
const REPO = path.join(__dirname, "../..");
const SICHERUNG = process.argv[2] ? fs.readFileSync(process.argv[2], "utf8") : null;
const JETZT = process.env.JETZT || "2026-12-19T20:00:00+01:00";

const PORT = +process.env.PORT || 8131;

let zahl = 0;
const befunde = [];
const ok = (b, text, mehr) => {
  zahl++;
  console.log((b ? "  ✓ " : "  ✗ ") + text + (b || !mehr ? "" : " – " + String(mehr).slice(0, 400)));
  if (!b) befunde.push(text);
};
const teil = (t) => console.log("\n" + t);
const NUR = process.env.TEILE && process.env.TEILE.split(","); // z. B. TEILE=1,8 prüft nur diese Teile
const dran = (n) => !NUR || NUR.includes(String(n));

function bereitstellen(ordner, port) {
  return http
    .createServer((q, r) => {
      const f = path.join(ordner, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
      fs.readFile(f, (e, b) => {
        if (e) return r.writeHead(404), r.end();
        r.writeHead(200, { "content-type": f.endsWith(".html") ? "text/html; charset=utf-8" : f.endsWith(".js") ? "text/javascript" : "application/octet-stream" });
        r.end(b);
      });
    })
    .listen(port);
}

/** Nachgebautes GitHub: GraphQL zum Lesen, PUT zum Schreiben – mit sha-Prüfung wie das echte. */
function falschesGitHub() {
  const g = { datei: null, privat: true, token: "github_pat_test", schreibvorgaenge: 0, offline: false };
  const sha = (t) => require("crypto").createHash("sha1").update(t).digest("hex");
  g.route = async (route) => {
    const req = route.request();
    if (g.offline) return route.abort("internetdisconnected");
    if (req.headers().authorization !== "Bearer " + g.token) return route.fulfill({ status: 401, body: "{}" });
    if (req.url().endsWith("/graphql")) {
      const q = JSON.parse(req.postData()).query;
      const data = q.includes("isPrivate")
        ? { repository: { isPrivate: g.privat, viewerPermission: "WRITE" } }
        : { repository: { object: g.datei ? { oid: g.datei.sha, text: g.datei.text, isTruncated: false } : null } };
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data }) });
    }
    if (req.method() === "PUT" && /\/contents\/kraftwerk\.json$/.test(req.url())) {
      const b = JSON.parse(req.postData());
      if ((g.datei && b.sha !== g.datei.sha) || (!g.datei && b.sha)) return route.fulfill({ status: 409, body: "{}" });
      const text = Buffer.from(b.content, "base64").toString("utf8");
      g.datei = { text, sha: sha(text) };
      g.schreibvorgaenge++;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ content: { sha: g.datei.sha } }) });
    }
    return route.fulfill({ status: 404, body: "{}" });
  };
  return g;
}

(async () => {
  // Aktuellen Stand bauen, Vorversion aus git HEAD holen
  const neuOrdner = fs.mkdtempSync(path.join(os.tmpdir(), "kw-neu-")),
    altOrdner = fs.mkdtempSync(path.join(os.tmpdir(), "kw-alt-"));
  execSync(`node "${path.join(REPO, "entwicklung/tools/bauen.js")}" "${neuOrdner}"`);
  let alt = null;
  try {
    alt = execSync("git show HEAD:index.html", { cwd: REPO, maxBuffer: 1e8 }).toString();
    fs.writeFileSync(path.join(altOrdner, "index.html"), alt);
  } catch (e) {}
  const server = [bereitstellen(neuOrdner, PORT), bereitstellen(altOrdner, PORT + 1)];
  const browser = await chromium.launch({ executablePath: process.env.CHROME || (fs.existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined) });

  async function oeffne(port, daten, opt = {}) {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "de-DE", timezoneId: "Europe/Berlin", serviceWorkers: "block", userAgent: opt.ua });
    const p = await ctx.newPage();
    p.fehler = [];
    p.on("pageerror", (e) => p.fehler.push(e.message));
    if (opt.github) await ctx.route("https://api.github.com/**", opt.github.route);
    await p.clock.install({ time: new Date(JETZT) });
    await p.addInitScript((d) => {
      if (d && !sessionStorage.getItem("geladen")) {
        sessionStorage.setItem("geladen", "1");
        localStorage.setItem("kraftwerk.v1", d);
      }
    }, daten);
    await p.goto(`http://localhost:${port}/`);
    await p.clock.runFor(4000);
    await p.evaluate(() => document.getElementById("splash")?.remove());
    p.ctx = ctx;
    return p;
  }
  const abzug = (p) =>
    p.evaluate(() => {
      const o = {};
      for (let w = 1; w <= NW; w++)
        daysFor(w).forEach((day, d) =>
          day.slots.forEach((s) => {
            const r = rx(s, w),
              name = exName(s, w),
              lt = name && !s.t ? lastTime(name, w, d, s.id) : null,
              sg = lt ? suggest(name, lt, r.reps, w, d) : null;
            o[w + "|" + d + "|" + s.id] = [name, r.kg, r.sets, r.reps, r.rir, sg && sg.kg];
          }),
        );
      // Zahlen hinter dem Fortschritt, unabhängig von der Darstellung
      const v = {
        Ziele: ["kb", "bd", "kh"].map((l) => goalInfo(l)).map((g) => JSON.stringify(g, (k, x) => (typeof x === "number" ? +x.toPrecision(5) : x)).replace(/T\d\d:[\d:.]+Z/g, "")), // Prognosedaten auf den Tag, Werte auf 5 Stellen: goalInfo rechnet mit der Uhrzeit
        Kalibrierung: calibResults(),
        Bestwerte: ["kb", "bd", "kh"].map((l) => bestMain(l)).concat(st.set.tracked.map((n) => bestTracked(n))),
        Übungen: exStats(),
        Einheiten: sessionsAll(),
        Volumen: [...Array(NW)].map((_, i) => [weekVolume(i + 1), volSuggestions(i + 1)]),
        Rückblick: [...Array(NW)].map((_, i) => rueckblick(i + 1)),
        Dauer: [...Array(NW)].map((_, i) => daysFor(i + 1).map((_, d) => dauer(i + 1, d, 3))),
      };
      // Feldreihenfolge zählt nicht: Sie hängt nur davon ab, welche Übung zuerst kommt
      const sortiert = (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x);
      for (const k in v) v[k] = JSON.stringify(v[k], sortiert);
      return { o, v };
    });

  teil("1 · Mit deiner Sicherung gegen die zuletzt hochgeladene Version");
  if (!SICHERUNG || !alt || !dran(1)) console.log("  – übersprungen (keine Sicherung angegeben oder keine Vorversion in git)");
  else {
    const pa = await oeffne(PORT + 1, SICHERUNG),
      pn = await oeffne(PORT, SICHERUNG);
    const a = await abzug(pa),
      b = await abzug(pn);
    const anders = Object.keys(a.o).filter((k) => a.o[k][0] != null && JSON.stringify(a.o[k]) !== JSON.stringify(b.o[k]));
    ok(anders.length === 0, `alle ${Object.keys(a.o).length} Vorgaben und Vorschläge unverändert`, anders.slice(0, 4).join(" | "));
    const vAnders = Object.keys(a.v).filter((k) => a.v[k] !== b.v[k]);
    ok(vAnders.length === 0, "Zahlen hinter dem Fortschritt unverändert: " + Object.keys(a.v).join(", "), vAnders.map((k) => { const i = [...a.v[k]].findIndex((c, j) => c !== b.v[k][j]); return k + ": " + a.v[k].slice(i - 60, i + 60) + " ≠ " + b.v[k].slice(i - 60, i + 60); }).join(" | "));
    const s = await pn.evaluate(() => selfTest());
    ok(s.errs.length === 0, `Selbsttest mit deiner Sicherung: ${s.n} Prüfungen`, s.errs.slice(0, 4).join("; "));
    ok(pn.fehler.length === 0, "keine Laufzeitfehler", pn.fehler.join("; "));
    await pa.ctx.close();
    await pn.ctx.close();
  }

  teil("2 · Einstellungen");
  if (dran(2)) {
    const p = await oeffne(PORT, SICHERUNG);
    const r = await p.evaluate(() => {
      const aus = [];
      ui.tab = "set";
      ui.sgPage = null;
      render();
      const seiten = [...document.querySelectorAll("#app [data-sgp]")].map((b) => b.dataset.sgp);
      for (const s of seiten) {
        ui.sgPage = s;
        ui.mehr = { plan: true, daten: true };
        render();
        const breit = [...document.querySelectorAll("#app *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length;
        aus.push([s, document.querySelector("#app").innerText.length, breit]);
      }
      ui.sgPage = "Plan & Zyklus";
      ui.mehr = {};
      render();
      const zu = !/Rechen-1RM/.test(document.querySelector("#app").textContent);
      document.querySelector('[data-mehr="plan"]').click();
      const auf = /Rechen-1RM/.test(document.querySelector("#app").textContent);
      ui.sgPage = null;
      return { seiten, aus, zu, auf };
    });
    ok(r.seiten.join("|") === "Training|Plan & Zyklus|Ziele & Körpergewicht|Studios|Daten & Abgleich", "fünf Bereiche: " + r.seiten.join(", "));
    ok(r.aus.every((x) => x[1] > 40 && x[2] === 0), "jede Seite zeigt Inhalt, nichts ragt über den Rand", JSON.stringify(r.aus));
    ok(r.zu && r.auf, "Seltenes (Rechen-1RM, Faktoren, Rundung) unter „Erweitert …“");
    await p.ctx.close();
  }

  teil("3 · Automatische Sicherung");
  if (dran(3)) {
    const p = await oeffne(PORT, SICHERUNG);
    const r = await p.evaluate(async () => {
      const start = autoListe().length;
      // Ein Training abschließen
      ui.tab = "train";
      const k = ui.w + "|" + ui.d;
      st.sess[k] = st.sess[k] || { s: new Date().toISOString(), e: null };
      const sid = daysFor(ui.w)[ui.d].slots.find((s) => !s.t).id,
        lk = ui.w + "|" + ui.d + "|" + sid;
      ensureLog(ui.w, ui.d, sid, 2).sets[0] = { kg: "50", reps: "8", rir: "1", ok: true };
      finishSession();
      const nach = autoListe();
      const mitSatz = JSON.parse(nach[0].daten).log[lk].sets[0].kg === "50";
      // versehentlich etwas gelöscht → zurückholen
      delete st.log[lk];
      flush();
      window.ask = async () => true;
      await autoZurueck(0);
      const zurueck = !!st.log[lk] && st.log[lk].sets[0].kg === "50";
      const vorher = autoListe()[0].grund;
      // nicht mehr als 10
      for (let i = 0; i < 14; i++) {
        st.notes["x" + i] = "t" + i;
        autoSicherung("Test " + i);
      }
      ui.tab = "set";
      ui.sgPage = "Daten & Abgleich";
      render();
      const zeilen = document.querySelectorAll("#app [data-autozurueck]").length;
      return { start, n1: nach.length, mitSatz, zurueck, vorher, max: autoListe().length, zeilen };
    });
    ok(r.n1 === r.start + 1 && r.mitSatz, "nach dem Training entsteht eine Kopie mit dem neuen Satz");
    ok(r.zurueck && r.vorher === "Vor dem Zurückholen", "versehentlich Gelöschtes lässt sich zurückholen, der Stand davor wird vorher gesichert");
    ok(r.max === 10 && r.zeilen === 10, "es bleiben die letzten 10, alle in Daten & Abgleich wählbar");
    const t = await p.evaluate(() => {
      const l = JSON.parse(localStorage.getItem(KEY_AUTO));
      l.forEach((x) => (x.t = new Date(Date.now() - 2 * 864e5).toISOString()));
      localStorage.setItem(KEY_AUTO, JSON.stringify(l));
      st.notes.taeglich = "neu";
      autoSicherungTaeglich();
      return autoListe()[0].grund;
    });
    ok(t === "Tägliche Sicherung", "einmal am Tag beim Öffnen eine Kopie");
    ok(p.fehler.length === 0, "keine Laufzeitfehler", p.fehler.join("; "));
    await p.ctx.close();
  }

  teil("4 · Abgleich iPhone ↔ iPad (nachgebautes GitHub)");
  if (dran(4)) {
    const gh = falschesGitHub();
    const ip = await oeffne(PORT, SICHERUNG, { github: gh, ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" });
    const verbinde = (p, frage) =>
      p.evaluate(async (frage) => {
        window.ask = async () => frage;
        ui.tab = "set";
        ui.sgPage = "Daten & Abgleich";
        render();
        document.querySelector("#syncRepo").value = "ivan/kraftwerk-daten";
        document.querySelector("#syncToken").value = "github_pat_test";
        await AKTION.syncan();
        return { info: syncInfo(), sess: Object.keys(st.sess).length, kopf: (ui.sgPage = null, render(), document.querySelector("#app .sub").innerText) };
      }, frage);
    // öffentliches Repository wird abgelehnt
    gh.privat = false;
    await verbinde(ip, true);
    ok((await ip.evaluate(() => !syncDaten())) && !gh.datei, "öffentliches Repository wird abgelehnt");
    gh.privat = true;
    const a = await verbinde(ip, true);
    const sessIphone = a.sess;
    ok(gh.datei && JSON.parse(gh.datei.text).sess && Object.keys(JSON.parse(gh.datei.text).sess).length === sessIphone && !a.info.fehler, `iPhone verbunden, Stand hochgeladen (${sessIphone} Einheiten)`);
    ok(!/github_pat_test/.test(gh.datei.text) && (await ip.evaluate(() => !JSON.stringify(st).includes("github_pat"))), "Zugangsschlüssel steht weder auf GitHub noch im Zustand");
    ok(/Abgleich mit GitHub/.test(a.kopf), "Einstellungen zeigen den Abgleich: " + a.kopf);

    const ipad = await oeffne(PORT, null, { github: gh, ua: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)" });
    const b = await verbinde(ipad, false);
    ok(b.sess === sessIphone, `iPad (leer) übernimmt den Stand vom iPhone (${b.sess} Einheiten)`);

    // iPhone im Keller ohne Netz: Satz eintragen
    gh.offline = true;
    const k1 = await ip.evaluate(async () => {
      const k = "11|0|keller";
      st.log[k] = { sets: [{ kg: "70", reps: "8", rir: "1", ok: true }], name: "Kellertest", loc: "home" };
      flush();
      const r = await abgleichen();
      return { r, info: syncInfo(), kopf: (ui.tab = "set", ui.sgPage = null, render(), document.querySelector("#app .sub").innerText) };
    });
    ok(k1.r === "offline" && k1.info.offen && !k1.info.fehler && /wartet auf Internet/.test(k1.kopf), "ohne Internet: Änderung bleibt vorgemerkt, kein Fehler – „" + k1.kopf + "“");
    // gleichzeitig auf dem iPad (mit Netz) ein anderer Eintrag
    gh.offline = false;
    await ipad.evaluate(async () => {
      st.log["11|2|ipad"] = { sets: [{ kg: "40", reps: "10", rir: "2", ok: true }], name: "iPadtest", loc: "home" };
      st.notes.vomIpad = "ja";
      flush();
      return abgleichen();
    });
    // iPhone wieder online: das „online“-Ereignis stößt den Abgleich an
    await ip.evaluate(() => window.dispatchEvent(new Event("online")));
    await ip.clock.runFor(3000);
    await ip.evaluate(() => syncLaeuft);
    const k2 = await ip.evaluate(() => ({ beide: !!st.log["11|0|keller"] && !!st.log["11|2|ipad"] && st.notes.vomIpad === "ja", info: syncInfo() }));
    const fern = JSON.parse(gh.datei.text);
    ok(k2.beide && fern.log["11|0|keller"] && fern.log["11|2|ipad"] && !k2.info.offen, "wieder online: Keller-Satz hochgeladen, iPad-Eintrag geholt – beide bleiben", JSON.stringify({ k2, fk: !!fern.log["11|0|keller"], fi: !!fern.log["11|2|ipad"] }));
    // iPad holt beim Zurückkommen in die App
    await ipad.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await ipad.clock.runFor(2000);
    await ipad.evaluate(() => syncLaeuft);
    ok(await ipad.evaluate(() => !!st.log["11|0|keller"]), "iPad holt den Keller-Satz beim Öffnen");
    // Eine Kopie vor dem Überschreiben
    ok(await ipad.evaluate(() => autoListe().some((x) => x.grund === "Vor dem Abgleich")), "bevor etwas vom anderen Gerät übernommen wird, entsteht eine automatische Sicherung");
    // Debounce: nach dem Speichern wird von selbst hochgeladen
    const vorher = gh.schreibvorgaenge;
    await ip.evaluate(() => {
      st.notes.spaeter = "1";
      save();
    });
    await ip.clock.runFor(25000);
    await ip.evaluate(() => syncLaeuft);
    ok(gh.schreibvorgaenge === vorher + 1 && JSON.parse(gh.datei.text).notes.spaeter === "1", "nach dem Speichern lädt die App nach etwa 20 s von selbst hoch");
    // ohne Änderung kein Schreiben
    const v2 = gh.schreibvorgaenge;
    await ip.evaluate(() => abgleichen());
    ok(gh.schreibvorgaenge === v2, "ohne Änderung wird nichts hochgeladen");
    // Zwei Geräte ändern denselben Eintrag: das Gerät, das abgleicht, behält seinen
    await ipad.evaluate(() => abgleichen());
    await ip.evaluate(() => {
      st.notes.gleich = "iPhone";
      flush(true);
    });
    await ipad.evaluate(async () => {
      st.notes.gleich = "iPad";
      flush(true);
      await abgleichen();
    });
    const g = await ip.evaluate(async () => (await abgleichen(), st.notes.gleich));
    ok(g === "iPhone" && JSON.parse(gh.datei.text).notes.gleich === "iPhone", "gleicher Eintrag auf beiden geändert: das Gerät, das gerade abgleicht, behält seinen");
    // falscher Schlüssel
    gh.token = "anders";
    const f = await ip.evaluate(async () => (await abgleichen(), syncInfo().fehler));
    ok(/Zugangsschlüssel ungültig/.test(f || ""), "abgelaufener Schlüssel wird klar gemeldet: " + f);
    gh.token = "github_pat_test";
    // Export enthält keinen Schlüssel
    ok(await ip.evaluate(() => !JSON.stringify({ ...st }).includes("github_pat")), "exportierte Sicherung ohne Schlüssel");
    // beenden
    await ip.evaluate(async () => {
      window.ask = async () => true;
      await AKTION.syncaus();
    });
    ok(await ip.evaluate(() => !syncDaten() && !localStorage.getItem(KEY_BASIS) && !!st.log["11|0|keller"]), "Abgleich beenden: Schlüssel weg, Daten bleiben");
    const s1 = await ip.evaluate(() => selfTest().errs),
      s2 = await ipad.evaluate(() => selfTest().errs);
    ok(s1.length === 0 && s2.length === 0, "Selbsttest auf beiden Geräten ohne Befund", s1.concat(s2).slice(0, 4).join("; "));
    ok(ip.fehler.length === 0 && ipad.fehler.length === 0, "keine Laufzeitfehler", ip.fehler.concat(ipad.fehler).join("; "));
  }

  teil("5 · Service-Worker");
  if (dran(5)) {
    const sw = fs.readFileSync(path.join(neuOrdner, "sw.js"), "utf8");
    ok(/origin !== self\.location\.origin/.test(sw), "fremde Seiten (GitHub) werden nie zwischengespeichert");
    const ver = fs.readFileSync(path.join(neuOrdner, "index.html"), "utf8").match(/APPVER = "([^"]+)"/)[1];
    ok(sw.includes(`"kraftwerk-${ver}"`), "Cache-Name passt zur Version " + ver);
  }

  teil("6 · Hauptort und Rangliste der Studios");
  if (dran(6)) {
    const p = await oeffne(PORT, SICHERUNG);
    const r = await p.evaluate(async () => {
      const aus = {};
      window.ask = async () => true;
      st.onboarded = true;
      const klick = (s) => document.querySelector("#app " + s).click();
      const seite = () => ((ui.tab = "set"), (ui.sgPage = "Studios"), render());
      const orte = () => {
        const o = {};
        for (let w = 1; w <= NW; w++) for (let d = 0; d < 4; d++) o[w + "|" + d] = locOf(w, d);
        return o;
      };
      st.hauptort = { art: "home", ab: 1 }; // Ausgangslage, egal was in der Sicherung eingestellt ist
      const vorher = orte(),
        ab = currentWeek();
      const begonnen = (k) => st.studio[k] !== undefined || st.sess[k] || st.dates[k] || Object.keys(st.log).some((x) => x.startsWith(k + "|") && st.log[x].sets.some((z) => z.ok));
      const fest = Object.keys(vorher).filter(begonnen);
      if (!st.studios.length) st.studios.push({ id: "sA", name: "Studio A" });
      const erstes = st.studios[0].id;
      st.studios.push({ id: "sB", name: "Studio B" });
      seite();
      klick('[data-hauptort="studio"]');
      let o = orte();
      aus.festBleibt = fest.every((k) => o[k] === vorher[k]);
      aus.frueher = Object.keys(o).every((k) => parseInt(k) >= ab || o[k] === vorher[k]);
      aus.offen = Object.keys(o).filter((k) => parseInt(k) >= ab && !fest.includes(k)).every((k) => o[k] === erstes);
      // Rangliste: Studio B nach oben → offene Tage folgen, begonnene nicht
      const w = NW - 1;
      ui.w = w;
      ui.d = 0;
      buildDays();
      aus.studioPlan = !!DAYS[0].studio;
      ortFesthalten(w, 0);
      st.sess[w + "|0"] = { s: new Date().toISOString(), e: null };
      seite();
      klick('[data-studiorang="sB|-1"]');
      if (st.studios[0].id !== "sB") klick('[data-studiorang="sB|-1"]');
      aus.rang = st.studios[0].id === "sB" && locOf(w, 1) === "sB" && locOf(w, 0) === erstes;
      // Nach Besuchen: das gerade besuchte steht wieder oben
      klick('[data-act="studiosort"]');
      aus.sortiert = st.studios[0].id === erstes && !document.querySelector('#app [data-act="studiosort"]');
      // einzelner Tag im Homegym trotz Hauptort Studio, überlebt Speichern und Laden
      ui.tab = "train";
      ui.w = w;
      ui.d = 1;
      render();
      klick('[data-place="home"]');
      flush();
      uebernimm(JSON.parse(localStorage.getItem(KEY)));
      aus.einzeln = locOf(w, 1) === "home" && locOf(w, 2) === erstes && st.hauptort.art === "studio";
      // verworfene Einheit folgt wieder dem Hauptort
      delete st.sess[w + "|0"];
      ortLoesen(w, 0);
      seite();
      klick('[data-hauptort="home"]');
      o = orte();
      aus.zurueck = Object.keys(vorher).every((k) => o[k] === vorher[k]);
      aus.breit = [...document.querySelectorAll("#app *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length;
      aus.selbst = selfTest().errs;
      return aus;
    });
    ok(r.festBleibt && r.frueher, "Hauptort Studio: Trainiertes, ausdrücklich Gewähltes und frühere Wochen bleiben");
    ok(r.offen && r.studioPlan, "Hauptort Studio: offene Einheiten stehen auf Platz 1 der Rangliste, mit Studio-Übungen");
    ok(r.rang, "Rangliste ändern: offene Einheiten folgen, die begonnene bleibt");
    ok(r.sortiert, "nach Besuchen sortieren");
    ok(r.einzeln, "einzelner Tag im Homegym, auch nach dem Laden");
    ok(r.zurueck, "zurück auf Homegym: alles wie vorher");
    ok(r.breit === 0 && r.selbst.length === 0 && p.fehler.length === 0, "nichts ragt über den Rand, Selbsttest und Laufzeit ohne Befund", JSON.stringify([r.breit, r.selbst.slice(0, 3), p.fehler]));
    await p.ctx.close();
  }

  teil("7 · Kniebeuge-Variante an UK2 tauschen");
  if (dran(7)) {
    const p = await oeffne(PORT, SICHERUNG);
    const r = await p.evaluate(async () => {
      const aus = {},
        H = "Hackenschmidt-Kniebeuge (Maschine)",
        P = D.MAIN.pkb;
      window.ask = async () => true;
      st.onboarded = true;
      if (!st.studios.length) st.studios.push({ id: "sA", name: "Studio A" });
      const id = st.studios[0].id,
        w = 13;
      // Hackenschmidt aus der eigenen Historie weglassen, damit die Prüfung nur ihre eigenen Sätze sieht
      for (const k of Object.keys(st.log)) if (st.log[k].name === H) delete st.log[k];
      for (const o in st.swapsBy) delete st.swapsBy[o].uk2v;
      for (const x of [12, 13, 14]) {
        st.studio[x + "|3"] = true;
        st.studioId[x + "|3"] = id;
        for (const k of Object.keys(st.log)) if (k.startsWith(x + "|3|")) delete st.log[k];
      }
      st.set.hideHints = false;
      ui.tab = "train";
      ui.w = w;
      ui.d = 3;
      render();
      const slot = () => slotFor(3, "uk2v"),
        kurz = (x) => JSON.stringify(daysFor(x)[3].slots.map((s) => [s.id, exName(s, x), rx(s, x).kg, rx(s, x).sets]));
      const vor = [11, 12, 14].map(kurz),
        vor13 = kurz(13);
      openSwap("uk2v");
      const wahl = [...document.querySelectorAll("#sheet [data-pick]")].map((b) => b.dataset.pick);
      aus.wahl = wahl[0] === P && wahl.indexOf(H) > 0 && wahl.indexOf(H) < 8 && !wahl.includes(D.MAIN.kb);
      [...document.querySelectorAll("#sheet [data-pick]")].find((b) => b.dataset.pick === H).click();
      aus.getauscht = exName(slot(), w) === H && !slot().t && rx(slot(), w).kg === undefined && rx(slot(), w).sets === 3 && prioOf(slot()) === 1;
      aus.stelle = JSON.stringify(DAYS[3].slots.slice(0, 3).map((s) => s.id)) === '["uk2t","uk2b","uk2v"]';
      aus.frueher = kurz(11) === vor[0] && kurz(12) === vor[1];
      aus.spaeter = exName(daysFor(14)[3].slots[2], 14) === H;
      // Homegym behält die pausierte Kniebeuge
      st.studio["13|3"] = false;
      buildDays();
      aus.homegym = exName(slot(), w) === P && slot().t === "VAR";
      st.studio["13|3"] = true;
      render();
      // trainieren: nächste Woche schlägt aus dem letzten Mal vor
      const hoch = parseInt(String(rx(slot(), w).reps).split("–")[1]);
      ensureLog(w, 3, "uk2v", 3).sets.forEach((z) => Object.assign(z, { kg: "80", reps: String(hoch), rir: "1", ok: true }));
      Object.assign(getLog(w, 3, "uk2v"), { name: H, loc: id });
      ui.w = 14;
      render();
      const s14 = slot(),
        lt = lastTime(H, 14, 3, "uk2v");
      aus.vorschlag = lt && lt.kg === 80 && suggest(H, lt, rx(s14, 14).reps, 14, 3).kg > 80;
      aus.erfasst = exStats().some((e) => e.name.startsWith(H) && e.best === 80);
      // überlebt Speichern und Laden
      flush();
      uebernimm(JSON.parse(localStorage.getItem(KEY)));
      buildDays();
      aus.geladen = exName(slot(), 14) === H;
      aus.selbst = selfTest().errs;
      // zurück zum Plan: Gewicht wie ohne den Tausch, die Hackenschmidt-Sätze zählen nicht als Kniebeuge
      applySwap("uk2v", P);
      await new Promise((f) => setTimeout(f, 200));
      aus.zurueck = kurz(14) === vor[2] && !JSON.stringify(lastInfo(slot(), 14, 3) || "").includes('"80"');
      aus.bleibt = exName(daysFor(13)[3].slots[2], 13) === H;
      aus.selbst = aus.selbst.concat(selfTest().errs);
      return aus;
    }).catch((e) => ({ err: e.message, selbst: [] }));
    ok(r.wahl, "Auswahl: Plan zuerst, dann Übungen mit Kniebeugebewegung", JSON.stringify(r));
    ok(r.getauscht && r.stelle, "getauscht: steigert über die Wiederholungen, Stelle und Priorität bleiben", JSON.stringify(r));
    ok(r.frueher && r.spaeter && r.homegym, "gilt ab der Woche und nur am gewählten Ort", JSON.stringify(r));
    ok(r.vorschlag && r.erfasst, "nächste Woche mit Vorschlag aus dem letzten Mal, erscheint im Fortschritt", JSON.stringify(r));
    ok(r.geladen && r.zurueck && r.bleibt, "nach dem Laden noch da; zurück zum Plan rechnet wie zuvor", JSON.stringify(r));
    ok(r.selbst.length === 0 && p.fehler.length === 0, "Selbsttest und Laufzeit ohne Befund", JSON.stringify([r.selbst.slice(0, 4), p.fehler]));
    await p.ctx.close();
  }

  teil("8 · Kopf beim Scrollen, Diagramme, Blätter, Tippflächen");
  if (dran(8)) {
    const p = await oeffne(PORT, SICHERUNG);
    await p.evaluate(() => {
      st.onboarded = true;
      ui.tab = "train";
      render();
      scrollTo(0, 900);
    });
    await p.waitForTimeout(100);
    await p.clock.runFor(600);
    const oben = () => p.evaluate(() => ({ y: scrollY, ex: document.querySelectorAll("#app .ex")[3].getBoundingClientRect().top, nav: document.querySelector(".navfull").getBoundingClientRect().top, auf: document.body.classList.contains("navauf") }));
    const a = await oben();
    const q = await p.evaluate(() => {
      const r = document.querySelector(".ns-t, .rh-l").getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    });
    await p.touchscreen.tap(...q);
    const b = await oben();
    ok(!a.auf && a.nav < 0 && b.auf && b.nav > 0 && b.nav < 80 && Math.abs(a.y - b.y) < 1 && Math.abs(a.ex - b.ex) < 1, "Wochen und Tage kommen beim Antippen dazu, ohne dass die Seite springt", JSON.stringify([a, b]));
    await p.evaluate(() => scrollBy(0, 120));
    await p.waitForTimeout(100);
    ok(!(await oben()).auf, "beim Weiterscrollen klappen sie wieder ein");
    const r = await p.evaluate(() => {
      const aus = { namen: [], blatt: [], klein: [] };
      const teile = { "High Row (einarmig; Maschine)": "High Row|Einarmig · Maschine", "Bankdrücken (LH)": "Bankdrücken|Langhantel", "Eigene Übung": "Eigene Übung|" };
      for (const n in teile) if (nameTeile(n).join("|") !== teile[n]) aus.namen.push(n + " → " + nameTeile(n).join("|"));
      ui.tab = "rec";
      ui.ptab = "over";
      render();
      for (const b of document.querySelectorAll("#app [data-ziel], #app [data-wert]")) {
        b.click();
        if (!document.querySelector("#sheet.show") || document.querySelector("#sheet").innerText.length < 60) aus.blatt.push(b.outerHTML.slice(0, 60));
        closeSheet();
      }
      aus.nBlatt = document.querySelectorAll("#app [data-ziel], #app [data-wert]").length;
      const el = document.querySelector("#app [data-dia]");
      if (el && JSON.parse(el.dataset.dia).x.length > 5) {
        const q = el.querySelector("svg").getBoundingClientRect(),
          lab = () => el.querySelector(".dialab").textContent,
          vor = lab();
        const zeig = (art, x) => el.dispatchEvent(new PointerEvent(art, { bubbles: true, pointerType: "touch", clientX: q.left + x * q.width, clientY: q.top + 40 }));
        zeig("pointerdown", 0.35);
        const mitte = lab();
        zeig("pointermove", 0.2);
        const links = lab();
        zeig("pointerup", 0.2);
        aus.dia = mitte !== vor && links !== mitte && lab() === vor;
      } else aus.dia = true;
      return aus;
    });
    ok(r.namen.length === 0, "Übungsnamen in Name und Zusatz getrennt", r.namen.join("; "));
    ok(r.nBlatt >= 3 && r.blatt.length === 0, `${r.nBlatt} Zeilen der Übersicht öffnen ihr Blatt`, r.blatt.join("; "));
    ok(r.dia, "Diagramm: Finger wählt die Woche, Loslassen zeigt wieder den letzten Stand");
    // Tippfläche inkl. unsichtbarem Rand (::after mit negativem inset)
    const klein = await p.evaluate(() => {
      const zuKlein = new Set();
      const miss = (wo) =>
        document.querySelectorAll("#app button, nav.tabs button").forEach((e) => {
          const q = e.getBoundingClientRect();
          if (!q.width || e.disabled || e.closest(".toggle")) return; // iOS-Schalter: ganze Zeile hoch genug
          const c = getComputedStyle(e, "::after"),
            px = (v) => (c.content !== "none" && c.position === "absolute" ? -Math.min(0, parseFloat(v) || 0) : 0);
          const h = q.height + px(c.top) + px(c.bottom);
          if (h < 42) zuKlein.add(wo + ": " + (e.className || e.textContent.slice(0, 20)) + " " + Math.round(h));
        });
      ui.tab = "train";
      render();
      miss("Training");
      st.sess[ui.w + "|" + ui.d] = { s: new Date().toISOString(), e: null };
      render();
      miss("laufend");
      for (const t of ["over", "vol", "ex", "hist"]) (ui.tab = "rec"), (ui.ptab = t), render(), miss(t);
      for (const s of Object.keys(SEITE)) (ui.tab = "set"), (ui.sgPage = s), render(), miss(s);
      return [...zuKlein];
    });
    ok(klein.length === 0, "Tippflächen mindestens 42 Punkte hoch", klein.join("; "));
    ok(p.fehler.length === 0, "keine Laufzeitfehler", p.fehler.join("; "));
    await p.ctx.close();
  }

  teil("9 · Neuer Zyklus übernimmt den Plan");
  if (dran(9)) {
    const p = await oeffne(PORT, SICHERUNG);
    const r = await p.evaluate(() => {
      const aus = {};
      st.onboarded = true;
      if (!st.studios.length) st.studios.push({ id: "sA", name: "Studio A" });
      const id = st.studios[0].id,
        w = 14;
      ui.w = w;
      for (const x of [12, 13, w])
        for (const d of [0, 1, 2, 3]) {
          st.studio[x + "|" + d] = true;
          st.studioId[x + "|" + d] = id;
        }
      ui.d = 3;
      buildDays();
      setSwap("uk2v", 12, "Beinpresse (Maschine)");
      setSwap("uk2v", 13, "Hackenschmidt-Kniebeuge (Maschine)");
      ui.addAlle = true;
      addExercise("Wadenheben (Beinpresse)", "Waden");
      buildDays();
      const namen = (x) => daysFor(x).slice(0, 4).map((day) => day.slots.map((s) => exName(s, x)).join("|"));
      const studioVor = namen(w);
      for (const d of [0, 1, 2, 3]) st.studio[w + "|" + d] = false;
      buildDays();
      const homeVor = namen(w);
      const log = JSON.stringify(Object.values(st.log).filter((L) => L.name).map((L) => [L.name, L.sets])),
        n = st.cycle,
        archiv = st.archive.length;
      openCycle();
      for (const l of ["kb", "bd", "kh"]) document.querySelector("#nc_" + l).value = "150";
      startCycle();
      const ort = (an) => {
        for (const x of [1, 14])
          for (const d of [0, 1, 2, 3]) {
            st.studio[x + "|" + d] = an;
            if (an) st.studioId[x + "|" + d] = id;
          }
        buildDays();
        return [namen(1), namen(14)];
      };
      const S = ort(true),
        H = ort(false);
      const gleich = (x, y) => JSON.stringify(x) === JSON.stringify(y);
      aus.studio = gleich(S[0], studioVor) && gleich(S[1], studioVor);
      aus.home = gleich(H[0], homeVor) && gleich(H[1], homeVor);
      aus.tausch = S[0][3].includes("Hackenschmidt-Kniebeuge") && H[0][3].includes(D.MAIN.pkb) && S[0][3].includes("Wadenheben");
      const alt = st.archive[st.archive.length - 1];
      const altN = Object.values(alt.data.log);
      aus.archiv = st.cycle === n + 1 && st.archive.length === archiv + 1 && JSON.stringify(altN.filter((L) => L.name).map((L) => [L.name, L.sets])).length >= log.length && altN.every((L) => L.name || !L.sets.some((z) => z.ok));
      st.studio = {};
      st.studioId = {};
      buildDays();
      flush();
      uebernimm(JSON.parse(localStorage.getItem(KEY)));
      aus.selbst = selfTest().errs;
      return aus;
    });
    ok(r.studio && r.tausch, "Studio: Getauschtes und Hinzugefügtes gilt ab Woche 1", JSON.stringify(r));
    ok(r.home, "Homegym: Plan wie am Ende des alten Zyklus, ab Woche 1", JSON.stringify(r));
    ok(r.archiv, "der alte Zyklus bleibt mit allen Sätzen und Namen im Archiv", JSON.stringify(r));
    ok(r.selbst.length === 0 && p.fehler.length === 0, "Selbsttest und Laufzeit ohne Befund", JSON.stringify([r.selbst.slice(0, 4), p.fehler]));
    await p.ctx.close();
  }

  teil("11 · Ganzkörper, Verschieben, Mehr-Menü");
  if (dran(11)) {
    const p = await oeffne(PORT, SICHERUNG);
    const r = await p.evaluate(() => {
      const aus = {};
      st.onboarded = true;
      ui.tab = "train";
      ui.w = 13;
      for (const k of Object.keys(st.log)) if (k.startsWith("13|")) delete st.log[k];
      delete st.wsplit[13];
      const lifte = (a) => daysFor(13)[a].slots.filter((s) => s.t && s.t !== "VAR").map((s) => s.lift + s.t).join(" ");
      [0, 1, 2].forEach((a) => {
        [true, false].forEach((stu) => {
          st.wmerge = { 13: a };
          st.studio["13|" + a] = stu ? true : false;
          // alte Reihenfolge ohne Hauptübungen darf diese nicht nach hinten schieben
          const ok_ = daysFor(13)[a].okey;
          st.order[ok_] = daysFor(13)[a].slots.filter((s) => !s.t && !s.fest).map((s) => s.id).reverse();
          aus[a + (stu ? "s" : "h")] = lifte(a) + "|" + daysFor(13)[a].slots.slice(0, 4).every((s) => s.t);
          delete st.order[ok_];
        });
      });
      st.wmerge = {};
      st.studio["13|0"] = false;
      st.order = {};
      ui.d = 0;
      render();
      aus.vorher = bloecke(0).map((b) => b.map((s) => s.id));
      return aus;
    });
    const erwartet = { 0: "kbTOP kbBO bdTOP bdBO|true", 1: "kbTOP kbBO pbdTOP pbdBO|true", 2: "khTOP khBO pbdTOP pbdBO|true" };
    ok([0, 1, 2].every((a) => r[a + "s"] === erwartet[a] && r[a + "h"] === erwartet[a]), "Ganzkörper: Kniebeuge/Kreuzheben, dann Bankdrücken – auch mit alter Reihenfolge", JSON.stringify(r));
    const cdp = await p.ctx.newCDPSession(p);
    const finger = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y == null ? [] : [{ x: 120, y }] });
    const bl = () => p.evaluate(() => bloecke(0).map((b) => b.map((s) => s.id)));
    const kopf = (id) =>
      p.evaluate((id) => {
        const e = document.querySelector(`[data-slot="${id}"]`).closest("section").querySelector(".exname");
        e.scrollIntoView({ block: "center" });
        const q = e.getBoundingClientRect();
        return Math.round(q.top + q.height / 2);
      }, id);
    const ziehe = async (id, weg, halten = 700) => {
      const y = await kopf(id);
      await p.waitForTimeout(100);
      await finger("touchStart", y);
      await p.waitForTimeout(halten);
      for (let i = 1; i <= 8; i++) {
        await finger("touchMove", y + (weg * i) / 8);
        await p.waitForTimeout(25);
      }
      const offen = await p.evaluate(() => !!document.querySelector("#ordnen"));
      await finger("touchEnd");
      await p.waitForTimeout(700);
      return offen;
    };
    const a = r.vorher,
      n = a.length;
    ok(await ziehe(a[2][0], 68), "gedrückt halten öffnet die Liste");
    const b = await bl();
    ok(JSON.stringify(b[3]) === JSON.stringify(a[2]) && JSON.stringify(b[2]) === JSON.stringify(a[3]) && b.length === n, "eine Stelle nach unten gezogen", JSON.stringify([a, b]));
    await ziehe(a[0][0], 68);
    const c = await bl();
    ok(JSON.stringify(c[1]) === JSON.stringify(a[0]) && a[0].length >= 2, "Topset nimmt seine Backoffs mit", JSON.stringify(c));
    ok(!(await ziehe(a[4][0], -120, 60)) && JSON.stringify(await bl()) === JSON.stringify(c), "kurzes Wischen verschiebt nichts");
    await ziehe(a[4][0], 0);
    const z = await p.evaluate(() => ({ menu: document.querySelector("#sheet").classList.contains("show"), liste: !!document.querySelector("#ordnen"), order: st.order.ok1.length === new Set(st.order.ok1).size && DAYS[0].slots.every((s) => st.order.ok1.includes(s.id)), laeuft: !!verschiebt }));
    ok(!z.menu && !z.liste && !z.laeuft && z.order && JSON.stringify(await bl()) === JSON.stringify(c), "loslassen ohne Bewegung ändert nichts und öffnet kein Menü", JSON.stringify(z));
    // Rand: letzte Übung bis ganz nach oben, Liste rollt mit
    const letzte = c[c.length - 1][0];
    const y = await kopf(letzte);
    await finger("touchStart", y);
    await p.waitForTimeout(700);
    await finger("touchMove", 60);
    await p.waitForTimeout(2500);
    await finger("touchEnd");
    await p.waitForTimeout(700);
    ok((await bl())[0][0] === letzte, "am oberen Rand rollt die Liste bis zur ersten Stelle", JSON.stringify(await bl()));
    const m = await p.evaluate(async () => {
      const aus = {},
        s = DAYS[0].slots.find((x) => !x.t && rx(x, ui.w).sets >= 2 && bloecke(0).some((b) => b.includes(x))),
        w = (ms) => new Promise((f) => setTimeout(f, ms)),
        tipp = (q) => document.querySelector("#sheet " + q).click();
      openMore(s.id);
      const vor = rx(s, 13).sets;
      tipp('[data-satz^="mehr|"]');
      aus.mehr = rx(s, 13).sets === vor + 1 && document.querySelector("#sheet .schritte b").textContent === String(vor + 1);
      tipp('[data-satz^="weniger|"]');
      aus.weniger = rx(s, 13).sets === vor;
      const waehl = (q, v) => {
        const e = document.querySelector("#sheet " + q);
        e.value = v;
        e.dispatchEvent(new Event("change", { bubbles: true }));
      };
      waehl("[data-pausesel]", "240");
      waehl("[data-priosel]", "1");
      aus.werte = slotPause(slotFor(0, s.id)) === 240 && prioOf(slotFor(0, s.id)) === 1;
      waehl("[data-pausesel]", "plan");
      aus.plan = st.cfg[s.id].ps === undefined;
      for (const [k, t] of [["swap", "Übung tauschen"], ["hint", "Hinweise"], ["opt", "Einstellungen"]]) {
        tipp(`[data-blatt^="${k}|"]`);
        aus[k] = document.querySelector("#sheet h3").textContent === t;
        await w(350);
        tipp('[data-blatt^="menu|"]');
        await w(350);
      }
      tipp('[data-blatt^="opt|"]');
      const i = bloecke(0).findIndex((b) => b.some((x) => x.id === s.id));
      tipp('[data-move="1"]');
      aus.pfeil = bloecke(0).findIndex((b) => b.some((x) => x.id === s.id)) === i + 1;
      closeSheet();
      flush();
      const id0 = JSON.stringify(bloecke(0).map((b) => b.map((x) => x.id)));
      uebernimm(JSON.parse(localStorage.getItem(KEY)));
      buildDays();
      aus.geladen = JSON.stringify(bloecke(0).map((b) => b.map((x) => x.id))) === id0;
      aus.selbst = selfTest().errs;
      return aus;
    });
    ok(Object.entries(m).every(([k, v]) => k === "selbst" || v === true) && m.selbst.length === 0, "Mehr-Menü: Sätze, Pause, Priorität, Unterseiten, Pfeile", JSON.stringify(m));
    ok(p.fehler.length === 0, "keine Laufzeitfehler", p.fehler.join(" | "));
    await p.ctx.close();
  }

  teil("12 · Hinzufügen, Tauschen nur heute, Pause, Aufwärmen im Studio");
  if (dran(12)) {
    const p = await oeffne(PORT, SICHERUNG);
    const r = await p.evaluate(() => {
      const aus = {},
        klick = (s) => document.querySelector(s).click(),
        w = 13;
      st.onboarded = true;
      if (!st.studios.length) st.studios.push({ id: "sA", name: "Studio A" });
      const id = st.studios[0].id;
      delete st.studios[0].s25;
      for (const k of Object.keys(st.log)) if (/^1[345]\|/.test(k)) delete st.log[k];
      for (const k of Object.keys(st.sess)) if (/^1[345]\|/.test(k)) delete st.sess[k];
      delete st.wsplit[w];
      st.wmerge[w] = 0;
      for (const x of [13, 14]) [0, 1].forEach((d) => ((st.studio[x + "|" + d] = true), (st.studioId[x + "|" + d] = id)));
      Object.assign(ui, { tab: "train", w, d: 0 });
      render();
      const namen = (x, d) => daysFor(x)[d].slots.map((s) => exName(s, x));
      // 1 Hinzufügen im Ganzkörper: sofort sichtbar, nur in dieser Woche, auch bei „nur Prio 1“
      st.prioWahl[w + "|0"] = 1;
      render();
      const SH = "Seitheben (Maschine)",
        spaeter = JSON.stringify([namen(14, 0), namen(14, 1)]);
      openAdd("Schulter seitlich");
      const such = document.querySelector("[data-suche]");
      such.value = "seith masch";
      such.dispatchEvent(new Event("input", { bubbles: true }));
      const treffer = [...document.querySelectorAll("#treffer [data-addpick]")];
      aus.suche = treffer.length > 0 && treffer.every((b) => /seith/i.test(b.dataset.addpick) && /masch/i.test(b.dataset.addpick)) && document.querySelector("#auswahl").hidden;
      treffer.find((b) => b.dataset.addpick === SH).click();
      const neu = DAYS[0].slots.find((s) => exName(s, w) === SH && s.nur === w);
      aus.dazu = !!neu && DAYS[0].slots.at(-1) === neu && !!document.querySelector(`#app section.ex[data-slot="${neu.id}"]`);
      aus.nurHeute = JSON.stringify([namen(14, 0), namen(14, 1)]) === spaeter;
      delete st.prioWahl[w + "|0"];
      // 2 Alle Übungen jeder Gruppe lassen sich im Ganzkörper hinzufügen
      const vorher = JSON.stringify(st.extra);
      aus.nicht = GROUPS.flatMap((g) => ortsListe(g, "Studio").map((e) => [g, e.n])).filter(([g, n]) => {
        addExercise(n, g);
        const da = DAYS[0].slots.some((s) => s.nur === w && exName(s, w) === n);
        st.extra = JSON.parse(vorher);
        buildDays();
        return !da;
      }).length;
      render();
      // 3 Hauptübung nur heute tauschen
      const kern = (x, d) => JSON.stringify(daysFor(x)[d].slots.filter((s) => s.t).map((s) => [s.id, exName(s, x), rx(s, x).kg]));
      const planW = kern(w, 0),
        plan14 = kern(14, 1),
        top = DAYS[0].slots[0].id;
      openMore(top);
      klick("#sheet [data-blatt^=swap]");
      const wahl = [...document.querySelectorAll("#auswahl [data-pick]")].map((b) => b.dataset.pick);
      aus.vorschlaege = /Hackenschmidt/.test(wahl.slice(0, 3).join()) && !wahl.includes("Bankdrücken (LH)");
      [...document.querySelectorAll("#auswahl [data-pick]")].find((b) => /Hackenschmidt/.test(b.dataset.pick)).click();
      const e = DAYS[0].slots[0];
      aus.ersatz = e.ersatz === top && !e.t && /Hackenschmidt/.test(exName(e, w)) && rx(e, w).sets >= 2 && prioOf(e) === 1 && DAYS[0].slots[1].lift === "bd" && !DAYS[0].slots.some((s) => s.t && s.lift === "kb");
      aus.naechste = kern(14, 1) === plan14;
      flush();
      uebernimm(JSON.parse(localStorage.getItem(KEY)));
      buildDays();
      render();
      aus.geladen = DAYS[0].slots[0].ersatz === top;
      aus.selbst = selfTest().errs;
      openMore(DAYS[0].slots[0].id);
      klick("#sheet [data-tauschweg]");
      aus.zurueck = kern(w, 0) === planW;
      // begonnen: kein Tausch mehr
      ensureLog(w, 0, top, 1).sets[0].ok = true;
      buildDays();
      applySwap(top, "Hackenschmidt-Kniebeuge (Maschine)");
      aus.begonnen = !Object.keys(st.tausch).some((k) => k === w + "|" + top);
      delete st.log[w + "|0|" + top];
      closeSheet();
      // 4 Assistenz nur heute
      const a = DAYS[0].slots.find((s) => !s.t && !s.nur),
        alt = exName(a, w);
      openSwap(a.id);
      klick('#sheet [data-swapheute="1"]');
      const n = [...document.querySelectorAll("#auswahl [data-pick]")].map((b) => b.dataset.pick).find((x) => x !== alt);
      applySwap(a.id, n);
      const pt = planTag(a.id);
      aus.assistenz = exName(slotFor(0, a.id), w) === n && !namen(14, pt).includes(n) === !daysFor(14)[pt].slots.some((s) => s.id === a.id && exName(s, 14) === n);
      aus.assistenz = aus.assistenz && daysFor(14)[pt].slots.filter((s) => s.id === a.id).every((s) => exName(s, 14) !== n);
      // 5 Aufwärmen
      const kg = (z, o) => warmups(z, o).map((x) => x[0]).join(" ");
      aus.auf = [kg(152.5, id), kg(150, id), kg(105, id), kg(110, id), kg(122.5, id), kg(185, id)];
      const paare = [20, 15, 10, 5, 2.5, 1.25];
      aus.scheiben = [...Array(60)].every((_, i) => {
        const l = warmups(70 + i * 2.5, id).map((x) => x[0]);
        return l[0] === 60 && l.every((x, k) => x < 70 + i * 2.5 && (!k || paare.includes((x - l[k - 1]) / 2)));
      });
      aus.daheim = kg(152.5, "home");
      st.studios[0].s25 = true;
      aus.mit25 = kg(152.5, id) === aus.daheim;
      delete st.studios[0].s25;
      closeSheet();
      return aus;
    }).catch((e) => ({ err: e.stack, selbst: [] }));
    const roh = JSON.stringify(r);
    ok(r.suche && r.dazu && r.nurHeute, "Ganzkörper: Seitheben gesucht, hinzugefügt, sofort zu sehen, nur diese Woche", roh);
    ok(r.nicht === 0, "Ganzkörper: jede Übung aller Muskelgruppen lässt sich hinzufügen", roh);
    ok(r.vorschlaege && r.ersatz && r.naechste && r.geladen, "Hauptübung nur heute getauscht, nächste Woche wieder im Plan", roh);
    ok(r.zurueck && r.begonnen, "zurück zum Plan rechnet wie zuvor; begonnene Hauptübung bleibt", roh);
    ok(r.assistenz, "Assistenz nur heute getauscht", roh);
    ok(r.scheiben && r.auf[0] === "60 100 140" && r.mit25 && /120/.test(r.daheim), `Aufwärmen im Studio ohne 25er: ${r.auf && r.auf.join(" | ")}`, roh);
    // Pause: 10 min Training, 20 min Pause, 5 min Training = 15 min
    await p.evaluate(() => {
      st.sess["13|0"] = { s: new Date().toISOString(), e: null };
      render();
    });
    const uhr = () => p.evaluate(() => Math.round(sessDauer(st.sess["13|0"]) / 60000));
    const tipp = () => p.evaluate(() => document.querySelector('[data-sess="pause"]').click());
    await p.clock.runFor(6e5);
    const z = [await uhr()];
    await tipp();
    await p.clock.fastForward(12e5);
    z.push(await uhr(), await p.evaluate(() => document.querySelector(".runhead .clock").textContent));
    await tipp();
    await p.clock.runFor(3e5);
    z.push(await uhr());
    const lage = await p.evaluate(() => {
      const h = document.querySelector(".runhead"),
        k = [...h.children].filter((x) => x.matches("b,button")).map((x) => x.getBoundingClientRect());
      return { zeile: Math.max(...k.map((x) => x.top)) < Math.min(...k.map((x) => x.bottom)), rand: Math.max(...k.map((x) => x.right)) <= innerWidth };
    });
    await tipp();
    await p.clock.fastForward(6e5);
    const ende = await p.evaluate(() => {
      finishSession(13, 0);
      const s = st.sess["13|0"];
      return [Math.round(sessDauer(s) / 60000), Math.round((s.p || 0) / 60000), "ps" in s];
    }).catch((e) => e.message);
    ok(JSON.stringify(z) === '[10,10,"10:00",15]' && lage.zeile && lage.rand, "Pause hält die Uhr an, danach läuft sie weiter; Kopf bleibt einzeilig", JSON.stringify([z, lage]));
    ok(JSON.stringify(ende) === "[15,30,false]", "in der Pause beendet: Pause zählt nicht zur Trainingszeit", JSON.stringify(ende));
    // Reste aus der Version davor: beim Ganzkörper hinzugefügt, nie zu sehen gewesen
    const reste = await p.evaluate(() => {
      const s = JSON.parse(JSON.stringify(st));
      return [JSON.stringify(normalize(s)) === JSON.stringify(normalize(normalize(s))), selfTest().errs];
    });
    ok(reste[0] && r.selbst.length + reste[1].length === 0 && p.fehler.length === 0, "Umwandlung stabil, Selbsttest und Laufzeit ohne Befund", JSON.stringify([reste, r.selbst.slice(0, 4), p.fehler]));
    await p.ctx.close();
  }

  teil("10 · Startbildschirm und Wegschieben der Blätter");
  if (dran(10)) {
    const p = await oeffne(PORT, SICHERUNG);
    ok(await p.evaluate(() => !document.body.classList.contains("startet") && getComputedStyle(document.querySelector("#app")).visibility === "visible"), "nach dem Start ist die App sichtbar");
    const bewegt = [...fs.readFileSync(path.join(neuOrdner, "index.html"), "utf8").matchAll(/@keyframes (letterIn|ruleIn|splashOut)\{ to\{([^}]*)\}/g)].map((m) => m[2]);
    ok(bewegt.length === 3 && bewegt.every((x) => !/width|height|margin|top|left/.test(x)), "Startanimation bewegt nur Lage und Deckkraft", bewegt.join(" | "));
    const cdp = await p.ctx.newCDPSession(p);
    const finger = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y == null ? [] : [{ x: 200, y }] });
    const lage = () =>
      p.evaluate(() => {
        const s = document.querySelector("#sheet"),
          r = s.getBoundingClientRect();
        return { oben: Math.round(r.top), hoehe: Math.round(r.height), grund: +getComputedStyle(document.querySelector("#sheetbg")).opacity, auf: s.classList.contains("show"), seite: scrollY };
      });
    const ziehe = async (weg, warte, schritte = 8) => {
      await p.evaluate(() => {
        st.onboarded = true;
        ui.tab = "train";
        ui.w = 12;
        ui.d = 0;
        render();
        scrollTo(0, 300);
        openMore(DAYS[0].slots.find((s) => !s.t).id); // hohes Blatt
      });
      await p.waitForTimeout(600);
      const a = await lage();
      await finger("touchStart", a.oben + 20);
      for (let i = 1; i <= schritte; i++) {
        await finger("touchMove", a.oben + 20 + (i * weg) / schritte);
        await p.waitForTimeout(warte);
      }
      const b = await lage();
      await finger("touchEnd");
      const hoehen = [];
      for (let i = 0; i < 6; i++) hoehen.push((await lage()).hoehe), await p.waitForTimeout(40);
      await p.waitForTimeout(400);
      return { a, b, hoehen, c: await lage() };
    };
    const zu = await ziehe(200, 30),
      zurueck = await ziehe(60, 60),
      schwung = await ziehe(90, 1, 3);
    ok(zu.b.oben - zu.a.oben === 200 && zu.b.grund < 0.8 && !zu.c.auf && zu.c.grund === 0 && zu.c.oben >= 852, "Blatt folgt dem Finger, der Hintergrund wird mit heller, Loslassen schließt", JSON.stringify(zu));
    ok(zu.hoehen.every((h) => h === zu.a.hoehe), "Blatt behält beim Wegfahren seine Höhe", zu.hoehen.join(","));
    ok(zurueck.c.auf && zurueck.c.oben === zurueck.a.oben && zurueck.c.grund === 1, "nur kurz gezogen: Blatt kehrt zurück", JSON.stringify(zurueck));
    ok(!schwung.c.auf, "kurzer Schwung nach unten schließt", JSON.stringify(schwung));
    ok([zu, zurueck, schwung].every((x) => x.c.seite === x.a.seite), "die Seite dahinter rollt nicht mit");
    ok(p.fehler.length === 0, "keine Laufzeitfehler", p.fehler.join("; "));
    await p.ctx.close();
  }

  console.log(`\n${zahl} Prüfungen · ${befunde.length} Befunde`);
  await browser.close();
  server.forEach((s) => s.close());
  process.exit(befunde.length ? 1 : 0);
})();
