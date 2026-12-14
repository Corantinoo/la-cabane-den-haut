"""Prépare le relief 3D de l'écran d'accueil (src/js/accueil.js), dans public/relief/ :
- relief.png : altitudes SRTM en niveaux de gris (1 niveau = 15 m), grille lon/lat régulière
- relief.json : emprise de la grille, repère de la chaîne (pour placer la caméra), sommets légendés.
Les cabanes sont lues par l'écran d'accueil dans les données publiées de la page.

Il faut d'abord la grille d'altitudes : tools/relief/grille.npz, produite par la branche technique « donnees-relief »
(GitHub Actions télécharge les tuiles SRTM publiques d'AWS) :  git show origin/donnees-relief:grille.npz > tools/relief/grille.npz
Puis :  python3 tools/relief3d/exporter.py"""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent.parent / "relief"))
from pyrenees_dem import Repere, SOMMETS
ICI = Path(__file__).parent
SORTIE = ICI.parent.parent / "public/relief"; SORTIE.mkdir(parents=True, exist_ok=True)
d = np.load(Path(__file__).parent.parent / "relief" / "grille.npz")
h = np.maximum(d["h"].astype(np.float32), 0); lon0 = float(d["lon0"]); lat1 = float(d["lat1"]); pas = float(d["pas"])
# on garde la bande utile (41,50° → 43,45° N : le versant espagnol sert à la vue depuis l'Espagne)
j0 = int((lat1 - 43.45) / pas); j1 = int((lat1 - 41.50) / pas)
h = h[j0:j1]; lat1c = lat1 - j0 * pas
PASM = 15.0
img = np.clip(np.round(h / PASM), 0, 255).astype(np.uint8)
Image.fromarray(img, "L").save(SORTIE / "relief.png", optimize=True)
R = Repere()
def alt(lon, lat):
    x = (lon - lon0) / pas; y = (lat1c - lat) / pas
    i, j = int(round(x)), int(round(y)); return float(h[max(0,min(h.shape[0]-1,j)), max(0,min(h.shape[1]-1,i))])
som = []
for nom, la, lo, ref in SOMMETS:
    dl = np.linspace(-.019, .019, 39); best = (-1, lo, la)
    for a in dl:
        for b in dl:
            v = alt(lo + a*1.37, la + b)
            if v > best[0]: best = (v, lo + a*1.37, la + b)
    som.append({"nom": nom, "lon": round(best[1], 5), "lat": round(best[2], 5), "alt": ref})
meta = {"lon0": lon0, "lat1": lat1c, "pas": pas, "largeur": int(h.shape[1]), "hauteur": int(h.shape[0]), "pasAltitude": PASM,
        "repere": {"lat0": R.lat0, "o": R.o.tolist(), "e": R.e.tolist(), "n": R.n.tolist(), "L": R.L},
        "sommets": som}
(SORTIE / "relief.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")))
print(img.shape, (SORTIE / "relief.png").stat().st_size // 1024, "Ko")
