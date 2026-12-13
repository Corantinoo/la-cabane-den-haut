/* Écran d'accueil « les cabanes d'en haut » : la chaîne des Pyrénées dessinée à partir des vraies altitudes.
   Deux rendus sur le même relief : « horizon » (couches pleines, lumière du moment) et « crêtes » (lignes à l'encre).
   Aucune dépendance : canvas 2D. Le relief arrive dans window.RELIEF (voir pyrenees_dem.py). */
(function(){
"use strict";
const R = window.RELIEF, B = R.couches.length, C = R.colonnes, L = R.longueur_km;
const cv = document.getElementById("relief"), g = cv.getContext("2d");
const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
let W = 0, H = 0, dpr = 1, mode = "horizon", moment = momentDuJour(), t0 = performance.now(), sortie = 0;
let souris = {x: .5, y: .5, tx: .5, ty: .5, vue: false}, survol = null;

/* Plans de l'horizon (façon Firewatch) : les 48 bandes, de l'arrière (Espagne) à l'avant (piémont), regroupées en 6 plans */
const PLANS = [[0,13],[13,18],[18,23],[23,29],[29,36],[36,B]];
const lisse = (h, r) => { const o = new Float32Array(h.length); for (let i=0;i<h.length;i++){ let s=0,n=0; for (let j=-r;j<=r;j++){ const k=i+j; if(k>=0&&k<h.length){s+=h[k];n++;} } o[i]=s/n; } return o; };
const plans = PLANS.map(([a,b], i) => { const h = new Float32Array(C); for (let k=a;k<b;k++){ const c=R.couches[k]; for (let x=0;x<C;x++) if (c[x]>h[x]) h[x]=c[x]; }
  return {a, b, h: lisse(h, 1), bandes: Array.from({length: b-a}, (_, n) => lisse(Float32Array.from(R.couches[a+n]), 2))}; });
const bandeDe = v => Math.max(0, Math.min(B-1, Math.floor((v - R.bandes[0]) / (R.bandes[B] - R.bandes[0]) * B)));
const cabanes = R.cabanes.map(c => ({...c, k: bandeDe(c.v), ph: Math.random()*6.28}));
cabanes.forEach(c => c.plan = PLANS.findIndex(([a,b]) => c.k >= a && c.k < b));

/* Lumières. ciel : haut/bas ; plans : couleur du fond → couleur de l'avant ; encre : trait de crête ; astre : soleil ou lune (x, y en fraction d'écran) */
const MOMENTS = {
  aube:     {ciel:["#B9B4CC","#F3D6BC"], arr:"#BCA3B4", av:"#263A31", encre:"#3B2F3A", voile:"#F6DCC6", astre:"#FFF1DC", ax:.84, ay:.50, lum:.35, texte:"#23392D"},
  jour:     {ciel:["#B8CFD3","#F4EDDF"], arr:"#AFC0BE", av:"#23392D", encre:"#23392D", voile:"#F4EDDF", astre:"#FFF8E6", ax:.84, ay:.16, lum:0, texte:"#23392D"},
  couchant: {ciel:["#E59A55","#F7DCA8"], arr:"#D2876A", av:"#2B2523", encre:"#3A1F17", voile:"#F8D49C", astre:"#FFE7B0", ax:.42, ay:.56, lum:.6, texte:"#23392D"},
  nuit:     {ciel:["#0C1719","#1E3431"], arr:"#2F4946", av:"#0A1311", encre:"#BFD0C6", voile:"#21403B", astre:"#ECE6D2", ax:.82, ay:.15, lum:1, texte:"#F4EDDF"},
};
function momentDuJour(){ const h = new Date().getHours(); return h < 6 || h >= 21 ? "nuit" : h < 9 ? "aube" : h < 18 ? "jour" : "couchant"; }
const hex = x => [1,3,5].map(i => parseInt(x.slice(i,i+2),16));
const mix = (a, b, t, al = 1) => { const A=hex(a), Bc=hex(b); return `rgba(${A.map((v,i)=>Math.round(v+(Bc[i]-v)*t)).join(",")},${al})`; };
const etoiles = Array.from({length: 180}, () => ({x: Math.random(), y: Math.random()*.6, r: Math.random()*1.1+.25, p: Math.random()*6.28}));

function taille(){
  dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight;
  cv.width = W*dpr; cv.height = H*dpr; g.setTransform(dpr,0,0,dpr,0,0);
}
addEventListener("resize", taille); taille();
addEventListener("pointermove", e => { souris.tx = e.clientX / W; souris.ty = e.clientY / H; souris.vue = true; });

/* Géométrie : largeur de la chaîne (plus large que l'écran sur mobile : on la parcourt en travelling) */
function geo(t){
  const etroit = W < 720, lg = etroit ? W * 3 : W * 1.04;
  const pan = etroit ? (Math.sin(t/14000 - 1.2) * .5 + .5) * (lg - W) : (lg - W) / 2 + (souris.x - .5) * 14;
  const haut = Math.min(H * (etroit ? .36 : .44), lg * .11);   // hauteur à l'écran de 3 400 m sur le plan du fond
  return {lg, pan, haut, etroit};
}
const baseY = t => H * (.70 + .30 * Math.pow(t, 1.1));   // t : 0 = plan du fond, 1 = premier plan
const echelle = t => 1 - .45 * t;                          // le premier plan (piémont) est moins exagéré

function easeOut(x){ return 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3); }

function dessinerHorizon(t, G){
  const M = MOMENTS[moment], n = plans.length;
  const ciel = g.createLinearGradient(0, 0, 0, H*.75); ciel.addColorStop(0, M.ciel[0]); ciel.addColorStop(1, M.ciel[1]);
  g.fillStyle = ciel; g.fillRect(0, 0, W, H);
  if (moment === "nuit") for (const s of etoiles){ g.globalAlpha = .3 + .5*Math.sin(t/1100 + s.p)**2; g.fillStyle = "#F4EDDF"; g.beginPath(); g.arc(s.x*W, s.y*H, s.r, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  const ax = M.ax*W - (souris.x-.5)*6, ay = M.ay*H, ar = Math.max(16, Math.min(W, H)*.035);
  const halo = g.createRadialGradient(ax, ay, ar*.5, ax, ay, H*.5); halo.addColorStop(0, mix(M.astre, M.astre, 0, moment === "jour" ? .55 : .7)); halo.addColorStop(1, mix(M.astre, M.astre, 0, 0));
  g.fillStyle = halo; g.fillRect(0, 0, W, H);
  g.fillStyle = M.astre; g.beginPath(); g.arc(ax, ay, ar, 0, 7); g.fill();
  if (moment === "nuit"){ g.fillStyle = M.ciel[0]; g.beginPath(); g.arc(ax + ar*.42, ay - ar*.22, ar*.92, 0, 7); g.fill(); }

  const chuteG = easeOut(sortie / 900);
  plans.forEach((p, i) => {
    const tt = i / (n - 1), debut = 300 + i * 260;
    const trace = reduit ? 1 : easeOut((t - debut) / 1300);            // la plume dessine la crête de gauche à droite
    const remplit = reduit ? 1 : easeOut((t - debut - 700) / 900);     // puis la couleur s'installe
    if (trace <= 0) return;
    const chute = easeOut((sortie - (n - 1 - i) * 70) / 750);
    const dx = -G.pan - (souris.x - .5) * tt * 30, y0 = baseY(tt) + (souris.y - .5) * tt * 10 + chute * H * (.3 + .5*tt);
    const s = G.haut * echelle(tt) / 3400, X = c => dx + c / (C-1) * G.lg, Y = (h, c) => y0 - h[c] * s;
    const coul = mix(M.arr, M.av, Math.pow(tt, .85)), encre = mix(M.encre, M.av, tt*.6, .55 + .35*tt);
    const fin = Math.floor((C-1) * trace);
    // remplissage plein
    g.beginPath(); g.moveTo(X(0), H + 2);
    for (let c = 0; c < C; c++) g.lineTo(X(c), Y(p.h, c));
    g.lineTo(X(C-1), H + 2); g.closePath();
    g.save(); g.globalAlpha = remplit; g.fillStyle = coul; g.fill();
    // voile de profondeur en bas de chaque plan (perspective aérienne)
    const vg = g.createLinearGradient(0, y0 - G.haut*.25*echelle(tt), 0, y0 + H*.02);
    vg.addColorStop(0, mix(M.voile, M.voile, 0, 0)); vg.addColorStop(1, mix(M.voile, M.voile, 0, .22 * (1 - tt*.6)));
    g.clip(); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    // hachures : les crêtes intérieures du plan, en traits fins
    g.globalAlpha = remplit * (moment === "nuit" ? .22 : .16); g.strokeStyle = mix(M.av, M.av, 0); g.lineWidth = .8;
    p.bandes.forEach((bh, nb) => { if (nb % 2) return; g.beginPath(); for (let c = 0; c < C; c += 2) { const x = X(c), y = Y(bh, c) + 3; c ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); });
    // neige au-dessus de 2 700 m sur les deux plans du fond
    if (i < 2 && moment !== "nuit"){ g.globalAlpha = remplit * .5; g.fillStyle = mix(M.voile, "#FFFFFF", .6, .55); g.fillRect(0, 0, W, y0 - 2750 * s); }
    g.restore();
    // trait de crête à la plume
    g.beginPath();
    for (let c = 0; c <= fin; c++) c ? g.lineTo(X(c), Y(p.h, c)) : g.moveTo(X(c), Y(p.h, c));
    g.strokeStyle = encre; g.lineWidth = .9 + tt * 1.2; g.lineJoin = "round"; g.stroke();
    if (trace < 1){ g.fillStyle = encre; g.beginPath(); g.arc(X(fin), Y(p.h, fin), 2, 0, 7); g.fill(); }  // pointe de la plume
    // cabanes de ce plan
    for (const c of cabanes) if (c.plan === i){
      const x = dx + c.u / L * G.lg, y = y0 - (c.alt || 0) * s;
      c.x = x; c.y = y;
      const ap = reduit ? 1 : easeOut((t - 2600 - c.u * 4) / 700) * (1 - chuteG);
      if (ap <= 0 || x < -10 || x > W + 10) { if (ap <= 0) c.x = null; continue; }
      const nuit = M.lum, r = 2 + 1.3 * tt;
      if (nuit > .2){ const hl = g.createRadialGradient(x, y, 0, x, y, r*7); hl.addColorStop(0, `rgba(247,196,100,${.6*nuit*ap*(.7+.3*Math.sin(t/800+c.ph))})`); hl.addColorStop(1, "rgba(247,196,100,0)"); g.fillStyle = hl; g.fillRect(x-r*7, y-r*7, r*14, r*14); }
      g.globalAlpha = ap; g.fillStyle = c === survol ? "#FFFFFF" : nuit > .2 ? "#F9D08A" : "#B5751F";
      g.beginPath(); g.arc(x, y, c === survol ? r + 2 : r, 0, 7); g.fill();
      if (nuit <= .2){ g.strokeStyle = "rgba(255,250,240,.9)"; g.lineWidth = 1.1; g.stroke(); }
      g.globalAlpha = 1;
    }
  });
  dessinerSommets(t, G, M.texte, 0);
}

/* Lignes de crête : 48 profils à l'encre, l'avant cache l'arrière */
function dessinerCretes(t, G){
  const sombre = moment === "nuit", papier = sombre ? "#16241F" : "#F4EDDF", encre = sombre ? "#E9E1CF" : "#23392D";
  g.fillStyle = papier; g.fillRect(0, 0, W, H);
  const n = B, pas = 1;
  for (let k = 0; k < n; k++){
    const tt = k / (n - 1), d = reduit ? 1 : easeOut((t - 200 - k * 55) / 1500), chute = easeOut((sortie - k*12) / 600);
    if (d <= 0) continue;
    const y0 = H * (.30 + .62 * tt) + chute * H * .6, s = G.haut * (.55 + .35*tt) / 3400, dx = -G.pan - (souris.x - .5) * tt * 20;
    const h = R.couches[k], fin = Math.floor((C - 1) * d);
    // loupe : les lignes proches du curseur se soulèvent un peu
    const lev = souris.vue ? Math.exp(-(((y0 - souris.y*H) / (H*.06))**2)) : 0;
    g.beginPath(); g.moveTo(dx, y0);
    for (let c = 0; c <= fin; c += pas){ const x = dx + c/(C-1)*G.lg, bump = lev * Math.exp(-(((x - souris.x*W)/(W*.08))**2)) * H*.03; g.lineTo(x, y0 - h[c]*s - bump); }
    const xf = dx + fin/(C-1)*G.lg;
    g.lineTo(xf, y0 + 2); g.lineTo(dx, y0 + 2); g.closePath();
    g.fillStyle = papier; g.fill();
    g.strokeStyle = encre; g.globalAlpha = (.35 + .65 * tt) * (1 - chute); g.lineWidth = .7 + tt * 1.1; g.stroke(); g.globalAlpha = 1;
    for (const c of cabanes) if (c.k === k){
      const x = dx + c.u / L * G.lg, y = y0 - (c.alt||0) * s; c.x = x; c.y = y;
      const ap = reduit ? 1 : easeOut((t - 2600 - c.u*2) / 500) * (1 - chute);
      if (ap <= 0) continue;
      g.globalAlpha = ap; g.fillStyle = c === survol ? encre : "#B5751F"; g.beginPath(); g.arc(x, y, c === survol ? 4.5 : 3, 0, 7); g.fill();
      g.strokeStyle = papier; g.lineWidth = 1.2; g.stroke(); g.globalAlpha = 1;
    }
  }
  dessinerSommets(t, G, encre, 1);
}

/* Sommets façon table d'orientation : nom en italique et altitude, juste au-dessus du vrai sommet, sans chevauchement */
const IMPORTANTS = new Set(["Aneto","Vignemale","Pic du Midi d'Ossau","Canigou","Mont Perdu","Pica d'Estats","Pic du Midi de Bigorre","Balaïtous","Pic d'Anie","La Rhune","Carlit","Mont Valier"]);
function dessinerSommets(t, G, coul, cretes){
  const ap = reduit ? 1 : easeOut((t - 2300) / 900) * (1 - easeOut(sortie / 300));
  if (ap <= 0) return;
  const pos = [];
  for (const s of R.sommets){
    if (!IMPORTANTS.has(s.nom) && (G.etroit || W < 1300)) continue;
    const k = bandeDe(s.v), pi = PLANS.findIndex(([a,b]) => k >= a && k < b), tt = cretes ? k/(B-1) : pi / (PLANS.length - 1);
    const x = -G.pan - (souris.x - .5) * tt * (cretes ? 20 : 30) + s.u / L * G.lg;
    const y = cretes ? H*(.30+.62*tt) - (s.srtm||s.alt) * G.haut*(.55+.35*tt)/3400 : baseY(tt) + (souris.y - .5)*tt*10 - (s.srtm || s.alt) * G.haut * echelle(tt) / 3400;
    if (x > 24 && x < W - 24) pos.push({s, x, y, imp: IMPORTANTS.has(s.nom)});
  }
  pos.sort((a, b) => (b.imp - a.imp) || (a.y - b.y));
  const pris = [];
  g.textAlign = "center";
  for (const p of pos){
    g.font = `italic 400 ${G.etroit ? 12 : 13.5}px Fraunces, Georgia, serif`;
    const w = g.measureText(p.s.nom).width + 10;
    if (p.x - w/2 < 6 || p.x + w/2 > W - 6) continue;
    let ly = p.y - 22, essais = 0;
    while (pris.some(q => Math.abs(q.x - p.x) < (q.w + w) / 2 && Math.abs(q.y - ly) < 30) && essais < 4){ ly -= 30; essais++; }
    if (essais >= 4) continue;
    pris.push({x: p.x, y: ly, w});
    g.globalAlpha = ap * .7; g.strokeStyle = coul; g.lineWidth = .8; g.beginPath(); g.moveTo(p.x, ly + 5); g.lineTo(p.x, p.y - 4); g.stroke();
    const halo = moment === "nuit" || cretes === 2 ? "rgba(10,20,18,.5)" : "rgba(250,244,232,.42)", alt = `${p.s.alt.toLocaleString("fr-FR")} m`;
    g.lineJoin = "round"; g.strokeStyle = halo; g.lineWidth = 3;
    g.globalAlpha = ap; g.strokeText(p.s.nom, p.x, ly); g.fillStyle = coul; g.fillText(p.s.nom, p.x, ly);
    g.font = `800 9.5px "Nunito Sans", sans-serif`; g.globalAlpha = ap * .75; g.strokeText(alt, p.x, ly - 14); g.fillText(alt, p.x, ly - 14);
  }
  g.globalAlpha = 1;
}

function boucle(now){
  const t = now - t0;
  souris.x += (souris.tx - souris.x) * .06; souris.y += (souris.ty - souris.y) * .06;
  const G = geo(t);
  (mode === "horizon" ? dessinerHorizon : dessinerCretes)(t, G);
  if (sortie) sortie += 16;
  requestAnimationFrame(boucle);
}
requestAnimationFrame(boucle);

/* Survol d'une cabane : bulle avec son nom */
const bulle = document.getElementById("bulle");
addEventListener("pointermove", e => {
  let best = null, dmin = 14;
  for (const c of cabanes){ if (c.x == null) continue; const d = Math.hypot(c.x - e.clientX, c.y - e.clientY); if (d < dmin){ dmin = d; best = c; } }
  survol = best; cv.style.cursor = best ? "pointer" : "";
  if (best){ bulle.hidden = false; bulle.innerHTML = `<b>${best.nom}</b><span>${best.alt ? best.alt.toLocaleString("fr-FR") + " m · " : ""}${best.statut === "faite" ? "testée" : "non testée"}</span>`;
    bulle.style.left = best.x + "px"; bulle.style.top = (best.y - 14) + "px"; } else bulle.hidden = true;
});

window.Accueil = {
  mode: m => { mode = m; t0 = performance.now(); sortie = 0; },
  moment: m => { moment = m; },
  rejouer: () => { t0 = performance.now(); sortie = 0; },
  entrer: () => { sortie = 1; },
  get momentActuel(){ return moment; },
};
})();
