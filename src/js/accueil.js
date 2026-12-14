/* Écran d'accueil (site public) — les Pyrénées en vraie 3D, vues depuis la France.
   Montré à l'arrivée sur la page sans ancre, une fois par session, si le navigateur sait faire du WebGL 2.
   « Entrer sur la carte » plonge vers la portion de chaîne regardée et ouvre la carte à cet endroit (événement « accueil-entrer »).
   Les altitudes (relief/relief.png, ~540 Ko) ne se chargent que pour cet écran. Générées par tools/relief3d/exporter.py.
   Le relief vient des altitudes SRTM (relief.png, 1 niveau de gris = 15 m) ; une caméra longe la chaîne à ~35 km au nord des crêtes,
   vers 2 600 m d'altitude, et regarde vers le sud : la Méditerranée est à gauche, l'Atlantique à droite.
   Style : couleurs du terrain selon l'altitude et la pente, lumière du vrai soleil, perspective aérienne (façon Firewatch),
   traits d'encre sur les silhouettes des crêtes. WebGL 2, sans bibliothèque. */
(function(){
"use strict";
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const ACC = document.getElementById("accueil"), CLE_VU = "cabanes-accueil-vu";
const DONNEES = (() => { try { return JSON.parse(document.getElementById("donneesPartagees").textContent || "null"); } catch(e){ return null; } })();
let vuSession = false; try { vuSession = sessionStorage.getItem(CLE_VU) === "1"; } catch(e){}
const economie = navigator.connection && navigator.connection.saveData;
const abandonner = () => { if (ACC){ ACC.hidden = true; } document.body.classList.remove("accueil-ouvert"); dispatchEvent(new Event("accueil-ferme")); };
if (!ACC || !DONNEES || !Array.isArray(DONNEES.cabanes) || !document.body.classList.contains("partage") || location.hash || vuSession || economie){ if (ACC && !ACC.hidden) abandonner(); return; }
const ciel = document.getElementById("acCiel"), cv = document.getElementById("acTerrain"), sur = document.getElementById("acDessus");
const gc = ciel.getContext("2d"), go = sur.getContext("2d");
const gl = cv.getContext("webgl2", {antialias: false, premultipliedAlpha: false, alpha: true});
if (!gl){ abandonner(); return; }
let META = null;
const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
const EXAG = 2.3;                          // relief un peu accentué, pour la lisibilité à 35 km
const rad = Math.PI / 180;
let W = 0, H = 0, dpr = 1, t0 = performance.now();
const reglage = {date: null};

/* ---------- Repère : u le long de la chaîne (km depuis l'Atlantique), v vers la France (km), z altitude (km, accentuée) ---------- */
let Rp, KX, KY, NX, NY, det;
const versUV = (lon, lat) => { const x = lon * KX - Rp.o[0], y = lat * KY - Rp.o[1]; return [x*Rp.e[0] + y*Rp.e[1], x*Rp.n[0] + y*Rp.n[1]]; };


/* ---------- Altitudes ---------- */
let hauteurs = null;   // Float32 en mètres
function lireAltitudes(img){
  const c = document.createElement("canvas"); c.width = NX; c.height = NY; const x = c.getContext("2d", {willReadFrequently: true});
  x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, NX, NY).data, h = new Float32Array(NX*NY);
  for (let i = 0; i < NX*NY; i++) h[i] = d[i*4] * META.pasAltitude;
  return h;
}
function altitudeLL(lon, lat){   // bilinéaire, mètres
  const fx = (lon - META.lon0) / META.pas, fy = (META.lat1 - lat) / META.pas;
  const i = Math.max(0, Math.min(NX-2, Math.floor(fx))), j = Math.max(0, Math.min(NY-2, Math.floor(fy))), a = Math.min(1, Math.max(0, fx-i)), b = Math.min(1, Math.max(0, fy-j));
  const H0 = hauteurs[j*NX+i], H1 = hauteurs[j*NX+i+1], H2 = hauteurs[(j+1)*NX+i], H3 = hauteurs[(j+1)*NX+i+1];
  return H0*(1-a)*(1-b) + H1*a*(1-b) + H2*(1-a)*b + H3*a*b;
}
// inverse du repère : (u, v) → lon/lat

const versLL = (u, v) => { const x = ( Rp.n[1]*u - Rp.e[1]*v) / det + Rp.o[0], y = (-Rp.n[0]*u + Rp.e[0]*v) / det + Rp.o[1]; return [x / KX, y / KY]; };
const altitudeUV = (u, v) => { const [lo, la] = versLL(u, v); return altitudeLL(lo, la); };

/* Ligne de crête : pour chaque u, où passe la crête (v) — la caméra la suit à distance constante */
let crete = null;
function calculerCrete(){
  const pts = [];
  for (let u = 0; u <= Rp.L; u += 2){ let best = -1, bv = -20; for (let v = -55; v <= 15; v += 1){ const h = altitudeUV(u, v); if (h > best){ best = h; bv = v; } } pts.push([u, bv, best]); }
  const lis = pts.map((p, i) => { let s = 0, n = 0; for (let k = -18; k <= 18; k++){ const q = pts[i+k]; if (q){ s += q[1]; n++; } } return [p[0], s/n, p[2]]; });
  return lis;
}
const creteEn = u => { const i = Math.max(0, Math.min(crete.length - 2, Math.floor(u / 2))), f = Math.min(1, Math.max(0, u/2 - i)); return crete[i][1]*(1-f) + crete[i+1][1]*f; };

/* ---------- WebGL ---------- */
function shader(type, src){ const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
function programme(vs, fs){ const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; }

const VS_TERRAIN = `#version 300 es
precision highp float;
in vec3 a_p;          // u, v, z (km, z accentué)
in vec2 a_t;          // coordonnées dans la carte d'altitudes
uniform mat4 u_vp;
out vec3 v_p; out vec2 v_t;
void main(){ v_p = a_p; v_t = a_t; gl_Position = u_vp * vec4(a_p.x, a_p.z, -a_p.y, 1.0); }`;

const FS_TERRAIN = `#version 300 es
precision highp float;
in vec3 v_p; in vec2 v_t;
uniform sampler2D u_h; uniform vec2 u_texel; uniform vec2 u_kmTexel; uniform mat2 u_rot;
uniform vec3 u_cam, u_soleil, u_brume, u_ambiant, u_lumiere, u_proche;
uniform float u_neige, u_brumeK, u_exag, u_nuit, u_apparition, u_sol;
layout(location = 0) out vec4 o_couleur;
layout(location = 1) out vec4 o_profondeur;
float H(vec2 t){ return texture(u_h, t).r * 255.0 * 15.0; }
float bruit(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float bruitDoux(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(bruit(i), bruit(i+vec2(1,0)), f.x), mix(bruit(i+vec2(0,1)), bruit(i+vec2(1,1)), f.x), f.y); }
void main(){
  // normale à partir de la carte d'altitudes (pleine résolution), en mètres → km, puis dans le repère u, v
  float hx = (H(v_t + vec2(u_texel.x, 0.0)) - H(v_t - vec2(u_texel.x, 0.0))) / (2.0 * u_kmTexel.x * 1000.0);
  float hy = (H(v_t - vec2(0.0, u_texel.y)) - H(v_t + vec2(0.0, u_texel.y))) / (2.0 * u_kmTexel.y * 1000.0);   // vers le nord
  vec2 g = u_rot * vec2(hx, hy) * u_exag;
  vec3 N = u_sol > 0.5 ? vec3(0.0, 0.0, 1.0) : normalize(vec3(-g.x, -g.y, 1.0));   // le sol autour des données est plat
  float alt = v_p.z / u_exag * 1000.0, pente = 1.0 - N.z;
  float n1 = bruitDoux(v_p.xy * 0.9), n2 = bruitDoux(v_p.xy * 4.0);
  // couleurs du terrain : prairies et cultures, forêt, estives, rochers, neige
  vec3 plaine = vec3(0.56, 0.58, 0.36), foret = vec3(0.20, 0.30, 0.20), estive = vec3(0.47, 0.52, 0.31), roche = vec3(0.50, 0.47, 0.42), neige = vec3(0.95, 0.95, 0.93);
  float limForet = 1750.0 + (n1 - 0.5) * 220.0 + (n2 - 0.5) * 120.0, limRoche = 2350.0 + (n1 - 0.5) * 200.0;
  vec3 c = mix(plaine, foret, smoothstep(350.0, 750.0, alt + n2 * 200.0));
  c = mix(c, estive, smoothstep(limForet - 120.0, limForet + 120.0, alt));
  c = mix(c, roche, max(smoothstep(limRoche - 150.0, limRoche + 200.0, alt), smoothstep(0.38, 0.62, pente)));
  float neigeIci = smoothstep(u_neige - 120.0, u_neige + 120.0, alt + (n1 - 0.5) * 500.0 + N.y * 260.0) * (1.0 - smoothstep(0.42, 0.62, pente));
  c = mix(c, neige, neigeIci);
  // lumière : soleil réel (ou lune), aplats doux façon illustration
  float lam = max(dot(N, u_soleil), 0.0);
  float lamQ = floor(lam * 4.0 + 0.5) / 4.0;
  lam = mix(lam, lamQ, 0.35);
  vec3 col = c * (u_ambiant + u_lumiere * lam);
  // ton de l'heure : les plans proches prennent la couleur dominante du moment (façon Firewatch)
  col = mix(col, u_proche * (0.6 + 0.7 * lam), 0.22);
  // perspective aérienne : plus c'est loin, plus ça prend la couleur du ciel (par paliers, comme des plans découpés)
  float d = distance(v_p, u_cam);
  float f = 1.0 - exp(-max(d - 22.0, 0.0) / u_brumeK);
  float fq = floor(f * 8.0) / 8.0;
  f = mix(f, fq, 0.35);
  f = max(f, 1.0 - u_apparition);
  col = mix(col, u_brume, f);
  o_couleur = vec4(col, 1.0);
  float dn = clamp(d / 420.0, 0.0, 1.0) * 65535.0;
  o_profondeur = vec4(floor(dn / 256.0) / 255.0, mod(dn, 256.0) / 255.0, 0.0, 1.0);
}`;

const VS_ECRAN = `#version 300 es
in vec2 a_q; out vec2 v_uv; void main(){ v_uv = a_q * 0.5 + 0.5; gl_Position = vec4(a_q, 0.0, 1.0); }`;
const FS_ECRAN = `#version 300 es
precision highp float;
in vec2 v_uv; uniform sampler2D u_c, u_d; uniform vec2 u_px; uniform vec3 u_encre; uniform float u_trait;
out vec4 o;
float D(vec2 t){ vec4 p = texture(u_d, t); return p.a < 0.5 ? 1.0 : (p.r * 255.0 * 256.0 + p.g * 255.0) / 65535.0; }
void main(){
  vec4 c = texture(u_c, v_uv); float d = D(v_uv);
  // trait d'encre : là où la profondeur saute (une crête proche devant une plus lointaine)
  float m = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++){ float e = D(v_uv + vec2(float(i), float(j)) * u_px); m = max(m, e - d); }
  float seuil = 0.006 + d * 0.04;
  float encre = smoothstep(seuil, seuil * 2.2, m) * (1.0 - d * 0.8) * u_trait;
  if (c.a < 0.5) { o = vec4(0.0); return; }
  o = vec4(mix(c.rgb, u_encre, encre * 0.85), 1.0);
}`;

let solVao, P1, P2, vao, nIndices, texH, fbo, texC, texD, rb, quad, fboW = 0, fboH = 0;
function construireTerrain(){
  const pas = innerWidth < 720 ? 2 : 1, nx = Math.floor((NX - 1) / pas) + 1, ny = Math.floor((NY - 1) / pas) + 1;
  const pos = new Float32Array(nx * ny * 3), tex = new Float32Array(nx * ny * 2);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++){
    const gi = i * pas, gj = j * pas, lon = META.lon0 + gi * META.pas, lat = META.lat1 - gj * META.pas, [u, v] = versUV(lon, lat), k = j * nx + i;
    pos[k*3] = u; pos[k*3+1] = v; pos[k*3+2] = hauteurs[gj*NX + gi] / 1000 * EXAG;
    tex[k*2] = (gi + .5) / NX; tex[k*2+1] = (gj + .5) / NY;
  }
  const idx = new Uint32Array((nx - 1) * (ny - 1) * 6); let n = 0;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++){ const a = j*nx + i, b = a + 1, c = a + nx, d = c + 1; idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d; }
  nIndices = n;
  // sol au niveau de la mer qui prolonge la scène jusqu'à l'horizon : au-delà des données d'altitude, jamais de vide
  solVao = gl.createVertexArray(); gl.bindVertexArray(solVao);
  const z0 = -.03 * EXAG, sp = new Float32Array([-500,-500,z0, Rp.L+500,-500,z0, -500,500,z0, Rp.L+500,500,z0]);
  const bs = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bs); gl.bufferData(gl.ARRAY_BUFFER, sp, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(P1, "a_p")); gl.vertexAttribPointer(gl.getAttribLocation(P1, "a_p"), 3, gl.FLOAT, false, 0, 0);
  const bt = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bt); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(8).fill(.5), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(P1, "a_t")); gl.vertexAttribPointer(gl.getAttribLocation(P1, "a_t"), 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const b1 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b1); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
  const lp = gl.getAttribLocation(P1, "a_p"); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 3, gl.FLOAT, false, 0, 0);
  const b2 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b2); gl.bufferData(gl.ARRAY_BUFFER, tex, gl.STATIC_DRAW);
  const lt = gl.getAttribLocation(P1, "a_t"); gl.enableVertexAttribArray(lt); gl.vertexAttribPointer(lt, 2, gl.FLOAT, false, 0, 0);
  const bi = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  texH = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texH);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, NX, NY, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(hauteurs, v => v / META.pasAltitude));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  quad = gl.createVertexArray(); gl.bindVertexArray(quad); const bq = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bq);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const lq = gl.getAttribLocation(P2, "a_q"); gl.enableVertexAttribArray(lq); gl.vertexAttribPointer(lq, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
}
function texture(w, h){ const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
function preparerFBO(w, h){
  if (w === fboW && h === fboH) return; fboW = w; fboH = h;
  if (fbo){ gl.deleteFramebuffer(fbo); gl.deleteTexture(texC); gl.deleteTexture(texD); gl.deleteRenderbuffer(rb); }
  fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  texC = texture(w, h); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texC, 0);
  texD = texture(w, h); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, texD, 0);
  rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

