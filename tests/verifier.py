#!/usr/bin/env python3
"""Vérification automatique du site construit (dist/). À lancer après chaque modification :

    python3 build.py && python3 tests/verifier.py

Ouvre le site dans un vrai navigateur (Playwright + Chromium), sans réseau extérieur
(fonds de carte, météo et refuges.info sont bloqués), et échoue s'il y a la moindre erreur.
Les captures d'écran vont dans tests/captures/ pour vérifier l'apparence à l'œil.
"""
import asyncio, base64, functools, http.server, json, pathlib, sys, threading
from playwright.async_api import async_playwright

RACINE = pathlib.Path(__file__).resolve().parent.parent
DIST, CAPT = RACINE / "dist", RACINE / "tests/captures"
PAGES = ["carte", "classement", "culture", "guide", "participer", "profil", "apropos"]
echecs = []


def ok(cond, msg):
    print(("  ok   " if cond else "  ÉCHEC ") + msg)
    if not cond:
        echecs.append(msg)


def serveur():
    class Muet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Muet, directory=str(DIST)))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{s.server_port}/"


async def bloquer_exterieur(ctx, base, accueil=False):
    if not accueil:   # l'écran d'accueil a sa propre vérification ; ailleurs on arrive directement sur la carte
        await ctx.add_init_script("try{sessionStorage.setItem('cabanes-accueil-vu','1')}catch(e){}")
    async def h(route):
        u = route.request.url
        await (route.continue_() if u.startswith((base, "data:", "blob:")) else route.abort())
    await ctx.route("**/*", h)


def donnees_publiees():
    p = RACINE / "data/publie.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {"cabanes": [], "photos": []}


def verifier_confidentialite(d):
    print("Confidentialité des données publiées")
    avec = [c["nom"] for c in d["cabanes"] for v in c.get("visites", []) if v.get("avec")]
    ok(not avec, "aucun « avec qui » publié" + (f" (trouvé : {avec[:3]})" if avec else ""))
    ok(not any(c.get("exemple") for c in d["cabanes"]), "aucune fiche d'exemple publiée")
    ok(not any("envie" in c for c in d["cabanes"]), "aucune « envie » publiée")


def verifier_pages_fixes():
    print("Pages fixes")
    f = DIST / "confidentialite.html"
    ok(f.exists() and "Supprimer mon compte" in f.read_text(encoding="utf-8"), "la page de confidentialité est publiée")


def verifier_serveur():
    """Le serveur des comptes (worker/index.js), testé par node sans réseau."""
    import shutil, subprocess
    if not shutil.which("node"):
        print("Serveur des comptes : node absent, vérification sautée")
        return
    r = subprocess.run(["node", "--no-warnings", str(RACINE / "tests/serveur.test.mjs")], capture_output=True, text=True)
    print(r.stdout.rstrip())
    ok(r.returncode == 0, "serveur des comptes" + ("" if r.returncode == 0 else " : " + (r.stderr.strip().splitlines() or ["échec"])[-1]))


