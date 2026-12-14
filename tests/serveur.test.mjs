/* Vérification du serveur des comptes (worker/index.js), sans réseau :
   une base SQLite en mémoire joue le rôle de D1, et la réponse de Google est simulée.
   Lancé par tests/verifier.py :  node tests/serveur.test.mjs */
import { DatabaseSync } from "node:sqlite";
import worker from "../worker/index.js";

let echecs = 0;
const ok = (cond, msg) => { console.log((cond ? "  ok   " : "  ÉCHEC ") + msg); if (!cond) echecs++; };

/* D1 minimal au-dessus de node:sqlite */
function faussesD1() {
  const db = new DatabaseSync(":memory:");
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    run: async () => { db.prepare(sql).run(...args); return { success: true }; },
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    _exec: () => db.prepare(sql).run(...args),
  });
  return { prepare: sql => stmt(sql), batch: async l => l.map(s => s._exec()) };
}

const ORIGINE = "https://cabanes.test";
/* R2 minimal : un dictionnaire en mémoire */
function fauxR2() {
  const m = new Map();
  return { _m: m,
    put: async (k, v, o = {}) => { m.set(k, { data: new Uint8Array(v instanceof ArrayBuffer ? v : v.buffer || v), httpMetadata: o.httpMetadata || {} }); },
    get: async k => { const x = m.get(k); return x ? { body: x.data, httpMetadata: x.httpMetadata, arrayBuffer: async () => x.data.buffer.slice(0) } : null; },
    delete: async k => { m.delete(k); } };
}
const env = { DB: faussesD1(), PHOTOS: fauxR2(), GOOGLE_CLIENT_ID: "client-test", GOOGLE_CLIENT_SECRET: "secret-test", MODERATION: "Corantin@Example.com", ASSETS: { fetch: () => new Response("page") } };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
globalThis.fetch = async (url) => {
  if (String(url).startsWith("https://oauth2.googleapis.com/token"))
    return new Response(JSON.stringify({ id_token: `${b64({})}.${b64({ iss: "https://accounts.google.com", aud: "client-test", sub: "123", email: "corantin@example.com", email_verified: true })}.sig` }));
  return new Response("", { status: 404 });
};
const req = (chemin, opts = {}) => worker.fetch(new Request(ORIGINE + chemin, opts), env);
const cookieDe = r => (r.headers.get("Set-Cookie") || "").split(";")[0];

console.log("Serveur des comptes");
ok((await (await worker.fetch(new Request(ORIGINE + "/"), env)).text()) === "page", "les pages du site passent sans toucher aux comptes");
ok((await worker.fetch(new Request(ORIGINE + "/api/moi"), { ASSETS: env.ASSETS })).status === 503, "sans base ni identifiants Google : comptes fermés (503)");

let r = await req("/api/moi"); let d = await r.json();
ok(d.ouvert === true && d.compte === null, "comptes ouverts, personne de connecté");

r = await req("/api/connexion/google?retour=/%23profil");
const loc = new URL(r.headers.get("Location"));
ok(r.status === 302 && loc.host === "accounts.google.com" && loc.searchParams.get("client_id") === "client-test", "le bouton envoie vers Google");
const etat = loc.searchParams.get("state"), cookieEtat = cookieDe(r);

r = await req(`/api/connexion/google/retour?state=autre&code=x`, { headers: { Cookie: cookieEtat } });
ok(r.status === 400, "un retour dont l'état ne correspond pas est refusé");

r = await req(`/api/connexion/google/retour?state=${etat}&code=x`, { headers: { Cookie: cookieEtat } });
const session = r.headers.getSetCookie().find(c => c.startsWith("cdh_session=")).split(";")[0];
ok(r.status === 302 && r.headers.get("Location") === "/#profil" && session.length > 30, "retour de Google : session ouverte, retour sur Mon carnet");

d = await (await req("/api/moi", { headers: { Cookie: session } })).json();
ok(d.compte && d.compte.emailMasque === "co•••@example.com" && !JSON.stringify(d).includes("corantin@"), "le site ne reçoit jamais l'e-mail en entier");

