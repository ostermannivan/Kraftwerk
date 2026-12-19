// Baut die App: setzt index.html aus src/ zusammen und schreibt sie mit sw.js und „LIES MICH“ ins Hauptverzeichnis
// des Repositorys – genau die Dateien, die GitHub Pages ausliefert. Icons, Startbilder und Manifest liegen dort fest.
// Aufruf: node entwicklung/tools/bauen.js            (schreibt ins Repository)
//         node entwicklung/tools/bauen.js <ordner>   (schreibt in einen anderen Ordner, z. B. zum Prüfen)
const fs = require("fs"),
  path = require("path");
const ent = path.join(__dirname, ".."),
  R = (f) => fs.readFileSync(path.join(ent, f), "utf8");
const ziel = path.resolve(process.argv[2] || path.join(ent, ".."));
// Das Programm liegt in Teilen unter src/js/ und wird in der Reihenfolge der Dateinamen zusammengesetzt.
const js = fs
  .readdirSync(path.join(ent, "src/js"))
  .filter((f) => f.endsWith(".js"))
  .sort()
  .map((f) => R("src/js/" + f))
  .join("")
  .trim();
const html = `${R("src/kopf.html")}<style>\n${R("src/app.css").trim()}\n</style>\n</head>\n<body>\n${R("src/body.html").trim()}\n\n<script>\n${js}\n</script>\n</body>\n</html>\n`;
const ver = js.match(/const APPVER = "([^"]+)"/)[1];
fs.mkdirSync(ziel, { recursive: true });
fs.writeFileSync(path.join(ziel, "index.html"), html);
// Cache-Name = Version: so lädt jedes Gerät nach einem Update die neue Fassung
fs.writeFileSync(path.join(ziel, "sw.js"), R("vorlage/sw.js").replace(/kraftwerk-[\d.]+/, "kraftwerk-" + ver));
fs.writeFileSync(path.join(ziel, "LIES MICH – Installation.txt"), R("src/liesmich.txt"));
console.log(`${path.relative(process.cwd(), path.join(ziel, "index.html")) || "index.html"} ${Math.round(Buffer.byteLength(html) / 1024)} KB · Version ${ver}`);