async def main():
    if not (DIST / "index.html").exists():
        sys.exit("Lance d'abord : python3 build.py")
    CAPT.mkdir(parents=True, exist_ok=True)
    d = donnees_publiees()
    verifier_confidentialite(d)
    verifier_serveur()
    verifier_pages_fixes()
    base = serveur()
    async with async_playwright() as p:
        # WebGL logiciel (SwiftShader) pour vérifier l'écran d'accueil en 3D sans carte graphique
        b = await p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        for nom, vue in [("bureau", {"width": 1360, "height": 860}), ("mobile", {"width": 390, "height": 844})]:
            print(f"Site public · {nom}")
            ctx = await b.new_context(viewport=vue, is_mobile=nom == "mobile", has_touch=nom == "mobile")
            await bloquer_exterieur(ctx, base)
            pg, errs = await ctx.new_page(), []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto(base + "index.html")
            await pg.wait_for_timeout(1500)
            if await pg.is_visible("#modalBienvenue"):
                await pg.click("[data-bv=ok]")
            ok(await pg.evaluate("document.body.classList.contains('partage')"), "mode public actif")
            ok(await pg.evaluate("!!document.querySelector('meta[name=robots][content*=noindex]')"), "bêta : la page demande à ne pas être référencée")
            n = await pg.evaluate("document.querySelectorAll('#list .card').length")
            ok(n == len(d["cabanes"]) or (n > 0 and len(d["cabanes"]) > 0), f"liste des cabanes affichée ({n} / {len(d['cabanes'])})")
            ng = await pg.evaluate("document.querySelectorAll('.leaflet-marker-icon.groupe').length")
            nr = await pg.evaluate("document.querySelectorAll('.leaflet-marker-icon.pin').length")
            ok(ng > 0, f"carte : repères regroupés au dézoom ({ng} pastilles, {nr} repères seuls)")
            await pg.click(".leaflet-marker-icon.groupe")
            await pg.wait_for_timeout(900)
            nr2 = await pg.evaluate("document.querySelectorAll('.leaflet-marker-icon.pin').length")
            ok(nr2 > 0, "un clic sur une pastille zoome et montre les repères")
            await pg.click(".leaflet-marker-icon.pin", force=True)
            await pg.wait_for_timeout(600)
            ok(await pg.is_visible("#detail h3"), "un clic sur un repère ouvre directement la fiche")
            await pg.screenshot(path=str(CAPT / f"{nom}-carte-fiche.png"))
            await pg.evaluate("location.hash = '#carte'")
            nav = await pg.evaluate("[...document.querySelectorAll('#tabs .nav')].filter(x => x.offsetParent).map(x => x.innerText.trim())")
            attendu = 5 if nom == "mobile" else 6   # Carte, Sorties, Culture, Guide, Mon carnet (+ À propos sur ordinateur)
            ok(len(nav) == attendu, f"navigation : {len(nav)} entrées ({', '.join(nav)})")
            deborde = await pg.evaluate("(r => r.scrollWidth > r.clientWidth + 1)(document.querySelector('#tabs'))")
            ok(not deborde, "la barre de navigation tient sans défiler")
            for page in PAGES:
                await pg.evaluate(f"location.hash = '#{page}'")
                await pg.wait_for_timeout(250)
                vis = await pg.evaluate("[...document.querySelectorAll('.page')].filter(x => !x.hidden).map(x => x.id)")
                if page == "apropos":
                    ok(not await pg.evaluate("document.body.innerText.includes('à compléter]')"), "À propos : mentions légales complètes")
                ok(len(vis) == 1, f"page {page} affichée")
                large = await pg.evaluate("document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.main, .top, .page:not([hidden])')].some(e => e.getBoundingClientRect().right > innerWidth + 1)")
                ok(not large, f"page {page} sans défilement horizontal")
                await pg.screenshot(path=str(CAPT / f"{nom}-{page}.png"))
            if d["cabanes"]:
                await pg.evaluate(f"location.hash = '#c={d['cabanes'][0]['id']}'")
                await pg.wait_for_timeout(600)
                ok(await pg.is_visible("#detail h3"), "une fiche de cabane s'ouvre par son lien")
                v = RACINE / "data/verification.json"
                alertes = [k for k, e in json.loads(v.read_text(encoding="utf-8"))["cabanes"].items() if e.get("alerte")] if v.exists() else []
                if alertes:
                    await pg.evaluate(f"location.hash = '#c={alertes[0]}'")
                    await pg.wait_for_timeout(500)
                    ok(await pg.is_visible("#detail .alerte-blk"), "une cabane signalée fermée ou dégradée affiche son alerte")
                    ok(await pg.is_visible("#detail .enbref"), "la fiche affiche le résumé « En bref »")
                    fermees = [k for k, e in json.loads(v.read_text(encoding="utf-8"))["cabanes"].items() if (e.get("alerte") or {}).get("niveau") == "fermee"]
                    if fermees:
                        await pg.evaluate(f"location.hash = '#c={fermees[0]}'")
                        await pg.wait_for_timeout(500)
                        t = await pg.evaluate("document.querySelector('#detail .alerte-blk').innerText")
                        ok("Signalée fermée" in t and "repli" in t, "une cabane fermée le dit clairement et conseille une solution de repli")
                        ok(await pg.evaluate("document.querySelectorAll('.leaflet-marker-icon.pin.fermee').length") > 0, "les cabanes fermées ont leur repère gris sur la carte")
                for st, cls, txt in [("faite", ".note-blk:not(.pot)", "avis"), ("afaire", ".note-blk.pot", "première note")]:
                    cid = next((c["id"] for c in d["cabanes"] if c.get("statut") == st), None)
                    if cid:
                        await pg.evaluate(f"location.hash = '#c={cid}'")
                        await pg.wait_for_timeout(500)
                        t = await pg.evaluate(f"(e => e ? e.innerText : '')(document.querySelector('#detail {cls}'))")
                        ok(txt in t.lower(), f"fiche {'testée' if st == 'faite' else 'non testée'} : bloc note affiché")
                # fiche en rubriques
                cid = next((c["id"] for c in d["cabanes"] if c.get("statut") == "faite"), None)
                if cid:
                    await pg.evaluate(f"location.hash = '#c={cid}'")
                    await pg.wait_for_timeout(500)
                    ok(await pg.locator("#detail [role=tab]").count() == 4 and await pg.is_visible("#fo-essentiel") and not await pg.is_visible("#fo-surplace"),
                       "fiche : quatre rubriques, L'essentiel ouvert d'abord")
                    ok(await pg.is_visible("#fo-essentiel .ouv-blk"), "fiche : le bloc « Ouverture et saisons » est dans L'essentiel")
                    await pg.click("#fot-surplace")
                    ok(await pg.is_visible("#fo-surplace .sac li"), "fiche : « Dans ton sac » déduit de la fiche")
                    await pg.focus("#fot-surplace")
                    await pg.keyboard.press("ArrowRight")
                    ok(await pg.is_visible("#fo-yaller") and await pg.evaluate("document.activeElement.id") == "fot-yaller", "fiche : les rubriques se parcourent aux flèches du clavier")
                    ok(await pg.locator("#fo-yaller [data-voisine]").count() == 3, "fiche : trois cabanes voisines")
                    await pg.click("#fo-yaller [data-voisine]")
                    await pg.wait_for_timeout(400)
                    ok(await pg.evaluate(f"location.hash") != f"#c={cid}" and await pg.is_visible("#fo-essentiel"), "fiche : une voisine s'ouvre, sur L'essentiel")
                    await pg.click("#dMeteo")
                    await pg.wait_for_timeout(300)
                    ok(await pg.is_visible("#blkMeteo"), "fiche : le bouton Météo ouvre la rubrique Y aller")
                await pg.wait_for_timeout(900)
                nn = await pg.evaluate("document.querySelectorAll('.pin-note').length")
                ok(nn > 0, f"en zoomant, la note s'affiche à côté des maisons testées ({nn})")
                txt = await pg.evaluate("document.body.innerText")
                nom_auteur = (d.get("par") or "").strip()
                ok(not (nom_auteur and f"Testée par {nom_auteur}" in txt),
                   "statut neutre : pas de « Testée par … » sur le site public")
                await pg.screenshot(path=str(CAPT / f"{nom}-fiche.png"))
            if d.get("photos"):
                await pg.wait_for_timeout(500)
                nb = await pg.evaluate("document.querySelectorAll('#detHero img, #list .card img').length")
                ok(nb > 0, f"photos chargées depuis dist/photos ({nb} visibles)")
            await pg.evaluate("location.hash = '#sorties'")
            await pg.wait_for_timeout(300)
            ok(await pg.is_visible("#sortiesCorps .so-regles"), "Sorties : la page s'ouvre et rappelle ses règles, même sans comptes")
            # cœur des favoris dans la liste, mode nuit, autres abris
            await pg.evaluate("location.hash = '#carte'")
            await pg.wait_for_timeout(400)
            if nom == "mobile":
                await pg.evaluate("document.querySelector('#panel').classList.remove('closed')")
                await pg.wait_for_timeout(300)
            if await pg.is_visible("#detailBack"):
                await pg.click("#detailBack")
                await pg.wait_for_timeout(300)
            cid = await pg.evaluate("document.querySelector('#list .card').dataset.id")
            await pg.click(f"#list .card [data-favc='{cid}']")
            await pg.wait_for_timeout(300)
            ok(await pg.evaluate(f"JSON.parse(localStorage.getItem('le-bon-toit-favoris')).includes('{cid}')") and await pg.is_visible("#list .coeur-fav.on"),
               "le cœur d'une carte ajoute la cabane aux favoris sans ouvrir la fiche")
            async def theme():
                if nom == "mobile":
                    await pg.click("#menuData summary"); await pg.click("#menuTheme")
                else:
                    await pg.click("#btnTheme")
            await theme()
            ok(await pg.evaluate("document.documentElement.dataset.theme") in ("dark", "light") and await pg.evaluate("localStorage.getItem('cabanes-theme')") is not None,
               "le bouton jour / nuit change le thème et s'en souvient")
            await pg.screenshot(path=str(CAPT / f"{nom}-theme-bascule.png"))
            await theme()
            if nom == "mobile":
                await pg.click("#menuData summary")
                ok(await pg.is_visible("#menuRI"), "« Autres abris » est dans le menu sur téléphone")
                await pg.click("#menuData summary")
            else:
                ok(await pg.is_visible("#btnRI"), "le bouton « Autres abris » est visible sur le site public")
            ok(await pg.evaluate("innerWidth") == vue["width"] and await pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "la page tient dans la largeur de l'écran, sans dézoom")
            await pg.evaluate("location.hash = '#profil'")
            await pg.wait_for_timeout(300)
            ok(await pg.evaluate(f"document.querySelector('#profilCorps [data-fav=\"{cid}\"]') !== null"), "la cabane en favori apparaît dans Mon carnet")
            nm = await pg.evaluate("document.querySelectorAll('#profilCorps .med').length")
            ok(nm == 35, f"Mon carnet : les 35 médailles sont listées ({nm})")
            await pg.click("#profilCorps [data-med=hiver]")
            await pg.select_option("#medNiv", "2")
            await pg.select_option("#medMois", "01")
            await pg.select_option("#medAn", "2025")
            await pg.wait_for_timeout(700)
            vis = await pg.evaluate("(b => b.top >= 0 && b.bottom <= innerHeight)(document.querySelector('#medVecue').getBoundingClientRect())")
            ok(vis, "médailles : le bouton Enregistrer est visible sans descendre la page")
            await pg.click("#medVecue")
            await pg.wait_for_timeout(300)
            rg = await pg.evaluate("document.querySelector('.rang-nom').innerText")
            nv = await pg.evaluate("document.querySelector('[data-med=hiver] small').innerText")
            ok(nv == "Niveau II" and rg == "Baladeur", f"déclarer une médaille met à jour son niveau et le rang ({nv}, {rg})")
            ok(await pg.evaluate("JSON.parse(localStorage.getItem('le-bon-toit-profil')).medailles.hiver.date") == "2025-01",
               "médailles : la date se choisit en mois et année")
            await pg.click("#medEpingle")
            await pg.wait_for_timeout(200)
            ok(await pg.locator(".vitrine .vit.ok").count() == 1, "médailles : une médaille obtenue s'épingle sur le profil (3 au plus)")
            png1 = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==")
            await pg.set_input_files("#medSouv", files=[{"name": "souvenir.png", "mimeType": "image/png", "buffer": png1}])
            await pg.wait_for_timeout(500)
            ok(await pg.is_visible(".souv-img"), "médailles : on peut joindre une photo souvenir")
            await pg.set_input_files("#pfPhoto", files=[{"name": "moi.png", "mimeType": "image/png", "buffer": png1}])
            await pg.wait_for_timeout(500)
            ok(await pg.locator("#railAvatar img").count() == 1 and await pg.locator(".avatar-big img").count() == 1, "photo de profil : elle s'affiche dans le profil et le menu")
            await pg.screenshot(path=str(CAPT / f"{nom}-medailles.png"), full_page=False)
            if nom == "bureau" and d["cabanes"]:
                # itinéraire multi-points : réponse de BRouter simulée
                demandes = []
                async def brouter(route):
                    u = route.request.url; demandes.append(u)
                    import urllib.parse as up
                    ll = [tuple(map(float, x.split(","))) for x in up.parse_qs(up.urlparse(u).query)["lonlats"][0].split("|")]
                    pts = []
                    for i in range(len(ll) - 1):
                        for k in range(10):
                            f = k / 10; pts.append([ll[i][0] + (ll[i+1][0]-ll[i][0])*f, ll[i][1] + (ll[i+1][1]-ll[i][1])*f, 1200 + 60*(len(pts))])
                    pts.append([ll[-1][0], ll[-1][1], 1200 + 60*len(pts)])
                    await route.fulfill(content_type="application/json", body=json.dumps({"features": [{"geometry": {"coordinates": pts}, "properties": {"track-length": "4200", "filtered ascend": "600"}}]}))
                await pg.route("https://brouter.de/**", brouter)
                cab = d["cabanes"][0]
                await pg.evaluate(f"location.hash = '#c={cab['id']}'")
                await pg.wait_for_timeout(600)
                await pg.click("#dItin")
                await pg.wait_for_timeout(300)
                box = await pg.locator("#map").bounding_box()
                await pg.mouse.click(box["x"] + box["width"]*0.3, box["y"] + box["height"]*0.75)
                await pg.wait_for_timeout(900)
                ok(await pg.is_visible("#itin svg.profil"), "itinéraire : le profil s'affiche après le point de départ")
                await pg.mouse.click(box["x"] + box["width"]*0.45, box["y"] + box["height"]*0.3)
                await pg.wait_for_timeout(900)
                nb = demandes[-1].count("%7C") + demandes[-1].count("|") + 1 if demandes else 0
                ok(await pg.locator(".etape-ic").count() == 1 and nb == 3, f"itinéraire : un clic ajoute un point de passage et le trajet passe par lui ({nb} points)")
                z = await pg.locator("#itin svg.profil .zone").bounding_box()
                await pg.mouse.move(z["x"] + z["width"]*0.5, z["y"] + z["height"]*0.5)
                await pg.wait_for_timeout(200)
                ok(await pg.evaluate("!document.querySelector('#itin .curseur').hidden") and "km" in await pg.evaluate("document.querySelector('#itin .curseur .bt').textContent"),
                   "itinéraire : le curseur du profil indique distance et altitude, et suit le trajet sur la carte")
                await pg.screenshot(path=str(CAPT / f"{nom}-itineraire.png"))
                await pg.click("#itinSave")
                await pg.wait_for_timeout(300)
                ok(await pg.evaluate("JSON.parse(localStorage.getItem('cabanes-traces')).length") == 1, "itinéraire : « Enregistrer mon tracé » le garde")
                await pg.evaluate("location.hash = '#profil'")
                await pg.wait_for_timeout(400)
                ok(await pg.locator(".traces-l li").count() == 1, "Mon carnet : le tracé apparaît dans « Mes tracés »")
            ok(not errs, "aucune erreur JavaScript" + (f" : {errs[:3]}" if errs else ""))
            await ctx.close()
        print("Compte en ligne (réponses du serveur simulées)")
        for etat, attendu in [({"ouvert": False}, None), ({"ouvert": True, "compte": None}, "Se connecter avec Google"),
                              ({"ouvert": True, "compte": {"pseudo": "Coco", "role": "randonneur", "emailMasque": "co•••@example.com"}}, "Connecté")]:
            ctx = await b.new_context()
            await bloquer_exterieur(ctx, base)
            def fabrique(etat):
                async def api(route):
                    u = route.request.url
                    corps = etat if u.endswith("/api/moi") else {"carnet": {"pseudo": "Coco", "medailles": {"hiver": {"niv": 3}}, "favoris": []}}
                    await route.fulfill(status=200 if etat.get("ouvert") else 503, content_type="application/json", body=json.dumps(corps))
                return api
            await ctx.route(base + "api/**", fabrique(etat))
            pg, errs = await ctx.new_page(), []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto(base + "index.html#profil")
            await pg.wait_for_timeout(1200)
            if await pg.is_visible("#modalBienvenue"):
                await pg.click("[data-bv=ok]")
            txt = await pg.evaluate("document.querySelector('#profilCorps').innerText")
            if attendu is None:
                ok("Se connecter" not in txt and not errs, "comptes fermés : rien ne change dans Mon carnet")
            else:
                ok(attendu in txt and not errs, f"comptes ouverts : « {attendu} » affiché" + (f" ({errs[:1]})" if errs else ""))
            if attendu == "Connecté":
                nv = await pg.evaluate("document.querySelector('[data-med=hiver] small').innerText")
                ok(nv == "Niveau III", f"à la connexion, les médailles du compte rejoignent celles du navigateur ({nv})")
            await ctx.close()
        print("Contributions en ligne et modération (serveur simulé)")
        ctx = await b.new_context()
        await bloquer_exterieur(ctx, base)
        recus = []
        async def api_mod(route):
            u, req = route.request.url, route.request
            if "/api/photo/" in u:   # une petite image pour les vignettes
                return await route.fulfill(status=200, content_type="image/png", body=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=="))
            if req.method == "POST":
                if "/photos" in u:
                    recus.append((u.split("/api/")[1], req.headers.get("content-type"))); corps = {"ok": True, "n": 1}
                else:
                    recus.append((u.split("/api/")[1], req.post_data_json)); corps = {"ok": True, "id": 42}
            elif u.endswith("/api/moi"):
                corps = {"ouvert": True, "photos": True, "compte": {"pseudo": "Coco", "role": "moderation", "emailMasque": "co•••@example.com"}}
            elif u.endswith("/api/publiees"):
                corps = {"contributions": [{"id": "w1", "t": "avis", "cabId": "xl-lhurs", "pseudo": "Léa", "date": "2026-08", "note": 4, "reco": True, "texte": "Très belle nuit.", "photos": ["/api/photo/publiees/1/abc.jpg"]}]}
            elif u.endswith("/api/sorties"):
                import datetime as dt
                j = lambda n: (dt.date.today() + dt.timedelta(days=n)).isoformat()
                corps = {"sorties": [
                    {"id": 5, "cabId": "xl-lhurs", "cabNom": "Cabane de Lhurs", "debut": j(12), "fin": j(13), "places": 2, "acceptes": 0, "complet": False, "niveau": "Tranquille",
                     "texte": "Montée le samedi depuis Lescun, nuit à Lhurs, retour le dimanche.", "statut": "ouverte", "auteur": {"pseudo": "Max", "titre": "Contemplatif", "photo": ""},
                     "participants": [], "estAuteur": False, "cree": "2026-12-20T10:00:00Z"},
                    {"id": 6, "cabId": "xl-lhurs", "cabNom": "Cabane de Lhurs", "debut": j(20), "fin": j(20), "places": 3, "acceptes": 1, "complet": False, "niveau": "",
                     "texte": "Aller-retour à la journée avec nuit sur place si la météo le permet.", "statut": "ouverte", "auteur": {"pseudo": "Coco", "titre": "", "photo": ""},
                     "participants": [{"pseudo": "Léa", "titre": "", "photo": ""}], "estAuteur": True, "contact": "06 00 00 00 00", "cree": "2026-12-21T10:00:00Z",
                     "demandes": [{"id": 61, "statut": "attente", "message": "Partante, je monte souvent dans le coin !", "profil": {"pseudo": "Nina", "titre": "", "photo": ""}, "contact": ""},
                                  {"id": 62, "statut": "acceptee", "message": "Avec plaisir.", "profil": {"pseudo": "Léa", "titre": "", "photo": ""}, "contact": "lea@exemple.fr"}]}]}
            elif "/api/admin/sorties" in u:
                corps = {"sorties": [{"id": 9, "cabId": "xl-lhurs", "cabNom": "Cabane de Lhurs", "debut": "2027-02-06", "fin": "2027-02-07", "places": 2, "niveau": "", "acceptes": 0,
                                      "texte": "Nuit d'hiver à Lhurs, raquettes.", "statut": "attente", "auteur": {"pseudo": "Paul", "titre": "", "photo": ""}, "signalements": [], "cree": "2026-12-22T10:00:00Z"}]}
            elif "/api/admin/contributions" in u:
                st = u.split("statut=")[-1]
                corps = {"contributions": [{"id": 3, "statut": "publiee", "t": "avis", "cabId": "xl-lhurs", "pseudo": "Léa", "note": 4, "texte": "Très belle nuit.", "cree": "2026-12-01T10:00:00Z", "photos": ["publiees/3/abc.jpg"]}] if st == "publiee" else []}
            elif u.endswith("/api/admin/comptes"):
                corps = {"comptes": [{"id": 1, "pseudo": "Coco", "emailMasque": "co•••@gmail.com", "role": "moderation", "cree": "2026-12-01", "vu": "2026-12-14", "contributions": 2, "publiees": 1},
                                     {"id": 2, "pseudo": "Léa", "emailMasque": "le•••@gmail.com", "role": "randonneur", "cree": "2026-12-02", "vu": "2026-12-10", "contributions": 1, "publiees": 1}]}
            elif u.endswith("/api/moderation"):
                corps = {"attente": [{"id": 7, "t": "avis", "cabId": "xl-lhurs", "pseudo": "Max", "date": "2026-09", "note": 5, "texte": "Super.", "cree": 1765000000000, "photos": ["attente/7/xyz.jpg"]},
                                     {"id": 8, "t": "prop", "pseudo": "Nina", "texte": "Petite cabane au-dessus du lac.", "cree": 1765000000000, "prop": {"nom": "Cabane du Lac Bleu", "lat": 42.9, "lng": 0.1, "alt": 1950, "lien": "https://www.refuges.info/point/123"}},
                                     {"id": 9, "t": "corr", "cabId": "xl-lhurs", "pseudo": "Paul", "texte": "8 places, pas 6.", "quoi": ["places"], "cree": 1765000000000}]}
            else:
                corps = {"carnet": None}
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(corps))
        await ctx.route(base + "api/**", api_mod)
        pg, errs = await ctx.new_page(), []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(base + "index.html#c=xl-lhurs")
        await pg.wait_for_timeout(1500)
        if await pg.is_visible("#modalBienvenue"):
            await pg.click("[data-bv=ok]")
        txt = await pg.evaluate("document.querySelector('#detail').textContent")
        ok("Léa" in txt and "2 avis" in txt, "un avis validé en ligne s'affiche sur la fiche et compte dans la note")
        ok(await pg.locator("#detHero img[src='/api/photo/publiees/1/abc.jpg']").count() == 1, "la photo d'un avis publié s'affiche en tête de fiche")
        ok(await pg.locator("#detail .galerie img[src='/api/photo/publiees/1/abc.jpg']").count() == 1, "et sous l'avis, en vignette")
        await pg.goto(base + "index.html#profil")
        await pg.wait_for_timeout(900)
        ok(await pg.is_visible("#modListe [data-mod='7']"), "la modératrice voit la contribution en attente dans Mon carnet")
        ok(await pg.locator("#modListe [data-mod='7'] img[src='/api/photo/attente/7/xyz.jpg']").count() == 1, "les photos jointes s'affichent dans la file de modération")
        n_cab = await pg.evaluate("document.querySelector('#modListe [data-mgrp=cabanes] b').textContent")
        await pg.click("#modListe [data-mgrp=cabanes]")
        await pg.wait_for_timeout(300)
        ok(n_cab == "1" and await pg.locator("#modListe [data-mod]").count() == 1 and await pg.is_visible("#modListe [data-mod='8'] [data-mpos]"),
           "administration : les demandes se rangent par type (nouvelles cabanes, modifications…) avec un lien vers l'emplacement")
        await pg.click("#modListe [data-mgrp=modifs]")
        await pg.wait_for_timeout(300)
        ok(await pg.is_visible("#modListe [data-mod='9'] [data-mfiche]"), "administration : une demande de modification ouvre la fiche concernée")
        await pg.click("#modListe [data-mgrp=tout]")
        await pg.wait_for_timeout(300)
        await pg.click("#modListe [data-mod='7'] [data-dec=publier]")
        await pg.wait_for_timeout(600)
        ok(any(r[0] == "moderation/7" and r[1] == {"decision": "publier"} for r in recus), "« Publier » envoie la décision au serveur")
        ok(await pg.locator('#tabs [data-page="profil"] .badge-mod').count() == 1, "un compteur sur « Mon carnet » signale ce qu'il y a à modérer")
        await pg.click("#adTabs [data-ad=publiee]"); await pg.wait_for_timeout(600)
        await pg.fill("[data-adc='3'] [data-champ=texte]", "Très belle nuit, poêle neuf.")
        await pg.click("[data-adc='3'] [data-adact=enregistrer]"); await pg.wait_for_timeout(500)
        ok(any(r[0] == "admin/contributions/3" and r[1].get("action") == "modifier" and r[1].get("texte") == "Très belle nuit, poêle neuf." for r in recus), "Administration : on corrige un avis publié")
        await pg.click("[data-adc='3'] [data-adact=retiree]"); await pg.wait_for_timeout(500)
        ok(any(r[0] == "admin/contributions/3" and r[1] == {"action": "statut", "statut": "retiree"} for r in recus), "Administration : on retire un avis du site")
        await pg.click("#adTabs [data-ad=membres]"); await pg.wait_for_timeout(600)
        ok(await pg.locator("[data-cpt='2'] [data-bloque='1']").count() == 1 and await pg.locator("[data-cpt='1'] [data-bloque]").count() == 0, "Administration : on peut bloquer un membre, pas l'administration")
        await pg.click("#adTabs [data-ad=sauvegarde]"); await pg.wait_for_timeout(300)
        ok(await pg.locator("a[href='/api/admin/sauvegarde']").count() == 1, "Administration : la sauvegarde se télécharge")
        await pg.screenshot(path=str(CAPT / "bureau-administration.png"), full_page=False)
        await pg.screenshot(path=str(CAPT / "bureau-moderation.png"), full_page=False)
        # modération d'une annonce de sortie
        await pg.click("#adTabs [data-ad=attente]"); await pg.wait_for_timeout(800)
        ok(await pg.is_visible("#modListe [data-mod-sortie='9']"), "Sorties : une annonce à relire apparaît dans « À modérer »")
        await pg.click("#modListe [data-mod-sortie='9'] [data-sdec=ouverte]"); await pg.wait_for_timeout(500)
        ok(any(r[0] == "admin/sorties/9" and r[1] == {"statut": "ouverte"} for r in recus), "Sorties : la modération publie une annonce")
        # la page des sorties
        await pg.click('#tabs [data-page="sorties"]'); await pg.wait_for_timeout(800)
        ok(await pg.is_visible("#sortiesCorps .so-regles") and await pg.locator("#sortiesCorps [data-sid]").count() == 1, "Sorties : les règles et la sortie à rejoindre s'affichent")
        ok("0/2" in await pg.inner_text("[data-sid='5'] .so-jauge"), "Sorties : le compteur de places (0/2)")
        ok(await pg.locator('#tabs [data-page="sorties"] .badge-mod').count() == 1, "Sorties : un compteur signale les demandes à traiter")
        await pg.click("[data-sid='5'] [data-so-ouvrir]"); await pg.wait_for_timeout(300)
        await pg.fill("#sd-msg-5", "Je monte souvent en Aspe, rythme tranquille."); await pg.fill("#sd-ct-5", "moi@exemple.fr")
        await pg.check("[data-sid='5'] [data-so-majeur]"); await pg.click("[data-sid='5'] [data-so-demande] [type=submit]"); await pg.wait_for_timeout(600)
        ok(any(r[0] == "sorties/5/demande" and r[1].get("majeur") is True and r[1].get("contact") == "moi@exemple.fr" for r in recus), "Sorties : on demande une place, en privé")
        await pg.click("[data-so-vue=mes]"); await pg.wait_for_timeout(400)
        ok("lea@exemple.fr" in await pg.inner_text("[data-sid='6']") and await pg.locator("[data-sid='6'] [data-iid='61'] [data-so-dec=accepter]").count() == 1,
           "Sorties : l'organisateur voit les demandes et le contact des personnes acceptées seulement")
        await pg.click("[data-sid='6'] [data-iid='61'] [data-so-dec=accepter]"); await pg.wait_for_timeout(500)
        ok(any(r[0] == "sorties/6/demandes/61" and r[1] == {"decision": "accepter"} for r in recus), "Sorties : l'organisateur accepte une demande")
        await pg.screenshot(path=str(CAPT / "bureau-sorties.png"))
        await pg.click("#soNouvelle"); await pg.wait_for_timeout(300)
        await pg.select_option("#so-cab", "xl-lhurs"); await pg.fill("#so-debut", (__import__("datetime").date.today() + __import__("datetime").timedelta(days=30)).isoformat())
        await pg.fill("#so-texte", "Montée tranquille au coucher du soleil, nuit à la cabane."); await pg.fill("#so-contact", "06 11 22 33 44")
        await pg.check("#so-majeur"); await pg.check("#so-particuliers"); await pg.click("#soForm [type=submit]"); await pg.wait_for_timeout(600)
        prop = [r for r in recus if r[0] == "sorties"]
        ok(prop and prop[-1][1].get("cabId") == "xl-lhurs" and prop[-1][1].get("entreParticuliers") is True and prop[-1][1].get("places") == 2, "Sorties : on propose une sortie (cabane, dates, places, règles acceptées)")
        await pg.goto(base + "index.html#c=xl-lhurs"); await pg.wait_for_timeout(1500)
        ok(await pg.locator("#detSorties [data-so-voir]").count() == 2, "Sorties : la fiche de la cabane montre les sorties prévues")
        # envoyer un avis avec une photo : réduite dans le navigateur puis envoyée en JPEG
        await pg.goto(base + "index.html#participer"); await pg.wait_for_timeout(700)
        await pg.click(".tabs2 [data-pm=avis]"); await pg.wait_for_timeout(300)
        ok(await pg.is_visible("#x-photosEnLigne"), "connecté, on peut joindre des photos à son avis")
        png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==")
        await pg.set_input_files("#x-photos", files=[{"name": "cabane.png", "mimeType": "image/png", "buffer": png}])
        await pg.fill("#s-cab", "Cabane de Lhurs"); await pg.fill("#x-texte", "Belle nuit, poêle qui tire bien.")
        await pg.fill("#x-pseudo", "Coco"); await pg.check("#x-ok"); await pg.click("#partEnvoyer"); await pg.wait_for_timeout(1500)
        envoi_photo = [r for r in recus if r[0] == "contributions/42/photos"]
        ok(len(envoi_photo) == 1 and envoi_photo[0][1] == "image/jpeg", f"la photo part après l'avis, réenregistrée en JPEG {envoi_photo}")
        ok("avec 1 photo" in await pg.evaluate("document.getElementById('partOk').textContent"), "le message de confirmation compte la photo envoyée")
        ok(not errs, "aucune erreur JavaScript" + (f" : {errs[:3]}" if errs else ""))
        await ctx.close()
        print("Hors ligne")
        ctx = await b.new_context(viewport={"width": 1366, "height": 820})
        await bloquer_exterieur(ctx, base)
        pg, errs = await ctx.new_page(), []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(base + "index.html"); await pg.wait_for_timeout(800)
        actif = await pg.evaluate("navigator.serviceWorker ? Promise.race([navigator.serviceWorker.ready.then(r => !!r.active), new Promise(r => setTimeout(() => r(false), 4000))]) : false")
        ok(actif, "hors ligne : le site s'enregistre dans le navigateur")
        await pg.reload(); await pg.wait_for_timeout(800)   # la page passe une fois par le service worker, qui la garde
        await ctx.set_offline(True)
        try:
            await pg.reload(); await pg.wait_for_timeout(1200)
            n = await pg.evaluate("document.querySelectorAll('#list .card').length")
            ok(n > 0 and await pg.is_visible("#bandeauHorsLigne"), f"hors ligne : sans réseau, la page et ses {n} cabanes restent lisibles, avec un bandeau")
        except Exception as e:
            ok(False, f"hors ligne : la page ne se recharge pas sans réseau ({e})")
        await ctx.set_offline(False)
        ok(not errs, "aucune erreur JavaScript" + (f" : {errs[:3]}" if errs else ""))
        await ctx.close()
        print("Écran d'accueil (panorama 3D)")
        for nom, vue in [("bureau", {"width": 1366, "height": 820}), ("mobile", {"width": 390, "height": 800})]:
            ctx = await b.new_context(viewport=vue, is_mobile=nom == "mobile", has_touch=nom == "mobile")
            await bloquer_exterieur(ctx, base, accueil=True)
            pg, errs = await ctx.new_page(), []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto(base + "index.html")
            webgl = await pg.evaluate("!!document.createElement('canvas').getContext('webgl2')")
            if not webgl:
                ok(await pg.is_hidden("#accueil"), f"{nom} : sans WebGL 2, pas d'écran d'accueil, la carte s'affiche directement")
                await ctx.close(); continue
            ok(await pg.is_visible("#accueil"), f"{nom} : l'écran d'accueil s'affiche à l'arrivée")
            ok(await pg.evaluate("document.body.classList.contains('accueil-ouvert') && !document.getElementById('accueil').hidden"), f"{nom} : l'accueil est décidé avant l'affichage de la carte")
            await pg.wait_for_function("document.querySelector('#accueil').classList.contains('pret')", timeout=20000)
            await pg.wait_for_timeout(5500)
            await pg.screenshot(path=str(CAPT / f"{nom}-accueil.png"))
            await pg.click("[data-moment=nuit]"); await pg.wait_for_timeout(300)
            ok("nuit" in await pg.evaluate("document.getElementById('acM').textContent") and await pg.evaluate("document.getElementById('accueil').classList.contains('nuit')"), f"{nom} : on peut voir la chaîne de nuit")
            await pg.click("[data-moment=maintenant]")
            await pg.evaluate("Accueil.aller(152)"); await pg.wait_for_timeout(3500)
            noms = await pg.evaluate("Accueil.sommetsLegendes()")
            ok("Vignemale" in noms, f"{nom} : les sommets visibles sont légendés ({', '.join(noms) or 'aucun'})")
            villes = await pg.evaluate("Accueil.villesLegendees()")
            ok(len(villes) > 0, f"{nom} : les villes visibles sont indiquées ({', '.join(villes) or 'aucune'})")
            reg = await pg.evaluate("document.getElementById('acRegion').textContent")
            ok(bool(reg), f"{nom} : la frise indique la région traversée ({reg})")
            mesure = await pg.evaluate("(() => { const r = document.querySelector('#accueil .ac-entrer').getBoundingClientRect(), f = document.getElementById('acFrise').getBoundingClientRect(); return [r.right <= innerWidth, f.left >= 0 && f.right <= innerWidth, r.bottom <= f.top || r.top >= f.bottom]; })()")
            ok(all(mesure), f"{nom} : boutons et frise tiennent dans l'écran sans se chevaucher {mesure}")
            await pg.click("[data-cote='-1']"); await pg.wait_for_timeout(5000)
            cote = await pg.evaluate("[Accueil.cote(), document.querySelector('#acFrise .bas span').textContent, document.querySelector(\"[data-cote='-1']\").getAttribute('aria-pressed')]")
            ok(cote == [-1, "Atlantique", "true"], f"{nom} : « Vue depuis Espagne » fait survoler la chaîne et la montre depuis l'Espagne {cote}")
            await pg.click("[data-cote='1']"); await pg.wait_for_timeout(5000)
            ok(await pg.evaluate("Accueil.cote()") == 1, f"{nom} : et on revient côté France")
            await pg.click("#acEntrer")
            await pg.wait_for_timeout(1900)
            ok(await pg.is_hidden("#accueil") and await pg.is_visible("#map"), f"{nom} : « Entrer sur la carte » plonge vers la carte")
            vu = await pg.evaluate("sessionStorage.getItem('cabanes-accueil-vu')")
            ok(vu == "1", f"{nom} : l'écran d'accueil n'est montré qu'une fois par session")
            logo = ".rail-brand" if nom == "bureau" else ".brand-m"
            if await pg.is_visible("#modalBienvenue"): await pg.click("[data-bv=ok]")
            await pg.click(logo); await pg.wait_for_load_state("load"); await pg.wait_for_timeout(800)
            ok(await pg.is_visible("#accueil"), f"{nom} : un clic sur le logo rouvre le panorama")
            ok(not errs, f"{nom} : aucune erreur JavaScript" + (f" : {errs[:3]}" if errs else ""))
            await ctx.close()
        ctx = await b.new_context(); await bloquer_exterieur(ctx, base, accueil=True)
        pg = await ctx.new_page(); await pg.goto(base + "index.html#culture"); await pg.wait_for_timeout(600)
        ok(await pg.is_hidden("#accueil"), "avec une ancre (lien vers une page ou une cabane), on arrive directement dessus")
        await ctx.close()
        print("Carnet personnel vierge")
        ctx = await b.new_context()
        await bloquer_exterieur(ctx, base)
        pg, errs = await ctx.new_page(), []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(base + "carnet.html")
        await pg.wait_for_timeout(1200)
        ok(not await pg.evaluate("document.body.classList.contains('partage')"), "mode carnet actif")
        ok(not errs, "aucune erreur JavaScript" + (f" : {errs[:3]}" if errs else ""))
        await b.close()
    print()
    if echecs:
        sys.exit(f"{len(echecs)} vérification(s) en échec.")
    print("Tout est bon. Captures : tests/captures/")


if __name__ == "__main__":
    asyncio.run(main())
