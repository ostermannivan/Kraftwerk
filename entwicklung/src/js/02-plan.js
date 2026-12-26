/* ---------- Prozent vom 1RM je Wiederholungszahl (1–12) und RIR (0–6, halbe Schritte) ---------- */
// prettier-ignore
const S = [100,97.8,95.5,93.9,92.2,90.7,89.2,87.8,86.3,85.0,83.7,82.4,81.1,79.9,78.6,77.4,76.2,75.1,73.9,72.3,70.7,69.4,68.0,66.7,65.3,64.0,62.6,61.3,59.9,58.6,57.2,55.9,54.5,53.2,51.8];

/* ---------- 15 Wochen: 3 Blöcke je Einstieg, Aufbau, Steigerung, Peak, Deload ---------- */
// Je Block: Wiederholungen Topset (..t), Backoff (..b), Backoff-Sätze (..s) für Kniebeuge kb, Bank bd, Kreuzheben kh, pausierte Bank pb;
// kbo = optionaler zusätzlicher Backoff-Satz Kniebeuge; bdhr/bdhs = schwerer Satz Bank nach dem Topset (Wiederholungen/Sätze, optional);
// pkr/pks = pausierte Kniebeuge (Wiederholungen/Sätze); rg/ri = Wiederholungsbereich Grund-/Isolationsübungen
// prettier-ignore
const BLK = {
 1:{kbt:6,kbb:6,kbs:2,kbo:0,bdt:5,bdb:6,bds:2,bdhr:3,bdhs:1,kht:6,khb:6,khs:1,pbt:4,pbb:5,pbs:1,pkr:5,pks:3,rg:"8–10",ri:"10"},
 2:{kbt:5,kbb:5,kbs:2,kbo:1,bdt:4,bdb:5,bds:2,bdhr:2,bdhs:1,kht:4,khb:4,khs:1,pbt:3,pbb:4,pbs:1,pkr:5,pks:3,rg:"6–8",ri:"8–10"},
 3:{kbt:4,kbb:4,kbs:2,kbo:1,bdt:3,bdb:4,bds:2,bdhr:2,bdhs:1,kht:3,khb:4,khs:1,pbt:2,pbb:3,pbs:1,pkr:4,pks:3,rg:"5–7",ri:"8"}};
// Je Woche: Block, Phase, RIR Topset, Backoff-Anteil vom e1RM, RIR Variante (letzter Satz), RIR Assistenz.
// Die Reserve ist zugleich die Laststufe. Angezeigt und eingetragen wird höchstens RIR_MAX – mehr lässt sich nicht
// verlässlich schätzen. Stufen darüber (Deload, Wiedereinstieg, schwache Tagesform) heißen „RIR 3 oder mehr“: bewusst leichter.
const RIR_MAX = 3;
// prettier-ignore
const WK = [
 [1,"Einstieg",3,.70,2,3],[1,"Aufbau",2.5,.72,2,2],[1,"Steigerung",2,.74,2,2],[1,"Peak",1,.76,1.5,1],[1,"Deload",4,.65,4,4],
 [2,"Einstieg",3,.74,2,3],[2,"Aufbau",2.5,.76,2,2],[2,"Steigerung",2,.78,1.5,2],[2,"Peak",1,.80,1,1],[2,"Deload",4,.65,4,4],
 [3,"Einstieg",3,.75,2,3],[3,"Aufbau",2.5,.77,2,2],[3,"Steigerung",2,.79,1.5,1],[3,"Peak",1,.81,1.5,1],[3,"Deload",4,.65,4,4]];