/* Contributions et modération */
const poste = (corps, cookie, origine = ORIGINE) => req("/api/contributions", { method: "POST", body: JSON.stringify(corps), headers: { Cookie: cookie, Origin: origine } });
r = await req("/api/contributions", { method: "POST", body: "{}", headers: { Origin: ORIGINE } });
ok(r.status === 401, "envoyer une contribution demande d'être connecté");
r = await poste({ t: "avis", pseudo: "Coco", cabId: "xl-packe", note: 9, texte: "Super nuit", reco: true, champ_inconnu: "x" }, session);
ok(r.ok, "un avis s'envoie");
r = await poste({ t: "avis", pseudo: "Coco", cabId: "xl-packe" }, session);
ok(r.status === 400, "un avis sans texte est refusé");
d = await (await req("/api/publiees")).json();
ok(d.contributions.length === 0, "rien n'est public avant la modération");
d = await (await req("/api/moi", { headers: { Cookie: session } })).json();
ok(d.compte.role === "moderation", "l'adresse listée dans MODERATION a le rôle de modération");
d = await (await req("/api/moderation", { headers: { Cookie: session } })).json();
ok(d.attente.length === 1 && d.attente[0].note === 5 && !("champ_inconnu" in d.attente[0]), "la modération voit l'avis, nettoyé (note bornée à 5)");
const idAvis = d.attente[0].id;
r = await req(`/api/moderation/${idAvis}`, { method: "POST", body: JSON.stringify({ decision: "publier" }), headers: { Cookie: session, Origin: ORIGINE } });
ok((await r.json()).statut === "publiee", "publier un avis le rend public");
d = await (await req("/api/publiees")).json();
ok(d.contributions.length === 1 && d.contributions[0].cabId === "xl-packe" && d.contributions[0].pseudo === "Coco" && !JSON.stringify(d).includes("compte"), "l'avis public ne montre que le pseudo, jamais le compte");
r = await req(`/api/moderation/${idAvis}`, { method: "POST", body: JSON.stringify({ decision: "refuser" }), headers: { Cookie: session, Origin: ORIGINE } });
ok(r.status === 404, "une contribution déjà traitée ne se traite pas deux fois");

const carnet = { pseudo: "Coco", titre: "Amoureux des cabanes", medailles: { hiver: { niv: 2, date: "2026-01" }, "<x>": { niv: 3 } }, favoris: ["xl-packe"], intrus: "à jeter" };
r = await req("/api/carnet", { method: "PUT", body: JSON.stringify(carnet), headers: { Cookie: session } });
ok(r.status === 403, "une modification sans Origin du site est refusée");
r = await req("/api/carnet", { method: "PUT", body: JSON.stringify(carnet), headers: { Cookie: session, Origin: ORIGINE } });
ok(r.ok, "le carnet s'enregistre");
d = await (await req("/api/carnet", { headers: { Cookie: session } })).json();
ok(d.carnet.medailles.hiver.niv === 2 && !d.carnet.medailles["<x>"] && !d.carnet.intrus && d.pseudo === "Coco", "le carnet est relu, nettoyé de ce qu'on n'attend pas");

r = await req("/api/carnet", { method: "PUT", body: "x".repeat(420000), headers: { Cookie: session, Origin: ORIGINE } });
ok(r.status === 413, "un carnet trop gros est refusé");

// photo de profil et médailles épinglées
r = await req("/api/carnet", { method: "PUT", body: JSON.stringify({ pseudo: "Coco", photo: "data:image/jpeg;base64,AAAA", vitrine: ["hiver", "<x>", "a", "b", "c"], medailles: { hiver: { niv: 1, date: "2025" } } }), headers: { Cookie: session, Origin: ORIGINE } });
d = await (await req("/api/carnet", { headers: { Cookie: session } })).json();
ok(d.carnet.photo === "data:image/jpeg;base64,AAAA" && d.carnet.vitrine.length === 3 && !d.carnet.vitrine.includes("<x>") && d.carnet.medailles.hiver.date === "2025", "photo de profil, 3 médailles épinglées et date en année seule sont gardées");
r = await req("/api/carnet", { method: "PUT", body: JSON.stringify({ pseudo: "Coco", photo: "javascript:alert(1)" }), headers: { Cookie: session, Origin: ORIGINE } });
d = await (await req("/api/carnet", { headers: { Cookie: session } })).json();
ok(d.carnet.photo === "", "une photo de profil qui n'est pas une image JPEG est refusée");

