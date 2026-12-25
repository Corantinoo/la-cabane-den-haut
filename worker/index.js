/* Serveur des cabanes d'en haut (Cloudflare Worker).
   Il sert le site (dossier dist/) et, sous /api/, les comptes : connexion avec Google, session, carnet synchronisé.
   Aucune dépendance, aucune étape de compilation.

   Réglages (tableau de bord Cloudflare > Workers > lebontoit > Paramètres) :
   - liaison D1 « DB » vers la base des comptes (voir wrangler.jsonc) ;
   - variable GOOGLE_CLIENT_ID et secret GOOGLE_CLIENT_SECRET (identifiants OAuth Google, type « Application Web »).
   Sans ces réglages, le site marche comme avant et /api/ répond que les comptes ne sont pas encore ouverts.

   Photos (facultatif) : liaison R2 « PHOTOS » vers le stockage cabanes-photos. Une photo jointe à une contribution reste
   privée (visible de la seule modération) tant qu'elle n'est pas publiée ; refusée, elle est effacée.

   Données personnelles gardées : l'identifiant Google (sub), l'e-mail (jamais affiché, sert à te joindre et à
   supprimer le compte), le pseudo choisi et le carnet (pseudo, titre, photo de profil, médailles, favoris, tracés),
   et les sorties partagées qu'on publie ou rejoint (avec le moyen de contact donné, montré seulement après accord). Rien d'autre. */

