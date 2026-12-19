/* ==========================================================================
   AUTOMATISCHE SICHERUNG UND ABGLEICH ZWISCHEN GERÄTEN
   · Automatische Sicherung: Kopien des Zustands im eigenen Speicher der App (nach jedem Training, einmal täglich,
     vor dem Wiederherstellen und bevor ein Abgleich etwas überschreibt). Die letzten AUTO_MAX bleiben.
   · Abgleich: Der Zustand liegt als Datei kraftwerk.json in einem privaten GitHub-Repository. Zugangsschlüssel und
     Repository stehen in einem eigenen Speicherschlüssel – nie in st, also auch nie in exportierten Sicherungen.
     Ohne Internet (Keller) merkt sich die App, dass etwas offen ist, und gleicht ab, sobald wieder Netz da ist.
     Zusammengeführt wird pro Eintrag gegen den zuletzt gemeinsamen Stand (Basis): Was nur auf einer Seite geändert
     wurde, wird übernommen; ändern beide Seiten denselben Eintrag verschieden, gewinnt dieses Gerät.
   ========================================================================== */
const KEY_AUTO = "kraftwerk.v1.auto"; // Liste automatischer Sicherungen
const KEY_SYNC = "kraftwerk.abgleich"; // { repo, token } – nur auf diesem Gerät
const KEY_BASIS = "kraftwerk.abgleich.basis"; // zuletzt abgeglichener Stand (Text)
const KEY_SYNCINFO = "kraftwerk.abgleich.info"; // { zuletzt, geholt, fehler, offen }
const AUTO_MAX = 10;
const SYNC_DATEI = "kraftwerk.json";

/* ---------- Automatische Sicherung ---------- */
function autoListe() {
  try {
    const l = JSON.parse(localStorage.getItem(KEY_AUTO) || "[]");
    return Array.isArray(l) ? l : [];
  } catch (e) {
    return [];
  }
}
/** Legt eine Kopie des aktuellen Zustands ab. Bei vollem Speicher fallen die ältesten Kopien zuerst weg. */
function autoSicherung(grund) {
  let l = autoListe();
  const daten = JSON.stringify(st);
  if (l[0] && l[0].daten === daten) return false; // nichts geändert seit der letzten Kopie
  l.unshift({ t: new Date().toISOString(), grund, daten });
  l = l.slice(0, AUTO_MAX);
  while (l.length) {
    try {
      localStorage.setItem(KEY_AUTO, JSON.stringify(l));
      return true;
    } catch (e) {
      l.pop();
    }
  }
  return false;
}
/** Einmal am Tag beim Öffnen eine Kopie. */
function autoSicherungTaeglich() {
  const l = autoListe();
  if (!st.onboarded || (l[0] && Date.now() - new Date(l[0].t) < 20 * 36e5)) return;
  autoSicherung("Tägliche Sicherung");
}
function autoKurz(daten) {
  try {
    const d = JSON.parse(daten);
    const n = Object.keys(d.sess || {}).length;
    return `${n} ${n === 1 ? "Einheit" : "Einheiten"} · Zyklus ${d.cycle || 1}`;
  } catch (e) {
    return "nicht lesbar";
  }
}
function secAutoSicherung() {
  const l = autoListe();
  const zeit = (t) => new Date(t).toLocaleString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return `<div class="sec"><h3>Automatische Sicherung</h3><p class="lead">Nach jedem Training und einmal am Tag legt die App selbst eine Kopie an – die letzten ${AUTO_MAX} bleiben. Sie schützt vor Fehlern und versehentlichem Löschen, nicht vor dem Verlust des Geräts. Dafür ist der Abgleich da.</p>
   ${
     l.length
       ? l.map((x, i) => `<div class="row"><div class="l">${esc(zeit(x.t))}<small>${esc(x.grund)} · ${esc(autoKurz(x.daten))}</small></div><button class="chip" data-autozurueck="${i}">Zurückholen</button></div>`).join("")
       : `<p class="lead small">Noch keine – die erste entsteht nach dem nächsten Training.</p>`
   }</div>`;
}
async function autoZurueck(i) {
  const x = autoListe()[i];
  if (!x) return;
  const zeit = new Date(x.t).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  if (!(await ask(`Stand vom ${zeit} zurückholen? Der jetzige Stand wird vorher selbst gesichert.`))) return;
  autoSicherung("Vor dem Zurückholen");
  if (!importiere(x.daten)) return toast("Diese Sicherung ist nicht lesbar");
  buildDays();
  ui.w = currentWeek();
  pickDay();
  render();
  toast("Stand vom " + zeit + " ist zurück");
  abgleichPlanen(1000);
}

