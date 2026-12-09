/* Parallax do fundo da mesa (index.html: .mesa-fundo, estilos em 18-mesa-fundo.css).
   Só escreve três variáveis CSS no <html>: --mx e --my (posição do mouse, de -1 a 1, suavizada)
   e --sy (rolagem em px). Cada camada se move conforme a própria profundidade (--prof).
   Nada roda parado: só anima enquanto o mouse ainda está "chegando" na posição nova. */
const raiz = document.documentElement;
let ligado = false, alvoX = 0, alvoY = 0, x = 0, y = 0, quadro = 0;
const reduz = matchMedia('(prefers-reduced-motion: reduce)');

function animar() {
  x += (alvoX - x) * 0.08; y += (alvoY - y) * 0.08;
  raiz.style.setProperty('--mx', x.toFixed(4)); raiz.style.setProperty('--my', y.toFixed(4));
  quadro = Math.abs(alvoX - x) + Math.abs(alvoY - y) > 0.001 ? requestAnimationFrame(animar) : 0;
}
function aoMover(e) {
  if (reduz.matches || e.pointerType === 'touch') return;
  alvoX = e.clientX / innerWidth * 2 - 1; alvoY = e.clientY / innerHeight * 2 - 1;
  if (!quadro) quadro = requestAnimationFrame(animar);
}
function aoRolar() { raiz.style.setProperty('--sy', String(Math.round(scrollY))); }

export function syncFundoMesa() {
  const pm = document.body.classList.contains('pmode');
  if (pm && !ligado) {
    ligado = true; aoRolar();
    addEventListener('pointermove', aoMover, { passive: true });
    addEventListener('scroll', aoRolar, { passive: true });
  } else if (!pm && ligado) {
    ligado = false; cancelAnimationFrame(quadro); quadro = 0;
    removeEventListener('pointermove', aoMover); removeEventListener('scroll', aoRolar);
  }
}
