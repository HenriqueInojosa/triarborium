/* Modelo 3D do lampião (Three.js), em estilo pintado à mão. Protótipo aprovado em
   https://claude.ai/artifact/BtHAArJfUbxzV9f1EREyPm */
// Lampião 3D em estilo pintado à mão: formas robustas e exageradas,
// sombreado em faixas suaves, brilho nas bordas e vidro âmbar que brilha.
// Unidades em centímetros. Origem no centro da base, sobre a mesa.
import * as THREE from 'three';

const LADOS = 6;
const R_VIDRO = 4.3;
const ALT_BASE = 3.0;
const ALT_VIDRO = 11;
const Y_TOPO = ALT_BASE + ALT_VIDRO;
const ALTURA_TOTAL = 27;

// Rampa de sombreado em 4 faixas suaves.
function rampa() {
  const d = new Uint8Array([70, 120, 185, 255]);
  const t = new THREE.DataTexture(d, d.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const RAMPA = rampa();

// Material "pintado": luz pintada fixa (como textura feita à mão), em faixas
// suaves, mais o calor da chama nas faces que olham para ela e um brilho de
// borda dourado. Não depende das luzes da cena, então o metal nunca estoura.
const LUZ_PINTADA = new THREE.Vector3(-0.5, 1, 0.35).normalize();
function pintado({ borda = 0xffd28a, forcaBorda = 0.55 } = {}) {
  const m = new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: {
      corBorda: { value: new THREE.Color(borda) }, forcaBorda: { value: forcaBorda },
      luzDir: { value: LUZ_PINTADA }, chama: { value: new THREE.Vector3() }, forca: { value: 1 },
    },
    vertexShader: `varying vec3 vC; varying vec3 vN; varying vec3 vP;
      void main(){ vC=color; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vC; varying vec3 vN; varying vec3 vP;
      uniform vec3 corBorda; uniform float forcaBorda; uniform vec3 luzDir; uniform vec3 chama; uniform float forca;
      void main(){
        vec3 n=normalize(vN);
        float l=dot(n,luzDir)*.5+.5;
        float faixa=.42+.58*(smoothstep(.28,.36,l)*.45+smoothstep(.6,.68,l)*.4+smoothstep(.86,.95,l)*.15);
        vec3 c=vC*faixa*(.24+.76*forca);
        vec3 paraChama=chama-vP; float dist=length(paraChama);
        float quente=max(dot(n,paraChama/dist),0.)/(1.+dist*dist*.012);
        c+=vC*vec3(1.,.55,.22)*quente*forca*1.6;
        vec3 v=normalize(cameraPosition-vP);
        float fr=1.-clamp(dot(n,v),0.,1.);
        c+=corBorda*smoothstep(.6,.95,fr)*forcaBorda*(.4+.6*l);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  return m;
}

// Gradiente vertical pintado direto nos vértices: escuro embaixo, claro em cima.
function pintarAltura(geo, cor, y0, y1, escuro, claro) {
  const pos = geo.attributes.position;
  const c = new THREE.Color(cor);
  const cores = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = THREE.MathUtils.clamp((pos.getY(i) - y0) / (y1 - y0), 0, 1);
    const f = escuro + (claro - escuro) * Math.pow(k, 0.8);
    cores[i * 3] = c.r * f; cores[i * 3 + 1] = c.g * f; cores[i * 3 + 2] = c.b * f;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cores, 3));
  return geo;
}

function torno(pontos, segs) {
  return new THREE.LatheGeometry(pontos.map(([x, y]) => new THREE.Vector2(x, y)), segs);
}

function chamaMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, forca: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float t; uniform float forca;
      float h(float n){return fract(sin(n)*43758.5453);}
      float ruido(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(i),h(i+1.),f);}
      void main(){
        vec2 p=vUv*2.-1.;
        float y=vUv.y;
        p.x-=(ruido(t*2.6+y*1.5)-.5)*.3*y*y;
        float larg=.7*sin(3.14159*pow(clamp(y,0.,1.),.5));
        float d=abs(p.x)/max(larg,.001);
        // Faixas bem marcadas, como chama desenhada.
        float fora=(1.-smoothstep(.86,1.,d))*smoothstep(0.,.03,y);
        float meio=(1.-smoothstep(.55,.66,d))*smoothstep(.06,.12,y)*(1.-smoothstep(.62,.72,y));
        float miolo=(1.-smoothstep(.22,.32,d))*smoothstep(.12,.2,y)*(1.-smoothstep(.38,.46,y));
        vec3 c=vec3(1.,.38,.05)*fora;
        c=mix(c,vec3(1.,.72,.18),meio);
        c=mix(c,vec3(1.,.97,.82),miolo);
        gl_FragColor=vec4(c*1.25*forca,fora*forca);
      }`,
  });
}

