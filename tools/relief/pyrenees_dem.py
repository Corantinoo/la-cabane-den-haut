"""Données d'altitude réelles des Pyrénées (SRTM via les tuiles « terrarium » publiques d'AWS).

1. Télécharge les tuiles (cache local), 2. assemble une grille d'altitudes en longitude/latitude,
3. calcule les « couches de crête » vues depuis le nord : l'axe de la chaîne est redressé à l'horizontale,
   chaque couche est le profil des altitudes maximales dans une bande parallèle à la chaîne
   (de l'arrière, côté espagnol, vers l'avant, côté français),
4. projette les sommets connus et les cabanes du site sur ces profils.

Usage : python3 pyrenees_dem.py [--zoom 10] [--bandes 48] [--colonnes 1400]
"""
import argparse, io, json, math, os, sys, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image

ICI = Path(__file__).parent
CACHE = ICI / "tuiles"
URL = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png"
# Emprise : de l'Atlantique (Hendaye) à la Méditerranée (cap de Creus), piémonts compris
LON0, LON1, LAT0, LAT1 = -2.05, 3.40, 41.95, 43.55
# Axe de la chaîne (Jaizkibel → cap de Creus) : sert à redresser la vue
AXE_A, AXE_B = (-1.86, 43.36), (3.32, 42.32)

SOMMETS = [  # nom, lat, lon, altitude de référence (m)
    ("La Rhune", 43.3092, -1.6353, 905), ("Pic d'Orhy", 42.9885, -1.0069, 2017),
    ("Pic d'Anie", 42.9511, -0.7219, 2504), ("Pic du Midi d'Ossau", 42.8433, -0.4386, 2884),
    ("Balaïtous", 42.8389, -0.2903, 3144), ("Vignemale", 42.7742, -0.1475, 3298),
    ("Mont Perdu", 42.6750, 0.0342, 3355), ("Pic du Midi de Bigorre", 42.9369, 0.1411, 2877),
    ("Néouvielle", 42.8464, 0.1153, 3091), ("Posets", 42.6542, 0.4361, 3375),
    ("Aneto", 42.6311, 0.6569, 3404), ("Mont Valier", 42.7978, 1.0856, 2838),
    ("Pica d'Estats", 42.6664, 1.3983, 3143), ("Comapedrosa", 42.5944, 1.4442, 2942),
    ("Carlit", 42.5717, 1.9314, 2921), ("Puigmal", 42.3833, 2.1167, 2910),
    ("Canigou", 42.5192, 2.4569, 2784),
]


def tuile_xy(lon, lat, z):
    n = 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y