/* ---------- Matrices ---------- */
function perspective(fy, asp, n, f){ const t = 1 / Math.tan(fy / 2); return [t/asp,0,0,0, 0,t,0,0, 0,0,(f+n)/(n-f),-1, 0,0,2*f*n/(n-f),0]; }
function regard(oeil, cible){   // repère monde GL : x = u, y = z, z = -v
  const f = norm(sub(cible, oeil)), r = norm(croix(f, [0,1,0])), h = croix(r, f);
  return [r[0],h[0],-f[0],0, r[1],h[1],-f[1],0, r[2],h[2],-f[2],0, -dot(r,oeil),-dot(h,oeil),dot(f,oeil),1];
}
const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]], dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], croix = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], norm = a => { const l = Math.hypot(...a); return [a[0]/l,a[1]/l,a[2]/l]; };
function mul(a, b){ const o = new Array(16).fill(0); for (let i=0;i<4;i++) for (let j=0;j<4;j++) for (let k=0;k<4;k++) o[j*4+i] += a[k*4+i]*b[j*4+k]; return o; }
function projeter(vp, u, v, z){ const x = u, y = z, w = -v; const X = vp[0]*x+vp[4]*y+vp[8]*w+vp[12], Y = vp[1]*x+vp[5]*y+vp[9]*w+vp[13], Wc = vp[3]*x+vp[7]*y+vp[11]*w+vp[15]; if (Wc <= 0) return null; return [(X/Wc*.5+.5)*W, (1-(Y/Wc*.5+.5))*H, Wc]; }