function brilhoMaterial(cor, forte, exp) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { forca: { value: 1 }, cor: { value: new THREE.Color(cor) }, forte: { value: forte } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float forca; uniform vec3 cor; uniform float forte;
      void main(){ float d=length(vUv*2.-1.); float a=pow(max(0.,1.-d),${exp.toFixed(2)})*forte; gl_FragColor=vec4(cor*a*forca,a*forca); }`,
  });
}

// Vidro âmbar: brilha mais perto da chama, como janela de lampião pintada.
function vidroMaterial(yChamaLocal) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { forca: { value: 1 }, yChama: { value: yChamaLocal } },
    vertexShader: `varying vec3 vL; varying vec3 vN; varying vec3 vV;
      void main(){ vL=position; vec4 mv=modelViewMatrix*vec4(position,1.); vV=-mv.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vL; varying vec3 vN; varying vec3 vV; uniform float forca; uniform float yChama;
      void main(){
        float d=abs(vL.y-yChama)/7.;
        float g=pow(clamp(1.-d,0.,1.),1.6);
        vec3 apagado=vec3(.20,.16,.12);
        vec3 aceso=mix(vec3(.8,.3,.05),vec3(1.,.75,.3),g);
        vec3 c=mix(apagado,aceso*(.35+g*.6),forca);
        float fr=1.-abs(dot(normalize(vN),normalize(vV)));
        c+=vec3(1.,.85,.55)*pow(fr,3.)*.3;
        float a=mix(.22,.12+g*.22,forca);
        gl_FragColor=vec4(c,a);
      }`,
  });
}

export function criarLampiao3D() {
  const grupo = new THREE.Group();
  grupo.name = 'lampiao';

  // Bronze pintado: base quente, sombras puxando para marrom, borda dourada.
  const COR = 0xb3792e; // dourado dos frisos
  const FERRO = 0x4f4a58; // ferro escuro pintado
  const bronze = pintado({ borda: 0xffd590, forcaBorda: 0.6 });
  const ferro = pintado({ borda: 0xc9b6a0, forcaBorda: 0.55 });
  const furoFerro = pintado({ borda: 0xd8a868, forcaBorda: 0.2 });
  const materiaisPintados = [bronze, ferro, furoFerro];

  const add = (geo, mat, { sombra = true, cor = COR, y0 = 0, y1 = ALTURA_TOTAL, esc = 0.5, cla = 1.2 } = {}) => {
    pintarAltura(geo, cor, y0, y1, esc, cla);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = sombra; m.receiveShadow = false;
    grupo.add(m);
    return m;
  };

  // Base em degraus, sextavada e larga.
  add(torno([
    [0, 0], [6.6, 0], [6.7, 0.25], [6.7, 0.9], [6.2, 1.05], [6.0, 1.15],
    [5.9, 1.45], [6.05, 1.6], [6.05, 2.25], [5.5, 2.45], [5.1, 2.55],
    [5.0, ALT_BASE], [0, ALT_BASE],
  ], LADOS), ferro, { cor: FERRO, y0: 0, y1: ALT_BASE + 1, esc: 0.45, cla: 1.35 }).rotation.y = Math.PI / LADOS;
  // Rebites na base.
  for (let i = 0; i < LADOS; i++) {
    const a = (i / LADOS) * Math.PI * 2;
    const r = add(new THREE.SphereGeometry(0.34, 10, 8), bronze, { sombra: false, y0: -0.4, y1: 0.4, esc: 0.9, cla: 1.5 });
    r.position.set(Math.cos(a) * 5.25, 1.92, Math.sin(a) * 5.25);
    r.position.set(Math.cos(a) * 6.0 * Math.cos(Math.PI / LADOS), 1.92, Math.sin(a) * 6.0 * Math.cos(Math.PI / LADOS));
  }
  // Prato interno escuro.
  add(new THREE.CylinderGeometry(4.2, 4.2, 0.1, LADOS), furoFerro, { sombra: false, cor: 0x3a2412, esc: .6, cla: .6 })
    .position.y = ALT_BASE + 0.03;

  const ALT_VELA = 3.4, R_VELA = 1.55;
  const yV = ALT_BASE + 0.06;
  const yPavio = yV + ALT_VELA - 0.25;
  const yChama = yPavio + 1.4;

  // Vidro âmbar.
  const matVidro = vidroMaterial(yChama - (ALT_BASE + ALT_VIDRO / 2));
  const vidro = new THREE.Mesh(new THREE.CylinderGeometry(R_VIDRO, R_VIDRO, ALT_VIDRO, LADOS, 1, true), matVidro);
  vidro.position.y = ALT_BASE + ALT_VIDRO / 2;
  vidro.renderOrder = 2;
  grupo.add(vidro);

  // Hastes grossas e chanfradas nos cantos do vidro.
  for (let i = 0; i < LADOS; i++) {
    const a = (i / LADOS) * Math.PI * 2 + Math.PI / 2;
    const g = new THREE.CylinderGeometry(0.42, 0.55, ALT_VIDRO, 4);
    g.translate(0, ALT_BASE + ALT_VIDRO / 2, 0);
    const h = add(g, ferro, { cor: FERRO, y0: ALT_BASE, y1: Y_TOPO, esc: 0.6, cla: 1.3 });
    h.position.set(Math.cos(a) * (R_VIDRO + 0.05), 0, Math.sin(a) * (R_VIDRO + 0.05));
    h.rotation.y = -a + Math.PI / 4;
  }
  // Aros grossos em cima e embaixo do vidro.
  for (const [y, alt, r] of [[ALT_BASE + 0.35, 0.7, R_VIDRO + 0.45], [Y_TOPO - 0.5, 1.0, R_VIDRO + 0.55]]) {
    const g = new THREE.CylinderGeometry(r, r, alt, LADOS);
    g.translate(0, y, 0);
    add(g, bronze, { y0: y - alt, y1: y + alt, esc: 0.6, cla: 1.25 });
  }

  // Telhado sextavado com aba larga.
  const yT = Y_TOPO;
  add(torno([
    [0, yT], [5.2, yT + 0.1], [5.45, yT + 0.5], [5.0, yT + 0.72], [4.3, yT + 1.15],
    [3.3, yT + 2.2], [2.4, yT + 3.2], [2.0, yT + 3.6], [0, yT + 3.6],
  ], LADOS), ferro, { cor: FERRO, y0: yT, y1: yT + 3.6, esc: 0.45, cla: 1.7 }).rotation.y = Math.PI / LADOS;
  // Furos de ventilação pintados nas faces do telhado.
  const furo = new THREE.MeshBasicMaterial({ color: 0x1a0d05 });
  for (let i = 0; i < LADOS; i++) {
    const a = (i / LADOS) * Math.PI * 2;
    const f = new THREE.Mesh(new THREE.CircleGeometry(0.4, 12), furo);
    const rr = 2.85 * Math.cos(Math.PI / LADOS) + 0.05, yy = yT + 2.2;
    // Normal da face do telhado: inclinada para fora e para cima.
    const n = new THREE.Vector3(Math.cos(a) * 1.1, 1.2, Math.sin(a) * 1.1).normalize();
    f.position.set(Math.cos(a) * rr, yy - 0.15, Math.sin(a) * rr).addScaledVector(n, 0.08);
    f.lookAt(f.position.clone().add(n));
    grupo.add(f);
  }
  // Chaminé e remate.
  const cY = yT + 3.6;
  add(torno([
    [2.2, cY], [2.2, cY + 0.6], [1.5, cY + 0.8], [1.2, cY + 1.6], [1.6, cY + 1.8],
    [1.6, cY + 2.3], [0.9, cY + 2.6], [0, cY + 2.65],
  ], LADOS), bronze, { y0: cY, y1: cY + 2.7, esc: 0.6, cla: 1.3 }).rotation.y = Math.PI / LADOS;
  // Argola grossa.
  const arg = add(new THREE.TorusGeometry(1.75, 0.42, 8, 18), bronze, { y0: -2.2, y1: 2.2, esc: 0.7, cla: 1.3 });
  arg.position.y = cY + 2.65 + 1.75;
  add(new THREE.CylinderGeometry(0.45, 0.6, 0.6, LADOS), bronze, { y0: -0.3, y1: 0.3, esc: .8, cla: 1.2 })
    .position.y = cY + 2.75;

  // Vela robusta, cor de creme, com escorridos grossos.
  const cera = new THREE.MeshToonMaterial({ color: 0x2a1c10, gradientMap: RAMPA, emissive: 0xffc070, emissiveIntensity: 1 });
  cera.onBeforeCompile = sh => {
    sh.uniforms.yBase = { value: yV };
    sh.uniforms.yTopo = { value: yV + ALT_VELA };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vYc;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvYc = (modelMatrix * vec4(position,1.)).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vYc; uniform float yBase; uniform float yTopo;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat kk = clamp((vYc - yBase) / (yTopo - yBase), 0., 1.);\ntotalEmissiveRadiance *= .12 + floor(pow(kk, 1.4) * 4. + .5) / 4. * .6;');
  };
  const perfil = [[0, yV], [R_VELA, yV], [R_VELA, yV + ALT_VELA], [R_VELA - 0.2, yV + ALT_VELA + 0.2],
    [R_VELA - 0.5, yV + ALT_VELA - 0.1], [0, yV + ALT_VELA - 0.25]];
  grupo.add(new THREE.Mesh(torno(perfil, 14), cera));
  for (const [a, comp, r] of [[0.5, 2.4, 0.38], [1.9, 1.4, 0.32], [3.4, 3.0, 0.4], [4.9, 1.0, 0.3]]) {
    const e = new THREE.Mesh(new THREE.CapsuleGeometry(r, comp, 3, 8), cera);
    e.position.set(Math.cos(a) * (R_VELA - 0.05), yV + ALT_VELA - comp / 2 - 0.05, Math.sin(a) * (R_VELA - 0.05));
    grupo.add(e);
  }
  grupo.add(new THREE.Mesh(torno([[0, yV], [2.4, yV], [2.2, yV + 0.25], [1.6, yV + 0.42], [0, yV + 0.42]], 14), cera));
  const pavio = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.8, 6), new THREE.MeshBasicMaterial({ color: 0x1a0c05 }));
  pavio.position.y = yPavio + 0.4; pavio.rotation.z = 0.15;
  grupo.add(pavio);

  // Chama desenhada e halos.
  const matChama = chamaMaterial();
  const chama = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 4.8), matChama);
  chama.geometry.translate(0, 2.4, 0);
  chama.position.y = yPavio + 0.2;
  chama.renderOrder = 5;
  grupo.add(chama);
  const matHalo = brilhoMaterial(0xffb040, 0.55, 2.6);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), matHalo);
  halo.position.y = yChama; halo.renderOrder = 4;
  grupo.add(halo);
  const matHaloFora = brilhoMaterial(0xff8a2a, 0.2, 1.6);
  const haloFora = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), matHaloFora);
  haloFora.position.y = yChama; haloFora.renderOrder = 6;
  grupo.add(haloFora);

  // Luz real saindo da chama.
  const luz = new THREE.PointLight(0xffa04a, 560, 0, 2);
  luz.position.y = yChama + 0.4;
  luz.castShadow = true;
  luz.shadow.mapSize.set(1024, 1024);
  luz.shadow.radius = 5;
  luz.shadow.bias = -0.002;
  luz.shadow.camera.near = 0.5;
  grupo.add(luz);

  let nivel = 1, alvo = 1, t = 0, rajada = 0;
  const hh = n => { const s = Math.sin(n) * 43758.5453; return s - Math.floor(s); };
  const ruido = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hh(i) * (1 - u) + hh(i + 1) * u; };
  const p = new THREE.Vector3();

  return {
    grupo, luz, chama, yChama,
    get acesa() { return alvo > 0; },
    alternar() { alvo = alvo > 0 ? 0 : 1; return alvo > 0; },
    definirAcesa(a, imediato = false) { alvo = a ? 1 : 0; if (imediato) nivel = alvo; },
    get parado() { return alvo === 0 && nivel < 0.002; },
    get emTransicao() { return Math.abs(alvo - nivel) > 0.002; },
    passo(dt, camera) {
      t += dt;
      nivel += (alvo - nivel) * Math.min(1, dt * (alvo > nivel ? 3.2 : 1.6));
      if (Math.random() < dt * 0.25) rajada = 1;
      rajada = Math.max(0, rajada - dt * 1.8);
      const tremor = 0.88 + ruido(t * 6.1) * 0.1 + ruido(t * 15.3) * 0.04 - rajada * 0.15 * ruido(t * 28);
      const f = nivel * tremor;
      matChama.uniforms.t.value = t * (1 + rajada);
      matChama.uniforms.forca.value = nivel;
      matHalo.uniforms.forca.value = f;
      matHaloFora.uniforms.forca.value = f;
      matVidro.uniforms.forca.value = f;
      luz.getWorldPosition(p);
      for (const m of materiaisPintados) { m.uniforms.forca.value = f; m.uniforms.chama.value.copy(p); }
      cera.emissiveIntensity = 0.22 + 0.78 * f;
      luz.intensity = 560 * f;
      luz.position.x = (ruido(t * 2.3) - 0.5) * 0.25;
      luz.position.z = (ruido(t * 2.9 + 9) - 0.5) * 0.25;
      chama.scale.set(1, 0.94 + tremor * 0.08 - rajada * 0.1, 1);
      if (camera) {
        for (const b of [halo, haloFora]) b.quaternion.copy(camera.quaternion);
        chama.getWorldPosition(p);
        chama.rotation.y = Math.atan2(camera.position.x - p.x, camera.position.z - p.z) - grupo.rotation.y;
      }
      return f;
    },
    altura: arg.position.y + 2.2,
  };
}
