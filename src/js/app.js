(() => {
"use strict";
/* ================= À COMPLÉTER AVANT PUBLICATION =================
   Ces informations s'affichent dans la page « À propos ». */
const SITE = {
  nom: "les cabanes d'en haut",
  auteur: "",                 // ton prénom ou pseudo (facultatif)
  contact: "",                // ton adresse e-mail : c'est là qu'arrivent les propositions et signalements
  formulaire: "",             // facultatif : adresse d'envoi d'un service de formulaire (ex. https://formspree.io/f/xxxx)
  liens: {                    // facultatif : tes réseaux (laisse vide ce que tu n'as pas encore)
    discord: "", instagram: "", youtube: "", facebook: "", strava: "", site: ""
  },
  hebergeur: {                // obligatoire : coordonnées de l'hébergeur du site
    nom: "Cloudflare, Inc.",
    adresse: "101 Townsend Street, San Francisco, CA 94107, États-Unis",
    telephone: ""             // facultatif : la loi n'exige que le nom et l'adresse de l'hébergeur pour un particulier anonyme
  }
};
/* ================================================================= */
/* Copie intacte de la page, utilisée pour créer les fichiers de partage */
const SOURCE = "<!doctype html>\n" + document.documentElement.outerHTML;
const RE_DONNEES = new RegExp('(<script type="application/json" id="donnees' + 'Partagees">)[\\s\\S]*?(<\/script>)');

const KEY = "carnet-cabanes-v1", KEY_FOND = "carnet-cabanes-fond", KEY_VUE = "carnet-cabanes-vue", KEY_FILTRE = "carnet-cabanes-filtres",
  KEY_CALQUES = "carnet-cabanes-calques", KEY_COUL = "carnet-cabanes-couleurs", KEY_BK = "carnet-cabanes-derniere-sauvegarde", KEY_NOM = "carnet-cabanes-prenom",
  SS_MON = "carnet-cabanes-voir-mon-carnet", SS_MSG = "carnet-cabanes-message",
  KEY_FAVS = "le-bon-toit-favoris", KEY_INFO = "le-bon-toit-info-fermee", KEY_PSEUDO = "le-bon-toit-pseudo";

let PARTAGE = null;
try { const t = document.getElementById("donneesPartagees").textContent.trim(); if (t) PARTAGE = JSON.parse(t); } catch(e){}
const ssGet = k => { try { return sessionStorage.getItem(k); } catch(e){ return null; } };
const ssSet = (k,v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k,v); } catch(e){} };
const modePartage = !!(PARTAGE && Array.isArray(PARTAGE.cabanes) && !ssGet(SS_MON));
if (modePartage) document.body.classList.add("partage");
const P = (perso, pub) => modePartage ? pub : perso;
/* Coordonnées du site : saisies au moment de « Préparer la version en ligne », puis intégrées au fichier publié */
const KEY_SITE = "le-bon-toit-site";
(() => { let m = null; try { m = modePartage ? PARTAGE.site : JSON.parse(localStorage.getItem(KEY_SITE)); } catch(e){}
  if (!m) return;
  if (m.contact && !SITE.contact) SITE.contact = m.contact;
  if (m.formulaire && !SITE.formulaire) SITE.formulaire = m.formulaire;
  if (m.hebergeur && m.hebergeur.nom) SITE.hebergeur = {...SITE.hebergeur, ...m.hebergeur};
  if (m.telephone && !SITE.hebergeur.telephone) SITE.hebergeur.telephone = m.telephone;
  if (m.auteur && !SITE.auteur) SITE.auteur = m.auteur;
  if (m.liens) for (const k in m.liens) if (m.liens[k] && !SITE.liens[k]) SITE.liens[k] = m.liens[k]; })();   /* libellé selon le mode : carnet perso ou site public */
const AUTEUR = modePartage ? (PARTAGE.par || "") : (SITE.auteur || (() => { try { return localStorage.getItem("carnet-cabanes-prenom") || ""; } catch(e){ return ""; } })());

const OPTIONS = {
  type: ["Cabane pastorale","Cabane non gardée","Refuge gardé","Gîte d'étape","Orri / abri","Autre"],
  etat: ["Inconnu","Très bon","Bon","Correct","Délabré"],
  chauffage: ["Inconnu","Cheminée","Poêle","Aucun"],
  bois: ["Inconnu","Bois sur place","Un peu de bois","À monter soi-même"],
  eau: ["Inconnu","Source à côté","Source < 15 min","Torrent / lac","Pas d'eau"],
  couchage: ["Inconnu","Bat-flanc","Matelas","Lits","Au sol"],
  ouverture: ["Inconnu","Toujours ouvert","Pastorale partagée","Pastorale hors estive","Partie hiver ouverte","Fermé hors saison"],
  reseau: ["Inconnu","Oui","Faible","Non"],
  difficulte: ["Inconnu","Facile","Moyen","Difficile","Très difficile"],
  balisage: ["Inconnu","Sentier balisé","Sentier non balisé","Hors sentier"],
  meteo: ["Non précisé","Grand beau","Nuageux","Brouillard","Pluie","Orage","Neige","Grand vent"],
  monde: ["Non précisé","Seul(s)","1 à 5 personnes","Bien rempli","Complet"]
};
const CRITERES = [["cadre","Cadre et vue"],["confort","Confort"],["chaleur","Chauffage"],["eau","Eau"],["balade","Beauté de la marche"],["calme","Tranquillité"]];
const CRIT_COURT = {cadre:"Cadre",confort:"Confort",chaleur:"Chauffage",eau:"Eau",balade:"Marche",calme:"Calme"};
const EQUIP = [["eauPotable","Eau potable"],["hiver","Adaptée à l'hiver"],["foret","Forêt à proximité"],["lac","Lac à proximité"],["vue","Belle vue"],
  ["sommet","Sommet à proximité"],["ferme","Fermée au vent"],["table","Table et bancs"],["couvertures","Couvertures"],["vaisselle","Vaisselle, casseroles"],
  ["toilettes","Toilettes"],["reserveBois","Réserve de bois"],["raquettes","Accès raquettes / ski"],["vtt","Accessible à VTT"],["bivouac","Bivouac possible autour"],
  ["riviere","Rivière / torrent à proximité"],["electricite","Électricité (prises, éclairage)"]];
const WARN = [["patous","Patous / troupeaux l'été"],["frequentee","Très fréquentée"],["expose","Accès exposé (avalanche, passage aérien)"],["rongeurs","Souris / rongeurs"]];
const SAISONS = [["printemps","Printemps"],["ete","Été"],["automne","Automne"],["hiver","Hiver"]];
/* Ouverture : [repère court, phrase complète]. « Pastorale » = cabane de berger dont une partie (ou tout, hors estive) reste aux randonneurs */
const OUVERTURE = {
  "Toujours ouvert": ["Toute l'année", "Ouverte toute l'année"],
  "Pastorale partagée": ["Pastorale", "Cabane pastorale : une partie reste libre quand le berger est là"],
  "Pastorale hors estive": ["Hors estive", "Cabane pastorale : libre hors estive seulement, le berger l'occupe l'été"],
  "Partie hiver ouverte": ["Local d'hiver", "Gardée en saison ; un local d'hiver reste ouvert le reste de l'année"],
  "Fermé hors saison": ["En saison", "Gardée en saison, fermée le reste de l'année"]
};
/* « Toutes saisons » : bonne en été comme en hiver (printemps et automne, entre les deux, vont de soi) */
const toutesSaisons = c => c.saisons.includes("ete") && c.saisons.includes("hiver");
const texteSaisons = c => toutesSaisons(c) ? "Toutes saisons" : SAISONS.filter(([k]) => c.saisons.includes(k)).map(([,l]) => l).join(", ");
const ouverteAnnee = c => ["Toujours ouvert", "Partie hiver ouverte", "Pastorale partagée"].includes(c.ouverture);
const DIFF = ["Facile","Moyen","Difficile","Très difficile"];

const F_EQUIP = [
  ["feu","Cheminée / poêle", c => aFeu(c)],
  ["boisPlace","Bois sur place", c => aBois(c)],
  ["eauProche","Point d'eau proche", c => aEau(c)],
  ["eauPotable","Eau potable", c => !!c.equip.eauPotable],
  ["hiver","Adaptée à l'hiver", c => !!c.equip.hiver || c.ouverture === "Partie hiver ouverte"],
  ["toujours","Ouverte toute l'année", c => ouverteAnnee(c)],
  ["foret","Forêt", c => !!c.equip.foret],
  ["lac","Lac", c => !!c.equip.lac],
  ["vue","Belle vue", c => !!c.equip.vue || (c.crit.cadre||0) >= 4],
  ["sommet","Sommet proche", c => !!c.equip.sommet],
  ["ferme","Fermée au vent", c => !!c.equip.ferme],
  ["table","Table et bancs", c => !!c.equip.table],
  ["couvertures","Couvertures", c => !!c.equip.couvertures],
  ["vaisselle","Vaisselle", c => !!c.equip.vaisselle],
  ["toilettes","Toilettes", c => !!c.equip.toilettes],
  ["matelas","Matelas ou lits", c => c.couchage === "Matelas" || c.couchage === "Lits"],
  ["raquettes","Accès raquettes / ski", c => !!c.equip.raquettes],
  ["vtt","Accessible à VTT", c => !!c.equip.vtt],
  ["bivouac","Bivouac autour", c => !!c.equip.bivouac],
  ["riviere","Rivière proche", c => !!c.equip.riviere],
  ["electricite","Électricité", c => !!c.equip.electricite],
  ["reseau","Réseau", c => c.reseau === "Oui" || c.reseau === "Faible"]
];
const F_EVITER = [
  ["patous","Sans patous", c => !c.warn.patous],
  ["frequentee","Peu fréquentée", c => !c.warn.frequentee && c.crit.calme !== 1],
  ["expose","Accès non exposé", c => !c.warn.expose],
  ["rongeurs","Sans rongeurs", c => !c.warn.rongeurs],
  ["delabre","Pas délabrée", c => c.etat !== "Délabré"],
  ["berger","Sans berger l'été", c => !c.berger && !/^Pastorale/.test(c.ouverture)]
];

const EXEMPLES = [
  {id:"ex1", exemple:true, nom:"Exemple · Cabane du replat", type:"Cabane pastorale", statut:"faite", coeur:true,
   lat:42.8705, lng:-0.4380, alt:1780, massif:"Exemple", depart:"Parking du lac", dist:4.2, dplus:650, duree:"2h", difficulte:"Moyen", balisage:"Sentier balisé",
   etat:"Bon", chauffage:"Cheminée", bois:"Un peu de bois", eau:"Source à côté", couchage:"Bat-flanc", places:6, ouverture:"Toujours ouvert", reseau:"Non",
   equip:{foret:true, vue:true, ferme:true, table:true, eauPotable:true, bivouac:true}, warn:{patous:true}, saisons:["ete","automne"],
   crit:{cadre:5, confort:3, chaleur:4, eau:5, balade:4, calme:4},
   visites:[{id:"v1", date:"2026-08-14", nuit:true, meteo:"Grand beau", monde:"Seul(s)", avec:"", montee:"1h50", etat:"Bon", bois:"Un peu de bois", eau:"Source à côté",
     crit:{cadre:5, confort:3, chaleur:4, eau:5, balade:4, calme:4}, coeur:true, com:"Fiche d'exemple : voilà à quoi ressemble un retour de sortie."}],
   lien:"", notes:"Fiche d'exemple. Supprime-la quand tu as ajouté tes propres cabanes.", cree:1},
  {id:"ex2", exemple:true, nom:"Exemple · Orri sous la crête", type:"Orri / abri", statut:"afaire", envie:4,
   lat:42.8350, lng:-0.3920, alt:2050, massif:"Exemple", depart:"", dist:6, dplus:1100, duree:"3h30", difficulte:"Difficile", balisage:"Sentier non balisé",
   etat:"Inconnu", chauffage:"Aucun", bois:"À monter soi-même", eau:"Torrent / lac", couchage:"Au sol", places:2, ouverture:"Toujours ouvert", reseau:"Inconnu",
   equip:{lac:true, sommet:true}, warn:{}, saisons:["ete"], crit:{}, visites:[], lien:"", notes:"Une cabane à faire est en orange sur la carte.", cree:2}
];

/*@@CULTURE@@*/
/* Textes proposés par les randonneurs et validés par l'auteur */
const KEY_CULT = "le-bon-toit-culture-ajouts";
const culturesAjoutees = () => { try { return modePartage ? (PARTAGE.culture || []) : (JSON.parse(localStorage.getItem(KEY_CULT)) || []); } catch(e){ return []; } };
culturesAjoutees().forEach(a => { if (a && a.id && a.titre && !CULTURE.some(x => x.id === a.id)) CULTURE.push(a); });

/* ================= Utilitaires ================= */
const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const num = v => (v === "" || v == null || isNaN(+v)) ? null : +v;
const fr1 = v => (Math.round(v*10)/10).toFixed(1).replace(".", ",");
const fmtKm = v => v == null ? "" : String(v).replace(".", ",") + " km";
const fmtAlt = v => v == null ? "" : Math.round(v).toLocaleString("fr-FR").replace(/\u202f/g, "\u00a0") + "\u00a0m";
const fmtDate = d => d ? new Date(d + "T12:00:00").toLocaleDateString("fr-FR", {day:"numeric", month:"long", year:"numeric"}) : "";
const fmtDateCourt = d => d ? new Date(d + "T12:00:00").toLocaleDateString("fr-FR", {day:"2-digit", month:"2-digit", year:"2-digit"}) : "";
const auj = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0,10); };
const fmtDuree = m => { m = Math.round(m/5)*5; const h = Math.floor(m/60), r = m%60; return h ? `${h}h${r?String(r).padStart(2,"0"):""}` : `${r} min`; };
const fmtTaille = o => o > 1e6 ? (o/1e6).toFixed(o > 1e7 ? 0 : 1).replace(".",",") + " Mo" : Math.max(1, Math.round(o/1e3)) + " ko";
const slug = s => String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,40) || "carnet";
const lsGet = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
const lsSet = (k,v) => { try { localStorage.setItem(k,v); } catch(e){} };
let toastT;
function toast(msg, ms=3200){ const t=$("#toast"); t.textContent=msg; t.hidden=false; clearTimeout(toastT); toastT=setTimeout(()=>t.hidden=true, ms); }

function minutes(s){
  if (s == null || s === "") return null;
  s = String(s).toLowerCase().replace(/\s+/g, "").replace(",", ".");
  let m = s.match(/^(\d+)(?:h|:)(\d{1,2})?(?:min|mn)?$/); if (m) return (+m[1])*60 + (+m[2]||0);
  m = s.match(/^(\d+)(?:min|mn|m)$/); if (m) return +m[1];
  m = s.match(/^(\d+(?:\.\d+)?)$/); if (m) return +m[1] <= 12 ? Math.round(+m[1]*60) : +m[1];
  return null;
}
function hav(a, b){ const R = 6371000, r = Math.PI/180, dLa = (b[0]-a[0])*r, dLo = (b[1]-a[1])*r;
  const x = Math.sin(dLa/2)**2 + Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dLo/2)**2; return 2*R*Math.asin(Math.sqrt(x)); }

const aFeu = c => c.chauffage === "Cheminée" || c.chauffage === "Poêle";
const aBois = c => c.bois === "Bois sur place" || c.bois === "Un peu de bois" || !!c.equip.reserveBois;
const aEau = c => c.eau === "Source à côté" || c.eau === "Source < 15 min" || c.eau === "Torrent / lac";
function score(c){
  const v = CRITERES.map(([k]) => c.crit[k]).filter(x => x > 0);
  return v.length ? v.reduce((a,b)=>a+b,0) / v.length : 0;
}
const ressenti = c => c.ressenti || 0;
const noteAff = c => ressenti(c) || score(c);
const nbNuits = c => c.visites.filter(v => v.nuit).length;
const derniere = c => c.visites.reduce((m,v) => v.date && v.date > m ? v.date : m, "") || "";
const couleurScore = s => `var(--n${Math.round(s)})`;
let modeCouleur = lsGet(KEY_COUL) === "note" ? "note" : "statut";
const couleur = c => c.statut === "afaire" ? "var(--afaire)" : (modeCouleur === "note" ? couleurScore(noteAff(c)) : "var(--faite)");
const badgeRess = c => ressenti(c) ? `<span class="ress" title="${P("Mon ressenti","Note")}">★ ${fr1(ressenti(c))}</span>` : "";
const badgeCrit = c => score(c) ? `<span class="score" style="--c:${couleurScore(score(c))}" title="Note par critères">${fr1(score(c))}</span>` : "";
const badgeScore = c => (badgeRess(c) + badgeCrit(c)) || `<span class="score vide">–</span>`;
/* Notes d'une cabane : celle de Corantin (son ressenti) + les avis validés des randonneurs.
   « Testée et approuvée » : au moins 3 avis notés, et pas plus d'un point et demi d'écart entre eux. */
function notesCabane(c){
  const l = (c.avisV || []).map(a => +a.note).filter(x => x > 0), r = ressenti(c), deCorantin = !!r && c.statut === "faite";
  if (deCorantin) l.push(r);
  const n = l.length, moy = n ? l.reduce((a, b) => a + b, 0) / n : 0;
  return {n, moy, deCorantin, approuvee: n >= 3 && Math.max(...l) - Math.min(...l) <= 1.5};
}
/* Données vérifiées (data/verification.json) : un mois « 2025-08 » devient « août 2025 » */
/* Alertes : « fermee » (signalée fermée ou réservée), « degradee » (abîmée), « prudence » (à vérifier) */
const NIV_ALERTE = {fermee:["Signalée fermée","Signalée fermée ou réservée : ne compte pas dessus pour dormir"], degradee:["Dégradée","Signalée abîmée : vérifie avant de partir"], prudence:["À vérifier","Un point à vérifier avant de partir"]};
const nivAlerte = c => c.verif_alerte ? (NIV_ALERTE[c.verif_alerte.niveau] ? c.verif_alerte.niveau : "prudence") : "";
const estFermee = c => nivAlerte(c) === "fermee";
const moisVerif = d => /^\d{4}-\d{2}$/.test(d||"") ? moisAnnee(d + "-15") : "";
function etoilesPot(n){ n = Math.round(n||0); return `<span class="stars pot" aria-label="environ ${n} sur 5">${"★".repeat(n)}<i>${"☆".repeat(5-n)}</i></span>`; }
function etoiles(n){ n = Math.round(n||0); return `<span class="stars" aria-label="${n} sur 5">${"★".repeat(n)}<i>${"★".repeat(5-n)}</i></span>`; }
function acces(c){ return [c.dist!=null?fmtKm(c.dist):"", c.dplus!=null?c.dplus+" m D+":"", c.duree||""].filter(Boolean).join(" · "); }
function feats(c){
  const f = [];
  if (aFeu(c)) f.push(`<span class="feat"><svg><use href="#i-feu"/></svg>${esc(c.chauffage)}</span>`);
  if (aBois(c)) f.push(`<span class="feat"><svg><use href="#i-bois"/></svg>Bois</span>`);
  if (aEau(c)) f.push(`<span class="feat"><svg><use href="#i-eau"/></svg>${c.equip.eauPotable ? "Eau potable" : "Eau"}</span>`);
  if (c.equip.hiver || c.ouverture === "Partie hiver ouverte") f.push(`<span class="feat"><svg><use href="#i-neige"/></svg>Hiver</span>`);
  if (c.places) f.push(`<span class="feat"><svg><use href="#i-lit"/></svg>${c.places} pl.</span>`);
  if (c.photos.length) f.push(`<span class="feat"><svg><use href="#i-photo"/></svg>${c.photos.length}</span>`);
  return f.join("");
}
/* Mention discrète : cabane testée ou non. Le statut reste neutre (« Testée ») ; le mot et les avis sont signés du prénom */
const OUVREUR = "Corantin";
const testeePar = () => P("Faite", "Testée");
const tagStatut = c => c.statut === "afaire"
  ? `<span class="statut afaire" title="${P("","Choisie après recherche, pas encore vue sur place")}">${P("À faire", "Non testée")}</span>`
  : `<span class="statut" title="${P("Tu y es allé","Décrite et notée après une visite")}"><svg aria-hidden="true"><use href="#i-check"/></svg>${testeePar()}</span>`;
function rateWidget(el, label){
  let val = 0, orig = 0, touched = false;
  el.classList.add("rate"); el.setAttribute("role","radiogroup"); el.setAttribute("aria-label", label);
  el.innerHTML = [1,2,3,4,5].map(i => `<button type="button" role="radio" data-n="${i}" aria-label="${i} sur 5">★</button>`).join("") + `<span class="rv"></span>`;
  const maj = () => { const r = Math.round(val);
    el.querySelectorAll("button").forEach(b => { const n = +b.dataset.n; b.classList.toggle("on", n <= r); b.setAttribute("aria-checked", n === r); });
    el.querySelector(".rv").textContent = val ? (Number.isInteger(val) ? val : fr1(val)) : ""; };
  el.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const n = +b.dataset.n; val = (Math.round(val) === n ? 0 : n); touched = true; maj(); });
  return { set(v){ val = orig = v || 0; touched = false; maj(); }, get(){ return touched ? val : orig; } };
}
const selectOpts = (el, list) => el.innerHTML = list.map(o => `<option>${esc(o)}</option>`).join("");
async function copier(txt){
  try { await navigator.clipboard.writeText(txt); return true; }
  catch(e){ const ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch(_){} ta.remove(); return ok; }
}
function telecharger(nom, contenu, type){
  const url = URL.createObjectURL(contenu instanceof Blob ? contenu : new Blob([contenu], {type}));
  const a = document.createElement("a"); a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 4000);
}
const blobVersDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
function dataURLVersBlob(d){ const [h, b64] = d.split(","); const mime = (h.match(/data:([^;]+)/)||[])[1] || "image/jpeg";
  const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i=0;i<bin.length;i++) u[i] = bin.charCodeAt(i); return new Blob([u], {type:mime}); }

/* ================= IndexedDB (photos, réglages) ================= */
const idb = (() => {
  let dbp = null;
  const ouvrir = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open("carnet-cabanes", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("photos", {keyPath:"id"}); r.result.createObjectStore("meta"); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const st = async (n, m) => (await ouvrir()).transaction(n, m).objectStore(n);
  return {
    get: async (n,k) => req((await st(n,"readonly")).get(k)),
    put: async (n,v,k) => req(k === undefined ? (await st(n,"readwrite")).put(v) : (await st(n,"readwrite")).put(v,k)),
    del: async (n,k) => req((await st(n,"readwrite")).delete(k)),
    all: async n => req((await st(n,"readonly")).getAll())
  };
})();

/* ================= Données ================= */
function migrer(c){
  if (c.statut !== "afaire") c.statut = "faite";
  c.equip = c.equip || {}; c.warn = c.warn || {}; c.saisons = Array.isArray(c.saisons) ? c.saisons : [];
  c.crit = c.crit || {}; c.visites = Array.isArray(c.visites) ? c.visites : []; c.photos = Array.isArray(c.photos) ? c.photos : [];
  c.avisV = Array.isArray(c.avisV) ? c.avisV : []; c.sigV = Array.isArray(c.sigV) ? c.sigV : [];
  if (c.statut === "faite" && !c.visites.length && c.date) c.visites.push({id:uid(), date:c.date});
  for (const k of ["difficulte","balisage","etat","chauffage","bois","eau","couchage","ouverture","reseau"]) if (!c[k]) c[k] = "Inconnu";
  if (c.note && c.ressenti == null) c.ressenti = c.note;   /* ancienne note globale = ressenti */
  delete c.note;
  if (c.v4 !== 1 && typeof c.id === "string" && c.id.startsWith("xl-")){   /* complète une fois les cabanes importées de l'Excel */
    const k = c.id.slice(3);
    if (XL_BERGER.has(k) && c.berger == null) c.berger = true;
    if (XL_RIVIERE.has(k) && c.equip.riviere == null) c.equip.riviere = true;
    c.v4 = 1;
  }
  /* v5 : une cabane de berger « toujours ouverte » devient « pastorale, partie libre » (une seule fois : un choix fait ensuite est respecté) */
  if (c.v5 !== 1){ if (c.ouverture === "Toujours ouvert" && (c.berger || c.type === "Cabane pastorale")) c.ouverture = "Pastorale partagée"; c.v5 = 1; }
  /* v6 : une cabane de berger notée « partie hiver ouverte » n'est pas un refuge gardé : une partie reste libre */
  if (c.v6 !== 1){ if (c.ouverture === "Partie hiver ouverte" && c.type === "Cabane pastorale") c.ouverture = "Pastorale partagée"; c.v6 = 1; }
  if (!OPTIONS.ouverture.includes(c.ouverture)) c.ouverture = "Inconnu";
  return c;
}
const XL_BERGER = new Set(["llassies","pradettes","lhurs","caraussans","barlonguere","port-urets","col-terme","sarnes","etang-tort","prat-baillat","cuyalar-lagne","lapassa","saoutelle","caillaous","ansabere","bassia","esquierry","rat"]);
const XL_RIVIERE = new Set(["rieutort","barlonguere","lacarde","counc","petite-estibere","lourde","sausse","pomero","esquierry","hilette","urets"]);
function chargerLocal(){
  try { const r = localStorage.getItem(KEY); if (r !== null){ const d = JSON.parse(r); if (Array.isArray(d)) return d.map(migrer); } } catch(e){}
  return null;
}
let cabanes = modePartage ? PARTAGE.cabanes.map(migrer) : (chargerLocal() || JSON.parse(JSON.stringify(EXEMPLES)).map(migrer));
let favoris = new Set(); try { favoris = new Set(JSON.parse(lsGet(KEY_FAVS)) || []); } catch(e){}
const sauverFavoris = () => { lsSet(KEY_FAVS, JSON.stringify([...favoris])); if (typeof envoyerCarnet === "function") envoyerCarnet(); };
const photosDB = new Map();
const urlCache = new Map();
function urlPhoto(p){ if (p.url) return p.url; if (!urlCache.has(p.id)) urlCache.set(p.id, URL.createObjectURL(p.blob)); return urlCache.get(p.id); }

let bkTimer = null;
function sauver(){
  if (modePartage) return;
  try { localStorage.setItem(KEY, JSON.stringify(cabanes)); }
  catch(e){ toast("Impossible d'enregistrer dans ce navigateur. Télécharge une sauvegarde."); }
  clearTimeout(bkTimer); bkTimer = setTimeout(ecrireSauvegarde, 1500);
}

/* ================= Carte ================= */
const ign = (layer, fmt) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=${fmt}`;
const OSM = "© contributeurs OpenStreetMap";
/* Cinq fonds suffisent. Par défaut : OpenTopoMap, sobre, avec le relief, des deux côtés de la frontière */
const FOND_DEF = "Topo · OpenTopoMap";
const fonds = {
  "Topo · OpenTopoMap": L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {maxZoom:17, attribution:OSM+", SRTM · © OpenTopoMap (CC-BY-SA)"}),
  "Plan IGN (France)": L.tileLayer(ign("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2","image/png"), {maxZoom:19, attribution:"© IGN Géoplateforme"}),
  "Topo Espagne · IGN España": L.tileLayer("https://www.ign.es/wmts/mapa-raster?layer=MTN&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix={z}&TileCol={x}&TileRow={y}", {maxZoom:18, attribution:"© IGN España"}),
  "Rando · OSM + sentiers": L.layerGroup([
    L.tileLayer("https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png", {maxZoom:20, attribution:OSM+" · tuiles OSM France"}),
    L.tileLayer("https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png", {maxZoom:18, opacity:.9, attribution:"sentiers © Waymarked Trails"})
  ]),
  "Photo aérienne IGN": L.tileLayer(ign("ORTHOIMAGERY.ORTHOPHOTOS","image/jpeg"), {maxZoom:19, attribution:"© IGN Géoplateforme"})
};
const calques = {
  "Sentiers de rando balisés": L.tileLayer("https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png", {maxZoom:18, opacity:.85, attribution:"© Waymarked Trails"}),
  "Pentes > 30° (IGN)": L.tileLayer(ign("GEOGRAPHICALGRIDSYSTEMS.SLOPES.MOUNTAIN","image/png"), {maxZoom:17, opacity:.55, attribution:"© IGN"})
};
let vue = null; try { vue = JSON.parse(lsGet(KEY_VUE)); if (!vue || !isFinite(vue.lat) || !isFinite(vue.lng) || !isFinite(vue.z)) vue = null; } catch(e){}
const map = L.map("map", {zoomControl:false}).setView(vue ? [vue.lat, vue.lng] : [42.85, 0.15], vue ? vue.z : 9);
L.control.zoom({position:"topright"}).addTo(map);
L.control.scale({imperial:false, position:"bottomright"}).addTo(map);
if (!lsGet("cdh-fond-topo")){ lsSet(KEY_FOND, FOND_DEF); lsSet("cdh-fond-topo", "1"); }  /* nouveau fond sobre affiché une première fois */
const fondNom = fonds[lsGet(KEY_FOND)] ? lsGet(KEY_FOND) : FOND_DEF;
fonds[fondNom].addTo(map);
let calquesOn = []; try { calquesOn = JSON.parse(lsGet(KEY_CALQUES)) || []; } catch(e){}
calquesOn.forEach(n => calques[n] && calques[n].addTo(map));
L.control.layers(fonds, calques, {position:"topright"}).addTo(map);
/* La carte se recalcule dès que sa zone change de taille (sinon une partie peut rester vide) */
if (window.ResizeObserver){ let roT; new ResizeObserver(() => { clearTimeout(roT); roT = setTimeout(() => { if (!$("#map").clientWidth) return; map.invalidateSize({pan:false}); if (typeof placerIJ === "function") placerIJ(); }, 60); }).observe($("#map")); }
addEventListener("load", () => map.invalidateSize({pan:false}));
map.on("baselayerchange", e => lsSet(KEY_FOND, e.name));
map.on("overlayadd overlayremove", () => lsSet(KEY_CALQUES, JSON.stringify(Object.keys(calques).filter(n => map.hasLayer(calques[n])))));
map.on("moveend", () => { if (modePartage || !$("#map").clientWidth) return; const c = map.getCenter(); if (isFinite(c.lat) && isFinite(c.lng)) lsSet(KEY_VUE, JSON.stringify({lat:c.lat, lng:c.lng, z:map.getZoom()})); });

const Legende = L.Control.extend({ options:{position:"bottomleft"}, onAdd(){
  const d = L.DomUtil.create("div", "legende");
  d.innerHTML = `<div class="seg" role="group" aria-label="Couleur des repères"><button type="button" data-c="statut">Par statut</button><button type="button" data-c="note">Par note</button></div><div class="lg-items" id="lgItems"></div>`;
  L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d);
  d.addEventListener("click", e => { const b = e.target.closest("button[data-c]"); if (!b) return; modeCouleur = b.dataset.c; lsSet(KEY_COUL, modeCouleur); majLegende(); rendre(); });
  return d; }});
map.addControl(new Legende());
function majLegende(){
  document.querySelectorAll(".legende [data-c]").forEach(b => b.classList.toggle("on", b.dataset.c === modeCouleur));
  const it = $("#lgItems"); if (!it) return;
  const ico = (t, creux, coul) => `<span class="pin lg-pin${creux?" creux":""}">${pinSvg.replace("<svg", `<svg style="--c:${coul}" aria-hidden="true"`)}</span>`;
  it.innerHTML = (modeCouleur === "statut"
    ? `<div>${ico("", false, "var(--faite)")}${P("Faite (déjà visitée)","Testée")}</div>`
    : `<div><span class="lg-grad"></span> Note 1 → 5</div><div>${ico("", false, "var(--n0)")}${P("Faite, pas notée","Testée, pas notée")}</div>`)
    + `<div>${ico("", true, "var(--afaire)")}${P("À faire","Non testée")}</div>`
    + (cabanes.some(estFermee) ? `<div>${ico("", false, "#8C877C")}Signalée fermée</div>` : "")
    + `<div><span class="coeur" style="width:11px;text-align:center">♥</span>Coup de cœur${P(""," de " + OUVREUR)}</div>`
    + (typeof riOn !== "undefined" && riOn ? `<div><i style="background:#1C211D;box-shadow:0 0 0 1.5px #fff;transform:scale(.7)"></i>Autres abris (refuges.info), non vérifiés</div>` : "");
}

const pinSvg = `<svg viewBox="0 0 32 40"><path class="p" d="M16 38.5S3.5 24.5 3.5 15.5a12.5 12.5 0 1 1 25 0c0 9-12.5 23-12.5 23z"/><path class="h" d="M9.5 17.5 16 11l6.5 6.5V22h-13z"/><circle class="cc" cx="26" cy="5.5" r="4.5"/></svg>`;
/* Repère : la maison. Pleine = testée (couleur selon le statut ou la note), claire bordée de couleur = non testée.
   En zoomant (14 et plus), la note s'affiche à côté des cabanes testées. Le type de cabane reste dans la fiche et les filtres. */
const ZOOM_NOTES = 14;
function icone(c, sel, z){
  const creux = c.statut === "afaire", n = !creux && (z ?? map.getZoom()) >= ZOOM_NOTES ? noteAff(c) : 0;
  return L.divIcon({className:"pin"+(creux?" creux":"")+(c.coeur?" coeur":"")+(c.verif_alerte?" alerte "+nivAlerte(c):"")+(sel?" sel":""), iconSize:[30,38], iconAnchor:[15,37],
    html:pinSvg.replace("<svg", `<svg style="--c:${couleur(c)}"`) + (n ? `<span class="pin-note">${fr1(n)}</span>` : "")});
}
const iconeTmp = L.divIcon({className:"pin tmp", html:pinSvg, iconSize:[30,38], iconAnchor:[15,37]});
const iconeDepart = L.divIcon({className:"flag", html:`<svg viewBox="0 0 28 34"><path d="M5 33V3" stroke="#1c2924" stroke-width="2.5" stroke-linecap="round"/><path d="M6 3h17l-4 6 4 6H6z" fill="#2c7a4b" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>`, iconSize:[28,34], iconAnchor:[5,33]});
const calque = L.layerGroup().addTo(map);
const traceLayer = L.layerGroup().addTo(map);
const marqueurs = new Map();

/* ================= Filtres ================= */
const DEF_FILTRE = {q:"", statut:"tous", types:[], ressMin:0, noteMin:0, envieMin:0, coeur:false, nuit:false, photos:false, favoris:false, altMin:null, altMax:null, distMax:null, dplusMax:null,
  dureeMax:null, diffMax:"", balisage:"", placesMin:null, equip:[], saisons:[], eviter:[], massif:""};
let filtre = {...DEF_FILTRE};
if (!modePartage) try { const f = JSON.parse(lsGet(KEY_FILTRE)); if (f) filtre = {...DEF_FILTRE, ...f}; } catch(e){}
const sauverFiltre = () => { if (!modePartage) lsSet(KEY_FILTRE, JSON.stringify(filtre)); };
const TRI_OPTS = modePartage
  ? [["ressenti","Tri : note"],["note","Tri : note détaillée"],["nom","Tri : nom"],["alt","Tri : altitude"],["dist","Tri : distance d'accès"],["duree","Tri : durée d'accès"],["visite","Tri : dernier passage"]]
  : [["ressenti","Tri : ressenti"],["note","Tri : note critères"],["envie","Tri : envie"],["nom","Tri : nom"],["alt","Tri : altitude"],["dist","Tri : distance d'accès"],["duree","Tri : durée d'accès"],["visite","Tri : dernière visite"],["recent","Tri : ajout récent"]];
let tri = lsGet("carnet-cabanes-tri") || "ressenti";
if (!TRI_OPTS.some(([k]) => k === tri)) tri = "ressenti";

function passe(c, f){
  const q = f.q.trim().toLowerCase();
  if (q && ![c.nom,c.massif,c.depart,c.notes,c.mot,c.type,...c.visites.map(v=>v.com)].join(" ").toLowerCase().includes(q)) return false;
  if (f.statut !== "tous" && c.statut !== f.statut) return false;
  if (f.types.length && !f.types.includes(c.type)) return false;
  if (f.ressMin && ressenti(c) < f.ressMin) return false;
  if (f.noteMin && score(c) < f.noteMin) return false;
  if (f.envieMin && c.statut === "afaire" && (c.envie||0) < f.envieMin) return false;
  if (f.coeur && !c.coeur) return false;
  if (f.favoris && !favoris.has(c.id)) return false;
  if (f.nuit && !nbNuits(c)) return false;
  if (f.photos && !c.photos.length) return false;
  if (f.altMin != null && (c.alt == null || c.alt < f.altMin)) return false;
  if (f.altMax != null && (c.alt == null || c.alt > f.altMax)) return false;
  if (f.distMax != null && (c.dist == null || c.dist > f.distMax)) return false;
  if (f.dplusMax != null && (c.dplus == null || c.dplus > f.dplusMax)) return false;
  if (f.dureeMax != null){ const m = minutes(c.duree); if (m == null || m > f.dureeMax*60) return false; }
  if (f.diffMax){ const i = DIFF.indexOf(c.difficulte); if (i < 0 || i > DIFF.indexOf(f.diffMax)) return false; }
  if (f.balisage === "Sentier balisé" && c.balisage !== "Sentier balisé") return false;
  if (f.balisage === "nonhors" && !(c.balisage === "Sentier non balisé" || c.balisage === "Hors sentier")) return false;
  if (f.placesMin != null && (c.places == null || c.places < f.placesMin)) return false;
  for (const k of f.equip){ const d = F_EQUIP.find(x=>x[0]===k); if (d && !d[2](c)) return false; }
  for (const k of f.eviter){ const d = F_EVITER.find(x=>x[0]===k); if (d && !d[2](c)) return false; }
  if (f.saisons.length && !f.saisons.every(s => s === "toutes" ? toutesSaisons(c) : c.saisons.includes(s))) return false;
  if (f.massif && c.massif !== f.massif) return false;
  return true;
}
const TRIS = {
  ressenti:(a,b)=>ressenti(b)-ressenti(a) || score(b)-score(a) || (b.envie||0)-(a.envie||0) || a.nom.localeCompare(b.nom,"fr"),
  note:(a,b)=>score(b)-score(a) || ressenti(b)-ressenti(a) || (b.envie||0)-(a.envie||0) || a.nom.localeCompare(b.nom,"fr"),
  envie:(a,b)=>(b.envie||0)-(a.envie||0) || score(b)-score(a),
  nom:(a,b)=>a.nom.localeCompare(b.nom,"fr"),
  alt:(a,b)=>(b.alt??-1)-(a.alt??-1),
  dist:(a,b)=>(a.dist??1e9)-(b.dist??1e9),
  duree:(a,b)=>(minutes(a.duree)??1e9)-(minutes(b.duree)??1e9),
  visite:(a,b)=>derniere(b).localeCompare(derniere(a)),
  recent:(a,b)=>(b.cree||0)-(a.cree||0)
};
const filtrees = () => cabanes.filter(c => passe(c, filtre)).sort(TRIS[tri] || TRIS.note);

function filtresActifs(){
  const a = [], f = filtre, rm = fn => () => { fn(); sauverFiltre(); syncFiltresUI(); rendre(); };
  f.types.forEach(t => a.push([t, rm(()=>f.types = f.types.filter(x=>x!==t))]));
  if (f.ressMin) a.push([`${P("Ressenti","Note")} ≥ ${String(f.ressMin).replace(".",",")}`, rm(()=>f.ressMin=0)]);
  if (f.noteMin) a.push([`${P("Note critères","Note détaillée")} ≥ ${String(f.noteMin).replace(".",",")}`, rm(()=>f.noteMin=0)]);
  if (f.envieMin) a.push([`Envie ≥ ${f.envieMin}`, rm(()=>f.envieMin=0)]);
  if (f.coeur) a.push(["♥ Coups de cœur", rm(()=>f.coeur=false)]);
  if (f.favoris) a.push(["Mes favoris", rm(()=>f.favoris=false)]);
  if (f.nuit) a.push([P("Déjà dormi","Nuit de " + OUVREUR), rm(()=>f.nuit=false)]);
  if (f.photos) a.push(["Avec photos", rm(()=>f.photos=false)]);
  if (f.altMin != null) a.push([`Alt. ≥ ${f.altMin} m`, rm(()=>f.altMin=null)]);
  if (f.altMax != null) a.push([`Alt. ≤ ${f.altMax} m`, rm(()=>f.altMax=null)]);
  if (f.distMax != null) a.push([`≤ ${String(f.distMax).replace(".",",")} km`, rm(()=>f.distMax=null)]);
  if (f.dplusMax != null) a.push([`D+ ≤ ${f.dplusMax} m`, rm(()=>f.dplusMax=null)]);
  if (f.dureeMax != null) a.push([`≤ ${String(f.dureeMax).replace(".",",")} h`, rm(()=>f.dureeMax=null)]);
  if (f.diffMax) a.push([`Jusqu'à ${f.diffMax.toLowerCase()}`, rm(()=>f.diffMax="")]);
  if (f.balisage) a.push([f.balisage === "nonhors" ? "Non balisé" : "Balisé", rm(()=>f.balisage="")]);
  if (f.placesMin != null) a.push([`≥ ${f.placesMin} places`, rm(()=>f.placesMin=null)]);
  f.equip.forEach(k => { const d = F_EQUIP.find(x=>x[0]===k); if (d) a.push([d[1], rm(()=>f.equip = f.equip.filter(x=>x!==k))]); });
  f.saisons.forEach(k => { const d = [["toutes","Toutes saisons"], ...SAISONS].find(x=>x[0]===k); if (d) a.push([d[1], rm(()=>f.saisons = f.saisons.filter(x=>x!==k))]); });
  f.eviter.forEach(k => { const d = F_EVITER.find(x=>x[0]===k); if (d) a.push([d[1], rm(()=>f.eviter = f.eviter.filter(x=>x!==k))]); });
  if (f.massif) a.push([f.massif, rm(()=>f.massif="")]);
  return a;
}
const chipsHtml = (list, attr) => list.map(([k,l]) => `<button type="button" class="chip" data-${attr}="${esc(k)}">${esc(l)}</button>`).join("");
$("#fTypes").innerHTML = OPTIONS.type.map(t => `<button type="button" class="chip" data-t="${esc(t)}">${esc(t)}</button>`).join("");
$("#fEquip").innerHTML = chipsHtml(F_EQUIP, "e");
$("#fSaisons").innerHTML = chipsHtml([["toutes","Toutes saisons"], ...SAISONS], "s");
$("#fEviter").innerHTML = chipsHtml(F_EVITER, "v");
compterFiltres();
$("#fDiffMax").innerHTML = `<option value="">Peu importe</option>` + DIFF.map(d => `<option>${d}</option>`).join("");
const toggleArr = (arr, v) => arr.includes(v) ? arr.filter(x=>x!==v) : [...arr, v];
$("#fpanel").addEventListener("click", e => {
  const b = e.target.closest(".chip"); if (!b) return;
  if (b.dataset.t) filtre.types = toggleArr(filtre.types, b.dataset.t);
  else if (b.dataset.e) filtre.equip = toggleArr(filtre.equip, b.dataset.e);
  else if (b.dataset.s) filtre.saisons = toggleArr(filtre.saisons, b.dataset.s);
  else if (b.dataset.v) filtre.eviter = toggleArr(filtre.eviter, b.dataset.v);
  else if (b.dataset.b) filtre[b.dataset.b] = !filtre[b.dataset.b];
  sauverFiltre(); syncFiltresUI(); rendre();
});
const BIND = [["#fRessMin","ressMin",true,0],["#fNoteMin","noteMin",true,0],["#fEnvieMin","envieMin",true,0],["#fAltMin","altMin",true,null],["#fAltMax","altMax",true,null],
  ["#fDistMax","distMax",true,null],["#fDplusMax","dplusMax",true,null],["#fDureeMax","dureeMax",true,null],["#fPlacesMin","placesMin",true,null],
  ["#fDiffMax","diffMax",false,""],["#fBalisage","balisage",false,""],["#fMassif","massif",false,""]];
let fT;
BIND.forEach(([sel, k, isNum, vide]) => $(sel).addEventListener("input", e => {
  const v = e.target.value; filtre[k] = isNum ? (num(v) ?? vide) : v;
  clearTimeout(fT); fT = setTimeout(() => { sauverFiltre(); syncFiltresUI(false); rendre(); }, 120);
}));
function compterFiltres(){
  const pose = (sel, test) => document.querySelectorAll(sel).forEach(b => { const n = cabanes.filter(c => test(b, c)).length;
    if (!b.dataset.lab) b.dataset.lab = b.textContent; b.innerHTML = `${esc(b.dataset.lab)} <span class="n">${n}</span>`; b.hidden = modePartage && !n && !b.classList.contains("on"); });
  pose("#fTypes .chip", (b, c) => c.type === b.dataset.t);
  pose("#fEquip .chip", (b, c) => { const d = F_EQUIP.find(x => x[0] === b.dataset.e); return d ? d[2](c) : false; });
  pose("#fSaisons .chip", (b, c) => b.dataset.s === "toutes" ? toutesSaisons(c) : c.saisons.includes(b.dataset.s));
}
function syncFiltresUI(champs=true){
  const f = filtre; if (!modePartage) compterFiltres();
  document.querySelectorAll("#fTypes .chip").forEach(b => b.classList.toggle("on", f.types.includes(b.dataset.t)));
  document.querySelectorAll("#fEquip .chip").forEach(b => b.classList.toggle("on", f.equip.includes(b.dataset.e)));
  document.querySelectorAll("#fSaisons .chip").forEach(b => b.classList.toggle("on", f.saisons.includes(b.dataset.s)));
  document.querySelectorAll("#fEviter .chip").forEach(b => b.classList.toggle("on", f.eviter.includes(b.dataset.v)));
  document.querySelectorAll("#fpanel [data-b]").forEach(b => b.classList.toggle("on", !!f[b.dataset.b]));
  if (champs){
    const massifs = [...new Set(cabanes.map(c=>c.massif).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr"));
    $("#fMassif").innerHTML = `<option value="">Tous les massifs</option>` + massifs.map(m=>`<option>${esc(m)}</option>`).join("");
    $("#massifs").innerHTML = massifs.map(m=>`<option value="${esc(m)}">`).join("");
    BIND.forEach(([sel,k]) => { $(sel).value = f[k] ?? ""; });
    $("#q").value = f.q;
    document.querySelectorAll("#segStatut button").forEach(b => b.classList.toggle("on", b.dataset.v === f.statut));
  }
  const act = filtresActifs();
  $("#nbFiltres").textContent = act.length || "";
  $("#resetF").hidden = !act.length && !f.q && f.statut === "tous";
  const box = $("#actifs"); box.innerHTML = "";
  act.forEach(([l, fn]) => { const b = document.createElement("button"); b.type = "button"; b.className = "actif"; b.innerHTML = `${esc(l)}<b aria-hidden="true">×</b>`;
    b.setAttribute("aria-label", "Retirer le filtre " + l); b.onclick = fn; box.appendChild(b); });
}
$("#btnFiltres").addEventListener("click", e => { const p = $("#fpanel"); p.hidden = !p.hidden; e.currentTarget.setAttribute("aria-expanded", !p.hidden);
  e.currentTarget.classList.toggle("on", !p.hidden); if (!p.hidden) $("#listeScroll").scrollTop = 0; });
$("#resetF").addEventListener("click", () => { filtre = {...DEF_FILTRE}; sauverFiltre(); syncFiltresUI(); rendre(); });
$("#q").addEventListener("input", e => { filtre.q = e.target.value; clearTimeout(fT); fT = setTimeout(()=>{ sauverFiltre(); syncFiltresUI(false); rendre(); }, 120); });
$("#segStatut").addEventListener("click", e => { const b = e.target.closest("button"); if(!b) return; filtre.statut = b.dataset.v; sauverFiltre(); syncFiltresUI(); rendre(); });
$("#tri").innerHTML = TRI_OPTS.map(([k,l]) => `<option value="${k}">${l}</option>`).join("");
$("#tri").value = tri;
$("#tri").addEventListener("change", e => { tri = e.target.value; lsSet("carnet-cabanes-tri", tri); rendre(); });

/* ================= Rendu liste + carte ================= */
let selId = null, edition = null, tmpMarker = null, placement = false, vueCourante = "liste";

function rendre(){
  const l = filtrees();
  pointsCarte = l.filter(c => c.lat!=null && c.lng!=null && !(edition && edition.id===c.id));
  dessinerReperes();
  const n = l.length, tot = cabanes.length;
  $("#count").textContent = (n===tot ? `${n} cabane${n>1?"s":""}` : `${n} sur ${tot}`);
  $("#handleTxt").textContent = `${modePartage ? "Les cabanes" : "Mes cabanes"} · ${n}${n!==tot?" / "+tot:""}`;
  $("#nTous").textContent = tot; $("#nFaite").textContent = cabanes.filter(c=>c.statut==="faite").length; $("#nAfaire").textContent = cabanes.filter(c=>c.statut==="afaire").length;
  $("#exBar").innerHTML = !modePartage && cabanes.some(c=>c.exemple) ? `<div class="exbar"><span>Les fiches « exemple » sont là pour la démo.</span><button class="linkbtn" type="button" id="delEx">Supprimer les exemples</button></div>` : "";
  const list = $("#list");
  if (!tot) list.innerHTML = `<div class="empty"><strong>Ton carnet est vide</strong><span>Clique sur « Ajouter une cabane » puis sur la carte, ou active refuges.info pour piocher des cabanes existantes.</span></div>`;
  else if (!n && filtre.favoris && !favoris.size) list.innerHTML = `<div class="empty"><strong>Pas encore de favori</strong><span>Touche le cœur d'une cabane pour la retrouver ici.</span></div>`;
  else if (!n) list.innerHTML = `<div class="empty"><strong>Aucune cabane ne correspond</strong><span>Retire un filtre pour en voir plus.</span></div>`;
  else list.innerHTML = l.map(c => `
    <div class="card${c.id===selId?" sel":""}" data-id="${esc(c.id)}" tabindex="0" role="button">
      <span class="dot" style="background:${couleur(c)}"></span>
      <h3>${c.coeur?'<span class="coeur" aria-label="Coup de cœur">♥</span> ':""}${esc(c.nom)}</h3>
      <span class="right">${modePartage ? coeurBtn(c) : ""}<span class="alt">${fmtAlt(c.alt)}</span>${c.statut==="faite"?badgeScore(c):(modePartage && c.potentiel ? `<span class="pot-mini" title="Potentiel estimé, avant visite">≈ ${fr1(c.potentiel)}</span>` : "")}</span>
      <div class="meta">${esc(c.type)}${c.massif?" · "+esc(c.massif):""}${acces(c)?" · "+esc(acces(c)):""}</div>
      <div class="feats">${c.verif_alerte ? `<span class="tag alerte" title="${NIV_ALERTE[nivAlerte(c)][1]}">${NIV_ALERTE[nivAlerte(c)][0]}</span>` : ""}${tagStatut(c)}${c.statut==="afaire"&&c.envie?etoiles(c.envie):""}${feats(c)}${c.exemple?'<span class="tag ex">exemple</span>':""}</div>
    </div>`).join("");
  if (vueCourante === "detail") rendreDetail();
  if (!$("#pageClassement").hidden) rendreClassement();
  rendreBandeau();
}
/* Le cœur des favoris : sur chaque carte de la liste, dans la fiche et dans la bulle de la carte */
function coeurBtn(c, grand){ const on = favoris.has(c.id);
  return `<button type="button" class="coeur-fav${on ? " on" : ""}${grand ? " grand" : ""}" data-favc="${esc(c.id)}" aria-pressed="${on}" title="${on ? "Retirer de mes favoris" : "Ajouter à mes favoris"}" aria-label="${on ? "Retirer " + esc(c.nom) + " de mes favoris" : "Ajouter " + esc(c.nom) + " à mes favoris"}"><svg aria-hidden="true"><use href="#${on ? "i-garde" : "i-garder"}"/></svg></button>`; }
function basculerFavori(id){
  const c = cabanes.find(x => x.id === id); if (!c) return;
  if (favoris.has(id)) favoris.delete(id); else favoris.add(id);
  sauverFavoris();
  document.querySelectorAll(`[data-favc="${CSS.escape(id)}"]`).forEach(b => b.outerHTML = coeurBtn(c, b.classList.contains("grand")));
  if (filtre.favoris) rendre();
  if (!$("#pageProfil").hidden) rendreProfil();
  toast(favoris.has(id) ? `${c.nom} est dans tes favoris` : `${c.nom} n'est plus dans tes favoris`);
}
document.addEventListener("click", e => { const b = e.target.closest("[data-favc]"); if (!b) return; e.preventDefault(); e.stopPropagation(); basculerFavori(b.dataset.favc); }, true);
document.addEventListener("keydown", e => { const b = e.target.closest && e.target.closest("[data-favc]"); if (b && (e.key === "Enter" || e.key === " ")) e.stopPropagation(); }, true);

/* Regroupement au dézoom : les repères trop proches (moins de 38 px) forment une pastille chiffrée.
   Un clic sur la pastille zoome dessus. À partir du zoom 12, chaque cabane a son repère. La cabane ouverte reste toujours visible. */
let pointsCarte = [];
const ZOOM_DETAIL = 12, RAYON_GROUPE = 38;
function dessinerReperes(){
  calque.clearLayers(); marqueurs.clear();
  const z = map.getZoom(), groupes = [];
  for (const c of pointsCarte){
    const pt = map.project([c.lat, c.lng], z);
    const g = (z < ZOOM_DETAIL && c.id !== selId) ? groupes.find(g => !g.seul && g.pt.distanceTo(pt) < RAYON_GROUPE) : null;
    if (g){ g.cs.push(c); g.pt = g.pt.multiplyBy(g.cs.length - 1).add(pt).divideBy(g.cs.length); }
    else groupes.push({cs:[c], pt, seul: c.id === selId});
  }
  for (const g of groupes){
    if (g.cs.length === 1){
      const c = g.cs[0];
      const m = L.marker([c.lat, c.lng], {icon:icone(c, c.id===selId, z), title:c.nom, alt:c.nom, riseOnHover:true, zIndexOffset:c.id===selId?500:0});
      m.on("click", () => ouvrirDetail(c.id, false));
      m.addTo(calque); marqueurs.set(c.id, m);
    } else {
      const n = g.cs.length, b = L.latLngBounds(g.cs.map(c => [c.lat, c.lng])), d = Math.round(30 + Math.min(n, 15) * 1.3);
      const m = L.marker(map.unproject(g.pt, z), {title:`${n} cabanes : zoomer`, alt:`${n} cabanes`, zIndexOffset:200,
        icon:L.divIcon({className:"groupe", iconSize:[d,d], iconAnchor:[d/2,d/2], html:`<span>${n}</span>`})});
      m.on("click", () => map.fitBounds(b, {padding:[70,70], maxZoom:Math.max(z + 2, ZOOM_DETAIL)}));
      m.addTo(calque);
    }
  }
}
map.on("zoomend", dessinerReperes);
function majSelection(){
  document.querySelectorAll(".card").forEach(el => el.classList.toggle("sel", el.dataset.id === selId));
  dessinerReperes();
  majTrace();
}
function centrer(c, ouvrir=true){
  if (!c || c.lat == null) return;
  const z = Math.max(map.getZoom(), 14);
  let cible = L.latLng(c.lat, c.lng);
  if (innerWidth <= 760 && !$("#panel").classList.contains("closed")){   /* sur mobile, garder le repère au-dessus du tiroir */
    const pt = map.project(cible, z).add([0, map.getSize().y * 0.3]); cible = map.unproject(pt, z);
  }
  map.flyTo(cible, z, {duration:.6});
  if (ouvrir) setTimeout(() => { if (vueCourante !== "detail" || selId !== c.id) ouvrirDetail(c.id, false); }, 650);
}
function majTrace(){
  traceLayer.clearLayers();
  const c = cabanes.find(x=>x.id===selId);
  if (!c || !c.trace || !c.trace.length || vueCourante !== "detail") return;
  L.polyline(c.trace.map(p=>[p[0],p[1]]), {color:"#B8461F", weight:4, opacity:.8, dashArray:"6 6"}).addTo(traceLayer);
  if (c.departLat != null) L.marker([c.departLat, c.departLng], {icon:iconeDepart, interactive:false}).addTo(traceLayer);
}

$("#list").addEventListener("click", e => { const c = e.target.closest(".card"); if (c) ouvrirDetail(c.dataset.id, true); });
$("#list").addEventListener("keydown", e => { if (e.key==="Enter"){ const c = e.target.closest(".card"); if (c) ouvrirDetail(c.dataset.id, true); }});
$("#exBar").addEventListener("click", async e => { if (e.target.id !== "delEx") return;
  for (const c of cabanes.filter(c=>c.exemple)) await supprimerPhotosCabane(c);
  cabanes = cabanes.filter(c=>!c.exemple); sauver(); syncFiltresUI(); rendre(); toast("Exemples supprimés"); });
$("#handle").addEventListener("click", () => $("#panel").classList.toggle("closed"));
function majBtnListe(){
  const rep = $("#pageCarte").classList.contains("replie");
  $("#btnListe").innerHTML = rep ? `<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>Afficher la liste` : `<svg viewBox="0 0 24 24"><use href="#i-back"/></svg>Masquer la liste`;
  $("#btnListe").setAttribute("aria-expanded", !rep);
}
function replierListe(rep){
  $("#pageCarte").classList.toggle("replie", rep); lsSet("carnet-cabanes-liste-repliee", rep ? "1" : "");
  majBtnListe(); map.invalidateSize({pan:false});
}
$("#btnListe").addEventListener("click", () => replierListe(!$("#pageCarte").classList.contains("replie")));
if (lsGet("carnet-cabanes-liste-repliee") === "1" && innerWidth > 760) $("#pageCarte").classList.add("replie");
majBtnListe();
$("#btnFit").addEventListener("click", () => {
  const pts = filtrees().filter(c=>c.lat!=null).map(c=>[c.lat,c.lng]);
  if (!pts.length){ toast("Aucune cabane à afficher"); return; }
  map.fitBounds(L.latLngBounds(pts), {padding:[50,50], maxZoom:14});
  if (innerWidth <= 760) $("#panel").classList.add("closed");
});
map.on("popupopen", e => {
  const el = e.popup.getElement();
  const v = el.querySelector("[data-voir]"), f = el.querySelector("[data-fait]"), r = el.querySelector("[data-ri-add]");
  if (v) v.onclick = () => ouvrirDetail(v.dataset.voir, false);
  if (f) f.onclick = () => ouvrirRetour(f.dataset.fait);
  if (r) r.onclick = () => ajouterDepuisRI(r.dataset.riAdd);
});

/* ================= Vues du panneau ================= */
const VUES = {liste:"#vueListe", detail:"#vueDetail", fiche:"#vueFiche", retour:"#vueRetour", itin:"#vueItin"};
function montrerVue(v){
  if (vueCourante === "itin" && v !== "itin") quitterItin();
  vueCourante = v;
  if (v !== "liste" && $("#pageCarte").classList.contains("replie")) replierListe(false);
  for (const [nom, id] of Object.entries(VUES)) $(id).hidden = (nom !== v);
  $("#panel").classList.toggle("en-fiche", v === "detail");
  if (v !== "liste") $("#panel").classList.remove("closed");
  majTrace(); majHash();
}
$("#detailBack").addEventListener("click", () => montrerVue("liste"));

/* ---- Détail ---- */
function ouvrirDetail(id, voler){
  selId = id; montrerVue("detail"); rendreDetail(); majSelection(); majHash();
  if (voler) centrer(cabanes.find(x=>x.id===id), false);
  $("#vueDetail .scroll").scrollTop = 0;
}
const vignettes = ids => ids.map(id => { const p = photosDB.get(id); return p ? `<button type="button" class="vig" data-ph="${esc(id)}" aria-label="Voir la photo"><img src="${p.thumb}" alt=""></button>` : ""; }).join("");
const moisAnnee = d => d ? new Date(d + "T12:00:00").toLocaleDateString("fr-FR", {month:"long", year:"numeric"}) : "";
const recoHtml = r => r === true ? `<span class="reco oui"><svg aria-hidden="true"><use href="#i-pouce"/></svg>Recommande</span> ` : r === false ? `<span class="reco non"><svg aria-hidden="true"><use href="#i-pouce"/></svg>Ne recommande pas</span> ` : "";
function etatConstate(c){
  const sigs = (c.sigV || []).filter(x => x.date && x.etat);
  const vs = [...c.visites.filter(v => v.date), ...sigs.map(x => ({date: x.date.length === 7 ? x.date + "-15" : x.date, etat: x.etat}))].sort((a,b) => b.date.localeCompare(a.date));
  const v = vs.find(v => v.etat && v.etat !== "Inconnu") || vs[0];
  return v ? v.date : "";
}
const classeEtat = e => (e === "Très bon" || e === "Bon") ? "" : e === "Correct" ? "moyen" : e === "Délabré" ? "mauvais" : "inconnu";
function faitsHtml(c){
  const li = [], it = (ic, t, na) => li.push(`<li${na?' class="na"':""}><svg aria-hidden="true"><use href="#${ic}"/></svg><span>${t}</span></li>`);
  const bois = {"Bois sur place":"bois sur place","Un peu de bois":"un peu de bois sur place","À monter soi-même":"bois à monter soi-même"}[c.bois];
  if (aFeu(c)) it("i-feu", esc(c.chauffage) + (bois ? ", " + bois : c.equip.reserveBois ? ", réserve de bois" : ""));
  else if (c.chauffage === "Aucun") it("i-feu", "Ni cheminée ni poêle" + (bois ? " · " + bois : ""), true);
  else if (bois) it("i-bois", bois.charAt(0).toUpperCase() + bois.slice(1));
  const eau = {"Source à côté":"Source juste à côté","Source < 15 min":"Source à moins de 15 min","Torrent / lac":"Eau du torrent ou du lac, à traiter","Pas d'eau":"Pas d'eau à proximité"}[c.eau];
  if (eau) it("i-eau", eau + (c.equip.eauPotable && c.eau !== "Pas d'eau" ? " (potable)" : ""), c.eau === "Pas d'eau");
  else if (c.equip.eauPotable) it("i-eau", "Eau potable");
  const couch = {"Bat-flanc":"Couchage sur bat-flanc","Matelas":"Matelas","Lits":"Lits","Au sol":"Couchage au sol"}[c.couchage];
  if (couch || c.places) it("i-lit", [couch, c.places ? `${c.places} place${c.places>1?"s":""}` : ""].filter(Boolean).join(", "));
  if (c.berger && !/^Pastorale/.test(c.ouverture)) it("i-berger", "Un berger l'occupe l'été");
  const res = {"Oui":"Réseau téléphone","Faible":"Réseau faible","Non":"Pas de réseau"}[c.reseau];
  if (res) it("i-signal", res, c.reseau === "Non");
  return li.length ? `<ul class="faits">${li.join("")}</ul>` : "";
}

/* ---- Photo principale en tête de fiche, avec flèches pour passer aux autres ---- */
let carIdx = 0, carCid = null;
document.addEventListener("error", e => { const i = e.target; if (i && i.tagName === "IMG" && /\/api\/photo\//.test(i.src)){ const b = i.closest(".vig, .carr-thumbs button"); if (b) b.hidden = true; } }, true);
const idsPhotos = c => { const ids = c.photos.filter(id => photosDB.has(id)); const i = ids.indexOf(c.photoPrincipale); if (i > 0){ ids.splice(i, 1); ids.unshift(c.photoPrincipale); } return ids; };
function carrouselHtml(c){
  const ids = idsPhotos(c);
  if (carCid !== c.id){ carCid = c.id; carIdx = 0; }
  const ajout = mini => `<label class="carr-add${mini?" mini":""}" tabindex="0" title="Ajouter des photos"${mini?' aria-label="Ajouter des photos"':""}><input type="file" accept="image/*" multiple hidden data-addph><svg aria-hidden="true"><use href="#${mini?"i-plus":"i-photo"}"/></svg>${mini?"":"Ajouter des photos de la cabane"}</label>`;
  if (!ids.length) return modePartage ? "" : ajout(false);
  carIdx = (carIdx + ids.length) % ids.length;
  const p = photosDB.get(ids[carIdx]);
  return `<div class="hero">
      <button class="hero-img" type="button" data-carzoom aria-label="Agrandir la photo"><img src="${urlPhoto(p)}" alt="${esc(p.legende || c.nom)}">${p.legende || p.auteur ? `<span class="carr-leg">${esc(p.legende || "")}${p.legende && p.auteur ? " · " : ""}${p.auteur ? "Photo : " + esc(p.auteur) : ""}</span>` : ""}</button>
      ${ids.length > 1 ? `<button class="hero-nav prev" type="button" data-car="-1" aria-label="Photo précédente"><svg aria-hidden="true"><use href="#i-back"/></svg></button><button class="hero-nav next" type="button" data-car="1" aria-label="Photo suivante"><svg aria-hidden="true"><use href="#i-next"/></svg></button><span class="hero-n">${carIdx+1} / ${ids.length}</span>` : ""}
    </div>
    ${ids.length > 1 || !modePartage ? `<div class="carr-thumbs">${ids.map((id,i) => `<button type="button" class="${i===carIdx?"on":""}" data-cari="${i}" aria-label="Photo ${i+1}"${i===carIdx?' aria-current="true"':""}><img src="${photosDB.get(id).thumb}" alt=""></button>`).join("")}${modePartage ? "" : ajout(true)}</div>` : ""}`;
}
function rendreCarrousel(){
  const c = cabanes.find(x => x.id === selId), h = $("#detHero"); if (!c || !h) return;
  h.innerHTML = carrouselHtml(c); h.hidden = !h.innerHTML.trim();
  defilement(c);
}
let carTimer = null, carPause = 0;
function defilement(c){
  clearInterval(carTimer); carTimer = null;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || idsPhotos(c).length < 2) return;
  carTimer = setInterval(() => {
    const h = $("#detHero");
    if (!h || h.hidden || selId !== c.id || !h.isConnected || h.offsetParent === null){ clearInterval(carTimer); carTimer = null; return; }
    if (Date.now() < carPause || h.matches(":hover") || !$("#lb").hidden) return;
    carIdx++; h.innerHTML = carrouselHtml(c);
  }, 4500);
}
["pointerdown", "keydown", "focusin"].forEach(ev => document.addEventListener(ev, e => { if (e.target.closest && e.target.closest("#detHero")) carPause = Date.now() + 12000; }, true));
$("#vueDetail").addEventListener("click", e => {
  const c = cabanes.find(x => x.id === selId); if (!c) return;
  const nav = e.target.closest("[data-car]"), th = e.target.closest("[data-cari]"), zm = e.target.closest("[data-carzoom]");
  if (nav){ carIdx += +nav.dataset.car; rendreCarrousel(); }
  else if (th){ carIdx = +th.dataset.cari; rendreCarrousel(); }
  else if (zm){ ouvrirLightbox(c, idsPhotos(c)[carIdx]); }
});
$("#vueDetail").addEventListener("change", e => {
  if (!e.target.matches("[data-addph]")) return;
  const c = cabanes.find(x => x.id === selId); const fs = [...e.target.files]; e.target.value = "";
  if (c && fs.length) ajouterPhotos(c, fs);
});
$("#vueDetail").addEventListener("keydown", e => {
  const l = e.target.closest(".carr-add"); if (l && (e.key === "Enter" || e.key === " ")){ e.preventDefault(); l.querySelector("input").click(); }
});

/* ---- Les rubriques de la fiche : on garde la page courte, on va chercher le détail ---- */
let ficheOnglet = "essentiel", ficheCid = null;
function choisirOnglet(k){
  ficheOnglet = k;
  document.querySelectorAll("#detail [data-fong]").forEach(b => { const on = b.dataset.fong === k; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
  document.querySelectorAll("#detail .fo-panneau").forEach(p => p.hidden = p.id !== "fo-" + k);
}
/* « Dans ton sac » : ce que la fiche implique pour ta préparation, déduit de ce qu'on sait de la cabane */
function sacHtml(c){
  const l = [];
  if (c.eau === "Pas d'eau") l.push(["i-eau", "Toute ton eau, ou de quoi faire fondre la neige l'hiver : pas d'eau à proximité"]);
  else if (c.eau === "Torrent / lac") l.push(["i-eau", "De quoi traiter l'eau (filtre ou pastilles) : elle vient du torrent ou du lac"]);
  else if (c.eau === "Inconnu") l.push(["i-eau", "Un peu d'eau d'avance : aucune source n'est confirmée"]);
  if (aFeu(c) && c.bois === "À monter soi-même") l.push(["i-bois", "Un peu de bois sec si tu veux une flambée : il n'y en a pas sur place"]);
  if (!aFeu(c) && (c.alt || 0) >= 1600) l.push(["i-neige", "Un duvet bien chaud : pas de chauffage" + (c.alt ? ", et on est à " + fmtAlt(c.alt) : "")]);
  if (["Bat-flanc", "Au sol", "Inconnu"].includes(c.couchage)) l.push(["i-lit", c.couchage === "Inconnu" ? "Un matelas de sol, au cas où" : "Un matelas de sol : couchage " + (c.couchage === "Au sol" ? "au sol" : "sur bat-flanc")]);
  if (c.places && c.places <= 4) l.push(["i-toit", `Une solution de repli (tente, bivouac) : ${c.places} place${c.places > 1 ? "s" : ""} seulement`]);
  else if (/^Pastorale/.test(c.ouverture) || c.berger) l.push(["i-berger", "Un plan B en estive : la partie du berger n'est pas pour toi"]);
  if (c.warn.patous) l.push(["i-berger", "De la patience avec les troupeaux : contourne-les, ne t'approche pas des patous"]);
  if (c.reseau === "Non" || c.reseau === "Inconnu") l.push(["i-signal", "Ton itinéraire laissé à un proche : " + (c.reseau === "Non" ? "pas de réseau là-haut" : "le réseau n'est pas garanti")]);
  l.push(["i-feuille", "Une frontale, et un sac pour redescendre tous tes déchets"]);
  return `<div class="blk sac"><h4>Dans ton sac</h4><p class="hint">D'après la fiche. La liste complète est dans le <button class="linkbtn" type="button" data-page="guide">guide</button>.</p>
    <ul class="faits">${l.map(([ic, t]) => `<li><svg aria-hidden="true"><use href="#${ic}"/></svg><span>${esc(t)}</span></li>`).join("")}</ul></div>`;
}
/* Cabanes voisines : pour une itinérance ou un plan B, les trois plus proches à vol d'oiseau */
const CAP = ["nord", "nord-est", "est", "sud-est", "sud", "sud-ouest", "ouest", "nord-ouest"];
function voisinesHtml(c){
  if (c.lat == null) return "";
  const l = cabanes.filter(x => x.id !== c.id && x.lat != null && !estFermee(x)).map(x => ({x, d: hav([c.lat, c.lng], [x.lat, x.lng])})).sort((a, b) => a.d - b.d).slice(0, 3);
  if (!l.length) return "";
  const cap = x => { const r = Math.PI / 180, y = Math.sin((x.lng - c.lng) * r) * Math.cos(x.lat * r), z = Math.cos(c.lat * r) * Math.sin(x.lat * r) - Math.sin(c.lat * r) * Math.cos(x.lat * r) * Math.cos((x.lng - c.lng) * r);
    return CAP[Math.round(((Math.atan2(y, z) / r + 360) % 360) / 45) % 8]; };
  return `<div class="blk"><h4>Cabanes voisines <span class="lc">à vol d'oiseau</span></h4><ul class="voisines">${l.map(({x, d}) => `<li><button type="button" data-voisine="${esc(x.id)}">
    <b>${esc(x.nom)}</b><span>${fmtKm(Math.round(d / 100) / 10)} au ${cap(x)}${x.alt != null && c.alt != null ? ` · ${x.alt >= c.alt ? "+" : "−"}${Math.abs(Math.round(x.alt - c.alt))} m` : ""}</span></button></li>`).join("")}</ul></div>`;
}
function rendreDetail(){
  const c = cabanes.find(x=>x.id===selId);
  if (!c){ montrerVue("liste"); return; }
  const s = score(c), r = ressenti(c), note = r || s;
  const accesLigne = [c.depart ? "Depuis " + esc(c.depart) : "", c.dist != null && c.duree ? fmtKm(c.dist) : "", c.dplus != null ? "+" + c.dplus + " m" : "",
    c.difficulte !== "Inconnu" ? esc(c.difficulte.toLowerCase()) : "", c.balisage !== "Inconnu" ? esc(c.balisage.toLowerCase()) : ""].filter(Boolean).join(" · ");
  const eq = EQUIP.filter(([k]) => c.equip[k] && k !== "eauPotable" && k !== "reserveBois").map(([,l]) => `<span class="pill">${esc(l)}</span>`);
  const wa = WARN.filter(([k]) => c.warn[k]).map(([,l]) => `<span class="pill warn">${esc(l)}</span>`);
  const sa = SAISONS.filter(([k]) => c.saisons.includes(k)).map(([,l]) => `<span class="pill">${l}</span>`);
  const hasCrit = CRITERES.some(([k]) => c.crit[k] > 0);
  const nbRetNotes = c.visites.filter(v=>v.crit && Object.values(v.crit).some(x=>x>0)).length;
  const visites = [...c.visites].sort((a,b) => (b.date||"").localeCompare(a.date||""));
  const dEtat = etatConstate(c), fav = favoris.has(c.id);
  const stats = [["Altitude", c.alt!=null ? fmtAlt(c.alt) : ""], ["Places", c.places ? String(c.places) : ""], ["Accès", c.duree || (c.dist!=null ? fmtKm(c.dist) : "")]].filter(([,v]) => v);
  const signature = P("Mon mot, affiché sur le site", `Le mot de ${OUVREUR}`);
  const noteTxt = modePartage
    ? ""
    : [r ? `<span class="ress" title="Mon ressenti">★ ${fr1(r)}</span>` : "", s ? `<span class="score" style="--c:${couleurScore(s)}" title="Note par critères">${fr1(s)}</span>` : ""].filter(Boolean).join(" ");
  /* Bloc note du site public : une estimation (potentiel, avant visite) ne ressemble jamais à une vraie note.
     Le nombre d'avis est toujours affiché ; pour l'instant, seule la note de Corantin existe. */
  const nc = notesCabane(c);
  const piedNote = nc.n <= 1 && nc.deCorantin ? `Première note, celle de ${OUVREUR} après sa visite. Elle s'affinera avec les vôtres.`
    : `Moyenne de ${nc.n} avis${nc.deCorantin ? `, celui de ${OUVREUR} compris` : ", tous de randonneurs"}.${nc.approuvee ? " Les avis concordent : cabane testée et approuvée." : ""}`;
  const blocNote = !modePartage ? "" : nc.n
    ? `<div class="note-blk${nc.approuvee ? " approuvee" : ""}"><div class="k">${nc.approuvee ? "Testée et approuvée · " : ""}Note · ${nc.n} avis</div><div class="nv"><b>${fr1(nc.moy)}</b><span>/ 5</span>${etoiles(nc.moy)}</div>
         <p>${piedNote}</p>${c.statut === "afaire" && c.potentiel ? `<p class="hint">Potentiel estimé avant visite : ≈ ${fr1(c.potentiel)}.</p>` : ""}
         <button class="btn soft sm" type="button" data-avis-note>Ajouter ma note</button></div>`
    : c.statut === "afaire"
    ? (c.potentiel
      ? `<div class="note-blk pot"><div class="k">Potentiel estimé · avant visite</div><div class="nv"><b>≈ ${fr1(c.potentiel)}</b>${etoilesPot(c.potentiel)}</div>
         <p>Estimation de ${OUVREUR} d'après le cadre, l'accès et l'expérience. Ce n'est pas une note : personne ne l'a encore notée sur place.</p>
         <button class="btn soft sm" type="button" data-avis-note>J'y suis allé · donner la première note</button></div>`
      : `<div class="note-blk pot"><div class="k">Non testée</div><p>Personne ne l'a encore notée sur place. Tu y es allé ? Ta note sera la première.</p>
         <button class="btn soft sm" type="button" data-avis-note>Donner la première note</button></div>`)
    : "";
  const motBlk = (c.mot || (!modePartage && (note || hasCrit)) || (modePartage && hasCrit)) ? `<figure class="mot">
      ${c.mot ? `<blockquote>${esc(c.mot)}</blockquote>` : (modePartage ? "" : `<p class="hint">Pas encore de mot public. Écris-le dans « Modifier » : c'est lui qui s'affiche sur le site.</p>`)}
      <figcaption>${noteTxt}<span>${signature}${nbNuits(c) ? ` · ${nbNuits(c)} nuit${nbNuits(c)>1?"s":""} sur place` : ""}</span></figcaption>
      ${hasCrit ? `<details><summary>Détail de la note${nbRetNotes ? ` (moyenne de ${nbRetNotes} sortie${nbRetNotes>1?"s":""})` : ""}</summary><div class="crits">${CRITERES.map(([k,l]) => { const v = c.crit[k]||0; return `<div class="crit"><span>${l}</span><span class="bar"><i style="width:${v*20}%"></i></span><b>${v?(Number.isInteger(v)?v:fr1(v)):"–"}</b></div>`; }).join("")}</div></details>` : ""}
    </figure>` : (modePartage ? "" : `<p class="hint">Pas encore de note ni de mot public pour cette cabane.</p>`);
  const passage = v => {
    const meta = [v.nuit?"Nuit sur place":"", v.meteo&&v.meteo!=="Non précisé"?v.meteo:"", v.monde&&v.monde!=="Non précisé"?v.monde:"", v.montee?"Montée "+v.montee:"",
      !modePartage && v.avec ? "Avec "+v.avec : "", v.etat&&v.etat!=="Inconnu" ? "État : "+v.etat.toLowerCase() : ""].filter(Boolean).join(" · ");
    const cv = CRITERES.map(([k])=>v.crit?.[k]).filter(x=>x>0); const moy = cv.length ? cv.reduce((a,b)=>a+b,0)/cv.length : 0;
    const ph = c.photos.filter(id => photosDB.get(id)?.visiteId === v.id);
    return `<div class="visite"><div class="visite-h"><strong>${v.date ? (modePartage ? moisAnnee(v.date) : fmtDate(v.date)) : "Date inconnue"}</strong><span>${recoHtml(v.reco)}${v.ressenti?`<span class="ress">★ ${fr1(v.ressenti)}</span> `:""}${!modePartage && moy?`<span class="score" style="--c:${couleurScore(moy)}">${fr1(moy)}</span>`:""}</span></div>
      ${meta?`<div class="m">${esc(meta)}</div>`:""}${v.coeur?'<div class="m" style="color:var(--rouge)">♥ Coup de cœur</div>':""}
      ${v.com?`<p>${esc(v.com)}</p>`:""}
      ${ph.length?`<div class="galerie">${vignettes(ph)}</div>`:""}
      <div class="act no-partage"><button class="linkbtn" type="button" data-vedit="${esc(v.id)}">Modifier</button><button class="linkbtn" type="button" data-vdel="${esc(v.id)}">Supprimer</button></div></div>`;
  };
  const src = c.lien ? (/refuges\.info/.test(c.lien) ? "refuges.info" : /pyrenees-refuges/.test(c.lien) ? "pyrenees-refuges.com" : c.lien.replace(/^https?:\/\/(www\.)?/,"").split("/")[0]) : "";
  const ouv = OUVERTURE[c.ouverture], saisonsTxt = texteSaisons(c);
  if (ouv) stats.push(["Ouverture", ouv[0]]);
  const nAvis = (c.avisV || []).length + (c.sigV || []).length + (modePartage ? visites.length : 0);
  const releveRecent = !!(c.verif_releve && !c.verif_alerte && moisVerif(c.verif_releve.date) && (!dEtat || dEtat.slice(0,7) < c.verif_releve.date));
  /* L'état tient en une ligne : l'état constaté s'il est connu, sinon le dernier signalement public, sinon « pas encore signalé » */
  const etatHtml = c.etat !== "Inconnu"
    ? `<span class="etat-pill ${classeEtat(c.etat)}">État : ${esc(c.etat.toLowerCase())}${dEtat ? ` · constaté en ${moisAnnee(dEtat)}` : " · non daté"}</span>${releveRecent ? `<p class="releve">Signalé depuis, en ${moisVerif(c.verif_releve.date)} : ${esc(c.verif_releve.texte)}.</p>` : ""}`
    : releveRecent ? `<p class="releve"><b>Dernier état signalé</b>, ${moisVerif(c.verif_releve.date)} : ${esc(c.verif_releve.texte)}.</p>`
    : c.verif_alerte ? "" : `<span class="etat-pill inconnu">État pas encore signalé</span>`;
  const accesGrille = [["Départ", c.depart], ["Durée", c.duree], ["Distance", c.dist != null ? fmtKm(c.dist) : ""], ["Dénivelé", c.dplus != null ? "+" + c.dplus + " m" : ""],
    ["Difficulté", c.difficulte !== "Inconnu" ? c.difficulte : ""], ["Balisage", c.balisage !== "Inconnu" ? c.balisage : ""]].filter(([,v]) => v);
  if (ficheCid !== c.id){ ficheOnglet = "essentiel"; ficheCid = c.id; }
  const ONGLETS = [["essentiel", "L'essentiel"], ["surplace", "Sur place"], ["yaller", "Y aller"], ["avis", nAvis ? `Avis <span class="n">${nAvis}</span>` : "Avis"]];
  const panneau = (k, html) => `<div class="fo-panneau" id="fo-${k}" role="tabpanel" aria-labelledby="fot-${k}" tabindex="0"${ficheOnglet === k ? "" : " hidden"}>${html}</div>`;
  $("#detail").innerHTML = `
    <div id="detHero" class="det-hero"></div>
    <div class="det-top">
      <div class="kicker">${esc(c.type)}${c.massif?" · "+esc(c.massif):""}</div>
      <div class="det-titre"><h3>${c.coeur?'<span class="coeur" title="Coup de cœur" aria-label="Coup de cœur">♥</span> ':""}${esc(c.nom)}</h3>${modePartage ? coeurBtn(c, true) : ""}</div>
      <div class="det-tags">${tagStatut(c)}${c.exemple?'<span class="tag ex">exemple</span>':""}${c.partageePar?`<span class="tag">partagée par ${esc(c.partageePar)}</span>`:""}</div>
    </div>
    ${stats.length ? `<div class="det-stats" style="grid-template-columns:repeat(${stats.length},minmax(0,1fr))">${stats.map(([l,v]) => `<div class="stat"><div class="l">${l}</div><div class="v">${esc(v)}</div></div>`).join("")}</div>` : ""}
    ${c.verif_alerte ? `<div class="alerte-blk" role="note"><svg aria-hidden="true"><use href="#i-info"/></svg><div><b>${({fermee:"Signalée fermée", degradee:"Signalée dégradée", prudence:"À vérifier avant de partir"})[nivAlerte(c)]}</b>
      <p>${esc(c.verif_alerte.texte.charAt(0).toUpperCase() + c.verif_alerte.texte.slice(1))}.</p>${moisVerif(c.verif_alerte.date) ? `<p class="hint">Dernier signalement : ${moisVerif(c.verif_alerte.date)}, d'après ${esc(c.verif_source || "les fiches publiques")}.</p>` : ""}
      ${estFermee(c) ? `<p>Ne compte pas dessus pour dormir : prévois une solution de repli. Tu y es passé et elle est ouverte ? Signale-le, la fiche sera mise à jour.</p>` : ""}</div></div>` : ""}
    <div class="det-actions">
      <button class="btn primary no-partage" type="button" id="dRetour"><svg><use href="#i-check"/></svg>${c.statut==="afaire"?"J'y suis allé":"Donner mon avis"}</button>
      <button class="btn ghost no-partage" type="button" id="dEdit">Modifier</button>
      <button class="btn ${modePartage?"primary":"ghost"}" type="button" id="dItin"><svg><use href="#i-route"/></svg>Itinéraire</button>
      <button class="btn ghost" type="button" id="dMeteo"><svg><use href="#i-soleil"/></svg>Météo</button>
      <button class="btn ghost" type="button" id="dShare"><svg><use href="#i-share"/></svg>Partager</button>
    </div>
    <div class="fiche-onglets" role="tablist" aria-label="Rubriques de la fiche">${ONGLETS.map(([k, l]) => `<button type="button" role="tab" id="fot-${k}" data-fong="${k}" aria-controls="fo-${k}" aria-selected="${ficheOnglet === k}" tabindex="${ficheOnglet === k ? 0 : -1}">${l}</button>`).join("")}</div>
    ${panneau("essentiel", `
      ${feats(c) ? `<div class="feats coup-oeil" aria-label="En un coup d'œil">${feats(c)}</div>` : ""}
      ${blocNote}
      ${modePartage && c.verif_desc ? `<div class="enbref"><h4>En bref</h4><p>${esc(c.verif_desc)}</p>
        <p class="src">D'après ${esc(c.verif_source || "les fiches publiques")} et les avis des randonneurs${c.verif_releve && moisVerif(c.verif_releve.date) ? `, jusqu'à ${moisVerif(c.verif_releve.date)}` : ""}.</p></div>` : ""}
      <div class="blk ouv-blk"><h4>Ouverture et saisons</h4><ul class="faits">
        <li${c.ouverture === "Fermé hors saison" ? ' class="na"' : ""}><svg aria-hidden="true"><use href="#i-cle"/></svg><span>${ouv ? esc(ouv[1]) : "Ouverture pas encore précisée"}</span></li>
        ${c.berger && !/^Pastorale/.test(c.ouverture) ? `<li><svg aria-hidden="true"><use href="#i-berger"/></svg><span>Un berger l'occupe l'été</span></li>` : ""}
        <li><svg aria-hidden="true"><use href="#i-${toutesSaisons(c) ? "soleil" : c.saisons.includes("hiver") ? "neige" : "soleil"}"/></svg><span>${saisonsTxt ? "Conseillée : " + esc(saisonsTxt.charAt(0).toLowerCase() + saisonsTxt.slice(1)) : "Saison conseillée pas encore précisée"}</span></li>
      </ul></div>
      <div class="etat-row">${etatHtml}<button class="linkbtn partage-only" type="button" id="dSignal"><svg width="14" height="14" aria-hidden="true" style="vertical-align:-2px"><use href="#i-flag"/></svg> Signaler l'état</button></div>
      ${c.statut==="afaire" && !modePartage ? `<div class="blk"><h4>Mon envie</h4><div>${c.envie?etoiles(c.envie):'<span class="hint">Pas encore notée</span>'}</div></div>` : ""}
      ${motBlk}
      <div id="detSorties"></div>
      ${!modePartage ? `<div class="prive"><h4 class="kicker" style="margin:0">Privé, jamais publié par défaut</h4>${c.notes ? `<p class="notes">${esc(c.notes)}</p>` : `<p class="hint">Pas de notes privées.</p>`}</div>` : ""}`)}
    ${panneau("surplace", `
      <div class="blk"><h4>Sur place</h4>
        ${faitsHtml(c) || `<p class="hint">Pas encore d'information sur l'équipement.</p>`}
        ${eq.length || wa.length ? `<div class="pills">${eq.join("")}${wa.join("")}</div>` : ""}
      </div>
      ${sacHtml(c)}
      ${modePartage && c.notes ? `<div class="blk"><h4>Notes</h4><p class="notes">${esc(c.notes)}</p></div>` : ""}`)}
    ${panneau("yaller", `
      <div class="blk"><h4>L'accès</h4>
        ${accesGrille.length ? `<dl class="acces-grille">${accesGrille.map(([l, v]) => `<div><dt>${l}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : `<p class="hint">Pas encore de détail sur l'accès. Dessine le tien avec « Itinéraire » : tu peux l'enregistrer et l'exporter en GPX.</p>`}
        ${c.trace ? `<p class="hint">Le tracé de ${OUVREUR} s'affiche avec « Itinéraire ».</p>` : ""}
        <div class="row-btn"><button class="btn soft sm" type="button" data-itin2><svg><use href="#i-route"/></svg>Tracer l'itinéraire</button>${c.lat != null ? `<button class="btn soft sm" type="button" id="d3D"><svg><use href="#i-sommet"/></svg>Vue 3D</button>` : ""}</div>
        ${c.approx ? `<p class="voir">Position approximative, à environ 1 km : cette cabane est fragile, on ne publie pas son point exact.</p>` : ""}
        <p class="voir">${[c.lat != null && !c.approx ? `<a href="${lienGoogleMaps(c)}" target="_blank" rel="noopener">Google Maps ↗</a> · <a href="${lienGoogleEarth(c)}" target="_blank" rel="noopener">Google Earth ↗</a>` : "",
          c.lien ? `<a href="${esc(c.lien)}" target="_blank" rel="noopener">Fiche ${esc(src)} ↗</a>` : ""].filter(Boolean).join(" · ")}</p>
      </div>
      ${voisinesHtml(c)}
      <div class="blk" id="blkMeteo"><h4>Météo à la cabane <span class="lc">${c.alt!=null?"calculée pour "+fmtAlt(c.alt):""}</span></h4><div id="meteo"><p class="hint">Chargement des prévisions…</p></div></div>`)}
    ${panneau("avis", `
      <div class="row-btn avis-actions"><button class="btn soft sm partage-only" type="button" id="dAvis"><svg><use href="#i-plume"/></svg>Donner mon avis ou corriger la fiche</button></div>
      ${avisVHtml(c)}
      ${visites.length || !modePartage ? `<div class="blk"><h4>${P("Mes avis", "Avis de " + OUVREUR)} <span class="lc">${visites.length||""}</span></h4>
        ${visites.length ? visites.map(passage).join("") : `<p class="hint">Aucun retour pour l'instant.${c.statut==="afaire" ? " Quand tu y seras allé, clique sur « J'y suis allé »." : " Ajoute ta première sortie : sa date servira d'« état constaté »."}</p>`}
      </div>` : ""}
      ${!nAvis && modePartage ? `<p class="hint">Pas encore d'avis de randonneur. Tu y as dormi ? Le tien sera le premier.</p>` : ""}`)}`;
  $("#dRetour").onclick = () => ouvrirRetour(c.id);
  $("#dEdit").onclick = () => ouvrirFiche(c);
  $("#dItin").onclick = () => ouvrirItin(c.id);
  $("#dMeteo").onclick = () => { choisirOnglet("yaller"); $("#blkMeteo").scrollIntoView({behavior:"smooth", block:"start"}); };
  const it2 = $("#detail [data-itin2]"); if (it2) it2.onclick = () => ouvrirItin(c.id);
  document.querySelectorAll("#detail [data-fong]").forEach(b => { b.onclick = () => choisirOnglet(b.dataset.fong);
    b.onkeydown = e => { const l = [...document.querySelectorAll("#detail [data-fong]")], i = l.indexOf(b);
      const j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? l.length - 1 : null;
      if (j == null) return; e.preventDefault(); const n = l[(j + l.length) % l.length]; choisirOnglet(n.dataset.fong); n.focus(); }; });
  $("#detail").querySelectorAll("[data-voisine]").forEach(b => b.onclick = () => ouvrirDetail(b.dataset.voisine, true));
  $("#dShare").onclick = () => modePartage ? partagerLien(c) : ouvrirPartage("une", c.id);
  $("#dSignal").onclick = () => signalerEtat(c);
  $("#dAvis").onclick = () => donnerAvis(c);
  document.querySelectorAll("#detail [data-avis-note]").forEach(b => b.onclick = () => donnerAvis(c));
  if ($("#d3D")) $("#d3D").onclick = () => ouvrir3D(c);
  $("#detail").querySelectorAll("[data-avdel],[data-sigdel]").forEach(b => b.onclick = () => {
    if (!b.classList.contains("arm")){ b.classList.add("arm"); b.textContent = "Confirmer ?"; return; }
    if (b.dataset.avdel) retirerContribFiche(c, "avisV", b.dataset.avdel); else retirerContribFiche(c, "sigV", b.dataset.sigdel);
  });
  $("#detail").querySelectorAll("[data-ph]").forEach(b => b.onclick = () => ouvrirLightbox(c, b.dataset.ph));
  $("#detail").querySelectorAll("[data-vedit]").forEach(b => b.onclick = () => ouvrirRetour(c.id, b.dataset.vedit));
  $("#detail").querySelectorAll("[data-vdel]").forEach(b => b.onclick = async () => {
    if (!b.classList.contains("arm")){ b.classList.add("arm"); b.textContent = "Confirmer la suppression"; setTimeout(()=>{ if (b.isConnected){ b.classList.remove("arm"); b.textContent = "Supprimer"; } }, 4000); return; }
    for (const id of c.photos.filter(id => photosDB.get(id)?.visiteId === b.dataset.vdel)){ const p = photosDB.get(id); p.visiteId = null; await enregistrerPhoto(p); }
    c.visites = c.visites.filter(v => v.id !== b.dataset.vdel); recalcCrit(c); sauver(); rendre(); toast("Retour supprimé");
  });
  rendreCarrousel();
  rendreMeteo(c);
  rendreSortiesFiche(c);
}
async function partagerLien(c){
  const url = location.href.split("#")[0] + "#c=" + encodeURIComponent(c.id);
  if (navigator.share){ try { await navigator.share({title:c.nom, text:`${c.nom} sur ${SITE.nom}`, url}); return; } catch(e){ if (e && e.name === "AbortError") return; } }
  toast(await copier(url) ? "Lien de la fiche copié" : "Copie impossible dans ce navigateur");
}
$("#dCentrer").addEventListener("click", () => { centrer(cabanes.find(x=>x.id===selId)); if (innerWidth<=760) $("#panel").classList.add("closed"); });

/* ================= Météo (Open-Meteo) ================= */
const meteoCache = new Map();
function wmo(code){
  if (code === 0) return ["w-soleil","Grand beau"];
  if (code <= 2) return ["w-eclaircie","Éclaircies"];
  if (code === 3) return ["w-nuage","Couvert"];
  if (code === 45 || code === 48) return ["w-brouillard","Brouillard"];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ["w-neige","Neige"];
  if (code >= 95) return ["w-orage","Orage"];
  if (code >= 51) return ["w-pluie","Pluie"];
  return ["w-nuage","Nuageux"];
}
async function chargerMeteo(c){
  const k = [c.id, c.lat, c.lng, c.alt].join(":"), m = meteoCache.get(k);
  if (m && Date.now() - m.t < 30*60e3) return m.d;
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat.toFixed(4)}&longitude=${c.lng.toFixed(4)}${c.alt!=null?`&elevation=${Math.round(c.alt)}`:""}`
    + `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,wind_speed_10m_max&hourly=snow_depth,freezing_level_height&timezone=Europe%2FParis&forecast_days=7`;
  const r = await fetch(u); if (!r.ok) throw new Error(r.status);
  const d = await r.json(); meteoCache.set(k, {t:Date.now(), d}); return d;
}
function rendreMeteo(c){
  if (c.lat == null) return;
  chargerMeteo(c).then(d => {
    const box = document.getElementById("meteo"); if (!box || selId !== c.id) return;
    const D = d.daily, H = d.hourly || {}, now = Date.now();
    let iNow = 0, best = Infinity; (H.time||[]).forEach((t,i) => { const dt = Math.abs(new Date(t).getTime() - now); if (dt < best){ best = dt; iNow = i; } });
    const neige = H.snow_depth ? H.snow_depth[iNow] : null, iso = H.freezing_level_height ? H.freezing_level_height[iNow] : null;
    const cumul = (D.snowfall_sum||[]).reduce((a,b)=>a+(b||0),0);
    const jours = D.time.map((t,i) => {
      const [ic, lib] = wmo(D.weather_code[i]); const dt = new Date(t + "T12:00:00");
      const nom = i === 0 ? "Auj." : i === 1 ? "Dem." : dt.toLocaleDateString("fr-FR", {weekday:"short", day:"numeric"});
      const sn = D.snowfall_sum[i] || 0, pr = D.precipitation_sum[i] || 0, w = D.wind_speed_10m_max[i] || 0;
      return `<div class="mj" title="${lib}"><span class="d">${nom}</span><svg role="img" aria-label="${lib}"><use href="#${ic}"/></svg>
        <span class="t"><b>${Math.round(D.temperature_2m_max[i])}°</b> / ${Math.round(D.temperature_2m_min[i])}°</span>
        ${sn >= 0.5 ? `<span class="s">${Math.round(sn)} cm</span>` : pr >= 0.5 ? `<span class="p">${Math.round(pr)} mm</span>` : `<span class="p">sec</span>`}
        <span class="${w>=50?"w":"p"}">${Math.round(w)} km/h</span></div>`;
    }).join("");
    box.innerHTML = `<div class="meteo-sum">
        <span>Neige au sol estimée : <b>${neige == null ? "–" : neige < 0.02 ? "aucune" : Math.round(neige*100) + " cm"}</b></span>
        <span>Isotherme 0 °C : <b>${iso == null ? "–" : fmtAlt(Math.round(iso/50)*50)}</b></span>
        <span>Neige fraîche sur 7 j : <b>${Math.round(cumul)} cm</b></span>
      </div>
      <div class="meteo-strip">${jours}</div>
      <p class="hint">Prévisions Open-Meteo (modèle). Avant de partir, recoupe avec <a href="https://meteofrance.com/meteo-montagne" target="_blank" rel="noopener">Météo-France montagne</a> et, en hiver, le bulletin d'avalanche.</p>`;
  }).catch(() => { const box = document.getElementById("meteo"); if (box && selId === c.id) box.innerHTML = '<p class="hint">Météo indisponible pour le moment (pas de connexion ?).</p>'; });
}

/* ================= Photos ================= */
async function redim(file, max, q, url){
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(bmp.width*s)); cv.height = Math.max(1, Math.round(bmp.height*s));
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height); if (bmp.close) bmp.close();
  if (url) return cv.toDataURL("image/jpeg", q);
  return await new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error("toBlob")), "image/jpeg", q));
}
async function enregistrerPhoto(p){ photosDB.set(p.id, p); if (!modePartage) await idb.put("photos", p); }
async function ajouterPhotos(c, files, visiteId, date, auteur, avisId){
  if (modePartage || !files.length) return;
  toast(`Ajout de ${files.length} photo${files.length>1?"s":""}…`, 8000);
  let n = 0, refus = 0;
  for (const f of files){
    try {
      const blob = await redim(f, 1600, .82);
      const thumb = await redim(blob, 320, .7, true);
      const p = {id:"p"+uid(), cabaneId:c.id, visiteId:visiteId||null, date: date || (f.lastModified ? new Date(f.lastModified).toISOString().slice(0,10) : auj()), legende:"", auteur:auteur||"", avisId:avisId||null, blob, thumb};
      await enregistrerPhoto(p); c.photos.push(p.id); n++;
    } catch(e){ refus++; }
  }
  if (n){ sauver(); rendre(); try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch(e){} }
  toast(n ? `${n} photo${n>1?"s":""} ajoutée${n>1?"s":""}${refus?` · ${refus} illisible${refus>1?"s":""} (format HEIC ?)`:""}` : "Ces fichiers n'ont pas pu être lus (format HEIC ? exporte-les en JPEG).", 4500);
}
async function supprimerPhoto(c, id){
  photosDB.delete(id); if (urlCache.has(id)){ URL.revokeObjectURL(urlCache.get(id)); urlCache.delete(id); }
  c.photos = c.photos.filter(x => x !== id);
  try { await idb.del("photos", id); } catch(e){}
}
async function supprimerPhotosCabane(c){ for (const id of [...c.photos]) await supprimerPhoto(c, id); }

let lbCab = null, lbIdx = 0;
const lbIds = () => lbCab ? idsPhotos(lbCab) : [];
function ouvrirLightbox(c, id){ lbCab = c; lbIdx = Math.max(0, lbIds().indexOf(id)); $("#lb").hidden = false; majLightbox(); $("#lbClose").focus(); }
function majLightbox(){
  const ids = lbIds();
  if (!ids.length){ fermerLightbox(); return; }
  lbIdx = (lbIdx + ids.length) % ids.length;
  const p = photosDB.get(ids[lbIdx]);
  $("#lbImg").src = urlPhoto(p);
  $("#lbInfo").textContent = `${lbCab.nom} · ${lbIdx+1} / ${ids.length}${p.date?" · "+fmtDate(p.date):""}`;
  $("#lbLeg").value = p.legende || ""; $("#lbLegTxt").textContent = p.legende || ""; $("#lbLegTxt").hidden = !(modePartage && p.legende);
  $("#lbPrev").hidden = $("#lbNext").hidden = ids.length < 2;
  const d = $("#lbDel"); d.classList.remove("arm"); d.textContent = "Supprimer";
  const pr = lbIdx === 0; $("#lbMain").textContent = pr ? "★ Photo principale" : "Choisir comme photo principale"; $("#lbMain").disabled = pr;
}
function fermerLightbox(){ $("#lb").hidden = true; lbCab = null; }
$("#lbClose").addEventListener("click", fermerLightbox);
$("#lbPrev").addEventListener("click", () => { lbIdx--; majLightbox(); });
$("#lbNext").addEventListener("click", () => { lbIdx++; majLightbox(); });
$("#lbLeg").addEventListener("change", async e => { const p = photosDB.get(lbIds()[lbIdx]); if (!p) return; p.legende = e.target.value.trim(); await enregistrerPhoto(p); sauver(); });
$("#lbMain").addEventListener("click", () => {
  const c = lbCab, id = lbIds()[lbIdx]; if (!c || !id) return;
  c.photoPrincipale = id; c.modifie = Date.now(); sauver(); carIdx = 0; lbIdx = 0; majLightbox(); rendreCarrousel(); rendre(); toast("Photo principale choisie");
});
$("#lbDel").addEventListener("click", async e => {
  const b = e.currentTarget; if (!b.classList.contains("arm")){ b.classList.add("arm"); b.textContent = "Confirmer ?"; return; }
  const c = lbCab; await supprimerPhoto(c, lbIds()[lbIdx]); sauver(); rendre(); majLightbox(); toast("Photo supprimée");
});

/* ================= Itinéraire depuis un point de départ ================= */
const itin = {cid:null, depart:null, marker:null, ligne:null, res:null, req:0, calcul:false, erreur:"", etapes:[], marqEtapes:[], sentiers:true, curseur:null};
/* Tracés enregistrés par le visiteur (site public) : dans ce navigateur, et dans son compte s'il est connecté */
const KEY_TRACES = "cabanes-traces";
let traces = []; try { traces = JSON.parse(lsGet(KEY_TRACES)) || []; } catch(e){}
const sauverTraces = () => { lsSet(KEY_TRACES, JSON.stringify(traces)); if (typeof envoyerCarnet === "function") envoyerCarnet(); };
const iconeEtape = n => L.divIcon({className:"etape-ic", html:`<span>${n}</span>`, iconSize:[22,22], iconAnchor:[11,11]});
function dessinerEtapes(){
  itin.marqEtapes.forEach(m => map.removeLayer(m)); itin.marqEtapes = [];
  itin.etapes.forEach((e, i) => {
    const m = L.marker(e, {icon:iconeEtape(i+1), draggable:true, zIndexOffset:850, title:`Point de passage ${i+1} : glisse pour le déplacer, clique pour le retirer`, keyboard:true}).addTo(map);
    m.on("dragend", () => { const p = m.getLatLng(); itin.etapes[i] = [p.lat, p.lng]; calculerItin(); });
    m.on("click", ev => { L.DomEvent.stop(ev); itin.etapes.splice(i, 1); dessinerEtapes(); calculerItin(); });
    itin.marqEtapes.push(m);
  });
}
/* Un nouveau point de passage se glisse là où il allonge le moins le trajet */
function ajouterEtape(ll){
  const c = cabanes.find(x=>x.id===itin.cid); if (!c) return;
  const seq = [itin.depart, ...itin.etapes, [c.lat, c.lng]];
  let best = seq.length - 2, cout = Infinity;
  for (let i = 0; i < seq.length - 1; i++){ const d = hav(seq[i], ll) + hav(ll, seq[i+1]) - hav(seq[i], seq[i+1]); if (d < cout){ cout = d; best = i; } }
  itin.etapes.splice(best, 0, ll); dessinerEtapes(); calculerItin();
}
function ouvrirItin(cid){
  const c = cabanes.find(x=>x.id===cid); if (!c) return;
  map.closePopup();
  montrerVue("itin");
  itin.cid = cid; itin.res = null; itin.erreur = ""; itin.depart = null; itin.calcul = false; itin.etapes = []; dessinerEtapes();
  const tv = modePartage ? traces.find(t => t.cab === cid) : null;
  if (tv && tv.pts && tv.pts.length > 1){
    poserDepart(tv.pts[0][0], tv.pts[0][1], false); itin.etapes = (tv.etapes || []).slice(); itin.sentiers = tv.sentiers !== false; dessinerEtapes();
    itin.res = {pts:tv.pts, dist:tv.d, up:tv.up, down:tv.down, minutes:tv.min, source:"Ton tracé enregistré", enregistre:true}; dessinerItin(true);
  } else if (c.departLat != null){
    poserDepart(c.departLat, c.departLng, false);
    if (c.trace && c.trace.length){ itin.res = {pts:c.trace, dist:(c.dist||0)*1000, up:c.dplus||0, down:denivele(c.trace.map(p=>p[2])).down, minutes:minutes(c.duree), source:"Itinéraire enregistré dans la fiche", enregistre:true}; dessinerItin(true); }
    else calculerItin();
  } else setBanniere("Clique sur la carte pour poser ton point de départ");
  rendreItin();
}
function setBanniere(txt, annulable){
  const b = $("#placing");
  b.innerHTML = txt ? `<span>${esc(txt)}</span>${annulable ? '<button type="button" id="placingAnnuler">Annuler</button>' : ""}` : "";
  b.hidden = !txt; $("#mapWrap").classList.toggle("placing", !!txt);
  if (txt && innerWidth<=760) $("#panel").classList.add("closed");
  const a = $("#placingAnnuler"); if (a) a.onclick = () => { if (placementProp) finPlacementProp(null); };
}
function quitterItin(){
  if (itin.marker){ map.removeLayer(itin.marker); itin.marker = null; }
  if (itin.ligne){ map.removeLayer(itin.ligne); itin.ligne = null; }
  if (itin.curseur){ map.removeLayer(itin.curseur); itin.curseur = null; }
  itin.etapes = []; dessinerEtapes();
  itin.req++; itin.cid = null; setBanniere("");
}
function poserDepart(lat, lng, calc=true){
  itin.depart = [lat, lng];
  if (!itin.marker){
    itin.marker = L.marker([lat,lng], {icon:iconeDepart, draggable:true, zIndexOffset:900, title:"Point de départ"}).addTo(map);
    itin.marker.on("dragend", () => { const p = itin.marker.getLatLng(); itin.depart = [p.lat, p.lng]; calculerItin(); });
  } else itin.marker.setLatLng([lat,lng]);
  setBanniere("");
  if (innerWidth<=760) $("#panel").classList.remove("closed");
  if (calc) calculerItin();
}
function denivele(eles){ let up = 0, down = 0, ref = null; for (const e of eles){ if (e == null) continue; if (ref == null){ ref = e; continue; } const d = e - ref; if (d >= 5){ up += d; ref = e; } else if (d <= -5){ down -= d; ref = e; } } return {up, down}; }
function reechantillonner(pts, n){
  if (pts.length < 2) return pts.map(p=>[p[0],p[1]]);
  const cum = [0]; for (let i=1;i<pts.length;i++) cum[i] = cum[i-1] + hav(pts[i-1], pts[i]);
  const tot = cum[cum.length-1]; if (!tot) return [[pts[0][0],pts[0][1]]];
  const out = []; let j = 0;
  for (let k=0;k<n;k++){ const t = tot*k/(n-1); while (j < cum.length-2 && cum[j+1] < t) j++;
    const seg = (cum[j+1]-cum[j]) || 1, f = Math.min(1, Math.max(0, (t-cum[j])/seg));
    out.push([pts[j][0] + (pts[j+1][0]-pts[j][0])*f, pts[j][1] + (pts[j+1][1]-pts[j][1])*f]); }
  return out;
}
const longueur = pts => { let d = 0; for (let i=1;i<pts.length;i++) d += hav(pts[i-1], pts[i]); return d; };
async function altitudes(pts){
  try {
    const out = [];
    for (let i=0;i<pts.length;i+=150){
      const ch = pts.slice(i, i+150);
      const u = `https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=${ch.map(p=>p[1].toFixed(6)).join("%7C")}&lat=${ch.map(p=>p[0].toFixed(6)).join("%7C")}&resource=ign_rge_alti_wld&zonly=true`;
      const r = await fetch(u); if (!r.ok) throw 0; const d = await r.json();
      if (!d.elevations || d.elevations.length !== ch.length || d.elevations.some(z => typeof z !== "number" || z < -1000)) throw 0;
      out.push(...d.elevations);
    }
    return out;
  } catch(e){
    const out = [];
    for (let i=0;i<pts.length;i+=100){
      const ch = pts.slice(i, i+100);
      const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${ch.map(p=>p[0].toFixed(5)).join(",")}&longitude=${ch.map(p=>p[1].toFixed(5)).join(",")}`);
      if (!r.ok) throw new Error("alti"); const d = await r.json(); out.push(...d.elevation);
    }
    return out;
  }
}
async function avecAltitudes(pts){
  const n = Math.min(220, Math.max(20, Math.round(longueur(pts)/25)));
  const s = reechantillonner(pts, n); const z = await altitudes(s);
  return s.map((p,i) => [p[0], p[1], z[i] ?? null]);
}
async function routeBRouter(...seq){
  const u = `https://brouter.de/brouter?lonlats=${seq.map(a => a[1].toFixed(6) + "," + a[0].toFixed(6)).join("%7C")}&profile=hiking-mountain&alternativeidx=0&format=geojson`;
  const r = await fetch(u); if (!r.ok) throw new Error("brouter " + r.status);
  const gj = JSON.parse(await r.text());
  const f = gj.features && gj.features[0]; if (!f) throw new Error("brouter vide");
  let pts = f.geometry.coordinates.map(c => [c[1], c[0], c.length > 2 ? c[2] : null]);
  if (pts.some(p => p[2] == null)) pts = await avecAltitudes(pts);
  const pr = f.properties || {}, dist = +pr["track-length"] || longueur(pts);
  const dn = denivele(pts.map(p=>p[2])), fa = parseFloat(pr["filtered ascend"]);
  return {pts, dist, up: isFinite(fa) ? fa : dn.up, down:dn.down, source:"Sentiers de montagne (BRouter, données OpenStreetMap)"};
}
async function routeOSRM(...seq){
  const u = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${seq.map(a => a[1].toFixed(6) + "," + a[0].toFixed(6)).join(";")}?overview=full&geometries=geojson`;
  const r = await fetch(u); if (!r.ok) throw new Error("osrm"); const d = await r.json();
  const rt = d.routes && d.routes[0]; if (!rt) throw new Error("osrm vide");
  const pts = await avecAltitudes(rt.geometry.coordinates.map(c => [c[1], c[0]]));
  const dn = denivele(pts.map(p=>p[2]));
  return {pts, dist:rt.distance || longueur(pts), up:dn.up, down:dn.down, source:"Chemins piétons (OSRM, données OpenStreetMap)"};
}
async function volOiseau(...seq){
  const pts = await avecAltitudes(seq); const dn = denivele(pts.map(p=>p[2]));
  return {pts, dist:longueur(seq), up:dn.up, down:dn.down, source:"À vol d'oiseau : aucun sentier trouvé, chiffres indicatifs", vol:true};
}
async function traceLibre(...seq){
  const pts = await avecAltitudes(seq); const dn = denivele(pts.map(p=>p[2]));
  return {pts, dist:longueur(seq), up:dn.up, down:dn.down, source:"Tracé libre : en ligne droite entre tes points, sans suivre les sentiers", libre:true};
}
async function calculerItin(){
  const c = cabanes.find(x=>x.id===itin.cid); if (!c || !itin.depart) return;
  const id = ++itin.req; itin.calcul = true; itin.erreur = ""; rendreItin();
  const b = [c.lat, c.lng], seq = [itin.depart, ...itin.etapes, b];
  let res = null;
  for (const f of itin.sentiers ? [routeBRouter, routeOSRM, volOiseau] : [traceLibre, volOiseau]){ try { res = await f(...seq); break; } catch(e){ if (id !== itin.req) return; } }
  if (id !== itin.req) return;
  itin.calcul = false;
  if (!res){ itin.erreur = "Le calcul a échoué : vérifie ta connexion internet."; rendreItin(); return; }
  const fin = res.pts[res.pts.length-1]; res.ecartFin = fin ? hav([fin[0],fin[1]], b) : 0;
  const h = res.dist/1000/4, v = res.up/300 + (res.down||0)/500; res.minutes = (Math.max(h,v) + Math.min(h,v)/2) * 60;
  itin.res = res; dessinerItin(true); rendreItin();
}
function dessinerItin(cadrer){
  if (itin.ligne){ map.removeLayer(itin.ligne); itin.ligne = null; }
  if (!itin.res) return;
  itin.ligne = L.polyline(itin.res.pts.map(p=>[p[0],p[1]]), {color:"#B8461F", weight:5, opacity:.85, dashArray: itin.res.vol || itin.res.libre ? "8 8" : null, interactive:false}).addTo(map);
  if (cadrer) map.fitBounds(itin.ligne.getBounds(), {padding:[60,60], maxZoom:15});
}
function profilSvg(pts){
  const W = 360, H = 130, pl = 40, pr = 10, pt = 10, pb = 22;
  const xy = []; let d = 0;
  pts.forEach((p,i) => { if (i) d += hav(pts[i-1], p); if (p[2] != null) xy.push([d, p[2]]); });
  if (xy.length < 2) return "";
  const maxD = xy[xy.length-1][0] || 1, es = xy.map(x=>x[1]);
  let lo = Math.floor((Math.min(...es)-10)/50)*50, hi = Math.ceil((Math.max(...es)+10)/50)*50; if (hi - lo < 100) hi = lo + 100;
  const X = v => pl + v/maxD*(W-pl-pr), Y = v => pt + (1-(v-lo)/(hi-lo))*(H-pt-pb);
  const line = xy.map(([x,y],i) => `${i?"L":"M"}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join("");
  const area = `${line}L${X(maxD).toFixed(1)},${Y(lo)}L${X(0)},${Y(lo)}Z`;
  const mid = Math.round((lo+hi)/2/50)*50;
  profilGeo = {W, H, pl, pr, pt, pb, maxD, X, Y, lo, pts:[], hi};
  { let dd = 0; pts.forEach((p,i) => { if (i) dd += hav(pts[i-1], p); profilGeo.pts.push([dd, p]); }); }
  return `<svg class="profil" viewBox="0 0 ${W} ${H}" role="img" aria-label="Profil altimétrique de ${fmtAlt(Math.min(...es))} à ${fmtAlt(Math.max(...es))}">
    <line class="grid" x1="${pl}" x2="${W-pr}" y1="${Y(hi)}" y2="${Y(hi)}"/><line class="grid" x1="${pl}" x2="${W-pr}" y1="${Y(mid)}" y2="${Y(mid)}"/><line class="grid" x1="${pl}" x2="${W-pr}" y1="${Y(lo)}" y2="${Y(lo)}"/>
    <path class="area" d="${area}"/><path class="line" d="${line}"/>
    <text x="${pl-5}" y="${Y(hi)+4}" text-anchor="end">${hi}</text><text x="${pl-5}" y="${Y(mid)+4}" text-anchor="end">${mid}</text><text x="${pl-5}" y="${Y(lo)+4}" text-anchor="end">${lo}</text>
    <text x="${pl}" y="${H-5}">0 km</text><text x="${W-pr}" y="${H-5}" text-anchor="end">${fmtKm(Math.round(maxD/100)/10)}</text>
    <g class="curseur" hidden><line y1="${pt}" y2="${H-pb}"/><circle r="4"/><rect class="bulle" rx="4" height="18"/><text class="bt"></text></g>
    <rect class="zone" x="${pl}" y="${pt}" width="${W-pl-pr}" height="${H-pt-pb}" fill="transparent" tabindex="0" aria-label="Curseur du profil : survole ou utilise les flèches pour suivre le trajet sur la carte"/></svg>`;
}
/* Curseur du profil : on suit la montée sur la carte en survolant le profil (ou avec les flèches du clavier) */
let profilGeo = null;
function brancherCurseurProfil(svg){
  if (!svg || !profilGeo) return;
  const g = profilGeo, cur = svg.querySelector(".curseur"), zone = svg.querySelector(".zone");
  let frac = 0;
  const montrer = f => {
    frac = Math.max(0, Math.min(1, f)); const d = frac * g.maxD;
    let i = g.pts.findIndex(([x]) => x >= d); if (i < 0) i = g.pts.length - 1;
    const p = g.pts[i][1]; if (p[2] == null) return;
    const x = g.X(g.pts[i][0]), y = g.Y(p[2]);
    cur.hidden = false;
    cur.querySelector("line").setAttribute("x1", x); cur.querySelector("line").setAttribute("x2", x);
    cur.querySelector("circle").setAttribute("cx", x); cur.querySelector("circle").setAttribute("cy", y);
    const t = cur.querySelector(".bt"); t.textContent = `${fmtKm(Math.round(g.pts[i][0]/100)/10)} · ${fmtAlt(p[2])}`;
    const w = t.getComputedTextLength ? t.getComputedTextLength() + 12 : 90, bx = Math.min(g.W - g.pr - w, Math.max(g.pl, x - w/2));
    const r = cur.querySelector(".bulle"); r.setAttribute("x", bx); r.setAttribute("y", 1); r.setAttribute("width", w);
    t.setAttribute("x", bx + 6); t.setAttribute("y", 14);
    if (!itin.curseur) itin.curseur = L.circleMarker([p[0], p[1]], {radius:7, color:"#fff", weight:3, fillColor:"#B8461F", fillOpacity:1, interactive:false}).addTo(map);
    else itin.curseur.setLatLng([p[0], p[1]]);
  };
  const cacher = () => { cur.hidden = true; if (itin.curseur){ map.removeLayer(itin.curseur); itin.curseur = null; } };
  const depuis = e => { const r = zone.getBoundingClientRect(); montrer((e.clientX - r.left) / r.width); };
  zone.addEventListener("pointermove", depuis); zone.addEventListener("pointerdown", depuis);
  zone.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") cacher(); });
  zone.addEventListener("keydown", e => { if (e.key === "ArrowRight" || e.key === "ArrowLeft"){ e.preventDefault(); montrer(frac + (e.key === "ArrowRight" ? .02 : -.02)); } else if (e.key === "Escape") cacher(); });
  zone.addEventListener("blur", cacher);
}
function rendreItin(){
  const c = cabanes.find(x=>x.id===itin.cid); if (!c) return;
  const r = itin.res;
  $("#itinFoot").hidden = !(itin.depart && !itin.calcul);
  $("#itinSave").hidden = !(r && !r.enregistre);
  $("#itinSave").textContent = modePartage ? "Enregistrer mon tracé" : "Enregistrer";
  $("#itinGpx").hidden = !(r && r.pts && r.pts.length > 1);
  let corps;
  if (!itin.depart) corps = `<p>Pose ton point de départ (parking, village, fin de piste) en cliquant sur la carte. Le trajet suit les sentiers jusqu'à la cabane.</p>
    <div class="det-actions"><button class="btn ghost" type="button" id="itMoi"><svg><use href="#i-loc"/></svg>Partir de ma position</button></div>`;
  else if (itin.calcul) corps = `<p class="hint">Calcul de l'itinéraire en cours…</p>`;
  else if (itin.erreur) corps = `<p class="hint warn">${esc(itin.erreur)}</p><div class="det-actions"><button class="btn ghost" type="button" id="itRetry">Réessayer</button></div>`;
  else if (r){
    const s = r.pts[0], e = r.pts[r.pts.length-1];
    corps = `<div class="istats">
        <div class="istat"><b>${fmtKm(Math.round(r.dist/100)/10)}</b><span>Distance</span></div>
        <div class="istat"><b>${Math.round(r.up)} m</b><span>D+</span></div>
        <div class="istat"><b>${r.minutes ? fmtDuree(r.minutes) : "–"}</b><span>Durée estimée</span></div>
      </div>
      <p class="hint">D− ${Math.round(r.down||0)} m${s && s[2]!=null && e && e[2]!=null ? ` · départ ${fmtAlt(s[2])} → arrivée ${fmtAlt(e[2])}` : ""}</p>
      ${profilSvg(r.pts)}
      <p class="hint">${esc(r.source)}.${r.ecartFin > 150 ? ` Le dernier tronçon (${Math.round(r.ecartFin)} m) n'est pas sur un sentier connu.` : ""} Durée sans les pauses, sur une base de 4 km/h et 300 m de montée par heure.</p>
      ${!modePartage && !r.enregistre ? `<div class="f"><label for="itNom">Nom du point de départ</label><input id="itNom" value="${esc(c.depart||"")}" placeholder="Parking du Pont…"></div>` : ""}
      <div class="itin-outils">
        <label class="ck"><input type="checkbox" id="itSentiers"${itin.sentiers ? " checked" : ""}> Suivre les sentiers</label>
        <span class="hint">${itin.etapes.length ? `${itin.etapes.length} point${itin.etapes.length > 1 ? "s" : ""} de passage` : "Aucun point de passage"}</span>
        ${itin.etapes.length ? `<button class="linkbtn" type="button" id="itEtapesX">Les retirer</button>` : ""}
      </div>
      <p class="hint">Clique sur la carte pour ajouter un point de passage : le trajet passe par lui. Glisse un point pour le déplacer, clique dessus pour le retirer. Déplace le drapeau vert pour changer de départ. Survole le profil pour suivre la montée sur la carte.</p>`;
  }
  $("#itin").innerHTML = `<div class="det-top"><h3>${esc(c.nom)}</h3><div class="det-sub">${c.alt!=null?fmtAlt(c.alt):""}</div></div>${corps}`;
  const moi = $("#itMoi"); if (moi) moi.onclick = () => geoloc(ll => poserDepart(ll[0], ll[1]));
  const rt = $("#itRetry"); if (rt) rt.onclick = calculerItin;
  const se = $("#itSentiers"); if (se) se.onchange = () => { itin.sentiers = se.checked; calculerItin(); };
  const ex = $("#itEtapesX"); if (ex) ex.onclick = () => { itin.etapes = []; dessinerEtapes(); calculerItin(); };
  if (r) brancherCurseurProfil($("#itin svg.profil"));
}
function gpxTrace(nom, pts){
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="les cabanes d'en haut" xmlns="http://www.topografix.com/GPX/1/1">\n  <trk><name>${esc(nom)}</name><trkseg>${pts.map(p => `<trkpt lat="${(+p[0]).toFixed(5)}" lon="${(+p[1]).toFixed(5)}">${p[2]!=null?`<ele>${Math.round(p[2])}</ele>`:""}</trkpt>`).join("")}</trkseg></trk>\n</gpx>\n`;
}
$("#itinGpx").addEventListener("click", () => { const c = cabanes.find(x=>x.id===itin.cid), r = itin.res; if (!c || !r) return;
  telecharger(`acces-${slug(c.nom)}.gpx`, gpxTrace("Accès " + c.nom, r.pts), "application/gpx+xml"); toast("Tracé GPX téléchargé"); });
$("#itinBack").addEventListener("click", () => { montrerVue("detail"); rendreDetail(); });
$("#itinEffacer").addEventListener("click", () => { if (itin.marker){ map.removeLayer(itin.marker); itin.marker = null; } if (itin.ligne){ map.removeLayer(itin.ligne); itin.ligne = null; }
  itin.etapes = []; dessinerEtapes(); if (modePartage){ traces = traces.filter(t => t.cab !== itin.cid); sauverTraces(); }
  itin.depart = null; itin.res = null; itin.req++; setBanniere("Clique sur la carte pour poser ton point de départ"); rendreItin(); });
$("#itinSave").addEventListener("click", () => {
  const c = cabanes.find(x=>x.id===itin.cid), r = itin.res; if (!c || !r) return;
  if (modePartage){
    const step = Math.max(1, Math.ceil(r.pts.length/300));
    const t = {id:"t" + uid(), cab:c.id, nom:"Accès à " + c.nom, d:Math.round(r.dist), up:Math.round(r.up), down:Math.round(r.down||0), min:Math.round(r.minutes||0), sentiers:itin.sentiers,
      etapes:itin.etapes.map(e => [+e[0].toFixed(5), +e[1].toFixed(5)]), date:auj(),
      pts:r.pts.filter((p,i) => i % step === 0 || i === r.pts.length-1).map(p => [+p[0].toFixed(5), +p[1].toFixed(5), p[2]==null?null:Math.round(p[2])])};
    traces = [t, ...traces.filter(x => x.cab !== c.id)].slice(0, 30); sauverTraces();
    r.enregistre = true; r.source = "Ton tracé enregistré"; rendreItin();
    toast(compte.moi ? "Tracé enregistré dans ton compte (Mon carnet)" : "Tracé enregistré dans ce navigateur (Mon carnet)"); return;
  }
  const nom = $("#itNom") ? $("#itNom").value.trim() : "";
  c.depart = nom || c.depart || "Point de départ";
  c.departLat = itin.depart[0]; c.departLng = itin.depart[1];
  c.dist = Math.round(r.dist/100)/10; c.dplus = Math.round(r.up); if (r.minutes) c.duree = fmtDuree(r.minutes);
  const step = Math.max(1, Math.ceil(r.pts.length/300));
  c.trace = r.pts.filter((p,i) => i % step === 0 || i === r.pts.length-1).map(p => [+p[0].toFixed(5), +p[1].toFixed(5), p[2]==null?null:Math.round(p[2])]);
  c.modifie = Date.now(); sauver();
  montrerVue("detail"); rendre(); toast("Itinéraire enregistré dans la fiche");
});

/* ---- Édition ---- */
["type","etat","chauffage","bois","eau","couchage","reseau","difficulte","balisage"].forEach(k => selectOpts($("#f-"+k), OPTIONS[k]));
const optionsOuverture = () => OPTIONS.ouverture.map(o => `<option value="${esc(o)}">${esc(o === "Inconnu" ? "Non précisée" : OUVERTURE[o][1])}</option>`).join("");
$("#f-ouverture").innerHTML = optionsOuverture();
$("#f-equip").innerHTML = EQUIP.map(([k,l]) => `<label class="ck"><input type="checkbox" id="eq-${k}"> ${esc(l)}</label>`).join("");
$("#f-warn").innerHTML = WARN.map(([k,l]) => `<label class="ck"><input type="checkbox" id="wa-${k}"> ${esc(l)}</label>`).join("");
$("#f-saisons").innerHTML = `<label class="ck"><input type="checkbox" id="sa-toutes"> <b>Toutes saisons</b></label>` + SAISONS.map(([k,l]) => `<label class="ck"><input type="checkbox" id="sa-${k}"> ${l}</label>`).join("");
const majToutes = () => { $("#sa-toutes").checked = SAISONS.every(([k]) => $("#sa-" + k).checked) || ($("#sa-ete").checked && $("#sa-hiver").checked); };
$("#sa-toutes").addEventListener("change", e => { SAISONS.forEach(([k]) => $("#sa-" + k).checked = e.target.checked); });
SAISONS.forEach(([k]) => $("#sa-" + k).addEventListener("change", majToutes));
const envieW = rateWidget($("#f-envie"), "Envie sur 5");
const potW = rateWidget($("#f-potentiel"), "Potentiel estimé sur 5");
const critF = {}, critR = {};
$("#f-crit").innerHTML = CRITERES.map(([k,l]) => `<div class="critrow"><span>${l}</span><span id="fc-${k}"></span></div>`).join("");
$("#r-crit").innerHTML = CRITERES.map(([k,l]) => `<div class="critrow"><span>${l}</span><span id="rc-${k}"></span></div>`).join("");
CRITERES.forEach(([k,l]) => { critF[k] = rateWidget($("#fc-"+k), l); critR[k] = rateWidget($("#rc-"+k), l); });
const ressF = rateWidget($("#f-ressenti"), "Ressenti sur 5"), ressR = rateWidget($("#r-ressenti"), "Ressenti sur 5");

const CHAMPS = ["nom","type","statut","lat","lng","alt","massif","depart","dist","dplus","duree","difficulte","balisage","etat","chauffage","bois","eau","couchage","places","ouverture","reseau","mot","notes","lien"];
const NUMS = new Set(["lat","lng","alt","dist","dplus","places"]);
let retourVue = "liste";
function majStatutForm(){ const af = $("#f-statut").value === "afaire"; $("#wrapEnvie").hidden = !af; $("#wrapPot").hidden = !af; $("#fsCrit").hidden = af; }
$("#f-statut").addEventListener("change", majStatutForm);

function ouvrirFiche(c){
  if (modePartage) return;
  map.closePopup();
  retourVue = c && c.id ? "detail" : vueCourante === "detail" ? "detail" : "liste";
  edition = c ? JSON.parse(JSON.stringify(c)) : migrer({id:null, type:"Cabane pastorale", statut:"faite"});
  CHAMPS.forEach(k => $("#f-"+k).value = edition[k] ?? "");
  if (!OPTIONS.type.includes(edition.type)) $("#f-type").value = "Autre";
  EQUIP.forEach(([k]) => $("#eq-"+k).checked = !!edition.equip[k]);
  WARN.forEach(([k]) => $("#wa-"+k).checked = !!edition.warn[k]);
  SAISONS.forEach(([k]) => $("#sa-"+k).checked = edition.saisons.includes(k)); majToutes();
  $("#f-coeur").checked = !!edition.coeur;
  envieW.set(edition.envie||0); potW.set(edition.potentiel||0); ressF.set(edition.ressenti||0); $("#f-berger").checked = !!edition.berger;
  CRITERES.forEach(([k]) => critF[k].set(edition.crit[k]||0));
  majStatutForm();
  $("#ficheTitre").textContent = edition.id ? "Modifier" : "Nouvelle cabane";
  $("#btnDel").hidden = !edition.id; $("#btnDel").classList.remove("arm"); $("#btnDel").textContent = "Supprimer";
  $("#formErr").hidden = true;
  montrerVue("fiche"); $("#form").scrollTop = 0;
  placerTmp(edition.lat, edition.lng);
  setPlacement(edition.lat == null);
  rendre();
  if (edition.lat != null) map.flyTo([edition.lat, edition.lng], Math.max(map.getZoom(), 14), {duration:.5});
  if (!edition.id) setTimeout(() => $("#f-nom").focus(), 50);
}
function fermerFiche(vers){
  edition = null; setPlacement(false);
  if (tmpMarker){ map.removeLayer(tmpMarker); tmpMarker = null; }
  montrerVue(vers || retourVue); rendre();
}
function setPlacement(on){
  placement = on; setBanniere(on ? "Clique sur la carte pour placer la cabane" : "");
  $("#posHint").textContent = on ? "Clique sur la carte pour placer la cabane." : "Glisse le repère ou clique ailleurs sur la carte pour le déplacer.";
}
function placerTmp(lat, lng){
  if (lat==null || lng==null){ if (tmpMarker){ map.removeLayer(tmpMarker); tmpMarker=null; } return; }
  if (!tmpMarker){
    tmpMarker = L.marker([lat,lng], {icon:iconeTmp, draggable:true, zIndexOffset:1000}).addTo(map);
    tmpMarker.on("dragend", () => { const p = tmpMarker.getLatLng(); majCoords(p.lat, p.lng, true); });
  } else tmpMarker.setLatLng([lat,lng]);
}
function majCoords(lat, lng, chercherAlt){
  $("#f-lat").value = lat.toFixed(5); $("#f-lng").value = lng.toFixed(5);
  placerTmp(lat, lng);
  if (chercherAlt) altitudes([[lat,lng]]).then(z => { if (typeof z[0] === "number" && edition) $("#f-alt").value = Math.round(z[0]); }).catch(()=>{});
}
map.on("click", e => {
  if (placementProp){ finPlacementProp([e.latlng.lat, e.latlng.lng]); return; }
  if (edition){
    majCoords(e.latlng.lat, e.latlng.lng, true);
    if (placement){ setPlacement(false); if (innerWidth<=760) $("#panel").classList.remove("closed"); }
  } else if (vueCourante === "itin" && itin.cid){ if (!itin.depart) poserDepart(e.latlng.lat, e.latlng.lng); else ajouterEtape([e.latlng.lat, e.latlng.lng]); }
});
["#f-lat","#f-lng"].forEach(s => $(s).addEventListener("change", () => {
  const la = num($("#f-lat").value), lo = num($("#f-lng").value);
  if (la!=null && lo!=null){ placerTmp(la, lo); map.panTo([la,lo]); setPlacement(false); }
}));

function enregistrer(){
  const d = {};
  CHAMPS.forEach(k => { const v = $("#f-"+k).value; d[k] = NUMS.has(k) ? num(v) : v.trim(); });
  d.equip = {}; EQUIP.forEach(([k]) => { if ($("#eq-"+k).checked) d.equip[k] = true; });
  d.warn = {}; WARN.forEach(([k]) => { if ($("#wa-"+k).checked) d.warn[k] = true; });
  d.saisons = SAISONS.filter(([k]) => $("#sa-"+k).checked).map(([k]) => k);
  d.coeur = $("#f-coeur").checked; d.envie = envieW.get(); d.potentiel = d.statut === "afaire" ? potW.get() : 0; d.ressenti = ressF.get(); d.berger = $("#f-berger").checked;
  d.crit = {}; CRITERES.forEach(([k]) => { const v = critF[k].get(); if (v) d.crit[k] = v; });
  const err = $("#formErr");
  if (!d.nom){ err.textContent = "Donne un nom à la cabane."; err.hidden = false; $("#f-nom").focus(); return; }
  if (d.lat==null || d.lng==null || Math.abs(d.lat)>90 || Math.abs(d.lng)>180){ err.textContent = "Place la cabane sur la carte (ou saisis latitude et longitude)."; err.hidden = false; return; }
  const ancien = edition.id ? cabanes.find(c=>c.id===edition.id) : null;
  if (ancien){
    if (ancien.lat !== d.lat || ancien.lng !== d.lng) delete ancien.trace;
    Object.assign(ancien, d, {modifie:Date.now()}); if (ancien.exemple && !ancien.nom.startsWith("Exemple")) delete ancien.exemple; selId = ancien.id;
  } else { const n = migrer({id:"c"+uid(), ...d, visites:[], photos:[], cree:Date.now()}); cabanes.push(n); selId = n.id; }
  sauver(); syncFiltresUI();
  fermerFiche("detail"); majSelection();
  toast(ancien ? "Cabane mise à jour" : "Cabane ajoutée à ton carnet");
}
$("#btnSave").addEventListener("click", enregistrer);
$("#form").addEventListener("submit", e => { e.preventDefault(); enregistrer(); });
$("#btnCancel").addEventListener("click", () => fermerFiche());
$("#ficheBack").addEventListener("click", () => fermerFiche());
let delT;
$("#btnDel").addEventListener("click", async e => {
  const b = e.currentTarget;
  if (!b.classList.contains("arm")){ b.classList.add("arm"); b.textContent = "Confirmer ?"; clearTimeout(delT);
    delT = setTimeout(()=>{ b.classList.remove("arm"); b.textContent="Supprimer"; }, 4000); return; }
  const c = cabanes.find(x=>x.id===edition.id); if (c) await supprimerPhotosCabane(c);
  cabanes = cabanes.filter(x=>x.id!==edition.id); sauver(); selId = null; syncFiltresUI(); fermerFiche("liste"); toast("Cabane supprimée");
});
$("#btnAdd").addEventListener("click", () => { allerPage("carte"); ouvrirFiche(null); });

/* ---- Retour de sortie ---- */
["meteo","monde"].forEach(k => selectOpts($("#r-"+k), OPTIONS[k]));
selectOpts($("#r-etat"), OPTIONS.etat); selectOpts($("#r-bois"), OPTIONS.bois); selectOpts($("#r-eau"), OPTIONS.eau);
["#r-etat","#r-bois","#r-eau"].forEach(s => { const o = $(s).options[0]; o.textContent = "Pas noté"; o.value = "Inconnu"; });
let retourEdit = null;
function ouvrirRetour(cid, vid){
  if (modePartage) return;
  map.closePopup();
  const c = cabanes.find(x=>x.id===cid); if (!c) return;
  selId = cid;
  const v = vid ? c.visites.find(x=>x.id===vid) : null;
  retourEdit = {cid, vid: v ? v.id : null};
  $("#retourTitre").textContent = v ? "Modifier mon avis" : "Mon avis";
  $("#retourCab").textContent = c.nom + (c.alt!=null ? " · " + fmtAlt(c.alt) : "");
  $("#r-date").value = v?.date || auj();
  $("#r-montee").value = v?.montee || "";
  $("#r-meteo").value = v?.meteo || "Non précisé";
  $("#r-monde").value = v?.monde || "Non précisé";
  $("#r-avec").value = v?.avec || "";
  $("#r-nuit").checked = !!v?.nuit;
  $("#r-etat").value = v?.etat || "Inconnu"; $("#r-bois").value = v?.bois || "Inconnu"; $("#r-eau").value = v?.eau || "Inconnu";
  CRITERES.forEach(([k]) => critR[k].set(v?.crit?.[k] || 0)); ressR.set(v?.ressenti || 0);
  $("#r-coeur").checked = !!v?.coeur;
  document.querySelectorAll("input[name=r-reco]").forEach(r => r.checked = r.value === (v?.reco === true ? "oui" : v?.reco === false ? "non" : ""));
  $("#r-com").value = v?.com || "";
  $("#r-photos").value = "";
  montrerVue("retour"); $("#formRetour").scrollTop = 0;
}
function recalcCrit(c){
  const res = {};
  CRITERES.forEach(([k]) => { const vals = c.visites.map(v=>v.crit?.[k]).filter(x=>x>0); if (vals.length) res[k] = Math.round(vals.reduce((a,b)=>a+b,0)/vals.length*10)/10; });
  if (Object.keys(res).length) c.crit = {...c.crit, ...res};
  const rs = c.visites.map(v=>v.ressenti).filter(x=>x>0);
  if (rs.length) c.ressenti = Math.round(rs.reduce((a,b)=>a+b,0)/rs.length*10)/10;
  c.date = derniere(c);
}
async function enregistrerRetour(){
  const c = cabanes.find(x=>x.id===retourEdit.cid); if (!c) return;
  const v = {id: retourEdit.vid || "v"+uid(), date:$("#r-date").value, montee:$("#r-montee").value.trim(), meteo:$("#r-meteo").value, monde:$("#r-monde").value,
    avec:$("#r-avec").value.trim(), nuit:$("#r-nuit").checked, etat:$("#r-etat").value, bois:$("#r-bois").value, eau:$("#r-eau").value,
    crit:{}, coeur:$("#r-coeur").checked, com:$("#r-com").value.trim()};
  { const rr = (document.querySelector("input[name=r-reco]:checked")||{}).value; if (rr === "oui") v.reco = true; else if (rr === "non") v.reco = false; }
  CRITERES.forEach(([k]) => { const x = critR[k].get(); if (x) v.crit[k] = x; });
  if (ressR.get()) v.ressenti = ressR.get();
  const i = c.visites.findIndex(x=>x.id===v.id);
  if (i >= 0) c.visites[i] = v; else c.visites.push(v);
  const premiere = c.statut === "afaire";
  c.statut = "faite";
  if (v.coeur) c.coeur = true;
  if (!v.date || v.date >= derniere(c)){
    if (v.etat !== "Inconnu") c.etat = v.etat;
    if (v.bois !== "Inconnu") c.bois = v.bois;
    if (v.eau !== "Inconnu") c.eau = v.eau;
  }
  recalcCrit(c); c.modifie = Date.now();
  const fichiers = [...$("#r-photos").files];
  sauver(); retourEdit = null;
  montrerVue("detail"); rendre(); majSelection();
  toast((premiere ? "Bravo, cabane testée ! " : "") + "Avis publié dans ton carnet : il apparaîtra sur le site à ta prochaine mise en ligne.", 5000);
  if (fichiers.length) await ajouterPhotos(c, fichiers, v.id, v.date);
}
$("#retourSave").addEventListener("click", enregistrerRetour);
$("#formRetour").addEventListener("submit", e => { e.preventDefault(); enregistrerRetour(); });
const annulerRetour = () => { retourEdit = null; montrerVue("detail"); rendreDetail(); };
$("#retourCancel").addEventListener("click", annulerRetour);
$("#retourBack").addEventListener("click", annulerRetour);

/* ================= Classement ================= */
let clStatut = "faite", clTri = "ressenti", clMassif = "", clTypes = [];
const CL_TRIS = modePartage
  ? [["ressenti","Note"],["note","Note détaillée"],...CRITERES.map(([k,l]) => [k,l]),["alt","Altitude"],["places","Places"]]
  : [["ressenti","Ressenti"],["note","Note critères"],...CRITERES.map(([k,l]) => [k,l]),["envie","Envie"],["visites","Nombre de visites"],["nuits","Nuits passées"],["alt","Altitude"],["dist","Distance d'accès"]];
$("#clTri").innerHTML = CL_TRIS.map(([k,l]) => `<option value="${k}">${l}</option>`).join("");
function cleTri(c, k){
  if (k === "ressenti") return modePartage ? noteAff(c) : ressenti(c);
  if (k === "note") return score(c);
  if (k === "envie") return c.envie || 0;
  if (k === "visites") return c.visites.length;
  if (k === "nuits") return nbNuits(c);
  if (k === "alt") return c.alt ?? -1;
  if (k === "places") return c.places ?? -1;
  if (k === "dist") return c.dist == null ? -1e9 : -c.dist;
  return c.crit[k] || 0;
}
const mini = v => v ? `<div class="mini"><span class="bar"><i style="width:${v*20}%"></i></span><b>${Number.isInteger(v)?v:fr1(v)}</b></div>` : `<div class="mini na"><span class="bar"></span><b>–</b></div>`;
const court = v => v && v !== "Inconnu" ? esc(v) : "–";
function rendreClassement(){
  const massifs = [...new Set(cabanes.map(c=>c.massif).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr"));
  if (clMassif && !massifs.includes(clMassif)) clMassif = "";
  $("#clMassif").innerHTML = `<option value="">Tous les massifs</option>` + massifs.map(m => `<option${m===clMassif?" selected":""}>${esc(m)}</option>`).join("");
  const types = OPTIONS.type.filter(t => cabanes.some(c => c.type === t));
  clTypes = clTypes.filter(t => types.includes(t));
  $("#clTypes").innerHTML = types.length > 1 ? `<button type="button" class="chip${clTypes.length?"":" on"}" data-clt="">Tous les types</button>` + types.map(t => `<button type="button" class="chip${clTypes.includes(t)?" on":""}" data-clt="${esc(t)}">${esc(t)}</button>`).join("") : "";
  $("#clTri").value = clTri;
  $("#clIntro").textContent = modePartage
    ? `Les cabanes les mieux notées. La note réunit celle de ${OUVREUR}, qui les a testées, et les avis des randonneurs, relus un à un avant publication.`
    : "Ton classement personnel : tes cabanes faites selon ton ressenti, ou tes envies pour les cabanes à faire.";
  $("#clNote").textContent = modePartage ? "Seules les cabanes déjà notées apparaissent ici. Plus tard, il faudra quelques avis pour entrer au classement, pour qu'une seule note enthousiaste ne propulse pas une cabane en tête." : "";

  const afaire = !modePartage && clStatut === "afaire";
  let l = cabanes.filter(c => modePartage ? noteAff(c) > 0 && !estFermee(c) : (clStatut === "tous" || c.statut === clStatut));
  if (!modePartage && $("#clFiltres").checked) l = l.filter(c => passe(c, {...filtre, statut:"tous"}));
  if (clMassif) l = l.filter(c => c.massif === clMassif);
  if (clTypes.length) l = l.filter(c => clTypes.includes(c.type));
  l.sort((a,b) => cleTri(b,clTri) - cleTri(a,clTri) || noteAff(b)-noteAff(a) || score(b)-score(a) || (b.envie||0)-(a.envie||0) || a.nom.localeCompare(b.nom,"fr"));

  if (!modePartage){
    const faites = cabanes.filter(c=>c.statut==="faite"), nuits = cabanes.reduce((a,c)=>a+nbNuits(c),0), sorties = cabanes.reduce((a,c)=>a+c.visites.length,0);
    const haute = faites.filter(c=>c.alt!=null).sort((a,b)=>b.alt-a.alt)[0];
    const notees = faites.filter(c=>ressenti(c)>0), moy = notees.length ? notees.reduce((a,c)=>a+ressenti(c),0)/notees.length : 0;
    $("#clSum").innerHTML = [
      [faites.length, "faites"], [cabanes.length - faites.length, "à faire"], [sorties, "sorties"], [nuits, "nuits en cabane"],
      [moy ? fr1(moy) : "–", "ressenti moyen"], [haute ? fmtAlt(haute.alt) : "–", haute ? "plus haute · " + esc(haute.nom) : "plus haute"]
    ].map(([v,lb]) => `<div><b>${v}</b><span>${lb}</span></div>`).join("");
  }

  const notePod = c => modePartage
    ? (noteAff(c) ? `<b>${fr1(noteAff(c))}</b><span>/ 5 · 1 avis</span>` : "")
    : (afaire ? (c.envie ? etoiles(c.envie) : "") : `${badgeRess(c)}${badgeCrit(c)}`);
  const podium = afaire ? [] : l.slice(0, 3);
  $("#clPodium").innerHTML = podium.map((c,i) => {
    const ph = idsPhotos(c)[0], p = ph ? photosDB.get(ph) : null;
    return `<button class="pod" type="button" data-id="${esc(c.id)}">
      <span class="pod-img">${p ? `<img src="${p.thumb}" alt="">` : `<svg aria-hidden="true"><use href="#i-toit"/></svg>`}<span class="pod-rang">${i+1}</span></span>
      <span class="pod-b"><span class="kicker">${esc(c.type)}${c.massif?" · "+esc(c.massif):""}</span><h3>${esc(c.nom)}</h3>
      <span class="n">${notePod(c)}<span class="grow"></span><span>${c.alt!=null?fmtAlt(c.alt):""}</span></span></span></button>`;
  }).join("");
  const reste = l.slice(podium.length), off = podium.length;

  const cols = modePartage
    ? [["","#"],["","Cabane"],["alt","Altitude"],["places","Places"],["","Chauffage"],["","Eau"],["ressenti","Note"]]
    : afaire
      ? [["","#"],["","Cabane"],["envie","Envie"],["alt","Altitude"],["dist","Accès"],["","Atouts"]]
      : [["","#"],["","Cabane"],["ressenti","Ressenti"],["note","Critères"],...CRITERES.map(([k])=>[k,CRIT_COURT[k]]),["visites","Visites"],["nuits","Nuits"],["","Dernière"]];
  const th = cols.map(([k,lb]) => `<th${k?` class="sort${k===clTri?" cur":""}" data-k="${k}" title="Classer par ${esc(lb)}" aria-sort="${k===clTri?"descending":"none"}"`:""}>${lb}${k===clTri?" ▾":""}</th>`).join("");
  let body;
  if (!l.length) body = `<tr><td colspan="${cols.length}" style="cursor:default"><div class="empty"><strong>Rien à classer ici</strong><span>${modePartage ? "Aucune cabane notée ne correspond à ces critères." : afaire ? "Ajoute des cabanes à faire depuis la carte." : "Fais un retour de sortie sur une cabane pour la voir apparaître."}</span></div></td></tr>`;
  else if (!reste.length) body = "";
  else body = reste.map((c,j) => {
    const i = j + off;
    const nom = `<td><div class="nom">${c.coeur?'<span class="coeur">♥</span> ':""}${esc(c.nom)}</div><div class="sub">${esc(c.type)}${c.massif?" · "+esc(c.massif):""}${!modePartage&&!afaire&&c.statut==="afaire"?" · à faire":""}</div></td>`;
    if (modePartage) return `<tr data-id="${esc(c.id)}" tabindex="0"><td class="rang">${i+1}</td>${nom}<td class="num">${fmtAlt(c.alt)||"–"}</td><td class="num">${c.places||"–"}</td>
      <td>${court(c.chauffage)}</td><td>${court(c.eau)}</td><td class="num"><b>${noteAff(c)?fr1(noteAff(c)):"–"}</b></td></tr>`;
    if (afaire) return `<tr data-id="${esc(c.id)}" tabindex="0"><td class="rang">${i+1}</td>${nom}<td>${c.envie?etoiles(c.envie):'<span class="hint">–</span>'}</td>
      <td class="num">${fmtAlt(c.alt)||"–"}</td><td class="num">${esc(acces(c))||"–"}</td><td><div style="display:flex;gap:8px;flex-wrap:wrap;font-size:12.5px">${feats(c)}</div></td></tr>`;
    return `<tr data-id="${esc(c.id)}" tabindex="0"><td class="rang">${i+1}</td>${nom}<td>${badgeRess(c)||'<span class="hint">–</span>'}</td><td>${badgeCrit(c)||'<span class="hint">–</span>'}</td>${CRITERES.map(([k])=>`<td>${mini(c.crit[k]||0)}</td>`).join("")}
      <td class="num">${c.visites.length||"–"}</td><td class="num">${nbNuits(c)||"–"}</td><td class="num">${fmtDateCourt(derniere(c))||"–"}</td></tr>`;
  }).join("");
  $("#clTable").innerHTML = body === "" ? "" : `<thead><tr>${th}</tr></thead><tbody>${body}</tbody>`;
  $("#clTable").closest(".tblwrap").hidden = body === "";
}
$("#clStatut").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; clStatut = b.dataset.v;
  document.querySelectorAll("#clStatut button").forEach(x=>x.classList.toggle("on", x===b));
  if (clStatut === "afaire" && !["envie","alt","dist"].includes(clTri)) clTri = "envie";
  if (clStatut !== "afaire" && clTri === "envie") clTri = "ressenti";
  rendreClassement(); });
$("#clTri").addEventListener("change", e => { clTri = e.target.value; rendreClassement(); });
$("#clMassif").addEventListener("change", e => { clMassif = e.target.value; rendreClassement(); });
$("#clTypes").addEventListener("click", e => { const b = e.target.closest("[data-clt]"); if (!b) return; const t = b.dataset.clt; clTypes = t ? toggleArr(clTypes, t) : []; rendreClassement(); });
$("#clFiltres").addEventListener("change", rendreClassement);
const ouvrirDepuisClassement = id => { allerPage("carte"); ouvrirDetail(id, true); };
$("#clPodium").addEventListener("click", e => { const b = e.target.closest("[data-id]"); if (b) ouvrirDepuisClassement(b.dataset.id); });
$("#clTable").addEventListener("click", e => {
  const th = e.target.closest("th[data-k]"); if (th){ clTri = th.dataset.k; rendreClassement(); return; }
  const tr = e.target.closest("tr[data-id]"); if (tr) ouvrirDepuisClassement(tr.dataset.id);
});
$("#clTable").addEventListener("keydown", e => { const tr = e.target.closest("tr[data-id]"); if (tr && e.key === "Enter") ouvrirDepuisClassement(tr.dataset.id); });

/* ================= Navigation entre les pages ================= */
let pageCourante = "carte";
const PAGES = {carte:"#pageCarte", sorties:"#pageSorties", classement:"#pageClassement", culture:"#pageCulture", guide:"#pageGuide", participer:"#pageParticiper", contrib:"#pageContrib", profil:"#pageProfil", apropos:"#pageApropos"};
function majHash(){
  let h = "";
  if (pageCourante !== "carte") h = "#" + pageCourante;
  else if ((vueCourante === "detail" || vueCourante === "itin") && selId && cabanes.some(c => c.id === selId)) h = "#c=" + encodeURIComponent(selId);
  if (location.hash !== h) try { history.replaceState(null, "", h || (location.pathname + location.search)); } catch(e){}
}
function allerPage(p){
  if (!PAGES[p]) p = "carte";
  const change = p !== pageCourante;
  pageCourante = p;
  document.querySelectorAll("#tabs .nav").forEach(b => { const on = b.dataset.page === p; b.classList.toggle("on", on); if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  for (const [k, sel] of Object.entries(PAGES)) $(sel).hidden = k !== p;
  if (p === "classement") rendreClassement();
  else if (p === "culture") rendreCulture();
  else if (p === "apropos") rendreApropos();
  else if (p === "participer") rendrePart();
  else if (p === "guide") rendreGuide();
  else if (p === "profil") rendreProfil();
  else if (p === "sorties"){ if (!modePartage) return allerPage("carte"); rendreSorties(); }
  else if (p === "contrib"){ if (modePartage) return allerPage("carte"); rendreApercuContrib(); rendreCtCulture(); }
  else setTimeout(() => { map.invalidateSize(); placerIJ(); }, 0);
  if (change && p !== "carte") $(PAGES[p]).scrollTop = 0;
  $("#menuData").open = false;
  majHash();
}
document.addEventListener("click", e => { const b = e.target.closest("[data-page]"); if (b){ e.preventDefault(); allerPage(b.dataset.page); } });
function routerHash(){
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith("c=")){ const id = h.slice(2); if (cabanes.some(c => c.id === id)){ allerPage("carte"); ouvrirDetail(id, true); return true; } }
  else if (PAGES[h]){ allerPage(h); return true; }
  return false;
}
window.addEventListener("hashchange", routerHash);
/* Le logo rouvre le panorama des Pyrénées (site public, navigateur capable de 3D) : on recharge la page sans ancre */
if (modePartage && window.PAGE_PUBLIQUE && (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch(e){ return false; } })()){
  document.querySelectorAll(".rail-brand, .brand-m").forEach(b => {
    b.setAttribute("aria-label", "les cabanes d'en haut, revoir le panorama des Pyrénées");
    b.title = "Revoir le panorama des Pyrénées";
    b.addEventListener("click", e => { e.preventDefault(); e.stopImmediatePropagation(); try { sessionStorage.removeItem("cabanes-accueil-vu"); } catch(_){} location.href = location.pathname; }, true);
  });
}
/* Écran d'accueil (src/js/accueil.js) : on arrive sur la carte à l'endroit de la chaîne qu'on regardait */
addEventListener("accueil-entrer", e => {
  const d = e.detail || {};
  if (d.page) return allerPage(d.page);
  allerPage("carte");
  if (d.cabaneId && cabanes.some(c => c.id === d.cabaneId)) return ouvrirDetail(d.cabaneId, true);
  if (d.lat != null) map.setView([d.lat, d.lng], innerWidth < 720 ? 10 : 11, {animate: false});
});

/* ================= Vue 3D (MapLibre, chargée seulement à la demande) ================= */
const ML_VER = "4.7.1";
let mlPromesse = null, map3d = null, fond3d = "ortho", cab3d = null;
function chargerMapLibre(){
  if (window.maplibregl) return Promise.resolve();
  return mlPromesse || (mlPromesse = new Promise((res, rej) => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = `https://unpkg.com/maplibre-gl@${ML_VER}/dist/maplibre-gl.css`; document.head.appendChild(l);
    const sc = document.createElement("script"); sc.src = `https://unpkg.com/maplibre-gl@${ML_VER}/dist/maplibre-gl.js`;
    sc.onload = () => window.maplibregl ? res() : rej(new Error("maplibre")); sc.onerror = () => { mlPromesse = null; sc.remove(); rej(new Error("maplibre")); };
    document.head.appendChild(sc);
  }));
}
const lienGoogleMaps = c => `https://www.google.com/maps/search/?api=1&query=${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;
const lienGoogleEarth = c => `https://earth.google.com/web/@${c.lat.toFixed(5)},${c.lng.toFixed(5)},${Math.round(c.alt||1500)}a,1800d,35y,0h,65t,0r`;
function style3d(){
  return {version:8,
    sources:{
      ortho:{type:"raster", tiles:[ign("ORTHOIMAGERY.ORTHOPHOTOS","image/jpeg")], tileSize:256, maxzoom:19, attribution:"© IGN Géoplateforme"},
      topo:{type:"raster", tiles:["a","b","c"].map(sd => "https://" + sd + ".tile.opentopomap.org/{z}/{x}/{y}.png"), tileSize:256, maxzoom:17, attribution:"© contributeurs OpenStreetMap, SRTM · © OpenTopoMap (CC BY-SA)"},
      dem:{type:"raster-dem", tiles:["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"], tileSize:256, maxzoom:15, encoding:"terrarium", attribution:"Relief : Terrain Tiles (AWS Open Data)"}
    },
    layers:[{id:"fond", type:"raster", source:fond3d}, {id:"ombrage", type:"hillshade", source:"dem", paint:{"hillshade-exaggeration":.25}}],
    terrain:{source:"dem", exaggeration:1.3}};
}
async function ouvrir3D(c){
  if (!c || c.lat == null) return;
  cab3d = c;
  $("#m3dNom").textContent = c.nom; $("#m3dGM").href = lienGoogleMaps(c); $("#m3dGE").href = lienGoogleEarth(c);
  document.querySelectorAll("#m3dFond button").forEach(b => b.classList.toggle("on", b.dataset.f === fond3d));
  const msg = $("#m3dMsg"); msg.textContent = "Chargement de la vue 3D…"; msg.hidden = false;
  $("#modal3d").hidden = false; setTimeout(() => $("#m3dFermer").focus(), 30);
  try { await chargerMapLibre(); }
  catch(e){ msg.textContent = "La vue 3D a besoin d'une connexion internet. Tu peux ouvrir le point exact dans Google Maps ou Google Earth, en bas."; return; }
  if ($("#modal3d").hidden || cab3d !== c) return;
  if (map3d){ map3d.remove(); map3d = null; }
  try {
    map3d = new maplibregl.Map({container:"map3d", style:style3d(), center:[c.lng, c.lat], zoom:14.3, pitch:68, bearing:-25, maxPitch:80, attributionControl:{compact:true}});
    map3d.addControl(new maplibregl.NavigationControl({visualizePitch:true}), "top-right");
    new maplibregl.Marker({color:"#B5751F"}).setLngLat([c.lng, c.lat]).setPopup(new maplibregl.Popup({offset:28}).setText(c.nom + (c.alt != null ? " · " + fmtAlt(c.alt) : ""))).addTo(map3d);
    map3d.once("load", () => { msg.hidden = true; });
    setTimeout(() => { if (msg.textContent.startsWith("Chargement")) msg.hidden = true; }, 6000);
  } catch(e){ msg.textContent = "Ton navigateur ne peut pas afficher la 3D (WebGL désactivé ?). Utilise Google Maps ou Google Earth, en bas."; }
}
function fermer3D(){ $("#modal3d").hidden = true; cab3d = null; if (map3d){ map3d.remove(); map3d = null; } }
$("#m3dFermer").addEventListener("click", fermer3D);
$("#modal3d").addEventListener("click", e => { if (e.target.id === "modal3d") fermer3D(); });
$("#m3dFond").addEventListener("click", e => { const b = e.target.closest("[data-f]"); if (!b) return; fond3d = b.dataset.f;
  document.querySelectorAll("#m3dFond button").forEach(x => x.classList.toggle("on", x === b));
  if (map3d && map3d.getLayer("fond")){ map3d.removeLayer("fond"); map3d.addLayer({id:"fond", type:"raster", source:fond3d}, "ombrage"); } });

/* ================= refuges.info ================= */
const riCalque = L.layerGroup().addTo(map);
const riData = new Map();
let riOn = false, riTimer = null, riPrev = "";
function typeDepuisRI(t){
  t = String(t||"").toLowerCase();
  if (t.includes("non gard")) return "Cabane non gardée";
  if (t.includes("gard")) return "Refuge gardé";
  if (t.includes("gîte") || t.includes("gite")) return "Gîte d'étape";
  if (t.includes("abri") || t.includes("orri")) return "Orri / abri";
  return "Cabane non gardée";
}
const dejaDansCarnet = (lat, lng, id) => cabanes.some(c => (c.lien && id && c.lien.includes("/point/"+id)) ||
  (c.lat!=null && Math.abs(c.lat-lat) < 0.0004 && Math.abs(c.lng-lng) < 0.0005));
async function chargerRI(){
  if (!riOn) return;
  if (map.getZoom() < 10){ riCalque.clearLayers(); if (riPrev!=="zoom") toast("Zoome un peu plus pour voir les cabanes de refuges.info"); riPrev="zoom"; return; }
  const b = map.getBounds();
  const bbox = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(v=>v.toFixed(4)).join(",");
  if (bbox === riPrev) return; riPrev = bbox;
  try {
    const r = await fetch(`https://www.refuges.info/api/bbox?bbox=${bbox}&type_points=7,9,10&type_point=7,9,10&nb_points=250&format=geojson&detail=simple`);
    if (!r.ok) throw new Error(r.status);
    const gj = await r.json();
    if (!riOn) return;
    riCalque.clearLayers();
    (gj.features||[]).forEach(f => {
      const [lng, lat] = (f.geometry && f.geometry.coordinates) || [];
      if (lat==null) return;
      const p = f.properties || {}, id = String(p.id ?? "");
      if (dejaDansCarnet(lat, lng, id)) return;
      const type = (p.type && (p.type.valeur || p.type.nom)) || p.type || "";
      const alt = (p.coord && p.coord.alt) ?? p.altitude ?? null;
      const lien = (typeof p.lien === "string" && p.lien) || (id ? "https://www.refuges.info/point/"+id : "");
      const places = p.places && (p.places.valeur ?? p.places);
      riData.set(id, {nom:p.nom||"Sans nom", type:typeDepuisRI(type), lat, lng, alt:num(alt), lien, places:num(places)});
      L.circleMarker([lat,lng], {radius:4.5, color:"#ffffff", weight:1.5, fillColor:"#1C211D", fillOpacity:.95})
        .bindTooltip(`${esc(p.nom||"Sans nom")} · autre abri, non vérifié`, {direction:"top", offset:[0,-6]})
        .bindPopup(`<div class="pop"><div class="kicker">Autre abri · pas dans la sélection</div><h4>${esc(p.nom||"Sans nom")}</h4><div class="sub">${esc(type)}${alt!=null?" · "+esc(alt)+" m":""} · source refuges.info</div>
          <p class="hint" style="margin:4px 0 0">Cet abri existe mais n'a pas encore été vérifié pour ${esc(SITE.nom)}.</p>
          <div class="act">${modePartage?`<button class="btn primary" type="button" data-ri-prop="${esc(id)}">Je la connais : la proposer</button>`:`<button class="btn primary" type="button" data-ri-add="${esc(id)}">L'ajouter à mon carnet</button>`}
          ${lien?`<a class="btn ghost" href="${esc(lien)}" target="_blank" rel="noopener">Voir la fiche</a>`:""}</div></div>`)
        .addTo(riCalque);
    });
  } catch(e){
    riPrev = "";
    toast("refuges.info ne répond pas depuis ce fichier. Tu peux toujours ajouter tes cabanes à la main.", 5000);
    basculerRI(false);
  }
}
function basculerRI(on){
  riOn = on; const b = $("#btnRI"); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
  const mr = $("#menuRI"); if (mr) mr.firstChild.textContent = on ? "Masquer les autres abris" : "Autres abris";
  if (!on){ riCalque.clearLayers(); riPrev = ""; } else { chargerRI(); toast(map.getZoom() >= 10 ? "Petits points sombres : les autres abris connus de refuges.info, pas encore vérifiés. Tu en connais un ? Propose-le." : "Zoome un peu pour voir les autres abris (petits points sombres).", 5000); }
  majLegende();
}
$("#btnRI").addEventListener("click", () => { allerPage("carte"); basculerRI(!riOn); });
map.on("moveend", () => { if (riOn){ clearTimeout(riTimer); riTimer = setTimeout(chargerRI, 400); }});
/* Site public : un randonneur qui connaît cet abri le propose (lien refuges.info, position et altitude déjà remplis) */
function proposerDepuisRI(id){
  const d = riData.get(id); if (!d) return; map.closePopup();
  allerPage("participer"); changerPart("prop");
  $("#p-nom").value = d.nom; $("#p-lien").value = d.lien || ""; if (d.alt != null) $("#p-alt").value = Math.round(d.alt);
  const t = document.querySelector(`input[name=p-type][value="${CSS.escape(d.type)}"]`); if (t) t.checked = true;
  propPos = [d.lat, d.lng]; rendrePart();
  toast("Raconte-nous la cabane : ce que tu en sais compte plus que la fiche.");
}
document.addEventListener("click", e => { const b = e.target.closest("[data-ri-prop]"); if (b) proposerDepuisRI(b.dataset.riProp); });
function ajouterDepuisRI(id){
  const d = riData.get(id); if (!d) return;
  ouvrirFiche(null);
  $("#f-nom").value = d.nom; $("#f-type").value = d.type; $("#f-lien").value = d.lien;
  if (d.places) $("#f-places").value = d.places;
  majCoords(d.lat, d.lng, d.alt==null);
  if (d.alt!=null) $("#f-alt").value = Math.round(d.alt);
  $("#f-statut").value = "afaire"; majStatutForm();
  setPlacement(false);
  toast("Complète la fiche puis enregistre");
}

/* ================= Hors ligne =================
   Le site public se garde dans le navigateur (public/sw.js) : sans réseau, les fiches restent lisibles. */
if (modePartage && "serviceWorker" in navigator && /^https?:$/.test(location.protocol)) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
function majHorsLigne(annonce){
  document.body.classList.toggle("hors-ligne", !navigator.onLine);
  const b = $("#bandeauHorsLigne"); if (b) b.hidden = navigator.onLine;
  if (annonce) toast(navigator.onLine ? "De retour en ligne" : "Hors ligne : tu lis la version gardée lors de ta dernière visite. Carte, météo et comptes reviendront avec le réseau.", 5000);
}
addEventListener("online", () => majHorsLigne(true)); addEventListener("offline", () => majHorsLigne(true));
majHorsLigne(false);

/* ================= Mode jour / nuit =================
   Par défaut le site suit le réglage de l'appareil ; le bouton force l'un ou l'autre, retenu dans ce navigateur. */
const KEY_THEME = "cabanes-theme";
const themeSombre = () => document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
function majBoutonTheme(){
  const b = $("#btnTheme"); if (!b) return; const nuit = themeSombre();
  b.setAttribute("aria-pressed", nuit); b.title = b.ariaLabel = nuit ? "Passer en mode jour" : "Passer en mode nuit";
  b.setAttribute("aria-label", b.title); b.innerHTML = `<svg aria-hidden="true"><use href="#${nuit ? "i-soleil" : "i-lune"}"/></svg>`;
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = nuit ? "#0D1310" : "#23392D";
  const mt = $("#menuTheme"); if (mt) mt.firstChild.textContent = nuit ? "Mode jour" : "Mode nuit";
}
$("#btnTheme").addEventListener("click", () => { const t = themeSombre() ? "light" : "dark"; document.documentElement.dataset.theme = t; lsSet(KEY_THEME, t); majBoutonTheme(); toast(t === "dark" ? "Mode nuit" : "Mode jour"); });
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", majBoutonTheme);
majBoutonTheme();
$("#menuTheme").addEventListener("click", () => { $("#menuData").open = false; $("#btnTheme").click(); });
$("#menuRI").addEventListener("click", () => { $("#menuData").open = false; $("#btnRI").click(); });

/* ================= Géolocalisation ================= */
let moi = null;
function geoloc(cb){
  if (!navigator.geolocation){ toast("La localisation n'est pas disponible ici"); return; }
  navigator.geolocation.getCurrentPosition(p => cb([p.coords.latitude, p.coords.longitude]), () => toast("Localisation refusée ou indisponible"), {enableHighAccuracy:true, timeout:10000});
}
$("#btnLoc").addEventListener("click", () => {
  allerPage("carte");
  geoloc(ll => { if (moi) moi.setLatLng(ll); else moi = L.circleMarker(ll, {radius:8, color:"#fff", weight:3, fillColor:"#2a7fd4", fillOpacity:1}).addTo(map); map.flyTo(ll, 14); });
});

/* ================= Sauvegarde automatique (dossier) ================= */
const FS_OK = typeof window.showDirectoryPicker === "function";
const bk = {handle:null, ok:false, enCours:false, attente:false};
const photosMeta = () => [...photosDB.values()].map(p => ({id:p.id, cabaneId:p.cabaneId, visiteId:p.visiteId, date:p.date, legende:p.legende, auteur:p.auteur||""}));
async function ecrireSauvegarde(){
  if (modePartage || !bk.handle || !bk.ok) return;
  if (bk.enCours){ bk.attente = true; return; }
  bk.enCours = true;
  try {
    const fh = await bk.handle.getFileHandle("carnet-cabanes.json", {create:true});
    const w = await fh.createWritable();
    await w.write(JSON.stringify({version:3, sauvegarde:new Date().toISOString(), cabanes, photos: photosMeta()}, null, 1));
    await w.close();
    const dir = await bk.handle.getDirectoryHandle("photos", {create:true});
    const existants = new Set();
    for await (const nom of dir.keys()) existants.add(nom);
    for (const p of photosDB.values()){
      const nom = p.id + ".jpg"; if (existants.has(nom)) continue;
      const f = await dir.getFileHandle(nom, {create:true}); const w2 = await f.createWritable(); await w2.write(p.blob); await w2.close();
    }
    for (const nom of existants){ if (nom.endsWith(".jpg") && !photosDB.has(nom.slice(0,-4))) await dir.removeEntry(nom).catch(()=>{}); }
    lsSet(KEY_BK, String(Date.now()));
  } catch(e){
    bk.ok = false; toast("La sauvegarde automatique s'est interrompue. Ouvre « Données » pour la reprendre.", 5000);
  }
  bk.enCours = false; majBk();
  if (bk.attente){ bk.attente = false; ecrireSauvegarde(); }
}
async function lierDossier(){
  try {
    const h = await window.showDirectoryPicker({id:"carnet-cabanes", mode:"readwrite"});
    bk.handle = h; bk.ok = true; await idb.put("meta", h, "dossier");
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch(e){}
    await ecrireSauvegarde(); if (bk.ok) toast(`Sauvegarde automatique activée dans « ${h.name} »`);
  } catch(e){ if (e && e.name !== "AbortError") toast("Impossible d'utiliser ce dossier."); }
  majBk();
}
async function reprendreBk(){
  if (!bk.handle) return;
  try { const p = await bk.handle.requestPermission({mode:"readwrite"}); bk.ok = p === "granted"; } catch(e){ bk.ok = false; }
  if (bk.ok){ await ecrireSauvegarde(); toast("Sauvegarde automatique reprise"); } else toast("Accès au dossier refusé");
  majBk();
}
async function initBk(){
  if (!FS_OK || modePartage) return;
  try { const h = await idb.get("meta", "dossier"); if (h){ bk.handle = h; bk.ok = (await h.queryPermission({mode:"readwrite"})) === "granted"; } } catch(e){}
  majBk();
}
function majBk(){
  const dot = $("#bkDot"), st = $("#bkStat"), last = +lsGet(KEY_BK) || 0;
  dot.className = "bkdot no-partage" + (bk.ok ? " ok" : bk.handle ? " pause" : "");
  const quand = last ? new Date(last).toLocaleString("fr-FR", {day:"numeric", month:"short", hour:"2-digit", minute:"2-digit"}) : "jamais";
  if (!FS_OK) st.innerHTML = `Non disponible dans ce navigateur : utilise Chrome ou Edge sur ordinateur, ou télécharge des sauvegardes. Dernière : <b>${quand}</b>`;
  else if (bk.ok) st.innerHTML = `<b>Active</b> dans « ${esc(bk.handle.name)} ». Dernière : <b>${quand}</b>`;
  else if (bk.handle) st.innerHTML = `<b>En pause</b> : le navigateur redemande l'accès au dossier « ${esc(bk.handle.name)} » à chaque ouverture.`;
  else st.innerHTML = `Pas encore activée. Dernière sauvegarde : <b>${quand}</b>`;
  $("#bkLier").hidden = !FS_OK;
  $("#bkLierTxt").textContent = bk.handle ? "Changer de dossier de sauvegarde" : "Choisir un dossier de sauvegarde";
  $("#bkReprendre").hidden = !(bk.handle && !bk.ok);
  $("#impDossier").hidden = !FS_OK;
  rendreBandeau();
}
$("#bkLier").addEventListener("click", () => { $("#menuData").open = false; lierDossier(); });
$("#bkReprendre").addEventListener("click", () => { $("#menuData").open = false; reprendreBk(); });

/* ================= Bandeaux d'information ================= */
function rendreBandeau(){
  const box = $("#bandeau"); if (!box) return;
  const h = [];
  if (modePartage){
    /* site public : pas de bandeau, les options du carnet perso sont dans le menu « Données » */
  } else {
    if (PARTAGE && Array.isArray(PARTAGE.cabanes)) h.push(`<div class="bnd"><span>Tu es dans ton carnet personnel. Ce fichier contient aussi ${PARTAGE.par ? "les cabanes partagées par " + esc(PARTAGE.par) : "un carnet partagé"}.</span><button class="linkbtn" type="button" data-bnd="revoir">Y revenir</button></div>`);
    if (bk.handle && !bk.ok) h.push(`<div class="bnd warn"><span>Sauvegarde automatique en pause : le navigateur demande ton accord à chaque ouverture.</span><button class="btn ghost sm" type="button" data-bnd="reprendre">Reprendre</button></div>`);
    else if (!bk.ok){
      const last = +lsGet(KEY_BK) || 0, perso = cabanes.filter(c=>!c.exemple).length;
      if (perso >= 3 && Date.now() - last > 14*864e5)
        h.push(`<div class="bnd warn"><span>${last ? `Dernière sauvegarde il y a ${Math.floor((Date.now()-last)/864e5)} jours.` : "Tes cabanes ne sont pas encore sauvegardées en dehors du navigateur."}</span>
          ${FS_OK ? `<button class="btn ghost sm" type="button" data-bnd="lier">Activer la sauvegarde auto</button>` : `<button class="btn ghost sm" type="button" data-bnd="telecharger">Télécharger une sauvegarde</button>`}</div>`);
    }
  }
  box.innerHTML = h.join("");
}
$("#bandeau").addEventListener("click", e => {
  const b = e.target.closest("[data-bnd]"); if (!b) return;
  const a = b.dataset.bnd;
  if (a === "importer") importerPartage();
  else if (a === "mon"){ ssSet(SS_MON, "1"); location.reload(); }
  else if (a === "revoir"){ ssSet(SS_MON, null); location.reload(); }
  else if (a === "reprendre") reprendreBk();
  else if (a === "lier") lierDossier();
  else if (a === "telecharger") exporterJSON(false);
});

/* ================= Partage ================= */
let partageCible = null, partagePublier = false;
function ouvrirPartage(quoi, cid, publier){
  if (modePartage) return;
  $("#menuData").open = false;
  partagePublier = !!publier;
  $("#mpTitre").textContent = publier ? "Préparer la version en ligne" : "Partager";
  $("#mpAide").innerHTML = publier
    ? "Tu obtiens le fichier <b>index.html</b> de ton site public, avec tes cabanes dedans. Dépose-le chez ton hébergeur (GitHub Pages par exemple) à la place de l'ancien. Tes notes privées et le « avec qui » de tes sorties ne sont pas inclus."
    : "Tu obtiens un fichier .html à envoyer par WhatsApp, mail ou Drive. On l'ouvre dans un navigateur : la carte s'affiche avec tes cabanes. « Avec qui » n'est jamais partagé.";
  $("#mpCreer").textContent = publier ? "Créer index.html" : "Créer le fichier";
  $("#mpSite").hidden = !publier; $("#mpSiteWarn").hidden = true;
  $("#mpContact").value = SITE.contact || "";
  ["discord","instagram","youtube"].forEach(k => $("#mp-" + k).value = SITE.liens[k] || "");
  $("#mpPhotos").checked = true; $("#mpPerso").checked = true; $("#mpComs").checked = true; $("#mpPrive").checked = false;
  partageCible = cid ? cabanes.find(x=>x.id===cid) : null;
  $("#mpUneWrap").hidden = !partageCible;
  if (partageCible) $("#mpUneLbl").textContent = `Cette cabane : ${partageCible.nom}`;
  $("#mpNbF").textContent = filtrees().length; $("#mpNbT").textContent = cabanes.filter(c => !c.exemple).length || cabanes.length;
  (quoi === "une" && partageCible ? $("#mpUne") : $("#mpTout")).checked = true;
  $("#mpNom").value = lsGet(KEY_NOM) || SITE.auteur || "";
  majPartage();
  $("#modalPartage").hidden = false; setTimeout(() => $("#mpNom").focus(), 30);
}
function listePartage(){
  const q = document.querySelector("input[name=mpQuoi]:checked")?.value;
  return q === "une" && partageCible ? [partageCible] : q === "filtre" ? filtrees() : cabanes;
}
function majPartage(){
  const l = listePartage(), taille = l.reduce((a,c) => a + c.photos.reduce((s,id) => s + (photosDB.get(id)?.blob.size || 0), 0), 0);
  $("#mpTaille").textContent = taille ? `(fichier d'environ ${fmtTaille(taille*1.37 + 300e3)})` : "(aucune photo)";
  $("#mpTexte").hidden = document.querySelector("input[name=mpQuoi]:checked")?.value !== "une";
  $("#mpAfaireWrap").hidden = document.querySelector("input[name=mpQuoi]:checked")?.value === "une";
}
document.querySelectorAll("input[name=mpQuoi]").forEach(r => r.addEventListener("change", majPartage));
const fermerPartage = () => { $("#modalPartage").hidden = true; };
$("#mpAnnuler").addEventListener("click", fermerPartage);
$("#modalPartage").addEventListener("click", e => { if (e.target.id === "modalPartage") fermerPartage(); });
function ficheTexte(c){
  const s = score(c);
  return [
    `${c.nom} (${c.type}${c.alt!=null?", "+fmtAlt(c.alt):""})`,
    c.massif ? `Massif : ${c.massif}` : "",
    acces(c) ? `Accès : ${c.depart ? c.depart + " · " : ""}${acces(c)}` : "",
    [aFeu(c)?c.chauffage:"", c.bois!=="Inconnu"?"Bois : "+c.bois.toLowerCase():"", c.eau!=="Inconnu"?"Eau : "+c.eau.toLowerCase():"", c.places?c.places+" places":""].filter(Boolean).join(" · "),
    ressenti(c) ? `Ma note : ${fr1(ressenti(c))}/5` : "",
    s ? `Note par critères : ${fr1(s)}/5` : "",
    c.berger ? "Occupée l'été par un berger" : "",
    c.mot ? `Le mot : ${c.mot}` : "",
    `GPS : ${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`,
    `Carte : https://www.openstreetmap.org/?mlat=${c.lat.toFixed(5)}&mlon=${c.lng.toFixed(5)}#map=15/${c.lat.toFixed(5)}/${c.lng.toFixed(5)}`,
    c.lien ? `Fiche : ${c.lien}` : ""
  ].filter(Boolean).join("\n");
}
$("#mpTexte").addEventListener("click", async () => { if (!partageCible) return; toast(await copier(ficheTexte(partageCible)) ? "Fiche copiée : colle-la dans ton message" : "Copie impossible dans ce navigateur"); });
$("#mpCreer").addEventListener("click", async () => {
  let l = listePartage(); if (l.some(c => !c.exemple)) l = l.filter(c => !c.exemple);   /* les fiches d'exemple ne sont jamais partagées */
  if (!$("#mpAfaire").checked && l.length > 1) l = l.filter(c => c.statut !== "afaire");
  if (!l.length){ toast("Aucune cabane à partager"); return; }
  const nom = $("#mpNom").value.trim(); lsSet(KEY_NOM, nom);
  let site = null;
  if (partagePublier){
    const contact = $("#mpContact").value.trim(), telephone = SITE.hebergeur.telephone || "", w = $("#mpSiteWarn");
    if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)){ w.textContent = "Cette adresse e-mail ne semble pas valide."; w.hidden = false; $("#mpContact").focus(); return; }
    if (!contact && w.hidden){
      w.textContent = "Sans adresse de contact, le formulaire « Participer » ne pourra rien t'envoyer. Clique encore sur « Créer index.html » pour continuer quand même.";
      w.hidden = false; return;
    }
    const liens = {}; ["discord","instagram","youtube"].forEach(k => { const v = $("#mp-" + k).value.trim(); if (v) liens[k] = v; SITE.liens[k] = v || SITE.liens[k]; });
    site = {contact, telephone, auteur: nom, liens};
    lsSet(KEY_SITE, JSON.stringify({contact, liens}));
    if (contact) SITE.contact = contact;
  }
  const avecPh = $("#mpPhotos").checked, perso = $("#mpPerso").checked, coms = $("#mpComs").checked, prive = $("#mpPrive").checked;
  const btn = $("#mpCreer"); btn.disabled = true; btn.textContent = "Préparation…";
  try {
    const cabs = l.map(c => { const x = JSON.parse(JSON.stringify(c)); delete x.exemple; delete x.envie;
      x.visites = x.visites.map(v => { const w = {...v}; delete w.avec; if (!coms) delete w.com; return w; });   /* « avec qui » n'est jamais partagé */
      if (!prive) x.notes = "";
      if (!perso){ x.visites = []; x.crit = {}; x.coeur = false; delete x.ressenti; delete x.note; }
      if (!avecPh) x.photos = []; return x; });
    const photos = [];
    if (avecPh) for (const c of cabs){
      if (!perso) c.photos = c.photos.filter(id => !photosDB.get(id)?.visiteId);
      for (const id of c.photos){ const p = photosDB.get(id); if (p) photos.push({id, cabaneId:c.id, visiteId:perso?p.visiteId:null, date:p.date, legende:p.legende, auteur:p.auteur||"", data: await blobVersDataURL(p.blob)}); }
    }
    const json = JSON.stringify({version:3, par:nom, date:new Date().toISOString(), site, culture: culturesAjoutees(), cabanes:cabs, photos}).replace(/</g, "\\u003c");
    const html = SOURCE.replace(RE_DONNEES, (m, a, b) => a + json + b);
    const fichier = partagePublier ? "index.html" : l.length === 1 ? `cabane-${slug(l[0].nom)}.html` : `le-bon-toit${nom?"-"+slug(nom):""}.html`;
    telecharger(fichier, html, "text/html");
    fermerPartage(); toast(partagePublier ? "index.html créé : dépose-le chez ton hébergeur pour mettre le site à jour" : "Fichier créé : envoie-le à tes amis, ils l'ouvrent dans leur navigateur", 5500);
  } catch(e){ toast("La création du fichier a échoué."); }
  btn.disabled = false; btn.textContent = partagePublier ? "Créer index.html" : "Créer le fichier";
});
$("#btnPartagerTout").addEventListener("click", () => ouvrirPartage("tout"));
$("#btnPublier").addEventListener("click", () => ouvrirPartage("tout", null, true));
$("#btnImporterPartage").addEventListener("click", () => { $("#menuData").open = false; importerPartage(); });
$("#btnMonCarnet").addEventListener("click", () => { ssSet(SS_MON, "1"); location.reload(); });

async function importerPartage(){
  const local = chargerLocal() || [];
  const de = PARTAGE.par || "un ami";
  const ajout = new Set(); let doublons = 0;
  for (const s of PARTAGE.cabanes){
    const c = migrer(JSON.parse(JSON.stringify(s)));
    if (local.some(x => x.id === c.id || (Math.abs(x.lat-c.lat) < 0.0004 && Math.abs(x.lng-c.lng) < 0.0005))){ doublons++; continue; }
    const sc = ressenti(c) || score(c);
    c.notes = `Partagée par ${de}${sc ? ` (sa note : ${fr1(sc)}/5)` : ""}${c.notes ? "\n" + c.notes : ""}`;
    c.statut = "afaire"; c.visites = []; c.crit = {}; c.coeur = false; c.envie = 0; delete c.ressenti; delete c.note; c.partageePar = de; c.cree = Date.now();
    local.push(c); ajout.add(c.id);
  }
  try {
    for (const p of photosDB.values()) if (ajout.has(p.cabaneId)) await idb.put("photos", {...p, visiteId:null});
    localStorage.setItem(KEY, JSON.stringify(local));
  } catch(e){ toast("Import impossible : espace de stockage insuffisant ?"); return; }
  ssSet(SS_MON, "1");
  ssSet(SS_MSG, `${ajout.size} cabane${ajout.size>1?"s":""} ajoutée${ajout.size>1?"s":""} à ton carnet, en « à faire »${doublons?` · ${doublons} déjà présente${doublons>1?"s":""}`:""}`);
  location.reload();
}

/* ================= Export / import ================= */
async function exporterJSON(avecPhotos){
  $("#menuData").open = false;
  let photos = photosMeta();
  if (avecPhotos){ toast("Préparation de la sauvegarde…", 8000); photos = []; for (const p of photosDB.values()) photos.push({id:p.id, cabaneId:p.cabaneId, visiteId:p.visiteId, date:p.date, legende:p.legende, auteur:p.auteur||"", data: await blobVersDataURL(p.blob)}); }
  telecharger(`carnet-cabanes-${auj()}${avecPhotos?"-complet":""}.json`, JSON.stringify({version:3, exporte:new Date().toISOString(), cabanes, photos}, null, 1), "application/json");
  lsSet(KEY_BK, String(Date.now())); majBk();
  toast(avecPhotos ? "Sauvegarde complète téléchargée" : "Sauvegarde téléchargée (sans photos)");
}
$("#expJson").addEventListener("click", () => exporterJSON(false));
$("#expJsonFull").addEventListener("click", () => exporterJSON(true));
$("#expGpx").addEventListener("click", () => {
  const wpts = cabanes.filter(c=>c.lat!=null).map(c => {
    const s = noteAff(c);
    const desc = [c.type, P(c.statut==="afaire"?"À faire":"Faite", ""), s?fr1(s)+"/5":"", acces(c), c.chauffage!=="Inconnu"?c.chauffage:"", c.bois!=="Inconnu"?c.bois:"", c.eau!=="Inconnu"?c.eau:"", c.mot, P(c.notes,"")].filter(Boolean).join(" · ");
    return `  <wpt lat="${c.lat}" lon="${c.lng}">${c.alt!=null?`<ele>${c.alt}</ele>`:""}<name>${esc(c.nom)}</name><desc>${esc(desc)}</desc><sym>Lodge</sym></wpt>`;
  }).join("\n");
  const trks = cabanes.filter(c=>c.trace && c.trace.length > 1).map(c =>
    `  <trk><name>${esc("Accès " + c.nom)}</name><trkseg>${c.trace.map(p => `<trkpt lat="${p[0]}" lon="${p[1]}">${p[2]!=null?`<ele>${p[2]}</ele>`:""}</trkpt>`).join("")}</trkseg></trk>`).join("\n");
  telecharger(`${modePartage?"cabanes-d-en-haut":"carnet-cabanes"}-${auj()}.gpx`, `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Le Bon Toit" xmlns="http://www.topografix.com/GPX/1/1">\n${wpts}\n${trks}\n</gpx>\n`, "application/gpx+xml");
  $("#menuData").open = false; toast("Fichier GPX téléchargé");
});
async function fusionner(liste, photos, lirePhoto){
  let n = 0, np = 0;
  for (let c of liste){ if (!c || !c.nom || c.lat == null) continue; c = migrer({...c, id:c.id || "c"+uid()});
    const i = cabanes.findIndex(x=>x.id===c.id); if (i>=0) cabanes[i] = c; else cabanes.push(c); n++; }
  for (const m of (photos||[])){
    if (photosDB.has(m.id)) continue;
    try { const blob = await lirePhoto(m); if (!blob) continue; const thumb = await redim(blob, 320, .7, true);
      await enregistrerPhoto({id:m.id, cabaneId:m.cabaneId, visiteId:m.visiteId||null, date:m.date||"", legende:m.legende||"", auteur:m.auteur||"", blob, thumb}); np++; } catch(e){}
  }
  sauver(); syncFiltresUI(); rendre();
  toast(`${n} cabane${n>1?"s":""} restaurée${n>1?"s":""}${np?` · ${np} photo${np>1?"s":""}`:""}`);
}
$("#impJson").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; $("#menuData").open = false;
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    const liste = Array.isArray(d) ? d : d.cabanes; if (!Array.isArray(liste)) throw 0;
    await fusionner(liste, d.photos, async m => m.data ? dataURLVersBlob(m.data) : null);
  } catch(err){ toast("Ce fichier n'est pas une sauvegarde du carnet"); }
});
$("#impDossier").addEventListener("click", async () => {
  $("#menuData").open = false;
  try {
    const h = await window.showDirectoryPicker({id:"carnet-cabanes", mode:"read"});
    const d = JSON.parse(await (await (await h.getFileHandle("carnet-cabanes.json")).getFile()).text());
    let dir = null; try { dir = await h.getDirectoryHandle("photos"); } catch(e){}
    await fusionner(d.cabanes || [], d.photos, async m => dir ? await (await dir.getFileHandle(m.id + ".jpg")).getFile() : null);
  } catch(e){ if (e && e.name !== "AbortError") toast("Ce dossier ne contient pas de sauvegarde du carnet (carnet-cabanes.json)."); }
});

/* ================= Divers ================= */
document.addEventListener("click", e => { const m = $("#menuData"); if (m.open && !m.contains(e.target)) m.open = false; });
document.addEventListener("keydown", e => {
  if (!$("#lb").hidden){ if (e.key === "Escape") fermerLightbox(); else if (e.key === "ArrowLeft"){ lbIdx--; majLightbox(); } else if (e.key === "ArrowRight"){ lbIdx++; majLightbox(); } return; }
  if (e.key !== "Escape") return;
  if (placementProp) finPlacementProp(null);
  else if (!$("#modal3d").hidden) fermer3D();
  else if (!$("#modalBienvenue").hidden){ lsSet(KEY_BV,"1"); $("#modalBienvenue").hidden = true; }
  else if (!$("#modalPartage").hidden) fermerPartage();
  else if (vueCourante === "fiche") fermerFiche(); else if (vueCourante === "retour") annulerRetour();
  else if (vueCourante === "itin"){ montrerVue("detail"); rendreDetail(); } else if (vueCourante === "detail") montrerVue("liste");
});
document.querySelector("label[for=impJson]").addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " "){ e.preventDefault(); $("#impJson").click(); } });

/* ================= Démarrage ================= */
/* ================= Coin culture et info du jour ================= */
const VERSION = "1.4 · décembre 2026";
const jourNum = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
/* Un texte différent chaque jour, dans un ordre mélangé (pas tous les textes d'un même thème à la suite) */
const pgcd = (a, b) => b ? pgcd(b, a % b) : a;
const articleDuJour = () => { const n = CULTURE.length, pas = [37, 41, 43, 47, 53, 59].find(k => pgcd(k, n) === 1) || 1;
  return CULTURE[(((jourNum() * pas) % n) + n) % n]; };
const iconeTheme = t => (THEMES[t] || ["", "i-livre"])[1];
const nomTheme = t => (THEMES[t] || [t])[0];
/* « Le saviez-vous ? » : replié au départ, s'ouvre au clic, se déplace où on veut sur la carte */
let ijOuvert = false, ijGlisse = false;
const KEY_IJPOS = "le-bon-toit-info-position";
let posIJ = null; try { posIJ = JSON.parse(lsGet(KEY_IJPOS)); } catch(e){}
function placerIJ(){
  const el = $("#infoJourBox").firstElementChild, w = $("#mapWrap"); if (!el || !w.clientWidth) return;
  const def = innerWidth <= 760 ? {x:12, y:12} : {x:14, y:66};
  const p = posIJ || def, maxX = w.clientWidth - el.offsetWidth - 8, maxY = w.clientHeight - el.offsetHeight - 30;   /* garde libre la ligne des crédits de la carte */
  el.style.left = Math.max(8, Math.min(p.x, maxX)) + "px"; el.style.top = Math.max(8, Math.min(p.y, maxY)) + "px";
}
function deplacable(el){
  el.addEventListener("pointerdown", e => {
    if (e.button !== 0 || (e.target.closest("button, a") && !e.target.closest(".info-pill"))) return;
    const w = $("#mapWrap").getBoundingClientRect(), r = el.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
    let bouge = false;
    const move = ev => {
      if (!bouge && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      if (!bouge){ bouge = true; el.classList.add("drag"); try { el.setPointerCapture(e.pointerId); } catch(_){} }
      posIJ = {x: r.left - w.left + ev.clientX - x0, y: r.top - w.top + ev.clientY - y0}; placerIJ();
    };
    const fin = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", fin); removeEventListener("pointercancel", fin);
      el.classList.remove("drag");
      if (bouge){ ijGlisse = true; setTimeout(() => ijGlisse = false, 50); posIJ = {x: parseFloat(el.style.left), y: parseFloat(el.style.top)}; lsSet(KEY_IJPOS, JSON.stringify(posIJ)); } };
    addEventListener("pointermove", move); addEventListener("pointerup", fin); addEventListener("pointercancel", fin);
  });
}
function rendreInfoJour(){
  const a = articleDuJour(), box = $("#infoJourBox");
  box.innerHTML = !ijOuvert
    ? `<button class="info-pill" type="button" id="ijOuvrir" title="Info du jour · glisse pour déplacer"><svg width="16" height="16" aria-hidden="true"><use href="#i-livre"/></svg><b>Le saviez-vous ?</b></button>`
    : `<article class="info-jour" aria-labelledby="ijTitre" title="Glisse pour déplacer"><div class="k"><svg width="16" height="16" aria-hidden="true"><use href="#${iconeTheme(a.theme)}"/></svg>Le saviez-vous ?</div>
        <button class="x" type="button" id="ijFermer" aria-label="Replier l'info du jour"><svg aria-hidden="true"><use href="#i-x"/></svg></button>
        <h3 id="ijTitre">${esc(a.titre)}</h3><p>${esc(a.court)}</p><button class="linkbtn" type="button" id="ijLire">Lire la suite dans le coin culture</button></article>`;
  deplacable(box.firstElementChild); placerIJ();
  const f = $("#ijFermer"), o = $("#ijOuvrir"), l = $("#ijLire");
  if (f) f.onclick = () => { ijOuvert = false; rendreInfoJour(); $("#ijOuvrir").focus(); };
  if (o) o.onclick = () => { if (ijGlisse) return; ijOuvert = true; rendreInfoJour(); };
  if (l) l.onclick = () => { cuTheme = ""; allerPage("culture"); };
}
addEventListener("resize", () => placerIJ());
let cuTheme = "";
function rendreCulture(){
  const a = articleDuJour();
  const jour = new Date().toLocaleDateString("fr-FR", {weekday:"long", day:"numeric", month:"long"});
  $("#cuJour").innerHTML = `<div class="fig" aria-hidden="true"><svg><use href="#${iconeTheme(a.theme)}"/></svg></div>
    <div class="txt"><div class="k"><b>L'info du jour</b><span>${esc(nomTheme(a.theme))} · ${esc(jour)}</span></div><h3>${esc(a.titre)}</h3><p>${esc(a.texte)}</p></div>`;
  $("#cuThemes").innerHTML = `<button type="button" class="chip${cuTheme?"":" on"}" data-cut="" aria-pressed="${!cuTheme}">Tout</button>` +
    Object.entries(THEMES).map(([k,[l]]) => `<button type="button" class="chip${cuTheme===k?" on":""}" data-cut="${k}" aria-pressed="${cuTheme===k}">${esc(l)}</button>`).join("");
  $("#cuListe").innerHTML = CULTURE.filter(x => !cuTheme || x.theme === cuTheme).map(x => `
    <article class="art${x.id===a.id?" jour":""}"><span class="k"><svg aria-hidden="true"><use href="#${iconeTheme(x.theme)}"/></svg>${esc(nomTheme(x.theme))}${x.id===a.id?" · info du jour":""}${x.auteur?" · proposé par " + esc(x.auteur):""}</span>
      <h3>${esc(x.titre)}</h3><p>${esc(x.court)}</p>
      <details><summary>Lire la suite</summary><p>${esc(x.texte)}</p></details></article>`).join("");
}
$("#cuProposer").addEventListener("click", () => proposerTexte());
$("#cuThemes").addEventListener("click", e => { const b = e.target.closest("[data-cut]"); if (!b) return; cuTheme = b.dataset.cut; rendreCulture(); });

/* ================= Participer : 4 types de contribution ================= */
let partMode = "prop", propPos = null, placementProp = false;
const PART = {
  prop:    {envoi:"Envoyer la proposition", texte:"Pourquoi elle mérite sa place *", ph:"Ce qui rend cette cabane chouette : le cadre, la cheminée, la vue au réveil…", passage:"Ton passage", date:true, etat:true, photos:true},
  sig:     {envoi:"Envoyer le signalement", texte:"Un mot pour les suivants", ph:"Ex. Plus de bois sec à l'intérieur, en monter un peu. Neige à partir de 1 900 m.", passage:"Ton passage", date:true, etat:true, photos:true},
  avis:    {envoi:"Envoyer mon message", texte:"Ton avis *", ph:"Ce que tu as aimé ou moins aimé, ce qu'il faut savoir avant d'y aller…", passage:"Ton passage", date:true, etat:false, photos:true},
  culture: {envoi:"Proposer mon texte", texte:"Ton texte *", ph:"Une histoire, une légende, une bête ou une fleur de la montagne, une bonne pratique… Quelques phrases suffisent.", passage:"Le texte", date:false, etat:false, photos:false}
};
$("#c-theme").innerHTML = Object.entries(THEMES).map(([k,[l]]) => `<option value="${k}">${esc(l)}</option>`).join("");
const typeAvis = () => (document.querySelector("input[name=a-type]:checked")||{}).value || "avis";
function rendrePart(){
  const m = partMode, d = PART[m];
  document.querySelectorAll(".tabs2 [data-pm]").forEach(b => b.setAttribute("aria-selected", b.dataset.pm === m));
  $("#partProp").hidden = m !== "prop"; $("#partCab").hidden = !(m === "sig" || m === "avis");
  $("#partSig").hidden = m !== "sig"; $("#partAvis").hidden = m !== "avis"; $("#partCulture").hidden = m !== "culture";
  const enLigne = !!(d.photos && compte.moi && compte.photos);   // connecté et stockage ouvert : les photos partent avec le message
  $("#x-dateWrap").hidden = !d.date; $("#x-etatWrap").hidden = !d.etat; $("#x-photosHint").hidden = !d.photos || enLigne; $("#x-photosEnLigne").hidden = !enLigne;
  $("#x-passage-lgd").textContent = d.passage;
  const corr = m === "avis" && typeAvis() === "correction";
  $("#a-noteWrap").hidden = corr; $("#a-recoWrap").hidden = corr; $("#a-quoiWrap").hidden = !corr;
  $("#x-texte-lbl").textContent = corr ? "La bonne information *" : d.texte;
  $("#x-texte").placeholder = corr ? "Ex. La source est tarie depuis 2025 ; il y a en fait 8 places ; le départ se fait plutôt depuis…" : d.ph;
  $("#partEnvoyer").textContent = d.envoi;
  $("#p-pos").textContent = propPos ? `${propPos[0].toFixed(5)}, ${propPos[1].toFixed(5)}` : "Pas encore placé";
  $("#p-placer").textContent = propPos ? "Déplacer sur la carte" : "Placer sur la carte";
  $("#nomsCabanes").innerHTML = cabanes.filter(c => !c.exemple).map(c => `<option value="${esc(c.nom)}">`).join("");
  if (!$("#x-pseudo").value) $("#x-pseudo").value = profil.pseudo || lsGet(KEY_PSEUDO) || "";
  const mo = $("#partMode");
  if (SITE.formulaire) mo.textContent = "Ton message part directement, sans ouvrir ta messagerie.";
  else if (SITE.contact) mo.textContent = "Ta messagerie va s'ouvrir avec le message prêt : il ne restera qu'à l'envoyer.";
  else mo.textContent = modePartage ? "L'envoi n'est pas encore disponible : le site n'a pas d'adresse de contact." : "Pour recevoir les messages, indique ton adresse de contact dans « Données », puis « Préparer la version en ligne ».";
  mo.classList.toggle("warn", !SITE.formulaire && !SITE.contact);
  $("#partCommu").innerHTML = `<h3>La communauté</h3><p class="hint" style="margin-bottom:10px">Pour discuter, poser une question ou organiser une sortie.</p>${contactsHtml()}`;
}
function changerPart(mode){ partMode = PART[mode] ? mode : "prop"; $("#partErr").hidden = true; $("#partOk").hidden = true; rendrePart(); }
$(".tabs2").addEventListener("click", e => { const b = e.target.closest("[data-pm]"); if (b) changerPart(b.dataset.pm); });
$(".tabs2").addEventListener("keydown", e => {
  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
  e.preventDefault(); const ks = Object.keys(PART), i = ks.indexOf(partMode), n = ks[(i + (e.key === "ArrowRight" ? 1 : ks.length - 1)) % ks.length];
  changerPart(n); $(`.tabs2 [data-pm="${n}"]`).focus();
});
document.querySelectorAll("input[name=a-type]").forEach(r => r.addEventListener("change", rendrePart));
function signalerEtat(c){ allerPage("participer"); changerPart("sig"); $("#s-cab").value = c.nom; $("#x-date").focus(); }
function donnerAvis(c){ allerPage("participer"); changerPart("avis"); $("#s-cab").value = c.nom; $("#x-texte").focus(); }
function proposerTexte(){ allerPage("participer"); changerPart("culture"); $("#c-titre").focus(); }
$("#p-placer").addEventListener("click", () => {
  allerPage("carte"); placementProp = true;
  setBanniere("Clique sur la carte à l'emplacement de la cabane", true);
  if (propPos) map.panTo(propPos);
});
function finPlacementProp(ll){
  placementProp = false; setBanniere("");
  if (ll) propPos = ll;
  allerPage("participer"); rendrePart();
  if (ll) toast("Emplacement enregistré");
}
const valeurs = sel => [...document.querySelectorAll(sel)].filter(i => i.checked).map(i => i.value);
async function envoyerPart(e){
  e.preventDefault();
  const m = partMode, err = $("#partErr"), val = id => $(id).value.trim();
  const pseudo = val("#x-pseudo"), texte = val("#x-texte"), date = PART[m].date ? val("#x-date") : "";
  const etat = PART[m].etat ? ((document.querySelector("input[name=x-etat]:checked")||{}).value || "") : "";
  const corr = m === "avis" && typeAvis() === "correction", note = (document.querySelector("input[name=a-note]:checked")||{}).value || "";
  const reco = (document.querySelector("input[name=a-reco]:checked")||{}).value || "";
  const manque = t => { err.textContent = t; err.hidden = false; err.scrollIntoView({block:"nearest"}); };
  if (m === "prop" && !val("#p-nom")) return manque("Indique le nom de la cabane.");
  if (m === "prop" && !propPos && !val("#p-lien")) return manque("Place la cabane sur la carte, ou colle un lien ou des coordonnées.");
  if ((m === "sig" || m === "avis") && !val("#s-cab")) return manque("Indique de quelle cabane il s'agit.");
  if (m === "sig" && !etat && !texte && !valeurs("#s-pb input").length) return manque("Indique au moins l'état constaté, un problème ou un mot.");
  if (m === "culture" && !val("#c-titre")) return manque("Donne un titre à ton texte.");
  if ((m === "prop" || m === "avis" || m === "culture") && !texte) return manque(corr ? "Indique la bonne information." : m === "prop" ? "Dis en quelques mots pourquoi elle mérite sa place." : "Écris ton texte.");
  if (!pseudo) return manque("Indique ton prénom ou un pseudo.");
  if (!$("#x-ok").checked) return manque("Coche la case d'accord pour envoyer.");
  err.hidden = true; lsSet(KEY_PSEUDO, pseudo);
  const fmtPos = q => `${q[0].toFixed(5)}, ${q[1].toFixed(5)} (https://www.openstreetmap.org/?mlat=${q[0].toFixed(5)}&mlon=${q[1].toFixed(5)}#map=16/${q[0].toFixed(5)}/${q[1].toFixed(5)})`;
  const L_ = {
    prop: [`Proposition de cabane pour ${SITE.nom}`, "", `Nom : ${val("#p-nom")}`, val("#p-massif") ? `Massif : ${val("#p-massif")}` : "", val("#p-alt") ? `Altitude : ${val("#p-alt")} m` : "",
      propPos ? `Position : ${fmtPos(propPos)}` : "", val("#p-lien") ? `Lien ou coordonnées : ${val("#p-lien")}` : "",
      `Type : ${(document.querySelector("input[name=p-type]:checked")||{}).value || ""}`,
      valeurs("#p-equip input").length ? `Sur place : ${valeurs("#p-equip input").join(", ")}` : "", val("#p-places") ? `Places : ${val("#p-places")}` : "",
      val("#p-ouverture") ? `Ouverture : ${OUVERTURE[val("#p-ouverture")]?.[1] || val("#p-ouverture")}` : "", valeurs("#p-saisons input").length ? `Saisons : ${valeurs("#p-saisons input").join(", ")}` : ""],
    sig: [`Signalement d'état pour ${SITE.nom}`, "", `Cabane : ${val("#s-cab")}`, valeurs("#s-pb input").length ? `Remarqué : ${valeurs("#s-pb input").join(", ")}` : ""],
    avis: corr ? [`Correction de fiche pour ${SITE.nom}`, "", `Cabane : ${val("#s-cab")}`, valeurs("#a-quoi input").length ? `À corriger : ${valeurs("#a-quoi input").join(", ")}` : ""]
               : [`Avis sur une cabane pour ${SITE.nom}`, "", `Cabane : ${val("#s-cab")}`, note ? `Note : ${note}/5` : "", reco ? `Je recommande : ${reco}` : ""],
    culture: [`Texte proposé pour le coin culture de ${SITE.nom}`, "", `Thème : ${nomTheme(val("#c-theme"))}`, `Titre : ${val("#c-titre")}`, val("#c-source") ? `Source : ${val("#c-source")}` : ""]
  };
  const lignes = L_[m];
  const titreTexte = {prop:"Pourquoi elle mérite sa place", sig:"Un mot pour les suivants", avis: corr ? "La bonne information" : "Avis", culture:"Texte"}[m];
  lignes.push(date ? `Date de passage : ${date.split("-").reverse().join("/")}` : "", etat ? `État constaté : ${etat}` : "", texte ? `\n${titreTexte} :\n${texte}` : "",
    "", `De : ${pseudo}${val("#x-mail") ? " <" + val("#x-mail") + ">" : ""}`, "Accord de publication après relecture : oui",
    PART[m].photos ? "Photos : jointes à ce message, le cas échéant (photos personnelles)." : "");
  let message = lignes.filter(x => x !== "").join("\n").replace(/\n{3,}/g, "\n\n");
  const objet = {prop:"Proposition", sig:"Signalement", avis: corr ? "Correction" : "Avis", culture:"Coin culture"}[m];
  const sur = m === "prop" ? val("#p-nom") : m === "culture" ? val("#c-titre") : val("#s-cab");
  const sujet = `[${SITE.nom}] ${objet} : ${sur}`;
  /* code de lecture : permet à l'auteur de vérifier puis publier la contribution en un clic (page « À relire ») */
  const cabSel = cabanes.find(x => x.nom === val("#s-cab"));
  const payload = {v:1, t: corr ? "corr" : m, pseudo, date, etat, texte, envoye: new Date().toISOString()};
  if (m === "sig" || m === "avis"){ payload.cab = val("#s-cab"); payload.cabId = cabSel ? cabSel.id : ""; }
  if (m === "sig") payload.pb = valeurs("#s-pb input");
  if (m === "avis"){ if (corr) payload.quoi = valeurs("#a-quoi input"); else { payload.note = +note || 0; payload.reco = reco === "oui" ? true : reco === "non" ? false : null; } }
  if (m === "prop") payload.prop = {nom: val("#p-nom"), massif: val("#p-massif"), alt: +val("#p-alt") || null, lat: propPos ? propPos[0] : null, lng: propPos ? propPos[1] : null,
    lien: val("#p-lien"), type: (document.querySelector("input[name=p-type]:checked")||{}).value || "", equip: valeurs("#p-equip input"), places: +val("#p-places") || null,
    ouverture: val("#p-ouverture"), saisons: valeurs("#p-saisons input")};
  if (m === "culture") payload.culture = {theme: val("#c-theme"), titre: val("#c-titre"), source: val("#c-source")};
  message += `\n\n— Code de lecture pour ${SITE.nom} (ne pas modifier) —\nLBT1:${btoa(unescape(encodeURIComponent(JSON.stringify(payload))))}:LBT`;
  const hist = () => ajouterHist({t: payload.t, sur, date: auj()});
  const ok = t => { $("#partOk").textContent = t; $("#partOk").hidden = false; $("#partOk").scrollIntoView({block:"nearest"}); };
  if (compte.moi){   /* connecté : la contribution part directement, relue avant publication */
    const b = $("#partEnvoyer"); b.disabled = true;
    const r = await api("/api/contributions", {method:"POST", body: JSON.stringify(payload)}).catch(() => ({ok:false, d:{}}));
    if (!r.ok){ b.disabled = false; return manque(r.d.erreur || "L'envoi a échoué. Vérifie ta connexion et réessaie."); }
    let photosOk = 0, photosKo = 0;
    const fichiers = PART[m].photos && compte.photos ? [...($("#x-photos").files || [])].slice(0, 4) : [];
    for (let i = 0; i < fichiers.length; i++){
      ok(`Envoi des photos… ${i + 1} sur ${fichiers.length}`);
      try {
        const blob = await reduirePhoto(fichiers[i]);
        const rp = await fetch(`/api/contributions/${r.d.id}/photos`, {method: "POST", credentials: "same-origin", headers: {"Content-Type": "image/jpeg"}, body: blob});
        rp.ok ? photosOk++ : photosKo++;
      } catch(e){ photosKo++; }
    }
    b.disabled = false;
    ok(`Merci ! Ta contribution est arrivée${photosOk ? ` avec ${photosOk} photo${photosOk > 1 ? "s" : ""}` : ""}. Elle sera relue avant d'apparaître sur le site.${photosKo ? ` ${photosKo} photo${photosKo > 1 ? "s n'ont" : " n'a"} pas pu partir (format ou taille).` : ""}`); hist();
    $("#x-photosApercu").innerHTML = "";
    $("#formPart").reset(); propPos = null; $("#x-pseudo").value = pseudo; rendrePart(); $("#partOk").hidden = false; return;
  }
  if (SITE.formulaire){
    const b = $("#partEnvoyer"); b.disabled = true;
    try {
      const r = await fetch(SITE.formulaire, {method:"POST", headers:{"Content-Type":"application/json", "Accept":"application/json"},
        body: JSON.stringify({_subject:sujet, sujet, message, pseudo, email:val("#x-mail")})});
      if (!r.ok) throw new Error(r.status);
      ok("Merci ! Ta contribution est bien arrivée. Elle sera relue avant d'apparaître sur le site."); hist();
      $("#formPart").reset(); propPos = null; $("#x-pseudo").value = pseudo; rendrePart();
    } catch(_){ manque("L'envoi a échoué. Vérifie ta connexion et réessaie."); }
    b.disabled = false; return;
  }
  if (!SITE.contact) return manque(modePartage ? "L'envoi n'est pas encore disponible sur ce site." : "Indique ton adresse de contact dans « Données », puis « Préparer la version en ligne ».");
  location.href = `mailto:${encodeURIComponent(SITE.contact).replace(/%40/g,"@")}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(message)}`;
  ok(`Ta messagerie s'est ouverte avec le message prêt. Il ne reste qu'à l'envoyer${PART[m].photos ? ", en y joignant tes photos si tu en as" : ""}. Merci !`); hist();
  const mail = val("#x-mail"); $("#formPart").reset(); propPos = null; $("#x-pseudo").value = pseudo; $("#x-mail").value = mail; $("#x-ok").checked = true; rendrePart(); $("#partOk").hidden = false;
}
$("#formPart").addEventListener("submit", envoyerPart);

/* ================= À relire : contributions reçues par e-mail ================= */
const KEY_TRAITE = "le-bon-toit-contrib-traitees";
let traitees = new Set(); try { traitees = new Set(JSON.parse(lsGet(KEY_TRAITE)) || []); } catch(e){}
let ctCourant = null, ctFichiers = [];
const cleContrib = d => (d.envoye || "") + "|" + (d.pseudo || "");
function lireCode(txt){
  const m = String(txt).match(/LBT1:([\s\S]*?):LBT/); if (!m) return null;
  try { return JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/[^A-Za-z0-9+/=]/g, ""))))); } catch(e){ return null; }
}
const ETAT_VERS_FICHE = {"Très bon":"Très bon", "Bon":"Bon", "Moyen":"Correct", "Dégradé":"Délabré"};
const TITRES_CT = {prop:"Proposition de cabane", sig:"Signalement d'état", avis:"Avis sur une cabane", corr:"Correction de fiche", culture:"Texte pour le coin culture"};
function trouverCabane(d){ return cabanes.find(c => c.id === d.cabId) || cabanes.find(c => c.nom.toLowerCase() === String(d.cab || "").toLowerCase()) || null; }
function rendreApercuContrib(){
  const d = ctCourant, box = $("#ctApercu");
  ctFichiers.forEach(f => URL.revokeObjectURL(f.url));
  if (!d){ box.innerHTML = ""; return; }
  const surCab = ["sig","avis","corr"].includes(d.t), cab = surCab ? trouverCabane(d) : null;
  const kv = [["De", d.pseudo], ["Envoyé le", d.envoye ? new Date(d.envoye).toLocaleDateString("fr-FR", {day:"numeric", month:"long", year:"numeric"}) : ""],
    ["Passage", d.date ? d.date.split("-").reverse().join("/") : ""], ["État constaté", d.etat], ["Note", d.note ? d.note + " / 5" : ""],
    ["Recommande", d.reco === true ? "oui" : d.reco === false ? "non" : ""], ["Remarqué", (d.pb || []).join(", ")], ["À corriger", (d.quoi || []).join(", ")]];
  if (d.t === "prop" && d.prop) kv.push(["Nom", d.prop.nom], ["Massif", d.prop.massif], ["Altitude", d.prop.alt ? d.prop.alt + " m" : ""], ["Type", d.prop.type],
    ["Position", d.prop.lat != null ? `${(+d.prop.lat).toFixed(5)}, ${(+d.prop.lng).toFixed(5)}` : ""], ["Lien", d.prop.lien], ["Sur place", (d.prop.equip || []).join(", ")], ["Places", d.prop.places],
    ["Ouverture", OUVERTURE[d.prop.ouverture]?.[1] || ""], ["Saisons", (d.prop.saisons || []).map(k => k === "toutes" ? "Toutes saisons" : (SAISONS.find(x => x[0] === k) || [, k])[1]).join(", ")]);
  const photosOk = ["sig","avis"].includes(d.t);
  const premiere = (d.texte || "").split(/(?<=[.!?])\s/)[0] || "";
  box.innerHTML = `<section class="carte-box ct-ap">
    <div class="kicker">${esc(TITRES_CT[d.t] || "Contribution")}</div>
    ${traitees.has(cleContrib(d)) ? `<p class="hint warn">Cette contribution a déjà été traitée.</p>` : ""}
    ${surCab ? `<div class="f"><label for="ctCab">Cabane concernée</label><select id="ctCab"><option value="">Choisir…</option>${[...cabanes].filter(c => !c.exemple).sort((a,b) => a.nom.localeCompare(b.nom, "fr")).map(c => `<option value="${esc(c.id)}"${cab && cab.id === c.id ? " selected" : ""}>${esc(c.nom)}</option>`).join("")}</select>${!cab ? `<span class="hint">Cabane indiquée : « ${esc(d.cab || "")} », introuvable dans ton carnet.</span>` : ""}</div>` : ""}
    <dl class="kv">${kv.filter(([,v]) => v).map(([k,v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    ${d.t !== "culture" && d.texte ? `<blockquote class="ct-txt">${esc(d.texte)}</blockquote>` : ""}
    ${d.t === "culture" ? `<div class="row"><div class="f"><label for="ctcTheme">Thème</label><select id="ctcTheme">${Object.entries(THEMES).map(([k,[l]]) => `<option value="${k}"${(d.culture||{}).theme === k ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></div>
        <div class="f"><label for="ctcTitre">Titre</label><input id="ctcTitre" value="${esc((d.culture||{}).titre || "")}"></div></div>
      <div class="f"><label for="ctcCourt">Phrase d'accroche (affichée sur la carte)</label><input id="ctcCourt" value="${esc(premiere)}"></div>
      <div class="f"><label for="ctcTexte">Texte complet <small>(tu peux le corriger avant de publier)</small></label><textarea id="ctcTexte" rows="6">${esc(d.texte || "")}</textarea></div>
      ${(d.culture||{}).source ? `<p class="hint">Source indiquée : ${esc(d.culture.source)}. Vérifie-la avant de publier.</p>` : `<p class="hint warn">Aucune source indiquée : vérifie les faits avant de publier.</p>`}` : ""}
    ${photosOk ? `<div class="f"><label for="ctPhotos">Photos jointes à l'e-mail <small>(enregistre-les depuis ta messagerie, puis ajoute-les ici pour les vérifier)</small></label><input type="file" id="ctPhotos" accept="image/*" multiple></div><div class="ct-vig" id="ctVig"></div>` : ""}
    ${d.t === "prop" ? `<p class="hint">Les photos de la proposition pourront être ajoutées dans la fiche une fois créée.</p>` : ""}
    <div class="envoi">
      ${{avis:`<button class="btn primary" type="button" data-ct="avis">Publier l'avis sur la fiche</button>`,
         sig:`<button class="btn primary" type="button" data-ct="sig">Publier le signalement</button>`,
         corr:`<button class="btn primary" type="button" data-ct="corr">Ouvrir la fiche pour la corriger</button>`,
         prop:`<button class="btn primary" type="button" data-ct="prop">Créer la fiche à partir de la proposition</button>`,
         culture:`<button class="btn primary" type="button" data-ct="culture">Ajouter au coin culture</button>`}[d.t] || ""}
      <button class="btn ghost" type="button" data-ct="refus">${d.t === "corr" ? "Marquer comme traitée" : "Refuser"}</button>
    </div></section>`;
  const inp = $("#ctPhotos");
  if (inp) inp.onchange = () => { ctFichiers = [...inp.files].map(f => ({f, url:URL.createObjectURL(f), ok:true})); rendreVigCt(); };
}
function rendreVigCt(){
  const v = $("#ctVig"); if (!v) return;
  v.innerHTML = ctFichiers.map((x,i) => `<label class="ct-ph"><img src="${x.url}" alt="Photo ${i+1}"><span><input type="checkbox" data-cti="${i}"${x.ok ? " checked" : ""}> Publier</span></label>`).join("");
  v.querySelectorAll("[data-cti]").forEach(c => c.onchange = () => { ctFichiers[+c.dataset.cti].ok = c.checked; });
}
function marquerTraitee(d){ traitees.add(cleContrib(d)); lsSet(KEY_TRAITE, JSON.stringify([...traitees])); }
function finContrib(msg){ marquerTraitee(ctCourant); ctCourant = null; ctFichiers = []; $("#ctTexte").value = ""; rendreApercuContrib(); if (msg) toast(msg, 4500); }
$("#ctLire").addEventListener("click", () => {
  const d = lireCode($("#ctTexte").value);
  $("#ctErr").textContent = d ? "" : "Je ne trouve pas le code de lecture (la ligne qui commence par LBT1:). Copie bien tout le message, jusqu'en bas.";
  ctCourant = d; ctFichiers = []; rendreApercuContrib();
});
$("#ctApercu").addEventListener("click", async e => {
  const b = e.target.closest("[data-ct]"), d = ctCourant; if (!b || !d) return;
  const a = b.dataset.ct, cab = $("#ctCab") ? cabanes.find(c => c.id === $("#ctCab").value) : null;
  if (["avis","sig","corr"].includes(a) && !cab){ toast("Choisis d'abord la cabane concernée"); return; }
  const fichiers = ctFichiers.filter(x => x.ok).map(x => x.f);
  if (a === "refus") return finContrib(d.t === "corr" ? "Correction marquée comme traitée" : "Contribution refusée");
  if (a === "avis"){
    const av = {id:"a" + uid(), pseudo:d.pseudo, date:d.date || auj().slice(0,7), note:+d.note || 0, reco:d.reco ?? null, texte:d.texte || "", recu:Date.now()};
    cab.avisV.push(av); cab.modifie = Date.now(); sauver();
    if (fichiers.length) await ajouterPhotos(cab, fichiers, null, null, d.pseudo, av.id);
    rendre(); return finContrib(`Avis de ${d.pseudo} publié sur « ${cab.nom} » : il sera en ligne à ta prochaine mise en ligne.`);
  }
  if (a === "sig"){
    const sg = {id:"s" + uid(), pseudo:d.pseudo, date:d.date || auj().slice(0,7), etat:d.etat || "", pb:d.pb || [], texte:d.texte || ""};
    cab.sigV.push(sg);
    const dSig = (sg.date.length === 7 ? sg.date + "-15" : sg.date), dEtat = etatConstate(cab);
    if (d.etat && ETAT_VERS_FICHE[d.etat] && (!dEtat || dSig >= dEtat)) cab.etat = ETAT_VERS_FICHE[d.etat];
    cab.modifie = Date.now(); sauver();
    if (fichiers.length) await ajouterPhotos(cab, fichiers, null, null, d.pseudo, sg.id);
    rendre(); return finContrib(`Signalement publié sur « ${cab.nom} »${d.etat ? ", état mis à jour" : ""}.`);
  }
  if (a === "corr"){ finContrib(); allerPage("carte"); ouvrirDetail(cab.id, true); ouvrirFiche(cab); toast("Corrige la fiche puis enregistre", 4000); return; }
  if (a === "prop"){
    const pr = d.prop || {}; finContrib(); allerPage("carte"); ouvrirFiche(null);
    $("#f-nom").value = pr.nom || ""; $("#f-massif").value = pr.massif || ""; if (pr.alt) $("#f-alt").value = pr.alt;
    if (pr.type && OPTIONS.type.includes(pr.type)) $("#f-type").value = pr.type;
    if (pr.places) $("#f-places").value = pr.places; if (pr.lien && /^https?:/.test(pr.lien)) $("#f-lien").value = pr.lien;
    if (OUVERTURE[pr.ouverture]) $("#f-ouverture").value = pr.ouverture;
    const ps = pr.saisons || []; SAISONS.forEach(([k]) => $("#sa-" + k).checked = ps.includes("toutes") || ps.includes(k)); majToutes();
    $("#f-statut").value = "afaire"; majStatutForm();
    $("#f-notes").value = `Proposée par ${d.pseudo}${d.envoye ? " le " + new Date(d.envoye).toLocaleDateString("fr-FR") : ""}.${(pr.equip||[]).length ? "\nSur place : " + pr.equip.join(", ") + "." : ""}${d.texte ? "\n" + d.texte : ""}`;
    if (pr.lat != null && pr.lng != null){ majCoords(+pr.lat, +pr.lng, !pr.alt); setPlacement(false); map.flyTo([+pr.lat, +pr.lng], 14); }
    toast("Fiche préremplie : vérifie-la, place-la si besoin, puis enregistre", 5000); return;
  }
  if (a === "culture"){
    const art = {id:"u" + uid(), theme:$("#ctcTheme").value, titre:$("#ctcTitre").value.trim(), court:$("#ctcCourt").value.trim(), texte:$("#ctcTexte").value.trim(), auteur:d.pseudo};
    if (!art.titre || !art.texte){ toast("Il faut au moins un titre et un texte"); return; }
    if (!art.court) art.court = art.texte.slice(0, 140);
    const l = culturesAjoutees(); l.push(art); lsSet(KEY_CULT, JSON.stringify(l)); CULTURE.push(art);
    rendreCtCulture(); return finContrib(`« ${art.titre} » ajouté au coin culture.`);
  }
});
function rendreCtCulture(){
  const l = culturesAjoutees();
  $("#ctCulture").innerHTML = l.length ? `<section class="carte-box ct-ap"><div class="kicker">Textes ajoutés au coin culture</div>
    ${l.map(a => `<div class="ct-row"><span><b>${esc(a.titre)}</b> · proposé par ${esc(a.auteur || "?")}</span><button class="linkbtn" type="button" data-ctdel="${esc(a.id)}">Retirer</button></div>`).join("")}</section>` : "";
}
$("#ctCulture").addEventListener("click", e => { const b = e.target.closest("[data-ctdel]"); if (!b) return;
  const l = culturesAjoutees().filter(a => a.id !== b.dataset.ctdel); lsSet(KEY_CULT, JSON.stringify(l));
  const i = CULTURE.findIndex(a => a.id === b.dataset.ctdel); if (i >= 0) CULTURE.splice(i, 1); rendreCtCulture(); toast("Texte retiré"); });

function avisVHtml(c){
  const av = [...(c.avisV || [])].sort((a,b) => (b.date||"").localeCompare(a.date||"")), sg = [...(c.sigV || [])].sort((a,b) => (b.date||"").localeCompare(a.date||""));
  if (!av.length && !sg.length) return "";
  const avecReco = av.filter(a => a.reco === true || a.reco === false), recos = avecReco.filter(a => a.reco === true).length;
  const notes = av.filter(a => a.note), moy = notes.length ? notes.reduce((s,a) => s + (+a.note), 0) / notes.length : 0;
  const ph = id => c.photos.filter(p => photosDB.get(p)?.avisId === id);
  const mois = d => d ? moisAnnee(d.length === 7 ? d + "-15" : d) : "";
  return `<div class="blk"><h4>Avis des randonneurs <span class="lc">${av.length ? `${av.length} avis${moy ? ` · ${fr1(moy)} / 5` : ""}${avecReco.length ? ` · ${recos} sur ${avecReco.length} recommandent` : ""}` : ""}</span></h4>
    ${av.map(a => `<div class="visite"><div class="visite-h"><strong>${esc(a.pseudo || "Un randonneur")}</strong><span>${recoHtml(a.reco)}${a.note ? `<span class="ress">★ ${a.note}</span>` : ""}</span></div>
      ${a.date ? `<div class="m">Passage en ${mois(a.date)}</div>` : ""}${a.texte ? `<p>${esc(a.texte)}</p>` : ""}
      ${ph(a.id).length ? `<div class="galerie">${vignettes(ph(a.id))}</div>` : ""}
      <div class="act no-partage"><button class="linkbtn" type="button" data-avdel="${esc(a.id)}">Retirer cet avis</button></div></div>`).join("")}
    ${sg.length ? `<div class="sig-v"><div><b>Dernier signalement</b> · ${esc(sg[0].pseudo || "un randonneur")}${sg[0].date ? ", " + mois(sg[0].date) : ""}${sg[0].etat ? " · état " + esc(sg[0].etat.toLowerCase()) : ""}${(sg[0].pb||[]).length ? " · " + esc(sg[0].pb.join(", ").toLowerCase()) : ""}</div>${sg[0].texte ? `<p>${esc(sg[0].texte)}</p>` : ""}
      ${ph(sg[0].id).length ? `<div class="galerie">${vignettes(ph(sg[0].id))}</div>` : ""}<button class="linkbtn no-partage" type="button" data-sigdel="${esc(sg[0].id)}">Retirer ce signalement</button></div>` : ""}
  </div>`;
}
async function retirerContribFiche(c, champ, id){
  for (const p of c.photos.filter(p => photosDB.get(p)?.avisId === id)) await supprimerPhoto(c, p);
  c[champ] = c[champ].filter(x => x.id !== id); c.modifie = Date.now(); sauver(); rendre();
}

/* ================= Mon profil et médailles ================= */
const KEY_PROFIL = "le-bon-toit-profil", KEY_HIST = "le-bon-toit-historique";
const TITRES = ["Randonneur du dimanche","Randonneur du week-end","Randonneur solitaire","À la recherche de compagnons de route","Débutant motivé","Montagnard confirmé","Amoureux des cabanes","Contemplatif","Photographe des sommets","Coureur de crêtes","Berger dans l'âme"];
let profil = {}; try { profil = JSON.parse(lsGet(KEY_PROFIL)) || {}; } catch(e){}
profil = {pseudo:"", titre:"", medailles:{}, ...profil};
if (!profil.pseudo) profil.pseudo = lsGet(KEY_PSEUDO) || (modePartage ? "" : AUTEUR) || "";
let historique = []; try { historique = JSON.parse(lsGet(KEY_HIST)) || []; } catch(e){}
const initiale = () => (profil.pseudo || "?").trim().charAt(0).toUpperCase() || "?";
const avatarHtml = () => /^data:image\/jpeg;base64,/.test(profil.photo || "") ? `<img src="${profil.photo}" alt="">` : esc(initiale());
function majAvatar(){ const a = $("#railAvatar"); if (a){ a.innerHTML = avatarHtml(); a.classList.toggle("photo", !!profil.photo); } }
/* Une image réduite en JPEG (data URL) : photo de profil carrée, souvenir de médaille. Les métadonnées (EXIF, position) disparaissent. */
async function imageReduite(f, max, carre, q){
  let img;
  try { img = await createImageBitmap(f, {imageOrientation: "from-image"}); }
  catch(e){ img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = URL.createObjectURL(f); }); }
  const c = document.createElement("canvas"), x = c.getContext("2d");
  if (carre){ const t = Math.min(img.width, img.height); c.width = c.height = Math.min(max, t); x.drawImage(img, (img.width - t)/2, (img.height - t)/2, t, t, 0, 0, c.width, c.height); }
  else { const k = Math.min(1, max / Math.max(img.width, img.height)); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); x.drawImage(img, 0, 0, c.width, c.height); }
  return c.toDataURL("image/jpeg", q);
}
/* Photos souvenirs des médailles : gardées dans ce navigateur seulement (elles ne partent ni sur le site ni dans le compte) */
const KEY_SOUV = "cabanes-souvenirs-medailles";
let souvenirs = {}; try { souvenirs = JSON.parse(lsGet(KEY_SOUV)) || {}; } catch(e){}
const sauverSouvenirs = () => { try { localStorage.setItem(KEY_SOUV, JSON.stringify(souvenirs)); return true; } catch(e){ return false; } };
const MOIS = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
const fmtQuand = d => { const m = /^(\d{4})(?:-(\d{2}))?$/.exec(d || ""); return m ? (m[2] ? MOIS[+m[2] - 1] + " " : "") + m[1] : ""; };
function sauverProfil(){ lsSet(KEY_PROFIL, JSON.stringify(profil)); if (profil.pseudo) lsSet(KEY_PSEUDO, profil.pseudo); majAvatar(); envoyerCarnet(); }
function ajouterHist(x){ historique.unshift(x); historique = historique.slice(0, 300); lsSet(KEY_HIST, JSON.stringify(historique)); }
/* Catalogue des médailles v2 (généré depuis le catalogue validé le 13/12/2026, voir docs du projet) */
const FAMILLES_MED = [{"id": "ascensionner", "nom": "Monter et dormir là-haut", "sous": "Les nuits, les lieux, les saisons."}, {"id": "vivre", "nom": "L'art de la cabane", "sous": "Ce qu'on fait une fois arrivé, et ce qu'on laisse derrière soi."}, {"id": "sentir", "nom": "Regarder, apprendre", "sous": "La montagne vue, comprise, racontée."}, {"id": "ecrire", "nom": "Coup de main au carnet", "sous": "Ce que tu apportes aux autres randonneurs."}, {"id": "souvenirs", "nom": "Souvenirs", "sous": "Des moments qu'on ne cherche pas. Ils ne comptent pas pour le rang."}];
const MEDAILLES = [{"id": "hiver","f": "ascensionner","nom": "Nuit d'hiver","r": "rare","desc": "Dormir en cabane entre décembre et mars.","niv": ["1 nuit","5 nuits","15 nuits"],"ic": "i-neige","alerte": "L'hiver demande de l'expérience. La veille, lis le bulletin d'avalanche (BERA). Emporte DVA, pelle et sonde et sache t'en servir. Ne pars pas seul si tu débutes. Une porte peut être bloquée par la neige : vérifie qu'un accès reste possible.","seuils": [1,5,15]},{"id": "altitude","f": "ascensionner","nom": "Au-dessus de 2 000 m","r": "rare","desc": "Dormir dans une cabane au-dessus de 2 000 m.","niv": ["1 nuit","5 nuits","15 nuits"],"ic": "i-sommet","alerte": "Là-haut, la météo tourne vite. En été, les orages arrivent souvent l'après-midi : sois à la cabane avant. Le froid de la nuit surprend même en août.","seuils": [1,5,15]},{"id": "collection","f": "ascensionner","nom": "Collectionneur de toits","r": "commune","desc": "Dormir dans des cabanes différentes.","niv": ["5 cabanes","15 cabanes","30 cabanes"],"ic": "i-toit","seuils": [5,15,30]},{"id": "massifs","f": "ascensionner","nom": "D'un massif à l'autre","r": "commune","desc": "Dormir dans des massifs différents.","niv": ["3 massifs","5 massifs","10 massifs"],"ic": "i-carte","seuils": [3,5,10]},{"id": "itinerance","f": "ascensionner","nom": "Itinérance","r": "rare","desc": "Enchaîner les nuits, chaque soir dans une cabane différente.","niv": ["2 nuits d'affilée","3 nuits","5 nuits"],"ic": "i-route","alerte": "Sur plusieurs jours, la fatigue s'accumule. Repère à l'avance des échappatoires vers la vallée et laisse ton itinéraire à un proche.","seuils": [2,3,5]},{"id": "saisons","f": "ascensionner","nom": "Quatre saisons","r": "rare","desc": "Dormir en cabane à chaque saison.","niv": ["2 saisons","les 4 saisons","les 4 saisons dans la même cabane"],"ic": "i-feuille"},{"id": "frontiere","f": "ascensionner","nom": "Des deux côtés","r": "commune","desc": "Dormir côté français et côté espagnol.","niv": ["les deux versants","+ l'Andorre"],"ic": "i-flag","alerte": "De l'autre côté, le numéro d'urgence reste le 112. Prends ta carte d'identité et vérifie ton assurance secours."},{"id": "seul","f": "ascensionner","nom": "Seul là-haut","r": "rare","desc": "Une nuit seul dans une cabane.","niv": [],"ic": "i-lune","alerte": "Seul, personne ne donnera l'alerte à ta place. Dis toujours à quelqu'un où tu vas et quand tu redescends. Prends de quoi passer une nuit de plus."},{"id": "packe","f": "ascensionner","nom": "Packe pour Pâques","r": "legendaire","desc": "Rejoindre le refuge Packe, dans le Néouvielle, le week-end de Pâques.","niv": [],"ic": "i-medaille","alerte": "À 2 495 m, Pâques c'est encore l'hiver : neige et risque d'avalanche. Mêmes précautions qu'en hiver."},{"id": "tempete","f": "ascensionner","nom": "Nuit de tempête","r": "legendaire","desc": "Passer la nuit en cabane pendant une tempête : vent, pluie ou neige qui tape sur le toit.","niv": ["1 nuit","3 nuits","5 nuits"],"ic": "w-orage","alerte": "Pour randonneurs expérimentés. Consulte la météo de montagne et le bulletin d'avalanche, sois à l'abri avant l'arrivée du gros temps, et prévois de quoi rester bloqué une nuit de plus. Si la tempête tombe pendant la montée, faire demi-tour reste la meilleure décision."},{"id": "neige","f": "ascensionner","nom": "Sous la neige","r": "rare","desc": "Voir la neige tomber depuis la cabane, ou se réveiller sous la neige fraîche.","niv": ["1 fois","3 fois","10 fois"],"ic": "w-neige","alerte": "La neige fraîche efface les traces et le sentier, et elle charge les pentes. Garde une carte ou un GPS pour la descente, et renseigne-toi sur le risque d'avalanche avant de repartir."},{"id": "flambee","f": "vivre","nom": "Une flambée","r": "commune","desc": "Un feu dans une cabane équipée d'un poêle ou d'une cheminée.","niv": ["1 feu","10 feux","30 feux"],"ic": "i-feu","alerte": "Bois mort uniquement, jamais d'arbre vivant. Garde une aération ouverte : dans une petite cabane, le monoxyde de carbone tue sans prévenir. Ne laisse jamais le feu sans surveillance."},{"id": "reserve","f": "vivre","nom": "Refaire la réserve","r": "commune","desc": "Ramasser du bois mort pour les suivants.","niv": ["1 fois","5 fois","20 fois"],"ic": "i-bois"},{"id": "propre","f": "vivre","nom": "Plus propre qu'en arrivant","r": "commune","desc": "Redescendre des déchets laissés par d'autres.","niv": ["1 fois","5 fois","20 fois"],"ic": "i-arbre"},{"id": "reparation","f": "vivre","nom": "Petite réparation","r": "rare","desc": "Réparer un élément : une charnière, un volet, une planche.","niv": ["1 réparation","3","10"],"ic": "i-cle","alerte": "Pas de travaux sur la structure ni sur le conduit de cheminée. Pour un vrai problème, préviens le propriétaire (commune, ONF, groupement pastoral) via « Signaler »."},{"id": "don","f": "vivre","nom": "Un don utile","r": "commune","desc": "Laisser un objet qui servira : bougies, casserole, balai…","niv": ["1 don","5 dons"],"ic": "i-main"},{"id": "livre","f": "vivre","nom": "Le cahier de la cabane","r": "commune","desc": "Écrire un mot dans le cahier ou le livre d'or.","niv": ["1 mot","10 mots","25 mots"],"ic": "i-livre"},{"id": "repas","f": "vivre","nom": "Repas d'en haut","r": "commune","desc": "Cuisiner un vrai repas en cabane, pas un sachet lyophilisé.","niv": ["1 repas","10 repas"],"ic": "i-boite"},{"id": "tribu","f": "vivre","nom": "Cabane pleine","r": "commune","desc": "Partager la cabane avec des amis, ou avec des randonneurs croisés là-haut.","niv": ["à 3","à 5 ou plus"],"ic": "i-bulle","alerte": "Une cabane n'est pas réservable : si elle est pleine, on se serre ou on laisse la place. Les noms de tes compagnons ne sont jamais publiés."},{"id": "lever","f": "sentir","nom": "Lever de soleil","r": "commune","desc": "Voir le jour se lever depuis une cabane.","niv": ["1 fois","10 fois","30 fois"],"ic": "w-soleil"},{"id": "nuages","f": "sentir","nom": "Mer de nuages","r": "rare","desc": "Se réveiller au-dessus des nuages.","niv": [],"ic": "w-nuage"},{"id": "etoiles","f": "sentir","nom": "Pluie d'étoiles","r": "rare","desc": "Une nuit en cabane pendant les Perséides, autour du 12 août.","niv": [],"ic": "i-lune"},{"id": "faune","f": "sentir","nom": "Rencontres sauvages","r": "rare","desc": "Observer des espèces emblématiques : marmotte, isard, gypaète, grand tétras, desman…","niv": ["3 espèces","6 espèces","10 espèces"],"ic": "i-oiseau","alerte": "Garde tes distances, ne nourris pas, pas de drone. En hiver, ne dérange pas les animaux : chaque fuite leur coûte des réserves vitales."},{"id": "estive","f": "sentir","nom": "Bon voisin de l'estive","r": "commune","desc": "Croiser un troupeau gardé par un patou en suivant les bons gestes.","niv": ["1 fois","5 fois"],"ic": "i-berger","alerte": "Contourne largement le troupeau, ne cours pas, ne caresse pas le chien, descends du vélo. Le patou fait son travail."},{"id": "orri","f": "sentir","nom": "Découvrir un orri","r": "rare","desc": "Visiter un orri, sans y dormir et sans déplacer une pierre.","niv": ["1 orri","5 orris"],"ic": "i-toit","alerte": "Les orris sont fragiles et souvent protégés : on regarde, on ne grimpe pas dessus."},{"id": "lecteur","f": "sentir","nom": "Curieux","r": "commune","desc": "Lire les textes du coin culture.","niv": ["10 textes","30 textes","tous"],"ic": "i-livre","seuils": [10,30,9999]},{"id": "trace","f": "ecrire","nom": "Faire la trace","r": "legendaire","desc": "Être le premier à tester une cabane « non testée » et donner sa première note.","niv": ["1 cabane","3 cabanes","10 cabanes"],"ic": "i-pouce","alerte": "Une cabane non testée a des infos incomplètes : vérifie l'accès, l'eau et l'ouverture avant de partir, et prévois un plan B pour dormir."},{"id": "sentinelle","f": "ecrire","nom": "Sentinelle","r": "commune","desc": "Signaler l'état d'une cabane (bois, eau, porte, propreté).","niv": ["10 signalements","25","50"],"ic": "i-signal","seuils": [10,25,50],"contrib": true},{"id": "eclaireur","f": "ecrire","nom": "Éclaireur","r": "rare","desc": "Proposer une cabane, acceptée dans le carnet.","niv": ["1 cabane","5 cabanes","15 cabanes"],"ic": "i-proposer","seuils": [1,5,15],"contrib": true},{"id": "photo","f": "ecrire","nom": "Photographe","r": "commune","desc": "Ajouter des photos de cabanes (les tiennes uniquement).","niv": ["1 photo","10 photos","30 photos"],"ic": "i-photo"},{"id": "conteur","f": "ecrire","nom": "Conteur","r": "rare","desc": "Proposer un texte pour le coin culture.","niv": ["1 texte","3 textes","10 textes"],"ic": "i-plume","seuils": [1,3,10],"contrib": true},{"id": "formation","f": "ecrire","nom": "Bien formé","r": "legendaire","desc": "Suivre une formation : premiers secours (PSC1), nivologie et avalanche, orientation…","niv": ["1 formation","2 formations","3 formations"],"ic": "i-check"},{"id": "sage","f": "souvenirs","nom": "Le sage","r": "souvenir","desc": "Avoir attendu à l'abri que le mauvais temps passe, ou su renoncer à temps.","niv": ["1 fois","3 fois","10 fois"],"ic": "i-main","alerte": "Renoncer, c'est réussir : la cabane sera encore là la semaine prochaine."},{"id": "noel","f": "souvenirs","nom": "Réveillon en cabane","r": "souvenir","desc": "La nuit du 24 ou du 25 décembre là-haut.","niv": [],"ic": "i-medaille","alerte": "Mêmes précautions qu'en hiver : bulletin d'avalanche, matériel, jamais seul si tu débutes."},{"id": "nouvelan","f": "souvenirs","nom": "Nuit du Nouvel An","r": "souvenir","desc": "La nuit du 31 décembre en cabane.","niv": [],"ic": "i-lune","alerte": "Mêmes précautions qu'en hiver."}];
const RANGS = [{"nom": "Baladeur", "cond": "1 médaille", "desc": "Tu as passé ta première nuit là-haut, ou tu t'apprêtes à le faire."}, {"nom": "Randonneur", "cond": "6 niveaux de médailles", "desc": "Les cabanes deviennent une habitude."}, {"nom": "Montagnard", "cond": "14 niveaux, dont 1 « Coup de main »", "desc": "Tu connais plusieurs massifs et tu aides les suivants."}, {"nom": "Cabanier", "cond": "24 niveaux, dont « Plus propre qu'en arrivant » et 3 « Art de la cabane »", "desc": "La cabane, tu la laisses mieux que tu ne l'as trouvée."}, {"nom": "Pyrénéiste", "cond": "36 niveaux, au moins 3 dans chacune des 4 familles", "desc": "« À la fois ascensionner, écrire et sentir » (Henri Béraldi)."}];
/* Ce que le carnet sait : nuits (date, cabane, altitude, massif), contributions. Sur le site public, pas de nuits : les médailles se déclarent. */
function contexteMed(){
  const nuits = [];
  if (!modePartage) cabanes.forEach(c => c.visites.forEach(v => { if (v.nuit && v.date){ const d = new Date(v.date + "T12:00:00"); nuits.push({cid:c.id, alt:c.alt||0, massif:c.massif||"", mois:d.getMonth()+1, md:v.date.slice(5), t:d.getTime()}); } }));
  const nb = {sig:0, prop:0, culture:0, avis:0, corr:0}; historique.forEach(h => { if (nb[h.t] != null) nb[h.t]++; });
  /* plus longue suite de nuits d'affilée, chaque soir dans une cabane différente */
  const tri = [...nuits].sort((a,b) => a.t - b.t); let suite = tri.length ? 1 : 0, cur = 1;
  for (let i = 1; i < tri.length; i++){ const j = Math.round((tri[i].t - tri[i-1].t) / 864e5); cur = (j === 1 && tri[i].cid !== tri[i-1].cid) ? cur + 1 : 1; suite = Math.max(suite, cur); }
  const saison = m => [12,1,2].includes(m) ? "h" : m <= 5 ? "p" : m <= 8 ? "e" : "a";
  const parCab = {}; nuits.forEach(n => (parCab[n.cid] = parCab[n.cid] || new Set()).add(saison(n.mois)));
  return {nuits, nb, suite,
    massifs: new Set(nuits.map(n => n.massif).filter(Boolean)).size,
    cabanes: new Set(nuits.map(n => n.cid)).size,
    saisons: new Set(nuits.map(n => saison(n.mois))).size,
    saisonsMemeCabane: Object.values(parCab).some(x => x.size === 4)};
}
/* Niveau calculé depuis le carnet ou les contributions (0 si rien ne se calcule) */
const COMPTES = {hiver:x => x.nuits.filter(n => [12,1,2,3].includes(n.mois)).length, altitude:x => x.nuits.filter(n => n.alt >= 2000).length,
  collection:x => x.cabanes, massifs:x => x.massifs, itinerance:x => x.suite, sentinelle:x => x.nb.sig, eclaireur:x => x.nb.prop, conteur:x => x.nb.culture};
function niveauAuto(m, x){
  if (m.id === "saisons") return x.saisonsMemeCabane ? 3 : x.saisons >= 4 ? 2 : x.saisons >= 2 ? 1 : 0;
  if (m.id === "noel") return x.nuits.some(n => n.md === "12-24" || n.md === "12-25") ? 1 : 0;
  if (m.id === "nouvelan") return x.nuits.some(n => n.md === "12-31" || n.md === "01-01") ? 1 : 0;
  const f = COMPTES[m.id]; if (!f || !m.seuils) return 0;
  const v = f(x); return m.seuils.filter(s => v >= s).length;
}
const nbNiv = m => Math.max(1, m.niv.length);
const ROMAIN = ["", "I", "II", "III"];
/* Anciennes médailles (une seule case « vécue ») : on garde ce qui a été déclaré */
(() => { const ren = {alt2000:"altitude", alt2500:"altitude", affilee:"itinerance"}, m = {};
  for (const [k, v] of Object.entries(profil.medailles || {})){ const id = ren[k] || k; const niv = Math.max(v.niv || 1, m[id]?.niv || 0); m[id] = {...v, niv}; }
  profil.medailles = m; })();
function etatMedaille(m, x){
  const auto = niveauAuto(m, x), dcl = m.contrib ? 0 : Math.min(profil.medailles[m.id]?.niv || 0, nbNiv(m));
  const niv = Math.max(auto, dcl), d = profil.medailles[m.id];
  const src = niv ? (auto >= dcl ? (m.contrib ? "D'après tes contributions" : "D'après ton carnet") : `Déclarée${d?.date ? ", " + fmtQuand(d.date) : ""}`) : "À vivre";
  return {ok: niv > 0, niv, auto, dcl, src};
}
/* Rang : la somme des niveaux (hors souvenirs), avec un peu de chaque famille pour monter haut */
function rangDe(etats){
  const pts = {ascensionner:0, vivre:0, sentir:0, ecrire:0}; let tot = 0;
  etats.forEach(([m, e]) => { if (m.r !== "souvenir" && e.niv){ pts[m.f] += e.niv; tot += e.niv; } });
  const a = id => etats.find(([m]) => m.id === id)?.[1].niv || 0;
  const conds = [tot >= 1, tot >= 6, tot >= 14 && pts.ecrire >= 1, tot >= 24 && a("propre") >= 1 && pts.vivre >= 3, tot >= 36 && Object.values(pts).every(p => p >= 3)];
  let r = -1; conds.forEach((c, i) => { if (c && r === i - 1) r = i; });
  return {r, tot, pts};
}
/* ================= Compte en ligne (connexion avec Google) =================
   Le serveur (worker/index.js) répond sous /api/. S'il ne répond pas, ou que les comptes ne sont pas ouverts,
   tout reste comme avant : le carnet vit dans ce navigateur. */
let compte = {ouvert:false, moi:null, pret:false};
/* Photo réduite (1 600 px au plus) et réenregistrée en JPEG : les métadonnées (GPS, appareil) disparaissent */
async function reduirePhoto(f){
  const MAX = 1600;
  let img;
  try { img = await createImageBitmap(f, {imageOrientation: "from-image"}); }
  catch(e){ img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = URL.createObjectURL(f); }); }
  const k = Math.min(1, MAX / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return await new Promise(ok => c.toBlob(ok, "image/jpeg", .82));
}
$("#x-photos").addEventListener("change", e => {
  const l = [...e.target.files];
  if (l.length > 4) toast("4 photos au plus : on garde les 4 premières");
  $("#x-photosApercu").innerHTML = l.slice(0, 4).map(f => `<span class="vig"><img src="${URL.createObjectURL(f)}" alt=""></span>`).join("");
});
async function api(chemin, opts = {}){
  const r = await fetch(chemin, {credentials:"same-origin", ...opts, headers:{"Content-Type":"application/json", ...(opts.headers || {})}});
  const d = await r.json().catch(() => ({}));
  return {ok: r.ok, status: r.status, d};
}
/* ================= Sorties partagées =================
   Une annonce = une cabane, des dates, un nombre de places cherchées. On demande une place en privé, l'organisateur accepte ou
   refuse ; les personnes acceptées apparaissent sur la sortie et les coordonnées ne s'échangent qu'après accord. Chaque annonce
   est relue par Corantin. Réservé aux membres connectés et majeurs, entre particuliers, sans guide payant (CLAUDE.md, règle 3). */
let sorties = {liste:null, erreur:"", charge:null, vue:"avenir", formCab:"", ouvertes:new Set()};
async function chargerSorties(force){
  if (!modePartage || !compte.ouvert || !compte.moi){ sorties.liste = null; return null; }
  if (sorties.charge && !force) return sorties.charge;
  sorties.charge = api("/api/sorties").then(r => { sorties.liste = r.ok ? r.d.sorties || [] : null; sorties.erreur = r.ok ? "" : (r.d.erreur || "Impossible de charger les sorties.");
    majBadgeSorties(); return sorties.liste; }).catch(() => { sorties.erreur = "Pas de connexion pour le moment."; sorties.liste = null; return null; });
  return sorties.charge;
}
const aTraiter = () => (sorties.liste || []).filter(s => s.estAuteur).reduce((n, s) => n + (s.demandes || []).filter(d => d.statut === "attente").length, 0);
function majBadgeSorties(){
  const nav = document.querySelector('#tabs [data-page="sorties"]'); if (!nav) return;
  const n = aTraiter(); let b = nav.querySelector(".badge-mod");
  if (!n){ if (b) b.remove(); return; }
  if (!b){ b = document.createElement("span"); b.className = "badge-mod"; nav.appendChild(b); }
  b.textContent = n; b.setAttribute("aria-label", `${n} demande${n > 1 ? "s" : ""} à traiter`);
}
const jourCourt = d => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", {weekday:"short", day:"numeric"});
function datesSortie(s){
  const o = {weekday:"long", day:"numeric", month:"long"}, a = new Date(s.debut + "T12:00:00"), b = new Date(s.fin + "T12:00:00");
  if (s.debut === s.fin) return a.toLocaleDateString("fr-FR", o);
  const n = Math.round((b - a) / 864e5);
  return `du ${a.toLocaleDateString("fr-FR", a.getMonth() === b.getMonth() ? {weekday:"short", day:"numeric"} : {weekday:"short", day:"numeric", month:"short"})} au ${b.toLocaleDateString("fr-FR", {weekday:"short", day:"numeric", month:"long"})} · ${n} nuit${n > 1 ? "s" : ""}`;
}
const avatarDe = (p, taille) => `<span class="so-av${taille ? " " + taille : ""}" title="${esc(p.pseudo)}">${p.photo ? `<img src="${p.photo}" alt="">` : esc((p.pseudo || "?").charAt(0).toUpperCase())}</span>`;
const REGLES_SORTIES = [
  ["i-main", "Entre particuliers", "Pas de guide payant, pas d'argent en jeu, sauf des frais partagés (covoiturage, courses)."],
  ["i-check", "Réservé aux majeurs", "Chacun reste responsable de lui-même et de ses choix en montagne."],
  ["i-cle", "Coordonnées après accord", "Ton contact n'est montré qu'aux personnes que tu acceptes, et inversement."],
  ["i-boussole", "Une sortie à ton niveau", "Lis bien l'annonce, pose tes questions, renonce si la météo ou le groupe ne te vont pas."],
  ["i-signal", "Préviens un proche", "Laisse ton itinéraire et l'heure de retour à quelqu'un qui reste en bas."],
  ["i-flag", "Relu avant publication", "Chaque annonce est relue. Quelque chose te gêne ? Signale-le."]];
function sortieCarte(s){
  const dispo = s.places - s.acceptes, ouverte = s.statut === "ouverte";
  const jauge = `<div class="so-jauge" role="img" aria-label="${s.acceptes} place${s.acceptes > 1 ? "s" : ""} prise${s.acceptes > 1 ? "s" : ""} sur ${s.places}"><b>${s.acceptes}/${s.places}</b><span>${Array.from({length: s.places}, (_, i) => `<i${i < s.acceptes ? ' class="pris"' : ""}></i>`).join("")}</span></div>`;
  const etat = s.statut === "attente" ? `<p class="so-etat attente">En relecture : l'annonce sera visible des autres membres après validation.</p>`
    : s.statut === "annulee" ? `<p class="so-etat">Sortie annulée.</p>` : s.statut === "refusee" ? `<p class="so-etat">Annonce non retenue par la modération.</p>` : "";
  let actions = "";
  if (s.estAuteur){
    const dem = s.demandes || [];
    actions = `<div class="so-demandes"><h4>Demandes <span class="lc">${dem.length || "aucune pour l'instant"}</span></h4>
      ${dem.map(d => `<div class="so-dem ${d.statut}" data-iid="${d.id}">${avatarDe(d.profil)}<div><b>${esc(d.profil.pseudo)}</b>${d.profil.titre ? ` <span class="hint">${esc(d.profil.titre)}</span>` : ""}
        <p>${esc(d.message)}</p>${d.statut === "acceptee" ? `<p class="so-contact"><svg aria-hidden="true"><use href="#i-cle"/></svg>Pour le joindre : <b>${esc(d.contact)}</b></p>` : ""}
        ${d.statut === "attente" ? `<div class="row-btn"><button class="btn primary sm" type="button" data-so-dec="accepter"${dispo <= 0 ? " disabled" : ""}>Accepter</button><button class="btn ghost sm" type="button" data-so-dec="refuser">Refuser</button></div>`
          : `<span class="tag">${d.statut === "acceptee" ? "acceptée" : "refusée"}</span>`}</div></div>`).join("")}
      <p class="hint">Ton contact (« ${esc(s.contact || "")} ») n'est montré qu'aux personnes que tu acceptes.</p>
      ${s.statut === "ouverte" || s.statut === "attente" ? `<button class="linkbtn danger" type="button" data-so-annuler>Annuler la sortie</button>` : ""}</div>`;
  } else if (s.maDemande && s.maDemande.statut === "acceptee"){
    actions = `<div class="so-ok"><b>Tu fais partie de la sortie.</b><p class="so-contact"><svg aria-hidden="true"><use href="#i-cle"/></svg>Pour joindre ${esc(s.auteur.pseudo)} : <b>${esc(s.contactAuteur || "")}</b></p>
      <p class="hint">Préviens un proche de ton itinéraire et de ton heure de retour.</p><button class="linkbtn" type="button" data-so-retirer>Me retirer de la sortie</button></div>`;
  } else if (s.maDemande && s.maDemande.statut === "attente"){
    actions = `<p class="so-etat">Demande envoyée : ${esc(s.auteur.pseudo)} va te répondre. <button class="linkbtn" type="button" data-so-retirer>Retirer ma demande</button></p>`;
  } else if (s.maDemande && s.maDemande.statut === "refusee"){
    actions = `<p class="so-etat">${esc(s.auteur.pseudo)} n'a pas retenu ta demande cette fois.</p>`;
  } else if (ouverte && dispo > 0){
    actions = sorties.ouvertes.has(s.id) ? `<form class="so-form-demande" data-so-demande>
        <div class="f"><label for="sd-msg-${s.id}">Présente-toi</label><textarea id="sd-msg-${s.id}" rows="3" maxlength="800" placeholder="Ton expérience, ton rythme, pourquoi cette sortie te tente…" required></textarea></div>
        <div class="f"><label for="sd-ct-${s.id}">Comment te joindre ? <small>(téléphone, e-mail… montré à ${esc(s.auteur.pseudo)} seulement s'il t'accepte)</small></label><input id="sd-ct-${s.id}" maxlength="160" required autocomplete="email"></div>
        <label class="ck"><input type="checkbox" data-so-majeur required> J'ai 18 ans ou plus, et je reste responsable de moi-même en montagne</label>
        <div class="row-btn"><button class="btn primary" type="submit">Envoyer ma demande</button><button class="btn ghost" type="button" data-so-fermer>Annuler</button></div></form>`
      : `<button class="btn primary" type="button" data-so-ouvrir>Demander une place</button>`;
  } else if (ouverte){
    actions = `<p class="so-etat">Complet.</p>`;
  }
  const cab = cabanes.find(c => c.id === s.cabId);
  return `<article class="sortie carte-box${s.statut !== "ouverte" ? " " + s.statut : ""}" data-sid="${s.id}">
    <div class="so-h"><div class="so-date" aria-hidden="true"><b>${new Date(s.debut + "T12:00:00").getDate()}</b><span>${new Date(s.debut + "T12:00:00").toLocaleDateString("fr-FR", {month:"short"})}</span></div>
      <div class="so-t"><h3>${cab ? `<button class="linkbtn" type="button" data-so-cab="${esc(cab.id)}">${esc(s.cabNom)}</button>` : esc(s.cabNom)}</h3>
        <div class="hint">${esc(datesSortie(s))}${cab && cab.alt != null ? " · " + fmtAlt(cab.alt) : ""}${cab && cab.massif ? " · " + esc(cab.massif) : ""}${s.niveau ? ` · <span class="tag">${esc(s.niveau)}</span>` : ""}</div></div>
      ${jauge}</div>
    ${etat}<p class="so-texte">${esc(s.texte)}</p>
    <div class="so-gens"><span class="so-orga">${avatarDe(s.auteur)}<span><small>Organisée par</small><b>${esc(s.auteur.pseudo)}</b>${s.auteur.titre ? `<small>${esc(s.auteur.titre)}</small>` : ""}</span></span>
      ${s.participants.length ? `<span class="so-part"><small>Avec</small>${s.participants.map(p => avatarDe(p, "pt")).join("")}<span class="sr">${s.participants.map(p => esc(p.pseudo)).join(", ")}</span></span>` : ""}</div>
    ${actions}
    ${!s.estAuteur && ouverte ? `<button class="linkbtn so-signal" type="button" data-so-signaler><svg width="13" height="13" aria-hidden="true"><use href="#i-flag"/></svg> Signaler l'annonce</button>` : ""}
  </article>`;
}
function formSortieHtml(){
  const auj_ = auj(), liste = [...cabanes].filter(c => !estFermee(c)).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  return `<form class="carte-box so-proposer" id="soForm">
    <h3>Proposer une sortie</h3>
    <div class="f"><label for="so-cab">Cabane</label><select id="so-cab" required><option value="">Choisir la cabane…</option>${liste.map(c => `<option value="${esc(c.id)}"${c.id === sorties.formCab ? " selected" : ""}>${esc(c.nom)}${c.massif ? " · " + esc(c.massif) : ""}</option>`).join("")}</select></div>
    <div class="row"><div class="f"><label for="so-debut">Départ</label><input type="date" id="so-debut" min="${auj_}" required></div>
      <div class="f"><label for="so-fin">Retour</label><input type="date" id="so-fin" min="${auj_}"></div></div>
    <div class="row"><div class="f"><label for="so-places">Je cherche</label><select id="so-places">${[1,2,3,4,5,6,7,8].map(n => `<option value="${n}"${n === 2 ? " selected" : ""}>${n} personne${n > 1 ? "s" : ""}</option>`).join("")}</select></div>
      <div class="f"><label for="so-niveau">Rythme</label><select id="so-niveau"><option value="">Non précisé</option><option>Tranquille</option><option>Sportif</option><option>Montagnard confirmé</option></select></div></div>
    <div class="f"><label for="so-texte">La sortie</label><textarea id="so-texte" rows="4" maxlength="1500" required placeholder="L'itinéraire prévu, l'heure de départ, ce que tu proposes (covoiturage, repas partagé…), ce que tu attends des autres."></textarea></div>
    <div class="f"><label for="so-contact">Comment te joindre ? <small>(montré seulement aux personnes que tu acceptes)</small></label><input id="so-contact" maxlength="160" required></div>
    <label class="ck"><input type="checkbox" id="so-majeur" required> J'ai 18 ans ou plus, et chacun reste responsable de lui-même</label>
    <label class="ck"><input type="checkbox" id="so-particuliers" required> Sortie entre particuliers : pas de guide payant, pas d'argent en jeu hormis des frais partagés</label>
    <p class="hint">Ton annonce sera relue avant d'être visible. Pense à prévenir un proche de ton itinéraire.</p>
    <p class="erreur" id="soErr" hidden></p>
    <div class="row-btn"><button class="btn primary" type="submit">Envoyer l'annonce</button><button class="btn ghost" type="button" id="soAnnuler">Annuler</button></div>
  </form>`;
}
async function rendreSorties(){
  const z = $("#sortiesCorps"); if (!z) return;
  const regles = `<details class="so-regles"${lsGet("cabanes-sorties-regles-lues") ? "" : " open"}><summary>Les règles des sorties partagées</summary>
    <ul>${REGLES_SORTIES.map(([ic, t, x]) => `<li><svg aria-hidden="true"><use href="#${ic}"/></svg><span><b>${t}.</b> ${x}</span></li>`).join("")}</ul></details>`;
  if (!compte.pret){ z.innerHTML = regles + `<p class="hint">Chargement…</p>`; return; }
  if (!compte.ouvert){ z.innerHTML = regles + `<div class="carte-box so-vide"><p>Les sorties partagées s'ouvriront avec les comptes du site.</p></div>`; return; }
  if (!compte.moi){
    z.innerHTML = regles + `<div class="carte-box so-vide"><svg aria-hidden="true"><use href="#i-groupe"/></svg><h3>Connecte-toi pour voir les sorties</h3>
      <p>Les annonces ne sont visibles que des membres : on ne publie pas à tout le monde qui dort où, et quand.</p>
      <a class="btn primary" href="/api/connexion/google?retour=${encodeURIComponent("/#sorties")}">Se connecter avec Google</a></div>`;
    return;
  }
  if (sorties.liste == null && !sorties.erreur){ z.innerHTML = regles + `<p class="hint">Chargement des sorties…</p>`; await chargerSorties(); if (pageCourante !== "sorties") return; }
  const l = sorties.liste || [];
  const avenir = l.filter(s => s.statut === "ouverte" && !s.estAuteur), mes = l.filter(s => s.estAuteur || s.maDemande);
  const vue = sorties.vue === "mes" ? mes : avenir, n = aTraiter();
  z.innerHTML = regles + `
    <div class="so-barre"><div class="tabs2" role="tablist" aria-label="Sorties">
      <button type="button" role="tab" data-so-vue="avenir" aria-selected="${sorties.vue !== "mes"}">À rejoindre <span class="lc">${avenir.length}</span></button>
      <button type="button" role="tab" data-so-vue="mes" aria-selected="${sorties.vue === "mes"}">Mes sorties <span class="lc">${mes.length}</span>${n ? `<span class="badge-mod">${n}</span>` : ""}</button></div>
      <button class="btn primary" type="button" id="soNouvelle"><svg><use href="#i-plus"/></svg>Proposer une sortie</button></div>
    <div id="soFormZone">${sorties.formCab != null && sorties.formOuvert ? formSortieHtml() : ""}</div>
    ${sorties.erreur ? `<p class="hint">${esc(sorties.erreur)}</p>` : ""}
    <div class="so-liste">${vue.length ? vue.map(sortieCarte).join("")
      : `<div class="carte-box so-vide"><svg aria-hidden="true"><use href="#i-groupe"/></svg><p>${sorties.vue === "mes" ? "Tu n'as encore proposé ni rejoint aucune sortie." : "Pas encore de sortie à rejoindre. Lance la première : choisis une cabane qui te fait envie et propose une date."}</p></div>`}</div>`;
  brancherSorties();
}
function brancherSorties(){
  const z = $("#sortiesCorps"); if (!z) return;
  const rg = z.querySelector(".so-regles"); if (rg) rg.addEventListener("toggle", () => lsSet("cabanes-sorties-regles-lues", "1"));
  z.querySelectorAll("[data-so-vue]").forEach(b => b.onclick = () => { sorties.vue = b.dataset.soVue; rendreSorties(); });
  const nv = $("#soNouvelle"); if (nv) nv.onclick = () => ouvrirFormSortie(sorties.formCab || "");
  const f = $("#soForm");
  if (f){
    $("#soAnnuler").onclick = () => { sorties.formOuvert = false; rendreSorties(); };
    $("#so-debut").onchange = () => { if (!$("#so-fin").value || $("#so-fin").value < $("#so-debut").value) $("#so-fin").value = $("#so-debut").value; $("#so-fin").min = $("#so-debut").value; };
    f.onsubmit = async e => { e.preventDefault();
      const c = cabanes.find(x => x.id === $("#so-cab").value), err = $("#soErr");
      const corps = {cabId: c ? c.id : "", cabNom: c ? c.nom : "", debut: $("#so-debut").value, fin: $("#so-fin").value || $("#so-debut").value, places: +$("#so-places").value,
        niveau: $("#so-niveau").value, texte: $("#so-texte").value.trim(), contact: $("#so-contact").value.trim(), majeur: $("#so-majeur").checked, entreParticuliers: $("#so-particuliers").checked};
      const b = f.querySelector("[type=submit]"); b.disabled = true;
      const r = await api("/api/sorties", {method:"POST", body: JSON.stringify(corps)}).catch(() => ({ok:false, d:{erreur:"Pas de connexion pour le moment."}}));
      b.disabled = false;
      if (!r.ok){ err.hidden = false; err.textContent = r.d.erreur || "L'annonce n'a pas pu être envoyée."; return; }
      sorties.formOuvert = false; sorties.vue = "mes"; await chargerSorties(true); rendreSorties();
      toast("Annonce envoyée : elle sera visible après relecture", 4500); };
  }
  z.querySelectorAll("[data-sid]").forEach(el => {
    const sid = +el.dataset.sid, s = (sorties.liste || []).find(x => x.id === sid); if (!s) return;
    const agir = async (chemin, opts, msg) => { const r = await api(chemin, opts).catch(() => ({ok:false, d:{}}));
      if (!r.ok){ toast(r.d.erreur || "L'action n'a pas abouti. Réessaie."); return false; }
      await chargerSorties(true); rendreSorties(); if (msg) toast(msg); return true; };
    const cb = el.querySelector("[data-so-cab]"); if (cb) cb.onclick = () => { allerPage("carte"); ouvrirDetail(cb.dataset.soCab, true); };
    const o = el.querySelector("[data-so-ouvrir]"); if (o) o.onclick = () => { sorties.ouvertes.add(sid); rendreSorties(); setTimeout(() => { const t = $(`#sd-msg-${sid}`); if (t) t.focus(); }, 30); };
    const fe = el.querySelector("[data-so-fermer]"); if (fe) fe.onclick = () => { sorties.ouvertes.delete(sid); rendreSorties(); };
    const fd = el.querySelector("[data-so-demande]");
    if (fd) fd.onsubmit = async e => { e.preventDefault();
      const ok = await agir(`/api/sorties/${sid}/demande`, {method:"POST", body: JSON.stringify({message: $(`#sd-msg-${sid}`).value.trim(), contact: $(`#sd-ct-${sid}`).value.trim(), majeur: fd.querySelector("[data-so-majeur]").checked})},
        `Demande envoyée à ${s.auteur.pseudo}`);
      if (ok) sorties.ouvertes.delete(sid); };
    const rt = el.querySelector("[data-so-retirer]"); if (rt) rt.onclick = () => agir(`/api/sorties/${sid}/demande`, {method:"DELETE"}, "C'est noté : tu n'es plus sur cette sortie");
    el.querySelectorAll("[data-so-dec]").forEach(b => b.onclick = () => { const iid = b.closest("[data-iid]").dataset.iid;
      agir(`/api/sorties/${sid}/demandes/${iid}`, {method:"POST", body: JSON.stringify({decision: b.dataset.soDec})}, b.dataset.soDec === "accepter" ? "Accepté : vous voyez maintenant vos coordonnées" : "Demande refusée"); });
    const an = el.querySelector("[data-so-annuler]");
    if (an) an.onclick = () => { if (!an.dataset.sur){ an.dataset.sur = "1"; an.textContent = "Confirmer l'annulation"; return; } agir(`/api/sorties/${sid}/annuler`, {method:"POST", body:"{}"}, "Sortie annulée"); };
    const sg = el.querySelector("[data-so-signaler]");
    if (sg) sg.onclick = async () => { if (!sg.dataset.sur){ sg.dataset.sur = "1"; sg.textContent = "Confirmer le signalement"; return; }
      const r = await api(`/api/sorties/${sid}/signaler`, {method:"POST", body: JSON.stringify({motif: "Signalée depuis le site"})}).catch(() => ({ok:false}));
      sg.textContent = r.ok ? "Merci, la modération va regarder." : "Le signalement n'est pas parti."; sg.disabled = true; };
  });
}
function ouvrirFormSortie(cabId){
  sorties.formCab = cabId || ""; sorties.formOuvert = true;
  if (pageCourante !== "sorties") allerPage("sorties"); else rendreSorties();
  setTimeout(() => { const f = $("#soForm"); if (f){ f.scrollIntoView({block:"start", behavior:"smooth"}); (cabId ? $("#so-debut") : $("#so-cab")).focus({preventScroll:true}); } }, 60);
}
/* Dans la fiche : les sorties prévues vers cette cabane */
async function rendreSortiesFiche(c){
  const z = $("#detSorties"); if (!z || !modePartage) return;
  const invite = `<button class="btn soft sm" type="button" data-so-ici><svg><use href="#i-groupe"/></svg>Proposer une sortie ici</button>`;
  if (!compte.ouvert){ z.innerHTML = ""; return; }
  if (!compte.moi){ z.innerHTML = `<div class="blk so-fiche"><h4>Sorties partagées</h4><p class="hint">Envie de compagnie pour monter ? <button class="linkbtn" type="button" data-page="sorties">Les sorties partagées</button> sont ouvertes aux membres connectés.</p></div>`; return; }
  await chargerSorties();
  if (selId !== c.id || !$("#detSorties")) return;
  const l = (sorties.liste || []).filter(s => s.cabId === c.id && (s.statut === "ouverte" || s.estAuteur));
  $("#detSorties").innerHTML = `<div class="blk so-fiche"><h4>Sorties prévues ici <span class="lc">${l.length || ""}</span></h4>
    ${l.length ? `<ul>${l.map(s => `<li><button type="button" class="so-mini" data-so-voir="${s.id}"><b>${esc(datesSortie(s))}</b><span>${s.acceptes}/${s.places} · par ${esc(s.auteur.pseudo)}${s.statut === "attente" ? " · en relecture" : ""}</span></button></li>`).join("")}</ul>`
      : `<p class="hint">Personne n'a encore proposé de sortie vers cette cabane.</p>`}${invite}</div>`;
  $("#detSorties").querySelectorAll("[data-so-voir]").forEach(b => b.onclick = () => { sorties.vue = (sorties.liste || []).find(s => s.id === +b.dataset.soVoir)?.estAuteur ? "mes" : "avenir"; allerPage("sorties");
    setTimeout(() => { const a = document.querySelector(`[data-sid="${b.dataset.soVoir}"]`); if (a){ a.scrollIntoView({block:"center"}); a.classList.add("flash"); } }, 80); });
  const ici = $("#detSorties [data-so-ici]"); if (ici) ici.onclick = () => ouvrirFormSortie(c.id);
}

async function chargerCompte(){
  if (!modePartage || location.protocol === "file:") { compte.pret = true; return; }
  try {
    const r = await api("/api/moi");
    compte = {ouvert: !!r.d.ouvert, photos: !!r.d.photos, moi: r.d.compte || null, pret: true};
    if (compte.moi) await fusionnerCarnet();
    if (compte.ouvert && modePartage) integrerPubliees((await api("/api/publiees")).d.contributions || []);
    if (compte.moi && compte.moi.role === "moderation") Promise.all([api("/api/moderation"), api("/api/admin/sorties?statut=attente")])
      .then(([r, rs]) => badgeModeration((r.ok ? (r.d.attente || []).length : 0) + (rs.ok ? (rs.d.sorties || []).length : 0))).catch(() => {});
  } catch(e){ compte = {ouvert:false, moi:null, pret:true}; }
  const pc = $("#partCompte");
  if (pc){ pc.hidden = !compte.ouvert;
    pc.innerHTML = compte.moi ? `Connecté : ta contribution part directement, signée du pseudo que tu indiques.`
      : `<button class="linkbtn" type="button" data-page="profil">Connecte-toi</button> pour envoyer en un clic. Sinon, ta messagerie s'ouvre avec le message prêt.`; }
  if (!$("#pageProfil").hidden) rendreProfil();
  if (compte.moi && modePartage) chargerSorties().then(() => { if (pageCourante === "sorties") rendreSorties(); if (selId && vueCourante === "detail"){ const c = cabanes.find(x => x.id === selId); if (c) rendreSortiesFiche(c); } });
  else if (pageCourante === "sorties") rendreSorties();
}
/* Avis et signalements validés en ligne : ils rejoignent les fiches, comme ceux que Corantin publie depuis son carnet */
function integrerPubliees(l){
  let n = 0;
  // on repart de la liste du serveur : un avis corrigé, retiré ou dont les photos ont changé est à jour
  for (const cab of cabanes){ const a = cab.avisV.length, b = cab.sigV.length;
    cab.avisV = cab.avisV.filter(x => !/^w\d+$/.test(x.id)); cab.sigV = cab.sigV.filter(x => !/^w\d+$/.test(x.id)); n += a - cab.avisV.length + b - cab.sigV.length;
    const web = cab.photos.filter(id => photosDB.get(id)?.web); if (web.length){ cab.photos = cab.photos.filter(id => !photosDB.get(id)?.web); web.forEach(id => photosDB.delete(id)); n++; } }
  // les photos publiées des randonneurs rejoignent celles de la fiche : carrousel en tête, vignettes sous l'avis, visionneuse
  const ajouterPhotosWeb = (cab, x) => { for (const u of (x.photos || []).filter(u => /^\/api\/photo\/publiees\//.test(u))){
    const id = "web-" + u.split("/").slice(-2).join("-"); photosDB.set(id, {id, web: true, url: u, thumb: u, cabaneId: cab.id, avisId: x.id, visiteId: null, legende: "", auteur: x.pseudo || "", date: x.date ? x.date + "-15" : ""});
    if (!cab.photos.includes(id)) cab.photos.push(id); } };
  for (const x of l){
    const cab = cabanes.find(c => c.id === x.cabId); if (!cab) continue;
    if (x.t === "avis" && !cab.avisV.some(a => a.id === x.id)){ cab.avisV.push({id:x.id, pseudo:x.pseudo, date:x.date, note:+x.note || 0, reco:x.reco ?? null, texte:x.texte || ""}); ajouterPhotosWeb(cab, x); n++; }
    if (x.t === "sig" && !cab.sigV.some(a => a.id === x.id)){
      cab.sigV.push({id:x.id, pseudo:x.pseudo, date:x.date, etat:x.etat || "", pb:x.pb || [], texte:x.texte || ""}); ajouterPhotosWeb(cab, x); n++;
      const dEtat = etatConstate(cab);
      if (x.etat && ETAT_VERS_FICHE[x.etat] && (!dEtat || x.date + "-15" >= dEtat)) cab.etat = ETAT_VERS_FICHE[x.etat];
    }
  }
  if (n) rendre();
}
/* Au moment de la connexion : on réunit le carnet de ce navigateur et celui du compte, sans rien perdre */
async function fusionnerCarnet(){
  const r = await api("/api/carnet"); if (!r.ok) return;
  const c = r.d.carnet || {};
  if (!profil.pseudo && c.pseudo) profil.pseudo = c.pseudo;
  if (!profil.titre && c.titre) profil.titre = c.titre;
  if (!profil.photo && c.photo) profil.photo = c.photo;
  if (!(profil.vitrine || []).length && (c.vitrine || []).length) profil.vitrine = c.vitrine;
  for (const [k, v] of Object.entries(c.medailles || {})){ const l = profil.medailles[k]; if (!l || (v.niv || 0) > (l.niv || 0)) profil.medailles[k] = {...v}; }
  (c.favoris || []).forEach(id => favoris.add(id));
  for (const t of (c.traces || [])) if (t && t.cab && !traces.some(x => x.cab === t.cab)) traces.push(t);
  lsSet(KEY_TRACES, JSON.stringify(traces));
  lsSet(KEY_PROFIL, JSON.stringify(profil)); lsSet(KEY_FAVS, JSON.stringify([...favoris])); majAvatar();
  envoyerCarnet(true);
}
let carnetTimer = null;
function envoyerCarnet(tout_de_suite){
  try { if (!compte.moi) return; } catch(e){ return; }   /* appelée avant que les comptes soient chargés */
  clearTimeout(carnetTimer);
  carnetTimer = setTimeout(async () => {
    const corps = JSON.stringify({pseudo:profil.pseudo, titre:profil.titre, medailles:profil.medailles, favoris:[...favoris], traces, photo:profil.photo || "", vitrine:profil.vitrine || []});
    const r = await api("/api/carnet", {method:"PUT", body:corps}).catch(() => ({ok:false}));
    if (!r.ok) toast("Ton carnet n'a pas pu être enregistré en ligne. Il reste dans ce navigateur.");
  }, tout_de_suite ? 0 : 1200);
}
function blocCompte(){
  const local = `<p class="note-compte"><svg aria-hidden="true"><use href="#i-info"/></svg><span>Ton profil est enregistré dans ce navigateur.${compte.ouvert ? "" : " Les comptes en ligne arriveront bientôt."}</span></p>`;
  if (!compte.ouvert) return local;
  if (!compte.moi) return `<section class="compte carte-box"><div><b>Retrouve ton carnet sur tous tes appareils</b>
      <p class="hint">Connecte-toi avec Google : ton pseudo, tes médailles et tes favoris te suivent. On ne garde que ton adresse e-mail (jamais affichée) et ce carnet.</p></div>
      <a class="btn primary" href="/api/connexion/google?retour=${encodeURIComponent("/#profil")}">Se connecter avec Google</a></section>`;
  return `<section class="compte carte-box"><div><b>Connecté · ${esc(compte.moi.emailMasque)}</b>
      <p class="hint">Ton carnet est enregistré en ligne et dans ce navigateur.</p></div>
      <div class="envoi"><button class="btn ghost" type="button" id="cpDeco">Se déconnecter</button><button class="btn ghost danger" type="button" id="cpSuppr">Supprimer mon compte</button></div></section>`;
}
/* ================= Administration (réservée aux adresses MODERATION) ================= */
let adOnglet = "attente";
function badgeModeration(n){
  const nav = document.querySelector('#tabs [data-page="profil"]'); if (!nav) return;
  let b = nav.querySelector(".badge-mod"); if (!n){ if (b) b.remove(); return; }
  if (!b){ b = document.createElement("span"); b.className = "badge-mod"; nav.appendChild(b); }
  b.textContent = n; b.setAttribute("aria-label", `${n} à modérer`);
}
const dateFr = d => d ? new Date(d).toLocaleDateString("fr-FR") : "";
async function chargerAdmin(onglet){
  const z = $("#adCorps"); if (!z) return;
  if (onglet === "sauvegarde"){
    z.innerHTML = `<p>Tout ce qui est en ligne (avis, signalements, propositions, membres et leurs carnets) dans un fichier, à garder chez toi.
      Les photos restent dans le stockage Cloudflare : le fichier donne leurs noms.</p>
      <p class="hint">Le fichier contient les adresses e-mail des membres : garde-le pour toi.</p>
      <a class="btn primary" href="/api/admin/sauvegarde" download>Télécharger la sauvegarde</a>`;
    return;
  }
  if (onglet === "sorties"){
    const r = await api("/api/admin/sorties?statut=ouverte").catch(() => ({ok:false, d:{}}));
    if (!r.ok){ z.innerHTML = `<p class="hint">Impossible de charger les sorties.</p>`; return; }
    const l = (r.d.sorties || []).sort((a, b) => b.signalements.length - a.signalements.length || a.debut.localeCompare(b.debut));
    z.innerHTML = `<p class="hint">Les annonces publiées, les plus signalées en premier. Retirer une annonce la cache aux membres.</p>${!l.length ? `<p class="hint">Aucune sortie publiée.</p>` : ""}
      ${l.map(s => `<article class="mod carte-box${s.signalements.length ? " signalee" : ""}" data-ads="${s.id}"><div class="mod-h"><b>${esc(s.cabNom)}</b><span class="hint">${esc(datesSortie(s))} · ${s.acceptes}/${s.places} · par ${esc(s.auteur.pseudo)}</span></div>
        ${s.signalements.length ? `<p class="alerte">${s.signalements.length} signalement${s.signalements.length > 1 ? "s" : ""}</p>` : ""}<p>${esc(s.texte)}</p>
        <div class="envoi"><button class="btn ghost danger" type="button" data-ads-retirer>Retirer l'annonce</button></div></article>`).join("")}`;
    z.querySelectorAll("[data-ads-retirer]").forEach(b => b.onclick = async () => { const r2 = await api(`/api/admin/sorties/${b.closest("[data-ads]").dataset.ads}`, {method:"POST", body: JSON.stringify({statut: "retiree"})}).catch(() => ({ok:false}));
      toast(r2.ok ? "Annonce retirée" : "Action impossible"); chargerAdmin("sorties"); });
    return;
  }
  if (onglet === "membres"){
    const r = await api("/api/admin/comptes").catch(() => ({ok:false, d:{}}));
    if (!r.ok){ z.innerHTML = `<p class="hint">${esc(r.d.erreur || "Impossible de charger les membres.")}</p>`; return; }
    const l = r.d.comptes || [];
    z.innerHTML = `<p class="hint">${l.length} membre${l.length > 1 ? "s" : ""}. Un membre bloqué est déconnecté et ne peut plus rien envoyer ; ses avis déjà publiés restent (retire-les dans « Publiés » si besoin).</p>
      <div class="ad-membres">${l.map(c => `<div class="ad-membre${c.role === "bloque" ? " bloque" : ""}" data-cpt="${c.id}">
        <div><b>${esc(c.pseudo || "sans pseudo")}</b> <span class="hint">${esc(c.emailMasque)}</span>${c.role === "moderation" ? ` <span class="tag">administration</span>` : c.role === "bloque" ? ` <span class="tag alerte">bloqué</span>` : ""}
          <div class="hint">Inscrit le ${dateFr(c.cree)} · vu le ${dateFr(c.vu)} · ${c.contributions} contribution${c.contributions > 1 ? "s" : ""}, ${c.publiees} publiée${c.publiees > 1 ? "s" : ""}</div></div>
        ${c.role === "moderation" ? "" : `<button class="btn ghost sm${c.role === "bloque" ? "" : " danger"}" type="button" data-bloque="${c.role === "bloque" ? 0 : 1}">${c.role === "bloque" ? "Débloquer" : "Bloquer"}</button>`}</div>`).join("")}</div>`;
    z.querySelectorAll("[data-bloque]").forEach(b => b.onclick = async () => {
      const id = b.closest("[data-cpt]").dataset.cpt, bloque = b.dataset.bloque === "1";
      const r2 = await api(`/api/admin/comptes/${id}`, {method: "POST", body: JSON.stringify({bloque})}).catch(() => ({ok:false, d:{}}));
      toast(r2.ok ? (bloque ? "Membre bloqué" : "Membre débloqué") : (r2.d.erreur || "Action impossible"));
      chargerAdmin("membres");
    });
    return;
  }
  // Publiés, ou retirés et refusés
  const statuts = onglet === "retires" ? ["retiree", "refusee", "traitee"] : ["publiee"];
  const lots = await Promise.all(statuts.map(st => api(`/api/admin/contributions?statut=${st}`).catch(() => ({ok:false, d:{}}))));
  if (lots.some(r => !r.ok)){ z.innerHTML = `<p class="hint">Impossible de charger la liste.</p>`; return; }
  const l = lots.flatMap(r => r.d.contributions || []).sort((a, b) => b.id - a.id);
  const ETIQ = {publiee: "en ligne", retiree: "retiré du site", refusee: "refusé", traitee: "traité dans le carnet"};
  z.innerHTML = `<div class="f"><input type="search" id="adFiltre" placeholder="Filtrer : cabane, pseudo, mot…" aria-label="Filtrer la liste"></div>
    ${!l.length ? `<p class="hint">${onglet === "retires" ? "Rien de retiré ni de refusé." : "Rien de publié pour l'instant."}</p>` : ""}
    <div id="adListe">${l.map(x => {
      const cab = cabanes.find(c => c.id === x.cabId), nomCab = cab ? cab.nom : (x.cab || (x.prop && x.prop.nom) || "");
      const ph = (x.photos || []);
      return `<article class="mod carte-box" data-adc="${x.id}" data-cherche="${esc((nomCab + " " + x.pseudo + " " + (x.texte || "")).toLowerCase())}">
        <div class="mod-h"><b>${esc(TYPES_MOD[x.t] || x.t)}</b>${nomCab ? ` · ${esc(nomCab)}` : ""}<span class="hint">envoyé le ${dateFr(x.cree)} · ${esc(ETIQ[x.statut] || x.statut)}${x.corrige ? " · corrigé" : ""}</span></div>
        <div class="ad-champs">
          <div class="f"><label>Pseudo</label><input data-champ="pseudo" value="${esc(x.pseudo)}" maxlength="40"></div>
          ${x.t === "avis" ? `<div class="f"><label>Note</label><select data-champ="note">${[0,1,2,3,4,5].map(n => `<option value="${n}"${+x.note === n ? " selected" : ""}>${n ? n + " / 5" : "sans note"}</option>`).join("")}</select></div>` : ""}
          ${x.t === "sig" ? `<div class="f"><label>État</label><select data-champ="etat">${["", "Bon", "Moyen", "Dégradé"].map(v => `<option${x.etat === v ? " selected" : ""}>${v}</option>`).join("")}</select></div>` : ""}
        </div>
        <div class="f"><label>Texte</label><textarea data-champ="texte" rows="3">${esc(x.texte || "")}</textarea></div>
        ${ph.length ? `<div class="galerie">${ph.map(k => `<span class="ad-ph"><a class="vig" href="/api/photo/${esc(k)}" target="_blank" rel="noopener"><img src="/api/photo/${esc(k)}" alt="Photo" loading="lazy"></a><button class="linkbtn danger" type="button" data-sansph="${esc(k)}">Retirer la photo</button></span>`).join("")}</div>` : ""}
        <div class="envoi">
          <button class="btn primary" type="button" data-adact="enregistrer">Enregistrer</button>
          ${x.statut === "publiee" ? `<button class="btn ghost" type="button" data-adact="retiree">Retirer du site</button>` : ["avis", "sig"].includes(x.t) ? `<button class="btn ghost" type="button" data-adact="publiee">Remettre en ligne</button>` : ""}
          <button class="btn ghost danger" type="button" data-adact="supprimer">Supprimer définitivement</button>
        </div></article>`; }).join("")}</div>`;
  $("#adFiltre").oninput = e => { const q = e.target.value.trim().toLowerCase(); z.querySelectorAll("[data-adc]").forEach(a => a.hidden = q && !a.dataset.cherche.includes(q)); };
  z.querySelectorAll("[data-adc]").forEach(el => {
    const id = el.dataset.adc, val = k => { const f = el.querySelector(`[data-champ="${k}"]`); return f ? f.value : undefined; };
    const envoyer = async corps => { const r2 = await api(`/api/admin/contributions/${id}`, {method: "POST", body: JSON.stringify(corps)}).catch(() => ({ok:false, d:{}})); if (!r2.ok) toast(r2.d.erreur || "L'action n'a pas été enregistrée."); return r2.ok; };
    el.querySelectorAll("[data-sansph]").forEach(b => b.onclick = async () => { if (await envoyer({action: "modifier", supprimerPhoto: b.dataset.sansph})){ toast("Photo retirée et effacée"); rafraichirPubliees(); chargerAdmin(onglet); } });
    el.querySelectorAll("[data-adact]").forEach(b => b.onclick = async () => {
      const a = b.dataset.adact;
      if (a === "enregistrer"){ if (await envoyer({action: "modifier", pseudo: val("pseudo"), texte: val("texte"), note: val("note"), etat: val("etat")})){ toast("Modifications enregistrées"); rafraichirPubliees(); } return; }
      if (a === "supprimer"){
        if (b.dataset.sur !== "1"){ b.dataset.sur = "1"; b.textContent = "Sûr ? Cliquer encore pour supprimer"; setTimeout(() => { b.dataset.sur = ""; b.textContent = "Supprimer définitivement"; }, 4000); return; }
        const r2 = await api(`/api/admin/contributions/${id}`, {method: "DELETE"}).catch(() => ({ok:false, d:{}}));
        toast(r2.ok ? "Supprimé, photos comprises" : "Suppression impossible"); rafraichirPubliees(); return chargerAdmin(onglet);
      }
      if (await envoyer({action: "statut", statut: a})){ toast(a === "retiree" ? "Retiré du site (gardé ici)" : "Remis en ligne"); rafraichirPubliees(); chargerAdmin(onglet); }
    });
  });
}
const TYPES_MOD = {sortie:"Sortie partagée", avis:"Avis", sig:"Signalement", corr:"Correction", prop:"Proposition de cabane", culture:"Texte pour le coin culture"};
/* Relire les avis publiés sans le cache (après une décision de l'administration) */
async function rafraichirPubliees(){
  const r = await fetch("/api/publiees", {cache: "no-store", credentials: "same-origin"}).then(x => x.json()).catch(() => null);
  if (r && Array.isArray(r.contributions)) integrerPubliees(r.contributions);
}
/* Les demandes rangées par type : nouvelles cabanes, modifications, avis, signalements, autres */
const GROUPES_MOD = [["tout", "Tout", () => true], ["cabanes", "Nouvelles cabanes", x => x.t === "prop"], ["modifs", "Modifications", x => x.t === "corr"],
  ["avis", "Avis", x => x.t === "avis"], ["sig", "Signalements", x => x.t === "sig"], ["sorties", "Sorties", x => x.t === "sortie"], ["autres", "Autres", x => !["prop", "corr", "avis", "sig", "sortie"].includes(x.t)]];
let modGroupe = "tout";
async function chargerModeration(){
  const z = $("#modListe"); if (!z) return;
  const [r, rs] = await Promise.all([api("/api/moderation").catch(() => ({ok:false, d:{}})), api("/api/admin/sorties?statut=attente").catch(() => ({ok:false, d:{}}))]);
  if (!r.ok){ z.innerHTML = `<p class="hint">${esc(r.d.erreur || "Impossible de charger la file de modération.")}</p>`; return; }
  const l = [...(r.d.attente || []), ...(rs.ok ? rs.d.sorties || [] : []).map(so => ({...so, t: "sortie", sid: so.id, id: "so" + so.id, pseudo: so.auteur.pseudo, cree: so.cree, cab: so.cabNom}))];
  $("#modN").textContent = l.length ? `(${l.length})` : ""; badgeModeration(l.length);
  const grp = GROUPES_MOD.find(g => g[0] === modGroupe) || GROUPES_MOD[0], vis = l.filter(grp[2]);
  const chips = l.length ? `<div class="chips mod-groupes" role="group" aria-label="Type de demande">${GROUPES_MOD.map(([k, lab, f]) => { const n = l.filter(f).length;
    return `<button type="button" class="chip${k === modGroupe ? " on" : ""}" data-mgrp="${k}" aria-pressed="${k === modGroupe}"${!n && k !== "tout" ? " disabled" : ""}>${lab} <b>${n}</b></button>`; }).join("")}</div>` : "";
  z.innerHTML = chips + (!l.length ? `<p class="hint">Rien à relire pour l'instant.</p>` : !vis.length ? `<p class="hint">Rien de ce type en attente.</p>` : vis.map(x => {
    const cab = cabanes.find(c => c.id === x.cabId), nomCab = cab ? cab.nom : (x.cab || "");
    const details = [x.note ? `Note : ${x.note} / 5` : "", x.reco === true ? "Recommande" : x.reco === false ? "Ne recommande pas" : "", x.etat ? `État : ${x.etat}` : "",
      (x.pb || []).length ? `Remarqué : ${x.pb.join(", ")}` : "", (x.quoi || []).length ? `À corriger : ${x.quoi.join(", ")}` : "",
      x.prop ? `${x.prop.nom}${x.prop.massif ? " · " + x.prop.massif : ""}${x.prop.alt ? " · " + x.prop.alt + " m" : ""}` : "",
      x.culture ? `« ${x.culture.titre} »${x.culture.source ? " · source : " + x.culture.source : ""}` : "", x.date ? `Passage : ${x.date}` : ""].filter(Boolean).join(" · ");
    if (x.t === "sortie") return `<article class="mod carte-box" data-mod-sortie="${x.sid}"><div class="mod-h"><b>Sortie partagée</b> · ${esc(x.cabNom)}<span class="hint">par ${esc(x.pseudo)}, ${dateFr(x.cree)}</span></div>
      <p class="hint">${esc(datesSortie(x))} · cherche ${x.places} personne${x.places > 1 ? "s" : ""}${x.niveau ? " · " + esc(x.niveau) : ""}</p><p>${esc(x.texte)}</p>
      <div class="envoi"><button class="btn primary" type="button" data-sdec="ouverte">Publier l'annonce</button><button class="btn ghost danger" type="button" data-sdec="refusee">Refuser</button></div></article>`;
    const direct = ["avis", "sig"].includes(x.t);
    const liens = [cab ? `<button class="linkbtn" type="button" data-mfiche="${esc(cab.id)}">Ouvrir la fiche</button>` : "",
      x.prop && x.prop.lat != null ? `<button class="linkbtn" type="button" data-mpos="${x.prop.lat},${x.prop.lng}" data-mnom="${esc(x.prop.nom)}">Voir l'emplacement sur la carte</button>` : "",
      x.prop && /^https:\/\/(www\.)?(refuges\.info|pyrenees-refuges\.com)\//.test(x.prop.lien || "") ? `<a class="linkbtn" href="${esc(x.prop.lien)}" target="_blank" rel="noopener">Sa fiche sur ${esc(new URL(x.prop.lien).hostname.replace("www.", ""))}</a>` : ""].filter(Boolean).join(" · ");
    return `<article class="mod carte-box" data-mod="${x.id}"><div class="mod-h"><b>${esc(TYPES_MOD[x.t] || x.t)}</b>${nomCab ? ` · ${esc(nomCab)}` : ""}<span class="hint">par ${esc(x.pseudo)}, ${new Date(x.cree).toLocaleDateString("fr-FR")}</span></div>
      ${liens ? `<p class="mod-liens">${liens}</p>` : ""}
      ${details ? `<p class="hint">${esc(details)}</p>` : ""}${x.texte ? `<p>${esc(x.texte)}</p>` : ""}
      ${(x.photos || []).length ? `<div class="galerie">${x.photos.filter(k => /^attente\//.test(k)).map(k => `<a class="vig" href="/api/photo/${esc(k)}" target="_blank" rel="noopener"><img src="/api/photo/${esc(k)}" alt="Photo jointe" loading="lazy"></a>`).join("")}</div><p class="hint">Les photos sont publiées avec le message, ou effacées s'il est refusé.</p>` : ""}
      <div class="envoi">${direct ? `<button class="btn primary" type="button" data-dec="publier">Publier</button>`
        : `<button class="btn ghost" type="button" data-code>Copier le code pour mon carnet</button><button class="btn primary" type="button" data-dec="publier">Marquer comme traitée</button>`}
        <button class="btn ghost danger" type="button" data-dec="refuser">Refuser</button></div></article>`;
  }).join(""));
  z.querySelectorAll("[data-mgrp]").forEach(b => b.onclick = () => { modGroupe = b.dataset.mgrp; chargerModeration(); });
  z.querySelectorAll("[data-mod-sortie] [data-sdec]").forEach(b => b.onclick = async () => { b.disabled = true;
    const r2 = await api(`/api/admin/sorties/${b.closest("[data-mod-sortie]").dataset.modSortie}`, {method:"POST", body: JSON.stringify({statut: b.dataset.sdec})}).catch(() => ({ok:false}));
    toast(r2.ok ? (b.dataset.sdec === "ouverte" ? "Annonce publiée pour les membres" : "Annonce refusée") : "La décision n'a pas été enregistrée"); chargerModeration(); });
  z.querySelectorAll("[data-mfiche]").forEach(b => b.onclick = () => { allerPage("carte"); ouvrirDetail(b.dataset.mfiche, true); });
  z.querySelectorAll("[data-mpos]").forEach(b => b.onclick = () => { const [la, lo] = b.dataset.mpos.split(",").map(Number); allerPage("carte");
    setTimeout(() => { map.flyTo([la, lo], 15); L.popup().setLatLng([la, lo]).setContent(`<div class="pop"><div class="kicker">Proposition</div><h4>${esc(b.dataset.mnom || "Cabane proposée")}</h4></div>`).openOn(map); }, 200); });
  z.querySelectorAll("[data-mod]:not([data-mod-sortie])").forEach(el => {
    const x = l.find(y => String(y.id) === el.dataset.mod);
    el.querySelectorAll("[data-dec]").forEach(b => b.onclick = async () => {
      b.disabled = true;
      const r2 = await api(`/api/moderation/${x.id}`, {method:"POST", body: JSON.stringify({decision: b.dataset.dec})}).catch(() => ({ok:false}));
      if (!r2.ok){ b.disabled = false; return toast("La décision n'a pas été enregistrée. Réessaie."); }
      toast(b.dataset.dec === "refuser" ? "Contribution refusée" : ["avis", "sig"].includes(x.t) ? "Publiée sur le site" : "Marquée comme traitée");
      if (b.dataset.dec === "publier") rafraichirPubliees();   // relu depuis le serveur : les photos ont leur adresse publique
      chargerModeration();
    });
    const c = el.querySelector("[data-code]");
    if (c) c.onclick = async () => {   /* le même code que par e-mail : à coller dans « À relire » de ton carnet */
      const code = `LBT1:${btoa(unescape(encodeURIComponent(JSON.stringify(x))))}:LBT`;
      toast(await copier(code) ? "Code copié : colle-le dans « À relire » de ton carnet" : "Copie impossible", 4500);
    };
  });
}
function brancherCompte(){
  if ($("#modListe")) chargerModeration();
  if ($("#adTabs")){
    $("#adTabs").onclick = e => { const b = e.target.closest("[data-ad]"); if (!b) return; adOnglet = b.dataset.ad; rendreProfil(); };
    if (adOnglet !== "attente") chargerAdmin(adOnglet);
  }
  const d = $("#cpDeco"), s = $("#cpSuppr");
  if (d) d.onclick = async () => { await api("/api/deconnexion", {method:"POST", body:"{}"}).catch(() => {}); compte.moi = null; rendreProfil(); toast("Déconnecté. Ton carnet reste dans ce navigateur."); };
  if (s) s.onclick = async () => {
    if (!s.dataset.sur){ s.dataset.sur = "1"; s.textContent = "Confirmer : effacer mon carnet en ligne"; return; }   /* deux clics, pas de fenêtre */
    const r = await api("/api/compte", {method:"DELETE"}).catch(() => ({ok:false}));
    if (r.ok){ compte.moi = null; rendreProfil(); toast("Compte supprimé."); } else toast("La suppression a échoué. Réessaie.");
  };
}
let medSel = null;
function rendreProfil(){
  const x = contexteMed(), etats = MEDAILLES.map(m => [m, etatMedaille(m, x)]), nOk = etats.filter(([,e]) => e.ok).length, rg = rangDe(etats);
  const favs = cabanes.filter(c => favoris.has(c.id));
  if (!medSel) medSel = MEDAILLES[0].id;
  profil.vitrine = (profil.vitrine || []).filter(id => etats.some(([m, e]) => m.id === id && e.ok)).slice(0, 3);
  const vitrine = profil.vitrine.map(id => MEDAILLES.find(m => m.id === id));
  const an = new Date().getFullYear(), dq = /^(\d{4})(?:-(\d{2}))?$/.exec(profil.medailles[medSel]?.date || "") || [];
  const [ms, es] = etats.find(([m]) => m.id === medSel);
  const TYPES_H = {prop:"Proposition", sig:"Signalement", avis:"Avis", corr:"Correction", culture:"Texte"};
  $("#profilCorps").innerHTML = `
    <section class="prof-h carte-box">
      <div class="avatar-zone"><label class="avatar-big${profil.photo ? " photo" : ""}" for="pfPhoto" tabindex="0" title="Changer ma photo de profil" aria-label="Changer ma photo de profil">${avatarHtml()}<span class="avatar-edit" aria-hidden="true"><svg><use href="#i-photo"/></svg></span></label>
        <input type="file" id="pfPhoto" accept="image/*" hidden>${profil.photo ? `<button class="linkbtn" type="button" id="pfPhotoX">Retirer la photo</button>` : ""}</div>
      <div class="prof-id">
        <div class="f"><label for="pfPseudo">Pseudo</label><input id="pfPseudo" value="${esc(profil.pseudo)}" placeholder="Ton pseudo" maxlength="40"></div>
        <div class="f"><label for="pfTitre">Titre affiché</label><select id="pfTitre"><option value="">Choisir un titre…</option>${TITRES.map(t => `<option${t === profil.titre ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></div>
        <div class="vitrine" aria-label="Mes médailles épinglées">${[0,1,2].map(i => vitrine[i] ? `<button type="button" class="vit r-${vitrine[i].r} ok" data-med="${vitrine[i].id}" title="${esc(vitrine[i].nom)}"><span class="med-ic"><svg aria-hidden="true"><use href="#${vitrine[i].ic}"/></svg></span><small>${esc(vitrine[i].nom)}</small></button>` : `<span class="vit vide" title="Emplacement libre : épingle une médaille obtenue"><span class="med-ic"></span><small>À épingler</small></span>`).join("")}</div>
      </div>
      <dl class="prof-stats">
        <div><dt>Médailles</dt><dd>${nOk} <small>sur ${MEDAILLES.length}</small></dd></div>
        <div><dt>Favoris</dt><dd>${favs.length}</dd></div>
        <div><dt>Contributions</dt><dd>${historique.length}</dd></div>
        ${!modePartage ? `<div><dt>Nuits en cabane</dt><dd>${x.nuits.length}</dd></div>` : ""}
      </dl>
    </section>
    ${blocCompte()}
    ${compte.moi && compte.moi.role === "moderation" ? `<section class="prof-sec admin" id="administration"><h2>Administration</h2>
      <div class="tabs2" role="tablist" aria-label="Administration" id="adTabs">
        <button type="button" role="tab" data-ad="attente" aria-selected="${adOnglet === "attente"}">À modérer <span id="modN"></span></button>
        <button type="button" role="tab" data-ad="publiee" aria-selected="${adOnglet === "publiee"}">Publiés</button>
        <button type="button" role="tab" data-ad="retires" aria-selected="${adOnglet === "retires"}">Retirés et refusés</button>
        <button type="button" role="tab" data-ad="sorties" aria-selected="${adOnglet === "sorties"}">Sorties</button>
        <button type="button" role="tab" data-ad="membres" aria-selected="${adOnglet === "membres"}">Membres</button>
        <button type="button" role="tab" data-ad="sauvegarde" aria-selected="${adOnglet === "sauvegarde"}">Sauvegarde</button>
      </div>
      <div id="adCorps" role="tabpanel">${adOnglet === "attente" ? `<p class="hint">Rien n'apparaît sur le site sans ta validation. Les avis et signalements publiés ici s'affichent tout de suite ; propositions, corrections et textes se traitent dans ton carnet, avec leur code.</p><div id="modListe"><p class="hint">Chargement…</p></div>` : `<p class="hint">Chargement…</p>`}</div></section>` : ""}
    <div class="ph"><div><h2 style="font-size:32px">Mes médailles</h2><p class="med-intro">Des souvenirs, pas des exploits. On monte de niveau en répétant, jamais en prenant plus de risques. La montagne comporte des risques : chacun reste seul juge de ses choix.</p></div></div>
    <section class="rang carte-box">
      <div><span class="kicker">Ton rang</span><b class="rang-nom">${rg.r >= 0 ? esc(RANGS[rg.r].nom) : "Pas encore de rang"}</b></div>
      <div class="rang-barre"><div class="rang-noms">${RANGS.map((R, i) => `<span${i === rg.r ? ' class="on"' : ""}>${esc(R.nom)}</span>`).join("")}</div>
        <div class="rang-jauge" role="progressbar" aria-label="Progression du rang" aria-valuemin="0" aria-valuemax="${RANGS.length}" aria-valuenow="${rg.r + 1}"><i style="width:${Math.round((rg.r + 1) / RANGS.length * 100)}%"></i></div>
        <p class="hint">${rg.r < RANGS.length - 1 ? `Prochain rang, ${esc(RANGS[rg.r + 1].nom)} : ${esc(RANGS[rg.r + 1].cond)}. Tu as ${rg.tot} niveau${rg.tot > 1 ? "x" : ""}.` : "Tu as atteint le plus haut rang. « À la fois ascensionner, écrire et sentir. »"}</p></div>
    </section>
    <div class="med-zone">
      <div class="med-cats">${FAMILLES_MED.map(F => `<section><h3>${esc(F.nom)}</h3><p class="hint">${esc(F.sous)}</p><div class="meds">${etats.filter(([m]) => m.f === F.id).map(([m,e]) => `
        <button type="button" class="med r-${m.r}${e.ok ? " ok" : ""}${m.id === medSel ? " sel" : ""}" data-med="${m.id}" aria-pressed="${m.id === medSel}">
          <span class="med-ic"><svg aria-hidden="true"><use href="#${m.ic}"/></svg></span><span class="med-t"><b>${esc(m.nom)}</b><small>${e.ok && m.niv.length > 1 ? "Niveau " + ROMAIN[e.niv] : e.ok ? "Obtenue" : "À vivre"}</small></span></button>`).join("")}</div></section>`).join("")}</div>
      <aside class="med-det carte-box">
        <span class="med-ic big r-${ms.r}${es.ok ? " ok" : ""}"><svg aria-hidden="true"><use href="#${ms.ic}"/></svg></span>
        <span class="kicker">${esc({commune:"Commune", rare:"Rare", legendaire:"Légendaire", souvenir:"Souvenir : ne compte pas pour le rang"}[ms.r])}</span>
        <h3>${esc(ms.nom)}</h3><p>${esc(ms.desc)}</p>
        ${ms.contrib ? `<p class="hint">Elle monte toute seule avec tes contributions depuis le bouton Participer.</p>`
          : `<div class="med-form"><div class="f"><label for="medNiv">${ms.niv.length > 1 ? "Niveau atteint" : "Vécue ?"}</label><select id="medNiv"><option value="0">${ms.niv.length > 1 ? "Aucun" : "Pas encore"}</option>${Array.from({length: nbNiv(ms)}, (_, i) => `<option value="${i + 1}"${es.dcl === i + 1 ? " selected" : ""}>${ms.niv.length > 1 ? "Niveau " + ROMAIN[i + 1] + " · " + esc(ms.niv[i]) : "Oui"}</option>`).join("")}</select></div>
             <div class="f"><span class="lab">Quand ? <span class="lc">(facultatif)</span></span><div class="quand"><select id="medMois" aria-label="Mois"><option value="">Mois</option>${MOIS.map((m, i) => `<option value="${String(i+1).padStart(2,"0")}"${dq[2] === String(i+1).padStart(2,"0") ? " selected" : ""}>${m}</option>`).join("")}</select><select id="medAn" aria-label="Année"><option value="">Année</option>${Array.from({length: 61}, (_, i) => an - i).map(y => `<option${String(y) === dq[1] ? " selected" : ""}>${y}</option>`).join("")}</select></div></div>
             <div class="f souv"><span class="lab">Photo souvenir <span class="lc">(facultatif, reste dans ce navigateur)</span></span>${souvenirs[ms.id] ? `<img class="souv-img" src="${souvenirs[ms.id]}" alt="Souvenir : ${esc(ms.nom)}"><button class="linkbtn" type="button" id="medSouvX">Retirer la photo</button>` : `<label class="btn sm ghost" for="medSouv" tabindex="0"><svg aria-hidden="true"><use href="#i-photo"/></svg>Ajouter une photo</label>`}<input type="file" id="medSouv" accept="image/*" hidden></div>
             <div class="envoi"><button class="btn primary" type="button" id="medVecue">Enregistrer</button>${es.ok ? `<button class="btn ghost" type="button" id="medEpingle" aria-pressed="${profil.vitrine.includes(ms.id)}">${profil.vitrine.includes(ms.id) ? "Retirer de mon profil" : "Épingler sur mon profil"}</button>` : ""}</div>
             <span class="hint">Déclarée sur l'honneur, sans classement entre randonneurs.</span></div>`}
        ${ms.contrib && es.ok ? `<div class="envoi"><button class="btn ghost" type="button" id="medEpingle" aria-pressed="${profil.vitrine.includes(ms.id)}">${profil.vitrine.includes(ms.id) ? "Retirer de mon profil" : "Épingler sur mon profil"}</button></div>` : ""}
        ${ms.niv.length ? `<details class="niv-det"><summary>Les niveaux</summary><ol class="niveaux">${ms.niv.map((n, i) => `<li class="${es.niv > i ? "fait" : ""}"><b>${ROMAIN[i + 1]}</b><span>${esc(n)}</span>${es.niv > i ? "<em>Fait</em>" : ""}</li>`).join("")}</ol></details>` : ""}
        ${ms.alerte ? `<p class="alerte">${esc(ms.alerte)} <button class="linkbtn" type="button" data-page="guide">Lire le guide</button></p>` : ""}
        <p class="hint">${esc(es.src)}</p>
      </aside>
    </div>
    <section class="prof-sec"><h2>Mes favoris</h2>${favs.length ? `<div class="fav-l">${favs.map(c => `<button type="button" class="fav" data-fav="${esc(c.id)}"><b>${esc(c.nom)}</b><small>${esc(c.type)}${c.alt != null ? " · " + fmtAlt(c.alt) : ""}${c.massif ? " · " + esc(c.massif) : ""}</small></button>`).join("")}</div>`
      : `<p class="hint">Pas encore de favori. Touche le cœur d'une cabane, dans la liste ou sur sa fiche.</p>`}</section>
    ${modePartage ? `<section class="prof-sec"><h2>Mes tracés</h2>${traces.length ? `<ul class="traces-l">${traces.map(t => `<li><div><b>${esc(t.nom)}</b><small>${fmtKm(Math.round(t.d/100)/10)} · ${t.up} m D+${t.min ? " · " + fmtDuree(t.min) : ""}${t.date ? " · " + fmtDate(t.date) : ""}</small></div>
        <span class="row-btn"><button class="btn sm ghost" type="button" data-tr-voir="${esc(t.id)}">Voir</button><button class="btn sm ghost" type="button" data-tr-gpx="${esc(t.id)}">GPX</button><button class="btn sm ghost" type="button" data-tr-x="${esc(t.id)}" aria-label="Supprimer ce tracé">Supprimer</button></span></li>`).join("")}</ul>`
      : `<p class="hint">Pas encore de tracé. Sur la fiche d'une cabane, ouvre « Itinéraire », dessine ton chemin avec des points de passage, puis « Enregistrer mon tracé ».</p>`}</section>` : ""}
    ${modePartage && compte.moi ? `<section class="prof-sec"><h2>Mes sorties partagées</h2>${(() => { const l = (sorties.liste || []).filter(s => s.estAuteur || s.maDemande?.statut === "acceptee"), n = aTraiter();
      return `<p>${l.length ? `${l.length} sortie${l.length > 1 ? "s" : ""} à venir` : "Aucune sortie à venir"}${n ? ` · <b>${n} demande${n > 1 ? "s" : ""} à traiter</b>` : ""}.</p><button class="btn soft sm" type="button" data-so-mes>Voir mes sorties</button>`; })()}</section>` : ""}
    <section class="prof-sec"><h2>Mes contributions</h2>${historique.length ? `<ul class="hist">${historique.slice(0, 30).map(h => `<li><b>${TYPES_H[h.t] || "Contribution"}</b> · ${esc(h.sur || "")} <small>${h.date ? fmtDate(h.date) : ""}</small></li>`).join("")}</ul>`
      : `<p class="hint">Rien d'envoyé pour l'instant. <button class="linkbtn" type="button" data-page="participer">Participer au carnet</button></p>`}</section>
    <section class="prof-sec"><h2>Sauvegarder mon profil</h2><p class="hint">Pour le retrouver sur un autre appareil ou après avoir vidé ton navigateur.</p>
      <div class="envoi"><button class="btn ghost" type="button" id="pfExport">Télécharger mon profil</button><label class="btn ghost" for="pfImport" tabindex="0">Restaurer un profil</label><input type="file" id="pfImport" accept=".json,application/json" hidden></div></section>`;
  brancherCompte();
  $("#pfPseudo").onchange = e => { profil.pseudo = e.target.value.trim(); sauverProfil(); rendreProfil(); };
  $("#pfTitre").onchange = e => { profil.titre = e.target.value; sauverProfil(); toast("Titre enregistré"); };
  const v = $("#medVecue");
  if (v) v.onclick = () => { const n = +$("#medNiv").value, y = $("#medAn").value, mo = $("#medMois").value;
    if (mo && !y){ toast("Choisis aussi l'année"); $("#medAn").focus(); return; }
    if (n) profil.medailles[ms.id] = {niv: n, date: y ? y + (mo ? "-" + mo : "") : ""}; else delete profil.medailles[ms.id];
    sauverProfil(); rendreProfil(); toast(n ? `« ${ms.nom} » enregistrée` : `« ${ms.nom} » retirée`); };
  const ep = $("#medEpingle");
  if (ep) ep.onclick = () => { const v = profil.vitrine || [];
    if (v.includes(ms.id)) profil.vitrine = v.filter(x => x !== ms.id);
    else { if (v.length >= 3){ toast("Trois médailles au plus : retire d'abord une médaille épinglée"); return; } profil.vitrine = [...v, ms.id]; }
    sauverProfil(); rendreProfil(); toast(profil.vitrine.includes(ms.id) ? `« ${ms.nom} » est épinglée sur ton profil` : `« ${ms.nom} » n'est plus épinglée`); };
  const so = $("#medSouv");
  if (so) so.onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { souvenirs[ms.id] = await imageReduite(f, 900, false, .78); } catch(_){ toast("Cette image n'a pas pu être lue"); return; }
    if (!sauverSouvenirs()){ delete souvenirs[ms.id]; toast("Plus de place dans ce navigateur pour une nouvelle photo souvenir"); return; }
    rendreProfil(); toast("Photo souvenir ajoutée"); };
  const sx = $("#medSouvX"); if (sx) sx.onclick = () => { delete souvenirs[ms.id]; sauverSouvenirs(); rendreProfil(); };
  $("#pfPhoto").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { profil.photo = await imageReduite(f, 256, true, .8); } catch(_){ toast("Cette image n'a pas pu être lue"); return; }
    sauverProfil(); rendreProfil(); toast("Photo de profil enregistrée"); };
  const px = $("#pfPhotoX"); if (px) px.onclick = () => { delete profil.photo; sauverProfil(); rendreProfil(); toast("Photo de profil retirée"); };
  $("#pfExport").onclick = () => telecharger(`profil-${slug(profil.pseudo || "randonneur")}.json`, JSON.stringify({profil, historique, favoris:[...favoris]}, null, 1), "application/json");
  $("#pfImport").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { const d = JSON.parse(await f.text()); if (!d.profil) throw 0; profil = {pseudo:"", titre:"", medailles:{}, ...d.profil}; historique = d.historique || []; favoris = new Set(d.favoris || []);
      sauverProfil(); lsSet(KEY_HIST, JSON.stringify(historique)); sauverFavoris(); rendreProfil(); toast("Profil restauré"); }
    catch(_){ toast("Ce fichier n'est pas un profil des cabanes d'en haut"); } };
}
$("#profilCorps").addEventListener("click", e => {
  const m = e.target.closest("[data-med]"); if (m){ medSel = m.dataset.med; rendreProfil();
    // le panneau de la médaille (et son bouton Enregistrer) vient sous les yeux, sans avoir à descendre la page
    const det = $(".med-det"), r = det && det.getBoundingClientRect();
    if (r && (r.top < 0 || r.top > innerHeight - 200)) det.scrollIntoView({block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
    return; }
  const f = e.target.closest("[data-fav]"); if (f){ allerPage("carte"); ouvrirDetail(f.dataset.fav, true); }
  if (e.target.closest("[data-so-mes]")){ sorties.vue = "mes"; allerPage("sorties"); return; }
  const tv = e.target.closest("[data-tr-voir]"), tg = e.target.closest("[data-tr-gpx]"), tx = e.target.closest("[data-tr-x]");
  const tr = id => traces.find(t => t.id === id);
  if (tv && tr(tv.dataset.trVoir)){ allerPage("carte"); ouvrirDetail(tr(tv.dataset.trVoir).cab, true); ouvrirItin(tr(tv.dataset.trVoir).cab); }
  if (tg && tr(tg.dataset.trGpx)){ const t = tr(tg.dataset.trGpx); telecharger(`${slug(t.nom)}.gpx`, gpxTrace(t.nom, t.pts), "application/gpx+xml"); }
  if (tx){ traces = traces.filter(t => t.id !== tx.dataset.trX); sauverTraces(); rendreProfil(); toast("Tracé supprimé"); }
});
$("#profilCorps").addEventListener("keydown", e => { const l = e.target.closest("label[for=pfImport], label[for=pfPhoto], label[for=medSouv]"); if (l && (e.key === "Enter" || e.key === " ")){ e.preventDefault(); $("#pfImport").click(); } });

/* ================= Guide du bon randonneur ================= */
const KEY_SAC = "le-bon-toit-sac";
const SAC = [["Dormir","Duvet adapté à la saison (regarde sa température de confort)","Matelas : beaucoup de cabanes n'ont qu'un bat-flanc ou une dalle","Frontale et piles de rechange","Bouchons d'oreilles (on partage parfois la cabane)"],
  ["Se couvrir","Veste imperméable","Polaire ou doudoune, même en été","Bonnet et gants","Vêtements de rechange secs, dans un sac étanche","Lunettes de soleil et crème solaire"],
  ["Boire et manger","Gourdes : 1,5 à 2 litres","Filtre ou pastilles pour traiter l'eau","Réchaud, gaz et briquet","Repas du soir, petit-déjeuner et en-cas, plus une marge"],
  ["Sécurité","Carte, téléphone chargé et batterie externe","Trousse de secours (pansements, ampoules, désinfectant)","Couverture de survie","Sifflet"],
  ["Respecter les lieux","Sac pour redescendre tous tes déchets","Papier toilette et sachet pour le redescendre","Un peu de bois sec si la cabane en manque (en hiver surtout)"]];
let sacOk = {}; try { sacOk = JSON.parse(lsGet(KEY_SAC)) || {}; } catch(e){}
function rendreGuide(){
  const box = $("#guideCorps"); if (box.dataset.ok){ majSac(); return; }
  const sec = (ic, t, body) => `<section class="g-sec carte-box"><h3><svg aria-hidden="true"><use href="#${ic}"/></svg>${t}</h3>${body}</section>`;
  const ul = l => `<ul>${l.map(x => `<li>${x}</li>`).join("")}</ul>`;
  box.innerHTML = `
    <nav class="g-nav" aria-label="Sommaire du guide">${["Avant de partir","Le sac","Sur le chemin","À la cabane","Les rencontres","En cas de problème","L'hiver"].map((t,i) => `<a href="#g${i}" data-g="g${i}">${t}</a>`).join("")}</nav>
    <div id="g0">${sec("i-route","1. Avant de partir", ul([
      "<b>Choisis une sortie à ton niveau.</b> Pour une première nuit en cabane, vise 2 à 3 heures de montée et un dénivelé modéré, sur un sentier balisé. Regarde la durée et le dénivelé sur la fiche ou avec le bouton « Itinéraire ».",
      "<b>Regarde la météo de montagne</b> la veille et le matin même. Un orage annoncé l'après-midi, c'est un départ très tôt, ou un report.",
      "<b>Pars tôt et calcule ton heure d'arrivée</b> : il faut être à la cabane bien avant la nuit, avec une marge pour les pauses et les imprévus.",
      "<b>Préviens un proche</b> de ton itinéraire, de la cabane visée et de ton heure de retour.",
      "<b>Vérifie l'état de la cabane</b> : date du dernier état constaté, signalements, présence d'un berger. Elle peut être pleine ou fermée : prévois toujours un plan B (tente, bivouac, ou redescendre).",
      "<b>Télécharge la carte</b> du secteur sur ton téléphone : le réseau est souvent absent en montagne."]))}</div>
    <div id="g1">${sec("i-lit","2. Le sac pour une nuit en cabane",
      `<p class="hint">Coche au fur et à mesure en préparant ton sac. Tes cases restent enregistrées dans ce navigateur.</p>
      <div class="sac">${SAC.map(([t, ...l], i) => `<fieldset><legend>${t}</legend>${l.map((x,j) => `<label class="ck"><input type="checkbox" data-sac="${i}-${j}"> ${x}</label>`).join("")}</fieldset>`).join("")}</div>
      <div class="envoi"><span class="hint" id="sacN"></span><button class="linkbtn" type="button" id="sacRaz">Tout décocher</button></div>`)}</div>
    <div id="g2">${sec("i-sommet","3. Sur le chemin", ul([
      "<b>Marche à un rythme régulier</b>, assez lent pour pouvoir parler. En montée, mieux vaut des petits pas que des arrêts fréquents.",
      "<b>Bois et mange souvent</b>, un peu à la fois, avant d'avoir soif ou faim.",
      "<b>Suis le balisage</b> : blanc et rouge pour les GR, jaune et rouge pour les GR de Pays, jaune pour les sentiers de promenade. Là où le sentier disparaît, les cairns (petits tas de pierres) guident le passage.",
      "<b>Fixe-toi une heure limite</b> : si tu n'es pas à tel endroit à telle heure, tu fais demi-tour. Renoncer fait partie de la montagne.",
      "<b>Reste sur le sentier</b>, même dans les lacets : les raccourcis abîment les pentes."]))}</div>
    <div id="g3">${sec("i-toit","4. À la cabane", ul([
      "<b>Change-toi en arrivant</b> : vêtements secs, bonnet, boisson chaude. Le corps se refroidit très vite une fois arrêté.",
      "<b>Le feu</b> se fait uniquement dans la cheminée ou le poêle, avec du bois mort, et jamais sans surveillance.",
      "<b>Garde une aération</b> : un poêle qui tire mal ou un réchaud à l'intérieur peuvent produire du monoxyde de carbone, invisible et sans odeur.",
      "<b>Traite l'eau</b> des torrents et des lacs, surtout près des troupeaux.",
      "<b>On partage</b> : une cabane libre ne se réserve pas. On se serre, on reste discret le soir, on range ses affaires.",
      "<b>En partant</b> : balayer, redescendre ses déchets, éteindre le feu, laisser un peu de bois sec, bien fermer porte et volets. Et un mot dans le cahier de la cabane."]))}</div>
    <div id="g4">${sec("i-berger","5. Les rencontres", ul([
      "<b>Les troupeaux</b> : contourne-les largement, sans courir ni crier, et referme les clôtures derrière toi.",
      "<b>Les patous</b> protègent le troupeau : arrête-toi ou ralentis, reste calme, ne les menace pas et ne cherche pas à les caresser.",
      "<b>La faune sauvage</b> s'observe de loin et ne se nourrit pas. En hiver, un dérangement peut coûter la vie à un animal.",
      "<b>Les autres randonneurs</b> : un bonjour, une info sur l'état du sentier ou de la source, c'est aussi ça la montagne."]))}</div>
    <div id="g5">${sec("i-flag","6. En cas de problème", ul([
      "<b>Appelle le 112</b> : il fonctionne partout en Europe, même parfois là où ton opérateur ne capte pas. Donne ta position (coordonnées GPS du téléphone), le nombre de personnes et ce qui s'est passé.",
      "<b>Garde le groupe ensemble</b>, protège la personne blessée du froid avec la couverture de survie, et ne la déplace pas sans raison.",
      "<b>Orage</b> : quitte les crêtes et les sommets, éloigne-toi des arbres isolés et des clôtures, accroupis-toi pieds joints si la foudre est proche.",
      "<b>Brouillard</b> : si tu ne vois plus le chemin, arrête-toi et attends une éclaircie plutôt que d'avancer au hasard.",
      "En France, les secours en montagne sont en principe gratuits, hors domaines skiables. N'hésite pas à appeler."]))}</div>
    <div id="g6">${sec("i-neige","7. L'hiver", ul([
      "<b>Ne commence pas par l'hiver.</b> Neige, froid, jours courts : une sortie facile l'été peut devenir sérieuse.",
      "<b>Lis le bulletin d'avalanche</b> (BERA) de Météo-France pour le massif, chaque jour avant de partir.",
      "<b>DVA, pelle et sonde</b> sont indispensables dès que l'itinéraire traverse des pentes enneigées, et ne servent que si l'on sait s'en servir. Les clubs alpins et les guides proposent des formations.",
      "<b>Pars accompagné</b> de quelqu'un d'expérimenté, ou avec un professionnel diplômé, pour tes premières sorties."]))}</div>
    <p class="hint">Ce guide donne des repères, il ne remplace ni l'expérience ni une formation. Tu restes seul juge de tes choix en montagne.</p>`;
  box.dataset.ok = "1";
  box.querySelectorAll("[data-sac]").forEach(c => { c.checked = !!sacOk[c.dataset.sac]; c.onchange = () => { sacOk[c.dataset.sac] = c.checked; lsSet(KEY_SAC, JSON.stringify(sacOk)); majSac(); }; });
  $("#sacRaz").onclick = () => { sacOk = {}; lsSet(KEY_SAC, "{}"); box.querySelectorAll("[data-sac]").forEach(c => c.checked = false); majSac(); };
  box.querySelector(".g-nav").addEventListener("click", e => { const a = e.target.closest("[data-g]"); if (!a) return; e.preventDefault(); $("#" + a.dataset.g).scrollIntoView({behavior:"smooth", block:"start"}); });
  majSac();
}
function majSac(){ const all = $("#guideCorps").querySelectorAll("[data-sac]"), n = [...all].filter(c => c.checked).length; const s = $("#sacN"); if (s) s.textContent = `${n} sur ${all.length} prêts`; }

/* ================= À propos / mentions légales ================= */
const RESEAUX = [["discord","Discord","i-bulle","Rejoindre la communauté"],["instagram","Instagram","i-insta","Les plus belles photos"],["youtube","YouTube","i-video","Vidéos de sorties"],
  ["facebook","Facebook","i-bulle","Actualités"],["strava","Strava","i-route","Les sorties"],["site","Site web","i-lien","En savoir plus"]];
function contactsHtml(){
  const L = SITE.liens || {}, rien = !SITE.contact && !Object.values(L).some(Boolean);
  const carte = (href, ic, t, sous) => href
    ? `<a class="ct-lien" href="${esc(href)}" target="_blank" rel="noopener"><svg aria-hidden="true"><use href="#${ic}"/></svg><span><b>${t}</b><small>${esc(sous)}</small></span></a>`
    : `<span class="ct-lien off"><svg aria-hidden="true"><use href="#${ic}"/></svg><span><b>${t}</b><small>Bientôt</small></span></span>`;
  const sorties_ = modePartage ? `<button class="ct-lien" type="button" data-page="sorties"><svg aria-hidden="true"><use href="#i-groupe"/></svg><span><b>Sorties partagées</b><small>Trouver des compagnons</small></span></button>` : "";
  return `<div class="ct-liens">${carte(SITE.contact ? "mailto:" + SITE.contact : "", "i-mail", "E-mail", SITE.contact || "")}${sorties_}${RESEAUX.filter(([k]) => L[k] || (!modePartage && ["discord","instagram"].includes(k))).map(([k,t,ic,sous]) => carte(L[k], ic, t, sous)).join("")}</div>
    ${rien && !modePartage ? `<p class="hint">Tes coordonnées s'ajoutent dans « Données », puis « Préparer la version en ligne ».</p>` : ""}`;
}
const MENTION = "Ce site est dédié à la communauté des randonneurs, aux amoureux de la montagne et de ses merveilles. S'il venait à être fréquenté par beaucoup trop de monde, ou par des personnes malveillantes à l'égard de ces lieux et de ces montagnes, je me verrais obligé de le fermer.";
function rendreApropos(){
  const h = SITE.hebergeur || {}, manque = t => `<span class="manque">[${t} à compléter]</span>`, auteur = AUTEUR ? esc(AUTEUR) : "";
  $("#aproposCorps").innerHTML = `
    <section class="ap-hero">
      <div><span class="kicker">Notre engagement</span>
      <blockquote>${esc(MENTION)}</blockquote>
      <p class="sig">— ${OUVREUR}, créateur du site</p></div>
    </section>
    <div class="ap-grid">
      <section class="carte-box ap-c"><h3>Le principe</h3>
        <p>Les Pyrénées comptent des centaines de cabanes et de refuges, mais beaucoup sont délabrés, sales ou vides. ${esc(SITE.nom)} n'en garde que les bonnes, celles qui respectent la charte. C'est un projet personnel${auteur ? ` de ${auteur}` : ""}, gratuit et sans publicité, ouvert aux contributions de tous les randonneurs.</p></section>
      <section class="carte-box ap-c"><h3>La charte</h3>
        <p>Une cabane entre dans le carnet si elle offre au minimum :</p>
        <ul><li>un toit étanche et une porte qui ferme ;</li><li>un endroit pour dormir au sec ;</li><li>un intérieur propre et respecté ;</li><li>un accès libre, sans réservation.</li></ul></section>
      <section class="carte-box ap-c"><h3>Comment ça marche</h3>
        <ol class="ap-steps"><li><b>Filtre</b> la carte selon tes envies : cheminée, eau, hiver, altitude, durée d'accès.</li>
        <li><b>Ouvre une fiche</b> : photo, équipement, état constaté, avis, météo à l'altitude de la cabane, itinéraire, vue 3D.</li>
        <li><b>Pars à plusieurs</b> : les sorties partagées pour trouver des compagnons de cabane, entre particuliers.</li>
        <li><b>Participe</b> : propose une cabane, signale un état, donne ton avis ou envoie un texte pour le coin culture. Tout est relu avant publication.</li></ol></section>
      <section class="carte-box ap-c"><h3>Contact et communauté</h3>${contactsHtml()}</section>
      <section class="carte-box ap-c ap-guide"><h3>Tu débutes ?</h3>
        <p>Avant ta première nuit en cabane, prends cinq minutes pour lire le guide du bon randonneur : préparer sa sortie, son sac, et revenir en forme.</p>
        <button class="btn primary" type="button" data-page="guide">Lire le guide</button></section>
      <section class="carte-box ap-c"><h3>${modePartage ? "Ton propre carnet" : "Publier le site"}</h3>
        ${modePartage ? `<p>Dans Mon carnet : tes favoris, tes tracés, tes médailles et ta photo. Connecte-toi avec Google pour les retrouver sur tous tes appareils et rejoindre les sorties partagées.</p><button class="btn soft" type="button" data-page="profil">Ouvrir Mon carnet</button>`
        : `<ul><li>Écris le « mot de l'auteur » des cabanes avec tes propres mots.</li><li>Relis les contributions reçues dans « À relire ».</li><li>Menu « Données », puis « Préparer la version en ligne » : tu obtiens <b>index.html</b>, à déposer chez ton hébergeur à chaque mise à jour.</li></ul>`}</section>
    </div>
    <div class="ap-legal">
      <details class="carte-box"><summary>Avant de partir</summary>
        <p>Les informations sont indicatives et peuvent être anciennes ou erronées : une cabane peut être fermée, pleine, occupée par un berger, dégradée, sans bois ni eau. Emporte de quoi dormir dehors, vérifie la météo de montagne et, en hiver, le bulletin d'avalanche. Tu restes seul responsable de ta sortie et de tes choix en montagne.</p></details>
      <details class="carte-box"><summary>Tes données</summary>
        <p>Il n'y a ni statistiques de visite, ni cookie de suivi. Sans compte, ton profil, tes favoris et tes réglages restent dans ton navigateur ; avec un compte Google, ils sont aussi gardés en ligne, avec ton adresse e-mail, jamais affichée. <a href="/confidentialite.html">Tout le détail</a>. Quand tu participes, ton message part par e-mail${SITE.formulaire ? " ou par un service de formulaire" : ""} et ne sert qu'à mettre à jour le carnet. Pour afficher les cartes, la météo, l'altitude, les itinéraires et la vue 3D, ton navigateur contacte directement les services listés dans « Sources », qui reçoivent ton adresse IP comme pour n'importe quel site.</p></details>
      <details class="carte-box"><summary>Sources et licences</summary>
        <ul>
          <li>Fonds de carte : © contributeurs <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> (ODbL), tuiles OpenStreetMap France, CyclOSM et HOT ; <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (CC BY-SA) ; IGN Géoplateforme (Licence ouverte Etalab) ; IGN España (CC BY 4.0).</li>
          <li>Sentiers balisés : <a href="https://hiking.waymarkedtrails.org" target="_blank" rel="noopener">Waymarked Trails</a>, données OpenStreetMap.</li>
          <li>Météo et altitude : <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0) ; altimétrie IGN.</li>
          <li>Itinéraires : <a href="https://brouter.de" target="_blank" rel="noopener">BRouter</a> et OSRM (FOSSGIS), données OpenStreetMap.</li>
          <li>Vue 3D : MapLibre GL (BSD-3), relief Terrain Tiles (AWS Open Data).</li>
          <li>Fiches de cabanes : informations vérifiées sur place ou recoupées avec <a href="https://www.refuges.info" target="_blank" rel="noopener">refuges.info</a> (CC BY-SA 2.0) ; chaque fiche renvoie vers sa source quand elle en a une.</li>
          <li>Carte : Leaflet (BSD-2). Polices : Fraunces et Nunito Sans (SIL Open Font License).</li>
        </ul></details>
      <details class="carte-box"><summary>Mentions légales</summary>
        <p>Éditeur : un particulier, à titre non professionnel. Conformément à la loi n° 2004-575 du 21 juin 2004 (LCEN), ses éléments d'identification ont été communiqués à l'hébergeur.${SITE.contact ? ` Contact : <a href="mailto:${esc(SITE.contact)}">${esc(SITE.contact)}</a>.` : ""}</p>
        <p>Hébergeur : ${h.nom?esc(h.nom):manque("nom")} — ${h.adresse?esc(h.adresse):manque("adresse")}${h.telephone?" — "+esc(h.telephone):""}.</p></details>
    </div>
    <p class="hint">${esc(SITE.nom)} · version ${VERSION}</p>`;
}

/* ================= Libellés selon le mode ================= */
function libellesMode(){
  if (!modePartage) return;
  $(".lblF").textContent = "Testées"; $(".lblA").textContent = "Non testées";
  $("#lRessMin").textContent = "Note minimale"; $("#lNoteMin").textContent = "Note détaillée minimale";
  $("#chipCoeur").textContent = "♥ Coups de cœur"; $("#chipNuit").textContent = "Nuit passée par " + OUVREUR;
  $("#hNotes").textContent = "Notes, favoris et coups de cœur";
  /* côté visiteur, ce menu ne sert qu'à emporter les cabanes (GPX, copie dans son carnet) */
  const sd = $("#menuData > summary"); sd.querySelector(".lbl").textContent = "Télécharger";
  sd.title = "Exporter en GPX ou copier les cabanes dans ton carnet"; sd.setAttribute("aria-label", "Télécharger : export GPX ou copie dans ton carnet");
}

/* ================= Bienvenue (première visite) ================= */
const KEY_BV = modePartage ? "le-bon-toit-bienvenue" : "carnet-cabanes-bienvenue";
function bienvenue(){
  if (lsGet(KEY_BV)) return;
  if (document.readyState === "loading") return addEventListener("DOMContentLoaded", bienvenue, {once: true});   // l'écran d'accueil (script suivant) s'est décidé
  if (document.body.classList.contains("accueil-ouvert")){ addEventListener("accueil-ferme", bienvenue, {once: true}); return; }   // après l'écran d'accueil
  const perso = cabanes.filter(c => !c.exemple).length;
  if (!modePartage && perso) { lsSet(KEY_BV, "1"); return; }
  const n = cabanes.length;
  $("#mbTitre").textContent = modePartage ? `Bienvenue sur ${SITE.nom}` : "Bienvenue dans ton carnet";
  $("#bienvenueCorps").innerHTML = `
    <p>${modePartage ? `Une sélection de <b>${n} cabane${n>1?"s":""} et refuges des Pyrénées</b> qui valent vraiment la montée, choisis avec soin, et ouverte aux contributions de chacun.` : `${esc(SITE.nom)} t'aide à trouver la cabane qui te correspond et à garder la trace de tes sorties.`}</p>
    <ul class="etapes">
      <li><b class="n">1</b><span><b>Filtre</b> selon tes envies : cheminée, bois, eau, ouverte l'hiver, altitude, durée d'accès…</span></li>
      <li><b class="n">2</b><span><b>Ouvre une fiche</b> : ce qu'on trouve sur place, l'état constaté, la météo à l'altitude de la cabane, l'itinéraire depuis ton point de départ.</span></li>
      <li><b class="n">3</b><span>${modePartage ? "<b>Participe</b> : donne ton avis, signale l'état d'une cabane après ton passage, ou trouve des compagnons dans les <b>sorties partagées</b>." : "<b>Ajoute tes cabanes</b> : clique sur « Ajouter une cabane », ou pioche dans refuges.info, puis note tes sorties."}</span></li>
    </ul>
    <p class="hint">Les infos sont indicatives : vérifie toujours l'état de la cabane et les conditions avant de partir. Ces lieux sont fragiles, laisse-les comme tu aimerais les trouver.</p>`;
  const act = $("#bienvenueActions");
  act.innerHTML = `<button class="btn primary" type="button" data-bv="ok">${modePartage ? "Explorer les cabanes" : "C'est parti"}</button>`;
  act.onclick = e => { const b = e.target.closest("[data-bv]"); if (!b) return; lsSet(KEY_BV, "1"); $("#modalBienvenue").hidden = true; };
  $("#modalBienvenue").hidden = false; setTimeout(() => act.querySelector("button").focus(), 30);
}

async function demarrer(){
  document.title = modePartage ? SITE.nom : SITE.nom + " · mon carnet";
  if (innerWidth <= 760) $("#panel").classList.add("closed");
  libellesMode(); majLegende(); syncFiltresUI(); majBk(); rendre(); rendreInfoJour(); majAvatar();
  if (modePartage){
    /* photos intégrées (m.data, fichier partagé) ou servies à côté de la page (m.url, site en ligne), chargées en parallèle */
    await Promise.all((PARTAGE.photos || []).map(async m => { try {
      const blob = m.data ? dataURLVersBlob(m.data) : await (await fetch(m.url)).blob();
      photosDB.set(m.id, {id:m.id, cabaneId:m.cabaneId, visiteId:m.visiteId||null, date:m.date, legende:m.legende, auteur:m.auteur||"", blob, thumb: await redim(blob, 320, .7, true)});
    } catch(e){} }));
    for (const c of cabanes) c.photos = c.photos.filter(id => photosDB.has(id));   /* garde l'ordre d'origine, retire les photos introuvables */
    const pts = cabanes.filter(c=>c.lat!=null).map(c=>[c.lat,c.lng]);
    if (pts.length) map.fitBounds(L.latLngBounds(pts), {padding:[50,50], maxZoom:13});
  } else {
    try { (await idb.all("photos")).forEach(p => photosDB.set(p.id, p)); } catch(e){}
    await initBk();
  }
  rendre();
  routerHash();
  const msg = ssGet(SS_MSG); if (msg){ ssSet(SS_MSG, null); toast(msg, 5000); }
  bienvenue();
}
demarrer();
chargerCompte();
})();
