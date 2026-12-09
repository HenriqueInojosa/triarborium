/* Liga e desliga a iluminação da mesa conforme a tela: só existe na tela do jogador (body.pmode).
   O PixiJS e a cena ficam num arquivo separado no build, baixado só quando a mesa aparece. */
import { qualidadeAtual, qualidadeEscolhida } from './config.js';
import { criarAjustes } from './ajustes.js';
import { store } from '../util.js';
import { aplicarPosicoes, desligarArrastar, ligarArrastar } from './arrastar.js';

let mesa = null, carregando = null;
const ativa = () => document.body.classList.contains('pmode') && qualidadeAtual() !== 'desligada';

let ajustes = null;
function reiniciar() { if (mesa) { mesa.destruir(); mesa = null; } syncMesaLuz(); }

export function syncMesaLuz() {
  const pm = document.body.classList.contains('pmode');
  // folhas arrastáveis e o ajuste da luz valem mesmo com a luz desligada
  if (pm) { ligarArrastar(); aplicarPosicoes(); } else desligarArrastar();
  if (pm && !ajustes) { ajustes = criarAjustes(reiniciar); document.querySelector('header.top')?.appendChild(ajustes); }
  else if (!pm && ajustes) { ajustes.remove(); ajustes = null; }
  if (ativa()) {
    if (mesa || carregando) return;
    carregando = import('./cena.js').then(m => m.iniciarMesa()).then(m => {
      carregando = null;
      if (!ativa()) { m.destruir(); return; }
      mesa = m;
      // automática e pesada demais neste aparelho: baixa um nível (alta → média → baixa) e recomeça
      if (qualidadeEscolhida() === 'auto' && qualidadeAtual() !== 'baixa') m.aoPesar = () => {
        store.set('tri-luz-rebaixada', qualidadeAtual() === 'alta' ? 'media' : 'baixa', sessionStorage); reiniciar();
      };
    }).catch(e => { carregando = null; console.warn('Iluminação da mesa desligada:', e); document.querySelectorAll('canvas.mesa-luz,.lampiao').forEach(el => el.remove()); });
  } else if (mesa) { mesa.destruir(); mesa = null; }
}
