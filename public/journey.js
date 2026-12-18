{
// Nomica, roteiro C "O relevo que se organiza": voo sobre um relevo de curvas de nível (a operação complexa).
// A IA sem contexto bate num pico; com a Nomica, a grade do mapa aparece e os agentes seguem trilhas que
// contornam o relevo. No fim, o relevo se aplaina, o fundo clareia até o marfim e surge a grade de arcos.
const J = document.querySelector('.journey');
const canvas = J && J.querySelector('canvas.gl');
const panels = J ? [...J.querySelectorAll('.panel')] : [];
const dots = J ? [...J.querySelectorAll('.jnav i')] : [];
const hint = J && J.querySelector('.hint');
const hh = () => { const h = document.querySelector('header'); document.documentElement.style.setProperty('--hh', (h ? h.offsetHeight : 0) + 'px'); };
hh(); addEventListener('resize', hh);
const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let ok = false;
try { ok = !!(window.THREE && canvas && (canvas.getContext('webgl2') || canvas.getContext('webgl'))); } catch (e) {}

const scrollU = () => {
  const mid = innerHeight / 2;
  const cs = panels.map(p => { const r = p.getBoundingClientRect(); return r.top + r.height / 2 - mid; });
  if (cs[0] >= 0) return 0;
  for (let i = 0; i < cs.length - 1; i++) if (cs[i] <= 0 && cs[i + 1] > 0) return i + (-cs[i]) / (cs[i + 1] - cs[i]);
  return cs.length - 1;
};
const markDots = u => { const k = Math.round(u); dots.forEach((d, i) => d.classList.toggle('on', i === k)); };
if (J && 'IntersectionObserver' in window) {
  J.classList.add('js');
  const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('in', e.isIntersecting)), { threshold: 0.15 });
  panels.forEach(p => io.observe(p));
}

