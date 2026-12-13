/* Écran d'accueil « les cabanes d'en haut » : la chaîne des Pyrénées vue depuis la France, dessinée à partir des vraies altitudes (SRTM).
   On regarde vers le sud : la Méditerranée est à gauche, l'Atlantique à droite.
   Plans de montagnes façon Firewatch, crêtes tracées à la plume, lumière et neige selon l'heure et la saison réelles.
   Aucune dépendance : canvas 2D. Le relief arrive dans window.RELIEF (tools/relief/pyrenees_dem.py). */
(function(){
"use strict";
const R = window.RELIEF, B = R.couches.length, C = R.colonnes, U0 = R.u0, U1 = R.u1;
const cv = document.getElementById("relief"), g = cv.getContext("2d");
const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
let W = 0, H = 0, dpr = 1, t0 = performance.now(), sortie = 0, survol = null;
const souris = {x: .5, y: .5, tx: .5, ty: .5};
const reglage = {date: null};              // date forcée (aperçu) ; null = maintenant

/* ---------- Relief : 48 bandes (arrière = Espagne, avant = piémont français) regroupées en 6 plans ---------- */
const PLANS = [[0,13],[13,18],[18,23],[23,29],[29,36],[36,B]];
const lisse = (h, r) => { const o = new Float32Array(h.length); for (let i=0;i<h.length;i++){ let s=0,n=0; for (let j=-r;j<=r;j++){ const k=i+j; if(k>=0&&k<h.length){s+=h[k];n++;} } o[i]=s/n; } return o; };
const plans = PLANS.map(([a,b]) => {
  const h = new Float32Array(C); for (let k=a;k<b;k++){ const c=R.couches[k]; for (let x=0;x<C;x++) if (c[x]>h[x]) h[x]=c[x]; }
  const mer = Uint8Array.from(h, v => v <= 0 ? 1 : 0);
  return {a, b, h: lisse(h, 2), mer, bandes: Array.from({length: b-a}, (_, n) => lisse(Float32Array.from(R.couches[a+n]), 2))};
});
// limite de la neige irrégulière (combes, versants) : bruit lissé propre à chaque plan
plans.forEach(p => { let v = 0; const r = new Float32Array(C); for (let c = 0; c < C; c++){ v = v * .96 + (Math.random() - .5) * .5; r[c] = v; } p.bruitNeige = lisse(r, 6); });
// la côte descend en pente douce jusqu'à la mer au lieu de tomber à pic
plans.forEach(p => { const K = 14; for (let c = 0; c < C; c++){ if (p.mer[c]) continue; let d = K; for (let j = 1; j < K; j++){ if ((c-j >= 0 && p.mer[c-j]) || (c+j < C && p.mer[c+j])){ d = j; break; } } if (d < K){ const f = Math.pow(d / K, .7); p.h[c] *= f; p.bandes.forEach(b => b[c] *= f); } } });
// tronçons de mer de chaque plan (pour l'eau et ses reflets)
plans.forEach(p => { p.troncons = []; let d = -1; for (let c = 0; c <= C; c++){ const m = c < C && p.mer[c]; if (m && d < 0) d = c; if (!m && d >= 0){ if (c - d > 3) p.troncons.push([d, c-1]); d = -1; } } });
const bandeDe = v => Math.max(0, Math.min(B-1, Math.floor((v - R.bandes[0]) / (R.bandes[B] - R.bandes[0]) * B)));
const planDe = k => PLANS.findIndex(([a,b]) => k >= a && k < b);
const cabanes = R.cabanes.map(c => { const k = bandeDe(c.v); return {...c, k, plan: planDe(k), ph: Math.random()*6.28}; });

/* ---------- Soleil, lune, neige : calculés pour le centre de la chaîne (42,8° N, 0,5° E) ---------- */
const LAT = 42.8, LON = .5, rad = Math.PI / 180;
function soleil(d){
  const j = d / 864e5 + 2440587.5 - 2451545, M = (357.529 + .98560028*j) * rad, Lm = (280.459 + .98564736*j) * rad;
  const lam = Lm + (1.915*Math.sin(M) + .02*Math.sin(2*M)) * rad, eps = 23.439 * rad;
  const dec = Math.asin(Math.sin(eps)*Math.sin(lam)), ra = Math.atan2(Math.cos(eps)*Math.sin(lam), Math.cos(lam));
  const gmst = (280.46061837 + 360.98564736629 * j) * rad, Ha = gmst + LON*rad - ra, la = LAT*rad;
  const el = Math.asin(Math.sin(la)*Math.sin(dec) + Math.cos(la)*Math.cos(dec)*Math.cos(Ha));
  const az = Math.atan2(Math.sin(Ha), Math.cos(Ha)*Math.sin(la) - Math.tan(dec)*Math.cos(la));   // depuis le sud, vers l'ouest
  return {el: el / rad, az: (az / rad + 180 + 360) % 360};                                           // azimut depuis le nord
}
function leverCoucher(d){   // heures (locales) où le soleil passe l'horizon ce jour-là
  const minuit = new Date(d); minuit.setHours(0,0,0,0); let lever = null, coucher = null, prec = soleil(+minuit).el;
  for (let m = 5; m <= 1440; m += 5){ const t = +minuit + m*6e4, e = soleil(t).el; if (prec < -.83 && e >= -.83) lever = new Date(t); if (prec >= -.83 && e < -.83) coucher = new Date(t); prec = e; }
  return {lever, coucher};
}
const phaseLune = d => (((d / 864e5 - 10962.76) / 29.530589) % 1 + 1) % 1;   // 0 = nouvelle lune (réf. 6 janv. 2000)
const NEIGE = [1400,1400,1700,2000,2300,2700,3050,3250,3100,2600,1900,1500];   // limite de la neige, mois par mois (ordre de grandeur pyrénéen)
const MOIS = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];

/* ---------- Palettes : la couleur suit la hauteur du soleil (matin et soir ont chacun la leur) ---------- */
const P = {
  nuit:    {ciel:["#0B1618","#1D3330"], arr:"#2E4845", av:"#09120F", encre:"#B8CABF", voile:"#1E3B36", eau:"#16302C", neige:"#58706C", astre:"#ECE6D2", lum:1,  texte:"#F4EDDF"},
  aube:    {ciel:["#A9A6C6","#F3CFB4"], arr:"#B79DB2", av:"#263A31", encre:"#3B2F3A", voile:"#F4D7C3", eau:"#9C9DB4", neige:"#F6DCDD", astre:"#FFEFD8", lum:.45,texte:"#23392D"},
  couchant:{ciel:["#E2914D","#F7D9A2"], arr:"#CE8166", av:"#2B2523", encre:"#3A1F17", voile:"#F8D296", eau:"#C98A63", neige:"#FBE0C8", astre:"#FFE6AC", lum:.6, texte:"#23392D"},
  jour:    {ciel:["#7FB0C4","#F0DDB6"], arr:"#88A7A1", av:"#22382C", encre:"#1E3328", voile:"#EBD9B4", eau:"#6E9DAA", neige:"#FBF6EC", astre:"#FFF6DA", lum:0,  texte:"#23392D"},
};
const hex = x => [1,3,5].map(i => parseInt(x.slice(i,i+2),16));
const rgba = (c, a = 1) => `rgba(${c.map(Math.round).join(",")},${a})`;
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function palette(el, matin){
  const doree = matin ? P.aube : P.couchant;
  const etapes = [[-14, P.nuit], [-5, P.nuit], [1, doree], [9, doree], [22, P.jour]];
  let i = 0; while (i < etapes.length - 2 && el > etapes[i+1][0]) i++;
  const [e0, a] = etapes[i], [e1, b] = etapes[i+1], t = Math.max(0, Math.min(1, (el - e0) / (e1 - e0)));
  const o = {}; for (const k of ["arr","av","encre","voile","eau","neige","astre","texte"]) o[k] = lerp(hex(a[k]), hex(b[k]), t);
  o.ciel = [lerp(hex(a.ciel[0]), hex(b.ciel[0]), t), lerp(hex(a.ciel[1]), hex(b.ciel[1]), t)]; o.lum = a.lum + (b.lum - a.lum) * t;
  return o;
}

/* ---------- Mise en page ---------- */
function taille(){ dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W*dpr; cv.height = H*dpr; g.setTransform(dpr,0,0,dpr,0,0); }
addEventListener("resize", taille); taille();
const easeOut = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const etroit = () => W < 720;
const largeur = () => etroit() ? W * 4.2 : W * 2.4;                 // la chaîne est plus large que l'écran : on la parcourt
const hautPx = () => Math.min(H * (etroit() ? .30 : .31), W * .3);   // 3 400 m à l'écran, même échelle pour tous les plans
const baseY = tt => H * (.76 + .22 * Math.pow(tt, 1.2));             // altitude 0 de chaque plan : l'avant est plus bas
const fracU = u => 1 - (u - U0) / (U1 - U0);                         // l'Atlantique (u petit) à droite

/* Travelling : on longe la chaîne lentement, d'une mer à l'autre ; on peut aussi la faire glisser */
const cam = {p: .5, v: 0, auto: true, repos: 0, dir: 1};
function bougerCamera(dt){
  if (cam.auto && !reduit){ cam.p += cam.dir * dt / (etroit() ? 70000 : 95000); if (cam.p > 1){ cam.p = 1; cam.dir = -1; } if (cam.p < 0){ cam.p = 0; cam.dir = 1; } }
  else { cam.p = Math.max(0, Math.min(1, cam.p + cam.v)); cam.v *= .92; if (!glisse && performance.now() - cam.repos > 6000) cam.auto = true; }
}
let glisse = null;
cv.addEventListener("pointerdown", e => { glisse = {x: e.clientX, p: cam.p}; cam.auto = false; cv.setPointerCapture(e.pointerId); });
cv.addEventListener("pointerup", () => { glisse = null; cam.repos = performance.now(); });
addEventListener("wheel", e => { cam.auto = false; cam.repos = performance.now(); cam.v += (e.deltaX || e.deltaY) / 9000; }, {passive: true});
addEventListener("keydown", e => { if (e.key === "ArrowLeft" || e.key === "ArrowRight"){ cam.auto = false; cam.repos = performance.now(); cam.v += (e.key === "ArrowRight" ? 1 : -1) * .012; } });
addEventListener("pointermove", e => {
  souris.tx = e.clientX / W; souris.ty = e.clientY / H;
  if (glisse){ cam.p = Math.max(0, Math.min(1, glisse.p - (e.clientX - glisse.x) / (largeur() - W))); cam.repos = performance.now(); }
});

/* ---------- Décor vivant ---------- */
const etoiles = Array.from({length: 220}, () => ({x: Math.random(), y: Math.random()*.62, r: Math.random()*1.1+.25, p: Math.random()*6.28}));
const nuages = Array.from({length: 6}, (_, i) => ({x: Math.random(), y: i < 3 ? .08 + Math.random()*.18 : .05 + Math.random()*.15, w: i < 3 ? .2 + Math.random()*.2 : .08 + Math.random()*.1, h: i < 3 ? .018 + Math.random()*.02 : .012 + Math.random()*.01, v: .3 + Math.random()*.7, plan: -1}));
const oiseaux = Array.from({length: 3}, () => ({cx: .25 + Math.random()*.6, cy: .3 + Math.random()*.12, r: .03 + Math.random()*.04, v: .00012 + Math.random()*.0001, p: Math.random()*6.28}));
let filante = null, prochaineFilante = 4000;

function dessinerCiel(t, M, S, d){
  const ciel = g.createLinearGradient(0, 0, 0, H*.8); ciel.addColorStop(0, rgba(M.ciel[0])); ciel.addColorStop(1, rgba(M.ciel[1]));
  g.fillStyle = ciel; g.fillRect(0, 0, W, H);
  const nuit = Math.max(0, Math.min(1, (-S.el - 3) / 8));
  if (nuit > 0){
    for (const s of etoiles){ g.globalAlpha = nuit * (.3 + .5*Math.sin(t/1100 + s.p)**2); g.fillStyle = "#F4EDDF"; g.beginPath(); g.arc(s.x*W, s.y*H, s.r, 0, 7); g.fill(); }
    if (!reduit && t > prochaineFilante){ filante = {x: .2 + Math.random()*.7, y: .05 + Math.random()*.2, t}; prochaineFilante = t + 9000 + Math.random()*14000; }
    if (filante){ const k = (t - filante.t) / 900; if (k > 1) filante = null; else { const x = filante.x*W - k*W*.18, y = filante.y*H + k*H*.08; const lg = g.createLinearGradient(x, y, x + W*.06, y - H*.03); lg.addColorStop(0, `rgba(255,250,235,${nuit*(1-k)})`); lg.addColorStop(1, "rgba(255,250,235,0)"); g.strokeStyle = lg; g.lineWidth = 1.4; g.globalAlpha = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + W*.06, y - H*.03); g.stroke(); } }
    g.globalAlpha = 1;
  }
  // soleil : on regarde vers le sud, l'est (lever) est à gauche, l'ouest (coucher) à droite
  if (S.el > -4){
    const sx = W * (.5 + (S.az - 180) / 150), sy = baseY(0) - hautPx() * .55 - (S.el / 50) * H * .62, r = Math.max(15, Math.min(W, H) * .032);
    const halo = g.createRadialGradient(sx, sy, r*.6, sx, sy, H*.55); halo.addColorStop(0, rgba(M.astre, .7)); halo.addColorStop(1, rgba(M.astre, 0));
    g.fillStyle = halo; g.fillRect(0, 0, W, H); g.fillStyle = rgba(M.astre); g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill();
  }
  // lune avec sa vraie phase
  if (nuit > 0){
    const ph = phaseLune(+d), lx = W * .8, ly = H * .17, r = Math.max(13, Math.min(W, H) * .026);
    const halo = g.createRadialGradient(lx, ly, r, lx, ly, H*.4); halo.addColorStop(0, `rgba(236,230,210,${.22*nuit*Math.sin(ph*Math.PI)})`); halo.addColorStop(1, "rgba(236,230,210,0)");
    g.fillStyle = halo; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = nuit; g.fillStyle = "rgba(236,230,210,.12)"; g.beginPath(); g.arc(lx, ly, r, 0, 7); g.fill();
    const k = Math.cos(ph * 2 * Math.PI), croit = ph < .5;   // partie éclairée : à droite quand elle croît, à gauche quand elle décroît
    g.fillStyle = "#ECE6D2"; g.beginPath();
    g.arc(lx, ly, r, -Math.PI/2, Math.PI/2, !croit);
    g.ellipse(lx, ly, Math.abs(k)*r, r, 0, Math.PI/2, -Math.PI/2, (k < 0) !== croit);
    g.fill(); g.restore();
  }
  // vautours qui tournent, le jour
  if (S.el > 4 && !reduit) for (const o of oiseaux){
    const a = t * o.v + o.p, x = (o.cx + Math.cos(a) * o.r) * W, y = (o.cy + Math.sin(a) * o.r * .35) * H, s = 5 + 2*Math.sin(t/400 + o.p);
    g.strokeStyle = rgba(M.av, .55); g.lineWidth = 1.3; g.beginPath(); g.moveTo(x - s*1.6, y - s*.3); g.quadraticCurveTo(x - s*.7, y - s*.9, x, y); g.quadraticCurveTo(x + s*.7, y - s*.9, x + s*1.6, y - s*.3); g.stroke();
  }
}