/* ---------- Abgleich: Hilfen ---------- */
/** JSON mit sortierten Schlüsseln – zwei gleiche Stände ergeben denselben Text, egal in welcher Reihenfolge. */
function festJSON(x) {
  if (x === undefined) return "undefined";
  if (x === null || typeof x !== "object") return JSON.stringify(x);
  if (Array.isArray(x)) return "[" + x.map(festJSON).join(",") + "]";
  return "{" + Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => JSON.stringify(k) + ":" + festJSON(x[k])).join(",") + "}";
}
const gleichJ = (a, b) => festJSON(a) === festJSON(b);
const istObjekt = (x) => x && typeof x === "object" && !Array.isArray(x);
/**
 * Dreiwege-Zusammenführung: b = gemeinsamer Stand, l = dieses Gerät, r = anderes Gerät.
 * Geändert ist, was nicht mehr wie in b ist. Nur auf einer Seite geändert → diese Seite; beide gleich → egal;
 * beide verschieden geändert → in Objekten eine Ebene tiefer weiter, sonst gewinnt l.
 */
function zusammenfuehren(b, l, r) {
  if (gleichJ(l, r)) return l;
  if (gleichJ(l, b)) return r;
  if (gleichJ(r, b)) return l;
  if (istObjekt(l) && istObjekt(r)) {
    const bb = istObjekt(b) ? b : {},
      m = {};
    for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
      const v = zusammenfuehren(bb[k], l[k], r[k]);
      if (v !== undefined) m[k] = v;
    }
    return m;
  }
  return l;
}
function syncDaten() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY_SYNC) || "null");
    return c && c.repo && c.token ? c : null;
  } catch (e) {
    return null;
  }
}
function syncInfo() {
  try {
    return JSON.parse(localStorage.getItem(KEY_SYNCINFO) || "{}") || {};
  } catch (e) {
    return {};
  }
}
function setzeSyncInfo(neu) {
  try {
    localStorage.setItem(KEY_SYNCINFO, JSON.stringify({ ...syncInfo(), ...neu }));
  } catch (e) {}
}
function base64Text(text) {
  const b = new TextEncoder().encode(text);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
const geraet = () => (/iPad/.test(navigator.userAgent) ? "iPad" : /iPhone/.test(navigator.userAgent) ? "iPhone" : "Browser");

/* ---------- Abgleich: GitHub ---------- */
// Gelesen wird über die GraphQL-Schnittstelle (POST): Service-Worker älterer Versionen speichern GET-Anfragen
// zwischen und könnten sonst einen alten Stand liefern.
async function ghFrage(c, query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    cache: "no-store",
    headers: { Authorization: "Bearer " + c.token, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (res.status === 401) throw new Error("Zugangsschlüssel ungültig oder abgelaufen");
  if (!res.ok) throw new Error("GitHub antwortet mit Fehler " + res.status);
  const j = await res.json();
  if (j.errors && j.errors.length) throw new Error(j.errors[0].message || "GitHub-Fehler");
  return j.data;
}
const repoTeile = (c) => {
  const [owner, name] = c.repo.split("/");
  return { owner, name };
};
async function ghRepoPruefen(c) {
  const d = await ghFrage(c, "query($owner:String!,$name:String!){repository(owner:$owner,name:$name){isPrivate viewerPermission}}", repoTeile(c));
  if (!d.repository) throw new Error("Repository nicht gefunden – Name richtig und Schlüssel dafür freigegeben?");
  if (!d.repository.isPrivate) throw new Error("Das Repository ist öffentlich. Bitte ein privates nehmen – deine Trainingsdaten gehören nicht ins Netz.");
  if (!["WRITE", "MAINTAIN", "ADMIN"].includes(d.repository.viewerPermission)) throw new Error("Der Schlüssel darf in diesem Repository nicht schreiben");
}
async function ghHole(c) {
  const d = await ghFrage(
    c,
    `query($owner:String!,$name:String!,$expr:String!){repository(owner:$owner,name:$name){object(expression:$expr){... on Blob{oid text isTruncated}}}}`,
    { ...repoTeile(c), expr: "HEAD:" + SYNC_DATEI },
  );
  if (!d.repository) throw new Error("Repository nicht gefunden");
  const o = d.repository.object;
  if (!o) return null;
  if (o.isTruncated || o.text == null) throw new Error("Datei auf GitHub zu groß oder beschädigt");
  return { sha: o.oid, text: o.text };
}
async function ghSchreibe(c, text, sha) {
  const zeit = new Date().toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const res = await fetch(`https://api.github.com/repos/${c.repo}/contents/${SYNC_DATEI}`, {
    method: "PUT",
    cache: "no-store",
    headers: { Authorization: "Bearer " + c.token, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
    body: JSON.stringify({ message: `Abgleich · ${geraet()} · ${zeit} · Version ${APPVER}`, content: base64Text(text), ...(sha ? { sha } : {}) }),
  });
  if (res.status === 409 || res.status === 422) return "konflikt"; // inzwischen hat ein anderes Gerät geschrieben
  if (res.status === 401) throw new Error("Zugangsschlüssel ungültig oder abgelaufen");
  if (!res.ok) throw new Error("Hochladen fehlgeschlagen (" + res.status + ")");
  return "ok";
}

/* ---------- Abgleich: Ablauf ---------- */
let syncLaeuft = null,
  syncT = null;
/** Abgleich in ms Millisekunden anstoßen (mehrere Anstöße fallen zusammen). */
function abgleichPlanen(ms) {
  if (!syncDaten()) return;
  clearTimeout(syncT);
  syncT = setTimeout(() => abgleichen(), ms);
}
/** Gleicht ab. frage(text) entscheidet beim allerersten Abgleich, ob ein Stand von GitHub übernommen wird. */
function abgleichen(opt = {}) {
  if (!syncDaten()) return Promise.resolve("aus");
  if (syncLaeuft) return syncLaeuft.then(() => abgleichen(opt));
  syncLaeuft = abgleichSchritt(opt)
    .catch((e) => {
      const offline = !navigator.onLine || e instanceof TypeError; // fetch scheitert ohne Netz mit TypeError
      setzeSyncInfo({ offen: true, fehler: offline ? null : String(e.message || e), offline });
      return offline ? "offline" : "fehler";
    })
    .finally(() => {
      syncLaeuft = null;
      if (ui.tab === "set" && ui.sgPage === "Daten & Abgleich" && !document.querySelector("#app input:focus")) render();
    });
  return syncLaeuft;
}
async function abgleichSchritt(opt, versuch = 0) {
  const c = syncDaten();
  flush(true);
  const fern = await ghHole(c);
  const lokal = JSON.parse(JSON.stringify(st));
  let basisText = null;
  try {
    basisText = localStorage.getItem(KEY_BASIS);
  } catch (e) {}
  let ziel,
    geholt = false;
  if (!fern) ziel = lokal;
  else {
    const r = JSON.parse(fern.text);
    if ((r.schema || 1) > SCHEMA) throw new Error("Auf dem anderen Gerät läuft eine neuere Version – bitte diese App neu laden");
    const rn = normalize(r);
    if (!basisText) {
      // Erster Abgleich auf diesem Gerät: Ist hier noch nichts trainiert, wird der Stand von GitHub übernommen.
      const hierLeer = !Object.keys(st.sess).length;
      const nimm = hierLeer || (opt.frage ? await opt.frage(rn) : false);
      ziel = nimm ? rn : zusammenfuehren({}, lokal, rn);
    } else {
      const b = normalize(JSON.parse(basisText));
      ziel = zusammenfuehren(b, lokal, rn);
    }
    if (!gleichJ(ziel, lokal)) {
      // Etwas kommt vom anderen Gerät: vorher sichern, dann übernehmen
      autoSicherung("Vor dem Abgleich");
      st = normalize(ziel);
      setzePlanLaenge();
      ziel = JSON.parse(JSON.stringify(st));
      flush(true);
      buildDays();
      geholt = true;
      if (!document.querySelector("#sheet.show")) render();
    }
  }
  const text = JSON.stringify(ziel);
  if (!fern || !gleichJ(ziel, JSON.parse(fern.text))) {
    const r = await ghSchreibe(c, text, fern && fern.sha);
    if (r === "konflikt") {
      if (versuch >= 2) throw new Error("Abgleich kollidiert mehrfach – später erneut versuchen");
      return abgleichSchritt(opt, versuch + 1);
    }
  }
  try {
    localStorage.setItem(KEY_BASIS, text);
  } catch (e) {}
  setzeSyncInfo({ zuletzt: new Date().toISOString(), offen: false, fehler: null, offline: false, geholt: geholt ? new Date().toISOString() : syncInfo().geholt || null });
  return geholt ? "geholt" : "ok";
}
/** Merkt sich nach jedem Speichern, dass etwas offen ist, und gleicht nach einer Weile ab. */
function nachSpeichern() {
  if (!syncDaten()) return;
  setzeSyncInfo({ offen: true });
  abgleichPlanen(20000);
}

/* ---------- Abgleich: Einstellungen ---------- */
function syncZeile() {
  const c = syncDaten(),
    i = syncInfo();
  if (!c) return "Alle Daten bleiben auf diesem Gerät.";
  if (i.fehler) return "Abgleich: Problem – siehe Daten & Abgleich";
  if (i.offen && i.offline) return "Abgleich wartet auf Internet";
  return i.zuletzt ? "Abgleich mit GitHub · zuletzt " + new Date(i.zuletzt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : "Abgleich mit GitHub eingerichtet";
}
function secAbgleich() {
  const c = syncDaten(),
    i = syncInfo();
  if (!c)
    return `<div class="sec form"><h3>Abgleich iPhone ↔ iPad</h3><p class="lead">Dein Stand wird in einem privaten GitHub-Repository abgelegt. Jedes Gerät mit demselben Zugang holt ihn sich beim Öffnen. Ohne Internet trainierst du ganz normal – abgeglichen wird, sobald wieder Netz da ist. Jeder Abgleich ist dort zugleich eine Sicherung mit Verlauf.</p>
   <div class="frow"><span>Repository<small>privat, z. B. name/kraftwerk-daten</small></span><input id="syncRepo" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="name/kraftwerk-daten" style="text-align:left"></div>
   <div class="frow"><span>Zugangsschlüssel<small>GitHub-Token, nur „Contents“</small></span><input id="syncToken" type="password" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="github_pat_…" style="text-align:left"></div>
   <button class="btn gold" data-act="syncan">Verbinden</button>
   <p class="lead small" style="margin-top:8px">Der Schlüssel bleibt auf diesem Gerät und steht in keiner exportierten Sicherung.</p></div>`;
  const zeit = (t) => (t ? new Date(t).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "noch nie");
  const status = i.fehler
    ? `<div class="info down">${esc(i.fehler)}</div>`
    : i.offen && i.offline
      ? `<div class="info">Ohne Internet – Änderungen werden hochgeladen, sobald wieder Netz da ist.</div>`
      : i.offen
        ? `<div class="info">Änderungen werden gleich hochgeladen.</div>`
        : `<div class="info up">Alles abgeglichen.</div>`;
  return `<div class="sec"><h3>Abgleich iPhone ↔ iPad</h3>
   <div class="row"><div class="l">${esc(c.repo)}<small>zuletzt abgeglichen: ${zeit(i.zuletzt)}${i.geholt ? " · zuletzt etwas geholt: " + zeit(i.geholt) : ""}</small></div></div>
   ${status}
   <button class="btn gold" data-act="syncjetzt">Jetzt abgleichen</button>
   <button class="btn" data-act="syncaus">Abgleich auf diesem Gerät beenden</button></div>`;
}