// tracés : on garde les points (nombres), on jette le reste
r = await req("/api/carnet", { method: "PUT", body: JSON.stringify({ pseudo: "Coco", traces: [
  { id: "t1", cab: "xl-niscoude", nom: "Accès", d: 4200, up: 600, pts: [[42.8, 0.3, 1200], [42.81, 0.31, 1800], ["<x>", 1, 2]], etapes: [[42.805, 0.305]], intrus: "x" },
  { id: "t2", cab: "<script>", pts: [[1, 2, 3]] }] }), headers: { Cookie: session, Origin: ORIGINE } });
d = await (await req("/api/carnet", { headers: { Cookie: session } })).json();
ok(d.carnet.traces.length === 1 && d.carnet.traces[0].pts.length === 2 && !d.carnet.traces[0].intrus && d.carnet.traces[0].etapes.length === 1, "les tracés du carnet sont gardés, nettoyés");

r = await req("/api/deconnexion", { method: "POST", headers: { Cookie: session, Origin: ORIGINE } });
d = await (await req("/api/moi", { headers: { Cookie: session } })).json();
ok(r.ok && d.compte === null, "la déconnexion ferme la session");

/* nouvelle connexion, puis suppression du compte */
r = await req("/api/connexion/google"); const e2 = new URL(r.headers.get("Location")).searchParams.get("state"), c2 = cookieDe(r);
r = await req(`/api/connexion/google/retour?state=${e2}&code=x`, { headers: { Cookie: c2 } });
const s2 = r.headers.getSetCookie().find(c => c.startsWith("cdh_session=")).split(";")[0];
d = await (await req("/api/carnet", { headers: { Cookie: s2 } })).json();
ok(d.pseudo === "Coco", "en se reconnectant, on retrouve son carnet");
r = await req("/api/compte", { method: "DELETE", headers: { Cookie: s2, Origin: ORIGINE } });
const reste = await env.DB.prepare("SELECT COUNT(*) AS n FROM comptes").first();
ok(r.ok && reste.n === 0, "supprimer son compte efface tout côté serveur");

/* un randonneur ordinaire n'accède pas à la modération */
globalThis.fetch = async (url) => new Response(JSON.stringify({ id_token: `${b64({})}.${b64({ iss: "accounts.google.com", aud: "client-test", sub: "999", email: "ami@example.com", email_verified: true })}.sig` }));
r = await req("/api/connexion/google"); const e3 = new URL(r.headers.get("Location")).searchParams.get("state"), c3 = cookieDe(r);
r = await req(`/api/connexion/google/retour?state=${e3}&code=x`, { headers: { Cookie: c3 } });
const s3 = r.headers.getSetCookie().find(c => c.startsWith("cdh_session=")).split(";")[0];
ok((await req("/api/moderation", { headers: { Cookie: s3 } })).status === 403, "un randonneur ordinaire n'a pas accès à la modération");
let n20 = 0; for (let i = 0; i < 21; i++) if ((await poste({ t: "sig", pseudo: "Ami", cabId: "xl-packe", etat: "Bon" }, s3)).ok) n20++;
ok(n20 === 20, `au-delà de 20 contributions par jour, on attend le lendemain (${n20} acceptées)`);

