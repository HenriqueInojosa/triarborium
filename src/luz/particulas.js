/* Partículas da chama: brasas que sobem, um leve "calor" e a fumaça quando o lampião apaga.
   Pool fixo de sprites (nada é criado ou destruído durante a animação). */
import { Sprite } from 'pixi.js';

export class Particulas {
  constructor(camada, textura, max) {
    this.camada = camada; this.vivas = 0;
    this.lista = Array.from({ length: max }, () => { const s = new Sprite(textura); s.anchor.set(0.5); s.visible = false; camada.addChild(s); return { s, vida: 0 }; });
  }
  emitir(x, y, tipo) {
    const p = this.lista.find(p => p.vida <= 0); if (!p) return;
    const s = p.s; s.visible = true; s.x = x + (Math.random() - 0.5) * 6; s.y = y;
    if (tipo === 'fumaca') { p.tipo = tipo; p.max = p.vida = 1.6 + Math.random(); p.vx = (Math.random() - 0.5) * 8; p.vy = -22 - Math.random() * 12; p.tam = 0.35 + Math.random() * 0.25; s.tint = 0x9a8f86; s.blendMode = 'normal'; p.alfa = 0.22; }
    else if (tipo === 'calor') { p.tipo = tipo; p.max = p.vida = 1.2 + Math.random() * 0.8; p.vx = (Math.random() - 0.5) * 6; p.vy = -30 - Math.random() * 15; p.tam = 0.9 + Math.random() * 0.5; s.tint = 0xffc890; s.blendMode = 'add'; p.alfa = 0.05; }
    else { p.tipo = 'brasa'; p.max = p.vida = 0.7 + Math.random() * 0.9; p.vx = (Math.random() - 0.5) * 18; p.vy = -40 - Math.random() * 45; p.tam = 0.05 + Math.random() * 0.05; s.tint = Math.random() < 0.5 ? 0xffb347 : 0xff7a2a; s.blendMode = 'add'; p.alfa = 0.95; }
    this.vivas++;
  }
  passo(dt) {
    let vivas = 0;
    for (const p of this.lista) {
      if (p.vida <= 0) continue;
      p.vida -= dt; const s = p.s;
      if (p.vida <= 0) { s.visible = false; continue; }
      vivas++; const k = p.vida / p.max;
      p.vx += (Math.random() - 0.5) * 30 * dt; s.x += p.vx * dt; s.y += p.vy * dt;
      if (p.tipo === 'fumaca') { s.scale.set(p.tam * (1 + (1 - k) * 2.5)); s.alpha = p.alfa * Math.sin(k * Math.PI); }
      else if (p.tipo === 'calor') { s.scale.set(p.tam * (1 + (1 - k))); s.alpha = p.alfa * Math.sin(k * Math.PI); }
      else { s.scale.set(p.tam * (0.6 + 0.4 * k)); s.alpha = p.alfa * k; }
    }
    this.vivas = vivas; return vivas > 0;
  }
  limpar() { for (const p of this.lista) { p.vida = 0; p.s.visible = false; } this.vivas = 0; }
}
