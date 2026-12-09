/* Mesa do jogador: folhas arrastáveis.
   A ILUMINAÇÃO ESTÁ DESLIGADA (pedido do Henrique, 09/12): o lampião, a luz, as sombras e o ajuste
   de qualidade saíram de cena enquanto o fundo de mesa de madeira e o parallax são refeitos.
   O código continua em src/luz/ (cena.js, palco-lampiao.js, modelo-lampiao.js, ajustes.js…);
   para religar, descomente os trechos marcados com "LUZ" abaixo. */
// LUZ: import { qualidadeAtual, qualidadeEscolhida } from './config.js';
// LUZ: import { criarAjustes } from './ajustes.js';
// LUZ: import { store } from '../util.js';
import { aplicarPosicoes, desligarArrastar, ligarArrastar } from './arrastar.js';

// LUZ: let mesa = null, carregando = null, ajustes = null;
// LUZ: const ativa = () => document.body.classList.contains('pmode') && qualidadeAtual() !== 'desligada';
// LUZ: function reiniciar() { if (mesa) { mesa.destruir(); mesa = null; } syncMesaLuz(); }

export function syncMesaLuz() {
  const pm = document.body.classList.contains('pmode');
  if (pm) { ligarArrastar(); aplicarPosicoes(); } else desligarArrastar();
  // LUZ: ajuste de qualidade no cabeçalho
  // if (pm && !ajustes) { ajustes = criarAjustes(reiniciar); document.querySelector('header.top')?.appendChild(ajustes); }
  // else if (!pm && ajustes) { ajustes.remove(); ajustes = null; }
  // LUZ: cena de luz + lampião (PixiJS/Three.js, carregados sob demanda)
  // if (ativa()) {
  //   if (mesa || carregando) return;
  //   carregando = import('./cena.js').then(m => m.iniciarMesa()).then(m => {
  //     carregando = null;
  //     if (!ativa()) { m.destruir(); return; }
  //     mesa = m;
  //     if (qualidadeEscolhida() === 'auto' && qualidadeAtual() !== 'baixa') m.aoPesar = () => {
  //       store.set('tri-luz-rebaixada', qualidadeAtual() === 'alta' ? 'media' : 'baixa', sessionStorage); reiniciar();
  //     };
  //   }).catch(e => { carregando = null; console.warn('Iluminação da mesa desligada:', e); });
  // } else if (mesa) { mesa.destruir(); mesa = null; }
}
