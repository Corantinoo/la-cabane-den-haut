"""Télécharge les altitudes SRTM (tuiles « terrarium » publiques d'AWS) des Pyrénées
et les enregistre en grille longitude/latitude compacte (grille.npz, altitudes en mètres, int16)."""
import sys, urllib.request, io
import numpy as np
from PIL import Image
Z = 11  # tuiles fines (~75 m), puis on garde le point le plus haut de chaque case
LON0, LON1, LAT0, LAT1 = -2.05, 3.40, 41.45, 43.55   # jusqu'à 41,45° N : premier plan côté espagnol
PAS = 1 / 480          # ≈ 230 m en latitude
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
def xy(lon, lat):
    n = 2 ** Z
    return (np.asarray(lon) + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n
x0, y0 = [int(v) for v in xy(LON0, LAT1)]; x1, y1 = [int(v) for v in xy(LON1, LAT0)]
mos = np.zeros(((y1-y0+1)*256, (x1-x0+1)*256), np.float32)
for x in range(x0, x1+1):
    for y in range(y0, y1+1):
        for essai in range(4):
            try:
                b = urllib.request.urlopen(URL.format(z=Z, x=x, y=y), timeout=60).read(); break
            except Exception as e:
                print("nouvel essai", x, y, e, file=sys.stderr)
        a = np.asarray(Image.open(io.BytesIO(b)).convert("RGB"), np.float32)
        mos[(y-y0)*256:(y-y0+1)*256, (x-x0)*256:(x-x0+1)*256] = a[..., 0]*256 + a[..., 1] + a[..., 2]/256 - 32768
# chaque case de la grille (≈ 230 m) prend l'altitude la plus haute des points fins qu'elle contient : les sommets gardent leur vraie hauteur
lons = np.arange(LON0, LON1, PAS); lats = np.arange(LAT1, LAT0, -PAS)
SUB = 4
fl = LON0 + (np.arange(len(lons)*SUB) + .5) * PAS / SUB; fa = LAT1 - (np.arange(len(lats)*SUB) + .5) * PAS / SUB
h = np.full((len(lats), len(lons)), -500, np.float32)
for j in range(len(lats)):
    LO, LA = np.meshgrid(fl, fa[j*SUB:(j+1)*SUB])
    px, py = xy(LO, LA); px = (px - x0)*256 - .5; py = (py - y0)*256 - .5
    i0 = np.clip(np.floor(px).astype(int), 0, mos.shape[1]-2); j0 = np.clip(np.floor(py).astype(int), 0, mos.shape[0]-2)
    fx = np.clip(px - i0, 0, 1); fy = np.clip(py - j0, 0, 1)
    v = mos[j0,i0]*(1-fx)*(1-fy) + mos[j0,i0+1]*fx*(1-fy) + mos[j0+1,i0]*(1-fx)*fy + mos[j0+1,i0+1]*fx*fy
    h[j] = v.reshape(SUB, len(lons), SUB).max(axis=(0, 2))
h = np.clip(np.round(h), -500, 4000).astype(np.int16)
np.savez_compressed("grille.npz", h=h, lon0=LON0, lat1=LAT1, pas=PAS)
print("grille", h.shape, "max", h.max())
