/* Texturas geradas uma vez (canvas 2D → textura do PixiJS): nada de imagem para baixar. */
import { Texture } from 'pixi.js';

function tela(w, h, desenha) { const c = document.createElement('canvas'); c.width = w; c.height = h; desenha(c.getContext('2d'), w, h); return Texture.from(c); }

/* luz: branco com queda suave do centro para a borda (a cor vem do tint da fonte) */
export const texLuz = () => tela(256, 256, (g, w) => {
  const r = w / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
  // queda próxima de 1/(1+d²) mas chegando a zero na borda, para não ter "anel"
  for (let i = 0; i <= 16; i++) { const d = i / 16, a = Math.pow(1 - d, 1.6) * (1 / (1 + 4 * d * d)); gr.addColorStop(d, `rgba(255,255,255,${a.toFixed(4)})`); }
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});
/* chama: gota alongada, mais forte embaixo */
export const texChama = (cor0, cor1) => tela(64, 128, (g, w, h) => {
  g.translate(w / 2, h * 0.78); g.scale(1, 2.6);
  const gr = g.createRadialGradient(0, 0, 0, 0, -6, 22);
  gr.addColorStop(0, cor0); gr.addColorStop(0.45, cor1); gr.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, -4, 22, 0, Math.PI * 2); g.fill();
});
/* ponto macio (brilho, brasa, fumaça) */
export const texPonto = () => tela(64, 64, (g, w) => {
  const r = w / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});
