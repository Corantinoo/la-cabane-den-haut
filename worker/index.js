/* Serveur des cabanes d'en haut (Cloudflare Worker).
   Il sert le site (dossier dist/) et, sous /api/, les comptes : connexion avec Google, session, carnet synchronisé.
   Aucune dépendance, aucune étape de compilation.

   Réglages (tableau de bord Cloudflare > Workers > lebontoit > Paramètres) :
   - liaison D1 « DB » vers la base des comptes (voir wrangler.jsonc) ;
   - variable GOOGLE_CLIENT_ID et secret GOOGLE_CLIENT_SECRET (identifiants OAuth Google, type « Application Web »).
   Sans ces réglages, le site marche comme avant et /api/ répond que les comptes ne sont pas encore ouverts.

   Données personnelles gardées : l'identifiant Google (sub), l'e-mail (jamais affiché, sert à te joindre et à
   supprimer le compte), le pseudo choisi et le carnet (pseudo, titre, médailles, favoris). Rien d'autre. */

const SESSION_JOURS = 60;
const TAILLE_CARNET_MAX = 50_000;   // octets : un carnet de profil tient en quelques Ko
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
];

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
    return json({ ouvert: true, compte: c ? publicDe(c) : null });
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
  if (p === "/api/compte" && req.method === "DELETE") {
    const c = await compteConnecte(req, env);
    if (!c) return json({ erreur: "Connecte-toi d'abord." }, 401);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sessions WHERE compte_id = ?").bind(c.id),
      env.DB.prepare("DELETE FROM comptes WHERE id = ?").bind(c.id),
    ]);
    return json({ ok: true }, 200, { "Set-Cookie": cookie("", 0) });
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
const publicDe = c => ({ pseudo: c.pseudo, role: c.role, emailMasque: masquer(c.email) });
const masquer = e => { const [a, d] = String(e).split("@"); return (a.slice(0, 2) + "•••@" + (d || "")); };

/* On ne garde du carnet envoyé que ce qu'on attend, avec des tailles bornées */
function nettoyerCarnet(d) {
  const s = (v, n) => String(v ?? "").slice(0, n);
  const medailles = {};
  for (const [k, v] of Object.entries(d.medailles || {}).slice(0, 100)) {
    if (!/^[a-z0-9]{1,30}$/.test(k)) continue;
    const niv = Math.max(0, Math.min(3, parseInt(v?.niv, 10) || 0));
    if (niv) medailles[k] = { niv, date: /^\d{4}-\d{2}$/.test(v?.date || "") ? v.date : "" };
  }
  const favoris = (Array.isArray(d.favoris) ? d.favoris : []).slice(0, 500).map(x => s(x, 60)).filter(x => /^[\w-]+$/.test(x));
  return { pseudo: s(d.pseudo, 40), titre: s(d.titre, 80), medailles, favoris, maj: maintenant() };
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

export { nettoyerCarnet, masquer };
