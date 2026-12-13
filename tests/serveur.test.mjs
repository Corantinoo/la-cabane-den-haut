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
const env = { DB: faussesD1(), GOOGLE_CLIENT_ID: "client-test", GOOGLE_CLIENT_SECRET: "secret-test", ASSETS: { fetch: () => new Response("page") } };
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

const carnet = { pseudo: "Coco", titre: "Amoureux des cabanes", medailles: { hiver: { niv: 2, date: "2026-01" }, "<x>": { niv: 3 } }, favoris: ["xl-packe"], intrus: "à jeter" };
r = await req("/api/carnet", { method: "PUT", body: JSON.stringify(carnet), headers: { Cookie: session } });
ok(r.status === 403, "une modification sans Origin du site est refusée");
r = await req("/api/carnet", { method: "PUT", body: JSON.stringify(carnet), headers: { Cookie: session, Origin: ORIGINE } });
ok(r.ok, "le carnet s'enregistre");
d = await (await req("/api/carnet", { headers: { Cookie: session } })).json();
ok(d.carnet.medailles.hiver.niv === 2 && !d.carnet.medailles["<x>"] && !d.carnet.intrus && d.pseudo === "Coco", "le carnet est relu, nettoyé de ce qu'on n'attend pas");

r = await req("/api/carnet", { method: "PUT", body: "x".repeat(60000), headers: { Cookie: session, Origin: ORIGINE } });
ok(r.status === 413, "un carnet trop gros est refusé");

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

if (echecs) { console.log(`\n${echecs} vérification(s) en échec.`); process.exit(1); }