const SESSION_JOURS = 60;
const TAILLE_CARNET_MAX = 400_000;   // octets : un carnet de profil tient en quelques Ko
const COOKIE = "cdh_session";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS comptes (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     google_sub TEXT UNIQUE NOT NULL,
     email TEXT NOT NULL,
     pseudo TEXT NOT NULL DEFAULT '',
     role TEXT NOT NULL DEFAULT 'randonneur',
     carnet TEXT NOT NULL DEFAULT '{}',
     cree TEXT NOT NULL,
     vu TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (
     jeton_hache TEXT PRIMARY KEY,
     compte_id INTEGER NOT NULL REFERENCES comptes(id) ON DELETE CASCADE,
     expire TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS sessions_compte ON sessions(compte_id)`,
  `CREATE TABLE IF NOT EXISTS contributions (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     compte_id INTEGER REFERENCES comptes(id) ON DELETE SET NULL,
     type TEXT NOT NULL,
     cabane_id TEXT NOT NULL DEFAULT '',
     pseudo TEXT NOT NULL,
     contenu TEXT NOT NULL,
     statut TEXT NOT NULL DEFAULT 'attente',
     cree TEXT NOT NULL,
     decide TEXT)`,
  `CREATE INDEX IF NOT EXISTS contributions_statut ON contributions(statut)`,
  `CREATE TABLE IF NOT EXISTS sorties (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     compte_id INTEGER NOT NULL REFERENCES comptes(id) ON DELETE CASCADE,
     cab_id TEXT NOT NULL,
     cab_nom TEXT NOT NULL,
     date_debut TEXT NOT NULL,
     date_fin TEXT NOT NULL,
     places INTEGER NOT NULL,
     niveau TEXT NOT NULL DEFAULT '',
     texte TEXT NOT NULL,
     contact TEXT NOT NULL,
     statut TEXT NOT NULL DEFAULT 'attente',
     signalements TEXT NOT NULL DEFAULT '[]',
     cree TEXT NOT NULL,
     maj TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS sorties_statut ON sorties(statut, date_fin)`,
  `CREATE TABLE IF NOT EXISTS inscriptions (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     sortie_id INTEGER NOT NULL REFERENCES sorties(id) ON DELETE CASCADE,
     compte_id INTEGER NOT NULL REFERENCES comptes(id) ON DELETE CASCADE,
     message TEXT NOT NULL,
     contact TEXT NOT NULL,
     statut TEXT NOT NULL DEFAULT 'attente',
     cree TEXT NOT NULL,
     maj TEXT NOT NULL,
     UNIQUE(sortie_id, compte_id))`,
];
const TYPES_CONTRIB = ["avis", "sig", "corr", "prop", "culture"];
const PUBLIABLES = ["avis", "sig"];     // les autres se traitent dans le carnet de Corantin
const PAR_JOUR_MAX = 20;
const PHOTOS_MAX = 4;                       // par contribution
const PHOTO_OCTETS_MAX = 2_500_000;         // le navigateur les réduit à ~1 600 px avant l'envoi
const PHOTO_TYPES = { "image/jpeg": "jpg", "image/webp": "webp" };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    try {
      return await api(req, env, url);
    } catch (e) {
      console.error(e);
      return json({ erreur: "Le serveur a eu un problème. Réessaie dans un moment." }, 500);
    }
  },
};

async function api(req, env, url) {
  const p = url.pathname;
  if (!env.DB || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET)
    return json({ ouvert: false, erreur: "Les comptes ne sont pas encore ouverts sur ce site." }, 503);
  await schema(env);

  // Toute requête qui modifie quelque chose doit venir du site lui-même
  if (req.method !== "GET" && req.headers.get("Origin") !== url.origin)
    return json({ erreur: "Requête refusée." }, 403);

  if (p === "/api/moi" && req.method === "GET") {
    const c = await compteConnecte(req, env);
    return json({ ouvert: true, photos: !!env.PHOTOS, compte: c ? publicDe(c, env) : null });
  }
  if (p === "/api/connexion/google" && req.method === "GET") return debutGoogle(url, env);
  if (p === "/api/connexion/google/retour" && req.method === "GET") return retourGoogle(req, url, env);
  if (p === "/api/deconnexion" && req.method === "POST") {
    const j = jeton(req);
    if (j) await env.DB.prepare("DELETE FROM sessions WHERE jeton_hache = ?").bind(await hache(j)).run();
    return json({ ok: true }, 200, { "Set-Cookie": cookie("", 0) });
  }
  if (p === "/api/carnet") {
    const c = await compteConnecte(req, env);
    if (!c) return json({ erreur: "Connecte-toi d'abord." }, 401);
    if (req.method === "GET") return json({ carnet: JSON.parse(c.carnet || "{}"), pseudo: c.pseudo });
    if (req.method === "PUT") {
      const texte = await req.text();
      if (texte.length > TAILLE_CARNET_MAX) return json({ erreur: "Carnet trop volumineux." }, 413);
      let d; try { d = JSON.parse(texte); } catch { return json({ erreur: "Carnet illisible." }, 400); }
      const carnet = nettoyerCarnet(d);
      const pseudo = String(carnet.pseudo || "").slice(0, 40);
      await env.DB.prepare("UPDATE comptes SET carnet = ?, pseudo = ?, vu = ? WHERE id = ?")
        .bind(JSON.stringify(carnet), pseudo, maintenant(), c.id).run();
      return json({ ok: true });
    }
  }
  /* Contributions : envoyées par un compte connecté, relues par Corantin avant toute publication */
  if (p === "/api/contributions" && req.method === "POST") {
    const c = await compteConnecte(req, env);
    if (!c) return json({ erreur: "Connecte-toi pour envoyer directement." }, 401);
    if (c.role === "bloque") return json({ erreur: "Ton compte ne peut plus envoyer de contributions. Écris au site si tu penses que c'est une erreur." }, 403);
    const texte = await req.text();
    if (texte.length > 20_000) return json({ erreur: "Message trop long." }, 413);
    let d; try { d = JSON.parse(texte); } catch { return json({ erreur: "Message illisible." }, 400); }
    const x = nettoyerContrib(d);
    if (!x) return json({ erreur: "Contribution incomplète." }, 400);
    const hier = new Date(Date.now() - 864e5).toISOString();
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM contributions WHERE compte_id = ? AND cree > ?").bind(c.id, hier).first();
    if (n.n >= PAR_JOUR_MAX) return json({ erreur: "Tu as beaucoup contribué aujourd'hui : réessaie demain." }, 429);
    await env.DB.prepare("INSERT INTO contributions (compte_id, type, cabane_id, pseudo, contenu, cree) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(c.id, x.t, x.cabId || "", x.pseudo, JSON.stringify(x), maintenant()).run();
    const id = (await env.DB.prepare("SELECT MAX(id) AS id FROM contributions WHERE compte_id = ?").bind(c.id).first()).id;
    return json({ ok: true, id });
  }
  /* Photo jointe à une contribution encore en attente, par son auteur */
  const ph = p.match(/^\/api\/contributions\/(\d+)\/photos$/);
  if (ph && req.method === "POST") {
    if (!env.PHOTOS) return json({ erreur: "Les photos ne sont pas encore ouvertes." }, 503);
    const c = await compteConnecte(req, env);
    if (!c) return json({ erreur: "Connecte-toi d'abord." }, 401);
    const row = await env.DB.prepare("SELECT id, contenu FROM contributions WHERE id = ? AND compte_id = ? AND statut = 'attente'").bind(+ph[1], c.id).first();
    if (!row) return json({ erreur: "Contribution introuvable." }, 404);
    const type = (req.headers.get("Content-Type") || "").split(";")[0].trim(), ext = PHOTO_TYPES[type];
    if (!ext) return json({ erreur: "Format de photo non accepté (JPEG ou WebP)." }, 415);
    const corps = await req.arrayBuffer();
    if (!corps.byteLength || corps.byteLength > PHOTO_OCTETS_MAX) return json({ erreur: "Photo trop lourde." }, 413);
    if (!signatureImage(new Uint8Array(corps), ext)) return json({ erreur: "Ce fichier n'est pas une photo." }, 415);
    const x = JSON.parse(row.contenu); x.photos = Array.isArray(x.photos) ? x.photos : [];
    if (x.photos.length >= PHOTOS_MAX) return json({ erreur: `${PHOTOS_MAX} photos au plus par message.` }, 413);
    const cle = `attente/${row.id}/${aleatoire(9)}.${ext}`;
    await env.PHOTOS.put(cle, corps, { httpMetadata: { contentType: type } });
    x.photos.push(cle);
    await env.DB.prepare("UPDATE contributions SET contenu = ? WHERE id = ?").bind(JSON.stringify(x), row.id).run();
    return json({ ok: true, n: x.photos.length });
  }
  /* Lire une photo : publiée = pour tous ; en attente = modération seulement */
  const lire = p.match(/^\/api\/photo\/((?:attente|publiees)\/\d+\/[\w-]+\.(?:jpg|webp))$/);
  if (lire && req.method === "GET") {
    if (!env.PHOTOS) return json({ erreur: "Photos indisponibles." }, 404);
    if (lire[1].startsWith("attente/") && !estAdmin(await compteConnecte(req, env), env)) return json({ erreur: "Réservé à la modération." }, 403);
    const o = await env.PHOTOS.get(lire[1]);
    if (!o) return json({ erreur: "Photo introuvable." }, 404);
    return new Response(o.body, { headers: { "Content-Type": o.httpMetadata?.contentType || "image/jpeg",
      "Cache-Control": lire[1].startsWith("publiees/") ? "public, max-age=604800, immutable" : "private, no-store", "X-Content-Type-Options": "nosniff" } });
  }
  if (p === "/api/publiees" && req.method === "GET") {
    const r = await env.DB.prepare("SELECT id, type, contenu, decide FROM contributions WHERE statut = 'publiee' ORDER BY id").all();
    const l = r.results.map(row => { const x = JSON.parse(row.contenu); return publiable(row.id, x); }).filter(Boolean);
    return json({ contributions: l }, 200, { "Cache-Control": "public, max-age=60" });
  }
  if (p === "/api/moderation" && req.method === "GET") {
    const c = await compteConnecte(req, env);
    if (!estAdmin(c, env)) return json({ erreur: "Réservé à la modération." }, 403);
    const r = await env.DB.prepare("SELECT id, type, cabane_id, pseudo, contenu, cree FROM contributions WHERE statut = 'attente' ORDER BY id").all();
    return json({ attente: r.results.map(row => ({ id: row.id, cree: row.cree, ...JSON.parse(row.contenu) })) });
  }
  const mod = p.match(/^\/api\/moderation\/(\d+)$/);
  if (mod && req.method === "POST") {
    const c = await compteConnecte(req, env);
    if (!estAdmin(c, env)) return json({ erreur: "Réservé à la modération." }, 403);
    let d; try { d = await req.json(); } catch { d = {}; }
    const row = await env.DB.prepare("SELECT type, contenu FROM contributions WHERE id = ? AND statut = 'attente'").bind(+mod[1]).first();
    if (!row) return json({ erreur: "Déjà traitée ou introuvable." }, 404);
    const statut = d.decision === "publier" ? (PUBLIABLES.includes(row.type) ? "publiee" : "traitee") : d.decision === "refuser" ? "refusee" : null;
    if (!statut) return json({ erreur: "Décision inconnue." }, 400);
    // les photos suivent la décision : publiées avec l'avis, effacées sinon
    const x = JSON.parse(row.contenu), avant = Array.isArray(x.photos) ? x.photos : [];
    if (avant.length && env.PHOTOS){
      const apres = [];
      for (const cle of avant){
        if (statut === "publiee"){ const o = await env.PHOTOS.get(cle); if (o){ const n = cle.replace(/^attente\//, "publiees/"); await env.PHOTOS.put(n, await o.arrayBuffer(), { httpMetadata: o.httpMetadata }); apres.push(n); } }
        await env.PHOTOS.delete(cle);
      }
      x.photos = apres;
    }
    await env.DB.prepare("UPDATE contributions SET statut = ?, decide = ?, contenu = ? WHERE id = ?").bind(statut, maintenant(), JSON.stringify(x), +mod[1]).run();
    return json({ ok: true, statut });
  }
  if (p === "/api/sorties" || p.startsWith("/api/sorties/")) return sorties(req, env, p);
  /* ---------- Administration (adresses listées dans MODERATION) ---------- */
  if (p.startsWith("/api/admin/")) {
    const c = await compteConnecte(req, env);
    if (!estAdmin(c, env)) return json({ erreur: "Réservé à l'administration." }, 403);
    return admin(req, env, p, url);
  }
  if (p === "/api/compte" && req.method === "DELETE") {
    const c = await compteConnecte(req, env);
    if (!c) return json({ erreur: "Connecte-toi d'abord." }, 401);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sessions WHERE compte_id = ?").bind(c.id),
      env.DB.prepare("DELETE FROM inscriptions WHERE compte_id = ? OR sortie_id IN (SELECT id FROM sorties WHERE compte_id = ?)").bind(c.id, c.id),
      env.DB.prepare("DELETE FROM sorties WHERE compte_id = ?").bind(c.id),   // ses sorties et ses demandes partent avec lui
      env.DB.prepare("UPDATE contributions SET compte_id = NULL WHERE compte_id = ?").bind(c.id),   // les avis publiés restent, sous leur seul pseudo
      env.DB.prepare("DELETE FROM comptes WHERE id = ?").bind(c.id),
    ]);
    return json({ ok: true }, 200, { "Set-Cookie": cookie("", 0) });
  }
  return json({ erreur: "Adresse inconnue." }, 404);
}

/* ---------- Administration : tout voir, corriger, retirer, supprimer, bloquer, sauvegarder ---------- */
const STATUTS = ["attente", "publiee", "refusee", "traitee", "retiree"];
async function admin(req, env, p, url) {
  if (p === "/api/admin/sorties" && req.method === "GET") {
    const st = url.searchParams.get("statut") || "attente";
    const r = await env.DB.prepare(`SELECT s.*, c.pseudo, c.carnet, (SELECT COUNT(*) FROM inscriptions i WHERE i.sortie_id = s.id AND i.statut = 'acceptee') AS acceptes
      FROM sorties s JOIN comptes c ON c.id = s.compte_id WHERE ${st === "tout" ? "1 = 1" : "s.statut = ?"} ORDER BY s.date_debut DESC LIMIT 500`).bind(...(st === "tout" ? [] : [st])).all();
    return json({ sorties: r.results.map(s => ({ id: s.id, cabId: s.cab_id, cabNom: s.cab_nom, debut: s.date_debut, fin: s.date_fin, places: s.places, niveau: s.niveau,
      texte: s.texte, statut: s.statut, acceptes: s.acceptes, auteur: profilPublic(s), signalements: JSON.parse(s.signalements || "[]").map(x => ({ motif: x.motif, date: x.date })), cree: s.cree })) });
  }
  const ms = p.match(/^\/api\/admin\/sorties\/(\d+)$/);
  if (ms && req.method === "POST") {
    let d = {}; try { d = await req.json(); } catch {}
    if (!["ouverte", "refusee", "retiree"].includes(d.statut)) return json({ erreur: "Statut inconnu." }, 400);
    await env.DB.prepare("UPDATE sorties SET statut = ?, maj = ? WHERE id = ?").bind(d.statut, maintenant(), +ms[1]).run();
    return json({ ok: true });
  }
  if (p === "/api/admin/contributions" && req.method === "GET") {
    const st = url.searchParams.get("statut") || "publiee";
    const r = st === "tout"
      ? await env.DB.prepare("SELECT * FROM contributions ORDER BY id DESC LIMIT 1000").all()
      : await env.DB.prepare("SELECT * FROM contributions WHERE statut = ? ORDER BY id DESC LIMIT 1000").bind(st).all();
    return json({ contributions: r.results.map(row => ({ id: row.id, statut: row.statut, compteId: row.compte_id, cree: row.cree, decide: row.decide, ...JSON.parse(row.contenu) })) });
  }
  const m = p.match(/^\/api\/admin\/contributions\/(\d+)$/);
  if (m) {
    const id = +m[1], row = await env.DB.prepare("SELECT * FROM contributions WHERE id = ?").bind(id).first();
    if (!row) return json({ erreur: "Introuvable." }, 404);
    const x = JSON.parse(row.contenu);
    if (req.method === "DELETE") {   // suppression définitive, photos comprises
      if (env.PHOTOS) for (const k of x.photos || []) await env.PHOTOS.delete(k);
      await env.DB.prepare("DELETE FROM contributions WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }
    if (req.method === "POST") {
      let d; try { d = await req.json(); } catch { d = {}; }
      const s = (v, n) => String(v ?? "").trim().slice(0, n);
      if (d.action === "modifier") {
        if (d.pseudo !== undefined && s(d.pseudo, 40)) x.pseudo = s(d.pseudo, 40);
        if (d.texte !== undefined) x.texte = s(d.texte, 4000);
        if (d.note !== undefined && x.t === "avis") x.note = Math.max(0, Math.min(5, Math.round(+d.note || 0)));
        if (d.etat !== undefined && x.t === "sig") x.etat = s(d.etat, 40);
        if (d.supprimerPhoto) {
          x.photos = (x.photos || []).filter(k => k !== d.supprimerPhoto);
          if (env.PHOTOS) await env.PHOTOS.delete(String(d.supprimerPhoto));
        }
        x.corrige = maintenant();
        await env.DB.prepare("UPDATE contributions SET contenu = ?, pseudo = ? WHERE id = ?").bind(JSON.stringify(x), x.pseudo, id).run();
        return json({ ok: true, contribution: { id, statut: row.statut, ...x } });
      }
      if (d.action === "statut" && STATUTS.includes(d.statut) && d.statut !== "attente") {
        // retirer = cacher du site sans effacer ; remettre = republier (les photos restent où elles sont)
        if (d.statut === "publiee" && !PUBLIABLES.includes(x.t)) return json({ erreur: "Ce type ne se publie pas directement." }, 400);
        if (d.statut === "publiee" && env.PHOTOS && (x.photos || []).some(k => k.startsWith("attente/"))) {
          const apres = [];
          for (const k of x.photos){ if (!k.startsWith("attente/")){ apres.push(k); continue; } const o = await env.PHOTOS.get(k); if (o){ const n = k.replace(/^attente\//, "publiees/"); await env.PHOTOS.put(n, await o.arrayBuffer(), { httpMetadata: o.httpMetadata }); apres.push(n); } await env.PHOTOS.delete(k); }
          x.photos = apres;
        }
        await env.DB.prepare("UPDATE contributions SET statut = ?, decide = ?, contenu = ? WHERE id = ?").bind(d.statut, maintenant(), JSON.stringify(x), id).run();
        return json({ ok: true });
      }
      return json({ erreur: "Action inconnue." }, 400);
    }
  }
  if (p === "/api/admin/comptes" && req.method === "GET") {
    const r = await env.DB.prepare(`SELECT c.id, c.pseudo, c.email, c.role, c.cree, c.vu,
        (SELECT COUNT(*) FROM contributions x WHERE x.compte_id = c.id) AS contributions,
        (SELECT COUNT(*) FROM contributions x WHERE x.compte_id = c.id AND x.statut = 'publiee') AS publiees
      FROM comptes c ORDER BY c.vu DESC LIMIT 2000`).all();
    return json({ comptes: r.results.map(c => ({ id: c.id, pseudo: c.pseudo, emailMasque: masquer(c.email), role: estAdmin(c, env) ? "moderation" : c.role, cree: c.cree, vu: c.vu, contributions: c.contributions, publiees: c.publiees })) });
  }
  const mc = p.match(/^\/api\/admin\/comptes\/(\d+)$/);
  if (mc && req.method === "POST") {
    let d; try { d = await req.json(); } catch { d = {}; }
    const cible = await env.DB.prepare("SELECT * FROM comptes WHERE id = ?").bind(+mc[1]).first();
    if (!cible) return json({ erreur: "Introuvable." }, 404);
    if (estAdmin(cible, env)) return json({ erreur: "On ne bloque pas un compte de l'administration." }, 400);
    await env.DB.prepare("UPDATE comptes SET role = ? WHERE id = ?").bind(d.bloque ? "bloque" : "randonneur", cible.id).run();
    if (d.bloque) await env.DB.prepare("DELETE FROM sessions WHERE compte_id = ?").bind(cible.id).run();
    return json({ ok: true });
  }
  if (p === "/api/admin/sauvegarde" && req.method === "GET") {
    const x = await env.DB.prepare("SELECT * FROM contributions ORDER BY id").all();
    const c = await env.DB.prepare("SELECT id, pseudo, email, role, carnet, cree, vu FROM comptes ORDER BY id").all();
    const so = await env.DB.prepare("SELECT * FROM sorties ORDER BY id").all(), ins = await env.DB.prepare("SELECT * FROM inscriptions ORDER BY id").all();
    const corps = JSON.stringify({ version: 1, date: maintenant(), contributions: x.results.map(r => ({ ...r, contenu: JSON.parse(r.contenu) })),
      comptes: c.results.map(r => ({ ...r, carnet: JSON.parse(r.carnet || "{}") })), sorties: so.results, inscriptions: ins.results }, null, 1);
    return new Response(corps, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="cabanes-sauvegarde-${maintenant().slice(0, 10)}.json"` } });
  }
  return json({ erreur: "Adresse inconnue." }, 404);
}