/* Photos jointes : privées tant que l'avis n'est pas publié, effacées s'il est refusé */
{
  // une nouvelle session pour l'auteur (le compte précédent vient d'être supprimé)
  globalThis.fetch = async () => new Response(JSON.stringify({ id_token: `${b64({})}.${b64({ iss: "https://accounts.google.com", aud: "client-test", sub: "123", email: "corantin@example.com", email_verified: true })}.sig` }));
  let rr = await req("/api/connexion/google"); const e = new URL(rr.headers.get("Location")).searchParams.get("state"), ce = cookieDe(rr);
  rr = await req(`/api/connexion/google/retour?state=${e}&code=x`, { headers: { Cookie: ce } });
  const sp = rr.headers.getSetCookie().find(c => c.startsWith("cdh_session=")).split(";")[0];
  const jpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4]);
  const envoi = await (await poste({ t: "avis", pseudo: "Coco", cabId: "xl-packe", note: 4, texte: "Avec photo" }, sp)).json();
  ok(Number.isInteger(envoi.id), "l'envoi d'une contribution renvoie son numéro (pour y joindre des photos)");
  const photo = (corps, type = "image/jpeg", cookie = sp) => req(`/api/contributions/${envoi.id}/photos`, { method: "POST", body: corps, headers: { "Content-Type": type, Cookie: cookie, Origin: ORIGINE } });
  ok((await photo(jpeg)).ok, "on joint une photo JPEG à sa contribution");
  ok((await photo(new TextEncoder().encode("<svg>"), "image/jpeg")).status === 415, "un fichier qui n'est pas une photo est refusé");
  ok((await photo(jpeg, "image/svg+xml")).status === 415, "les formats autres que JPEG et WebP sont refusés");
  ok((await photo(jpeg, "image/jpeg", s3)).status === 404, "on ne peut pas joindre de photo à la contribution de quelqu'un d'autre");
  for (let i = 0; i < 4; i++) await photo(jpeg);
  ok(env.PHOTOS._m.size === 4, `4 photos au plus par contribution (${env.PHOTOS._m.size})`);
  const cle = [...env.PHOTOS._m.keys()][0];
  ok((await req("/api/photo/" + cle)).status === 403 && (await req("/api/photo/" + cle, { headers: { Cookie: s3 } })).status === 403, "une photo en attente n'est visible de personne d'autre que la modération");
  const sm = sp;   // l'auteur est aussi l'adresse de modération dans ce test
  ok((await req("/api/photo/" + cle, { headers: { Cookie: sm } })).ok, "la modération voit la photo en attente");
  const att = (await (await req("/api/moderation", { headers: { Cookie: sm } })).json()).attente.find(x => x.id === envoi.id);
  ok(att && att.photos.length === 4, "la file de modération liste les photos jointes");
  await req(`/api/moderation/${envoi.id}`, { method: "POST", body: JSON.stringify({ decision: "publier" }), headers: { Cookie: sm, Origin: ORIGINE } });
  const pub = (await (await req("/api/publiees")).json()).contributions.find(x => x.id === "w" + envoi.id);
  ok(pub && pub.photos.length === 4 && pub.photos.every(u => u.startsWith("/api/photo/publiees/")), "publiées, les photos suivent l'avis");
  const rp = await req(pub.photos[0]);
  ok(rp.ok && rp.headers.get("Content-Type") === "image/jpeg" && [...env.PHOTOS._m.keys()].every(k => k.startsWith("publiees/")), "une photo publiée est visible de tous, plus rien en attente");
  const env2 = (await (await poste({ t: "sig", pseudo: "Coco", cabId: "xl-packe", etat: "Bon" }, sp)).json()).id;
  await req(`/api/contributions/${env2}/photos`, { method: "POST", body: jpeg, headers: { "Content-Type": "image/jpeg", Cookie: sp, Origin: ORIGINE } });
  await req(`/api/moderation/${env2}`, { method: "POST", body: JSON.stringify({ decision: "refuser" }), headers: { Cookie: sm, Origin: ORIGINE } });
  ok(![...env.PHOTOS._m.keys()].some(k => k.includes(`/${env2}/`)), "refusée, la photo est effacée du stockage");
}