function dessinerNuages(t, M, niveau){
  for (const n of nuages){ if (n.plan !== niveau) continue;
    const x = (((n.x + t * n.v / 900000) % 1.4) - .2) * W, y = niveau >= 0 ? baseY(niveau / 5) - hautPx() * (.25 + n.y) : n.y * H, w = n.w * W, h = n.h * H;
    const gr = g.createRadialGradient(x, y, 0, x, y, w/2); gr.addColorStop(0, rgba(M.voile, niveau >= 0 ? .5 : .4)); gr.addColorStop(1, rgba(M.voile, 0));
    g.save(); g.translate(x, y); g.scale(1, h / (w/2)); g.translate(-x, -y); g.fillStyle = gr; g.beginPath(); g.arc(x, y, w/2, 0, 7); g.fill(); g.restore();
  }
}

/* ---------- La mer : une seule nappe derrière les plans, visible là où la terre s'arrête ---------- */
function dessinerMer(t, M){
  const y = baseY(0), eau = g.createLinearGradient(0, y, 0, H);
  eau.addColorStop(0, rgba(lerp(M.eau, M.ciel[1], .45))); eau.addColorStop(1, rgba(lerp(M.eau, M.av, .55)));
  g.fillStyle = eau; g.fillRect(0, y, W, H - y);
  g.strokeStyle = rgba(M.astre, .3); g.lineWidth = 1;
  for (let r = 0; r < 14; r++){ const yy = y + 3 + Math.pow(r / 14, 1.6) * (H - y); g.setLineDash([8 + r*4, 18 + r*3]); g.lineDashOffset = -(t / 1400 + r * 1.7) * (10 + r*2); g.beginPath(); g.moveTo(0, yy); g.lineTo(W, yy); g.stroke(); }
  g.setLineDash([]);
}

