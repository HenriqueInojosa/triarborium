/* Parallax do fundo da mesa (index.html: .mesa-fundo, estilos em 18-mesa-fundo.css).
   Cada camada (.mesa-camada com data-prof) recebe direto um transform calculado aqui, a partir da
   posição do mouse (suavizada) e da rolagem. Nada é escrito no <html> nem em variáveis CSS herdadas:
   assim o navegador só recompõe as camadas, sem recalcular o estilo nem o layout da página a cada quadro.
   Só anima enquanto o mouse ainda está "chegando" na posição nova; parado, não gasta nada. */
const MOUSE_X = 18, MOUSE_Y = 12, ROLAGEM = 0.15;
/* sobra da camada de madeira fora da tela (inset:-40px no CSS), menos uma margem: a camada nunca passa
   disso, senão a borda dela aparece numa página longa (a rolagem sozinha passaria de 40px). */
const FOLGA = 36;
const lim = v => Math.max(-FOLGA, Math.min(FOLGA, v)).toFixed(2);
const reduz = matchMedia('(prefers-reduced-motion: reduce)');
let ligado = false, camadas = [], alvoX = 0, alvoY = 0, x = 0, y = 0, sy = 0, quadro = 0;

function aplicar() {
  for (const c of camadas) c.el.style.transform =
    `translate3d(${lim(-x * c.prof * MOUSE_X)}px,${lim(-y * c.prof * MOUSE_Y - sy * c.prof * ROLAGEM)}px,0)`;
}
function animar() {
  x += (alvoX - x) * 0.08; y += (alvoY - y) * 0.08;
  const anda = Math.abs(alvoX - x) + Math.abs(alvoY - y) > 0.001;
  if (!anda) { x = alvoX; y = alvoY; }
  aplicar();
  quadro = anda ? requestAnimationFrame(animar) : 0;
}
const pedir = () => { if (!quadro) quadro = requestAnimationFrame(animar); };
function aoMover(e) {
  if (reduz.matches || e.pointerType === 'touch') return;
  alvoX = e.clientX / innerWidth * 2 - 1; alvoY = e.clientY / innerHeight * 2 - 1; pedir();
}
function aoRolar() { if (reduz.matches) return; sy = scrollY; pedir(); }

export function syncFundoMesa() {
  const pm = document.body.classList.contains('pmode');
  if (pm && !ligado) {
    ligado = true;
    camadas = [...document.querySelectorAll('.mesa-fundo .mesa-camada')].map(el => ({ el, prof: Number(el.dataset.prof) || 0 }));
    sy = scrollY; aplicar();
    addEventListener('pointermove', aoMover, { passive: true });
    addEventListener('scroll', aoRolar, { passive: true });
  } else if (!pm && ligado) {
    ligado = false; cancelAnimationFrame(quadro); quadro = 0;
    removeEventListener('pointermove', aoMover); removeEventListener('scroll', aoRolar);
  }
}