/* ---------- Caméra : elle longe la chaîne ---------- */
const U_MIN = 62, U_MAX = 392, RECUL = 72, ALT_CAM = 1.7, VISEE = -.9;
const cam = {u: 222, cible: 222, auto: true, dir: -1, vitesse: 0, repos: 0, pause: false};
/* Côté d'où l'on regarde : 1 = depuis la France (vers le sud), -1 = depuis l'Espagne (vers le nord).
   Le survol fait passer la caméra par-dessus les crêtes en piquant vers elles et en pivotant d'un demi-tour. */
const SURVOL = 3600;
const altCote = c => ALT_CAM + (c < 0 ? .9 : 0);   // côté espagnol, les sierras du premier plan sont plus hautes : on monte un peu   // côté espagnol, les sierras du premier plan sont plus hautes : on monte un peu
let cote = 1, survol = null;   // survol : la cabane sous le pointeur
function camera(t){
  const intro = reduit ? 1 : easeOut((t - 200) / 3200);
  const k = reduit || !plongee ? 0 : easeInOut((performance.now() - plongee) / 1400);   // plongée : on s'approche des crêtes en piquant vers elles
  const u = cam.u, cr = creteEn(u), viseeBase = (W < 720 ? VISEE - 4 : VISEE) + (1-intro)*1.2 + k * 26;
  let oeil, visee, v, z;
  if (survolEnCours){
    const s = easeInOut((performance.now() - survolEnCours.debut) / SURVOL), a = Math.PI * s, de = survolEnCours.de;
    v = cr + de * RECUL * Math.cos(a);                              // on passe d'un versant à l'autre
    z = (altCote(de) + (altCote(-de) - altCote(de)) * s + 7.5 * Math.sin(a)) * EXAG;   // en montant bien au-dessus des sommets
    const pique = (viseeBase + 72 * Math.sin(a)) * rad;             // on regarde de plus en plus vers le bas, puis on se redresse
    const hu = Math.sin(a), hv = -de * Math.cos(a);                 // et on pivote d'un demi-tour
    oeil = [u, z, -v]; visee = [u + hu * Math.cos(pique) * 10, z - Math.sin(pique) * 10, -(v + hv * Math.cos(pique) * 10)];
    if (s >= 1){ cote = -de; survolEnCours = null; ACC.classList.toggle("espagne", cote < 0); majCote(); }
  } else {
    v = cr + cote * RECUL * (1 - .8 * k); z = (altCote(cote) + (1 - intro) * 1.4 + k * 4) * EXAG;
    oeil = [u, z, -v]; visee = [u, z - Math.tan(viseeBase * rad) * RECUL, -(cr - 2 * cote)];
  }
  const asp = W / H, fovH = champ() * rad, fovY = 2 * Math.atan(Math.tan(fovH / 2) / asp);
  return {oeil, vp: mul(perspective(fovY, asp, .3, 420), regard(oeil, visee)), pos: [u, v, z], intro};
}
function bougerCamera(dt){
  if (cam.auto && !cam.pause && !reduit){ cam.cible += cam.dir * dt * .0022; if (cam.cible < U_MIN){ cam.cible = U_MIN; cam.dir = 1; } if (cam.cible > U_MAX){ cam.cible = U_MAX; cam.dir = -1; } }
  cam.cible = Math.max(U_MIN, Math.min(U_MAX, cam.cible + cam.vitesse)); cam.vitesse *= .9;
  cam.u += (cam.cible - cam.u) * Math.min(1, dt / 350);
  if (!cam.auto && !glisse && performance.now() - cam.repos > 8000 && !cam.pause) cam.auto = true;
}

/* ---------- Soleil, lune ---------- */
const LAT = 42.8, LON = .5;
function soleil(d){
  const j = d / 864e5 + 2440587.5 - 2451545, M = (357.529 + .98560028*j) * rad, Lm = (280.459 + .98564736*j) * rad;
  const lam = Lm + (1.915*Math.sin(M) + .02*Math.sin(2*M)) * rad, eps = 23.439 * rad;
  const dec = Math.asin(Math.sin(eps)*Math.sin(lam)), ra = Math.atan2(Math.cos(eps)*Math.sin(lam), Math.cos(lam));
  const gmst = (280.46061837 + 360.98564736629 * j) * rad, Ha = gmst + LON*rad - ra, la = LAT*rad;
  const el = Math.asin(Math.sin(la)*Math.sin(dec) + Math.cos(la)*Math.cos(dec)*Math.cos(Ha));
  const az = Math.atan2(Math.sin(Ha), Math.cos(Ha)*Math.sin(la) - Math.tan(dec)*Math.cos(la));
  return {el: el / rad, az: (az / rad + 180 + 360) % 360};
}
function leverCoucher(d){
  const minuit = new Date(d); minuit.setHours(0,0,0,0); let lever = null, coucher = null, prec = soleil(+minuit).el;
  for (let m = 5; m <= 1440; m += 5){ const t = +minuit + m*6e4, e = soleil(t).el; if (prec < -.83 && e >= -.83) lever = new Date(t); if (prec >= -.83 && e < -.83) coucher = new Date(t); prec = e; }
  return {lever, coucher};
}
const phaseLune = d => (((d / 864e5 - 10962.76) / 29.530589) % 1 + 1) % 1;
// limite basse de l'enneigement durable, ordre de grandeur moyen (pas une mesure du jour)
const NEIGE = [2000,1900,2000,2200,2500,2800,3150,3250,3200,2900,2500,2200];
const MOIS = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];

