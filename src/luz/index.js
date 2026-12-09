/* Liga e desliga a iluminação da mesa conforme a tela: só existe na tela do jogador (body.pmode).
   O PixiJS e a cena ficam num arquivo separado no build, baixado só quando a mesa aparece. */
import { qualidadeAtual } from './config.js';
import { aplicarPosicoes, desligarArrastar, ligarArrastar } from './arrastar.js';

let mesa = null, carregando = null;
const ativa = () => document.body.classList.contains('pmode') && qualidadeAtual() !== 'desligada';

export function syncMesaLuz() {
  // folhas arrastáveis valem mesmo com a luz desligada
  if (document.body.classList.contains('pmode')) { ligarArrastar(); aplicarPosicoes(); } else desligarArrastar();
  if (ativa()) {
    if (mesa || carregando) return;
    carregando = import('./cena.js').then(m => m.iniciarMesa()).then(m => {
      carregando = null;
      if (ativa()) mesa = m; else m.destruir();
    }).catch(e => { carregando = null; console.warn('Iluminação da mesa desligada:', e); document.querySelectorAll('canvas.mesa-luz,.lampiao').forEach(el => el.remove()); });
  } else if (mesa) { mesa.destruir(); mesa = null; }
}
