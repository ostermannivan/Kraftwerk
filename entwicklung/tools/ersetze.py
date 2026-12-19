"""Hilfsmittel: ersetzt Textstellen im Programm, egal in welchem Teil unter src/js/ sie stehen.
Aufruf in Python: from ersetze import rep; rep(alt, neu)  – alt muss im ganzen Programm genau einmal vorkommen."""
import glob, os
ROOT = os.path.join(os.path.dirname(__file__), "..")
def dateien():
    return sorted(glob.glob(os.path.join(ROOT, "src/js/*.js")))
def rep(alt, neu, n=1):
    treffer = [(f, open(f, encoding="utf8").read()) for f in dateien()]
    zahl = sum(t.count(alt) for _, t in treffer)
    assert zahl == n, (zahl, alt[:90])
    for f, t in treffer:
        if alt in t:
            open(f, "w", encoding="utf8").write(t.replace(alt, neu))
def finde(alt):
    for f in dateien():
        if alt in open(f, encoding="utf8").read(): return f