/* ---------- Les plans ---------- */
function dessinerPlans(t, M, d){
  const n = plans.length, s = hautPx() / 3400, neige = NEIGE[d.getMonth()];
  const chuteG = easeOut(sortie / 900);
  plans.forEach((p, i) => {
    const tt = i / (n - 1), debut = 300 + i * 260;
    const trace = reduit ? 1 : easeOut((t - debut) / 1300), remplit = reduit ? 1 : easeOut((t - debut - 700) / 900);
    p.dx = null; if (trace <= 0) return;
    const chute = easeOut((sortie - (n - 1 - i) * 70) / 750);
    // chaque plan a sa largeur : l'avant est plus large, donc glisse plus vite que le fond (profondeur)
    const lg = W + (largeur() - W) * (.8 + .4 * tt), dx = -cam.p * (lg - W) - (souris.x - .5) * tt * 26;
    const y0 = baseY(tt) + (souris.y - .5) * tt * 8 + chute * H * (.3 + .5*tt);
    const X = c => dx + (1 - c / (C-1)) * lg, Y = (h, c) => y0 - Math.max(0, h[c]) * s;
    // le plan descend jusqu'à la base du plan suivant (au bord de la mer, la côte ne fait qu'une petite marche)
    const bas = i < n - 1 ? y0 + (baseY((i+1)/(n-1)) - baseY(tt)) + 2 : H + 2;
    const c0 = Math.max(0, Math.floor((1 - (W - dx) / lg) * (C-1)) - 2), c1 = Math.min(C-1, Math.ceil((1 - (0 - dx) / lg) * (C-1)) + 2);   // colonnes visibles
    p.dx = dx; p.y0 = y0; p.lg = lg;
    if (c0 >= c1) return;
    const coul = lerp(M.arr, M.av, Math.pow(tt, .85));
    // le plan : remplissage plein (les colonnes de mer restent ouvertes)
    g.beginPath(); let ouvert = false;
    for (let c = c0; c <= c1; c++){
      if (p.mer[c]){ if (ouvert){ g.lineTo(X(c), y0); g.lineTo(X(c), bas); g.closePath(); ouvert = false; } continue; }
      if (!ouvert){ g.moveTo(X(c), bas); g.lineTo(X(c), y0); ouvert = true; }
      g.lineTo(X(c), Y(p.h, c));
    }
    if (ouvert){ g.lineTo(X(c1), bas); g.closePath(); }
    g.save(); g.globalAlpha = remplit; g.fillStyle = rgba(coul); g.fill(); g.clip();
    // neige au-dessus de la limite du mois, teintée par la lumière
    if (p.h.some((v, c) => c >= c0 && c <= c1 && v > neige - 250)){
      const yS = c => y0 - (neige + p.bruitNeige[c] * 900) * s;
      g.beginPath(); for (let c = c0; c <= c1; c++) g.lineTo(X(c), Math.min(Y(p.h, c), yS(c)));
      for (let c = c1; c >= c0; c--) g.lineTo(X(c), Math.max(Y(p.h, c), yS(c)) + 1);
      g.closePath(); g.fillStyle = rgba(lerp(M.neige, coul, tt * .45), .85 - tt * .3); g.fill();
    }
    // voile de profondeur en bas du plan (perspective aérienne)
    const vg = g.createLinearGradient(0, y0 - hautPx()*.3, 0, y0 + H*.02); vg.addColorStop(0, rgba(M.voile, 0)); vg.addColorStop(1, rgba(M.voile, .08 * (1 - tt*.6)));
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    // hachures : crêtes intérieures du plan, en traits fins
    g.globalAlpha = remplit * .17; g.strokeStyle = rgba(M.av); g.lineWidth = .8;
    p.bandes.forEach((bh, nb) => { if (nb % 2) return; g.beginPath(); let premier = true; for (let c = c0; c <= c1; c += 2){ if (p.mer[c]) { premier = true; continue; } const x = X(c), y = Y(bh, c) + 3; premier ? g.moveTo(x, y) : g.lineTo(x, y); premier = false; } g.stroke(); });
    g.restore();
    // trait de crête à la plume, tracé de la Méditerranée vers l'Atlantique
    const fin = Math.floor((C-1) * (1 - trace));
    g.beginPath(); let premier = true;
    for (let c = c1; c >= Math.max(c0, fin); c--){ if (p.mer[c]) { premier = true; continue; } premier ? g.moveTo(X(c), Y(p.h, c)) : g.lineTo(X(c), Y(p.h, c)); premier = false; }
    g.strokeStyle = rgba(lerp(M.encre, M.av, tt*.6), .55 + .35*tt); g.lineWidth = .9 + tt * 1.2; g.lineJoin = "round"; g.stroke();
    if (trace < 1 && fin >= c0 && fin <= c1 && !p.mer[fin]){ g.fillStyle = rgba(M.encre); g.beginPath(); g.arc(X(fin), Y(p.h, fin), 2.2, 0, 7); g.fill(); }
    // nuages accrochés entre les plans
    dessinerNuages(t, M, i);
    // cabanes de ce plan
    for (const c of cabanes) if (c.plan === i){
      const x = dx + fracU(c.u) * lg, y = y0 - (c.alt || 0) * s;
      const ap = reduit ? 1 : easeOut((t - 2600 - (U1 - c.u) * 4) / 700) * (1 - chuteG);
      c.x = ap > 0 ? x : null; c.y = y;
      if (ap <= 0 || x < -10 || x > W + 10) continue;
      const r = 2 + 1.3 * tt;
      if (M.lum > .2){ const hl = g.createRadialGradient(x, y, 0, x, y, r*7); hl.addColorStop(0, `rgba(247,196,100,${.6*M.lum*ap*(.7+.3*Math.sin(t/800+c.ph))})`); hl.addColorStop(1, "rgba(247,196,100,0)"); g.fillStyle = hl; g.fillRect(x-r*7, y-r*7, r*14, r*14); }
      g.globalAlpha = ap; g.fillStyle = c === survol ? "#FFFFFF" : M.lum > .2 ? "#F9D08A" : "#B5751F";
      g.beginPath(); g.arc(x, y, c === survol ? r + 2 : r, 0, 7); g.fill();
      if (M.lum <= .2){ g.strokeStyle = "rgba(255,250,240,.9)"; g.lineWidth = 1.1; g.stroke(); }
      g.globalAlpha = 1;
    }
  });
}

