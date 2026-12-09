/* O lampião em si: um botão de verdade no HTML (clicável, acessível pelo teclado e leitor de tela).
   Por dentro dele vai o modelo 3D (palco-lampiao.js) ou, em aparelhos mais fracos, uma imagem
   do mesmo modelo já desenhada (acesa e apagada). A luz e as partículas são da cena (PixiJS). */
import { store } from '../util.js';

/* Medidas do modelo no palco 3D (240×276 px): onde fica a caixa do lampião e onde fica a chama.
   As imagens de reserva foram geradas com o mesmo palco, então valem para os dois modos. */
export const PALCO = { largura: 240, altura: 276 };

export function criarLampiao(onAlternar, { palco = null } = {}) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'lampiao';
  const acesa = store.get('tri-lampiao') !== 'apagado';

  // caixa do lampião dentro do palco (fração), e a chama relativa ao botão
  const caixa = palco ? palco.caixa : CAIXA_PADRAO, chama = palco ? palco.pontoChama : CHAMA_PADRAO;
  const W = PALCO.largura, H = PALCO.altura;
  b.style.setProperty('--lp-w', `${Math.round(caixa.w * W)}px`);
  b.style.setProperty('--lp-h', `${Math.round(caixa.h * H)}px`);
  const desloc = `left:${(-caixa.x * W).toFixed(1)}px;top:${(-caixa.y * H).toFixed(1)}px;width:${W}px;height:${H}px`;
  if (palco) { palco.canvas.style.cssText += ';' + desloc; b.appendChild(palco.canvas); }
  else b.innerHTML = `<img class="lampiao-img" alt="" style="${desloc}" src="/assets/mesa/lampiao-acesa.webp"><img class="lampiao-img lampiao-img-off" alt="" style="${desloc}" src="/assets/mesa/lampiao-apagada.webp">`;
  const ponto = { x: (chama.x - caixa.x) / caixa.w, y: (chama.y - caixa.y) / caixa.h };

  const marcar = a => { b.classList.toggle('acesa', a); b.setAttribute('aria-pressed', String(a)); b.setAttribute('aria-label', a ? 'Apagar o lampião' : 'Acender o lampião'); b.title = a ? 'Apagar o lampião' : 'Acender o lampião'; };
  marcar(acesa);
  b.addEventListener('click', () => {
    const a = !b.classList.contains('acesa'); marcar(a); store.set('tri-lampiao', a ? null : 'apagado');
    palco?.definirAcesa(a); onAlternar(a);
  });
  return { el: b, acesa, ponto };
}

/* valores medidos no palco 3D (ver palco-lampiao.js); usados quando o lampião é imagem */
export const CAIXA_PADRAO = { x: 0.2418, y: 0.153, w: 0.5093, h: 0.6633 };
export const CHAMA_PADRAO = { x: 0.5, y: 0.5575 };