/* ---------- Palettes, selon la hauteur du soleil ---------- */
const P = {
  nuit:    {ciel:["#0A1517","#21403E"], brume:"#3A5C5C", proche:"#142624", encre:"#040807", astre:"#ECE6D2", amb:[.24,.29,.34], lum:[.34,.42,.52], lampes:1, texte:"#F4EDDF"},
  aube:    {ciel:["#9C9EC2","#F2C9A8"], brume:"#D8C0C2", proche:"#4A3E52", encre:"#2A2030", astre:"#FFEBD0", amb:[.46,.42,.50], lum:[.92,.66,.52], lampes:.45, texte:"#23392D"},
  couchant:{ciel:["#D98444","#F6D49A"], brume:"#E9B98C", proche:"#5A2E2A", encre:"#2A1410", astre:"#FFE3A6", amb:[.50,.38,.36], lum:[1.05,.60,.34], lampes:.6, texte:"#23392D"},
  jour:    {ciel:["#6FA7C3","#E8DEC4"], brume:"#BFD0D2", proche:"#2E4A36", encre:"#16261D", astre:"#FFF6DA", amb:[.50,.53,.55], lum:[.82,.79,.70], lampes:0, texte:"#23392D"},
};
const hex = x => [1,3,5].map(i => parseInt(x.slice(i,i+2),16));
const rgba = (c, a = 1) => `rgba(${c.map(Math.round).join(",")},${a})`;
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function palette(el, matin){
  const doree = matin ? P.aube : P.couchant, et = [[-14, P.nuit], [-6, P.nuit], [1, doree], [8, doree], [24, P.jour]];
  let i = 0; while (i < et.length - 2 && el > et[i+1][0]) i++;
  const [e0, a] = et[i], [e1, b] = et[i+1], t = Math.max(0, Math.min(1, (el - e0) / (e1 - e0))), o = {};
  for (const k of ["brume","proche","encre","astre","texte"]) o[k] = lerp(hex(a[k]), hex(b[k]), t);
  o.ciel = [lerp(hex(a.ciel[0]), hex(b.ciel[0]), t), lerp(hex(a.ciel[1]), hex(b.ciel[1]), t)];
  o.amb = lerp(a.amb, b.amb, t); o.lum = lerp(a.lum, b.lum, t); o.lampes = a.lampes + (b.lampes - a.lampes) * t;
  return o;
}

/* ---------- Mise en page ---------- */
const champ = () => W < 720 ? 28 : 40;   // champ de vision horizontal (degrés) : assez large pour voir plusieurs massifs
const easeOut = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const easeInOut = x => { x = Math.min(1, Math.max(0, x)); return x < .5 ? 4*x*x*x : 1 - Math.pow(-2*x + 2, 3) / 2; };
function taille(){
  dpr = Math.min(devicePixelRatio || 1, 1.75); W = ACC.clientWidth || innerWidth; H = ACC.clientHeight || innerHeight;
  for (const c of [ciel, cv, sur]){ c.width = Math.round(W*dpr); c.height = Math.round(H*dpr); }
  gc.setTransform(dpr,0,0,dpr,0,0); go.setTransform(dpr,0,0,dpr,0,0);
}


/* ---------- Le ciel (2D, derrière le terrain) ---------- */
const etoiles = Array.from({length: 240}, () => ({x: Math.random(), y: Math.random()*.6, r: Math.random()*1.1+.25, p: Math.random()*6.28}));
const nuages = Array.from({length: 5}, () => ({x: Math.random(), y: .07 + Math.random()*.2, w: .2 + Math.random()*.22, h: .014 + Math.random()*.016, v: .3 + Math.random()*.7}));
const oiseaux = Array.from({length: 3}, () => ({cx: .25 + Math.random()*.6, cy: .24 + Math.random()*.12, r: .03 + Math.random()*.04, v: .00012 + Math.random()*.0001, p: Math.random()*6.28}));
let filante = null, prochaine = 5000;
function dessinerCiel(t, M, S, d, C){
  const g = gc, gr = g.createLinearGradient(0, 0, 0, H*.62); gr.addColorStop(0, rgba(M.ciel[0])); gr.addColorStop(1, rgba(M.ciel[1]));
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const nuit = Math.max(0, Math.min(1, (-S.el - 3) / 8));
  if (nuit > 0){
    for (const s of etoiles){ g.globalAlpha = nuit * (.3 + .5*Math.sin(t/1100 + s.p)**2); g.fillStyle = "#F4EDDF"; g.beginPath(); g.arc(s.x*W, s.y*H, s.r, 0, 7); g.fill(); }
    if (!reduit && t > prochaine){ filante = {x: .2 + Math.random()*.7, y: .05 + Math.random()*.2, t}; prochaine = t + 9000 + Math.random()*15000; }
    if (filante){ const k = (t - filante.t) / 900; if (k > 1) filante = null; else { const x = filante.x*W - k*W*.18, y = filante.y*H + k*H*.08, l = g.createLinearGradient(x, y, x + W*.06, y - H*.03); l.addColorStop(0, `rgba(255,250,235,${nuit*(1-k)})`); l.addColorStop(1, "rgba(255,250,235,0)"); g.globalAlpha = 1; g.strokeStyle = l; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + W*.06, y - H*.03); g.stroke(); } }
    g.globalAlpha = 1;
    const ph = phaseLune(+d), lx = W * (W < 720 ? .86 : .8), ly = H * (W < 720 ? .37 : .15), r = Math.max(13, Math.min(W, H) * .024);
    const k = Math.cos(ph * 2 * Math.PI), croit = ph < .5;
    g.save(); g.globalAlpha = nuit; g.fillStyle = "rgba(236,230,210,.12)"; g.beginPath(); g.arc(lx, ly, r, 0, 7); g.fill();
    g.fillStyle = "#ECE6D2"; g.beginPath(); g.arc(lx, ly, r, -Math.PI/2, Math.PI/2, !croit); g.ellipse(lx, ly, Math.abs(k)*r, r, 0, Math.PI/2, -Math.PI/2, (k < 0) !== croit); g.fill(); g.restore();
  }
  // le soleil à sa vraie place dans le champ de vision (s'il y est), sinon sa lueur sur le côté
  if (S.el > -5){
    const a = S.az * rad, e = S.el * rad, dirEN = [Math.sin(a)*Math.cos(e), Math.cos(a)*Math.cos(e)], du = dirEN[0]*Rp.e[0] + dirEN[1]*Rp.e[1], dv = dirEN[0]*Rp.n[0] + dirEN[1]*Rp.n[1];
    const p = projeter(C.vp, C.pos[0] + du*200, C.pos[1] + dv*200, C.pos[2] + Math.sin(e)*200);
    let sx = p ? p[0] : (du < 0 ? W*1.3 : -W*.3), sy = p ? p[1] : H*.4;
    const rr = Math.max(15, Math.min(W, H) * .03), halo = g.createRadialGradient(sx, sy, rr*.6, sx, sy, H*.75);
    halo.addColorStop(0, rgba(M.astre, .75)); halo.addColorStop(1, rgba(M.astre, 0)); g.fillStyle = halo; g.fillRect(0, 0, W, H);
    if (p){ g.fillStyle = rgba(M.astre); g.beginPath(); g.arc(sx, sy, rr, 0, 7); g.fill(); }
  }
  for (const n of nuages){ const x = (((n.x + t * n.v / 900000) % 1.4) - .2) * W, y = n.y * H, w = n.w * W, h = n.h * H;
    const gn = g.createRadialGradient(x, y, 0, x, y, w/2); gn.addColorStop(0, rgba(lerp(M.ciel[1], [255,255,255], .3), .45)); gn.addColorStop(1, rgba(M.ciel[1], 0));
    g.save(); g.translate(x, y); g.scale(1, h/(w/2)); g.translate(-x, -y); g.fillStyle = gn; g.beginPath(); g.arc(x, y, w/2, 0, 7); g.fill(); g.restore(); }
  if (S.el > 4 && !reduit) for (const o of oiseaux){
    const a = t * o.v + o.p, x = (o.cx + Math.cos(a) * o.r) * W, y = (o.cy + Math.sin(a) * o.r * .35) * H, s = 5 + 2*Math.sin(t/400 + o.p);
    g.strokeStyle = "rgba(30,40,35,.5)"; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x - s*1.6, y - s*.3); g.quadraticCurveTo(x - s*.7, y - s*.9, x, y); g.quadraticCurveTo(x + s*.7, y - s*.9, x + s*1.6, y - s*.3); g.stroke();
  }
}