// Topset: 3 · 2,5 · 2 · 1. Variante (pausierte Kniebeuge, 3 × 5 · 3 × 5 · 3 × 4): Der erste Satz liegt nie über RIR 3,
// der letzte deshalb bei höchstens 2; Einstieg und Aufbau sind gleich, danach fällt die Reserve bis zur Peak-Woche.
// Bis 12.26.2 startete jeder Block bei RIR 4 (Topset 4 · 3 · 2 · 1). Wochen, die so schon trainiert wurden, behalten
// diese Vorgaben (st.rirAlt) – je Planzeile: RIR Topset, RIR Variante.
// prettier-ignore
const RIR_ALT = [[4,4],[3,3],[2,2.5],[1,2],[4,4], [4,4],[3,3],[2,2],[1,1],[4,4], [4,4],[3,3],[2,2],[1,1.5],[4,4]];
// Übergang im 1. Zyklus (umgestellt nach Woche 6): schon trainierte Wochen behalten ihre damalige Vorgabe
// (pks = Sätze, pkr = Wiederholungen, vr = RIR) – sonst gälten sie nachträglich als unvollständig.
// Kreuzheben (kht/khb) lief in Block 1 des 1. Zyklus noch mit 5 Wiederholungen, das OK2-Topset (pbt) mit einer weniger,
// der Backoff in Woche 6 noch mit 72 % (seit 11.26.11 wie Rise'n'Grind: Block 2 ab 74 %, Block 3 ab 75 %).
const UEBERGANG = {
  1: {
    1: { pks: 2, kht: 5, khb: 5, pbt: 3 },
    2: { pks: 2, kht: 5, khb: 5, pbt: 3 },
    3: { pks: 2, vr: 2, kht: 5, khb: 5, pbt: 3 },
    4: { pks: 2, kht: 5, khb: 5, pbt: 3 },
    5: { pks: 2, kht: 5, khb: 5, pbt: 3 },
    6: { pks: 2, pkr: 4, vr: 3, pbt: 2, bo: 0.72 },
  },
};
let NW = WK.length; // Planlänge in Wochen – länger, wenn nach einer Pause ein Block neu gestartet wurde

/* ---------- Trainingstage ---------- */
const M_ = (id, art, g, lift, t_, p) => ({ id, art, g, ex: D.MAIN[lift], p, t: t_, lift });
const BASE_DAYS = [
  {
    id: "ok1",
    name: "Bank",
    tag: "OK1",
    main: [
      M_("ok1t", "Topset", "Brust", "bd", "TOP", "3–4 min"),
      // optional wie in der Vorlage: ein schwerer Satz (3 bzw. 2 Wdh.) bei Backoff-Anteil + 10 Prozentpunkte
      { ...M_("ok1h", "Schwerer Satz", "Brust", "bd", "BO", "3 min"), opt: true, rk: "bdh", plus: 0.1 },
      M_("ok1b", "Backoff", "Brust", "bd", "BO", "3 min"),
    ],
    mix: D.OK1_MIX,
    push: D.PUSH1,
    studio: D.OK1_ST,
  },
  {
    id: "uk1",
    name: "Beuge",
    tag: "UK1",
    main: [M_("uk1t", "Topset", "Quadrizeps", "kb", "TOP", "3–4 min"), M_("uk1b", "Backoff", "Quadrizeps", "kb", "BO", "3 min")],
    mix: D.UK1,
    studio: D.UK1_ST,
  },
  {
    id: "ok2",
    name: "P-Bank",
    tag: "OK2",
    main: [M_("ok2t", "Topset", "Brust", "pbd", "TOP", "3–4 min"), M_("ok2b", "Backoff", "Brust", "pbd", "BO", "3 min")],
    mix: D.OK2_MIX,
    push: D.PUSH2,
    studio: D.OK2_ST,
  },
  {
    id: "uk2",
    name: "Kreuz",
    tag: "UK2",
    optional: true,
    main: [
      M_("uk2t", "Topset", "Gesäß", "kh", "TOP", "3–4 min"),
      M_("uk2b", "Backoff", "Gesäß", "kh", "BO", "3 min"),
      M_("uk2v", "Variante", "Quadrizeps", "pkb", "VAR", "3 min"),
    ],
    mix: D.UK2,
    studio: D.UK2_ST,
  },
  { id: "pul", name: "Pull", tag: "PULL", pull: true, main: [], mix: D.PULL },
];
const TAGS = ["OK1", "UK1", "OK2", "UK2", "PULL"];
const LIFTDAY = { bd: [0, "ok1t"], kb: [1, "uk1t"], kh: [3, "uk2t"], pbd: [2, "ok2t"], pkb: [3, "uk2v"] };

