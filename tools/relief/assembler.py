"""Assemble la page de comparaison des pistes (une seule page autonome)."""
import json, re, sys
from pathlib import Path
ICI = Path(__file__).parent
src = sys.argv[1] if len(sys.argv) > 1 else "pyrenees.json"
d = json.loads((ICI / src).read_text())
css = (ICI.parent.parent / "vendor/polices-et-leaflet.css").read_text()
polices = "".join(re.findall(r"@font-face\{[^}]*\}", css))
h = (ICI / "accueil.html").read_text()
h = h.replace("/*@@POLICES@@*/", polices).replace("/*@@RELIEF@@*/", json.dumps(d, separators=(",", ":")))
h = h.replace("/*@@JS@@*/", (ICI / "accueil.js").read_text())
h = h.replace("<!--@@PROV@@-->", '<div class="prov">Relief provisoire</div>' if d.get("provisoire") else "")
(ICI / "out").mkdir(exist_ok=True)
(ICI / "out/index.html").write_text(h)
print("out/index.html", len(h) // 1024, "Ko")
