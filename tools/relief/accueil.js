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

/* Couches de l'horizon : on regroupe les bandes (de l'arrière vers l'avant) en 7 plans */
const PLANS = [[0,10],[10,16],[16,21],[21,26],[26,31],[31,38],[38,B]];
const plans = PLANS.map(([a,b]) => { const h = new Float32Array(C); for (let k=a;k<b;k++){ const c=R.couches[k]; for (let i=0;i<C;i++) if (c[i]>h[i]) h[i]=c[i]; } return {a,b,h}; });
const lisse = (h, r) => { const o = new Float32Array(h.length); for (let i=0;i<h.length;i++){ let s=0,n=0; for (let j=-r;j<=r;j++){ const k=i+j; if(k>=0&&k<h.length){s+=h[k];n++;} } o[i]=s/n; } return o; };
plans.forEach((p,i) => p.h = lisse(p.h, i < 2 ? 1 : 2));
const bandeDe = v => Math.max(0, Math.min(B-1, Math.floor((v - R.bandes[0]) / (R.bandes[B] - R.bandes[0]) * B)));
const cabanes = R.cabanes.map(c => ({...c, k: bandeDe(c.v), ph: Math.random()*6.28}));
cabanes.forEach(c => c.plan = PLANS.findIndex(([a,b]) => c.k >= a && c.k < b));

/* Lumières : aube, jour, couchant, nuit. ciel haut/bas, plans arrière→avant, brume, astre */
const MOMENTS = {
  aube:     {ciel:["#C9B7C9","#F2D3B3"], arr:"#B9A6B8", av:"#2E3B33", brume:"rgba(246,222,200,.55)", astre:"#F7E2C2", lum:.35, texte:"#23392D"},
  jour:     {ciel:["#BFD3DA","#F4EDDF"], arr:"#A9BBBE", av:"#23392D", brume:"rgba(244,237,223,.6)", astre:"#FFF6DE", lum:.0, texte:"#23392D"},
  couchant: {ciel:["#E7A55E","#F6D9A6"], arr:"#C98B67", av:"#2A2A27", brume:"rgba(246,206,150,.45)", astre:"#FCE3A8", lum:.6, texte:"#23392D"},
  nuit:     {ciel:["#0E1A1C","#1F3330"], arr:"#2C4441", av:"#0B1412", brume:"rgba(120,150,145,.18)", astre:"#E9E4D2", lum:1, texte:"#F4EDDF"},
};
function momentDuJour(){ const h = new Date().getHours(); return h < 6 || h >= 21 ? "nuit" : h < 9 ? "aube" : h < 18 ? "jour" : "couchant"; }
const mix = (a, b, t) => { const p = x => [1,3,5].map(i => parseInt(x.slice(i,i+2),16)); const A=p(a),Bc=p(b); return `rgb(${A.map((v,i)=>Math.round(v+(Bc[i]-v)*t)).join(",")})`; };
const etoiles = Array.from({length: 160}, () => ({x: Math.random(), y: Math.random()*.55, r: Math.random()*1.2+.2, p: Math.random()*6.28}));

function taille(){
  dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight;
  cv.width = W*dpr; cv.height = H*dpr; g.setTransform(dpr,0,0,dpr,0,0);
}
addEventListener("resize", taille); taille();
addEventListener("pointermove", e => { souris.tx = e.clientX / W; souris.ty = e.clientY / H; souris.vue = true; });

/* Géométrie : largeur de la chaîne (plus large que l'écran sur mobile : on la parcourt en travelling) */
function geo(t){
  const etroit = W < 720, lg = etroit ? W * 2.6 : W * 1.06;
  const pan = etroit ? (Math.sin(t/16000) * .5 + .5) * (lg - W) : (lg - W) / 2 + (souris.x - .5) * 18;
  const haut = Math.min(H * .36, lg * .085);         // 3 400 m ≈ ce nombre de pixels au premier plan
  return {lg, pan, haut, etroit};
}
const baseY = t => H * (.60 + .33 * Math.pow(t, 1.25));   // t : 0 = arrière, 1 = avant
const echelle = t => .62 + .5 * t;

function easeOut(x){ return 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3); }