if (!ok) {
  if (J) { addEventListener('scroll', () => markDots(scrollU()), { passive: true }); markDots(0); }
} else {
  const T = THREE;
  J.classList.add('gl-on');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  let pr = Math.min(devicePixelRatio, innerWidth < 760 ? 1.5 : 2);
  renderer.setPixelRatio(pr);
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(50, 1, 0.1, 600);
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const C = h => new T.Color(h);

  // ---------- relevo ----------
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const sm = t => t * t * (3 - 2 * t), cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const vnoise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = sm(xf), v = sm(yf);
    return mix(mix(hash(xi, yi), hash(xi + 1, yi), u), mix(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
  };
  // a tábua: quase plana, com ondulação leve e os nós em relevo
  const KN = [[0, -62, 5], [-30, -18, 3.6], [28, -100, 4.2], [-24, -158, 3.8], [24, -200, 3.2], [-10, -232, 2.8]];
  const heightAt = (x, z) => {
    let h = 0, a = 1, f = 0.03;
    for (let o = 0; o < 3; o++) { h += a * vnoise(x * f + 17.3, z * f - 4.1); a *= 0.5; f *= 2.03; }
    h = h * 1.6 - 1.2;
    for (const [kx, kz, ks] of KN) { const d2 = ((x - kx) ** 2 + ((z - kz) * 0.6) ** 2) / (ks * ks * 2.2); h += ks * 0.8 * Math.exp(-d2); }
    return h;
  };
  const W = 200, D = 340, Z0 = 40;
  const SX = innerWidth < 760 ? 140 : 220, SZ = innerWidth < 760 ? 240 : 380;
  const tg = new T.PlaneGeometry(W, D, SX, SZ);
  tg.rotateX(-Math.PI / 2);
  tg.translate(0, 0, Z0 - D / 2);
  const P = tg.attributes.position;
  for (let i = 0; i < P.count; i++) P.setY(i, heightAt(P.getX(i), P.getZ(i)));
  tg.computeVertexNormals();

  const U = {
    uTime: { value: 0 }, uFlat: { value: 0 }, uGrid: { value: 0 }, uLots: { value: 0 }, uFog: { value: 0.012 },
    uBg: { value: C(0x2e2e2e) }, uLine: { value: C(0xf5f1e6) }, uLot: { value: C(0xd7c6b1) }, uCam: { value: V(0, 0, 0) }, uLineA: { value: 0.6 },
    uK: { value: KN.map(([x, z, k]) => V(x, z, k)) },
  };
  const terrain = new T.Mesh(tg, new T.ShaderMaterial({
    uniforms: U,
    extensions: { derivatives: true },
    vertexShader: `
      uniform float uTime, uFlat; varying float vH; varying vec3 vW;
      void main(){
        vec3 p = position;
        float h = p.y + sin(p.x*0.08 + uTime*0.35) * 0.25 + cos(p.z*0.06 - uTime*0.25) * 0.25;
        vH = h;
        p.y = h * (1.0 - uFlat);
        vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float uFlat, uGrid, uLots, uFog, uLineA; uniform vec3 uBg, uLine, uLot, uCam; uniform vec3 uK[6];
      varying float vH; varying vec3 vW;
      float ln(float v, float w){ float d = abs(fract(v - 0.5) - 0.5) / fwidth(v); return 1.0 - min(d / w, 1.0); }
      // desenho da madeira: anéis de crescimento de um tronco deitado ao longo de z, cortado por uma tábua
      // que sobe e desce (as "catedrais"), com veios ondulados e nós onde ficavam os galhos
      // nós: os veios se abrem em volta (forma de olho) e, dentro, anéis próprios mais largos
      float knotMask = 0.0, knotV = 0.0;
      float grain(vec2 p){
        vec2 o = p;
        for (int i = 0; i < 6; i++){
          vec2 d = (o - uK[i].xy) * vec2(1.0, 0.45);
          float k = length(d), s = uK[i].z;
          float dx = o.x - uK[i].x;
          p.x += sign(dx) * s * 2.2 * exp(-k * k / (s * s * 5.0));
          float m = smoothstep(s * 1.6, s * 1.1, length(o - uK[i].xy));
          if (m > knotMask){ knotMask = m; knotV = length(o - uK[i].xy) * 0.42; }
        }
        float y0 = 9.0 + 4.0 * sin(p.y * 0.021 + 1.3) + 2.2 * sin(p.y * 0.057 - p.x * 0.012);
        vec2 q = vec2(p.x + 1.6 * sin(p.y * 0.045 + p.x * 0.03) + 0.7 * sin(p.y * 0.13 - p.x * 0.05), y0);
        return length(q * vec2(0.55, 1.0));
      }
      void main(){
        float lv = grain(vW.xz) * 1.05 + vH * 0.12;
        float c = ln(lv, 1.0) * 0.75 + ln(lv / 5.0, 1.6) * 0.5;
        float ck = ln(knotV, 1.1) * 0.9 + smoothstep(0.5, 0.0, knotV) * 0.5;
        c = mix(c, ck, knotMask);
        c *= (1.0 - uFlat);
        float g = max(ln(vW.x / 10.0, 1.0), ln(vW.z / 10.0, 1.0)) * uGrid * 0.45;
        float l = max(ln(vW.x / 50.0 + 0.5, 2.2), ln(vW.z / 50.0, 2.2)) * uLots;
        vec3 col = mix(uBg, uLine, clamp(max(c, g) * uLineA, 0.0, 1.0));
        col = mix(col, uLot, clamp(l, 0.0, 1.0) * 0.9);
        float d = distance(uCam, vW);
        float f = 1.0 - exp(-pow(d * uFog, 2.0));
        gl_FragColor = vec4(mix(col, uBg, f), 1.0);
      }`,
  }));
  scene.add(terrain);

  // ---------- luzes (agentes) ----------
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c);
  })();
  const sprite = (col, s) => { const m = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: col, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); m.scale.set(s, s, 1); scene.add(m); return m; };
  const onGround = (x, z, lift = 0.6) => V(x, heightAt(x, z) + lift, z);

  // trilha que contorna os picos: em cada passo, escolhe o x mais baixo ao redor
  const trail = (x, z0, z1, steps, spread) => {
    const pts = [];
    for (let k = 0; k <= steps; k++) {
      const z = mix(z0, z1, k / steps);
      let best = x, bh = 1e9;
      for (let dx = -spread; dx <= spread; dx += spread / 6) { const h = heightAt(x + dx, z) + Math.abs(dx) * 0.05; if (h < bh) { bh = h; best = x + dx; } }
      x = mix(x, best, 0.6); pts.push(onGround(x, z, 0.5));
    }
    return new T.CatmullRomCurve3(pts);
  };
  const mkLine = (curve, col, op) => {
    const g = new T.BufferGeometry().setFromPoints(curve.getPoints(260));
    const m = new T.Line(g, new T.LineBasicMaterial({ color: col, transparent: true, opacity: 0, depthWrite: false }));
    m.userData.op = op; scene.add(m); return m;
  };
  const trails = [[-14, -60, -140], [6, -55, -150], [22, -70, -145], [-28, -65, -135]].map(([x, a, b]) => {
    const c = trail(x, a, b, 30, 10);
    return { c, line: mkLine(c, 0xf5f1e6, 0.45), dot: sprite(0xf5f1e6, 1.6), off: Math.random() };
  });

  // a IA sem contexto: corre em linha reta e bate num pico
  const peak = V(KN[0][0], heightAt(KN[0][0], KN[0][1]), KN[0][1]);   // o nó onde a IA trava
  const rushA = V(peak.x - 22, peak.y + 1.2, peak.z + 30), rushB = V(peak.x, peak.y + 0.4, peak.z);
  const rush = sprite(0xf5f1e6, 2.2), flash = sprite(0xd7c6b1, 0.1);

  // diferenciais: cinco marcos ao longo de uma trilha; o quarto (pessoas no comando) é o acento laranja
  const dCurve = trail(0, -140, -195, 24, 9);
  const dLine = mkLine(dCurve, 0xf5f1e6, 0.55);
  const markerGeo = (() => { const s = new T.Shape(); s.moveTo(-0.5, 0); s.lineTo(-0.5, 1.1); s.absarc(0, 1.1, 0.5, Math.PI, 0, true); s.lineTo(0.5, 0); s.closePath(); return new T.ShapeGeometry(s, 16); })();
  const markers = [0.12, 0.32, 0.52, 0.72, 0.92].map((t, k) => {
    const p = dCurve.getPointAt(t);
    const g = new T.Group();
    const pole = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 4, 6), new T.MeshBasicMaterial({ color: 0xf5f1e6, transparent: true, opacity: 0 }));
    pole.position.y = 2;
    const arch = new T.Mesh(markerGeo, new T.MeshBasicMaterial({ color: k === 3 ? 0xf47a3c : 0xf5f1e6, transparent: true, opacity: 0, side: T.DoubleSide }));
    arch.position.y = 4.1; arch.scale.setScalar(1.3);
    g.add(pole, arch); g.position.copy(p); g.userData.t = t; scene.add(g); return g;
  });
  const walker = sprite(0xf5f1e6, 1.8);

  // ---------- a árvore da vida: os veios são as fibras de um tronco desenhado no chão ----------
  // raízes (z > 30) → tronco (z de 30 a -130) → copa (até ~ -330). Cada fibra segue de uma raiz a uma folha.
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const NF = 64;
  const branch = (p, ang, len, depth, ratio, spread, out) => {
    // devolve, para cada folha, a lista de nós [pos, largura] do caminho
    const end = V(p.x + Math.sin(ang) * len, 0, p.z - Math.cos(ang) * len);
    if (depth === 0) { out.push([end]); return; }
    const da = spread * (0.75 + rnd() * 0.5), dl = len * ratio * (0.9 + rnd() * 0.2);
    const L = [], R = [];
    branch(end, ang - da, dl, depth - 1, ratio, spread * 0.92, L);
    branch(end, ang + da * (0.8 + rnd() * 0.4), dl, depth - 1, ratio, spread * 0.92, R);
    for (const q of L.concat(R)) out.push([end, ...q]);
  };
  const crown = []; branch(V(0, 0, -130), 0, 50, 6, 0.8, 0.62, crown);        // 64 folhas
  const roots = []; branch(V(0, 0, 30), Math.PI, 34, 5, 0.76, 0.6, roots);    // 32 pontas
  const fibers = [], fiberPts = [];
  for (let i = 0; i < NF; i++) {
    const o = (i / (NF - 1) - 0.5);                                             // posição na largura do tronco
    const rp = roots[Math.floor(i / 2)].slice().reverse(), cp = crown[i];
    const pts = [];
    rp.forEach((q, k) => pts.push(V(q.x + o * 44 * Math.pow(0.55, rp.length - k), 0, q.z)));
    for (let z = 30; z >= -130; z -= 16) pts.push(V(o * mix(44, 24, (30 - z) / 160) + Math.sin(z * 0.05 + o * 3) * 1.6, 0, z));
    cp.forEach((q, k) => pts.push(V(q.x + o * 24 * Math.pow(0.6, k + 1), 0, q.z)));
    const cur = new T.CatmullRomCurve3(pts);
    const g = new T.BufferGeometry().setFromPoints(cur.getPoints(220).map(q => V(q.x, heightAt(q.x, q.z) + 0.7, q.z)));
    fibers.push(g); fiberPts.push(g.attributes.position);
  }
  const fiberMat = new T.LineBasicMaterial({ color: 0xf5f1e6, transparent: true, opacity: 0.3, depthWrite: false });
  const tree = new T.Group(); fibers.forEach(g => tree.add(new T.Line(g, fiberMat))); scene.add(tree);
  // seiva: luzes que sobem pelas fibras, das raízes à copa
  const sap = Array.from({ length: 26 }, (_, n) => ({ f: (n * 37) % NF, off: rnd(), sp: 0.035 + rnd() * 0.03, s: sprite(0xf5f1e6, 1.3) }));

  // DS: arco 56x72, passo 88x84. A janela que enquadra a árvore é o arco de acento da grade final.
  const KA = 400 / 56, AW = 56 * KA, AH = 72 * KA, WB = 110;                  // janela: base em z=110
  const archShape = () => { const s = new T.Shape(); s.moveTo(-28, 0); s.lineTo(-28, 44); s.absarc(0, 44, 28, Math.PI, 0, true); s.lineTo(28, 0); s.closePath(); return s; };
  const archGeo = new T.ShapeGeometry(archShape(), 32); archGeo.rotateX(-Math.PI / 2);
  const winPts = archShape().getPoints(64).map(p => V(p.x * KA, 1.2, WB - p.y * KA));
  const win = new T.Line(new T.BufferGeometry().setFromPoints(winPts.concat([winPts[0]])), new T.LineBasicMaterial({ color: 0xf47a3c, transparent: true, opacity: 0 }));
  scene.add(win);
  const COLS = 11, ROWS = 3, arches = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const accent = r === 1 && c === 5;
    const m = new T.Mesh(archGeo, new T.MeshBasicMaterial({ color: accent ? 0xf47a3c : 0x2e2e2e, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false }));
    m.position.set((c - 5) * 88 * KA, accent ? 1.5 : 1, WB + (r - 1) * 84 * KA);
    m.userData = { d: Math.abs(c - 5) * 0.07 + Math.abs(r - 1) * 0.1, accent };
    m.scale.set(KA, 1, KA); m.renderOrder = accent ? 3 : 2;
    scene.add(m); arches.push(m);
  }
  const GZ = WB - AH / 2;                                                       // centro da grade em z

  // ---------- câmera ----------
  let mobile = false, K = [];
  const keys = () => {
    const s = mobile ? 0 : 1;
    const H5 = mobile ? 1150 : 640, H6 = mobile ? 6800 : 5200;
    const vis6 = 2 * H6 * Math.tan(25 * Math.PI / 180);
    const tz6 = GZ - vis6 * (mobile ? 0.2 : 0.22);
    K = [
      [V(0, 6, 62), V(0, 1.5, 8)],                                              // entre as raízes, rente aos veios
      [V(-5 * s, 4.2, 20), V(3 * s, 1.2, -36)],                                 // caminhando pelos veios
      [V(peak.x - 9 * s, peak.y + 5, peak.z + 22), V(peak.x, peak.y, peak.z)],  // o nó
      [V(7 * s, 12, -76), V(-4 * s, 0, -124)],
      [V(-5 * s, 8, -122), V(3 * s, 1, -172)],
      [V(150 * s, H5, -60), V(150 * s, 0, -150)],                                 // a câmera sobe: o tronco vira árvore
      [V(0, H6, tz6 + 1), V(0, 0, tz6)],                                        // a árvore vira janela, a janela vira grade
    ];
  };
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    mobile = w < 760; keys();
  };
  new ResizeObserver(size).observe(canvas); size();

  let mx = 0, my = 0, tx = 0, ty = 0;
  addEventListener('pointermove', e => { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; }, { passive: true });

  // paleta: grafite → marrom → bege → marfim (sem verde)
  const STOPS = [[0, 0x2e2e2e], [2.6, 0x2e2e2e], [4.2, 0x3a2e26], [5.2, 0x5b3a24], [5.75, 0xd7c6b1], [6, 0xf5f1e6]].map(([u, c]) => [u, C(c)]);
  const bg = new T.Color();
  const bgAt = u => { for (let i = 0; i < STOPS.length - 1; i++) { const [a, ca] = STOPS[i], [b, cb] = STOPS[i + 1]; if (u <= b) return bg.copy(ca).lerp(cb, sm(cl((u - a) / (b - a)))); } return bg.copy(STOPS[STOPS.length - 1][1]); };
  const MARFIM = C(0xf5f1e6), GRAFITE = C(0x2e2e2e);

  const pP = V(0, 0, 0), pL = V(0, 0, 0), UP = V(0, 0.45, -0.9).normalize();
  let su = rm ? Math.round(scrollU()) : scrollU(), visible = true;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(J);
  const t0 = performance.now();
  let frames = 0, tuned = false;
  const bump = (u, a, b) => sm(cl((u - a) / 0.6)) * (1 - sm(cl((u - b) / 0.6)));

  const frame = now => {
    requestAnimationFrame(frame);
    if (!visible) return;
    const t = (now - t0) / 1000;
    // qualidade adaptativa: se nos primeiros 2,5 s ficar abaixo de ~35 fps, reduz a resolução
    if (!tuned) { frames++; if (t > 2.5) { tuned = true; if (frames / t < 35) { pr = 1; renderer.setPixelRatio(1); size(); } } }
    const u = scrollU();
    su += ((rm ? Math.round(u) : u) - su) * (rm ? 1 : 0.08);
    markDots(u);
    if (hint) hint.style.opacity = Math.max(0, 1 - u * 3);
    const i = Math.min(K.length - 2, Math.floor(su)), f = sm(cl(su - i));
    pP.lerpVectors(K[i][0], K[i + 1][0], f); pL.lerpVectors(K[i][1], K[i + 1][1], f);
    pP.y = Math.exp(mix(Math.log(K[i][0].y), Math.log(K[i + 1][0].y), f));     // grua: sobe em escala logarítmica
    mx += (tx - mx) * 0.05; my += (ty - my) * 0.05;
    const pa = 2.2 + pP.y * 0.04;
    cam.position.set(pP.x + mx * pa, pP.y - my * pa * 0.5, pP.z); cam.up.copy(UP); cam.lookAt(pL);
    cam.near = Math.max(0.1, pP.y / 300); cam.far = pP.y * 3 + 600; cam.updateProjectionMatrix();
    const rise = sm(cl((su - 4.3) / 0.9));                                      // 0 no chão, 1 lá do alto

    // cores e névoa
    bgAt(su); renderer.setClearColor(bg); U.uBg.value.copy(bg);
    const light = sm(cl((su - 5.3) / 0.6));
    U.uLine.value.copy(MARFIM).lerp(GRAFITE, light);
    J.classList.toggle('light', su > 5.6);
    U.uCam.value.copy(cam.position);
    U.uTime.value = rm ? 0 : t;
    U.uFog.value = (0.011 + bump(su, 1.6, 2.6) * 0.016) * (1 - rise);  // o problema: a névoa fecha
    U.uLineA.value = (0.55 - bump(su, 1.6, 2.6) * 0.2) * (1 - rise * 0.85);
    U.uGrid.value = bump(su, 2.5, 4.6);                         // a plataforma: a grade do mapa aparece
    U.uLots.value = bump(su, 4.4, 5.6) * (1 - light) * (1 - rise);           // segurança: o mapa em lotes cercados
    U.uFlat.value = sm(cl((su - 5.2) / 0.7));                   // fechamento: o relevo se aplaina

    // a IA sem contexto (painel do problema)
    const pr2 = bump(su, 1.4, 2.7), k = (t * 0.45) % 1, hit = k > 0.8;
    rush.position.lerpVectors(rushA, rushB, Math.min(1, k / 0.8));
    rush.material.opacity = pr2 * (hit ? 0 : 1);
    flash.position.copy(rushB); const fs = hit ? (k - 0.8) / 0.2 : 0;
    flash.scale.setScalar(0.5 + fs * 6); flash.material.opacity = pr2 * (hit ? 1 - fs : 0);

    // trilhas dos agentes (plataforma)
    const tr = bump(su, 2.5, 4.4);
    trails.forEach(o => {
      o.line.material.opacity = tr * o.line.userData.op;
      o.dot.position.copy(o.c.getPointAt(rm ? 0.5 : (t * 0.05 + o.off) % 1));
      o.dot.material.opacity = tr;
    });

    // diferenciais: o agente percorre os marcos e espera no quarto (decisão humana)
    const dv = bump(su, 3.4, 5.0);
    dLine.material.opacity = dv * 0.5;
    markers.forEach((g, n) => { g.children.forEach(c => { c.material.opacity = dv * (c.geometry === markerGeo ? 1 : 0.6); }); g.visible = dv > 0.01; });
    let wt = rm ? 0.72 : (t * 0.06) % 1.25; if (wt > 0.72 && wt < 0.97) wt = 0.72; else if (wt >= 0.97) wt -= 0.25; wt = Math.min(wt, 1);
    walker.position.copy(dCurve.getPointAt(wt)); walker.material.opacity = dv;

    // a árvore: fibras discretas no chão, nítidas lá do alto; somem quando a janela se enche
    const fill = sm(cl((su - 5.55) / 0.4));
    fiberMat.color.copy(MARFIM).lerp(GRAFITE, light);
    fiberMat.opacity = (0.22 + rise * 0.33) * (1 - fill);
    const ss = 1.3 + pP.y * 0.012;
    sap.forEach(o => { const P = fiberPts[o.f], n = P.count, k = Math.floor(((rm ? o.off : t * o.sp + o.off) % 1) * (n - 1)); o.s.position.set(P.getX(k), P.getY(k) + 0.3, P.getZ(k)); o.s.scale.set(ss, ss, 1); o.s.material.opacity = (1 - fill) * (0.35 + rise * 0.65) * (1 - light * 0.6); });
    win.material.opacity = sm(cl((su - 4.6) / 0.5)) * (1 - fill) * 0.9;
    // a janela vira o arco de acento; os outros arcos surgem a partir dela
    const up = sm(cl((su - 5.35) / 0.6));
    arches.forEach(m => {
      const e = m.userData.accent ? fill : sm(cl((up - m.userData.d) / 0.5));
      m.material.opacity = e; m.visible = e > 0.01;
      if (!m.userData.accent) m.scale.set(KA * (0.6 + 0.4 * e), 1, KA * (0.6 + 0.4 * e));
    });
    renderer.render(scene, cam);
  };
  requestAnimationFrame(frame);
}
}