let zonesTexte = [];
function mesurerTextes(){ zonesTexte = [...document.querySelectorAll("[data-evite]")].map(e => e.getBoundingClientRect()); }
addEventListener("resize", () => setTimeout(mesurerTextes, 50)); setTimeout(mesurerTextes, 3200); setTimeout(mesurerTextes, 400);

/* ---------- Sommets et mers, façon table d'orientation ---------- */
const SOMMETS = ["Aneto","Vignemale","Pic du Midi d'Ossau","Canigou","Mont Perdu","Pica d'Estats","Pic du Midi de Bigorre","Balaïtous","Pic d'Anie","La Rhune","Carlit","Mont Valier","Posets","Puigmal","Néouvielle","Pic d'Orhy","Comapedrosa"];
function dessinerLegendes(t, M){
  const ap = reduit ? 1 : easeOut((t - 2300) / 900) * (1 - easeOut(sortie / 300));
  if (ap <= 0) return;
  const s = hautPx() / 3400, pos = [];
  for (const so of R.sommets){
    const pl = plans[planDe(bandeDe(so.v))]; if (pl.dx == null) continue;
    const x = pl.dx + fracU(so.u) * pl.lg, y = pl.y0 - (so.srtm || so.alt) * s;
    if (x > 20 && x < W - 20) pos.push({so, x, y, rang: SOMMETS.indexOf(so.nom)});
  }
  pos.sort((a, b) => a.rang - b.rang);
  const pris = [], encre = rgba(M.texte), halo = M.lum > .8 ? "rgba(10,20,18,.5)" : "rgba(250,244,232,.42)";
  g.textAlign = "center"; g.lineJoin = "round";
  for (const p of pos){
    g.font = `italic 400 ${etroit() ? 12.5 : 13.5}px Fraunces, Georgia, serif`;
    const w = g.measureText(p.so.nom).width + 12; if (p.x - w/2 < 6 || p.x + w/2 > W - 6) continue;
    let ly = p.y - 22, e = 0; while (pris.some(q => Math.abs(q.x - p.x) < (q.w + w)/2 && Math.abs(q.y - ly) < 30) && e < 3){ ly -= 30; e++; }
    if (e >= 3) continue;
    if (zonesTexte.some(z => p.x + w/2 > z.left - 8 && p.x - w/2 < z.right + 8 && ly - 26 < z.bottom + 6 && p.y > z.top)) continue;
    pris.push({x: p.x, y: ly, w});
    const alt = `${p.so.alt.toLocaleString("fr-FR")} m`;
    g.globalAlpha = ap * .7; g.strokeStyle = encre; g.lineWidth = .8; g.beginPath(); g.moveTo(p.x, ly + 5); g.lineTo(p.x, p.y - 4); g.stroke();
    g.globalAlpha = ap; g.strokeStyle = halo; g.lineWidth = 3; g.strokeText(p.so.nom, p.x, ly); g.fillStyle = encre; g.fillText(p.so.nom, p.x, ly);
    g.font = `800 9.5px "Nunito Sans", sans-serif`; g.globalAlpha = ap * .75; g.strokeText(alt, p.x, ly - 14); g.fillText(alt, p.x, ly - 14);
  }
  // les deux mers
  const avant = plans[plans.length - 1];
  if (avant.dx != null){
    g.font = `italic 400 ${etroit() ? 15 : 19}px Fraunces, Georgia, serif`;
    for (const [nom, u] of [["Mer Méditerranée", U1 - 20], ["Océan Atlantique", U0 + 16]]){
      const x = avant.dx + fracU(u) * avant.lg; if (x < 70 || x > W - 70) continue;
      g.globalAlpha = ap * .9; g.fillStyle = rgba(M.astre); g.fillText(nom, x, H * .93);
    }
  }
  g.globalAlpha = 1;
}