function dessinerHorizon(t, G){
  const M = MOMENTS[moment];
  const ciel = g.createLinearGradient(0, 0, 0, H*.8); ciel.addColorStop(0, M.ciel[0]); ciel.addColorStop(1, M.ciel[1]);
  g.fillStyle = ciel; g.fillRect(0, 0, W, H);
  if (moment === "nuit") for (const s of etoiles){ g.globalAlpha = .35 + .45*Math.sin(t/900 + s.p)**2; g.fillStyle = "#F4EDDF"; g.beginPath(); g.arc(s.x*W, s.y*H, s.r, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  // astre : soleil ou lune, posé au-dessus de la chaîne
  const ax = moment === "aube" ? .78 : moment === "couchant" ? .2 : moment === "nuit" ? .72 : .62, ay = moment === "jour" ? .16 : moment === "nuit" ? .14 : .42;
  const halo = g.createRadialGradient(ax*W, ay*H, 0, ax*W, ay*H, H*.35); halo.addColorStop(0, M.astre); halo.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = halo; g.globalAlpha = moment === "jour" ? .5 : .8; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
  g.fillStyle = M.astre; g.beginPath(); g.arc(ax*W, ay*H, Math.max(14, H*.028), 0, 7); g.fill();
  if (moment === "nuit"){ g.fillStyle = M.ciel[0]; g.beginPath(); g.arc(ax*W + H*.012, ay*H - H*.006, Math.max(13, H*.026), 0, 7); g.fill(); }

  const n = plans.length;
  plans.forEach((p, i) => {
    const tt = i / (n - 1), entree = reduit ? 1 : easeOut((t - 250 - i*170) / 1400), chute = easeOut((sortie - i*60) / 700);
    const dy = (1 - entree) * H * .45 + chute * H * (.25 + tt*.5), dx = -G.pan - (souris.x - .5) * tt * 26;
    const y0 = baseY(tt) + dy + (souris.y - .5) * tt * 8, s = G.haut * echelle(tt) / 3400;
    const coul = mix(MOMENTS[moment].arr, MOMENTS[moment].av, Math.pow(tt, .9));
    g.beginPath(); g.moveTo(dx, H + 2);
    for (let c = 0; c < C; c += 1) g.lineTo(dx + c / (C-1) * G.lg, y0 - p.h[c] * s);
    g.lineTo(dx + G.lg, H + 2); g.closePath(); g.fillStyle = coul; g.fill();
    // neige légère sur les plans du fond (au-dessus de 2 600 m), sauf la nuit
    if (i <= 2 && moment !== "nuit"){
      g.save(); g.clip(); g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(0, 0, W, y0 - 2600 * s); g.restore();
    }
    // brume qui dérive entre les plans
    if (i < n - 1){
      const by = y0 - G.haut * .05, bg = g.createLinearGradient(0, by - H*.06, 0, by + H*.05);
      bg.addColorStop(0, "rgba(0,0,0,0)"); bg.addColorStop(.6, MOMENTS[moment].brume); bg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = bg; g.globalAlpha = .55 + .25 * Math.sin(t/4000 + i); g.fillRect(0, by - H*.06, W, H*.11); g.globalAlpha = 1;
    }
    // cabanes de ce plan
    for (const c of cabanes) if (c.plan === i){
      const x = dx + c.u / L * G.lg, y = y0 - (c.alt || 0) * s;
      c.x = x; c.y = y;
      const apparait = reduit ? 1 : easeOut((t - 2300 - c.u*3) / 600) * (1 - chute);
      if (apparait <= 0 || x < -10 || x > W + 10) continue;
      const nuit = MOMENTS[moment].lum, r = 2.2 + 1.2 * tt;
      if (nuit > .2){ const hl = g.createRadialGradient(x, y, 0, x, y, r*6); hl.addColorStop(0, `rgba(240,180,80,${.55*nuit*apparait*(.75+.25*Math.sin(t/700+c.ph))})`); hl.addColorStop(1, "rgba(240,180,80,0)"); g.fillStyle = hl; g.fillRect(x-r*6, y-r*6, r*12, r*12); }
      g.globalAlpha = apparait; g.fillStyle = c === survol ? "#fff" : nuit > .2 ? "#F7C873" : "#B5751F";
      g.beginPath(); g.arc(x, y, c === survol ? r + 1.8 : r, 0, 7); g.fill();
      if (nuit <= .2){ g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 1; g.stroke(); }
      g.globalAlpha = 1;
    }
  });
  dessinerSommets(t, G, MOMENTS[moment].texte, 0);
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

/* Sommets façon table d'orientation : nom en italique, trait fin jusqu'au sommet réel */
function dessinerSommets(t, G, coul, cretes){
  const ap = reduit ? 1 : easeOut((t - 2000) / 900) * (1 - easeOut(sortie / 300));
  if (ap <= 0) return;
  g.font = `italic 400 ${G.etroit ? 12 : 13}px Fraunces, Georgia, serif`; g.textAlign = "center";
  let dernier = -1e9;
  for (const s of R.sommets.slice().sort((a,b) => a.u - b.u)){
    const k = bandeDe(s.v), tt = cretes ? k/(B-1) : PLANS.findIndex(([a,b]) => k >= a && k < b) / (PLANS.length - 1);
    const x = -G.pan - (souris.x - .5) * tt * (cretes ? 20 : 26) + s.u / L * G.lg;
    const y = (cretes ? H*(.30+.62*tt) : baseY(tt) + (souris.y - .5)*tt*8) - (s.srtm || s.alt) * G.haut * (cretes ? (.55+.35*tt) : echelle(tt)) / 3400;
    if (x < 30 || x > W - 30 || x - dernier < (G.etroit ? 70 : 62)) continue;
    dernier = x;
    const ly = Math.min(y - 18, H * .5 - 20) - (s.u % 3) * 7;
    g.globalAlpha = ap * .8; g.strokeStyle = coul; g.lineWidth = .7; g.beginPath(); g.moveTo(x, ly + 4); g.lineTo(x, y - 3); g.stroke();
    g.globalAlpha = ap; g.fillStyle = coul; g.fillText(s.nom, x, ly);
    g.font = `700 10px "Nunito Sans", sans-serif`; g.globalAlpha = ap * .7; g.fillText(`${s.alt.toLocaleString("fr-FR")} m`, x, ly - 14);
    g.font = `italic 400 ${G.etroit ? 12 : 13}px Fraunces, Georgia, serif`;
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