/* ---------- Le terrain ---------- */
function dessinerTerrain(t, M, S, d, C){
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; preparerFBO(w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h);
  gl.clearBufferfv(gl.COLOR, 0, [0,0,0,0]); gl.clearBufferfv(gl.COLOR, 1, [0,0,0,0]); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.useProgram(P1); gl.bindVertexArray(vao);
  const U = n => gl.getUniformLocation(P1, n);
  gl.uniformMatrix4fv(U("u_vp"), false, C.vp);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texH); gl.uniform1i(U("u_h"), 0);
  gl.uniform2f(U("u_texel"), 1/NX, 1/NY); gl.uniform2f(U("u_kmTexel"), META.pas * KX, META.pas * KY);
  gl.uniformMatrix2fv(U("u_rot"), false, [Rp.e[0], Rp.n[0], Rp.e[1], Rp.n[1]]);
  // lumière : le soleil, ou la lune la nuit (faible, bleutée)
  const jourOuNuit = S.el > -4 ? S : {el: 35, az: 180 + 40 * Math.sin(phaseLune(+d) * 6.28)};
  const a = jourOuNuit.az * rad, e = Math.max(2, jourOuNuit.el) * rad, en = [Math.sin(a)*Math.cos(e), Math.cos(a)*Math.cos(e)];
  gl.uniform3f(U("u_soleil"), en[0]*Rp.e[0] + en[1]*Rp.e[1], en[0]*Rp.n[0] + en[1]*Rp.n[1], Math.sin(e));
  gl.uniform3f(U("u_cam"), ...C.pos);
  const br = M.brume.map(v => v/255); gl.uniform3f(U("u_brume"), ...br);
  gl.uniform3f(U("u_ambiant"), ...M.amb); gl.uniform3f(U("u_lumiere"), ...M.lum);
  gl.uniform1f(U("u_neige"), NEIGE[d.getMonth()]); gl.uniform1f(U("u_brumeK"), 62); gl.uniform3f(U("u_proche"), ...M.proche.map(v => v/255)); gl.uniform1f(U("u_exag"), EXAG);
  gl.uniform1f(U("u_apparition"), C.intro);
  gl.uniform1f(U("u_sol"), 0); gl.drawElements(gl.TRIANGLES, nIndices, gl.UNSIGNED_INT, 0);
  gl.bindVertexArray(solVao); gl.uniform1f(U("u_sol"), 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.bindVertexArray(null);
  // passe finale : traits d'encre sur les silhouettes
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST);
  gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(P2); gl.bindVertexArray(quad);
  const V = n => gl.getUniformLocation(P2, n);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texC); gl.uniform1i(V("u_c"), 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texD); gl.uniform1i(V("u_d"), 1);
  gl.uniform2f(V("u_px"), 1/w, 1/h); gl.uniform3f(V("u_encre"), ...M.encre.map(v => v/255));
  gl.uniform1f(V("u_trait"), reduit ? 1 : easeOut((t - 2400) / 1200));
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindVertexArray(null);
}

/* ---------- Cabanes et sommets, avec test de visibilité ---------- */
let reperes = [], visibles = new Map(), dernierTest = 0;
function preparerReperes(){
  reperes = DONNEES.cabanes.filter(c => c.lat != null).map(c => { const alt = c.alt || altitudeLL(c.lng, c.lat), [u, v] = versUV(c.lng, c.lat); return {type: "cabane", id: c.id, nom: c.nom, statut: c.statut, alt, u, v, z: alt / 1000 * EXAG, ph: Math.random()*6.28}; })
    .concat(META.sommets.map(s => { const [u, v] = versUV(s.lon, s.lat); return {type: "sommet", ...s, u, v, z: altitudeLL(s.lon, s.lat) / 1000 * EXAG}; }))
    .concat(VILLES.map(([nom, lat, lon]) => { const [u, v] = versUV(lon, lat); return {type: "ville", nom, u, v, z: (altitudeLL(lon, lat) + 15) / 1000 * EXAG}; }));
}
function voit(C, r){   // la ligne de vue caméra → repère passe-t-elle au-dessus du relief ?
  const [cu, cv_, cz] = C.pos, du = r.u - cu, dv = r.v - cv_, dz = r.z - cz, L = Math.hypot(du, dv);
  for (let s = .03; s < .985; s += Math.min(.02, .35 / L)){ const h = altitudeUV(cu + du*s, cv_ + dv*s) / 1000 * EXAG; if (h > cz + dz*s + .02) return false; }
  return true;
}
/* Villes repères, façon carte routière : petites capitales, un point, sans altitude */
const VILLES = [["Bayonne",43.4929,-1.4748],["Saint-Jean-Pied-de-Port",43.1636,-1.2378],["Oloron",43.1942,-0.6067],["Pau",43.2951,-0.3708],["Lourdes",43.0947,-0.0459],
  ["Tarbes",43.2328,0.0781],["Bagnères-de-Bigorre",43.065,0.149],["Luchon",42.7906,0.5937],["Saint-Gaudens",43.1081,0.7234],["Saint-Girons",42.9849,1.1462],["Foix",42.9653,1.607],
  ["Ax-les-Thermes",42.7194,1.8384],["Font-Romeu",42.5047,2.0386],["Prades",42.6176,2.4219],["Perpignan",42.6887,2.8948],["Céret",42.4856,2.7481],
  ["Pampelune",42.8125,-1.6458],["Jaca",42.57,-0.549],["Sabiñánigo",42.5186,-0.3647],["Huesca",42.1401,-0.4089],["Ainsa",42.4173,0.1399],["Benasque",42.6047,0.5236],
  ["Vielha",42.7016,0.7957],["La Seu d'Urgell",42.3584,1.4613],["Andorre-la-Vieille",42.5063,1.5218],["Puigcerdà",42.4318,1.9283],["Ripoll",42.2009,2.1904],["Olot",42.1822,2.489],["Figueres",42.2666,2.9616]];