/* ---------- Boucle ---------- */
const etat = {};
let prec = performance.now();
function boucle(now){
  const t = now - t0, dt = Math.min(64, now - prec); prec = now;
  souris.x += (souris.tx - souris.x) * .06; souris.y += (souris.ty - souris.y) * .06;
  bougerCamera(dt);
  const d = reglage.date || new Date(), S = soleil(+d), M = palette(S.el, S.az < 180);
  dessinerCiel(t, M, S, d);
  dessinerNuages(t, M, -1);
  dessinerMer(t, M);
  dessinerPlans(t, M, d);
  dessinerLegendes(t, M);
  if (sortie) sortie += dt;
  etat.S = S; etat.M = M; etat.d = d;
  requestAnimationFrame(boucle);
}
requestAnimationFrame(boucle);

/* Survol d'une cabane : bulle avec son nom */
const bulle = document.getElementById("bulle");
addEventListener("pointermove", e => {
  let best = null, dmin = 14;
  for (const c of cabanes){ if (c.x == null) continue; const dd = Math.hypot(c.x - e.clientX, c.y - e.clientY); if (dd < dmin){ dmin = dd; best = c; } }
  survol = best; cv.style.cursor = best ? "pointer" : glisse ? "grabbing" : "grab";
  if (best){ bulle.hidden = false; bulle.innerHTML = `<b>${best.nom}</b><span>${best.alt ? best.alt.toLocaleString("fr-FR") + " m · " : ""}${best.statut === "faite" ? "testée" : "non testée"}</span>`;
    bulle.style.left = best.x + "px"; bulle.style.top = (best.y - 14) + "px"; } else bulle.hidden = true;
});

