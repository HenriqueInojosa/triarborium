/* Palco do lampião 3D: um canvas pequeno e transparente (Three.js) onde só o lampião é desenhado,
   em perspectiva alta de três quartos, como se a câmera estivesse no meio da mesa olhando para o
   canto superior esquerdo. O "chão" é invisível: só recebe a sombra das hastes (os raios na madeira)
   e uma sombra de contato sob a base, que se misturam com a página por baixo.
   Só desenha enquanto algo muda (chama acesa tremendo, acendendo ou apagando); apagado, para. */
import * as THREE from 'three';
import { criarLampiao3D } from './modelo-lampiao.js';

/* ângulo da câmera aprovado no protótipo */
const ELEVACAO = 46, AZIMUTE = 32, DISTANCIA = 118, FOV = 22;
const ALVO = new THREE.Vector3(0, 11.5, 0);

function chaoDeSombra() {
  const m = new THREE.ShadowMaterial({ color: 0x0a0503, opacity: 1, transparent: true, depthWrite: false });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vXY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvXY = position.xy;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vXY;')
      .replace('gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', `
        float r = length(vXY);
        float raios = 0.34 * opacity * (1.0 - getShadowMask()) * (1.0 - smoothstep(8.0, 19.0, r));
        float contato = 0.6 * (1.0 - smoothstep(5.6, 8.6, r));
        gl_FragColor = vec4(color, max(raios, contato));`);
  };
  const p = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), m);
  p.rotation.x = -Math.PI / 2; p.position.y = 0.01; p.receiveShadow = true;
  return p;
}

export class PalcoLampiao {
  /* largura e altura em px de tela (CSS) */
  constructor({ largura = 190, altura = 220, resolucao = Math.min(devicePixelRatio || 1, 2), acesa = true } = {}) {
    this.largura = largura; this.altura = altura;
    const canvas = this.canvas = document.createElement('canvas');
    canvas.className = 'lampiao-3d'; canvas.setAttribute('aria-hidden', 'true');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    r.setPixelRatio(resolucao); r.setSize(largura, altura, false); r.setClearColor(0x000000, 0);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    canvas.style.width = largura + 'px'; canvas.style.height = altura + 'px';

    const cena = this.cena = new THREE.Scene();
    cena.add(new THREE.HemisphereLight(0x5a5a78, 0x24140a, 0.7));
    this.modelo = criarLampiao3D();
    this.modelo.grupo.rotation.y = Math.PI / 6;
    this.modelo.definirAcesa(acesa, true);
    this.chao = chaoDeSombra();
    cena.add(this.modelo.grupo, this.chao);
    // o brilho grande em volta da chama fica com a cena 2D (ele se mistura melhor com a página)
    this.modelo.grupo.traverse(o => { if (o.geometry?.parameters?.width === 40) o.visible = false; });

    const cam = this.camera = new THREE.PerspectiveCamera(FOV, largura / altura, 10, 400);
    const e = THREE.MathUtils.degToRad(ELEVACAO), a = THREE.MathUtils.degToRad(AZIMUTE);
    cam.position.set(ALVO.x + DISTANCIA * Math.cos(e) * Math.sin(a), ALVO.y + DISTANCIA * Math.sin(e), ALVO.z + DISTANCIA * Math.cos(e) * Math.cos(a));
    cam.lookAt(ALVO);
    cam.updateMatrixWorld();
    this.passo(0);
  }

  /* onde a chama aparece no canvas, em fração (0..1) da largura e altura */
  get pontoChama() {
    const p = new THREE.Vector3(0, this.modelo.yChama, 0).applyMatrix4(this.modelo.grupo.matrixWorld).project(this.camera);
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
  }
  /* caixa do lampião no canvas, em fração, para a área clicável */
  get caixa() {
    const R = 6.8, pts = []; // raio da base, a parte mais larga
    for (const x of [-R, R]) for (const y of [0, this.modelo.altura]) for (const z of [-R, R]) pts.push(new THREE.Vector3(x, y, z).project(this.camera));
    const xs = pts.map(p => (p.x + 1) / 2), ys = pts.map(p => (1 - p.y) / 2);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }

  definirAcesa(a) { this.modelo.definirAcesa(a); }
  get parado() { return this.modelo.parado; }
  get emTransicao() { return this.modelo.emTransicao; }

  /* avança a animação e desenha; devolve false quando já não há nada mudando */
  passo(dt) {
    const f = this.modelo.passo(dt, this.camera);
    this.chao.material.opacity = f; // sem chama, sem raios de sombra (a sombra de contato fica)
    this.renderer.render(this.cena, this.camera);
    return !this.modelo.parado;
  }

  destruir() {
    this.cena.traverse(o => { o.geometry?.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => x.dispose()); });
    this.renderer.dispose(); this.renderer.forceContextLoss?.(); this.canvas.remove();
  }
}