const RANG = ["Aneto","Vignemale","Pic du Midi d'Ossau","Canigou","Mont Perdu","Pica d'Estats","Pic du Midi de Bigorre","Balaïtous","Pic d'Anie","La Rhune","Carlit","Mont Valier","Posets","Puigmal","Néouvielle","Pic d'Orhy","Comapedrosa"];
let survolEnCours = null, zonesTexte = [], etiquettes = [];
/* Zones à ne pas recouvrir : la place réellement occupée par le texte et les boutons (pas toute la largeur de leur bloc) */
function mesurerTextes(){
  const zones = [], base = ACC.getBoundingClientRect();
  for (const bloc of ACC.querySelectorAll("[data-evite]")){
    for (const el of bloc.querySelectorAll("h1, p, b, span, small, button, .piste")){
      if (el.closest("button") && el.tagName !== "BUTTON") continue;
      let rects = [el.getBoundingClientRect()];
      if (!/BUTTON|DIV/.test(el.tagName)){ const r = document.createRange(); r.selectNodeContents(el); rects = [...r.getClientRects()]; }
      for (const z of rects) if (z.width && z.height) zones.push({left: z.left - base.left, right: z.right - base.left, top: z.top - base.top, bottom: z.bottom - base.top});
    }
  }
  zonesTexte = zones;
}
function dessinerDessus(t, M, C){
  const g = go; g.clearRect(0, 0, W, H);
  if (t - dernierTest > 250){ dernierTest = t; for (const r of reperes){ const p = projeter(C.vp, r.u, r.v, r.z); visibles.set(r, p && p[0] > -20 && p[0] < W + 20 && p[1] > 0 && p[1] < H && voit(C, r)); } }
  const ap = reduit ? 1 : easeOut((t - 3000) / 900);
  if (ap <= 0) return;
  // cabanes
  for (const r of reperes){ if (r.type !== "cabane") continue; r.x = null;
    const p = projeter(C.vp, r.u, r.v, r.z); if (!p || p[0] < -20 || p[0] > W + 20) continue;
    if (!visibles.get(r)){   // derrière une crête : on devine sa lumière la nuit
      if (M.lampes > .5){ const [x, y] = p, hl = go.createRadialGradient(x, y, 0, x, y, 16); hl.addColorStop(0, `rgba(247,196,100,${.22*M.lampes*ap})`); hl.addColorStop(1, "rgba(247,196,100,0)"); go.fillStyle = hl; go.fillRect(x-16, y-16, 32, 32); }
      continue;
    }
    const [x, y, dist] = p, rr = Math.max(1.8, Math.min(4.2, 120 / dist)); r.x = x; r.y = y;
    if (M.lampes > .2){ const hl = g.createRadialGradient(x, y, 0, x, y, rr*7); hl.addColorStop(0, `rgba(247,196,100,${.65*M.lampes*ap*(.7+.3*Math.sin(t/800+r.ph))})`); hl.addColorStop(1, "rgba(247,196,100,0)"); g.fillStyle = hl; g.fillRect(x-rr*7, y-rr*7, rr*14, rr*14); }
    g.globalAlpha = ap; g.fillStyle = r === survol ? "#FFFFFF" : M.lampes > .2 ? "#F9D08A" : "#B5751F";
    g.beginPath(); g.arc(x, y, r === survol ? rr + 2 : rr, 0, 7); g.fill();
    if (M.lampes <= .2){ g.strokeStyle = "rgba(255,250,240,.95)"; g.lineWidth = 1.1; g.stroke(); }
    g.globalAlpha = 1;
  }
  // sommets façon table d'orientation
  const pos = [];
  for (const r of reperes){ if (r.type !== "sommet" || !visibles.get(r)) continue; const p = projeter(C.vp, r.u, r.v, r.z); if (p) pos.push({r, x: p[0], y: p[1], rang: RANG.indexOf(r.nom)}); }
  pos.sort((a, b) => a.rang - b.rang);
  const pris = [], encre = rgba(M.texte), halo = M.lampes > .8 ? "rgba(10,20,18,.5)" : "rgba(250,244,232,.45)";
  g.textAlign = "center"; g.lineJoin = "round"; etiquettes = pris;
  for (const p of pos){
    g.font = `italic 400 ${W < 720 ? 12.5 : 14}px Fraunces, Georgia, serif`;
    const w = g.measureText(p.r.nom).width + 12; if (p.x - w/2 < 6 || p.x + w/2 > W - 6) continue;
    let ly = p.y - 30, e = 0; while (pris.some(q => Math.abs(q.x - p.x) < (q.w + w)/2 && Math.abs(q.y - ly) < 32) && e < 3){ ly -= 32; e++; }
    if (e >= 3) continue;
    // l'étiquette (nom + altitude) et son trait ne doivent pas passer sur un texte ou un bouton
    if (zonesTexte.some(z => p.x + w/2 > z.left - 6 && p.x - w/2 < z.right + 6 && ly - 27 < z.bottom + 4 && p.y > z.top - 4)) continue;
    pris.push({x: p.x, y: ly, w, nom: p.r.nom});
    const alt = `${p.r.alt.toLocaleString("fr-FR")} m`;
    g.globalAlpha = ap * .75; g.strokeStyle = encre; g.lineWidth = .8; g.beginPath(); g.moveTo(p.x, ly + 5); g.lineTo(p.x, p.y - 3); g.stroke();
    g.globalAlpha = ap; g.strokeStyle = halo; g.lineWidth = 3; g.strokeText(p.r.nom, p.x, ly); g.fillStyle = encre; g.fillText(p.r.nom, p.x, ly);
    g.font = `800 9.5px "Nunito Sans", sans-serif`; g.globalAlpha = ap * .8; g.strokeText(alt, p.x, ly - 15); g.fillText(alt, p.x, ly - 15);
  }
  // villes : un point et leur nom en petites capitales, à droite du point (style différent des sommets)
  g.textAlign = "left"; g.font = `800 ${W < 720 ? 9.5 : 10.5}px "Nunito Sans", sans-serif`;
  // une ville cachée derrière un relief reste indiquée, plus pâle : c'est un repère pour s'orienter
  for (const r of reperes){ if (r.type !== "ville" || (r.v - creteEn(r.u)) * cote < 0) continue;   // seulement les villes du versant d'où l'on regarde
    const p = projeter(C.vp, r.u, r.v, r.z); if (!p || p[1] < H * .2 || p[1] > H) continue;
    const vue = visibles.get(r), [x, y] = p, nomV = r.nom.toUpperCase(), w = g.measureText(nomV).width * 1.08 + 14;
    if (x < 4 || x + w > W - 4) continue;
    if (pris.some(q => x + w > q.x - q.w/2 && x < q.x + q.w/2 && Math.abs(q.y - y) < 18)) continue;
    if (zonesTexte.some(z => x + w > z.left - 4 && x - 4 < z.right + 4 && y - 8 < z.bottom + 2 && y + 8 > z.top - 2)) continue;
    pris.push({x: x + w/2, y, w, ville: r.nom});
    g.globalAlpha = ap * (vue ? .95 : .6); g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fillStyle = M.lampes > .8 ? "#F4EDDF" : "#23392D"; g.fill();
    g.lineWidth = 1.4; g.strokeStyle = M.lampes > .8 ? "rgba(10,20,18,.7)" : "rgba(250,244,232,.9)"; g.stroke();
    g.save(); g.translate(x + 7, y + 3.5); if (g.letterSpacing !== undefined) g.letterSpacing = "0.08em";
    g.strokeStyle = halo; g.lineWidth = 3; g.strokeText(nomV, 0, 0); g.fillStyle = encre; g.fillText(nomV, 0, 0); g.restore();
  }
  g.textAlign = "center";
  g.globalAlpha = 1;
}

