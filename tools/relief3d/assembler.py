import base64, re
from pathlib import Path
ICI = Path(__file__).parent
css = ICI.parent.parent / "vendor/polices-et-leaflet.css".read_text()
h = (ICI / "accueil3d.html").read_text()
h = h.replace("/*@@POLICES@@*/", "".join(re.findall(r"@font-face\{[^}]*\}", css)))
h = h.replace("/*@@META@@*/", (ICI / "relief.json").read_text())
h = h.replace("/*@@IMG@@*/", "data:image/png;base64," + base64.b64encode((ICI / "relief.png").read_bytes()).decode())
h = h.replace("/*@@JS@@*/", (ICI / "accueil3d.js").read_text())
(ICI / "out").mkdir(exist_ok=True); (ICI / "out/index.html").write_text(h); print(len(h)//1024, "Ko")