/* ---------- Connexion avec Google (OpenID Connect, flux « code ») ---------- */

function debutGoogle(url, env) {
  const etat = aleatoire(24);
  const retour = url.searchParams.get("retour") || "/#profil";
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: url.origin + "/api/connexion/google/retour",
    response_type: "code",
    scope: "openid email",
    state: etat,
    prompt: "select_account",
  });
  return new Response(null, {
    status: 302,
    headers: {
      Location: "https://accounts.google.com/o/oauth2/v2/auth?" + q,
      "Set-Cookie": `cdh_etat=${etat}.${encodeURIComponent(retour.startsWith("/") ? retour : "/")}; Path=/api/connexion; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
    },
  });
}

async function retourGoogle(req, url, env) {
  const [etat, retourEnc] = (lireCookie(req, "cdh_etat") || "").split(".");
  const retour = decodeURIComponent(retourEnc || "/");
  if (!etat || etat !== url.searchParams.get("state")) return page("La connexion a expiré ou a été interrompue. Réessaie depuis le site.");
  const code = url.searchParams.get("code");
  if (!code) return page("Connexion annulée.");

  // Échange direct avec Google (en HTTPS, de serveur à serveur) : le jeton reçu ainsi peut être lu sans autre vérification
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: url.origin + "/api/connexion/google/retour", grant_type: "authorization_code",
    }),
  });
  if (!r.ok) return page("Google n'a pas confirmé la connexion. Réessaie.");
  const { id_token } = await r.json();
  const info = JSON.parse(atob(id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  if (info.aud !== env.GOOGLE_CLIENT_ID || !["accounts.google.com", "https://accounts.google.com"].includes(info.iss) || !info.sub)
    return page("Réponse de Google inattendue. Réessaie.");
  if (!info.email || info.email_verified === false) return page("Ton adresse e-mail Google n'est pas vérifiée.");

  const t = maintenant();
  await env.DB.prepare(`INSERT INTO comptes (google_sub, email, cree, vu) VALUES (?, ?, ?, ?)
                        ON CONFLICT(google_sub) DO UPDATE SET email = excluded.email, vu = excluded.vu`)
    .bind(info.sub, info.email, t, t).run();
  const compte = await env.DB.prepare("SELECT id FROM comptes WHERE google_sub = ?").bind(info.sub).first();

  const j = aleatoire(32);
  const expire = new Date(Date.now() + SESSION_JOURS * 864e5).toISOString();
  await env.DB.prepare("INSERT INTO sessions (jeton_hache, compte_id, expire) VALUES (?, ?, ?)").bind(await hache(j), compte.id, expire).run();
  await env.DB.prepare("DELETE FROM sessions WHERE expire < ?").bind(t).run();   // ménage des sessions expirées

  const h = new Headers({ Location: retour.startsWith("/") ? retour : "/" });
  h.append("Set-Cookie", cookie(j, SESSION_JOURS * 86400));
  h.append("Set-Cookie", "cdh_etat=; Path=/api/connexion; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
  return new Response(null, { status: 302, headers: h });
}

/* ---------- Outils ---------- */

let schemaPret = false;
async function schema(env) {
  if (schemaPret) return;
  await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)));
  schemaPret = true;
}

async function compteConnecte(req, env) {
  const j = jeton(req);
  if (!j) return null;
  return env.DB.prepare(`SELECT c.* FROM sessions s JOIN comptes c ON c.id = s.compte_id
                         WHERE s.jeton_hache = ? AND s.expire > ?`).bind(await hache(j), maintenant()).first();
}

/* Ce que le site peut savoir du compte connecté : jamais l'e-mail en entier */
const publicDe = (c, env) => ({ pseudo: c.pseudo, role: estAdmin(c, env) ? "moderation" : "randonneur", emailMasque: masquer(c.email) });
/* La modération est réservée aux adresses listées dans la variable MODERATION (séparées par des virgules) */
const estAdmin = (c, env) => !!c && String(env.MODERATION || "").toLowerCase().split(",").map(x => x.trim()).filter(Boolean).includes(String(c.email).toLowerCase());
const masquer = e => { const [a, d] = String(e).split("@"); return (a.slice(0, 2) + "•••@" + (d || "")); };

/* On ne garde du carnet envoyé que ce qu'on attend, avec des tailles bornées */
function nettoyerCarnet(d) {
  const s = (v, n) => String(v ?? "").slice(0, n);
  const medailles = {};
  for (const [k, v] of Object.entries(d.medailles || {}).slice(0, 100)) {
    if (!/^[a-z0-9]{1,30}$/.test(k)) continue;
    const niv = Math.max(0, Math.min(3, parseInt(v?.niv, 10) || 0));
    if (niv) medailles[k] = { niv, date: /^\d{4}(-\d{2})?$/.test(v?.date || "") ? v.date : "" };
  }
  const favoris = (Array.isArray(d.favoris) ? d.favoris : []).slice(0, 500).map(x => s(x, 60)).filter(x => /^[\w-]+$/.test(x));
  // tracés d'accès dessinés par le randonneur : nombres seulement, 30 tracés de 300 points au plus
  const n = (v, a, b) => { const x = +v; return Number.isFinite(x) && x >= a && x <= b ? x : null; };
  const point = p => Array.isArray(p) && n(p[0], 41, 44) !== null && n(p[1], -3, 4) !== null ? [n(p[0], 41, 44), n(p[1], -3, 4), n(p[2], -100, 5000)] : null;
  const traces = (Array.isArray(d.traces) ? d.traces : []).slice(0, 30).map(t => ({
    id: s(t?.id, 30).replace(/[^\w-]/g, ""), cab: s(t?.cab, 60).replace(/[^\w-]/g, ""), nom: s(t?.nom, 140),
    d: n(t?.d, 0, 200000) ?? 0, up: n(t?.up, 0, 20000) ?? 0, down: n(t?.down, 0, 20000) ?? 0, min: n(t?.min, 0, 10000) ?? 0,
    sentiers: t?.sentiers !== false, date: /^\d{4}-\d{2}-\d{2}$/.test(t?.date || "") ? t.date : "",
    etapes: (Array.isArray(t?.etapes) ? t.etapes : []).slice(0, 40).map(point).filter(Boolean).map(p => p.slice(0, 2)),
    pts: (Array.isArray(t?.pts) ? t.pts : []).slice(0, 300).map(point).filter(Boolean),
  })).filter(t => t.cab && t.pts.length > 1);
  // photo de profil : une petite image JPEG (256 px), rien d'autre
  const photo = typeof d.photo === "string" && d.photo.length <= 120_000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d.photo) ? d.photo : "";
  const vitrine = (Array.isArray(d.vitrine) ? d.vitrine : []).map(x => s(x, 30)).filter(x => /^[a-z0-9]{1,30}$/.test(x)).slice(0, 3);
  return { pseudo: s(d.pseudo, 40), titre: s(d.titre, 80), medailles, favoris, traces, photo, vitrine, maj: maintenant() };
}

/* On ne garde d'une contribution que les champs attendus, bornés */
function nettoyerContrib(d) {
  const s = (v, n) => String(v ?? "").trim().slice(0, n);
  const t = TYPES_CONTRIB.includes(d.t) ? d.t : null;
  const pseudo = s(d.pseudo, 40);
  if (!t || !pseudo) return null;
  const x = { v: 1, t, pseudo, date: /^\d{4}-\d{2}(-\d{2})?$/.test(d.date || "") ? d.date : "", texte: s(d.texte, 4000), envoye: maintenant() };
  if (["avis", "sig", "corr"].includes(t)) { x.cabId = s(d.cabId, 60).replace(/[^\w-]/g, ""); x.cab = s(d.cab, 120); if (!x.cabId && !x.cab) return null; }
  if (t === "sig") { x.etat = s(d.etat, 40); x.pb = (Array.isArray(d.pb) ? d.pb : []).slice(0, 20).map(v => s(v, 60)); }
  if (t === "avis") { x.note = Math.max(0, Math.min(5, Math.round(+d.note || 0))); x.reco = d.reco === true ? true : d.reco === false ? false : null; }
  if (t === "corr") x.quoi = (Array.isArray(d.quoi) ? d.quoi : []).slice(0, 20).map(v => s(v, 60));
  if (t === "prop") { const p = d.prop || {}; x.prop = { nom: s(p.nom, 120), massif: s(p.massif, 80), alt: +p.alt || null, lat: Number.isFinite(+p.lat) && p.lat !== null ? +p.lat : null, lng: Number.isFinite(+p.lng) && p.lng !== null ? +p.lng : null, lien: s(p.lien, 300), type: s(p.type, 40), equip: (Array.isArray(p.equip) ? p.equip : []).slice(0, 20).map(v => s(v, 60)), places: +p.places || null,
      ouverture: ["Toujours ouvert", "Pastorale partagée", "Pastorale hors estive", "Partie hiver ouverte", "Fermé hors saison"].includes(p.ouverture) ? p.ouverture : "",
      saisons: (Array.isArray(p.saisons) ? p.saisons : []).filter(v => ["toutes", "printemps", "ete", "automne", "hiver"].includes(v)) }; if (!x.prop.nom) return null; }
  if (t === "culture") { const c = d.culture || {}; x.culture = { theme: s(c.theme, 40), titre: s(c.titre, 160), source: s(c.source, 300) }; if (!x.culture.titre) return null; }
  if (t !== "sig" && !x.texte) return null;
  return x;
}
/* Ce que le site public montre d'une contribution publiée : jamais le compte, seulement le pseudo */
function publiable(id, x) {
  const photos = (Array.isArray(x.photos) ? x.photos : []).filter(k => k.startsWith("publiees/")).map(k => "/api/photo/" + k);
  if (x.t === "avis") return { id: "w" + id, t: "avis", cabId: x.cabId, pseudo: x.pseudo, date: (x.date || x.envoye).slice(0, 7), note: x.note || 0, reco: x.reco ?? null, texte: x.texte, photos };
  if (x.t === "sig") return { id: "w" + id, t: "sig", cabId: x.cabId, pseudo: x.pseudo, date: (x.date || x.envoye).slice(0, 7), etat: x.etat || "", pb: x.pb || [], texte: x.texte, photos };
  return null;
}
/* Les premiers octets disent si c'est vraiment une image JPEG ou WebP */
function signatureImage(o, ext) {
  if (ext === "jpg") return o[0] === 0xFF && o[1] === 0xD8 && o[2] === 0xFF;
  return o.length > 12 && String.fromCharCode(...o.slice(0, 4)) === "RIFF" && String.fromCharCode(...o.slice(8, 12)) === "WEBP";
}
const jeton = req => lireCookie(req, COOKIE);
function lireCookie(req, nom) {
  const m = (req.headers.get("Cookie") || "").match(new RegExp("(?:^|;\\s*)" + nom + "=([^;]*)"));
  return m ? m[1] : "";
}
const cookie = (v, age) => `${COOKIE}=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
const maintenant = () => new Date().toISOString();
function aleatoire(n) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function hache(t) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, "0")).join("");
}
const json = (o, status = 200, extra = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra } });
const page = msg => new Response(
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Connexion</title>
   <body style="font:16px system-ui;max-width:32em;margin:3em auto;padding:0 1em"><p>${msg.replace(/</g, "&lt;")}</p><p><a href="/#profil">Retour au site</a></p>`,
  { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } });

export { nettoyerCarnet, masquer, nettoyerContrib };

/* ---------- Sorties partagées : trouver des compagnons pour une nuit en cabane ----------
   Règles (CLAUDE.md, règle 3) : entre particuliers, sans guide payant, réservées aux majeurs, coordonnées révélées seulement
   après accord, chaque annonce relue par la modération avant d'être visible. La liste n'est visible que des membres connectés :
   on ne publie pas à tout le monde qui dort où et quand. */
const SORTIE_PLACES_MAX = 8, SORTIE_JOURS_MAX = 14, SORTIES_ACTIVES_MAX = 3;
const NIVEAUX_SORTIE = ["Tranquille", "Sportif", "Montagnard confirmé"];
const jourIso = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const estJour = v => /^\d{4}-\d{2}-\d{2}$/.test(v || "") && !isNaN(Date.parse(v + "T12:00:00Z"));
function profilPublic(row) {
  let k = {}; try { k = JSON.parse(row.carnet || "{}"); } catch {}
  return { pseudo: row.pseudo || k.pseudo || "Randonneur", titre: String(k.titre || "").slice(0, 80),
    photo: /^data:image\/jpeg;base64,/.test(k.photo || "") ? k.photo : "", vitrine: Array.isArray(k.vitrine) ? k.vitrine.slice(0, 3) : [] };
}
async function lireSortie(env, id) {
  return env.DB.prepare("SELECT s.*, c.pseudo, c.carnet FROM sorties s JOIN comptes c ON c.id = s.compte_id WHERE s.id = ?").bind(id).first();
}
async function inscriptionsDe(env, ids) {
  if (!ids.length) return [];
  const r = await env.DB.prepare(`SELECT i.*, c.pseudo, c.carnet FROM inscriptions i JOIN comptes c ON c.id = i.compte_id
    WHERE i.sortie_id IN (${ids.map(() => "?").join(",")}) ORDER BY i.id`).bind(...ids).all();
  return r.results;
}
function vueSortie(s, ins, moi) {
  const acceptes = ins.filter(i => i.sortie_id === s.id && i.statut === "acceptee");
  const auteur = moi && s.compte_id === moi.id, mienne = moi ? ins.find(i => i.sortie_id === s.id && i.compte_id === moi.id) : null;
  const v = { id: s.id, cabId: s.cab_id, cabNom: s.cab_nom, debut: s.date_debut, fin: s.date_fin, places: s.places, niveau: s.niveau || "",
    texte: s.texte, statut: s.statut, complet: acceptes.length >= s.places, acceptes: acceptes.length,
    auteur: profilPublic(s), participants: acceptes.map(profilPublic), estAuteur: !!auteur, cree: s.cree };
  if (mienne) v.maDemande = { id: mienne.id, statut: mienne.statut, message: mienne.message };
  // les coordonnées : l'auteur voit celles des personnes qu'il a acceptées, une personne acceptée voit celles de l'auteur
  if (mienne && mienne.statut === "acceptee") v.contactAuteur = s.contact;
  if (auteur) {
    v.contact = s.contact; v.signalements = 0;
    v.demandes = ins.filter(i => i.sortie_id === s.id && i.statut !== "retiree").map(i => ({ id: i.id, statut: i.statut, message: i.message, cree: i.cree,
      profil: profilPublic(i), contact: i.statut === "acceptee" ? i.contact : "" }));
  }
  return v;
}
async function sorties(req, env, p) {
  const moi = await compteConnecte(req, env);
  if (!moi) return json({ erreur: "Connecte-toi pour voir et proposer des sorties partagées." }, 401);
  const lire = async () => { const t = await req.text(); if (t.length > 6000) return null; try { return JSON.parse(t); } catch { return null; } };
  const s = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
  const auj = jourIso();
  // la liste : annonces validées et à venir, plus les miennes et celles où j'ai demandé une place
  if (p === "/api/sorties" && req.method === "GET") {
    const r = await env.DB.prepare(`SELECT s.*, c.pseudo, c.carnet FROM sorties s JOIN comptes c ON c.id = s.compte_id
      WHERE s.date_fin >= ? AND (s.statut = 'ouverte' OR s.compte_id = ? OR s.id IN (SELECT sortie_id FROM inscriptions WHERE compte_id = ?))
      ORDER BY s.date_debut, s.id LIMIT 300`).bind(auj, moi.id, moi.id).all();
    const ins = await inscriptionsDe(env, r.results.map(x => x.id));
    return json({ sorties: r.results.map(x => vueSortie(x, ins, moi)) });
  }
  if (p === "/api/sorties" && req.method === "POST") {
    if (moi.role === "bloque") return json({ erreur: "Ton compte ne peut plus rien publier." }, 403);
    const d = await lire(); if (!d) return json({ erreur: "Annonce illisible." }, 400);
    if (d.majeur !== true || d.entreParticuliers !== true) return json({ erreur: "Les sorties partagées sont réservées aux majeurs, entre particuliers, sans guide payant." }, 400);
    const x = { cab_id: s(d.cabId, 60).replace(/[^\w-]/g, ""), cab_nom: s(d.cabNom, 120), debut: s(d.debut, 10), fin: s(d.fin || d.debut, 10),
      places: Math.round(+d.places), niveau: NIVEAUX_SORTIE.includes(d.niveau) ? d.niveau : "", texte: s(d.texte, 1500), contact: s(d.contact, 160) };
    if (!x.cab_id || !x.cab_nom) return json({ erreur: "Choisis la cabane." }, 400);
    if (!estJour(x.debut) || !estJour(x.fin) || x.debut < auj || x.fin < x.debut) return json({ erreur: "Les dates ne vont pas : la sortie doit être à venir." }, 400);
    if ((Date.parse(x.fin) - Date.parse(x.debut)) / 864e5 > SORTIE_JOURS_MAX) return json({ erreur: `Une sortie dure ${SORTIE_JOURS_MAX} jours au plus.` }, 400);
    if (!(x.places >= 1 && x.places <= SORTIE_PLACES_MAX)) return json({ erreur: `Cherche entre 1 et ${SORTIE_PLACES_MAX} personnes.` }, 400);
    if (x.texte.length < 20) return json({ erreur: "Présente la sortie en quelques phrases (20 caractères au moins)." }, 400);
    if (x.contact.length < 4) return json({ erreur: "Indique comment te joindre : il ne sera montré qu'aux personnes que tu acceptes." }, 400);
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM sorties WHERE compte_id = ? AND date_fin >= ? AND statut IN ('attente', 'ouverte')").bind(moi.id, auj).first();
    if (n.n >= SORTIES_ACTIVES_MAX) return json({ erreur: `${SORTIES_ACTIVES_MAX} annonces à venir au plus par personne.` }, 429);
    const t = maintenant();
    await env.DB.prepare(`INSERT INTO sorties (compte_id, cab_id, cab_nom, date_debut, date_fin, places, niveau, texte, contact, statut, cree, maj)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'attente', ?, ?)`).bind(moi.id, x.cab_id, x.cab_nom, x.debut, x.fin, x.places, x.niveau, x.texte, x.contact, t, t).run();
    const id = (await env.DB.prepare("SELECT MAX(id) AS id FROM sorties WHERE compte_id = ?").bind(moi.id).first()).id;
    return json({ ok: true, id });
  }
  const m = p.match(/^\/api\/sorties\/(\d+)(?:\/(demande|annuler|signaler|demandes\/(\d+)))?$/);
  if (!m || req.method !== "POST" && req.method !== "DELETE") return json({ erreur: "Adresse inconnue." }, 404);
  const so = await lireSortie(env, +m[1]);
  if (!so || (so.statut !== "ouverte" && so.compte_id !== moi.id)) return json({ erreur: "Sortie introuvable." }, 404);
  const t = maintenant();
  // demander une place (ou retirer sa demande)
  if (m[2] === "demande") {
    if (req.method === "DELETE") {
      await env.DB.prepare("UPDATE inscriptions SET statut = 'retiree', maj = ? WHERE sortie_id = ? AND compte_id = ?").bind(t, so.id, moi.id).run();
      return json({ ok: true });
    }
    if (moi.role === "bloque") return json({ erreur: "Ton compte ne peut plus rien publier." }, 403);
    if (so.compte_id === moi.id) return json({ erreur: "C'est ta propre sortie." }, 400);
    if (so.statut !== "ouverte" || so.date_fin < auj) return json({ erreur: "Cette sortie n'accepte plus de demandes." }, 409);
    const d = await lire(); if (!d) return json({ erreur: "Demande illisible." }, 400);
    if (d.majeur !== true) return json({ erreur: "Les sorties partagées sont réservées aux majeurs." }, 400);
    const message = s(d.message, 800), contact = s(d.contact, 160);
    if (message.length < 10) return json({ erreur: "Présente-toi en une ou deux phrases." }, 400);
    if (contact.length < 4) return json({ erreur: "Indique comment te joindre : seul l'auteur le verra, s'il t'accepte." }, 400);
    const acc = await env.DB.prepare("SELECT COUNT(*) AS n FROM inscriptions WHERE sortie_id = ? AND statut = 'acceptee'").bind(so.id).first();
    if (acc.n >= so.places) return json({ erreur: "La sortie est complète." }, 409);
    const deja = await env.DB.prepare("SELECT id FROM inscriptions WHERE sortie_id = ? AND compte_id = ?").bind(so.id, moi.id).first();
    if (deja) await env.DB.prepare("UPDATE inscriptions SET message = ?, contact = ?, statut = 'attente', maj = ? WHERE id = ?").bind(message, contact, t, deja.id).run();
    else await env.DB.prepare("INSERT INTO inscriptions (sortie_id, compte_id, message, contact, statut, cree, maj) VALUES (?, ?, ?, ?, 'attente', ?, ?)")
      .bind(so.id, moi.id, message, contact, t, t).run();
    return json({ ok: true });
  }
  if (m[2] === "signaler") {
    const d = await lire() || {};
    const sig = JSON.parse(so.signalements || "[]").filter(x => x.compte !== moi.id).concat([{ compte: moi.id, motif: s(d.motif, 300), date: t }]).slice(-20);
    await env.DB.prepare("UPDATE sorties SET signalements = ? WHERE id = ?").bind(JSON.stringify(sig), so.id).run();
    return json({ ok: true });
  }
  if (so.compte_id !== moi.id) return json({ erreur: "Seul l'auteur de la sortie peut faire cela." }, 403);
  if (m[2] === "annuler") {
    await env.DB.prepare("UPDATE sorties SET statut = 'annulee', maj = ? WHERE id = ?").bind(t, so.id).run();
    return json({ ok: true });
  }
  if (m[3]) {   // l'auteur accepte ou refuse une demande
    const d = await lire() || {};
    const i = await env.DB.prepare("SELECT * FROM inscriptions WHERE id = ? AND sortie_id = ?").bind(+m[3], so.id).first();
    if (!i || i.statut === "retiree") return json({ erreur: "Demande introuvable." }, 404);
    if (d.decision === "accepter") {
      const acc = await env.DB.prepare("SELECT COUNT(*) AS n FROM inscriptions WHERE sortie_id = ? AND statut = 'acceptee'").bind(so.id).first();
      if (i.statut !== "acceptee" && acc.n >= so.places) return json({ erreur: "Toutes les places sont prises." }, 409);
      await env.DB.prepare("UPDATE inscriptions SET statut = 'acceptee', maj = ? WHERE id = ?").bind(t, i.id).run();
    } else if (d.decision === "refuser") {
      await env.DB.prepare("UPDATE inscriptions SET statut = 'refusee', maj = ? WHERE id = ?").bind(t, i.id).run();
    } else return json({ erreur: "Décision inconnue." }, 400);
    return json({ ok: true });
  }
  return json({ erreur: "Adresse inconnue." }, 404);
}