/* ---------- Défilement : glisser, molette, flèches, frise ---------- */
let glisse = null;
sur.addEventListener("click", () => { if (survol) entrer(survol.id); });
sur.addEventListener("pointerdown", e => { glisse = {x: e.clientX, u: cam.cible}; cam.auto = false; sur.setPointerCapture(e.pointerId); });
sur.addEventListener("pointerup", () => { glisse = null; cam.repos = performance.now(); });
sur.addEventListener("pointermove", e => {
  if (glisse){ cam.cible = Math.max(U_MIN, Math.min(U_MAX, glisse.u + cote * (e.clientX - glisse.x) * 70 / W)); cam.repos = performance.now(); }  // glisser vers la droite = aller vers l'est (à gauche)
  let best = null, dmin = 14; for (const r of reperes){ if (r.type !== "cabane" || r.x == null) continue; const dd = Math.hypot(r.x - e.clientX, r.y - e.clientY); if (dd < dmin){ dmin = dd; best = r; } }
  survol = best; sur.style.cursor = best ? "pointer" : glisse ? "grabbing" : "grab";
  const b = document.getElementById("acBulle");
  if (best){ b.hidden = false; b.innerHTML = `<b>${esc(best.nom)}</b><span>${Math.round(best.alt).toLocaleString("fr-FR")} m · ${best.statut === "faite" ? "testée" : "non testée"} · clique pour ouvrir</span>`; b.style.left = best.x + "px"; b.style.top = (best.y - 14) + "px"; } else b.hidden = true;
});
ACC.addEventListener("wheel", e => { cam.auto = false; cam.repos = performance.now(); cam.vitesse -= (e.deltaX || e.deltaY) * .012; }, {passive: true});
ACC.addEventListener("keydown", e => { if (e.key === "Escape") return entrer(); if (e.key === "ArrowLeft" || e.key === "ArrowRight"){ cam.auto = false; cam.repos = performance.now(); cam.cible = Math.max(U_MIN, Math.min(U_MAX, cam.cible + cote * (e.key === "ArrowLeft" ? 12 : -12))); } });

const REGIONS = [[0,"Pays basque"],[95,"Béarn"],[138,"Bigorre"],[200,"Comminges"],[242,"Couserans"],[268,"Ariège"],[312,"Cerdagne et Capcir"],[350,"Canigou et Roussillon"]];
function frise(){
  const f = document.getElementById("acFrise"), c = f.querySelector("canvas"), x = c.getContext("2d"), w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr; x.setTransform(dpr,0,0,dpr,0,0);
  x.clearRect(0, 0, w, h); x.beginPath(); x.moveTo(0, h);
  const fx = u => cote > 0 ? 1 - u / Rp.L : u / Rp.L;   // depuis l'Espagne, l'Atlantique est à gauche
  for (const [u, , a] of crete) x.lineTo(fx(u) * w, h - 2 - a / 3500 * (h - 6));
  x.lineTo(0, h); x.lineTo(w, h); x.closePath(); x.fillStyle = "rgba(35,57,45,.85)"; x.fill();
  const fen = f.querySelector(".fenetre"), demi = Math.tan(champ() * rad / 2) * RECUL;   // ce qu'on voit au niveau des crêtes
  const maj = () => { fen.style.left = (Math.min(fx(cam.u + demi), fx(cam.u - demi)) * 100) + "%"; fen.style.width = (2 * demi / Rp.L * 100) + "%";
    const r = REGIONS.filter(([u]) => cam.u >= u).pop(); document.getElementById("acRegion").textContent = r ? r[1] : ""; };
  const viser = e => { const b = c.getBoundingClientRect(), k = (e.clientX - b.left) / b.width; cam.cible = Math.max(U_MIN, Math.min(U_MAX, (cote > 0 ? 1 - k : k) * Rp.L)); cam.auto = false; cam.repos = performance.now(); };
  let tient = false; c.onpointerdown = e => { tient = true; c.setPointerCapture(e.pointerId); viser(e); }; c.onpointermove = e => { if (tient) viser(e); }; c.onpointerup = () => { tient = false; };
  // flèche de gauche : vers ce qui est à gauche à l'écran (la Méditerranée depuis la France, l'Atlantique depuis l'Espagne)
  document.getElementById("acEst").onclick = () => { cam.auto = false; cam.repos = performance.now(); cam.cible = Math.max(U_MIN, Math.min(U_MAX, cam.cible + 40 * cote)); };
  document.getElementById("acOuest").onclick = () => { cam.auto = false; cam.repos = performance.now(); cam.cible = Math.max(U_MIN, Math.min(U_MAX, cam.cible - 40 * cote)); };
  const bp = document.getElementById("acPause"); bp.onclick = () => { cam.pause = !cam.pause; cam.auto = !cam.pause; bp.setAttribute("aria-pressed", cam.pause); bp.setAttribute("aria-label", cam.pause ? "Reprendre le défilement" : "Mettre le défilement en pause"); bp.innerHTML = cam.pause ? "&#9654;" : "&#10074;&#10074;"; };
  return maj;
}