/* Administration */
{
  globalThis.fetch = async () => new Response(JSON.stringify({ id_token: `${b64({})}.${b64({ iss: "https://accounts.google.com", aud: "client-test", sub: "123", email: "corantin@example.com", email_verified: true })}.sig` }));
  let rr = await req("/api/connexion/google"); const e = new URL(rr.headers.get("Location")).searchParams.get("state"), ce = cookieDe(rr);
  rr = await req(`/api/connexion/google/retour?state=${e}&code=x`, { headers: { Cookie: ce } });
  const sa = rr.headers.getSetCookie().find(c => c.startsWith("cdh_session=")).split(";")[0];
  const A = (chemin, opts = {}) => req(chemin, { ...opts, headers: { Cookie: sa, Origin: ORIGINE, ...(opts.headers || {}) } });
  ok((await req("/api/admin/contributions", { headers: { Cookie: s3 } })).status === 403, "l'administration est fermée aux randonneurs");
  const pub = (await (await A("/api/admin/contributions?statut=publiee")).json()).contributions;
  ok(pub.length >= 1 && pub[0].statut === "publiee" && "compteId" in pub[0], `l'administration liste les contributions publiées (${pub.length})`);
  const cible = pub.find(x => x.t === "avis");
  const mod = await (await A(`/api/admin/contributions/${cible.id}`, { method: "POST", body: JSON.stringify({ action: "modifier", texte: "Texte corrigé", note: 3 }) })).json();
  ok(mod.ok && mod.contribution.texte === "Texte corrigé" && mod.contribution.note === 3, "on corrige le texte et la note d'un avis");
  const ph0 = (cible.photos || [])[0];
  if (ph0){ await A(`/api/admin/contributions/${cible.id}`, { method: "POST", body: JSON.stringify({ action: "modifier", supprimerPhoto: ph0 }) });
    ok(!env.PHOTOS._m.has(ph0), "on supprime une photo d'un avis"); }
  await A(`/api/admin/contributions/${cible.id}`, { method: "POST", body: JSON.stringify({ action: "statut", statut: "retiree" }) });
  ok(!(await (await req("/api/publiees")).json()).contributions.some(x => x.id === "w" + cible.id), "un avis retiré disparaît du site");
  await A(`/api/admin/contributions/${cible.id}`, { method: "POST", body: JSON.stringify({ action: "statut", statut: "publiee" }) });
  ok((await (await req("/api/publiees")).json()).contributions.some(x => x.id === "w" + cible.id && x.texte === "Texte corrigé"), "et revient, corrigé, quand on le remet");
  await A(`/api/admin/contributions/${cible.id}`, { method: "DELETE" });
  ok(!(await env.DB.prepare("SELECT id FROM contributions WHERE id = ?").bind(cible.id).first()) && ![...env.PHOTOS._m.keys()].some(k => k.includes(`/${cible.id}/`)), "suppression définitive : l'avis et ses photos disparaissent");
  const comptes = (await (await A("/api/admin/comptes")).json()).comptes;
  const ami = comptes.find(c => c.pseudo !== "Coco" && c.role !== "moderation");
  ok(comptes.length >= 2 && comptes.every(c => !String(c.emailMasque).includes("example.com") || c.emailMasque.includes("•••")), "la liste des membres ne montre que des e-mails masqués");
  await A(`/api/admin/comptes/${ami.id}`, { method: "POST", body: JSON.stringify({ bloque: true }) });
  ok((await poste({ t: "sig", pseudo: "Ami", cabId: "xl-packe", etat: "Bon" }, s3)).status === 401, "un membre bloqué est déconnecté");
  const moi = comptes.find(c => c.role === "moderation");
  ok((await A(`/api/admin/comptes/${moi.id}`, { method: "POST", body: JSON.stringify({ bloque: true }) })).status === 400, "on ne peut pas bloquer l'administration");
  const sv = await A("/api/admin/sauvegarde");
  const svd = await sv.json();
  ok(sv.headers.get("Content-Disposition").includes("attachment") && Array.isArray(svd.contributions) && Array.isArray(svd.comptes), "la sauvegarde se télécharge (contributions et comptes)");
}

if (echecs) { console.log(`\n${echecs} vérification(s) en échec.`); process.exit(1); }