def telecharger(z):
    x0, y0 = tuile_xy(LON0, LAT1, z); x1, y1 = tuile_xy(LON1, LAT0, z)
    xs, ys = range(int(x0), int(x1) + 1), range(int(y0), int(y1) + 1)
    CACHE.mkdir(exist_ok=True)
    tot = len(xs) * len(ys); fait = 0
    for x in xs:
        for y in ys:
            f = CACHE / f"{z}_{x}_{y}.png"
            if not f.exists():
                with urllib.request.urlopen(URL.format(z=z, x=x, y=y), timeout=60) as r:
                    f.write_bytes(r.read())
            fait += 1
            print(f"\rtuiles {fait}/{tot}", end="", file=sys.stderr)
    print(file=sys.stderr)
    mos = np.zeros((len(ys) * 256, len(xs) * 256), dtype=np.float32)
    for i, x in enumerate(xs):
        for j, y in enumerate(ys):
            a = np.asarray(Image.open(CACHE / f"{z}_{x}_{y}.png").convert("RGB"), dtype=np.float32)
            mos[j*256:(j+1)*256, i*256:(i+1)*256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return mos, xs.start, ys.start


def altitude(mos, x0, y0, z, lon, lat):
    """Altitude (interpolation bilinéaire) pour des tableaux de lon/lat."""
    x, y = _xy(np.asarray(lon, dtype=float), np.asarray(lat, dtype=float), z)
    px, py = (x - x0) * 256 - .5, (y - y0) * 256 - .5
    i0, j0 = np.clip(np.floor(px).astype(int), 0, mos.shape[1]-2), np.clip(np.floor(py).astype(int), 0, mos.shape[0]-2)
    fx, fy = np.clip(px - i0, 0, 1), np.clip(py - j0, 0, 1)
    a = mos[j0, i0]*(1-fx)*(1-fy) + mos[j0, i0+1]*fx*(1-fy) + mos[j0+1, i0]*(1-fx)*fy + mos[j0+1, i0+1]*fx*fy
    return np.maximum(a, 0)


def _xy(lon, lat, z):
    n = 2 ** z
    return (lon + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n


class Repere:
    """Coordonnées redressées : u le long de la chaîne (km depuis l'Atlantique), v perpendiculaire (km, + vers la France)."""
    def __init__(self):
        self.lat0 = math.radians((AXE_A[1] + AXE_B[1]) / 2)
        ax, ay = self.km(*AXE_A); bx, by = self.km(*AXE_B)
        self.o = np.array([ax, ay]); d = np.array([bx - ax, by - ay]); self.L = float(np.hypot(*d)); self.e = d / self.L
        self.n = np.array([-self.e[1], self.e[0]])  # vers le nord-est : côté français
    def km(self, lon, lat):
        return np.asarray(lon) * 111.32 * math.cos(self.lat0), np.asarray(lat) * 110.57
    def uv(self, lon, lat):
        x, y = self.km(lon, lat); p = np.stack([x - self.o[0], y - self.o[1]], -1)
        return p @ self.e, p @ self.n
    def lonlat(self, u, v):
        p = self.o[None, :] + np.outer(u, self.e) + np.outer(v, self.n)
        return p[:, 0] / (111.32 * math.cos(self.lat0)), p[:, 1] / 110.57


class Grille:
    """Grille lon/lat produite par la branche donnees-relief (grille.npz)."""
    def __init__(self, f):
        d = np.load(f); self.h = np.maximum(d["h"].astype(np.float32), 0); self.lon0 = float(d["lon0"]); self.lat1 = float(d["lat1"]); self.pas = float(d["pas"])
    def __call__(self, lon, lat):
        px = (np.asarray(lon) - self.lon0) / self.pas; py = (self.lat1 - np.asarray(lat)) / self.pas
        H = self.h; i0 = np.clip(np.floor(px).astype(int), 0, H.shape[1]-2); j0 = np.clip(np.floor(py).astype(int), 0, H.shape[0]-2)
        fx = np.clip(px - i0, 0, 1); fy = np.clip(py - j0, 0, 1)
        return H[j0,i0]*(1-fx)*(1-fy) + H[j0,i0+1]*fx*(1-fy) + H[j0+1,i0]*(1-fx)*fy + H[j0+1,i0+1]*fx*fy

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--grille", default=str(ICI / "grille.npz"))
    ap.add_argument("--bandes", type=int, default=48)
    ap.add_argument("--colonnes", type=int, default=1600)
    ap.add_argument("--marge", type=float, default=40, help="km de mer de chaque côté")
    ap.add_argument("--vmin", type=float, default=-55, help="arrière (côté espagnol), km")
    ap.add_argument("--vmax", type=float, default=45, help="avant (piémont français), km")
    ap.add_argument("--sortie", default=str(ICI / "pyrenees.json"))
    a = ap.parse_args()
    alt = Grille(a.grille)
    R = Repere()
    us = np.linspace(-a.marge, R.L + a.marge, a.colonnes)   # on déborde sur l'océan et la Méditerranée
    bords = np.linspace(a.vmin, a.vmax, a.bandes + 1)
    pas_v = 0.25  # km : finesse d'échantillonnage dans chaque bande
    couches = []
    for k in range(a.bandes):
        vs = np.arange(bords[k], bords[k+1], pas_v)
        U, V = np.meshgrid(us, vs)
        lon, lat = R.lonlat(U.ravel(), V.ravel())
        h = alt(lon, lat).reshape(V.shape)
        couches.append(np.round(h.max(0)).astype(int).tolist())
    sommets = []
    for nom, lat, lon, ref in SOMMETS:
        # le point le plus haut à moins de 1,5 km : corrige les petites erreurs de coordonnées
        dl = np.linspace(-.019, .019, 39); LO, LA = np.meshgrid(lon + dl * 1.37, lat + dl)
        hh = alt(LO.ravel(), LA.ravel()); m = int(hh.argmax()); lon, lat, h = float(LO.ravel()[m]), float(LA.ravel()[m]), float(hh[m])
        u, v = R.uv(lon, lat)
        sommets.append({"nom": nom, "u": round(float(u), 2), "v": round(float(v), 2), "alt": ref, "srtm": round(h)})
    cab = []
    pub = Path(str(ICI.parent.parent / "data/publie.json"))
    if pub.exists():
        for c in json.loads(pub.read_text())["cabanes"]:
            if c.get("lat") is None: continue
            u, v = R.uv(c["lng"], c["lat"])
            cab.append({"id": c["id"], "nom": c["nom"], "u": round(float(u), 2), "v": round(float(v), 2), "alt": c.get("alt"), "statut": c.get("statut")})
    json.dump({"longueur_km": round(R.L, 1), "u0": -a.marge, "u1": round(R.L + a.marge, 2), "colonnes": a.colonnes, "bandes": [round(float(b), 2) for b in bords],
               "couches": couches, "sommets": sommets, "cabanes": cab}, open(a.sortie, "w"), separators=(",", ":"))
    print("écrit", a.sortie, f"{R.L:.0f} km", file=sys.stderr)
    for s in sommets:
        print(f"  {s['nom']:<24} réf {s['alt']:>5}  SRTM {s['srtm']:>5}  u={s['u']:>6} v={s['v']:>6}", file=sys.stderr)


if __name__ == "__main__":
    main()