/* Passer de l'autre côté de la chaîne */
function basculer(){
  if (survolEnCours || plongee) return;
  cam.pause = true; cam.auto = false;
  if (reduit){ cote = -cote; ACC.classList.toggle("espagne", cote < 0); majCote(); cam.pause = false; return; }
  survolEnCours = {debut: performance.now(), de: cote};
  ACC.classList.add("survol");
  setTimeout(() => { ACC.classList.remove("survol"); cam.pause = false; cam.auto = true; cam.repos = performance.now(); }, SURVOL + 50);
}
function majCote(){
  const es = cote < 0, [g, d] = es ? ["Atlantique", "Méditerranée"] : ["Méditerranée", "Atlantique"];
  ACC.querySelectorAll("[data-cote]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.cote === cote));
  const bas = document.querySelectorAll("#acFrise .bas span"); bas[0].textContent = g; bas[2].textContent = d;
  document.getElementById("acEst").setAttribute("aria-label", `Longer la chaîne vers ${g === "Atlantique" ? "l'Atlantique" : "la Méditerranée"}`);
  document.getElementById("acOuest").setAttribute("aria-label", `Longer la chaîne vers ${d === "Atlantique" ? "l'Atlantique" : "la Méditerranée"}`);
  majFrise = frise();
}

/* ---------- Boucle ---------- */
let prec = performance.now(), majFrise = null, majHeure = 0;
const etat = {};
let plongee = 0, fini = false;
function boucle(now){
  if (fini) return;
  const t = now - t0, dt = Math.min(64, now - prec); prec = now;
  bougerCamera(dt);
  const d = reglage.date || new Date(), S = soleil(+d), M = palette(S.el, S.az < 180), C = camera(t);
  dessinerCiel(t, M, S, d, C); dessinerTerrain(t, M, S, d, C); dessinerDessus(t, M, C);
  if (majFrise) majFrise();
  etat.S = S; etat.d = d;
  if (t - majHeure > 15000){ majHeure = t; afficherHeure(); }
  requestAnimationFrame(boucle);
}

function texteHeure(){
  const d = reglage.date || new Date(), S = soleil(+d), {lever, coucher} = leverCoucher(d), hm = x => x ? `${x.getHours()} h ${String(x.getMinutes()).padStart(2,"0")}` : "", matin = S.az < 180;
  const hl = d.getHours() + d.getMinutes() / 60;
  const moment = S.el < -6 ? (matin ? "fin de nuit" : "nuit") + " sur les crêtes" : S.el < 6 ? (matin ? "l'aube se lève" : "le soleil se couche") : hl < 11 ? "matinée en montagne" : hl < 15.5 ? "plein jour sur la chaîne" : "fin d'après-midi en montagne";
  const suite = lever && d < lever ? `lever du soleil à ${hm(lever)}` : coucher && d < coucher ? `coucher du soleil à ${hm(coucher)}` : lever ? `lever du soleil demain vers ${hm(lever)}` : "";
  return {heure: hm(d), date: `${d.getDate()} ${MOIS[d.getMonth()]}`, moment, details: [suite].filter(Boolean), nuit: S.el < -6};
}

/* Voir la chaîne à un autre moment de la journée (aujourd'hui) ; « Maintenant » revient à l'heure réelle */
function choisirMoment(m){
  const auj = new Date(), {lever, coucher} = leverCoucher(auj), d = new Date(auj);
  if (m === "maintenant") reglage.date = null;
  else {
    if (m === "aube" && lever) d.setTime(+lever + 20 * 6e4);
    else if (m === "couchant" && coucher) d.setTime(+coucher - 25 * 6e4);
    else if (m === "jour") d.setHours(13, 0, 0, 0);
    else if (m === "nuit") d.setHours(23, 0, 0, 0);
    reglage.date = d;
  }
  ACC.querySelectorAll("[data-moment]").forEach(b => b.setAttribute("aria-pressed", b.dataset.moment === m));
  afficherHeure();
}
function afficherHeure(){
  const x = texteHeure(); document.getElementById("acH").textContent = x.heure; document.getElementById("acM").textContent = x.moment;
  document.getElementById("acD").textContent = [x.date, ...x.details].join(" · "); ACC.classList.toggle("nuit", x.nuit);
}

/* Entrer : plongée vers la crête regardée, puis la carte s'ouvre à cet endroit (ou la fiche de la cabane cliquée) */
function entrer(cabaneId, page){
  if (plongee || fini) return;
  try { sessionStorage.setItem(CLE_VU, "1"); } catch(e){}
  const [lng, lat] = crete ? versLL(cam.u, creteEn(cam.u)) : [0.15, 42.85];
  dispatchEvent(new CustomEvent("accueil-entrer", {detail: {lat, lng, cabaneId: cabaneId || null, page: page || null}}));
  plongee = performance.now(); ACC.classList.add("sortie");
  setTimeout(() => ACC.classList.add("fondu"), reduit ? 0 : 750);
  setTimeout(fermer, reduit ? 350 : 1500);
}
function fermer(){
  if (fini) return;
  fini = true; ACC.hidden = true; document.body.classList.remove("accueil-ouvert");
  try { const p = gl.getExtension("WEBGL_lose_context"); if (p) p.loseContext(); } catch(e){}
  dispatchEvent(new Event("accueil-ferme"));
}

window.Accueil = {
  heure: h => { if (h == null) reglage.date = null; else { const d = new Date(reglage.date || Date.now()); d.setHours(Math.floor(h), Math.round(h % 1 * 60), 0, 0); reglage.date = d; } },
  mois: m => { const d = new Date(reglage.date || Date.now()); d.setMonth(m); reglage.date = d; },
  aller: u => { cam.cible = cam.u = u; cam.auto = false; cam.pause = true; },
  rejouer: () => { t0 = performance.now(); },
  texteHeure,
  entrer: () => entrer(),
  basculer,
  cote: () => cote,
  sommetsLegendes: () => etiquettes.filter(e => e.nom).map(e => e.nom),
  villesLegendees: () => etiquettes.filter(e => e.ville).map(e => e.ville),
  ouvert: () => !fini,
};

function demarrer(){
  try { P1 = programme(VS_TERRAIN, FS_TERRAIN); P2 = programme(VS_ECRAN, FS_ECRAN); } catch(e){ console.error(e); abandonner(); return; }
  ACC.hidden = false; document.body.classList.add("accueil-ouvert"); taille(); afficherHeure();
  document.getElementById("acEntrer").onclick = () => entrer();
  document.getElementById("acCulture").onclick = () => entrer(null, "culture");
  ACC.querySelectorAll("[data-moment]").forEach(b => b.onclick = () => choisirMoment(b.dataset.moment));
  ACC.querySelectorAll("[data-cote]").forEach(b => b.onclick = () => { if (+b.dataset.cote !== cote) basculer(); });
  setTimeout(() => document.getElementById("acEntrer").focus({preventScroll: true}), 50);
  fetch("relief/relief.json").then(r => r.json()).then(m => {
    META = m; Rp = META.repere; KX = 111.32 * Math.cos(Rp.lat0); KY = 110.57; NX = META.largeur; NY = META.hauteur; det = Rp.e[0]*Rp.n[1] - Rp.e[1]*Rp.n[0];
    const img = new Image();
    img.onload = () => {
      if (fini) return;
      hauteurs = lireAltitudes(img); crete = calculerCrete(); taille(); construireTerrain(); preparerReperes();
      majFrise = frise(); setTimeout(mesurerTextes, 400); setTimeout(mesurerTextes, 3400);
      addEventListener("resize", () => setTimeout(() => { if (fini) return; taille(); mesurerTextes(); majFrise = frise(); }, 60));
      t0 = performance.now(); ACC.classList.add("pret"); requestAnimationFrame(boucle);
    };
    img.onerror = fermer;
    img.src = "relief/relief.png";
  }).catch(fermer);
}
demarrer();
})();
