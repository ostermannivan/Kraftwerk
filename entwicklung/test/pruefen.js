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

let zahl = 0;
const befunde = [];
const ok = (b, text, mehr) => {
  zahl++;
  console.log((b ? "  ✓ " : "  ✗ ") + text + (b || !mehr ? "" : " – " + String(mehr).slice(0, 400)));
  if (!b) befunde.push(text);
};
const teil = (t) => console.log("\n" + t);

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
  const server = [bereitstellen(neuOrdner, 8131), bereitstellen(altOrdner, 8132)];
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
      const v = [];
      for (const t of ["over", "ex", "hist", "vol"]) {
        ui.tab = "rec";
        ui.ptab = t;
        render();
        v.push(document.querySelector("#app").textContent); // Inhalt, unabhängig von der Gestaltung (z. B. Großbuchstaben per CSS)
      }
      ui.tab = "train";
      render();
      return { o, v };
    });

  teil("1 · Mit deiner Sicherung gegen die zuletzt hochgeladene Version");
  if (!SICHERUNG || !alt) console.log("  – übersprungen (keine Sicherung angegeben oder keine Vorversion in git)");
  else {
    const pa = await oeffne(8132, SICHERUNG),
      pn = await oeffne(8131, SICHERUNG);
    const a = await abzug(pa),
      b = await abzug(pn);
    const anders = Object.keys(a.o).filter((k) => JSON.stringify(a.o[k]) !== JSON.stringify(b.o[k]));
    ok(anders.length === 0, `alle ${Object.keys(a.o).length} Vorgaben und Vorschläge unverändert`, anders.slice(0, 4).join(" | "));
    ok(a.v.every((x, i) => x === b.v[i]), "Fortschritt (Übersicht, Übungen, Verlauf, Volumen) unverändert");
    const s = await pn.evaluate(() => selfTest());
    ok(s.errs.length === 0, `Selbsttest mit deiner Sicherung: ${s.n} Prüfungen`, s.errs.slice(0, 4).join("; "));
    ok(pn.fehler.length === 0, "keine Laufzeitfehler", pn.fehler.join("; "));
    await pa.ctx.close();
    await pn.ctx.close();
  }

  teil("2 · Einstellungen");
  {
    const p = await oeffne(8131, SICHERUNG);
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
  {
    const p = await oeffne(8131, SICHERUNG);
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
  {
    const gh = falschesGitHub();
    const ip = await oeffne(8131, SICHERUNG, { github: gh, ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" });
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

    const ipad = await oeffne(8131, null, { github: gh, ua: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)" });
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
  {
    const sw = fs.readFileSync(path.join(neuOrdner, "sw.js"), "utf8");
    ok(/origin !== self\.location\.origin/.test(sw), "fremde Seiten (GitHub) werden nie zwischengespeichert");
    const ver = fs.readFileSync(path.join(neuOrdner, "index.html"), "utf8").match(/APPVER = "([^"]+)"/)[1];
    ok(sw.includes(`"kraftwerk-${ver}"`), "Cache-Name passt zur Version " + ver);
  }

  teil("6 · Hauptort und Rangliste der Studios");
  {
    const p = await oeffne(8131, SICHERUNG);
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

  console.log(`\n${zahl} Prüfungen · ${befunde.length} Befunde`);
  await browser.close();
  server.forEach((s) => s.close());
  process.exit(befunde.length ? 1 : 0);
})();