/* ---------- Feste Listen ---------- */
const FORM = [
  ["platt", "kaum geschlafen, erschöpft."],
  ["müde", "schlecht geschlafen oder ein zäher Tag."],
  ["normal", "ganz okay, nichts Besonderes."],
  ["gut", "ausgeruht und motiviert."],
  ["top", "bestens erholt, voller Energie."],
];
const FBQ = [
  [
    "Ermüdung am Blockende",
    [
      ["kaum", 1],
      ["fordernd, aber gut", 0],
      ["am Limit", -1],
      ["überfordert", -2],
    ],
  ],
  [
    "RIR-Ziele",
    [
      ["zu leicht", 1],
      ["passend", 0],
      ["zu schwer", -1],
    ],
  ],
  [
    "Gelenke & Sehnen",
    [
      ["keine Probleme", 0],
      ["leichte Beschwerden", -1],
      ["deutliche Beschwerden", -2],
    ],
  ],
  [
    "Laufumfang im Block",
    [
      ["weniger als sonst", 1],
      ["normal", 0],
      ["mehr als sonst", -1],
    ],
  ],
];
const SMALL = ["Schulter seitlich", "Schulter hinten", "Bizeps", "Trizeps"];
const TARGET = {
  Brust: [10, 20],
  Latissimus: [8, 20],
  "Oberer Rücken": [8, 20],
  "Schulter vorne": [4, 12],
  "Schulter seitlich": [6, 16],
  "Schulter hinten": [4, 12],
  Bizeps: [6, 16],
  Trizeps: [6, 16],
  Quadrizeps: [10, 16],
  Beinbeuger: [8, 16],
  Gesäß: [6, 16],
  Waden: [4, 12],
  Bauch: [6, 12],
};
const TECH = {
  drop: ["Drop-Satz", "Direkt nach dem letzten Satz ~25 % leichter, ohne Pause bis kurz vors Versagen."],
  myo: ["Myo-Reps", "Gleiches Gewicht, 3 Mini-Sätze à 3–5 Wdh. mit je 5 tiefen Atemzügen Pause."],
};
/* ==========================================================================
   2 · SPEICHER
   Ein Zustand (st), ein Schlüssel. Laden, Import und Umwandlung alter Stände
   laufen über denselben Weg: normalize(). Nur save()/flush() schreiben.
   ========================================================================== */
const KEY = "kraftwerk.v1"; // Speicherschlüssel – bleibt dauerhaft gleich
const KEY_KOPIE = "kraftwerk.v1.vor-11.26.2"; // Kopie des Zustands vor der Umwandlung auf Datenformat 2
const KEY_KOPIE3 = "kraftwerk.v1.vor-12.26.2"; // … und vor der Umwandlung von Datenformat 2 auf 3
const KEY_KOPIE4 = "kraftwerk.v1.vor-12.26.3"; // … und von Datenformat 3 auf 4
const KEY_DEFEKT = "kraftwerk.v1.defekt"; // nicht lesbarer Speicherinhalt wird hierhin gerettet
const APPVER = "12.26.18";
const SCHEMA = 4; // Datenformat: 1 = bis 11.26.1, 2 = ab 11.26.2, 3 = ab 12.26.2 (ohne leere Einträge), 4 = ab 12.26.3 (RIR höchstens 3)