/* Le petit mot de l'heure : heure réelle, moment, neige, lever ou coucher */
function texteHeure(){
  const d = reglage.date || new Date(), S = soleil(+d), {lever, coucher} = leverCoucher(d), hm = x => x ? `${x.getHours()} h ${String(x.getMinutes()).padStart(2,"0")}` : "";
  const matin = S.az < 180;
  const moment = S.el < -6 ? (matin ? "fin de nuit" : "nuit") + " sur les crêtes" : S.el < 6 ? (matin ? "l'aube se lève" : "le soleil se couche") : S.el < 25 ? (matin ? "matinée" : "fin d'après-midi") + " en montagne" : "plein jour sur la chaîne";
  const suite = lever && d < lever ? `lever du soleil à ${hm(lever)}` : coucher && d < coucher ? `coucher du soleil à ${hm(coucher)}` : lever ? `lever du soleil demain vers ${hm(lever)}` : "";
  return {heure: hm(d), date: `${d.getDate()} ${MOIS[d.getMonth()]}`, moment, details: [`neige dès ${NEIGE[d.getMonth()].toLocaleString("fr-FR")} m`, suite].filter(Boolean)};
}

window.Accueil = {
  heure: h => { if (h == null) reglage.date = null; else { const d = new Date(reglage.date || Date.now()); d.setHours(Math.floor(h), Math.round(h % 1 * 60), 0, 0); reglage.date = d; } },
  mois: m => { const d = new Date(reglage.date || Date.now()); d.setMonth(m); reglage.date = d; },
  rejouer: () => { t0 = performance.now(); sortie = 0; },
  entrer: () => { sortie = 1; },
  aller: p => { cam.p = p; cam.auto = false; cam.repos = performance.now() + 1e9; },
  texteHeure,
};
})();