function iso(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function monthKey(dt) {
  return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0");
}

/** Vollständiger leerer Zustand. Jedes gespeicherte Feld ist hier aufgeführt. */
function DEF() {
  return {
    v: 1,
    schema: SCHEMA,
    onboarded: false,
    cycle: 1,
    archive: [], // abgeschlossene Zyklen
    lastBackup: null,
    backupSnooze: null,
    set: {
      start: "2026-10-26",
      kb: 140,
      bd: 105,
      kh: 170,
      kb2: null,
      bd2: null,
      kh2: null,
      kb3: null,
      bd3: null,
      kh3: null,
      round: 2.5,
      fpkb: 0.88,
      fpbd: 0.92,
      wake: false,
      sound: true,
      hideHints: false,
      tracked: D.TRACKED.slice(),
      name: "",
      wustart: 70,
      goalkb: 200,
      goalbd: "",
      goalkh: 250,
      goaldate: "",
    },
    // Plan-Anpassungen
    swaps: {}, // Tausch je Plan-Platz (Homegym und eigene Übungen): { platz: [{from: Woche, name | null}] }
    swapsBy: {}, // dasselbe für Studio-Plätze, getrennt je Studio: { studio: { platz: [...] } }
    extraSwaps: {}, // Tausch/Entfernen selbst hinzugefügter Übungen je Ort: { "home" | studio: { platz: [...] } }
    custom: [], // eigene Übungen
    extra: {}, // hinzugefügte Übungen je Tag
    tausch: {}, // Tausch nur für eine Einheit: "Woche|Platz" → Übung (bei Hauptübungen der Platz des Topsets)
    order: {}, // Reihenfolge je Tag und Ort
    cfg: {}, // je Platz: n = Sätze, ss = Supersatz, ps = Pause in Sekunden
    setov: {}, // Satzzahl einer einzelnen Woche ("Woche|Platz")
    wsplit: {}, // Push/Pull-Split je Woche
    wmerge: {}, // Ganzkörper je Woche: Tag d und d+1 zusammengelegt (Wert = d)
    repMax: {}, // Höchst-Wiederholungen je Übung
    groupOv: {}, // geänderte Muskelgruppe je Übung
    boAdd: {}, // +1 Backoff-Satz je Hauptübung
    volNo: {}, // abgelehnte Volumen-Vorschläge
    locMode: {}, // freie Gewichte: "split" = Homegym und Studio getrennt führen
    fb: {}, // Block-Feedback
    // Training
    log: {}, // "Woche|Tag|Platz": { sets: [{kg, reps, rir, ok}], name, loc, setback }
    sess: {}, // Trainingszeit "Woche|Tag": { s, e }
    dates: {}, // Zeitpunkt des ersten abgehakten Satzes (Ersatz, falls die Trainingszeit zurückgesetzt wurde)
    form: {}, // Tagesform 1–5
    notes: {},
    skip: {},
    prio: {}, // geänderte Priorität je Plan-Platz (1–3)
    prioWahl: {}, // „Schaffst du heute alles?“ je Einheit: höchste Priorität, die trainiert wird (3 = alle)
    comeback: {}, // nach einer Pause, je Trainingswoche: { art: "einstieg" | "block" | "normal", am, k (wiederholte Wochen) }
    tech: {}, // Intensitätstechniken
    // Orte
    hauptort: { art: "home", ab: 1 }, // wo offene Einheiten ab Woche ab von selbst stattfinden: "home" | "studio" (= erstes Studio der Rangliste)
    studios: [], // Reihenfolge = Rangliste
    studio: {}, // "Woche|Tag": true = Studio-Variante, false = bewusst Homegym, ohne Eintrag = Hauptort
    studioId: {}, // "Woche|Tag": Studio
    curStudio: "std",
    rirAlt: null, // { cy, w }: Wochen dieses Zyklus vor w liefen noch mit den RIR-Vorgaben bis 4
    ortWie: {}, // Studio → Studio, mit dem es Gewichte und Verlauf teilt (z. B. das frühere „Studio“ ohne Namen)
    namen: {}, // umbenannte Übungen: alter Name → neuer Name (gilt überall, auch für den Verlauf)
    hiddenEx: [], // ausgeblendete Übungen im Homegym
    hiddenBy: {}, // … und je Studio
    // Hinweise und Körpergewicht
    hints: {},
    hintHide: {},
    bodyM: {}, // Körpergewicht je Monat
    // Woche
    // Wochenplaner (bis 11.26.7, derzeit ausgebaut) – Daten bleiben erhalten und gehen mit jeder Sicherung mit
    wplan: {}, // Wochenplan: 7 Listen, Index 0 = Montag
    wcfg: {}, // Planer-Vorgaben je Woche
    endu: {}, // Lauf- und Schwimm-Einträge
    // Altfelder – werden nur noch gelesen
    exnotes: {},
    body: {},
    ends: {},
  };
}

